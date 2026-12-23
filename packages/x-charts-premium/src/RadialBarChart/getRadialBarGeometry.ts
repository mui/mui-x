import clamp from '@mui/utils/clamp';
import { findMinMax, getBandSize } from '@mui/x-charts/internals';
import type {
  ChartSeriesDefaultized,
  ComputedAxis,
  ScaleName,
  ChartsRotationAxisProps,
  ChartsRadiusAxisProps,
  ChartsRadialAxisProps,
} from '@mui/x-charts/internals';

export interface RadialBarGeometry {
  startAngle: number;
  endAngle: number;
  innerRadius: number;
  outerRadius: number;
}

/** Clamps a coordinate to the axis range, so nothing is drawn past the axis limits. */
export function clampToAxisRange(
  coordinate: number,
  axis: ComputedAxis<ScaleName, any, ChartsRadialAxisProps>,
) {
  const [min, max] = findMinMax(axis.scale.range() as number[]);
  return clamp(coordinate, min, max);
}

export function getRadialBarGeometry(
  series: ChartSeriesDefaultized<'radialBar'>,
  dataIndex: number,
  stackingGroup: { index: number; count: number },
  rotationAxis: ComputedAxis<ScaleName, any, ChartsRotationAxisProps>,
  radiusAxis: ComputedAxis<ScaleName, any, ChartsRadiusAxisProps>,
): RadialBarGeometry | null {
  const seriesValue = series.data[dataIndex];

  if (seriesValue == null) {
    return null;
  }

  const verticalLayout = series.layout === 'vertical';
  const baseAxis = (verticalLayout ? rotationAxis : radiusAxis) as ComputedAxis<
    'band',
    any,
    ChartsRadialAxisProps
  >;
  const valueAxis = verticalLayout ? radiusAxis : rotationAxis;
  const valueScale = valueAxis.scale;

  const { barWidth: bandSlice, offset } = getBandSize(
    baseAxis.scale.bandwidth(),
    stackingGroup.count,
    baseAxis.barGapRatio,
  );

  const stackCoords = series.visibleStackedData[dataIndex].map((v) => valueScale(v)!);
  const [minValueCoord, maxValueCoord] = findMinMax(stackCoords);

  let barSize = 0;
  if (seriesValue !== 0 && !series.hidden) {
    barSize = Math.max(series.minBarSize ?? 0, maxValueCoord - minValueCoord);
  }

  const reverse = valueAxis.reverse ?? false;
  const isPositive = reverse ? seriesValue < 0 : seriesValue > 0;
  const valueStart = clampToAxisRange(
    isPositive ? maxValueCoord - barSize : minValueCoord,
    valueAxis,
  );
  const valueEnd = clampToAxisRange(
    isPositive ? maxValueCoord : minValueCoord + barSize,
    valueAxis,
  );

  const baseStart =
    baseAxis.scale(baseAxis.data![dataIndex])! + stackingGroup.index * (bandSlice + offset);
  const baseEnd = baseStart + bandSlice;

  return {
    startAngle: verticalLayout ? baseStart : valueStart,
    endAngle: verticalLayout ? baseEnd : valueEnd,
    innerRadius: verticalLayout ? valueStart : baseStart,
    outerRadius: verticalLayout ? valueEnd : baseEnd,
  };
}
