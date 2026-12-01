import { alpha, Theme } from '@mui/material/styles';

/**
 * Applies the given action opacity to a palette color.
 * `theme.alpha` (Material UI v7.3+) also works with `cssVariables.nativeColor`,
 * where the `*Channel` tokens are not generated.
 * The `*Channel` tokens are only used as a fallback for older Material UI versions.
 */
export function alphaThemeColor(
  theme: Theme,
  color: 'primary.main' | 'action.active',
  opacity: 'hoverOpacity' | 'focusOpacity',
): string {
  const palette = (theme.vars || theme).palette;
  const baseColor = color === 'primary.main' ? palette.primary.main : palette.action.active;
  if (theme.alpha) {
    return theme.alpha(baseColor, palette.action[opacity]);
  }
  if (theme.vars) {
    const channel =
      color === 'primary.main'
        ? theme.vars.palette.primary.mainChannel
        : theme.vars.palette.action.activeChannel;
    return `rgba(${channel} / ${theme.vars.palette.action[opacity]})`;
  }
  return alpha(baseColor, theme.palette.action[opacity]);
}
