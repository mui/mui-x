import type { Theme } from '@mui/material/styles';
import { unstable_enhanceDensity as enhanceProDensity } from '@mui/x-charts-pro/density';
import type { DensityEnhancedTheme } from '@mui/x-charts-pro/density';
import type { ChartsDensityComponents } from '@mui/x-charts/internals';
import {
  addStyleOverride,
  getDensitySizing,
  warnIfDensityEnhanced,
} from '@mui/x-internals/densityTheme';

// The palette option renders inside the data grid's charts panel and styles
// itself under the grid's theme name; that key is not typed in this package.
type ChartsPremiumDensityComponents = ChartsDensityComponents & {
  MuiDataGrid?: { styleOverrides?: Record<string, unknown> };
};

/**
 * Make the Premium charts density-aware: the Pro enhancer first (which runs
 * the community one), then the Premium-only parts on top.
 *
 * The Pro enhancer returns a fresh theme with a fresh `components` object, so
 * this tier writes into it instead of copying the theme again.
 */
export function enhanceDensity<T extends Theme>(theme: T): DensityEnhancedTheme<T> {
  if (warnIfDensityEnhanced(theme, 'Charts')) {
    return theme as DensityEnhancedTheme<T>;
  }
  const enhanced = enhanceProDensity(theme);
  const { spacing } = theme;
  const { iconSize } = getDensitySizing(theme);
  const components: ChartsPremiumDensityComponents = enhanced.components;

  addStyleOverride(components, 'MuiDataGrid', 'paletteOptionRoot', { gap: spacing('xSmall') });
  addStyleOverride(components, 'MuiDataGrid', 'paletteOptionIcon', {
    width: iconSize,
    height: iconSize,
  });

  return enhanced;
}
