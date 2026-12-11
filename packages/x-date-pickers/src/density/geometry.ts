import type { Theme } from '@mui/material/styles';
import { getDensitySizing } from '@mui/x-internals/densityTheme';

export function getPickersDensityGeometry(theme: Theme) {
  const { spacing } = theme;
  const { touchTarget } = getDensitySizing(theme);
  const dayGutter = `calc(${spacing('xxSmall')} / 2)`;
  const dayRow = `calc(${touchTarget} + ${spacing('xxSmall')})`;
  const weeksHeight = `calc(${dayRow} * 6)`;
  const viewHeight = `calc(${spacing('small')} + ${touchTarget} + ${spacing('xxSmall')} + ${dayRow} * 7)`;
  return { dayGutter, dayRow, weeksHeight, viewHeight };
}
