import { createSelectorMemoized } from '@base-ui/utils/store';
import {
  generatePolar2svg,
  selectorChartPolarCenter,
  selectorChartRadiusAxis,
  selectorChartRotationAxis,
  selectorChartSeriesProcessed,
  selectorChartsTooltipItem,
} from '@mui/x-charts/internals';
import type { TooltipItemPositionSelector } from '@mui/x-charts/internals';
import { getRadialBarGeometry } from '../getRadialBarGeometry';
import type { RadialBarGeometry } from '../getRadialBarGeometry';

const QUARTER_TURN = Math.PI / 2;

function getBoundingBox(
  { startAngle, endAngle, innerRadius, outerRadius }: RadialBarGeometry,
  center: { cx: number; cy: number },
) {
  const polar2svg = generatePolar2svg(center);
  const minAngle = Math.min(startAngle, endAngle);
  const maxAngle = Math.max(startAngle, endAngle);
  const arcRadius = Math.max(innerRadius, outerRadius);

  const points = [
    polar2svg(innerRadius, startAngle),
    polar2svg(innerRadius, endAngle),
    polar2svg(outerRadius, startAngle),
    polar2svg(outerRadius, endAngle),
  ];
  for (
    let turn = Math.ceil(minAngle / QUARTER_TURN);
    turn <= Math.floor(maxAngle / QUARTER_TURN);
    turn += 1
  ) {
    points.push(polar2svg(arcRadius, turn * QUARTER_TURN));
  }

  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return {
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
    left: Math.min(...xs),
  };
}

export const selectorTooltipItemPosition: TooltipItemPositionSelector<'radialBar'> =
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
      if (!identifier || identifier.type !== 'radialBar' || identifier.dataIndex === undefined) {
        return null;
      }

      const radialBarSeries = series.radialBar;
      const itemSeries = radialBarSeries?.series[identifier.seriesId];

      if (radialBarSeries === undefined || itemSeries == null) {
        return null;
      }

      const rotationAxis = rotationAxes.axis[itemSeries.rotationAxisId ?? rotationAxes.axisIds[0]];
      const radiusAxis = radiusAxes.axis[itemSeries.radiusAxisId ?? radiusAxes.axisIds[0]];

      if (rotationAxis === undefined || radiusAxis === undefined) {
        return null;
      }

      const groupIndex = radialBarSeries.stackingGroups.findIndex((group) =>
        group.ids.includes(itemSeries.id),
      );
      const geometry = getRadialBarGeometry(
        itemSeries,
        identifier.dataIndex,
        { index: groupIndex, count: radialBarSeries.stackingGroups.length },
        rotationAxis,
        radiusAxis,
      );

      if (geometry === null) {
        return null;
      }

      const { top, right, bottom, left } = getBoundingBox(geometry, center);
      switch (placement) {
        case 'right':
          return { x: right, y: (top + bottom) / 2 };
        case 'bottom':
          return { x: (left + right) / 2, y: bottom };
        case 'left':
          return { x: left, y: (top + bottom) / 2 };
        case 'top':
        default:
          return { x: (left + right) / 2, y: top };
      }
    },
  );
