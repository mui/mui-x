'use client';
import { symbol as d3Symbol, symbolsFill as d3SymbolsFill } from '@mui/x-charts-vendor/d3-shape';
import { useTheme } from '@mui/material/styles';
import { useFocusedItem } from '@mui/x-charts/hooks';
import { FocusRing, getFocusRingStyle, getSymbol } from '@mui/x-charts/internals';
import { useRadialLinePlotData } from './useRadialLinePlotData';
import { HIGHLIGHT_RADIUS, MARK_RADIUS } from './radialLineMark';

const RADIUS = 6;

export function FocusedRadialLineMark() {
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

  const focusRing = getFocusRingStyle(theme);
  if (focusRing) {
    return (
      <FocusRing
        ring={focusRing}
        transform={`translate(${point.x}, ${point.y})`}
        shape={
          series.shape === 'circle' || !series.showMark ? (
            <circle r={series.showMark ? MARK_RADIUS : HIGHLIGHT_RADIUS} />
          ) : (
            <path d={d3Symbol(d3SymbolsFill[getSymbol(series.shape)])()!} />
          )
        }
      />
    );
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
    />
  );
}
