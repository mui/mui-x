import { createTheme, ThemeProvider } from '@mui/material/styles';
import Box from '@mui/material/Box';
import { Heatmap } from '@mui/x-charts-pro/Heatmap';
import { FunnelChart } from '@mui/x-charts-pro/FunnelChart';
import { SankeyChart } from '@mui/x-charts-pro/SankeyChart';
import { BarChartPremium } from '@mui/x-charts-premium/BarChartPremium';

const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data-mui-color-scheme' },
  colorSchemes: { light: true, dark: true },
  focusVisible: true,
});

const sankeyData = {
  nodes: [{ id: 'A' }, { id: 'B' }, { id: 'C' }, { id: 'D' }],
  links: [
    { source: 'A', target: 'B', value: 10 },
    { source: 'A', target: 'C', value: 6 },
    { source: 'B', target: 'D', value: 7 },
    { source: 'C', target: 'D', value: 4 },
  ],
};

export default function FocusVisibleProCharts() {
  return (
    <ThemeProvider theme={theme}>
      <Box
        sx={{
          width: '100%',
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
          gap: 2,
        }}
      >
        <Heatmap
          height={200}
          xAxis={[{ data: ['Q1', 'Q2', 'Q3'] }]}
          yAxis={[{ data: ['A', 'B', 'C'] }]}
          series={[
            {
              data: [
                [0, 0, 10],
                [0, 1, 40],
                [0, 2, 70],
                [1, 0, 30],
                [1, 1, 90],
                [1, 2, 20],
                [2, 0, 60],
                [2, 1, 50],
                [2, 2, 80],
              ],
            },
          ]}
          hideLegend
        />
        <FunnelChart
          height={200}
          series={[
            { data: [{ value: 200 }, { value: 140 }, { value: 80 }, { value: 40 }] },
          ]}
          hideLegend
        />
        <SankeyChart height={200} series={{ data: sankeyData }} />
        <BarChartPremium
          height={200}
          xAxis={[{ data: ['Q1', 'Q2', 'Q3', 'Q4'] }]}
          series={[
            {
              type: 'rangeBar',
              data: [
                [2, 6],
                [3, 8],
                [1, 5],
                [4, 9],
              ],
            },
          ]}
        />
      </Box>
    </ThemeProvider>
  );
}
