import { createTheme, ThemeProvider } from '@mui/material/styles';
import Box from '@mui/material/Box';
import { BarChart } from '@mui/x-charts/BarChart';
import { PieChart } from '@mui/x-charts/PieChart';

const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'data-mui-color-scheme' },
  colorSchemes: { light: true, dark: true },
  focusVisible: {
    outlineWidth: 2,
    outlineOffset: 1,
    boxShadow: '0 0 0 1px var(--mui-palette-background-paper)',
  },
});

export default function FocusVisibleRingCharts() {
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
        <BarChart
          height={200}
          series={[{ data: [4, 7, 3, 5] }]}
          xAxis={[{ data: ['Q1', 'Q2', 'Q3', 'Q4'] }]}
        />
        <PieChart
          height={200}
          series={[
            {
              innerRadius: 35,
              data: [
                { id: 0, value: 10, label: 'A' },
                { id: 1, value: 15, label: 'B' },
                { id: 2, value: 20, label: 'C' },
              ],
            },
          ]}
          hideLegend
        />
      </Box>
    </ThemeProvider>
  );
}
