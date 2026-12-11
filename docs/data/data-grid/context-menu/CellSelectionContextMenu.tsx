import * as React from 'react';
import Snackbar from '@mui/material/Snackbar';
import ContentPasteIcon from '@mui/icons-material/ContentPaste';
import {
  DataGridPremium,
  GRID_CHECKBOX_SELECTION_FIELD,
  useGridApiRef,
} from '@mui/x-data-grid-premium';
import type { GridApiPremium } from '@mui/x-data-grid-premium';
import { useDemoData } from '@mui/x-data-grid-generator';
import { GridContextMenu } from './GridContextMenu';
import { useGridContextMenu } from './useGridContextMenu';
import type {
  GridContextMenuEntry,
  GridContextMenuItem,
} from './useGridContextMenu';
import {
  copyCellItem,
  copyCellsWithHeadersItem,
  copyRowsItem,
  cutCellsItem,
  deleteRowsItem,
  editCellItem,
  exportCsvItem,
  exportItem,
  exportPrintItem,
  getEditableCells,
} from './contextMenuItems';

const exportExcelItem: GridContextMenuItem<GridApiPremium> = {
  key: 'exportExcel',
  label: 'Download as Excel',
  onClick: ({ api }) => api.exportDataAsExcel(),
};

export default function CellSelectionContextMenu() {
  const apiRef = useGridApiRef();
  const { data, loading } = useDemoData({
    dataSet: 'Commodity',
    rowLength: 20,
    maxColumns: 8,
    editable: true,
  });
  const [pasteBlocked, setPasteBlocked] = React.useState(false);

  const items = React.useMemo<GridContextMenuEntry<GridApiPremium>[]>(() => {
    const pasteItem: GridContextMenuItem<GridApiPremium> = {
      key: 'paste',
      label: 'Paste',
      icon: <ContentPasteIcon fontSize="small" />,
      shortcut: 'V',
      visible: ({ field }) => field !== GRID_CHECKBOX_SELECTION_FIELD,
      disabled: (context) => getEditableCells(context).length === 0,
      onClick: ({ api, id, field }) => {
        navigator.clipboard.readText().then(
          (text) => {
            // The paste starts from the focused cell, like with Ctrl+V.
            api.setCellFocus(id, field);
            api.pasteText(text);
          },
          // The browser, or the user, did not allow the page to read the clipboard.
          () => setPasteBlocked(true),
        );
      },
    };

    return [
      cutCellsItem,
      copyCellItem,
      copyCellsWithHeadersItem,
      pasteItem,
      copyRowsItem,
      'divider',
      editCellItem,
      'divider',
      { ...exportItem, children: [exportCsvItem, exportExcelItem, exportPrintItem] },
      'divider',
      deleteRowsItem,
    ];
  }, []);

  const contextMenu = useGridContextMenu(apiRef, items);

  return (
    <div style={{ height: 400, width: '100%' }}>
      <DataGridPremium
        apiRef={apiRef}
        {...data}
        loading={loading}
        initialState={{
          ...data.initialState,
          pinnedColumns: { left: ['desk'] },
        }}
        cellSelection
        checkboxSelection
        disableRowSelectionOnClick
        {...contextMenu.gridProps}
      />
      <GridContextMenu {...contextMenu.menuProps} />
      <Snackbar
        open={pasteBlocked}
        onClose={() => setPasteBlocked(false)}
        autoHideDuration={5000}
        message="The browser blocked the access to the clipboard. Press Ctrl+V (⌘V on macOS) to paste."
      />
    </div>
  );
}
