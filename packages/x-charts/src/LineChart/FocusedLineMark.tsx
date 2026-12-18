'use client';
import { symbol as d3Symbol, symbolsFill as d3SymbolsFill } from '@mui/x-charts-vendor/d3-shape';
import { useTheme } from '@mui/material/styles';
import { getSymbol } from '../internals/getSymbol';
import { FocusRing, getFocusRingStyle } from '../internals/components/FocusRing';
import { useFocusedItem } from '../hooks/useFocusedItem';
import { getValueToPositionMapper, useLineSeriesContext, useXAxes, useYAxes } from '../hooks';
import { HIGHLIGHT_RADIUS, MARK_RADIUS, MARK_STROKE_WIDTH, isMarkShown } from './lineMark';

const RADIUS = 6;
export function FocusedLineMark() {
  const theme = useTheme();
  const focusRing = getFocusRingStyle(theme);
  const focusedItem = useFocusedItem();

  const lineSeries = useLineSeriesContext();
  const { xAxis, xAxisIds } = useXAxes();
  const { yAxis, yAxisIds } = useYAxes();

  if (focusedItem === null || focusedItem.type !== 'line' || !lineSeries) {
    return null;
  }

  const series = lineSeries.series[focusedItem.seriesId];

  if (!series || series.hidden) {
    return null;
  }

  if (series.data[focusedItem.dataIndex] == null) {
    // Handle missing data
    return null;
  }

  const xAxisId = series.xAxisId ?? xAxisIds[0];
  const yAxisId = series.yAxisId ?? yAxisIds[0];

  const y = yAxis[yAxisId].scale(series.visibleStackedData[focusedItem.dataIndex][1])!;

  if (focusRing) {
    const { showMark, shape = 'circle' } = series;
    const position = xAxis[xAxisId].data![focusedItem.dataIndex];
    const markX = getValueToPositionMapper(xAxis[xAxisId].scale)(position);
    const value = series.visibleStackedData[focusedItem.dataIndex][1];
    const isMarkDrawn = isMarkShown(showMark, {
      x: markX,
      y,
      index: focusedItem.dataIndex,
      position,
      value,
    });
    return (
      <FocusRing
        ring={focusRing}
        transform={`translate(${markX}, ${y})`}
        itemStrokeWidth={isMarkDrawn ? MARK_STROKE_WIDTH : 0}
        shape={
          shape === 'circle' ? (
            <circle r={isMarkDrawn ? MARK_RADIUS : HIGHLIGHT_RADIUS} />
          ) : (
            <path d={d3Symbol(d3SymbolsFill[getSymbol(shape)])()!} />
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
      x={xAxis[xAxisId].scale(xAxis[xAxisId].data![focusedItem.dataIndex])! - RADIUS}
      y={yAxis[yAxisId].scale(series.visibleStackedData[focusedItem.dataIndex][1])! - RADIUS}
      width={2 * RADIUS}
      height={2 * RADIUS}
      rx={3}
      ry={3}
    />
  );
}
