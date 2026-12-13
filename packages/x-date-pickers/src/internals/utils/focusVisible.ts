import type * as React from 'react';
import type { CSSObject, Theme } from '@mui/material/styles';

const TODAY_MARKER_CLEARANCE = 2;
const SELECTED_BAND_WIDTH = 2;
const DEFAULT_RING_SHADOW_VAR = '--_focusVisible-shadow';
const STANDALONE_BOX_SHADOWS = new Set([
  'none',
  'initial',
  'inherit',
  'unset',
  'revert',
  'revert-layer',
]);

type FocusVisibleStyle = CSSObject | React.CSSProperties;

function joinBoxShadows(...boxShadows: unknown[]) {
  return boxShadows
    .filter(
      (boxShadow): boxShadow is string =>
        typeof boxShadow === 'string' &&
        !STANDALONE_BOX_SHADOWS.has(boxShadow.trim()) &&
        !boxShadow.includes(DEFAULT_RING_SHADOW_VAR),
    )
    .join(', ');
}

export function getTodayFocusVisible(theme: Theme, markerColor: string): FocusVisibleStyle {
  const marker = `inset 0 0 0 1px ${markerColor}`;
  const insetRing = theme.applyFocusVisible?.('inset');
  if (!insetRing) {
    if (!theme.focusVisible) {
      return {};
    }
    return {
      ...theme.focusVisible,
      boxShadow: joinBoxShadows(marker, theme.focusVisible.boxShadow),
    };
  }
  const { outlineOffset = 0 } = insetRing;
  return {
    ...insetRing,
    outlineOffset:
      typeof outlineOffset === 'number'
        ? outlineOffset - TODAY_MARKER_CLEARANCE
        : `calc(${outlineOffset} - ${TODAY_MARKER_CLEARANCE}px)`,
    boxShadow: joinBoxShadows(marker, insetRing.boxShadow),
  };
}

export function getSelectedFocusVisible(theme: Theme, bandColor: string): FocusVisibleStyle {
  const insetRing = theme.applyFocusVisible?.('inset');
  if (!insetRing) {
    return {};
  }
  const themeRingShadow = joinBoxShadows(insetRing.boxShadow);
  if (themeRingShadow) {
    return { boxShadow: themeRingShadow };
  }
  const { outlineOffset = 0 } = insetRing;
  const bandSpread =
    typeof outlineOffset === 'number'
      ? `${Math.max(-outlineOffset, 0) + SELECTED_BAND_WIDTH}px`
      : `calc(-1 * (${outlineOffset}) + ${SELECTED_BAND_WIDTH}px)`;
  return { boxShadow: `inset 0 0 0 ${bandSpread} ${bandColor}` };
}

export function getDayFocusTint(theme: Theme): FocusVisibleStyle {
  return {
    backgroundColor: theme.alpha(
      (theme.vars || theme).palette.primary.main,
      (theme.vars || theme).palette.action.focusOpacity,
    ),
  };
}
