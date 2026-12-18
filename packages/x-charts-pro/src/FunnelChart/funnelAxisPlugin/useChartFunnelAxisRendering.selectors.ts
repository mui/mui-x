import { createSelector, createSelectorMemoized } from '@base-ui/utils/store';
import {
  selectorChartSeriesConfig,
  selectorChartSeriesProcessed,
  selectorChartDrawingArea,
  selectorChartRawXAxis,
  selectorChartRawYAxis,
  selectorChartXAxisAutoSizes,
  selectorChartYAxisAutoSizes,
} from '@mui/x-charts/internals';
import type { ChartsXAxisProps, ChartsYAxisProps } from '@mui/x-charts/models';
import type { ChartState } from '@mui/x-charts/internals';
import { computeAxisValue } from './computeAxisValue';
import type { ComputeResult } from './computeAxisValue';
import type { UseChartFunnelAxisSignature } from './useChartFunnelAxis.types';

export const selectorFunnel = (state: ChartState<[], [UseChartFunnelAxisSignature]>) =>
  state.funnel;

// Keep references to the exported selectors' state types in declarations instead of expanding
// them into imports of private Community modules that are not package entry points.
export const selectorFunnelGap: (state: Parameters<typeof selectorFunnel>[0]) => number =
  createSelector(selectorFunnel, (funnel) => funnel?.gap ?? 0);

export const selectorChartXAxis: (
  state: Parameters<typeof selectorChartRawXAxis>[0],
) => ComputeResult<ChartsXAxisProps> = createSelectorMemoized(
  selectorChartRawXAxis,
  selectorChartDrawingArea,
  selectorChartSeriesProcessed,
  selectorChartSeriesConfig,
  selectorFunnelGap,
  selectorChartXAxisAutoSizes,

  (axis, drawingArea, formattedSeries, seriesConfig, gap, autoSizes) =>
    computeAxisValue({
      drawingArea,
      formattedSeries,
      axis,
      seriesConfig,
      axisDirection: 'x',
      gap,
      autoSizes,
    }),
);

export const selectorChartYAxis: (
  state: Parameters<typeof selectorChartRawYAxis>[0],
) => ComputeResult<ChartsYAxisProps> = createSelectorMemoized(
  selectorChartRawYAxis,
  selectorChartDrawingArea,
  selectorChartSeriesProcessed,
  selectorChartSeriesConfig,
  selectorFunnelGap,
  selectorChartYAxisAutoSizes,

  (axis, drawingArea, formattedSeries, seriesConfig, gap, autoSizes) =>
    computeAxisValue({
      drawingArea,
      formattedSeries,
      axis,
      seriesConfig,
      axisDirection: 'y',
      gap,
      autoSizes,
    }),
);
