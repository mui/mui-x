import * as React from 'react';
import { DataGridPremium, useGridApiRef } from '@mui/x-data-grid-premium';
import type {
  GridApiPremium,
  GridRowId,
  GridRowModel,
} from '@mui/x-data-grid-premium';
import { useDemoData } from '@mui/x-data-grid-generator';
import { GridContextMenu } from './GridContextMenu';
import { useGridContextMenu } from './useGridContextMenu';
import type { GridContextMenuEntry } from './useGridContextMenu';
import { copyCellItem, filterByValueItem } from './contextMenuItems';
import {
  createPinRowItem,
  groupByColumnItem,
  pinColumnItem,
  stopGroupingItem,
  toggleRowExpansionItem,
} from './viewContextMenuItems';
import type { RowPinPosition } from './viewContextMenuItems';

type PinnedRowIds = Record<RowPinPosition, GridRowId[]>;

export default function ViewContextMenu() {
  const apiRef = useGridApiRef();
  const { data, loading } = useDemoData({
    dataSet: 'Commodity',
    rowLength: 30,
    maxColumns: 8,
  });
  const [pinnedRowIds, setPinnedRowIds] = React.useState<PinnedRowIds>({
    top: [],
    bottom: [],
  });

  // The pinned rows are moved from the `rows` prop to the `pinnedRows` prop.
  const { rows, pinnedRows } = React.useMemo(() => {
    const result = {
      rows: [] as GridRowModel[],
      pinnedRows: { top: [] as GridRowModel[], bottom: [] as GridRowModel[] },
    };
    data.rows.forEach((row) => {
      if (pinnedRowIds.top.includes(row.id)) {
        result.pinnedRows.top.push(row);
      } else if (pinnedRowIds.bottom.includes(row.id)) {
        result.pinnedRows.bottom.push(row);
      } else {
        result.rows.push(row);
      }
    });
    return result;
  }, [data.rows, pinnedRowIds]);

  const items = React.useMemo<GridContextMenuEntry<GridApiPremium>[]>(() => {
    const pinRowItem = createPinRowItem({
      getPosition: (id) => {
        if (pinnedRowIds.top.includes(id)) {
          return 'top';
        }
        return pinnedRowIds.bottom.includes(id) ? 'bottom' : null;
      },
      setPosition: (id, position) => {
        setPinnedRowIds((prev) => {
          const next = {
            top: prev.top.filter((rowId) => rowId !== id),
            bottom: prev.bottom.filter((rowId) => rowId !== id),
          };
          if (position) {
            next[position].push(id);
          }
          return next;
        });
      },
    });

    return [
      copyCellItem,
      'divider',
      filterByValueItem,
      pinColumnItem,
      pinRowItem,
      'divider',
      groupByColumnItem,
      stopGroupingItem,
      toggleRowExpansionItem,
    ];
  }, [pinnedRowIds]);

  const contextMenu = useGridContextMenu(apiRef, items);

  return (
    <div style={{ height: 400, width: '100%' }}>
      <DataGridPremium
        apiRef={apiRef}
        {...data}
        rows={rows}
        pinnedRows={pinnedRows}
        loading={loading}
        initialState={{
          ...data.initialState,
          pinnedColumns: { left: ['desk'] },
          rowGrouping: { model: ['commodity'] },
        }}
        defaultGroupingExpansionDepth={-1}
        disableRowSelectionOnClick
        {...contextMenu.gridProps}
      />
      <GridContextMenu {...contextMenu.menuProps} />
    </div>
  );
}
