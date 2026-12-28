'use client';
import type * as React from 'react';
import { path as d3Path } from '@mui/x-charts-vendor/d3-path';
import { useTheme } from '@mui/material/styles';
import { useFocusedItem } from '@mui/x-charts/hooks';
import { selectorChartPolarCenter, useChartsContext } from '@mui/x-charts/internals';
import { useRadialBarPlotData } from './useRadialBarPlotData';

const PADDING = 3;
// Keeps the outlines of 0-value bars distinguishable from each other.
const MIN_OUTER_RADIUS = 8;

interface ArcGeometry {
  startAngle: number;
  endAngle: number;
  innerRadius: number;
  outerRadius: number;
}

/**
 * Outline the arc with a 3px gap: edges run parallel to the bar's edges,
 * and a wedge tip at the center is wrapped by a cap behind it.
 */
function getFocusPath({ startAngle, endAngle, innerRadius, outerRadius }: ArcGeometry) {
  const r1 = Math.max(outerRadius + PADDING, MIN_OUTER_RADIUS);
  const r0 = innerRadius - PADDING;
  const outerPadding = Math.asin(PADDING / r1);
  // d3-path angles start at 3 o'clock, d3-shape angles at 12 o'clock.
  const a0 = startAngle - Math.PI / 2;
  const a1 = endAngle - Math.PI / 2;
  const halfOpening = Math.max(0, Math.PI - (endAngle - startAngle) / 2);
  const path = d3Path();

  if (halfOpening <= Math.PI / 2) {
    // Distance from the center at which the two parallel edges meet.
    const tip = PADDING / Math.sin(halfOpening);

    if (tip >= r0) {
      if (tip < r1) {
        path.arc(0, 0, r1, a0 - outerPadding, a1 + outerPadding);
        path.lineTo(tip * Math.cos(a1 + halfOpening), tip * Math.sin(a1 + halfOpening));
      } else {
        path.arc(0, 0, r1, 0, 2 * Math.PI);
      }
      path.closePath();
      if (r0 > 0) {
        path.moveTo(r0, 0);
        path.arc(0, 0, r0, 0, 2 * Math.PI);
        path.closePath();
      }
      return path.toString();
    }
  }

  path.arc(0, 0, r1, a0 - outerPadding, a1 + outerPadding);
  if (r0 > PADDING) {
    const innerPadding = Math.asin(PADDING / r0);
    path.arc(0, 0, r0, a1 + innerPadding, a0 - innerPadding, true);
  } else {
    path.arc(0, 0, PADDING, a1 + Math.PI / 2, a0 - Math.PI / 2);
  }
  path.closePath();
  return path.toString();
}

export function FocusedRadialBar(props: React.SVGAttributes<SVGPathElement>) {
  const theme = useTheme();
  const focusedItem = useFocusedItem();
  const { completedData } = useRadialBarPlotData();
  const { store } = useChartsContext();
  const { cx, cy } = store.use(selectorChartPolarCenter);

  if (focusedItem?.type !== 'radialBar') {
    return null;
  }

  const bar = completedData
    .find((series) => series.seriesId === focusedItem.seriesId)
    ?.data.find((item) => item.dataIndex === focusedItem.dataIndex);
  const d = bar && !bar.hidden ? getFocusPath(bar) : null;

  if (!d) {
    return null;
  }

  return (
    <path
      d={d}
      transform={`translate(${cx} ${cy})`}
      fill="none"
      stroke={(theme.vars ?? theme).palette.text.primary}
      strokeWidth={2}
      pointerEvents="none"
      {...props}
    />
  );
}
