'use client';
import type * as React from 'react';
import { useTheme } from '@mui/material/styles';
import { FocusRing, getFocusRingStyle } from '../internals/components/FocusRing';
import { useFocusedItem } from '../hooks/useFocusedItem';
import { useRadarSeriesData } from './RadarSeriesPlot/useRadarSeriesData';
import { RADAR_MARK_RADIUS } from './RadarSeriesPlot/radarMark';

export function FocusedRadarMark(props: React.SVGAttributes<SVGRectElement>) {
  const theme = useTheme();
  const focusRing = getFocusRingStyle(theme);
  const focusedItem = useFocusedItem();

  const seriesCoordinates = useRadarSeriesData(focusedItem?.seriesId);
  if (!focusedItem || focusedItem.type !== 'radar' || seriesCoordinates.length === 0) {
    return null;
  }

  if (seriesCoordinates[0].hidden) {
    return null;
  }

  const point = seriesCoordinates[0].points[focusedItem.dataIndex];

  if (focusRing) {
    return (
      <FocusRing
        ring={focusRing}
        itemStrokeWidth={seriesCoordinates[0].hideMark ? 0 : 1}
        shape={<circle cx={point.x} cy={point.y} r={RADAR_MARK_RADIUS} />}
        ringProps={props}
      />
    );
  }

  return (
    <rect
      fill="none"
      stroke={(theme.vars ?? theme).palette.text.primary}
      strokeWidth={2}
      x={point.x - 6}
      y={point.y - 6}
      width={2 * 6}
      height={2 * 6}
      rx={3}
      ry={3}
      {...props}
    />
  );
}
