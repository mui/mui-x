import * as React from 'react';
import { DataGridPremium, useGridApiRef } from '@mui/x-data-grid-premium';
import type { GridCellSelectionModel } from '@mui/x-data-grid-premium';

const rows = [
  { id: 0, name: 'Corn', price: 4 },
  { id: 1, name: 'Oats', price: 3 },
  { id: 2, name: 'Wheat', price: 6 },
];

const columns = [
  { field: 'name', width: 120 },
  { field: 'price', width: 120 },
];

const cellSelectionModel: GridCellSelectionModel = {
  0: { name: true },
  2: { name: true },
};

export default function DataGridCellSelectionFocus() {
  const apiRef = useGridApiRef();

  React.useEffect(() => {
    apiRef.current?.setCellFocus(2, 'name');
  }, [apiRef]);

  return (
    <div style={{ width: 300 }}>
      <DataGridPremium
        apiRef={apiRef}
        rows={rows}
        columns={columns}
        cellSelection
        cellSelectionModel={cellSelectionModel}
        disableRowSelectionOnClick
        hideFooter
        autoHeight
      />
    </div>
  );
}
