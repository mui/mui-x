import * as React from 'react';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import {
  GRID_CHECKBOX_SELECTION_FIELD,
  gridExpandedSortedRowIdsSelector,
} from '@mui/x-data-grid';
import type {
  GridContextMenuContext,
  GridContextMenuItem,
} from './useGridContextMenu';

function isDataCell(context: GridContextMenuContext) {
  return context.field !== GRID_CHECKBOX_SELECTION_FIELD;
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

export const copyCellItem: GridContextMenuItem = {
  key: 'copyCell',
  label: 'Copy',
  icon: <ContentCopyIcon fontSize="small" />,
  // Ctrl+C copies the selected rows when there are some, the focused cell otherwise.
  shortcut: (context) => (context.selectedRowIds.length === 0 ? 'C' : undefined),
  visible: isDataCell,
  onClick: (context) => {
    navigator.clipboard.writeText(String(context.cellParams.formattedValue ?? ''));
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

export const exportItem: GridContextMenuItem = {
  key: 'export',
  label: 'Export',
  icon: <FileDownloadIcon fontSize="small" />,
  children: [
    {
      key: 'exportCsv',
      label: 'Download as CSV',
      onClick: ({ api }) => api.exportDataAsCsv(),
    },
    {
      key: 'exportPrint',
      label: 'Print',
      onClick: ({ api }) => api.exportDataAsPrint(),
    },
  ],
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
