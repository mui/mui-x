import type { BarLabelProps } from '../BarChart/BarLabel';
import type { BarChartProps } from '../BarChart/BarChart';
import type { ChartsGridProps } from '../ChartsGrid';
import type { ChartsLegendProps } from '../ChartsLegend';
import type { ChartsSurfaceProps } from '../ChartsSurface';
import type { ChartsTooltipProps, ChartsTooltipContainerProps } from '../ChartsTooltip';
import type { LineChartProps } from '../LineChart/LineChart';
import type { ScatterChartProps } from '../ScatterChart/ScatterChart';
import type { PieChartProps } from '../PieChart/PieChart';
import type { ChartsXAxisProps, ChartsYAxisProps } from '../models/axis';
import type { ChartsLocalizationProviderProps } from '../ChartsLocalizationProvider';
import type { ChartsDataProviderProps } from '../ChartsDataProvider';
import type { ChartsLayerContainerProps } from '../ChartsLayerContainer';
import type { ChartsSvgLayerProps } from '../ChartsSvgLayer';
import type { ChartsRadialGridProps } from '../ChartsRadialGrid';
import type { ChartsRadialDataProviderProps } from '../ChartsRadialDataProvider';
import type { RadarChartProps } from '../RadarChart/RadarChart';

export interface ChartsComponentsPropsList {
  MuiChartsXAxis: ChartsXAxisProps;
  MuiChartsYAxis: ChartsYAxisProps;
  MuiChartsGrid: ChartsGridProps;
  MuiChartsRadialGrid: ChartsRadialGridProps;
  MuiChartsLegend: ChartsLegendProps;
  MuiChartsLocalizationProvider: ChartsLocalizationProviderProps;
  MuiChartsTooltip: ChartsTooltipProps;
  MuiChartsTooltipContainer: ChartsTooltipContainerProps;
  MuiChartsSurface: ChartsSurfaceProps;
  MuiChartsLayerContainer: ChartsLayerContainerProps;
  MuiChartsSvgLayer: ChartsSvgLayerProps;

  MuiChartsDataProvider: ChartsDataProviderProps;
  MuiChartsRadialDataProvider: ChartsRadialDataProviderProps;

  // BarChart components
  MuiBarChart: BarChartProps;
  MuiBarLabel: BarLabelProps;
  // LineChart components
  MuiLineChart: LineChartProps;
  // ScatterChart components
  MuiScatterChart: ScatterChartProps;
  // PieChart components
  MuiPieChart: PieChartProps;
  // RadarChart components
  MuiRadarChart: RadarChartProps;
}

declare module '@mui/material/styles' {
  interface ComponentsPropsList extends ChartsComponentsPropsList {}
}

// disable automatic export
export {};
