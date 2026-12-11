import type { ChartsXAxisProps, ChartsYAxisProps, ComputedAxis, ScaleName } from '../models/axis';
import type { BarSeriesType } from '../models/seriesType/bar';
import type { ChartSeriesDefaultized } from '../models/seriesType/config';
import { findMinMax } from './findMinMax';
import { getBandSize } from './getBandSize';
import { getSampledBucketRegion } from './getSampledBucketRegion';
import { getOrdinalBandStartMapper } from './getOrdinalBandStartMapper';

/** Minimum on-screen gap (px) kept between merged (sampled) bars so they stay distinguishable. */
const MIN_SAMPLED_BAR_GAP_PX = 2;

function shouldInvertStartCoordinate(verticalLayout: boolean, baseValue: number, reverse: boolean) {
  const isVerticalAndPositive = verticalLayout && baseValue > 0;
  const isHorizontalAndNegative = !verticalLayout && baseValue < 0;
  const invertStartCoordinate = isVerticalAndPositive || isHorizontalAndNegative;

  return reverse ? !invertStartCoordinate : invertStartCoordinate;
}

/**
 * Resolves a bar series `baseline` to a value-axis value.
 * Without `domain`, `'min'` and `'max'` resolve to `-Infinity` and `Infinity`.
 */
export function getBarBaselineValue(
  baseline: BarSeriesType['baseline'],
  domain?: readonly unknown[],
): number {
  if (baseline === 'min') {
    return domain ? Number(domain[0]) : -Infinity;
  }
  if (baseline === 'max') {
    return domain ? Number(domain[1]) : Infinity;
  }
  return baseline ?? 0;
}

/**
 * Resolves a stack `baseline` to the value where the stack is cut: positive for the positive side, negative for
 * the negative side, 0 for no cut. `'min'`/`'max'` only cut when the axis bound is on their side of 0.
 * Without `domain`, `'min'` and `'max'` resolve to `-Infinity` and `Infinity`.
 */
function getStackCut(baseline: BarSeriesType['baseline'], domain: readonly unknown[] | undefined) {
  if (baseline === 'min') {
    return domain ? Math.max(Number(domain[0]), 0) : -Infinity;
  }
  if (baseline === 'max') {
    return domain ? Math.min(Number(domain[1]), 0) : Infinity;
  }
  return baseline ?? 0;
}

/**
 * The value-axis value a series' bars start from: the baseline, or for a stack the line where its two sides meet.
 */
export function getBarOriginValue(
  baseline: BarSeriesType['baseline'],
  domain: readonly unknown[],
  isStacked: boolean,
) {
  return isStacked ? getStackCut(baseline, domain) : getBarBaselineValue(baseline, domain);
}

/**
 * The `[start, end]` values of a bar, or `null` when the baseline hides it.
 * Unstacked bars go from the baseline to their value. In a stack, the baseline is where the positive and negative
 * parts meet: on its side of 0, bars between 0 and the baseline are hidden and the one crossing it starts from it;
 * on the other side, the bottom bar extends from 0 to the baseline.
 * @param {number | null | undefined} value The series value, `null` or `undefined` when missing or hidden.
 * @param {readonly unknown[] | undefined} domain The value axis domain, used to resolve `'min'` and `'max'`.
 */
export function getBarExtent(
  stacked: readonly [number, number],
  value: number | null | undefined,
  baseline: BarSeriesType['baseline'],
  domain: readonly unknown[] | undefined,
  isStacked: boolean,
): [number, number] | null {
  const low = Math.min(stacked[0], stacked[1]);
  const high = Math.max(stacked[0], stacked[1]);

  if (!isStacked) {
    const start = value != null && value < 0 ? high : low;
    const end = start === low ? high : low;
    if (start !== 0) {
      return [start, end];
    }
    const baselineValue = getBarBaselineValue(baseline, domain);
    return [baselineValue, value == null ? baselineValue : end];
  }

  // With the diverging stack offset, positive bars sit above 0 and negative ones below.
  const isPositive = value == null ? low >= 0 : value >= 0;
  const start = isPositive ? low : high;
  const end = isPositive ? high : low;
  const cut = getStackCut(baseline, domain);
  // Unresolved `'min'` (-Infinity) cuts the positive side, `'max'` (Infinity) the negative one.
  const cutsPositive = Number.isFinite(cut) ? cut > 0 : cut < 0;

  if (cut === 0) {
    return [start, end];
  }
  // The other side meets the baseline: its bottom bar extends from 0 to the baseline.
  if (isPositive !== cutsPositive) {
    if (start !== 0 || !Number.isFinite(cut)) {
      return [start, end];
    }
    return [cut, end === 0 ? cut : end];
  }
  // Unresolved: leave the stack origin out, so the axis sets it.
  if (!Number.isFinite(cut)) {
    if (start !== 0) {
      return [start, end];
    }
    return [cut, end === 0 ? cut : end];
  }
  if (start === end) {
    const position = isPositive ? Math.max(start, cut) : Math.min(start, cut);
    return [position, position];
  }
  if (isPositive ? end <= cut : end >= cut) {
    return null;
  }
  return [isPositive ? Math.max(start, cut) : Math.min(start, cut), end];
}

export function createGetBarDimensions(params: {
  verticalLayout: boolean;
  xAxisConfig: ComputedAxis<ScaleName, any, ChartsXAxisProps>;
  yAxisConfig: ComputedAxis<ScaleName, any, ChartsYAxisProps>;
  series: ChartSeriesDefaultized<'bar'>;
  numberOfGroups: number;
}) {
  const { verticalLayout, xAxisConfig, yAxisConfig, series, numberOfGroups } = params;

  const baseScaleConfig = (verticalLayout ? xAxisConfig : yAxisConfig) as ComputedAxis<'band'>;
  const reverse = (verticalLayout ? yAxisConfig.reverse : xAxisConfig.reverse) ?? false;

  const { barWidth, offset } = getBandSize(
    baseScaleConfig.scale.bandwidth(),
    numberOfGroups,
    baseScaleConfig.barGapRatio,
  );

  const xScale = xAxisConfig.scale;
  const yScale = yAxisConfig.scale;
  const valueScale = verticalLayout ? yScale : xScale;
  const valueDomain = valueScale.domain();

  const getBandStart = getOrdinalBandStartMapper(baseScaleConfig.scale, baseScaleConfig.data ?? []);

  return function getBarDimensions(dataIndex: number, groupIndex: number) {
    const barOffset = groupIndex * (barWidth + offset);
    const seriesValue = series.data[dataIndex];
    const bandStart = getBandStart(dataIndex);

    if (seriesValue == null || bandStart === undefined) {
      return null;
    }

    const extent = getBarExtent(
      series.visibleStackedData[dataIndex],
      series.hidden ? null : seriesValue,
      series.baseline,
      valueDomain,
      series.stack !== undefined,
    );
    if (extent === null) {
      return null;
    }
    const [start, end] = extent;
    const valueCoordinates = [valueScale(start) ?? NaN, valueScale(end) ?? NaN];

    // For example a value of 0 on a log scale.
    if (!valueCoordinates.every(Number.isFinite)) {
      return null;
    }

    const [minValueCoord, maxValueCoord] = findMinMax(valueCoordinates).map((v) => Math.round(v));

    let barSize = 0;
    if (start !== end) {
      if (!series.hidden) {
        barSize = Math.max(series.minBarSize, maxValueCoord - minValueCoord);
      }
    }

    const shouldInvert = shouldInvertStartCoordinate(
      verticalLayout,
      end - start || seriesValue,
      reverse,
    );

    let startCoordinate = 0;

    if (shouldInvert) {
      startCoordinate = maxValueCoord - barSize;
    } else {
      startCoordinate = minValueCoord;
    }

    return {
      x: verticalLayout ? bandStart + barOffset : startCoordinate,
      y: verticalLayout ? startCoordinate : bandStart + barOffset,
      height: verticalLayout ? barSize : barWidth,
      width: verticalLayout ? barWidth : barSize,
    };
  };
}

/** Like {@link createGetBarDimensions}, but for a sampled bucket spanning several categories. */
export function createGetBucketBarDimensions(params: {
  verticalLayout: boolean;
  xAxisConfig: ComputedAxis<ScaleName, any, ChartsXAxisProps>;
  yAxisConfig: ComputedAxis<ScaleName, any, ChartsYAxisProps>;
  series: ChartSeriesDefaultized<'bar'>;
  numberOfGroups: number;
}) {
  const { verticalLayout, xAxisConfig, yAxisConfig, series, numberOfGroups } = params;

  const baseScaleConfig = (verticalLayout ? xAxisConfig : yAxisConfig) as ComputedAxis<'band'>;
  const baseScale = baseScaleConfig.scale;
  const bandwidth = baseScale.bandwidth();
  const step = baseScale.step();
  const valueScale = verticalLayout ? yAxisConfig.scale : xAxisConfig.scale;

  return function getBucketBarDimensions(
    startIndex: number,
    endIndex: number,
    min: number,
    max: number,
    groupIndex: number,
  ) {
    // Region matches the axis highlight (see `getSampledBandHighlight`) so bar and highlight stay in sync.
    const { regionStart, regionSize: bucketStride } = getSampledBucketRegion(
      baseScale,
      baseScaleConfig.data!,
      startIndex,
      endIndex,
    );
    const bucketCount = endIndex - startIndex + 1;

    // Keep the gap between buckets proportional to the bucket (same ratio as an unsampled chart),
    // but never thinner than MIN_SAMPLED_BAR_GAP_PX so it stays visible at every level and zoom.
    const gap = Math.min(
      bucketStride / 2,
      Math.max(bucketCount * (step - bandwidth), MIN_SAMPLED_BAR_GAP_PX),
    );
    const { barWidth, offset } = getBandSize(
      bucketStride - gap,
      numberOfGroups,
      baseScaleConfig.barGapRatio,
    );
    // Center the bars in the region (split the gap to both sides) so they sit under the highlight.
    const barOffset = gap / 2 + groupIndex * (barWidth + offset);

    const valueCoordinates = [valueScale(min)!, valueScale(max)!];
    const [minValueCoord, maxValueCoord] = findMinMax(valueCoordinates).map((v) => Math.round(v));

    let barSize = maxValueCoord - minValueCoord;
    if (!series.hidden && barSize > 0) {
      barSize = Math.max(series.minBarSize, barSize);
    }

    return {
      x: verticalLayout ? regionStart + barOffset : minValueCoord,
      y: verticalLayout ? minValueCoord : regionStart + barOffset,
      height: verticalLayout ? barSize : barWidth,
      width: verticalLayout ? barWidth : barSize,
    };
  };
}
