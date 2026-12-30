'use client';
import * as React from 'react';
import { styled, useTheme } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import useId from '@mui/utils/useId';
import type { ChartDrawingArea } from '../../hooks/useDrawingArea';

const BAND_SHADOW = /^0(?:px)? 0(?:px)? 0(?:px)? (\d+(?:\.\d+)?)px (.+)$/;
const SHADOW_LAYER_SEPARATOR = /,(?![^(]*\))/;
const MASK_EXTENT = 100000;
const GEOMETRY_KEYS = [
  'x',
  'y',
  'width',
  'height',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'd',
  'points',
  'transform',
] as const;

export interface FocusRingStyle {
  color: string;
  width: number;
  offset: number;
  bands: { spread: number; color: string }[];
}

const PX_LENGTH = /^(-?\d*\.?\d+)px$/;

const FocusRingRoot = styled('g')({
  '@media (forced-colors: active)': {
    '& > :not(defs, :last-child)': { stroke: 'Canvas' },
    '& > :last-child': { stroke: 'Highlight' },
  },
});

const toPxLength = (value: unknown, fallback: number) => {
  if (typeof value === 'number') {
    return value;
  }
  const match = typeof value === 'string' ? PX_LENGTH.exec(value.trim()) : null;
  return match ? parseFloat(match[1]) : fallback;
};

export function getFocusRingStyle(theme: Theme): FocusRingStyle | null {
  const ring = theme.focusVisible;
  if (!ring) {
    return null;
  }
  const layers =
    typeof ring.boxShadow === 'string' ? ring.boxShadow.split(SHADOW_LAYER_SEPARATOR) : [];
  const bands = layers.flatMap((layer) => {
    const match = BAND_SHADOW.exec(layer.trim());
    return match ? [{ spread: parseFloat(match[1]), color: match[2] }] : [];
  });
  const color = String(ring.outlineColor).trim();
  if (color === 'transparent' && bands.length === 0) {
    return null;
  }
  return {
    color,
    width: toPxLength(ring.outlineWidth, 2),
    offset: Math.max(0, toPxLength(ring.outlineOffset, 0)),
    bands,
  };
}

export interface FocusRingProps extends React.SVGAttributes<SVGGElement> {
  ring: FocusRingStyle;
  shape: React.ReactElement<React.SVGAttributes<SVGElement>>;
  itemStrokeWidth?: number;
  ringProps?: React.SVGAttributes<SVGElement>;
}

export function FocusRing(props: FocusRingProps) {
  const { ring, shape, itemStrokeWidth = 0, ringProps = {}, ...other } = props;
  const id = useId();
  const geometry = Object.fromEntries(
    GEOMETRY_KEYS.filter((key) => ringProps[key] !== undefined).map((key) => [key, ringProps[key]]),
  );
  const maskBox = {
    x: -MASK_EXTENT,
    y: -MASK_EXTENT,
    width: 2 * MASK_EXTENT,
    height: 2 * MASK_EXTENT,
  };
  // A stroke is centered on the shape's outline, so a stroke that reaches `d` past the item
  // edge is `2 * d` wide, plus the item's own stroke. The masks then remove the inner half.
  const cutStrokeWidth = 2 * ring.offset + itemStrokeWidth;
  const ringStrokeWidth = 2 * (ring.offset + ring.width) + itemStrokeWidth;

  return (
    <FocusRingRoot pointerEvents="none" {...other}>
      <defs>
        <mask id={`${id}-ring`} maskUnits="userSpaceOnUse" {...maskBox}>
          <rect {...maskBox} fill="white" />
          {React.cloneElement(shape, {
            ...geometry,
            fill: 'black',
            stroke: 'black',
            strokeWidth: cutStrokeWidth,
            strokeLinejoin: 'miter',
          })}
        </mask>
        {ring.bands.length > 0 && (
          <mask id={`${id}-item`} maskUnits="userSpaceOnUse" {...maskBox}>
            <rect {...maskBox} fill="white" />
            {React.cloneElement(shape, {
              ...geometry,
              fill: 'black',
              stroke: 'black',
              strokeWidth: itemStrokeWidth,
            })}
          </mask>
        )}
      </defs>
      {ring.bands.toReversed().map((band, index) =>
        React.cloneElement(shape, {
          key: index,
          ...geometry,
          fill: 'none',
          stroke: band.color,
          strokeWidth: 2 * band.spread + itemStrokeWidth,
          strokeLinejoin: 'miter',
          mask: `url(#${id}-item)`,
        }),
      )}
      {React.cloneElement(shape, {
        ...ringProps,
        fill: 'none',
        stroke: ring.color,
        strokeWidth: ringStrokeWidth,
        strokeLinejoin: 'miter',
        mask: `url(#${id}-ring)`,
      })}
    </FocusRingRoot>
  );
}

export function FocusRingClip(props: { clipPathId: string; children: React.ReactNode }) {
  const { clipPathId, children } = props;
  const theme = useTheme();
  if (getFocusRingStyle(theme)) {
    return <React.Fragment>{children}</React.Fragment>;
  }
  return <g clipPath={`url(#${clipPathId})`}>{children}</g>;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getVisibleRect(rect: Rect, area: ChartDrawingArea): Rect | null {
  const left = Math.max(rect.x, area.left);
  const top = Math.max(rect.y, area.top);
  const right = Math.min(rect.x + rect.width, area.left + area.width);
  const bottom = Math.min(rect.y + rect.height, area.top + area.height);
  const isHidden = (start: number, end: number, size: number) =>
    end < start || (end === start && size > 0);
  if (isHidden(left, right, rect.width) || isHidden(top, bottom, rect.height)) {
    return null;
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}
