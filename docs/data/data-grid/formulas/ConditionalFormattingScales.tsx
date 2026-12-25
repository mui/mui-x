import * as React from 'react';
import type {
  GridColDef,
  GridRowsProp,
  GridConditionalFormattingModel,
} from '@mui/x-data-grid-premium';
import { DataGridPremium } from '@mui/x-data-grid-premium';

const quarter = (field: string): GridColDef => ({
  field,
  headerName: field.toUpperCase(),
  type: 'number',
  width: 90,
  editable: true,
});

const columns: GridColDef[] = [
  { field: 'region', headerName: 'Region', width: 130 },
  quarter('q1'),
  quarter('q2'),
  quarter('q3'),
  quarter('q4'),
  {
    field: 'total',
    headerName: 'Total',
    type: 'number',
    width: 140,
    valueGetter: (value, row) => row.q1 + row.q2 + row.q3 + row.q4,
  },
  {
    field: 'growth',
    headerName: 'Growth (%)',
    type: 'number',
    width: 120,
    editable: true,
  },
];

const rows: GridRowsProp = [
  { id: 1, region: 'North', q1: 120, q2: 135, q3: 128, q4: 160, growth: 12 },
  { id: 2, region: 'South', q1: 95, q2: 88, q3: 102, q4: 110, growth: 4 },
  { id: 3, region: 'East', q1: 140, q2: 152, q3: 149, q4: 171, growth: 9 },
  { id: 4, region: 'West', q1: 60, q2: 58, q3: 55, q4: 49, growth: -8 },
  { id: 5, region: 'Central', q1: 80, q2: 92, q3: 97, q4: 105, growth: 6 },
  { id: 6, region: 'Islands', q1: 30, q2: 41, q3: 38, q4: 36, growth: -2 },
];

const conditionalFormatting: GridConditionalFormattingModel = [
  {
    type: 'colorScale',
    fields: ['q1', 'q2', 'q3', 'q4'],
    colors: ['#f8696b', '#ffeb84', '#63be7b'],
  },
  { type: 'dataBar', fields: ['total'], color: '#90caf9' },
  { type: 'iconSet', fields: ['growth'], iconSet: '3Arrows' },
];

export default function ConditionalFormattingScales() {
  return (
    <div style={{ height: 400, width: '100%' }}>
      <DataGridPremium
        rows={rows}
        columns={columns}
        conditionalFormatting={conditionalFormatting}
        showToolbar
        disablePivoting
      />
    </div>
  );
}
