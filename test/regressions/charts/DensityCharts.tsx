import * as React from 'react';
import ZoomInIcon from '@mui/icons-material/ZoomIn';
import ZoomOutIcon from '@mui/icons-material/ZoomOut';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import { BarChart } from '@mui/x-charts/BarChart';
import { LineChart } from '@mui/x-charts/LineChart';
import { ScatterChart } from '@mui/x-charts/ScatterChart';
import { ContinuousColorLegend, PiecewiseColorLegend } from '@mui/x-charts/ChartsLegend';
import { Toolbar, ToolbarButton } from '@mui/x-charts/Toolbar';
import { unstable_enhanceDensity as enhanceChartsDensity } from '@mui/x-charts/density';

const theme = enhanceChartsDensity(enhanceMaterialDensity(createTheme()));
const months = ['Jan', 'Feb', 'Mar', 'Apr'];
const size = { width: 400, height: 260 };

function DensityToolbar() {
  return (
    <Toolbar>
      <ToolbarButton aria-label="Zoom in">
        <ZoomInIcon fontSize="small" />
      </ToolbarButton>
      <ToolbarButton aria-label="Zoom out">
        <ZoomOutIcon fontSize="small" />
      </ToolbarButton>
    </Toolbar>
  );
}

export default function DensityCharts() {
  return (
    <ThemeProvider theme={theme}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, max-content)', gap: 16 }}>
        <BarChart
          {...size}
          showToolbar
          slots={{ toolbar: DensityToolbar }}
          xAxis={[{ scaleType: 'band', data: months }]}
          series={[
            { data: [3, 5, 2, 6], label: 'Revenue' },
            { data: [2, 4, 3, 5], label: 'Costs' },
          ]}
        />
        <LineChart
          {...size}
          xAxis={[{ scaleType: 'point', data: months }]}
          series={[
            { data: [1, 4, 2, 5], label: 'Visits' },
            { data: [2, 3, 4, 3], label: 'Signups' },
          ]}
        />
        <ScatterChart
          {...size}
          series={[
            {
              label: 'Group A',
              data: [
                { x: 1, y: 2, id: 'a1' },
                { x: 2, y: 4, id: 'a2' },
                { x: 3, y: 3, id: 'a3' },
              ],
            },
            {
              label: 'Group B',
              data: [
                { x: 1, y: 5, id: 'b1' },
                { x: 2, y: 1, id: 'b2' },
                { x: 3, y: 4, id: 'b3' },
              ],
            },
          ]}
        />
        <LineChart
          {...size}
          xAxis={[{ scaleType: 'point', data: months }]}
          yAxis={[
            {
              colorMap: { type: 'continuous', min: 0, max: 6, color: ['#2196f3', '#f44336'] },
            },
          ]}
          series={[{ data: [1, 4, 2, 6], label: 'Temperature' }]}
          slots={{ legend: ContinuousColorLegend }}
          slotProps={{ legend: { axisDirection: 'y' } }}
        />
        <LineChart
          {...size}
          xAxis={[
            {
              scaleType: 'linear',
              data: [1, 2, 3, 4],
              colorMap: {
                type: 'piecewise',
                thresholds: [2, 3],
                colors: ['#2196f3', '#9e9e9e', '#f44336'],
              },
            },
          ]}
          series={[{ data: [2, 3, 5, 4], label: 'Anomaly' }]}
          slots={{ legend: PiecewiseColorLegend }}
          slotProps={{ legend: { axisDirection: 'x' } }}
        />
      </div>
    </ThemeProvider>
  );
}
