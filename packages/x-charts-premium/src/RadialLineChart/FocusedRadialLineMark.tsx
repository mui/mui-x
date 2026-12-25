'use client';
import type * as React from 'react';
import { useTheme } from '@mui/material/styles';
import { useFocusedItem } from '@mui/x-charts/hooks';
import { useRadialLinePlotData } from './useRadialLinePlotData';

const RADIUS = 6;

export function FocusedRadialLineMark(props: React.SVGAttributes<SVGRectElement>) {
  const theme = useTheme();
  const focusedItem = useFocusedItem();
  const completedData = useRadialLinePlotData();

  if (focusedItem?.type !== 'radialLine') {
    return null;
  }

  const series = completedData.find((item) => item.seriesId === focusedItem.seriesId);
  const point = series?.points.find((item) => item.dataIndex === focusedItem.dataIndex);

  if (!series || series.hidden || !point) {
    return null;
  }

  return (
    <rect
      fill="none"
      stroke={(theme.vars ?? theme).palette.text.primary}
      strokeWidth={2}
      x={point.x - RADIUS}
      y={point.y - RADIUS}
      width={2 * RADIUS}
      height={2 * RADIUS}
      rx={3}
      ry={3}
      pointerEvents="none"
      {...props}
    />
  );
}
