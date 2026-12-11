import type { BarChartPremiumProps } from '../BarChartPremium';
import type { CandlestickChartProps } from '../CandlestickChart';
import type { HeatmapPremiumProps } from '../HeatmapPremium';
import type { RadialBarChartProps } from '../RadialBarChart';
import type { RadialLineChartProps } from '../RadialLineChart';
import type { ScatterChartPremiumProps } from '../ScatterChartPremium';
import type { ChartsGeoDataProviderPremiumProps } from '../ChartsGeoDataProviderPremium';

export interface ChartsPremiumComponentsPropsList {
  MuiBarChartPremium: BarChartPremiumProps;
  MuiCandlestickChart: CandlestickChartProps;
  MuiHeatmapPremium: HeatmapPremiumProps;
  MuiRadialBarChart: RadialBarChartProps;
  MuiRadialLineChart: RadialLineChartProps;
  MuiScatterChartPremium: ScatterChartPremiumProps;
  MuiChartsGeoDataProviderPremium: ChartsGeoDataProviderPremiumProps;
}

declare module '@mui/material/styles' {
  interface ComponentsPropsList extends ChartsPremiumComponentsPropsList {}
}

// disable automatic export
export {};
