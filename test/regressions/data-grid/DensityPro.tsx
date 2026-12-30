import * as React from 'react';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import { DataGridPro } from '@mui/x-data-grid-pro';
import type { DataGridProProps, GridColDef } from '@mui/x-data-grid-pro';
import { unstable_enhanceDensity as enhanceDataGridDensity } from '@mui/x-data-grid-pro/density';

const theme = enhanceDataGridDensity(enhanceMaterialDensity(createTheme()));

const treeRows = [
  { id: 1, path: ['Design'], score: 85 },
  { id: 2, path: ['Design', 'Ava Martin'], score: 82 },
  { id: 3, path: ['Design', 'Lucas Silva'], score: 88 },
  { id: 4, path: ['Engineering'], score: 84 },
  { id: 5, path: ['Engineering', 'Liam Chen'], score: 91 },
];

const treeColumns: GridColDef[] = [{ field: 'score', headerName: 'Score', type: 'number' }];

const getTreeDataPath: DataGridProProps['getTreeDataPath'] = (row) => row.path;

const setTreeDataPath: DataGridProProps['setTreeDataPath'] = (path, row) => ({ ...row, path });

const rows = [
  { id: 1, name: 'Ava Martin', team: 'Design', score: 82 },
  { id: 2, name: 'Liam Chen', team: 'Engineering', score: 91 },
  { id: 3, name: 'Noah Patel', team: 'Engineering', score: 77 },
];

const columns: GridColDef[] = [
  { field: 'name', headerName: 'Name', width: 160 },
  { field: 'team', headerName: 'Team', width: 160 },
  { field: 'score', headerName: 'Score', type: 'number', width: 120 },
];

export default function DensityPro() {
  return (
    <ThemeProvider theme={theme}>
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ height: 380 }}>
          <DataGridPro
            rows={treeRows}
            columns={treeColumns}
            treeData
            getTreeDataPath={getTreeDataPath}
            setTreeDataPath={setTreeDataPath}
            defaultGroupingExpansionDepth={-1}
            headerFilters
            rowReordering
          />
        </div>
        <div style={{ height: 220 }}>
          <DataGridPro
            rows={rows}
            columns={columns}
            hideFooter
            initialState={{
              sorting: {
                sortModel: [
                  { field: 'team', sort: 'asc' },
                  { field: 'score', sort: 'desc' },
                ],
              },
            }}
          />
        </div>
      </div>
    </ThemeProvider>
  );
}
