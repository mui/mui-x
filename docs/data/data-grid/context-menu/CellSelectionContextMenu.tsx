import * as React from 'react';
import { DataGridPremium, useGridApiRef } from '@mui/x-data-grid-premium';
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
} from './contextMenuItems';

const exportExcelItem: GridContextMenuItem<GridApiPremium> = {
  key: 'exportExcel',
  label: 'Download as Excel',
  onClick: ({ api }) => api.exportDataAsExcel(),
};

const items: GridContextMenuEntry<GridApiPremium>[] = [
  cutCellsItem,
  copyCellItem,
  copyCellsWithHeadersItem,
  copyRowsItem,
  'divider',
  editCellItem,
  'divider',
  { ...exportItem, children: [exportCsvItem, exportExcelItem, exportPrintItem] },
  'divider',
  deleteRowsItem,
];

export default function CellSelectionContextMenu() {
  const apiRef = useGridApiRef();
  const { data, loading } = useDemoData({
    dataSet: 'Commodity',
    rowLength: 20,
    maxColumns: 8,
    editable: true,
  });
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
    </div>
  );
}
