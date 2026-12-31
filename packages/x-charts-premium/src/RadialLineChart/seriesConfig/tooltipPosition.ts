import { createSelectorMemoized } from '@base-ui/utils/store';
import {
  generatePolar2svg,
  getIndexToPositionMapper,
  selectorChartPolarCenter,
  selectorChartRadiusAxis,
  selectorChartRotationAxis,
  selectorChartSeriesProcessed,
  selectorChartsTooltipItem,
} from '@mui/x-charts/internals';
import type { TooltipItemPositionSelector } from '@mui/x-charts/internals';

export const selectorTooltipItemPosition: TooltipItemPositionSelector<'radialLine'> =
  createSelectorMemoized(
    selectorChartsTooltipItem,
    selectorChartSeriesProcessed,
    selectorChartRotationAxis,
    selectorChartRadiusAxis,
    selectorChartPolarCenter,
    function selectorTooltipItemPosition(
      identifier,
      series,
      rotationAxes,
      radiusAxes,
      center,
      placement: 'top' | 'bottom' | 'left' | 'right' | undefined,
    ) {
      if (!identifier || identifier.type !== 'radialLine' || identifier.dataIndex === undefined) {
        return null;
      }

      const itemSeries = series.radialLine?.series[identifier.seriesId];

      if (itemSeries == null || itemSeries.data[identifier.dataIndex] == null) {
        return null;
      }

      const rotationAxis = rotationAxes.axis[itemSeries.rotationAxisId ?? rotationAxes.axisIds[0]];
      const radiusAxis = radiusAxes.axis[itemSeries.radiusAxisId ?? radiusAxes.axisIds[0]];

      const rotationData = rotationAxis?.data;

      if (
        rotationAxis === undefined ||
        radiusAxis === undefined ||
        rotationData?.[identifier.dataIndex] === undefined
      ) {
        return null;
      }

      const angle = getIndexToPositionMapper(
        rotationAxis.scale,
        rotationData,
      )(identifier.dataIndex);
      const radius = radiusAxis.scale(itemSeries.visibleStackedData[identifier.dataIndex][1]);

      if (angle === undefined || radius === undefined) {
        return null;
      }

      const [x, y] = generatePolar2svg(center)(radius, angle);
      switch (placement) {
        case 'right':
          return { x: x + 4, y };
        case 'bottom':
          return { x, y: y + 4 };
        case 'left':
          return { x: x - 4, y };
        case 'top':
        default:
          return { x, y: y - 4 };
      }
    },
  );
