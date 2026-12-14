'use client';
import * as React from 'react';
import type { BarItemIdentifier, ChartsActivationEvent } from '../../models';
import type { ProcessedBarSeriesData } from '../types';
import { useUtilityClasses } from '../barClasses';
import type { IndividualBarPlotProps } from '../IndividualBarPlot';
import { useChartsContext } from '../../context/ChartsProvider/useChartsContext';
import {
  selectorChartIsSeriesFaded,
  selectorChartIsSeriesHighlighted,
  selectorChartSeriesHighlightedItem,
  selectorChartSeriesUnfadedItem,
} from '../../internals/plugins/featurePlugins/useChartHighlight';
import type { UseChartHighlightSignature } from '../../internals/plugins/featurePlugins/useChartHighlight';
import { useRegisterItemClickHandlers } from '../useRegisterItemClickHandlers';
import { createPath, useCreateBarPaths } from './useCreateBarPaths';
import { BarGroup } from './BarGroup';

interface BatchBarPlotProps extends Omit<IndividualBarPlotProps, 'onItemClick'> {
  onItemClick?: (event: ChartsActivationEvent, barItemIdentifier: BarItemIdentifier) => void;
}

export function BatchBarPlot({
  completedData,
  borderRadius = 0,
  onItemClick,
  skipAnimation = false,
}: BatchBarPlotProps) {
  useRegisterItemClickHandlers(onItemClick);

  return (
    <React.Fragment>
      {completedData.map((series) => (
        <SeriesBatchPlot
          key={series.seriesId}
          series={series}
          borderRadius={borderRadius}
          skipAnimation={skipAnimation}
        />
      ))}
    </React.Fragment>
  );
}

const MemoFadedHighlightedBars = React.memo(FadedHighlightedBars);
const MemoBatchBarSeriesPlot = React.memo(BatchBarSeriesPlot);

function SeriesBatchPlot({
  series,
  borderRadius,
  skipAnimation,
}: {
  series: ProcessedBarSeriesData;
  borderRadius: number;
  skipAnimation: boolean;
}) {
  const classes = useUtilityClasses();
  const { store } = useChartsContext<[UseChartHighlightSignature<'bar'>]>();
  const isSeriesHighlighted = store.use(selectorChartIsSeriesHighlighted, series.seriesId);
  const isSeriesFaded = store.use(selectorChartIsSeriesFaded, series.seriesId);
  const originGroups = useOriginGroups(series);

  return (
    <React.Fragment>
      {originGroups.map((group, index) => (
        <BarGroup
          // Index keys so a changing origin (e.g. on resize) doesn't remount and replay the reveal.
          key={index}
          className={classes.series}
          data-series={series.seriesId}
          layout={series.layout}
          xOrigin={group.xOrigin}
          yOrigin={group.yOrigin}
          skipAnimation={skipAnimation}
          data-faded={isSeriesFaded || undefined}
          data-highlighted={isSeriesHighlighted || undefined}
        >
          <MemoBatchBarSeriesPlot processedSeries={group.series} borderRadius={borderRadius} />
        </BarGroup>
      ))}
      <MemoFadedHighlightedBars processedSeries={series} borderRadius={borderRadius} />
    </React.Fragment>
  );
}

/**
 * Splits the series bars by origin, so each group is revealed from where its bars start.
 * Without a stack baseline, every bar shares the series origin and there is one group.
 */
function useOriginGroups(series: ProcessedBarSeriesData) {
  return React.useMemo(() => {
    const isVertical = series.layout === 'vertical';
    const groups = new Map<number, ProcessedBarSeriesData['data']>();
    for (const bar of series.data) {
      const origin = isVertical ? bar.yOrigin : bar.xOrigin;
      const bars = groups.get(origin);
      if (bars) {
        bars.push(bar);
      } else {
        groups.set(origin, [bar]);
      }
    }
    if (groups.size === 0) {
      return [{ xOrigin: series.xOrigin, yOrigin: series.yOrigin, series }];
    }
    return Array.from(groups, ([origin, data]) => ({
      xOrigin: isVertical ? series.xOrigin : origin,
      yOrigin: isVertical ? origin : series.yOrigin,
      series: groups.size === 1 ? series : { ...series, data },
    }));
  }, [series]);
}

function BatchBarSeriesPlot({
  processedSeries,
  borderRadius,
}: {
  processedSeries: ProcessedBarSeriesData;
  borderRadius: number;
}) {
  const paths = useCreateBarPaths(processedSeries, borderRadius);
  const children: React.ReactNode[] = [];

  let i = 0;
  for (const [fill, dArray] of paths.entries()) {
    for (const d of dArray) {
      children.push(<path key={i} fill={fill} d={d} />);
      i += 1;
    }
  }

  return <React.Fragment>{children}</React.Fragment>;
}

function FadedHighlightedBars({
  processedSeries,
  borderRadius,
}: {
  processedSeries: ProcessedBarSeriesData;
  borderRadius: number;
}) {
  const { store } = useChartsContext<[UseChartHighlightSignature<'bar'>]>();
  const seriesHighlightedDataIndex = store.use(
    selectorChartSeriesHighlightedItem,
    processedSeries.seriesId,
  );
  const seriesUnfadedDataIndex = store.use(
    selectorChartSeriesUnfadedItem,
    processedSeries.seriesId,
  );

  const seriesHighlightedItem =
    seriesHighlightedDataIndex != null
      ? processedSeries.data.find((v) => v.dataIndex === seriesHighlightedDataIndex) || null
      : null;

  const seriesUnfadedItem =
    seriesUnfadedDataIndex != null
      ? processedSeries.data.find((v) => v.dataIndex === seriesUnfadedDataIndex) || null
      : null;

  const siblings: React.ReactNode[] = [];
  if (seriesHighlightedItem != null) {
    siblings.push(
      <path
        key={`highlighted-${processedSeries.seriesId}`}
        fill={seriesHighlightedItem.color}
        filter="brightness(120%)"
        data-highlighted
        d={createPath(seriesHighlightedItem, borderRadius)}
      />,
    );
  }

  if (seriesUnfadedItem != null) {
    siblings.push(
      <path
        key={`unfaded-${seriesUnfadedItem.seriesId}`}
        fill={seriesUnfadedItem.color}
        d={createPath(seriesUnfadedItem, borderRadius)}
      />,
    );
  }

  return <React.Fragment>{siblings}</React.Fragment>;
}
