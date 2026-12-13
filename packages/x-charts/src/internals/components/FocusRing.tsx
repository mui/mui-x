'use client';
import * as React from 'react';
import { styled, useTheme } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import useId from '@mui/utils/useId';
import { ChartsClipPath } from '../../ChartsClipPath';

const BAND_SHADOW = /^0(?:px)? 0(?:px)? 0(?:px)? (\d+(?:\.\d+)?)px (.+)$/;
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
  band: { spread: number; color: string } | null;
}

const PX_LENGTH = /^(-?\d*\.?\d+)px$/;

const BAND_ATTRIBUTE = { 'data-focus-band': '' };
const RING_ATTRIBUTE = { 'data-focus-ring': '' };

const FocusRingRoot = styled('g')({
  '@media (forced-colors: active)': {
    '& > [data-focus-band]': { stroke: 'Canvas' },
    '& > [data-focus-ring]': { stroke: 'Highlight' },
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
  const band = typeof ring.boxShadow === 'string' ? BAND_SHADOW.exec(ring.boxShadow.trim()) : null;
  return {
    color: String(ring.outlineColor),
    width: toPxLength(ring.outlineWidth, 2),
    offset: Math.max(0, toPxLength(ring.outlineOffset, 0)),
    band: band ? { spread: parseFloat(band[1]), color: band[2] } : null,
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
        {ring.band && (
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
      {ring.band &&
        React.cloneElement(shape, {
          ...geometry,
          fill: 'none',
          stroke: ring.band.color,
          strokeWidth: 2 * ring.band.spread + itemStrokeWidth,
          strokeLinejoin: 'miter',
          mask: `url(#${id}-item)`,
          ...BAND_ATTRIBUTE,
        })}
      {React.cloneElement(shape, {
        ...ringProps,
        fill: 'none',
        stroke: ring.color,
        strokeWidth: ringStrokeWidth,
        strokeLinejoin: 'miter',
        mask: `url(#${id}-ring)`,
        ...RING_ATTRIBUTE,
      })}
    </FocusRingRoot>
  );
}

export function FocusRingClip(props: { clipPathId: string; children: React.ReactNode }) {
  const { clipPathId, children } = props;
  const theme = useTheme();
  const ring = getFocusRingStyle(theme);
  const reach = ring ? ring.offset + ring.width : 0;
  const id = `${clipPathId}-focus`;
  return (
    <React.Fragment>
      <ChartsClipPath id={id} offset={{ top: reach, right: reach, bottom: reach, left: reach }} />
      <g clipPath={`url(#${id})`}>{children}</g>
    </React.Fragment>
  );
}
