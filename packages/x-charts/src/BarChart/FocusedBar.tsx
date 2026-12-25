'use client';
import type * as React from 'react';
import { useTheme } from '@mui/material/styles';
import { FocusRing, getFocusRingStyle, getVisibleRect } from '../internals/components/FocusRing';
import { useFocusedItem } from '../hooks/useFocusedItem';
import { useBarSeriesContext, useDrawingArea, useXAxes, useYAxes } from '../hooks';
import { createGetBarDimensions } from '../internals/createGetBarDimensions';

export function FocusedBar(props: React.SVGAttributes<SVGRectElement>) {
  const theme = useTheme();
  const focusRing = getFocusRingStyle(theme);
  const focusedItem = useFocusedItem();

  const barSeries = useBarSeriesContext();
  const { xAxis, xAxisIds } = useXAxes();
  const { yAxis, yAxisIds } = useYAxes();
  const drawingArea = useDrawingArea();

  if (focusedItem === null || focusedItem.type !== 'bar' || !barSeries) {
    return null;
  }

  const series = barSeries.series[focusedItem.seriesId];

  if (!series || series.hidden) {
    return null;
  }

  if (series.data[focusedItem.dataIndex] == null) {
    // Handle missing data
    return null;
  }

  const xAxisId = series.xAxisId ?? xAxisIds[0];
  const yAxisId = series.yAxisId ?? yAxisIds[0];

  const xAxisConfig = xAxis[xAxisId];
  const yAxisConfig = yAxis[yAxisId];

  const verticalLayout = barSeries.series[focusedItem.seriesId].layout === 'vertical';

  const groupIndex = barSeries.stackingGroups.findIndex((group) =>
    group.ids.includes(focusedItem.seriesId),
  );

  const barDimensions = createGetBarDimensions({
    verticalLayout,
    xAxisConfig,
    yAxisConfig,
    series,
    numberOfGroups: barSeries.stackingGroups.length,
  })(focusedItem.dataIndex, groupIndex);

  if (barDimensions === null) {
    return null;
  }

  const { x, y, height, width } = barDimensions;
  if (focusRing) {
    const visible = getVisibleRect({ x, y, width, height }, drawingArea);
    if (!visible) {
      return null;
    }
    return (
      <FocusRing
        ring={focusRing}
        shape={
          <path
            d={`M${visible.x},${visible.y}h${visible.width}v${visible.height}h${-visible.width}Z`}
          />
        }
        ringProps={props}
      />
    );
  }
  return (
    <rect
      fill="none"
      stroke={(theme.vars ?? theme).palette.text.primary}
      strokeWidth={2}
      x={x - 3}
      y={y - 3}
      width={width + 6}
      height={height + 6}
      rx={3}
      ry={3}
      {...props}
    />
  );
}
