'use client';
import { useRtl } from '@mui/system/RtlProvider';
import { useIsHydrated } from '@mui/x-internals/useIsHydrated';
import { clampAngle } from '../internals/clampAngle';
import { ellipsize, getRotatedTextBounds } from '../internals/ellipsize';
import { getStringSize } from '../internals/domUtils';
import { useDrawingArea } from '../hooks/useDrawingArea';
import type { TickItem } from '../hooks/useTicks';
import { getWordsByLines } from '../internals/getWordsByLines';
import type { ChartsTextStyle } from '../internals/getWordsByLines';

function measureTickLabel(text: string, style: ChartsTextStyle | undefined) {
  if (!text.includes('\n')) {
    return getStringSize(text, style);
  }

  // ChartsText advances every tspan by the height of the first line, including blank lines.
  const lines = getWordsByLines({ text, style, needsComputation: true });
  let width = 0;
  let height = 0;
  for (const line of lines) {
    width = Math.max(width, line.width);
    height = Math.max(height, line.height);
  }

  return { width, height: height + (lines.length - 1) * lines[0].height };
}

export function useTickLabels(
  direction: 'x' | 'y',
  visibleLabels: Iterable<TickItem>,
  maxSize: number,
  tickLabelStyle: ChartsTextStyle | undefined,
) {
  const isRtl = useRtl();
  const drawingArea = useDrawingArea();
  const isHydrated = useIsHydrated();

  if (!isHydrated) {
    return new Map(Array.from(visibleLabels, (item) => [item, item.formattedValue]));
  }

  const shortenedLabels = new Map<TickItem, string>();
  const isHorizontal = direction === 'x';
  const svgSize = isHorizontal
    ? drawingArea.left + drawingArea.width + drawingArea.right
    : drawingArea.top + drawingArea.height + drawingArea.bottom;

  // Measure both axes vertically. A clockwise quarter turn maps left/right to above/below
  // and the height available for an X tick label to the width available for a Y tick label.
  const boundsConfig = {
    angle: clampAngle((tickLabelStyle?.angle ?? 0) + (isHorizontal ? 90 : 0)),
    textAnchor: tickLabelStyle?.textAnchor,
    dominantBaseline: tickLabelStyle?.dominantBaseline,
    isRtl,
  };

  for (const item of visibleLabels) {
    if (item.formattedValue) {
      const anchor = item.offset + item.labelOffset;
      const remaining = svgSize - anchor;

      const doesTextFit = (text: string) => {
        const bounds = getRotatedTextBounds(measureTickLabel(text, tickLabelStyle), boundsConfig);

        return bounds.width <= maxSize && bounds.above <= anchor && bounds.below <= remaining;
      };

      shortenedLabels.set(item, ellipsize(item.formattedValue.toString(), doesTextFit));
    }
  }

  return shortenedLabels;
}
