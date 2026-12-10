import * as React from 'react';
import { DataGrid, useGridApiRef } from '@mui/x-data-grid';
import { useDemoData } from '@mui/x-data-grid-generator';
import { GridContextMenu } from './GridContextMenu';
import { useGridContextMenu } from './useGridContextMenu';
import type { GridContextMenuEntry } from './useGridContextMenu';
import {
  copyCellItem,
  copyRowsItem,
  copyRowsWithHeadersItem,
  deleteRowsItem,
  editCellItem,
  exportItem,
} from './contextMenuItems';

const items: GridContextMenuEntry[] = [
  copyCellItem,
  copyRowsItem,
  copyRowsWithHeadersItem,
  'divider',
  editCellItem,
  'divider',
  exportItem,
  'divider',
  deleteRowsItem,
];

export default function CellContextMenu() {
  const apiRef = useGridApiRef();
  const { data, loading } = useDemoData({
    dataSet: 'Commodity',
    rowLength: 20,
    maxColumns: 6,
    editable: true,
  });
  const contextMenu = useGridContextMenu(apiRef, items);

  return (
    <div style={{ height: 400, width: '100%' }}>
      <DataGrid
        apiRef={apiRef}
        {...data}
        loading={loading}
        checkboxSelection
        disableRowSelectionOnClick
        {...contextMenu.gridProps}
      />
      <GridContextMenu {...contextMenu.menuProps} />
    </div>
  );
}
