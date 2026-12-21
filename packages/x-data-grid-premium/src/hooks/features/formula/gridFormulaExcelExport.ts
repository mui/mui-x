import { gridColumnLookupSelector } from '@mui/x-data-grid-pro';
import type { GridRowId } from '@mui/x-data-grid-pro';
import type { GridStateColDef } from '@mui/x-data-grid/internals';
import type { RefObject } from '@mui/x-internals/types';
import { getExcelCellValue, toExcelDate } from '../export/serializer/excelSerializer';
import type { GridPrivateApiPremium } from '../../../models/gridApiPremium';
import {
  collectCanonicalReferences,
  columnIndexToLetters,
  createFormulaCellKey,
  extractFormulaDependencies,
  getFormulaExpression,
  getFormulaRangeAnchor,
  isFormulaErrorValue,
  mapFormulaErrorCodeToExcel,
  resolveFormulaRangeRectangle,
  serializeFormulaAstToExcel,
} from './engine';
import type {
  ExcelFormulaErrorCode,
  FormulaAstNode,
  FormulaCellKey,
  FormulaColumnSelector,
  FormulaPositionContext,
  FormulaRangeRefNode,
  FormulaRowId,
  FormulaRowSelector,
} from './engine';
import { gridFormulaA1PositionContextSelector } from './gridFormulaPositionContext';
import { gridCellFormulaResultSelector } from './gridFormulaSelectors';
import { areFormulaValuesEqual, formatFormulaCellValue } from './gridFormulaUtils';
import { resolveComputedCellValue } from './gridComputedColumnsRuntime';
import { getFormulaRecordKeysInDependencyOrder } from './createFormulaEvaluation';

const PENDING = 'pending';

/**
 * The cached `result` written alongside an exported Excel formula. Structurally
 * compatible with the exceljs fork's formula-cell value (`{ formula, result }`).
 */
export type ExcelFormulaResult =
  number | string | boolean | Date | null | { error: ExcelFormulaErrorCode };

/**
 * One exported formula cell: the A1 formula string (without a leading `=` —
 * exceljs writes it verbatim into the `<f>` element) and its cached result,
 * ready to assign to `cell.value`.
 */
export interface ExcelFormulaCell {
  formula: string;
  result: ExcelFormulaResult;
}

/**
 * Maps grid identities to their coordinates in the *exported* sheet. Built once
 * per export: the export's own column/row order and header-row offset differ
 * from the grid's visible order, so the A1 references baked into formulas must be
 * computed against this layout, not the live position context.
 *
 * `null` from `createFormulaExcelExportLayout` means no exported column accepts
 * formulas, so the serializer skips all formula work and the output is identical
 * to a value-only export.
 */
export interface FormulaExcelExportLayout {
  /** Live position context — resolves positional (`$`-absolute) refs to an identity. */
  positionContext: FormulaPositionContext;
  /** field -> Excel column letter, in export order (`A`, `B`, …). */
  fieldToColumnLetter: Map<string, string>;
  /** stringified row id -> 1-based Excel row number (header offset included). */
  rowIdToRowNumber: Map<string, number>;
  firstDataRowNumber: number;
  lastDataRowNumber: number;
  /** Per export memo of `getCellExcelFormula`; `pending` while it runs (cycles). */
  formulaCells: Map<FormulaCellKey, ExcelFormulaCell | null | typeof PENDING>;
  /** Per export memo of `doesExcelCellHoldFormulaValue`, keyed by `r`/`f` + cell key. */
  cellChecks: Map<string, boolean>;
  /** Per export memo: the sorted view positions where the field's cell doesn't hold its raw value. */
  columnChecks: Map<string, number[]>;
  /** The fields whose whole column scan could not be memoized: narrower reads check their window only. */
  partialColumns: Set<string>;
  /** The pending cells read so far: an answer that read one is not memoized. */
  pendingReads: FormulaCellKey[];
}

export function createFormulaExcelExportLayout(
  apiRef: RefObject<GridPrivateApiPremium>,
  columns: GridStateColDef[],
  rowIds: GridRowId[],
  options: { includeHeaders: boolean; includeColumnGroupsHeaders: boolean },
): FormulaExcelExportLayout | null {
  const hasFormulaColumn = columns.some(
    (column) => apiRef.current.getColumn(column.field)?.allowFormulas === true,
  );
  if (!hasFormulaColumn) {
    return null;
  }

  // Group-header rows = the deepest column-group path among exported columns
  // (mirrors `addColumnGroupingHeaders`), plus one row for the column headers.
  let groupHeaderRows = 0;
  if (options.includeColumnGroupsHeaders) {
    for (let i = 0; i < columns.length; i += 1) {
      groupHeaderRows = Math.max(
        groupHeaderRows,
        apiRef.current.getColumnGroupPath(columns[i].field).length,
      );
    }
  }
  const headerOffset = groupHeaderRows + (options.includeHeaders ? 1 : 0);

  const fieldToColumnLetter = new Map<string, string>();
  columns.forEach((column, index) => {
    fieldToColumnLetter.set(column.field, columnIndexToLetters(index + 1));
  });

  const rowIdToRowNumber = new Map<string, number>();
  rowIds.forEach((id, index) => {
    rowIdToRowNumber.set(String(id), headerOffset + 1 + index);
  });

  const layout: FormulaExcelExportLayout = {
    positionContext: gridFormulaA1PositionContextSelector(apiRef),
    fieldToColumnLetter,
    rowIdToRowNumber,
    firstDataRowNumber: headerOffset + 1,
    lastDataRowNumber: headerOffset + rowIds.length,
    formulaCells: new Map(),
    cellChecks: new Map(),
    columnChecks: new Map(),
    partialColumns: new Set(),
    pendingReads: [],
  };

  // Resolves the formula cells dependencies first, so a cell only reads resolved ones and
  // no chain recurses.
  const records = apiRef.current.caches.formula?.records;
  for (const key of getFormulaRecordKeysInDependencyOrder(apiRef)) {
    const record = records?.get(key);
    if (
      record !== undefined &&
      fieldToColumnLetter.has(record.field) &&
      rowIdToRowNumber.has(String(record.id))
    ) {
      getCellExcelFormula(apiRef, layout, record.id, record.field);
    }
  }
  return layout;
}

function areExcelValuesEqual(sheetValue: unknown, readValue: unknown): boolean {
  return (sheetValue == null && readValue == null) || areFormulaValuesEqual(sheetValue, readValue);
}

/**
 * Drops the reads of `settled` made since `mark`, and tells whether reads of other pending
 * cells remain: an answer that depends on them must not be memoized.
 */
function hasPendingReadsSince(
  layout: FormulaExcelExportLayout,
  mark: number,
  settled?: FormulaCellKey,
): boolean {
  const reads = layout.pendingReads;
  let kept = mark;
  for (let index = mark; index < reads.length; index += 1) {
    if (reads[index] !== settled) {
      reads[kept] = reads[index];
      kept += 1;
    }
  }
  reads.length = kept;
  return kept > mark;
}

function isResolvedFormulaCell(layout: FormulaExcelExportLayout, key: FormulaCellKey): boolean {
  const state = layout.formulaCells.get(key);
  return state !== undefined && state !== PENDING;
}

/**
 * Whether the exported cell holds what a formula reads from it in the grid: the raw value,
 * or the formatted one for a `FORMATTED()` reference. A live formula cell holds its raw
 * result, recalculated by Excel. Cells outside the export are `true`: they export as `#REF!`.
 */
export function doesExcelCellHoldFormulaValue(
  apiRef: RefObject<GridPrivateApiPremium>,
  layout: FormulaExcelExportLayout,
  id: GridRowId,
  field: string,
  formatted: boolean,
): boolean {
  const cellKey = createFormulaCellKey(id, field);
  const key = `${formatted ? 'f' : 'r'}${cellKey}`;
  const cached = layout.cellChecks.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const row = apiRef.current.getRow(id);
  const colDef = gridColumnLookupSelector(apiRef)[field];
  if (
    row == null ||
    colDef === undefined ||
    !layout.fieldToColumnLetter.has(field) ||
    !layout.rowIdToRowNumber.has(String(id))
  ) {
    return true;
  }
  const formulaResult = gridCellFormulaResultSelector(apiRef, { id, field });
  if (formulaResult !== null && layout.formulaCells.get(cellKey) === PENDING) {
    // Defensive: `#CYCLE!` cells exit before reading, so the graph has no such read.
    layout.pendingReads.push(cellKey);
    return formulaResult.type !== 'error';
  }
  const mark = layout.pendingReads.length;
  const live = formulaResult !== null && getCellExcelFormula(apiRef, layout, id, field) !== null;
  let holds: boolean;
  if (formulaResult?.type === 'error') {
    // Only a live formula keeps an error an error: the value export writes its code as text.
    holds = live;
  } else {
    const gridValue = colDef.computed
      ? resolveComputedCellValue(apiRef, row, field)
      : apiRef.current.getRowValue(row, colDef);
    if (isFormulaErrorValue(gridValue)) {
      // A computed column exports its error as text.
      holds = false;
    } else {
      try {
        const readValue = formatted
          ? formatFormulaCellValue(apiRef, row, colDef, gridValue)
          : gridValue;
        holds = live
          ? areExcelValuesEqual(gridValue, readValue)
          : areExcelValuesEqual(
              getExcelCellValue(apiRef, row, colDef),
              readValue instanceof Date ? toExcelDate(readValue) : readValue,
            );
      } catch {
        holds = false;
      }
    }
  }
  if (!hasPendingReadsSince(layout, mark)) {
    layout.cellChecks.set(key, holds);
  }
  return holds;
}

/**
 * Whether the cells of the field at view positions `fromIndex..toIndex` all hold their raw
 * value. A view row left out of the export doesn't: the Excel range would skip it. The
 * positions that don't are collected once per export and per field, so each later range or
 * `COLUMN_VALUES()` check is a binary search.
 */
function doesExcelColumnHoldRawValues(
  apiRef: RefObject<GridPrivateApiPremium>,
  layout: FormulaExcelExportLayout,
  field: string,
  fromIndex: number,
  toIndex: number,
): boolean {
  if (!layout.fieldToColumnLetter.has(field)) {
    // The range exports as `#REF!`.
    return true;
  }
  const { positionContext } = layout;
  let mismatches = layout.columnChecks.get(field);
  if (
    mismatches === undefined &&
    layout.partialColumns.has(field) &&
    (fromIndex > positionContext.dataFromIndex || toIndex < positionContext.dataToIndex)
  ) {
    // Rescanning the whole column for each reader is quadratic over a chain.
    for (let index = fromIndex; index <= toIndex; index += 1) {
      const rowId = positionContext.getRowIdAtPosition(index);
      if (
        rowId !== undefined &&
        (!layout.rowIdToRowNumber.has(String(rowId)) ||
          !doesExcelCellHoldFormulaValue(apiRef, layout, rowId, field, false))
      ) {
        return false;
      }
    }
    return true;
  }
  if (mismatches === undefined) {
    mismatches = [];
    let complete = true;
    const mark = layout.pendingReads.length;
    for (let index = 1; index <= positionContext.rowCount; index += 1) {
      const rowId = positionContext.getRowIdAtPosition(index);
      if (rowId === undefined) {
        continue;
      }
      if (!layout.rowIdToRowNumber.has(String(rowId))) {
        mismatches.push(index);
        continue;
      }
      // Outside the window, an unresolved formula cell may depend on the reader: skip it.
      if (
        (index < fromIndex || index > toIndex) &&
        gridCellFormulaResultSelector(apiRef, { id: rowId, field }) !== null &&
        !isResolvedFormulaCell(layout, createFormulaCellKey(rowId, field))
      ) {
        complete = false;
        continue;
      }
      if (!doesExcelCellHoldFormulaValue(apiRef, layout, rowId, field, false)) {
        mismatches.push(index);
      }
    }
    if (!hasPendingReadsSince(layout, mark) && complete) {
      layout.columnChecks.set(field, mismatches);
    } else {
      layout.partialColumns.add(field);
    }
  }
  let low = 0;
  let high = mismatches.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (mismatches[middle] < fromIndex) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low === mismatches.length || mismatches[low] > toIndex;
}

/**
 * Whether every cell the formula reads holds, in the sheet, the value the grid read.
 */
function doReferencedCellsHoldFormulaValues(
  apiRef: RefObject<GridPrivateApiPremium>,
  layout: FormulaExcelExportLayout,
  ast: FormulaAstNode,
  id: GridRowId,
  field: string,
): boolean {
  const { positionContext } = layout;
  const rangeAnchor = getFormulaRangeAnchor({ id, field }, positionContext);
  for (const reference of collectCanonicalReferences(ast)) {
    const node = reference.node;
    if (node.type === 'fieldRef') {
      if (!doesExcelCellHoldFormulaValue(apiRef, layout, id, node.field, node.formatted === true)) {
        return false;
      }
    } else if (node.type === 'cellRef') {
      const cellField =
        node.column.kind === 'field'
          ? node.column.field
          : positionContext.getFieldAtPosition(node.column.index);
      const rowId =
        node.row.kind === 'id' ? node.row.id : positionContext.getRowIdAtPosition(node.row.index);
      if (
        cellField !== undefined &&
        rowId !== undefined &&
        !doesExcelCellHoldFormulaValue(apiRef, layout, rowId, cellField, node.formatted === true)
      ) {
        return false;
      }
    } else if (node.type === 'columnValues') {
      if (
        !doesExcelColumnHoldRawValues(
          apiRef,
          layout,
          node.field,
          positionContext.dataFromIndex,
          positionContext.dataToIndex,
        )
      ) {
        return false;
      }
    } else {
      const rectangle = resolveFormulaRangeRectangle(node, positionContext, rangeAnchor);
      if (isFormulaErrorValue(rectangle)) {
        return false;
      }
      for (let column = rectangle.fromColumn; column <= rectangle.toColumn; column += 1) {
        const columnField = positionContext.getFieldAtPosition(column);
        if (
          columnField !== undefined &&
          !doesExcelColumnHoldRawValues(
            apiRef,
            layout,
            columnField,
            rectangle.fromIndex,
            rectangle.toIndex,
          )
        ) {
          return false;
        }
      }
    }
  }
  return true;
}

/**
 * Computes the Excel formula cell to write for `(id, field)`, or `null` when the
 * cell is not a live formula (the caller then keeps the evaluated value).
 *
 * Returns `null` when:
 * - the cell has no evaluated formula result (`getCellFormulaResult` is the
 *   authoritative gate — covers `allowFormulas`, `disableFormulas`/`dataSource`/
 *   pivot, and a genuine `=` value, and rejects a literal `=text` in a plain
 *   column);
 * - the canonical source is missing or fails to parse (defensive — stored
 *   canonical formulas should always parse);
 * - the formula calls a function that is not in the registry. Editing validates
 *   function names, but raw row data does not, so an unregistered call can only
 *   come from untrusted data — writing it as a live formula would let that data
 *   smuggle spreadsheet-evaluated formulas (`WEBSERVICE`, `HYPERLINK`, …) into
 *   the exported file;
 * - a cell it reads holds another value in the sheet than in the grid (a label, formatted
 *   text, or a formula cell exported as such a value): Excel would recalculate it differently.
 *
 * References to cells outside the export bake `#REF!` into the formula and the
 * result becomes `{ error: '#REF!' }` (never silently dropped).
 */
export function getCellExcelFormula(
  apiRef: RefObject<GridPrivateApiPremium>,
  layout: FormulaExcelExportLayout,
  id: GridRowId,
  field: string,
): ExcelFormulaCell | null {
  const key = createFormulaCellKey(id, field);
  const cached = layout.formulaCells.get(key);
  if (cached === PENDING) {
    // Defensive, like the pending read in `doesExcelCellHoldFormulaValue`.
    layout.pendingReads.push(key);
    return null;
  }
  if (cached !== undefined) {
    return cached;
  }
  const mark = layout.pendingReads.length;
  layout.formulaCells.set(key, PENDING);
  const cell = computeCellExcelFormula(apiRef, layout, id, field);
  if (hasPendingReadsSince(layout, mark, key)) {
    layout.formulaCells.delete(key);
  } else {
    layout.formulaCells.set(key, cell);
  }
  return cell;
}

function computeCellExcelFormula(
  apiRef: RefObject<GridPrivateApiPremium>,
  layout: FormulaExcelExportLayout,
  id: GridRowId,
  field: string,
): ExcelFormulaCell | null {
  const result = apiRef.current.getCellFormulaResult!(id, field);
  // A cycle exports as values: walking its references would recurse through the whole cycle.
  if (result === null || (result.type === 'error' && result.code === '#CYCLE!')) {
    return null;
  }
  const source = apiRef.current.getCellFormula!(id, field);
  if (source === null) {
    return null;
  }
  // Reuse the grid's interning parser: every formula's AST was already interned
  // during evaluation, so each export parse is a cache hit — no re-parsing across
  // rows that share a formula.
  const { ast } = apiRef.current.caches.formula!.parser.parse(getFormulaExpression(source));
  if (ast === null) {
    return null;
  }
  const ownerRowNumber = layout.rowIdToRowNumber.get(String(id));
  if (ownerRowNumber === undefined) {
    return null;
  }

  // Only formulas whose every call resolves in the registry export as live
  // formulas: an unregistered name evaluates to `#NAME?` in the grid, and
  // exporting it verbatim would hand untrusted row data a live formula that
  // Excel evaluates on recalc (formula injection). Fall back to the evaluated
  // value instead — the export then shows exactly what the grid shows.
  const { ranges, calls } = extractFormulaDependencies(ast);
  const registry = apiRef.current.caches.formula!.registry;
  for (const name of calls) {
    if (registry.get(name) === undefined) {
      return null;
    }
  }

  // A window that clipped away entirely evaluates to an empty range in the
  // grid, and an anchor axis without a resolvable position evaluates to
  // `#REF!`; neither has an Excel range to write, so fall back to exporting
  // the evaluated value (contiguous with the no-#REF!-from-windows rule).
  const rangeAnchor = getFormulaRangeAnchor({ id, field }, layout.positionContext);
  for (const range of ranges) {
    const rectangle = resolveFormulaRangeRectangle(range, layout.positionContext, rangeAnchor);
    if (
      isFormulaErrorValue(rectangle) ||
      rectangle.fromColumn > rectangle.toColumn ||
      rectangle.fromIndex > rectangle.toIndex
    ) {
      return null;
    }
  }

  // Excel recalculates against the sheet: when a read cell holds another value there than
  // in the grid (a label, formatted text), the cell exports its evaluated value instead.
  if (!doReferencedCellsHoldFormulaValues(apiRef, layout, ast, id, field)) {
    return null;
  }

  const resolveColumn = (selector: FormulaColumnSelector) => {
    let resolvedField: string | undefined;
    let absolute: boolean;
    if (selector.kind === 'field') {
      resolvedField = selector.field;
      absolute = false;
    } else {
      // Positional refs were authored against the visible order: resolve the
      // index to an identity there, then map that identity to the export sheet.
      resolvedField = layout.positionContext.getFieldAtPosition(selector.index);
      absolute = true;
    }
    if (resolvedField === undefined) {
      return null;
    }
    const letter = layout.fieldToColumnLetter.get(resolvedField);
    return letter === undefined ? null : { letter, absolute };
  };

  const resolveRow = (selector: FormulaRowSelector) => {
    let resolvedId: FormulaRowId | undefined;
    let absolute: boolean;
    if (selector.kind === 'id') {
      resolvedId = selector.id;
      absolute = false;
    } else {
      resolvedId = layout.positionContext.getRowIdAtPosition(selector.index);
      absolute = true;
    }
    if (resolvedId === undefined) {
      return null;
    }
    const number = layout.rowIdToRowNumber.get(String(resolvedId));
    return number === undefined ? null : { number, absolute };
  };

  const resolveRangeWindow = (node: FormulaRangeRefNode) => {
    // Clip against the live view first (shared resolver — same rectangle the
    // grid evaluates), then map the normalized corners into the export sheet.
    const rectangle = resolveFormulaRangeRectangle(node, layout.positionContext, rangeAnchor);
    if (isFormulaErrorValue(rectangle)) {
      // Unreachable in practice: the pre-scan above already fell back to a
      // value-only export for any unresolvable window.
      return null;
    }
    const startField = layout.positionContext.getFieldAtPosition(rectangle.fromColumn);
    const endField = layout.positionContext.getFieldAtPosition(rectangle.toColumn);
    const startId = layout.positionContext.getRowIdAtPosition(rectangle.fromIndex);
    const endId = layout.positionContext.getRowIdAtPosition(rectangle.toIndex);
    if (
      startField === undefined ||
      endField === undefined ||
      startId === undefined ||
      endId === undefined
    ) {
      return null;
    }
    const startLetter = layout.fieldToColumnLetter.get(startField);
    const endLetter = layout.fieldToColumnLetter.get(endField);
    const startNumber = layout.rowIdToRowNumber.get(String(startId));
    const endNumber = layout.rowIdToRowNumber.get(String(endId));
    if (
      startLetter === undefined ||
      endLetter === undefined ||
      startNumber === undefined ||
      endNumber === undefined
    ) {
      // A corner row/column is excluded from this export (partial export):
      // bake #REF!, exactly as a single ref to a missing row does.
      return null;
    }
    return { startLetter, startNumber, endLetter, endNumber };
  };

  const { formula, hasRefError } = serializeFormulaAstToExcel(ast, {
    resolveColumn,
    resolveRow,
    resolveRangeWindow,
    ownerRowNumber,
    firstDataRowNumber: layout.firstDataRowNumber,
    lastDataRowNumber: layout.lastDataRowNumber,
  });

  let excelResult: ExcelFormulaResult;
  if (hasRefError) {
    excelResult = { error: '#REF!' };
  } else if (result.type === 'error') {
    excelResult = { error: mapFormulaErrorCodeToExcel(result.code) };
  } else if (result.value instanceof Date) {
    // Excel sheets are timezone-naive: rebuild the date from its local components
    // as UTC, matching the plain date/dateTime export path, so a date-valued
    // formula and a plain date column produce the same serial.
    excelResult = toExcelDate(result.value);
  } else {
    excelResult = result.value;
  }

  // exceljs expects the bare formula (no leading `=`) — it is written verbatim
  // into the `<f>` element.
  return { formula, result: excelResult };
}
