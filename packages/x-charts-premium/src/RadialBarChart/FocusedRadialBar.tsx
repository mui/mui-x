'use client';
import type * as React from 'react';
import { arc as d3Arc } from '@mui/x-charts-vendor/d3-shape';
import { useTheme } from '@mui/material/styles';
import { useFocusedItem } from '@mui/x-charts/hooks';
import { selectorChartPolarCenter, useChartsContext } from '@mui/x-charts/internals';
import { useRadialBarPlotData } from './useRadialBarPlotData';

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
  let d: string | null = null;
  if (bar && !bar.hidden) {
    const outerRadius = bar.outerRadius + 3;
    // 3px gap at the outer corners.
    const anglePadding = 3 / outerRadius;
    d = d3Arc()({
      startAngle: bar.startAngle - anglePadding,
      endAngle: bar.endAngle + anglePadding,
      innerRadius: Math.max(0, bar.innerRadius - 3),
      outerRadius,
    });
  }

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
