'use client';
import type * as React from 'react';
import clsx from 'clsx';
import { useTheme } from '@mui/material/styles';
import { useItemHighlightState } from '../hooks/useItemHighlightState';
import { FocusRing, getFocusRingStyle } from '../internals/components/FocusRing';
import { useFocusedItem } from '../hooks/useFocusedItem';
import { useUtilityClasses } from './scatterClasses';
import { useScatterItemPosition } from './useScatterItemPosition';
import { HIGHLIGHTED_MARKER_SCALE } from './markerScale';

export function FocusedScatterMark({ className, ...props }: React.SVGAttributes<SVGRectElement>) {
  const theme = useTheme();
  const focusRing = getFocusRingStyle(theme);
  const focusedItem = useFocusedItem();
  const classes = useUtilityClasses();

  const scatterItem = focusedItem?.type === 'scatter' ? focusedItem : null;
  const resolved = useScatterItemPosition(scatterItem);
  const isHighlighted = useItemHighlightState(scatterItem) === 'highlighted';

  if (!resolved) {
    return null;
  }

  const { cx, cy, markerSize } = resolved;
  const size = markerSize + 3;

  if (focusRing) {
    return (
      <FocusRing
        ring={focusRing}
        className={clsx(classes.focusedMark, className)}
        shape={
          <circle
            cx={cx}
            cy={cy}
            r={Math.max((isHighlighted ? HIGHLIGHTED_MARKER_SCALE : 1) * markerSize, 3)}
          />
        }
        ringProps={props}
      />
    );
  }

  return (
    <rect
      className={clsx(classes.focusedMark, className)}
      fill="none"
      stroke={(theme.vars ?? theme).palette.text.primary}
      strokeWidth={2}
      x={cx - size}
      y={cy - size}
      width={2 * size}
      height={2 * size}
      rx={3}
      ry={3}
      {...props}
    />
  );
}
