import type { BarChartPremiumProps } from '../BarChartPremium';
import type { CandlestickChartProps } from '../CandlestickChart';
import type { ChartsGeoDataProviderPremiumProps } from '../ChartsGeoDataProviderPremium';
import type { HeatmapPremiumProps } from '../HeatmapPremium';
import type { RadialBarChartProps } from '../RadialBarChart';
import type { RadialLineChartProps } from '../RadialLineChart';
import type { ScatterChartPremiumProps } from '../ScatterChartPremium';

export interface ChartsPremiumComponentsPropsList {
  MuiBarChartPremium: BarChartPremiumProps;
  MuiCandlestickChart: CandlestickChartProps;
  MuiChartsGeoDataProviderPremium: ChartsGeoDataProviderPremiumProps;
  MuiHeatmapPremium: HeatmapPremiumProps;
  MuiRadialBarChart: RadialBarChartProps;
  MuiRadialLineChart: RadialLineChartProps;
  MuiScatterChartPremium: ScatterChartPremiumProps;
}

declare module '@mui/material/styles' {
  interface ComponentsPropsList extends ChartsPremiumComponentsPropsList {}
}

// disable automatic export
export {};
