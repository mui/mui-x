export type DensityStepKey =
  'xxSmall' | 'xSmall' | 'small' | 'medium' | 'large' | 'xLarge' | 'xxLarge';

export interface DensityScale {
  touchTarget: number;
  iconSize: number;
  spacing: Record<DensityStepKey, number>;
}

// Typed structurally: `@mui/x-internals` has no `@mui/material` dependency, and the
// `@mui/material` peer range includes versions without density (before 9.6.0).
type DensityEnhancedThemeLike = {
  unstable_densityScale?: DensityScale;
  touchTarget?: string;
  iconSize?: string;
  vars?: { touchTarget?: string; iconSize?: string } | null;
};

export function getDensityScale(theme: object): DensityScale {
  const scale = (theme as DensityEnhancedThemeLike).unstable_densityScale;
  if (!scale) {
    throw new Error(
      'MUI X: `unstable_enhanceDensity` received a theme without `theme.unstable_densityScale`.\n' +
        'The MUI X enhancers read every size from that scale, so they cannot make the components follow the density.\n' +
        'Apply `unstable_enhanceDensity` from `@mui/material/styles` to the theme first, then the MUI X enhancer.\n' +
        'See https://mui.com/x/common-concepts/density/#apply-density.',
    );
  }
  return scale;
}

export interface DensitySizing {
  touchTarget: string;
  iconSize: string;
}

export function getDensitySizing(theme: object): DensitySizing {
  const enhanced = theme as DensityEnhancedThemeLike;
  const touchTarget = enhanced.vars?.touchTarget ?? enhanced.touchTarget;
  const iconSize = enhanced.vars?.iconSize ?? enhanced.iconSize;
  if (!touchTarget || !iconSize) {
    throw new Error(
      'MUI X: `unstable_enhanceDensity` received a theme without `theme.touchTarget` or `theme.iconSize`.\n' +
        'The MUI X enhancers size boxes and icons from these two values, so they cannot make the components follow the density.\n' +
        'Apply `unstable_enhanceDensity` from `@mui/material/styles` to the theme first, then the MUI X enhancer.\n' +
        'See https://mui.com/x/common-concepts/density/#apply-density.',
    );
  }
  return { touchTarget, iconSize };
}
