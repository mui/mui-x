import type { Theme } from '@mui/material/styles';
import { iconButtonClasses } from '@mui/material/IconButton';
import { inputAdornmentClasses } from '@mui/material/InputAdornment';
import { getDensitySizing } from '@mui/x-internals/densityTheme';

export function getGridDensityGeometry(theme: Theme) {
  const { spacing } = theme;
  const { touchTarget, iconSize } = getDensitySizing(theme);
  const bar = `calc(${touchTarget} + ${spacing('medium')})`;
  const smallButtonPull = `calc((${iconSize} - ${touchTarget} + ${spacing('xxSmall')}) / 2)`;
  const searchField = {
    [`& .${inputAdornmentClasses.positionEnd} .${iconButtonClasses.sizeSmall}.${iconButtonClasses.edgeEnd}`]:
      { marginRight: smallButtonPull },
  };
  return { bar, smallButtonPull, searchField };
}
