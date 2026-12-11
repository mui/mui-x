import type { ComponentsProps } from '@mui/material/styles';

export interface ChartsPremiumComponents {
  MuiBarChartPremium?: {
    defaultProps?: ComponentsProps['MuiBarChartPremium'];
  };
  MuiCandlestickChart?: {
    defaultProps?: ComponentsProps['MuiCandlestickChart'];
  };
  MuiHeatmapPremium?: {
    defaultProps?: ComponentsProps['MuiHeatmapPremium'];
  };
  MuiRadialBarChart?: {
    defaultProps?: ComponentsProps['MuiRadialBarChart'];
  };
  MuiRadialLineChart?: {
    defaultProps?: ComponentsProps['MuiRadialLineChart'];
  };
  MuiScatterChartPremium?: {
    defaultProps?: ComponentsProps['MuiScatterChartPremium'];
  };
  MuiChartsGeoDataProviderPremium?: {
    defaultProps?: ComponentsProps['MuiChartsGeoDataProviderPremium'];
  };
}

declare module '@mui/material/styles' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface Components<Theme = unknown> extends ChartsPremiumComponents {}
}
