import * as React from 'react';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import { DataGrid, GridPreferencePanelsValue } from '@mui/x-data-grid';
import type { GridColDef } from '@mui/x-data-grid';
import { unstable_enhanceDensity as enhanceDataGridDensity } from '@mui/x-data-grid/density';

const theme = enhanceDataGridDensity(enhanceMaterialDensity(createTheme()));

const rows = [
  { id: 1, name: 'Ava Martin', team: 'Design', score: 82 },
  { id: 2, name: 'Liam Chen', team: 'Engineering', score: 91 },
  { id: 3, name: 'Noah Patel', team: 'Engineering', score: 77 },
];

const columns: GridColDef[] = [
  { field: 'name', headerName: 'Name', width: 140 },
  { field: 'team', headerName: 'Team', width: 130 },
  { field: 'score', headerName: 'Score', type: 'number', width: 90 },
];

export default function DensityColumnsPanel() {
  return (
    <ThemeProvider theme={theme}>
      <div style={{ width: '100%', height: 400 }}>
        <DataGrid
          rows={rows}
          columns={columns}
          showToolbar
          label="Employees"
          initialState={{
            preferencePanel: { open: true, openedPanelValue: GridPreferencePanelsValue.columns },
          }}
        />
      </div>
    </ThemeProvider>
  );
}
