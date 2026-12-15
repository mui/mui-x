import type { CSSInterpolation, Theme } from '@mui/material/styles';
import type {} from '../themeAugmentation';

type SlotOverrides = { styleOverrides?: Record<string, CSSInterpolation> };

/**
 * These components resolve theme overrides by name, but the charts theme
 * augmentation does not list them, so their keys are typed loosely here.
 */
export type ChartsDensityComponents = NonNullable<Theme['components']> & {
  MuiChartsAxisHighlightValue?: SlotOverrides;
  MuiChartsLabelMark?: SlotOverrides;
  MuiContinuousColorLegend?: SlotOverrides;
  MuiPiecewiseColorLegend?: SlotOverrides;
  MuiChartsToolbar?: SlotOverrides;
  MuiChartsLabelGradient?: { defaultProps?: { thickness?: number } };
};
