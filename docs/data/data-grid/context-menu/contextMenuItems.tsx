import * as React from 'react';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ContentCutIcon from '@mui/icons-material/ContentCut';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import FilterAltIcon from '@mui/icons-material/FilterAlt';
import {
  GRID_CHECKBOX_SELECTION_FIELD,
  gridExpandedSortedRowIdsSelector,
  gridFilterModelSelector,
} from '@mui/x-data-grid';
import type { GridFilterItem, GridRowId, GridRowModel } from '@mui/x-data-grid';
import type {
  GridContextMenuContext,
  GridContextMenuItem,
} from './useGridContextMenu';

function isDataCell(context: GridContextMenuContext) {
  return context.field !== GRID_CHECKBOX_SELECTION_FIELD;
}

// Same output as Ctrl+C on a range of cells: tab-separated formatted values, one line per
// row. The cells of the block that are not selected are left empty.
function getCellsAsText(context: GridContextMenuContext, includeHeaders: boolean) {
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

export function getEditableCells({ api, targetCells }: GridContextMenuContext) {
  return targetCells.filter(({ id, field }) =>
    api.isCellEditable(api.getCellParams(id, field)),
  );
}

function clearCells(context: GridContextMenuContext) {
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
  // `updateRows()` does not call `processRowUpdate()`: also save the rows on your server
  // from here. The Data Grid (MIT) accepts one row per `updateRows()` call.
  rows.forEach((row) => {
    api.updateRows([row]);
  });
}

function withCount(context: GridContextMenuContext, one: string, many: string) {
  const count = context.targetRowIds.length;
  return count > 1 ? many.replace('{count}', String(count)) : one;
}

// Same output as Ctrl+C on rows: tab-separated values, one line per row.
function getRowsAsText(context: GridContextMenuContext, includeHeaders: boolean) {
  return context.api.getDataAsCsv({
    getRowsToExport: () => context.targetRowIds,
    includeHeaders,
    delimiter: '\t',
    shouldAppendQuotes: false,
    escapeFormulas: false,
  });
}

export const cutCellsItem: GridContextMenuItem = {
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
export const copyCellItem: GridContextMenuItem = {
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

export const copyCellsWithHeadersItem: GridContextMenuItem = {
  key: 'copyCellsWithHeaders',
  label: 'Copy with headers',
  visible: isDataCell,
  onClick: (context) => {
    navigator.clipboard.writeText(getCellsAsText(context, true));
  },
};

export const copyRowsItem: GridContextMenuItem = {
  key: 'copyRows',
  label: (context) => withCount(context, 'Copy row', 'Copy {count} rows'),
  shortcut: (context) =>
    context.selectedRowIds.includes(context.id) ? 'C' : undefined,
  onClick: (context) => {
    navigator.clipboard.writeText(getRowsAsText(context, false));
  },
};

export const copyRowsWithHeadersItem: GridContextMenuItem = {
  key: 'copyRowsWithHeaders',
  label: (context) =>
    withCount(context, 'Copy row with headers', 'Copy {count} rows with headers'),
  onClick: (context) => {
    navigator.clipboard.writeText(getRowsAsText(context, true));
  },
};

export const editCellItem: GridContextMenuItem = {
  key: 'editCell',
  label: 'Edit cell',
  icon: <EditIcon fontSize="small" />,
  visible: isDataCell,
  disabled: (context) => !context.isEditable,
  onClick: ({ api, id, field }) => {
    api.startCellEditMode({ id, field });
  },
};

// The operator that keeps the rows with the same value, for the column types that have one.
const EQUALITY_OPERATORS: Record<string, string> = {
  string: 'equals',
  number: '=',
  singleSelect: 'is',
};

function getValueFilterItem(context: GridContextMenuContext): GridFilterItem | null {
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

export const filterByValueItem: GridContextMenuItem = {
  key: 'filterByValue',
  label: 'Filter by this value',
  icon: <FilterAltIcon fontSize="small" />,
  visible: (context) => getValueFilterItem(context) !== null,
  onClick: (context) => {
    const { api } = context;
    // Replaces the filters, because the Data Grid (MIT) accepts one filter at a time.
    // To keep the filters of the other columns with the Data Grid Pro, call
    // `api.upsertFilterItem()` with the same item instead.
    api.setFilterModel({
      ...gridFilterModelSelector({ current: api }),
      items: [getValueFilterItem(context)!],
    });
  },
};

export const exportCsvItem: GridContextMenuItem = {
  key: 'exportCsv',
  label: 'Download as CSV',
  onClick: ({ api }) => api.exportDataAsCsv(),
};

export const exportPrintItem: GridContextMenuItem = {
  key: 'exportPrint',
  label: 'Print',
  onClick: ({ api }) => api.exportDataAsPrint(),
};

export const exportItem: GridContextMenuItem = {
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
  children: [exportCsvItem, exportPrintItem],
};

export const deleteRowsItem: GridContextMenuItem = {
  key: 'deleteRows',
  label: (context) => withCount(context, 'Delete row', 'Delete {count} rows'),
  icon: <DeleteIcon fontSize="small" />,
  color: 'error',
  onClick: ({ api, field, targetRowIds }) => {
    // Move the focus to the closest row that stays, so the keyboard user is not left
    // without a focused cell.
    const rowIds = gridExpandedSortedRowIdsSelector({ current: api });
    const isKept = (rowId: (typeof rowIds)[number]) => !targetRowIds.includes(rowId);
    const lastIndex = rowIds.indexOf(targetRowIds[targetRowIds.length - 1]);
    const nextRowId =
      rowIds.slice(lastIndex + 1).find(isKept) ??
      rowIds.slice(0, lastIndex).reverse().find(isKept);

    // `updateRows()` does not call `processRowUpdate()`: also delete the rows on your
    // server from here. The Data Grid (MIT) accepts one row per `updateRows()` call.
    targetRowIds.forEach((id) => {
      api.updateRows([{ id, _action: 'delete' }]);
    });
    if (nextRowId != null) {
      api.setCellFocus(nextRowId, field);
    }
  },
};
