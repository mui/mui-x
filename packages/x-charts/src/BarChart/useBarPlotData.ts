import * as React from 'react';
import type { AxisId, ChartsXAxisProps, ChartsYAxisProps, ComputedAxis } from '../models/axis';
import getColor from './seriesConfig/bar/getColor';
import { useXAxes, useYAxes } from '../hooks/useAxis';
import type { MaskData, ProcessedBarData, ProcessedBarSeriesData } from './types';
import { checkBarChartScaleErrors } from './checkBarChartScaleErrors';
import { useBarSeriesContext } from '../hooks/useBarSeries';
import type { SeriesProcessorResult } from '../internals/plugins/corePlugins/useChartSeriesConfig';
import type { ComputedAxisConfig } from '../internals/plugins/featurePlugins/useChartCartesianAxis/useChartCartesianAxis.types';
import {
  createGetBarDimensions,
  createGetBucketBarDimensions,
  getBarOriginValue,
  getBarExtent,
} from '../internals/createGetBarDimensions';
import type { ChartDrawingArea } from '../hooks/useDrawingArea';
import { useChartId } from '../hooks/useChartId';
import { cleanId } from '../internals/cleanId';
import { useStore } from '../internals/store/useStore';
import {
  selectorChartSamplingPyramids,
  getFullRangeZoom,
} from '../internals/plugins/featurePlugins/useChartCartesianAxis/sampling.selectors';
import type {
  SampledSeriesLookup,
  SamplingStrategy,
} from '../internals/plugins/featurePlugins/useChartCartesianAxis/sampling.types';
import { selectorChartSeriesConfig } from '../internals/plugins/corePlugins/useChartSeriesConfig';
import {
  selectorChartZoomMap,
  selectorChartZoomOptionsLookup,
} from '../internals/plugins/featurePlugins/useChartCartesianAxis/useChartCartesianAxisRendering.selectors';
import type { ZoomData } from '../internals/plugins/featurePlugins/useChartCartesianAxis/zoom.types';
import type { ChartSeriesDefaultized } from '../models/seriesType/config';
import type { StackingGroupsType } from '../internals/stacking';
import type { SeriesId } from '../models/seriesType';

export function useBarPlotData(
  drawingArea: ChartDrawingArea,
  xAxes: ComputedAxisConfig<ChartsXAxisProps>,
  yAxes: ComputedAxisConfig<ChartsYAxisProps>,
): {
  completedData: ProcessedBarSeriesData[];
  masksData: MaskData[];
} {
  const seriesData =
    useBarSeriesContext() ??
    ({ series: {}, stackingGroups: [], seriesOrder: [] } as SeriesProcessorResult<'bar'>);
  const defaultXAxisId = useXAxes().xAxisIds[0];
  const defaultYAxisId = useYAxes().yAxisIds[0];

  const chartId = useChartId();

  const store = useStore();
  const samplingPyramids = store.use(selectorChartSamplingPyramids);
  const zoomMap = store.use(selectorChartZoomMap);
  const zoomOptions = store.use(selectorChartZoomOptionsLookup);
  const sampler = store.use(selectorChartSeriesConfig).bar?.sampler;

  return React.useMemo(
    () =>
      processBarDataForPlot(
        drawingArea,
        chartId,
        seriesData.stackingGroups,
        seriesData.series,
        xAxes,
        yAxes,
        defaultXAxisId,
        defaultYAxisId,
        samplingPyramids,
        zoomMap,
        sampler,
        zoomOptions,
      ),
    [
      drawingArea,
      chartId,
      seriesData.stackingGroups,
      seriesData.series,
      xAxes,
      yAxes,
      defaultXAxisId,
      defaultYAxisId,
      samplingPyramids,
      zoomMap,
      sampler,
      zoomOptions,
    ],
  );
}

export function processBarDataForPlot(
  drawingArea: ChartDrawingArea,
  chartId: string | undefined,
  stackingGroups: StackingGroupsType,
  series: Record<SeriesId, ChartSeriesDefaultized<'bar'>>,
  xAxes: ComputedAxisConfig<ChartsXAxisProps>,
  yAxes: ComputedAxisConfig<ChartsYAxisProps>,
  defaultXAxisId: AxisId,
  defaultYAxisId: AxisId,
  samplingPyramids: SampledSeriesLookup = {},
  zoomMap?: Map<AxisId, ZoomData>,
  sampler?: SamplingStrategy<'bar'>,
  zoomOptions?: Record<AxisId, { minSpan: number }>,
) {
  const masks: Record<string, MaskData> = {};

  const data = stackingGroups.flatMap(({ ids: seriesIds }, groupIndex) => {
    const xMin = drawingArea.left;
    const xMax = drawingArea.left + drawingArea.width;

    const yMin = drawingArea.top;
    const yMax = drawingArea.top + drawingArea.height;
    const lastNegativePerIndex = new Map<number, ProcessedBarData>();
    const lastPositivePerIndex = new Map<number, ProcessedBarData>();
    // With a stack baseline, bottom bars may start from the baseline or from 0, per index and side.
    const stackStarts = new Map<string, { positive: number; negative: number }>();
    const barsToOrigin: {
      bar: ProcessedBarData;
      direction: number;
      toPixel: (value: number) => number;
      verticalLayout: boolean;
    }[] = [];

    const groupData = seriesIds.map((seriesId) => {
      const xAxisId = series[seriesId].xAxisId ?? defaultXAxisId;
      const yAxisId = series[seriesId].yAxisId ?? defaultYAxisId;
      const layout = series[seriesId].layout;

      const xAxisConfig = xAxes[xAxisId];
      const yAxisConfig = yAxes[yAxisId];

      const verticalLayout = series[seriesId].layout === 'vertical';
      const reverse = (verticalLayout ? yAxisConfig.reverse : xAxisConfig.reverse) ?? false;

      checkBarChartScaleErrors(
        verticalLayout,
        seriesId,
        series[seriesId].stackedData.length,
        xAxisId,
        xAxes,
        yAxisId,
        yAxes,
        { baseline: series[seriesId].baseline },
      );

      const baseScaleConfig = (verticalLayout ? xAxisConfig : yAxisConfig) as ComputedAxis<'band'>;

      const xScale = xAxisConfig.scale;
      const yScale = yAxisConfig.scale;
      const valueScale = verticalLayout ? yScale : xScale;
      const valueDomain = valueScale.domain();
      const isStacked = series[seriesId].stack !== undefined;
      const baselineValue = getBarOriginValue(series[seriesId].baseline, valueDomain, isStacked);
      const xOrigin = Math.round(xScale(verticalLayout ? 0 : baselineValue) ?? 0);
      const yOrigin = Math.round(yScale(verticalLayout ? baselineValue : 0) ?? 0);
      const stacked = series[seriesId].visibleStackedData;
      const hasBarOrigins = isStacked && series[seriesId].baseline !== undefined;
      const toPixel = (value: number) => Math.round(valueScale(value) ?? 0);
      const getExtent = (dataIndex: number) =>
        getBarExtent(
          stacked[dataIndex],
          series[seriesId].hidden ? null : series[seriesId].data[dataIndex],
          series[seriesId].baseline,
          valueDomain,
          isStacked,
        );

      const colorGetter = getColor(series[seriesId], xAxes[xAxisId], yAxes[yAxisId]);
      const stackId = series[seriesId].stack;

      const seriesDataPoints: ProcessedBarData[] = [];

      // Culls off-screen bars then records the bar's border-radius side and mask contribution.
      const registerResult = (result: ProcessedBarData, dataIndex: number) => {
        if (
          result.x > xMax ||
          result.x + result.width < xMin ||
          result.y > yMax ||
          result.y + result.height < yMin
        ) {
          return;
        }

        const lastNegative = lastNegativePerIndex.get(dataIndex);
        const lastPositive = lastPositivePerIndex.get(dataIndex);
        const [start, end] = getExtent(result.dataIndex) ?? [0, 0];
        const direction = Math.sign(end - start || (result.value ?? 0));
        const sign = (reverse ? -1 : 1) * direction;

        if (hasBarOrigins) {
          barsToOrigin.push({ bar: result, direction, toPixel, verticalLayout });
          if (start !== end) {
            const starts = stackStarts.get(result.maskId) ?? {
              positive: Infinity,
              negative: -Infinity,
            };
            if (direction > 0) {
              starts.positive = Math.min(starts.positive, start);
            } else {
              starts.negative = Math.max(starts.negative, start);
            }
            stackStarts.set(result.maskId, starts);
          }
        }
        if (sign > 0) {
          if (lastPositive) {
            delete lastPositive.borderRadiusSide;
          }

          result.borderRadiusSide = verticalLayout ? 'top' : 'right';
          lastPositivePerIndex.set(dataIndex, result);
        } else if (sign < 0) {
          if (lastNegative) {
            delete lastNegative.borderRadiusSide;
          }

          result.borderRadiusSide = verticalLayout ? 'bottom' : 'left';
          lastNegativePerIndex.set(dataIndex, result);
        }

        let mask = masks[result.maskId];
        if (mask) {
          const x = Math.min(mask.x, result.x);
          const y = Math.min(mask.y, result.y);
          mask.width = Math.max(mask.x + mask.width, result.x + result.width) - x;
          mask.height = Math.max(mask.y + mask.height, result.y + result.height) - y;
          mask.x = x;
          mask.y = y;
        } else {
          mask = {
            id: result.maskId,
            x: result.x,
            y: result.y,
            width: result.width,
            height: result.height,
            hasNegative: false,
            hasPositive: false,
            layout,
            xOrigin,
            yOrigin,
          };
          masks[result.maskId] = mask;
        }

        mask.hasNegative = mask.hasNegative || sign < 0;
        mask.hasPositive = mask.hasPositive || sign > 0;

        seriesDataPoints.push(result);
      };

      const makeResult = (
        dataIndex: number,
        barDimensions: { x: number; y: number; width: number; height: number },
        maskIndex = dataIndex,
      ): ProcessedBarData => ({
        seriesId,
        dataIndex,
        hidden: series[seriesId].hidden,
        ...barDimensions,
        color: colorGetter(dataIndex),
        value: series[seriesId].data[dataIndex],
        maskId: cleanId(`${chartId}_${stackId || seriesId}_${groupIndex}_${maskIndex}`),
        xOrigin,
        yOrigin,
      });

      const pyramid = samplingPyramids[seriesId];
      const baseAxisId = verticalLayout ? xAxisId : yAxisId;
      const zoom = zoomMap?.get(baseAxisId) ?? (pyramid ? getFullRangeZoom(baseAxisId) : undefined);
      const availableSize = verticalLayout ? drawingArea.width : drawingArea.height;
      const minSpan = zoomOptions?.[baseAxisId]?.minSpan ?? 0;
      // The sampler (pro) owns the level-of-detail math; community renders one merged rect per
      // bucket, spanning its index range with the bucket's min-base/max-top envelope.
      const sampledBuckets =
        pyramid && zoom && sampler?.sample
          ? sampler.sample({ built: pyramid, zoom, availableSize, minSpan })
          : null;

      if (sampledBuckets) {
        const getBucketBarDimensions = createGetBucketBarDimensions({
          verticalLayout,
          xAxisConfig,
          yAxisConfig,
          series: series[seriesId],
          numberOfGroups: stackingGroups.length,
        });

        for (const { startIndex, endIndex, indices } of sampledBuckets) {
          let low = Infinity;
          let high = -Infinity;
          let representativeIndex = startIndex;
          let largestSpan = -1;
          for (let k = 0; k < indices.length; k += 1) {
            const extent = getExtent(indices[k]);
            if (
              extent === null ||
              !Number.isFinite(valueScale(extent[0])) ||
              !Number.isFinite(valueScale(extent[1]))
            ) {
              continue;
            }
            const [start, end] = extent;
            // Use the longest contributing bar for the value, color and direction. Keep the
            // first on ties since the sampler returns indices in ascending order.
            const span = Math.abs(end - start);
            if (span > largestSpan) {
              largestSpan = span;
              representativeIndex = indices[k];
            }
            // Both coords, so diverging/negative bars (`[0, -5]`, base > top) keep their full extent.
            low = Math.min(low, start, end);
            high = Math.max(high, start, end);
          }
          if (low > high) {
            continue;
          }
          const dimensions = getBucketBarDimensions(startIndex, endIndex, low, high, groupIndex);
          // Stack members can have different representatives but must share the bucket's mask.
          registerResult(makeResult(representativeIndex, dimensions, startIndex), startIndex);
        }
      } else {
        const getBarDimensions = createGetBarDimensions({
          verticalLayout,
          xAxisConfig,
          yAxisConfig,
          series: series[seriesId],
          numberOfGroups: stackingGroups.length,
        });

        // Narrow to the visible index window so panning/zoom doesn't compute every off-screen bar.
        // `firstIndex`/`lastIndex` bound the band axis range; the cull in `registerResult` stays
        // exact. A 1-bucket margin covers grouped-bar offsets and partial edge bars.
        const baseData = baseScaleConfig.data!;
        const dataLength = baseData.length;
        let firstIndex = 0;
        let lastIndex = dataLength - 1;
        if (dataLength > 1) {
          const baseScale = baseScaleConfig.scale;
          const p0 = baseScale(baseData[0])!;
          const slope = baseScale(baseData[1])! - p0; // signed px per index (handles reversed axis)
          if (slope !== 0) {
            const winLo = verticalLayout ? xMin : yMin;
            const winHi = verticalLayout ? xMax : yMax;
            const ia = (winLo - p0) / slope;
            const ib = (winHi - p0) / slope;
            firstIndex = Math.max(0, Math.floor(Math.min(ia, ib)) - 1);
            lastIndex = Math.min(dataLength - 1, Math.ceil(Math.max(ia, ib)) + 1);
          }
        }

        for (let dataIndex = firstIndex; dataIndex <= lastIndex; dataIndex += 1) {
          const barDimensions = getBarDimensions(dataIndex, groupIndex);

          if (barDimensions == null) {
            continue;
          }

          registerResult(makeResult(dataIndex, barDimensions), dataIndex);
        }
      }

      return {
        seriesId,
        barLabel: series[seriesId].barLabel,
        barLabelPlacement: series[seriesId].barLabelPlacement,
        data: seriesDataPoints,
        layout,
        xOrigin,
        yOrigin,
      };
    });

    for (const { bar, direction, toPixel, verticalLayout } of barsToOrigin) {
      const starts = stackStarts.get(bar.maskId);
      const start = direction > 0 ? starts?.positive : starts?.negative;
      if (start !== undefined && Number.isFinite(start)) {
        if (verticalLayout) {
          bar.yOrigin = toPixel(start);
        } else {
          bar.xOrigin = toPixel(start);
        }
      }
    }

    return groupData;
  });

  const masksData = Object.values(masks);
  // The clip path grows from the origin, which must be the base of the bars it clips.
  for (const mask of masksData) {
    if (mask.hasPositive !== mask.hasNegative) {
      if (mask.layout === 'vertical') {
        mask.yOrigin = mask.hasPositive ? mask.y + mask.height : mask.y;
      } else {
        mask.xOrigin = mask.hasPositive ? mask.x : mask.x + mask.width;
      }
    }
  }

  return {
    completedData: data,
    masksData,
  };
}
