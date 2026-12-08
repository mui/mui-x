import { createSelectorMemoized } from '@base-ui/utils/store';
import {
  generatePolar2svg,
  getBandSize,
  isBandScale,
  selectorChartPolarCenter,
  selectorChartRadiusAxis,
  selectorChartRotationAxis,
  selectorChartSeriesProcessed,
  selectorChartsTooltipItem,
} from '@mui/x-charts/internals';
import type {
  ChartsRadialAxisProps,
  ComputedAxis,
  TooltipItemPositionSelector,
} from '@mui/x-charts/internals';

export const selectorTooltipItemPosition: TooltipItemPositionSelector<'radialBar'> =
  createSelectorMemoized(
    selectorChartsTooltipItem,
    selectorChartSeriesProcessed,
    selectorChartRotationAxis,
    selectorChartRadiusAxis,
    selectorChartPolarCenter,
    function selectorTooltipItemPosition(identifier, series, rotationAxes, radiusAxes, center) {
      if (!identifier || identifier.type !== 'radialBar' || identifier.dataIndex === undefined) {
        return null;
      }

      const radialBarSeries = series.radialBar;
      const itemSeries = radialBarSeries?.series[identifier.seriesId];

      if (
        radialBarSeries === undefined ||
        itemSeries == null ||
        itemSeries.data[identifier.dataIndex] == null
      ) {
        return null;
      }

      const rotationAxis = rotationAxes.axis[itemSeries.rotationAxisId ?? rotationAxes.axisIds[0]];
      const radiusAxis = radiusAxes.axis[itemSeries.radiusAxisId ?? radiusAxes.axisIds[0]];

      if (rotationAxis === undefined || radiusAxis === undefined) {
        return null;
      }

      const verticalLayout = itemSeries.layout === 'vertical';
      const bandAxis = (verticalLayout ? rotationAxis : radiusAxis) as ComputedAxis<
        'band',
        any,
        ChartsRadialAxisProps
      >;
      const valueAxis = verticalLayout ? radiusAxis : rotationAxis;

      const bandValue = bandAxis.data?.[identifier.dataIndex];
      if (!isBandScale(bandAxis.scale) || bandValue === undefined) {
        return null;
      }

      const groupIndex = radialBarSeries.stackingGroups.findIndex((group) =>
        group.ids.includes(itemSeries.id),
      );
      const { barWidth, offset } = getBandSize(
        bandAxis.scale.bandwidth(),
        radialBarSeries.stackingGroups.length,
        bandAxis.barGapRatio,
      );

      const bandStart = bandAxis.scale(bandValue);
      const valueEnd = valueAxis.scale(itemSeries.visibleStackedData[identifier.dataIndex][1]);

      if (bandStart === undefined || valueEnd === undefined) {
        return null;
      }

      const bandCenter = bandStart + groupIndex * (barWidth + offset) + barWidth / 2;
      const [x, y] = verticalLayout
        ? generatePolar2svg(center)(valueEnd, bandCenter)
        : generatePolar2svg(center)(bandCenter, valueEnd);
      return { x, y };
    },
  );
