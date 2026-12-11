import type { ComponentsProps, ComponentsOverrides } from '@mui/material/styles';

export interface ChartsProComponents<Theme = unknown> {
  // FunnelChart components
  MuiFunnelChart?: {
    defaultProps?: ComponentsProps['MuiFunnelChart'];
    styleOverrides?: ComponentsOverrides<Theme>['MuiFunnelChart'];
  };
  MuiFunnelSection?: {
    defaultProps?: ComponentsProps['MuiFunnelSection'];
  };
  MuiFunnelSectionLabel?: {
    defaultProps?: ComponentsProps['MuiFunnelSectionLabel'];
  };

  // BarChartPro components
  MuiBarChartPro?: {
    defaultProps?: ComponentsProps['MuiBarChartPro'];
  };
  // LineChartPro components
  MuiLineChartPro?: {
    defaultProps?: ComponentsProps['MuiLineChartPro'];
  };

  // PieChartPro components
  MuiPieChartPro?: {
    defaultProps?: ComponentsProps['MuiPieChartPro'];
  };

  // RadarChartPro components
  MuiRadarChartPro?: {
    defaultProps?: ComponentsProps['MuiRadarChartPro'];
  };

  // Heatmap components
  MuiHeatmap?: {
    defaultProps?: ComponentsProps['MuiHeatmap'];
  };
  MuiHeatmapPlot?: {
    styleOverrides?: ComponentsOverrides<Theme>['MuiHeatmapPlot'];
  };

  // ScatterChartPro components
  MuiScatterChartPro?: {
    defaultProps?: ComponentsProps['MuiScatterChartPro'];
  };

  // SankeyChart components
  MuiSankeyChart?: {
    defaultProps?: ComponentsProps['MuiSankeyChart'];
  };
  MuiSankeyPlot?: {
    styleOverrides?: ComponentsOverrides<Theme>['MuiSankeyPlot'];
  };

  // PieChartPro components
  MuiPieChartPro?: {
    defaultProps?: ComponentsProps['MuiPieChartPro'];
  };

  // RadarChartPro components
  MuiRadarChartPro?: {
    defaultProps?: ComponentsProps['MuiRadarChartPro'];
  };
}

declare module '@mui/material/styles' {
  interface Components<Theme = unknown> extends ChartsProComponents<Theme> {}
}
