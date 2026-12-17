import type { Theme } from '@mui/material/styles';
import { getDensitySizing } from '@mui/x-internals/densityTheme';

export function getPickersDensityGeometry(theme: Theme) {
  const { spacing } = theme;
  const { touchTarget } = getDensitySizing(theme);
  const dayGutter = `calc(${spacing('xxSmall')} / 2)`;
  const dayRow = `calc(${touchTarget} + ${spacing('xxSmall')})`;
  const weeksHeight = `calc(${dayRow} * 6)`;
  const viewHeight = `calc(${spacing('small')} + ${touchTarget} + ${spacing('xxSmall')} + ${dayRow} * 7)`;
  const dayGridWidth = (columns: number | string) => `min(calc(${dayRow} * ${columns}), 100%)`;
  const dayCellsWidth = (columns: number | string) =>
    `min(calc(${dayRow} * ${columns} - 2 * ${dayGutter}), 100%)`;
  const dayColumns = 'var(--DateCalendar-dayColumns, 7)';
  const calendarWidth = (columns: number | string) =>
    `max(calc(${touchTarget} * 10), calc(${dayRow} * ${columns} + 2 * ${spacing('large')}))`;
  const minTargetSize = 24;
  return {
    dayGutter,
    dayRow,
    weeksHeight,
    viewHeight,
    dayGridWidth,
    dayCellsWidth,
    dayColumns,
    calendarWidth,
    minTargetSize,
  };
}
