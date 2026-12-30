import * as React from 'react';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import { DataGrid } from '@mui/x-data-grid';
import type { GridColDef, GridRowSelectionModel } from '@mui/x-data-grid';
import { unstable_enhanceDensity as enhanceDataGridDensity } from '@mui/x-data-grid/density';

const theme = enhanceDataGridDensity(enhanceMaterialDensity(createTheme()));

const rows = [
  { id: 1, name: 'Ava Martin', team: 'Design' },
  { id: 2, name: 'Liam Chen', team: 'Engineering' },
  { id: 3, name: 'Noah Patel', team: 'Engineering' },
];

const columns: GridColDef[] = [
  { field: 'name', headerName: 'Name', width: 160 },
  { field: 'team', headerName: 'Team', width: 160 },
];

const rowSelectionModel: GridRowSelectionModel = { type: 'include', ids: new Set([1, 3]) };

export default function DensityStates() {
  return (
    <ThemeProvider theme={theme}>
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ height: 200 }}>
          <DataGrid rows={[]} columns={columns} />
        </div>
        <div style={{ height: 280 }}>
          <DataGrid
            rows={rows}
            columns={columns}
            checkboxSelection
            rowSelectionModel={rowSelectionModel}
          />
        </div>
      </div>
    </ThemeProvider>
  );
}
