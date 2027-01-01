import * as React from 'react';
import AddIcon from '@mui/icons-material/Add';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ContentCutIcon from '@mui/icons-material/ContentCut';
import ContentPasteIcon from '@mui/icons-material/ContentPaste';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import FunctionsIcon from '@mui/icons-material/Functions';
import PinIcon from '@mui/icons-material/Pin';
import PushPinIcon from '@mui/icons-material/PushPin';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';
import WorkspacesIcon from '@mui/icons-material/Workspaces';
import {
  GRID_CHECKBOX_SELECTION_FIELD,
  GridPinnedColumnPosition,
  gridCellFormulaResultSelector,
  gridColumnFieldsSelector,
  gridComputedColumnDefinitionSelector,
  gridExpandedSortedRowIdsSelector,
  gridFilterModelSelector,
  gridRowGroupingSanitizedModelSelector,
  gridRowSelectionCountSelector,
} from '@mui/x-data-grid-premium';
import type {
  GridApiPremium,
  GridFilterItem,
  GridRowId,
  GridRowModel,
} from '@mui/x-data-grid-premium';
import type {
  GridContextMenuContext,
  GridContextMenuItem,
} from './useGridContextMenu';

type Context = GridContextMenuContext<GridApiPremium>;
type Item = GridContextMenuItem<GridApiPremium>;

function isDataCell(context: Context) {
  return context.field !== GRID_CHECKBOX_SELECTION_FIELD;
}

// The utility columns (checkbox, grouping, detail toggle…) cannot be pinned or grouped
// from the menu.
function isDataColumn({ colDef }: Context) {
  return colDef.type !== 'custom' && colDef.type !== 'actions';
}

/* ------------------------------ Clipboard ------------------------------ */

// Same output as Ctrl+C on a range of cells: tab-separated formatted values, one line per
// row. The cells of the block that are not selected are left empty.
// If you use the `clipboardCopyCellDelimiter` or the `ignoreValueFormatterDuringExport`
// prop, apply the same change here.
function getCellsAsText(context: Context, includeHeaders: boolean) {
  const { api, targetCells } = context;
  const fieldsByRow = new Map<GridRowId, Set<string>>();
  targetCells.forEach(({ id, field }) => {
    fieldsByRow.set(id, (fieldsByRow.get(id) ?? new Set()).add(field));
  });
  const columns = api
    .getVisibleColumns()
    .filter((column) => targetCells.some((cell) => cell.field === column.field));

  const lines = Array.from(fieldsByRow, ([id, fields]) =>
    columns
      .map(({ field }) =>
        fields.has(field)
          ? String(api.getCellParams(id, field).formattedValue ?? '')
          : '',
      )
      .join('\t'),
  );
  if (includeHeaders) {
    lines.unshift(
      columns.map((column) => column.headerName ?? column.field).join('\t'),
    );
  }
  return lines.join('\r\n');
}

function getEmptyValue(type: string | undefined) {
  if (type === 'boolean') {
    return false;
  }
  return type === 'number' || type === 'date' || type === 'dateTime' ? null : '';
}

function getEditableCells({ api, targetCells }: Context) {
  return targetCells.filter(({ id, field }) =>
    api.isCellEditable(api.getCellParams(id, field)),
  );
}

function clearCells(context: Context) {
  const { api } = context;
  const rows = new Map<GridRowId, GridRowModel>();
  getEditableCells(context).forEach(({ id, field }) => {
    const row = rows.get(id) ?? api.getRow(id)!;
    const { colDef } = api.getCellParams(id, field);
    const value = getEmptyValue(colDef.type);
    rows.set(
      id,
      colDef.valueSetter
        ? colDef.valueSetter(value, row, colDef, { current: api })
        : { ...row, [field]: value },
    );
  });
  // `updateRows()` does not call `processRowUpdate()` and is not an undo step: also save
  // the rows on your server from here.
  api.updateRows(Array.from(rows.values()));
}

// The Data Grid has no keyboard shortcut for this action, so the item shows no hint.
export const cutCellsItem: Item = {
  key: 'cutCells',
  label: 'Cut',
  icon: <ContentCutIcon fontSize="small" />,
  visible: isDataCell,
  disabled: (context) => getEditableCells(context).length === 0,
  onClick: (context) => {
    // The cells are only cleared once their content is in the clipboard.
    navigator.clipboard
      .writeText(getCellsAsText(context, false))
      .then(() => clearCells(context));
  },
};

// Copies the cell that was right-clicked, or the selected cells when it is one of them.
export const copyCellItem: Item = {
  key: 'copyCell',
  label: 'Copy',
  icon: <ContentCopyIcon fontSize="small" />,
  // Ctrl+C copies the selected cells when there is more than one, then the selected rows,
  // then the focused cell.
  shortcut: (context) =>
    context.targetCells.length > 1 || context.selectedRowIds.length === 0
      ? 'C'
      : undefined,
  visible: isDataCell,
  onClick: (context) => {
    navigator.clipboard.writeText(getCellsAsText(context, false));
  },
};

export const copyCellsWithHeadersItem: Item = {
  key: 'copyCellsWithHeaders',
  label: 'Copy with headers',
  visible: isDataCell,
  onClick: (context) => {
    navigator.clipboard.writeText(getCellsAsText(context, true));
  },
};

// Ctrl+V writes into the selected cells when there is more than one. Otherwise, a text with
// several values goes to the selected rows, not to the cell that was right-clicked.
function isPasteForSelectedRows({ api, targetCells }: Context) {
  return (
    targetCells.length === 1 && gridRowSelectionCountSelector({ current: api }) > 0
  );
}

/**
 * Runs the same paste as Ctrl+V, into the selected cells or from the cell that was
 * right-clicked. Disabled when the paste could go to the selected rows instead: the text is
 * only known after the click.
 * The browser decides if the page can read the clipboard: Chrome asks for the permission
 * once, Firefox and Safari show a "Paste" button each time, and an iframe needs the
 * `clipboard-read` permission. `onBlocked` is called when the read is refused.
 */
export function createPasteItem(onBlocked: () => void): Item {
  return {
    key: 'paste',
    label: 'Paste',
    icon: <ContentPasteIcon fontSize="small" />,
    shortcut: 'V',
    visible: isDataCell,
    disabled: (context) =>
      isPasteForSelectedRows(context) || getEditableCells(context).length === 0,
    onClick: ({ api, id, field }) => {
      navigator.clipboard.readText().then((text) => {
        // The paste starts from the focused cell, which the Data Grid clears when a
        // menu item is clicked.
        api.setCellFocus(id, field);
        api.pasteText(text);
      }, onBlocked);
    },
  };
}

/* ------------------------------ Formulas ------------------------------ */

function getFormulaResult(context: Context, id: GridRowId, field: string) {
  return gridCellFormulaResultSelector({ current: context.api }, { id, field });
}

/**
 * Returns `true` when the row stores a formula for the cell that was right-clicked.
 * The cells of a computed column are not formula cells: their formula belongs to the column.
 */
export function isFormulaCell(context: Context) {
  return (
    !context.colDef.computed &&
    getFormulaResult(context, context.id, context.field) !== null
  );
}

// The target cells that hold a formula with a valid result and can be edited.
function getConvertibleCells(context: Context) {
  const { api, targetCells } = context;
  return targetCells.flatMap(({ id, field }) => {
    const cellParams = api.getCellParams(id, field);
    const result = cellParams.colDef.computed
      ? null
      : getFormulaResult(context, id, field);
    return result?.type === 'value' && api.isCellEditable(cellParams)
      ? [{ id, field, value: result.value }]
      : [];
  });
}

export const editFormulaItem: Item = {
  key: 'editFormula',
  label: 'Edit formula',
  icon: <FunctionsIcon fontSize="small" />,
  visible: isFormulaCell,
  disabled: (context) => !context.isEditable,
  onClick: ({ api, id, field }) => {
    api.startCellEditMode({ id, field });
  },
};

export const copyFormulaItem: Item = {
  key: 'copyFormula',
  label: 'Copy formula',
  visible: isFormulaCell,
  onClick: ({ row, field }) => {
    // The row holds the text of the formula, the cell shows its result.
    // With `formulaA1Notation`, this is the stored text (`=REF(COLUMN("total"), ROW(1))`),
    // not the A1 text of the editor (`=E1`). Both give the same formula when pasted.
    navigator.clipboard.writeText(String(row[field]));
  },
};

export const convertFormulaToValueItem: Item = {
  key: 'convertFormulaToValue',
  label: (context) => {
    const count = getConvertibleCells(context).length;
    return count > 1 ? `Convert ${count} formulas to values` : 'Convert to value';
  },
  icon: <PinIcon fontSize="small" />,
  // A formula with an error has no value to keep.
  visible: (context) =>
    isFormulaCell(context) &&
    getFormulaResult(context, context.id, context.field)!.type === 'value',
  disabled: (context) => getConvertibleCells(context).length === 0,
  onClick: (context) => {
    const { api } = context;
    const rows = new Map<GridRowId, GridRowModel>();
    getConvertibleCells(context).forEach(({ id, field, value }) => {
      rows.set(id, { ...(rows.get(id) ?? api.getRow(id)!), [field]: value });
    });
    // Editing a formula cell with its own result keeps the formula, so the rows are
    // updated directly. `updateRows()` does not call `processRowUpdate()` and is not an
    // undo step: also save the rows on your server from here.
    api.updateRows(Array.from(rows.values()));
  },
};

/* --------------------------- Computed columns --------------------------- */

export function isComputedCell(context: Context) {
  return context.colDef.computed === true;
}

function isComputedColumnLocked({ api, field }: Context) {
  const definition = gridComputedColumnDefinitionSelector({ current: api }, field);
  return definition?.editable === false;
}

export const editComputedColumnItem: Item = {
  key: 'editComputedColumn',
  // A locked computed column opens in a read-only editor.
  label: (context) =>
    isComputedColumnLocked(context)
      ? 'View computed column'
      : 'Edit computed column',
  icon: <FunctionsIcon fontSize="small" />,
  visible: isComputedCell,
  onClick: ({ api, id, field }) => {
    // A click on a menu item clears the focused cell of the Data Grid. Restore it, so the
    // focus has a cell to return to when the editor closes.
    api.setCellFocus(id, field);
    // The editor previews the formula with the row that was right-clicked.
    api.showComputedColumnEditor(field, { sampleRowId: id });
  },
};

export const addComputedColumnItem: Item = {
  key: 'addComputedColumn',
  label: 'Add computed column',
  icon: <AddIcon fontSize="small" />,
  // Only on the computed columns, to keep the menu of the other cells short.
  visible: isComputedCell,
  onClick: ({ api, id, field }) => {
    api.setCellFocus(id, field);
    // The new column is inserted right after the column that was right-clicked.
    api.showComputedColumnEditor(null, {
      columnIndex: gridColumnFieldsSelector({ current: api }).indexOf(field) + 1,
    });
  },
};

export const removeComputedColumnItem: Item = {
  key: 'removeComputedColumn',
  label: 'Remove computed column',
  icon: <DeleteIcon fontSize="small" />,
  color: 'error',
  visible: (context) => isComputedCell(context) && !isComputedColumnLocked(context),
  onClick: ({ api, id, field }) => {
    // Move the focus to the previous column, so the keyboard user is not left without a
    // focused cell.
    const fields = api.getVisibleColumns().map((column) => column.field);
    const index = fields.indexOf(field);
    const nextField = fields[index - 1] ?? fields[index + 1];
    // `undoable` makes the removal an undo step, like the same action of the column menu.
    api.removeComputedColumn(field, { undoable: true });
    if (nextField) {
      api.setCellFocus(id, nextField);
    }
  },
};

/* ------------------------------ Cell and row ------------------------------ */

export const editCellItem: Item = {
  key: 'editCell',
  label: 'Edit cell',
  icon: <EditIcon fontSize="small" />,
  visible: isDataCell,
  disabled: (context) => !context.isEditable,
  onClick: ({ api, id, field }) => {
    api.startCellEditMode({ id, field });
  },
};

export const deleteRowsItem: Item = {
  key: 'deleteRows',
  label: ({ targetRowIds }) =>
    targetRowIds.length > 1 ? `Delete ${targetRowIds.length} rows` : 'Delete row',
  icon: <DeleteIcon fontSize="small" />,
  color: 'error',
  // The group rows and the pinned rows are not part of the `rows` prop.
  visible: ({ cellParams }) => cellParams.rowNode.type === 'leaf',
  onClick: ({ api, field, targetRowIds }) => {
    // Move the focus to the closest row that stays, so the keyboard user is not left
    // without a focused cell.
    const rowIds = gridExpandedSortedRowIdsSelector({ current: api });
    const isKept = (rowId: GridRowId) =>
      !targetRowIds.includes(rowId) && api.getRowNode(rowId)?.type === 'leaf';
    const lastIndex = rowIds.indexOf(targetRowIds[targetRowIds.length - 1]);
    const nextRowId =
      rowIds.slice(lastIndex + 1).find(isKept) ??
      rowIds.slice(0, lastIndex).reverse().find(isKept);

    // `updateRows()` does not call `processRowUpdate()` and is not an undo step: also
    // delete the rows on your server from here.
    api.updateRows(targetRowIds.map((id) => ({ id, _action: 'delete' })));
    if (nextRowId != null) {
      api.setCellFocus(nextRowId, field);
    }
  },
};

/* --------------------- Filtering, pinning, grouping --------------------- */

// The operator that keeps the rows with the same value, for the column types that have one.
const EQUALITY_OPERATORS: Record<string, string> = {
  string: 'equals',
  number: '=',
  singleSelect: 'is',
};

function getValueFilterItem(context: Context): GridFilterItem | null {
  const { colDef, cellParams } = context;
  const operator = EQUALITY_OPERATORS[colDef.type ?? 'string'];
  const { value } = cellParams;
  if (
    !colDef.filterable ||
    !colDef.filterOperators?.some(
      (filterOperator) => filterOperator.value === operator,
    ) ||
    cellParams.rowNode.type !== 'leaf' ||
    value == null ||
    value === ''
  ) {
    return null;
  }
  return { id: colDef.field, field: colDef.field, operator, value };
}

export const filterByValueItem: Item = {
  key: 'filterByValue',
  label: 'Filter by this value',
  icon: <FilterAltIcon fontSize="small" />,
  visible: (context) => getValueFilterItem(context) !== null,
  onClick: (context) => {
    const { api } = context;
    // Replaces the current filters. To keep the filters of the other columns, call
    // `api.upsertFilterItem()` with the same item instead.
    api.setFilterModel({
      ...gridFilterModelSelector({ current: api }),
      items: [getValueFilterItem(context)!],
    });
  },
};

// A submenu that only lists the positions the column is not pinned to yet.
export const pinColumnItem: Item = {
  key: 'pinColumn',
  label: 'Pin column',
  icon: <PushPinIcon fontSize="small" />,
  visible: (context) => isDataColumn(context) && context.colDef.pinnable !== false,
  children: [
    {
      key: 'pinColumnLeft',
      label: 'Pin to left',
      visible: ({ api, field }) => api.isColumnPinned(field) !== 'left',
      onClick: ({ api, field }) =>
        api.pinColumn(field, GridPinnedColumnPosition.LEFT),
    },
    {
      key: 'pinColumnRight',
      label: 'Pin to right',
      visible: ({ api, field }) => api.isColumnPinned(field) !== 'right',
      onClick: ({ api, field }) =>
        api.pinColumn(field, GridPinnedColumnPosition.RIGHT),
    },
    {
      key: 'unpinColumn',
      label: 'Unpin',
      visible: ({ api, field }) => api.isColumnPinned(field) !== false,
      onClick: ({ api, field }) => api.unpinColumn(field),
    },
  ],
};

function getRowGroupingModel({ api }: Context) {
  return gridRowGroupingSanitizedModelSelector({ current: api });
}

// The grouping criterion of a group row, or of a cell that belongs to a grouped column.
function getGroupingField(context: Context) {
  const { rowNode } = context.cellParams;
  if (rowNode.type === 'group') {
    return rowNode.groupingField;
  }
  return getRowGroupingModel(context).includes(context.field) ? context.field : null;
}

export const groupByColumnItem: Item = {
  key: 'groupByColumn',
  label: ({ colDef }) => `Group by ${colDef.headerName ?? colDef.field}`,
  icon: <WorkspacesIcon fontSize="small" />,
  visible: (context) =>
    isDataColumn(context) &&
    context.colDef.groupable !== false &&
    context.cellParams.rowNode.type === 'leaf' &&
    !getRowGroupingModel(context).includes(context.field),
  onClick: ({ api, field }) => api.addRowGroupingCriteria(field),
};

export const stopGroupingItem: Item = {
  key: 'stopGrouping',
  label: (context) => {
    const groupingField = getGroupingField(context)!;
    const column = context.api.getColumn(groupingField);
    return `Stop grouping by ${column?.headerName ?? groupingField}`;
  },
  icon: <WorkspacesIcon fontSize="small" />,
  visible: (context) => getGroupingField(context) != null,
  onClick: (context) => {
    const { api, id, field, cellParams } = context;
    const groupingField = getGroupingField(context)!;
    if (cellParams.rowNode.type === 'group') {
      // The group row is about to be removed: move the focus to its first row.
      const [firstRowId] = api.getRowGroupChildren({ groupId: id });
      if (firstRowId != null) {
        api.setCellFocus(firstRowId, groupingField);
      }
    } else {
      api.setCellFocus(id, field);
    }
    api.removeRowGroupingCriteria(groupingField);
  },
};

// Also works on the group rows of the tree data.
export const toggleRowExpansionItem: Item = {
  key: 'toggleRowExpansion',
  label: ({ cellParams }) =>
    cellParams.rowNode.type === 'group' && cellParams.rowNode.childrenExpanded
      ? 'Collapse group'
      : 'Expand group',
  icon: <UnfoldMoreIcon fontSize="small" />,
  visible: ({ cellParams }) => cellParams.rowNode.type === 'group',
  onClick: ({ api, id, cellParams }) => {
    const { rowNode } = cellParams;
    if (rowNode.type === 'group') {
      api.setRowChildrenExpansion(id, !rowNode.childrenExpanded);
    }
  },
};

/* ------------------------------ Export ------------------------------ */

export const exportItem: Item = {
  key: 'export',
  // The exports only contain the selected rows when there are some.
  label: ({ selectedRowIds }) => {
    if (selectedRowIds.length === 0) {
      return 'Export';
    }
    return selectedRowIds.length === 1
      ? 'Export selected row'
      : `Export ${selectedRowIds.length} selected rows`;
  },
  icon: <FileDownloadIcon fontSize="small" />,
  children: [
    {
      key: 'exportCsv',
      label: 'Download as CSV',
      onClick: ({ api }) => api.exportDataAsCsv(),
    },
    {
      key: 'exportExcel',
      label: 'Download as Excel',
      onClick: ({ api }) => api.exportDataAsExcel(),
    },
    {
      key: 'exportPrint',
      label: 'Print',
      onClick: ({ api }) => api.exportDataAsPrint(),
    },
  ],
};
