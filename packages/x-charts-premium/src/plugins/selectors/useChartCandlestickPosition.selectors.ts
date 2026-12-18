import { createSelector } from '@base-ui/utils/store';
import {
  getDataIndexForOrdinalScaleValue,
  isBandScale,
  isOrdinalScale,
  selectorChartSeriesProcessed,
  selectorChartXAxis,
  selectorChartYAxis,
} from '@mui/x-charts/internals';
import type { OHLCItemIdentifier } from '../../models';

// Keep references to the exported selectors' state types in declarations instead of expanding
// them into imports of private Community modules that are not package entry points.
export const selectorCandlestickItemAtPosition: (
  state: Parameters<typeof selectorChartXAxis>[0],
  svgPoint: Pick<DOMPoint, 'x' | 'y'>,
) => OHLCItemIdentifier | undefined = createSelector(
  selectorChartXAxis,
  selectorChartYAxis,
  selectorChartSeriesProcessed,
  function selectorCandlestickItemAtPosition(
    { axis: xAxes, axisIds: xAxisIds },
    { axis: yAxes, axisIds: yAxisIds },
    processedSeries,
    svgPoint: Pick<DOMPoint, 'x' | 'y'>,
  ): OHLCItemIdentifier | undefined {
    const { series, seriesOrder } = processedSeries?.ohlc ?? {};
    const defaultXAxisId = xAxisIds[0];
    const defaultYAxisId = yAxisIds[0];

    for (const seriesId of seriesOrder ?? []) {
      const aSeries = (series ?? {})[seriesId];

      if (aSeries.hidden) {
        continue;
      }

      const xAxisId = aSeries.xAxisId ?? defaultXAxisId;
      const yAxisId = aSeries.yAxisId ?? defaultYAxisId;

      const xAxis = xAxes[xAxisId];
      const yAxis = yAxes[yAxisId];

      const xScale = xAxis.scale;
      const yScale = yAxis.scale;

      if (!isBandScale(xScale) || isOrdinalScale(yScale)) {
        continue;
      }

      const dataIndex = getDataIndexForOrdinalScaleValue(xScale, svgPoint.x);
      const yValue = yScale.invert(svgPoint.y);

      const datum = aSeries.data[dataIndex];

      if (datum == null) {
        continue;
      }

      const min = Math.min(...datum);
      const max = Math.max(...datum);

      if (yValue.valueOf() >= min && yValue.valueOf() <= max) {
        return {
          type: 'ohlc',
          seriesId,
          dataIndex,
        };
      }
    }

    return undefined;
  },
);
