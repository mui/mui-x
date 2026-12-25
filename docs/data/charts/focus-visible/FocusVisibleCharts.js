import { createTheme, ThemeProvider } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { BarChart } from '@mui/x-charts/BarChart';
import { LineChart } from '@mui/x-charts/LineChart';
import { ScatterChart } from '@mui/x-charts/ScatterChart';
import { PieChart } from '@mui/x-charts/PieChart';
import { RadarChart } from '@mui/x-charts/RadarChart';

const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data-mui-color-scheme' },
  colorSchemes: { light: true, dark: true },
  focusVisible: true,
});

const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];

export default function FocusVisibleCharts() {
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
        <Stack spacing={2}>
          <BarChart
            height={150}
            series={[{ data: [4, 7, 3, 5] }]}
            xAxis={[{ data: quarters }]}
          />
          <LineChart
            height={150}
            series={[{ data: [2, 5, 3, 6] }]}
            xAxis={[{ data: quarters, scaleType: 'point' }]}
          />
          <ScatterChart
            height={150}
            series={[
              {
                data: [
                  { x: 1, y: 2, id: 0 },
                  { x: 2, y: 5, id: 1 },
                  { x: 3, y: 3, id: 2 },
                  { x: 4, y: 6, id: 3 },
                ],
              },
            ]}
          />
        </Stack>
        <Stack spacing={2}>
          <PieChart
            height={233}
            series={[
              {
                innerRadius: 40,
                outerRadius: 80,
                data: [
                  { id: 0, value: 10, label: 'A' },
                  { id: 1, value: 15, label: 'B' },
                  { id: 2, value: 20, label: 'C' },
                ],
              },
            ]}
            hideLegend
          />
          <RadarChart
            height={233}
            series={[{ data: [120, 98, 86, 99, 85] }]}
            radar={{ metrics: ['A', 'B', 'C', 'D', 'E'], max: 150 }}
          />
        </Stack>
      </Box>
    </ThemeProvider>
  );
}
