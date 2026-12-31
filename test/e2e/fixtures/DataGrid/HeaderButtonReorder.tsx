import * as React from 'react';
import IconButton from '@mui/material/IconButton';
import { DataGridPro } from '@mui/x-data-grid-pro';

const rows = [{ id: 0, brand: 'Nike', year: 1990 }];

const columns = [
  {
    field: 'brand',
    width: 140,
    renderHeader: () => (
      <React.Fragment>
        <span>brand</span>
        <IconButton size="small">info</IconButton>
      </React.Fragment>
    ),
  },
  { field: 'year', width: 140 },
];

export default function HeaderButtonReorder() {
  return (
    <div style={{ width: 300, height: 300 }}>
      <DataGridPro rows={rows} columns={columns} />
    </div>
  );
}
