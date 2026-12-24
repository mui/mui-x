import type { Theme } from '@mui/material/styles';
import type {} from '../themeAugmentation';
import { unstable_enhanceDensity as enhanceCommunityDensity } from '@mui/x-date-pickers/density';
import type { DensityEnhancedTheme } from '@mui/x-date-pickers/density';
import { dayCalendarClasses } from '@mui/x-date-pickers/DateCalendar';
import { digitalClockClasses } from '@mui/x-date-pickers/DigitalClock';
import {
  multiSectionDigitalClockClasses,
  multiSectionDigitalClockSectionClasses,
} from '@mui/x-date-pickers/MultiSectionDigitalClock';
import {
  getPickersDensityGeometry,
  pickersArrowSwitcherClasses,
  pickersToolbarClasses,
} from '@mui/x-date-pickers/internals';
import {
  addDefaultProps,
  addStyleOverride,
  getDensitySizing,
  warnIfDensityEnhanced,
} from '@mui/x-internals/densityTheme';
import { dateRangeCalendarClasses } from '../DateRangeCalendar';

/**
 * Make the Pro date and time pickers density-aware: the community enhancer
 * first, then the range components on top. Each tier emits only what it owns.
 *
 * The community enhancer returns a fresh theme with a fresh `components`
 * object, so this tier writes into it instead of copying the theme again.
 */
export function enhanceDensity<T extends Theme>(theme: T): DensityEnhancedTheme<T> {
  if (warnIfDensityEnhanced(theme, 'Date and Time Pickers')) {
    return theme as DensityEnhancedTheme<T>;
  }
  const enhanced = enhanceCommunityDensity(theme);
  const { spacing } = theme;
  const { touchTarget } = getDensitySizing(theme);
  const { components } = enhanced;

  const {
    dayGutter,
    weeksHeight,
    viewHeight,
    dayCellsWidth,
    dayColumns,
    calendarWidth,
    dayColumnWidth,
    daySize,
    minTargetSize,
    dayBox,
  } = getPickersDensityGeometry(theme);
  addStyleOverride(components, 'MuiPickersLayout', 'root', {
    [`&:has(.${dateRangeCalendarClasses.root})`]: {
      [`& .${multiSectionDigitalClockClasses.root}, & .${multiSectionDigitalClockSectionClasses.root}, & .${digitalClockClasses.root}`]:
        { maxHeight: `max(360px, ${viewHeight})` },
    },
  });
  const dayFillMargin = `calc((${dayColumnWidth} - max(${minTargetSize}px, min(${daySize}, calc(${dayColumnWidth} - 2 * var(--_dayMargin))))) / 2)`;
  addStyleOverride(components, 'MuiDateRangePickerDay', 'root', {
    '--PickerDay-size': touchTarget,
    '--PickerDay-horizontalMargin': dayGutter,
    ...dayBox,
    marginLeft: dayFillMargin,
    marginRight: dayFillMargin,
    '&::before, &::after': {
      '--PickerDay-horizontalMargin': `calc((${dayColumnWidth} - 100%) / 2)`,
    },
  });

  // Each month column wraps an internal DayCalendar (six weeks high) and, with
  // several calendars, an internal arrow switcher header. Neither has a theme
  // key of its own, so both nest under the column; the child combinator
  // outranks the switcher's own class, which is injected later.
  addStyleOverride(components, 'MuiDateRangeCalendar', 'monthContainer', {
    width: calendarWidth(dayColumns),
    [`&:has(.${dayCalendarClasses.weekNumberLabel})`]: { '--DateCalendar-dayColumns': 8 },
    [`& .${dayCalendarClasses.root}`]: { minHeight: weeksHeight },
    [`& .${dayCalendarClasses.slideTransition}`]: { minHeight: weeksHeight, minWidth: 'auto' },
    [`& .${dayCalendarClasses.weekDayLabel}, & .${dayCalendarClasses.weekNumberLabel}, & .${dayCalendarClasses.weekNumber}`]:
      { marginInline: dayGutter },
    [`& .${dayCalendarClasses.weekNumber}`]: {
      width: `min(${touchTarget}, calc(100cqi / ${dayColumns} - 2 * ${dayGutter}))`,
    },
    [`& > .${pickersArrowSwitcherClasses.root}`]: {
      paddingBlock: `${spacing('small')} ${spacing('xxSmall')}`,
      paddingInline: 0,
      width: dayCellsWidth(dayColumns),
      marginInline: 'auto',
    },
  });

  addStyleOverride(components, 'MuiDateTimeRangePickerTabs', 'root', {
    minHeight: `calc(${touchTarget} + ${spacing('small')})`,
  });
  addStyleOverride(components, 'MuiDateTimeRangePickerTabs', 'filler', { width: touchTarget });
  addStyleOverride(components, 'MuiTimeRangePickerTabs', 'tab', {
    minHeight: touchTarget,
    gap: spacing('xSmall'),
  });

  addStyleOverride(components, 'MuiTimeRangePickerToolbar', 'root', {
    paddingTop: spacing('small'),
    paddingBottom: spacing('xSmall'),
    [`& .${pickersToolbarClasses.title}`]: { paddingLeft: spacing('small') },
  });
  addStyleOverride(components, 'MuiTimeRangePickerToolbar', 'container', {
    variants: [{ props: { pickerVariant: 'mobile' }, style: { rowGap: spacing('xSmall') } }],
  });

  for (const name of [
    'MuiMultiInputDateRangeField',
    'MuiMultiInputTimeRangeField',
    'MuiMultiInputDateTimeRangeField',
  ] as const) {
    addDefaultProps(components, name, { spacing: spacing('medium') });
  }
  for (const name of [
    'MuiSingleInputDateRangeField',
    'MuiSingleInputTimeRangeField',
    'MuiSingleInputDateTimeRangeField',
  ] as const) {
    addDefaultProps(components, name, { slotProps: { clearIcon: { fontSize: 'medium' } } });
  }

  return enhanced;
}
