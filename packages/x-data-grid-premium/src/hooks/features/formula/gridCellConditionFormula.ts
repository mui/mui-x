import type { RefObject } from '@mui/x-internals/types';
import { warnOnce } from '@mui/x-internals/warning';
import { gridColumnLookupSelector, gridRowIdSelector } from '@mui/x-data-grid-pro';
import type { GridValidRowModel } from '@mui/x-data-grid-pro';
import type { GridPrivateApiPremium } from '../../../models/gridApiPremium';
import {
  evaluateFormula,
  getFormulaExpression,
  serializeFormulaAstToExcel,
  toFormulaBoolean,
} from './engine';
import type { FormulaAstNode, FormulaScalar } from './engine';
import { gridAggregationLookupSelector } from '../aggregation/gridAggregationSelectors';
import { getStaticDependencies } from './createFormulaEvaluation';
import { createSameRowEvaluationContext } from './gridComputedColumnsRuntime';
import type { GridFormulaInternalCache } from './gridFormulaInterfaces';
import { RAW_EXPORT_COLUMN_TYPES } from './gridFormulaExcelExport';

const warnInvalidFormula = (formula: string, reason: string) => {
  if (process.env.NODE_ENV !== 'production') {
    warnOnce(
      [
        `MUI X Data Grid: The condition formula ${JSON.stringify(formula)} ${reason}.`,
        'The rule that uses it matches no cell and is not exported.',
        'Fix the formula, see https://mui.com/x/react-data-grid/formula-syntax/.',
      ].join('\n'),
    );
  }
};

/**
 * The AST of a condition formula, or `null` when it does not parse, references anything
 * but columns of the same row, or calls a function missing from the registry: the model
 * can come from untrusted data, and Excel would evaluate the call.
 */
function getSameRowAst(cache: GridFormulaInternalCache, formula: string): FormulaAstNode | null {
  const { ast } = cache.parser.parse(getFormulaExpression(formula));
  if (ast === null) {
    warnInvalidFormula(formula, 'has a syntax error');
    return null;
  }
  const dependencies = getStaticDependencies(ast);
  if (
    dependencies.usesPositionContext ||
    dependencies.cellRefs.length > 0 ||
    dependencies.ranges.length > 0 ||
    dependencies.columnValues.size > 0
  ) {
    warnInvalidFormula(formula, 'references cells outside of the row');
    return null;
  }
  for (const name of dependencies.calls) {
    if (cache.registry.get(name) === undefined) {
      warnInvalidFormula(formula, `calls the unknown function "${name}"`);
      return null;
    }
  }
  return ast;
}

export function evaluateCellFormulaCondition(
  apiRef: RefObject<GridPrivateApiPremium>,
  formula: string,
  row: GridValidRowModel,
): boolean {
  const cache = apiRef.current.caches.formula;
  if (cache === undefined || typeof formula !== 'string') {
    return false;
  }
  const ast = getSameRowAst(cache, formula);
  if (ast === null) {
    return false;
  }
  // The condition belongs to the row, not to a cell: no field of its own.
  const id = gridRowIdSelector(apiRef, row);
  const context = createSameRowEvaluationContext(apiRef, cache, row, id, '', false);
  const aggregatedCells = gridAggregationLookupSelector(apiRef)?.[id];
  const result = evaluateFormula(ast, {
    ...context,
    // A tree data parent shows and exports its aggregated values.
    getCellValue: (ref) => {
      const aggregated = aggregatedCells?.[ref.field];
      return aggregated?.position === 'inline'
        ? (aggregated.value as FormulaScalar)
        : context.getCellValue(ref);
    },
  });
  return result.type === 'value' && toFormulaBoolean(result.value) === true;
}

export function getCellFormulaConditionExcelFormula(
  apiRef: RefObject<GridPrivateApiPremium>,
  formula: string,
  fieldToColumnLetter: Map<string, string>,
  rowNumber: number,
): string | null {
  const cache = apiRef.current.caches.formula;
  if (cache === undefined || typeof formula !== 'string') {
    return null;
  }
  const ast = getSameRowAst(cache, formula);
  if (ast === null) {
    return null;
  }
  const { formattedRefs } = getStaticDependencies(ast);
  // Excel reads the exported cell: raw values for these types, and the unformatted
  // result of a formatted formula cell. `FORMATTED()` would compare something else.
  const columnsLookup = gridColumnLookupSelector(apiRef);
  for (const ref of formattedRefs) {
    const colDef = ref.type === 'fieldRef' ? columnsLookup[ref.field] : undefined;
    if (
      colDef !== undefined &&
      ((colDef.type !== undefined && RAW_EXPORT_COLUMN_TYPES.has(colDef.type)) ||
        (colDef.allowFormulas && colDef.valueFormatter !== undefined))
    ) {
      return null;
    }
  }
  const serialized = serializeFormulaAstToExcel(ast, {
    resolveColumn: (selector) => {
      const letter =
        selector.kind === 'field' ? fieldToColumnLetter.get(selector.field) : undefined;
      return letter === undefined ? null : { letter, absolute: false };
    },
    resolveRow: () => null,
    resolveRangeWindow: () => null,
    ownerRowNumber: rowNumber,
    firstDataRowNumber: rowNumber,
    lastDataRowNumber: rowNumber,
  });
  return serialized.hasRefError ? null : serialized.formula;
}
