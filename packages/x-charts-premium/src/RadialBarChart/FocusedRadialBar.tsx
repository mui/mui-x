'use client';
import { arc as d3Arc } from '@mui/x-charts-vendor/d3-shape';
import { useTheme } from '@mui/material/styles';
import { useFocusedItem } from '@mui/x-charts/hooks';
import {
  FocusRing,
  getFocusRingStyle,
  selectorChartPolarCenter,
  useChartsContext,
} from '@mui/x-charts/internals';
import { useRadialBarPlotData } from './useRadialBarPlotData';

const MIN_FOCUS_RADIUS = 8;

export function FocusedRadialBar() {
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
  const shape =
    bar && bar.outerRadius < 1 ? { ...bar, outerRadius: bar.innerRadius + MIN_FOCUS_RADIUS } : bar;
  const d = shape && !shape.hidden ? d3Arc()(shape) : null;
  if (!d) {
    return null;
  }

  const focusRing = getFocusRingStyle(theme);
  if (focusRing) {
    return (
      <FocusRing ring={focusRing} transform={`translate(${cx} ${cy})`} shape={<path d={d} />} />
    );
  }

  return (
    <path
      d={d}
      transform={`translate(${cx} ${cy})`}
      fill="none"
      stroke={(theme.vars ?? theme).palette.text.primary}
      strokeWidth={2}
      pointerEvents="none"
    />
  );
}
