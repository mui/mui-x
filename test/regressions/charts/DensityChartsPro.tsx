import * as React from 'react';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import { BarChartPro } from '@mui/x-charts-pro/BarChartPro';
import { unstable_enhanceDensity as enhanceChartsProDensity } from '@mui/x-charts-pro/density';

const theme = enhanceChartsProDensity(enhanceMaterialDensity(createTheme()));

export default function DensityChartsPro() {
  return (
    <ThemeProvider theme={theme}>
      <BarChartPro
        width={500}
        height={300}
        showToolbar
        xAxis={[
          { scaleType: 'band', data: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'], zoom: true },
        ]}
        series={[
          { data: [3, 5, 2, 6, 4, 7], label: 'Revenue' },
          { data: [2, 4, 3, 5, 3, 6], label: 'Costs' },
        ]}
      />
    </ThemeProvider>
  );
}
