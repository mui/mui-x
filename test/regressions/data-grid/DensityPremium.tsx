import * as React from 'react';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import { DataGridPremium, GridSidebarValue } from '@mui/x-data-grid-premium';
import type { GridColDef } from '@mui/x-data-grid-premium';
import { unstable_enhanceDensity as enhanceDataGridDensity } from '@mui/x-data-grid-premium/density';

const theme = enhanceDataGridDensity(enhanceMaterialDensity(createTheme()));

const rows = [
  { id: 1, name: 'Ava Martin', team: 'Design', score: 82 },
  { id: 2, name: 'Liam Chen', team: 'Engineering', score: 91 },
  { id: 3, name: 'Noah Patel', team: 'Engineering', score: 77 },
  { id: 4, name: 'Lucas Silva', team: 'Design', score: 88 },
];

const columns: GridColDef[] = [
  { field: 'name', headerName: 'Name', width: 140 },
  { field: 'team', headerName: 'Team', width: 130 },
  { field: 'score', headerName: 'Score', type: 'number', width: 90 },
];

export default function DensityPremium() {
  return (
    <ThemeProvider theme={theme}>
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ height: 340 }}>
          <DataGridPremium
            rows={rows}
            columns={columns}
            defaultGroupingExpansionDepth={-1}
            hideFooter
            initialState={{ rowGrouping: { model: ['team'] } }}
          />
        </div>
        <div style={{ height: 460 }}>
          <DataGridPremium
            rows={rows}
            columns={columns}
            showToolbar
            initialState={{ sidebar: { open: true, value: GridSidebarValue.Pivot } }}
          />
        </div>
      </div>
    </ThemeProvider>
  );
}
