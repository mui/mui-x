import type { Theme } from '@mui/material/styles';
import type {} from '../themeAugmentation';
import { inputLabelClasses } from '@mui/material/InputLabel';
import { inputAdornmentClasses } from '@mui/material/InputAdornment';
import { iconButtonClasses } from '@mui/material/IconButton';
import {
  addDefaultProps,
  addStyleOverride,
  getDensityScale,
  getDensitySizing,
  markDensityEnhanced,
  warnIfDensityEnhanced,
} from '@mui/x-internals/densityTheme';
import { dateCalendarClasses } from '../DateCalendar';
import { dateTimePickerTabsClasses } from '../DateTimePicker';
import { digitalClockClasses } from '../DigitalClock';
import {
  multiSectionDigitalClockClasses,
  multiSectionDigitalClockSectionClasses,
} from '../MultiSectionDigitalClock';
import { pickersLayoutClasses } from '../PickersLayout';
import { getPickersDensityGeometry } from './geometry';

/** A theme whose `components` object the enhancer chain owns and can write into. */
export type DensityEnhancedTheme<T extends Theme> = T & {
  components: NonNullable<Theme['components']>;
};

/**
 * Make the date and time pickers density-aware on the scale the theme already
 * carries. Apply after `@mui/material`'s `unstable_enhanceDensity`; without it
 * the theme has no scale to read. Emits the community components only — the
 * Pro enhancer wraps this one and adds the range components.
 */
export function enhanceDensity<T extends Theme>(theme: T): DensityEnhancedTheme<T> {
  if (warnIfDensityEnhanced(theme, 'Date and Time Pickers')) {
    return theme as DensityEnhancedTheme<T>;
  }
  getDensityScale(theme);
  const components: NonNullable<Theme['components']> = { ...theme.components };
  const { spacing } = theme;
  const { touchTarget, iconSize } = getDensitySizing(theme);

  // The weekday and week-number labels and the weeks container hardcode the same
  // master constants, so all of them move together or the grid tears.
  const {
    dayGutter,
    dayRow,
    weeksHeight,
    viewHeight,
    clockColumnHeight,
    dayGridWidth,
    dayCellsWidth,
    dayColumns,
    calendarWidth,
    minTargetSize,
  } = getPickersDensityGeometry(theme);
  const gridWidth = dayGridWidth(dayColumns);
  const cellsWidth = dayCellsWidth(dayColumns);
  const dayGridRow = { width: gridWidth, marginInline: 'auto', justifyContent: 'space-around' };
  const dayColumnWidth = `100cqi / ${dayColumns}`;
  const dayMargin = `max(0px, min(var(--PickerDay-horizontalMargin), calc((${dayColumnWidth} - ${minTargetSize}px) / 2)))`;
  addStyleOverride(components, 'MuiPickerDay', 'root', {
    '--PickerDay-size': touchTarget,
    '--PickerDay-horizontalMargin': '0px',
    width: `min(var(--PickerDay-size), calc(${dayColumnWidth} - 2 * ${dayMargin}))`,
    minWidth: minTargetSize,
    marginLeft: dayMargin,
    marginRight: dayMargin,
  });
  const dayCellWidth = { width: `min(${touchTarget}, 100%)`, minWidth: minTargetSize };
  const dayLabel = { ...dayCellWidth, height: dayRow, marginInline: 0 };
  addStyleOverride(components, 'MuiDayCalendar', 'weekDayLabel', dayLabel);
  addStyleOverride(components, 'MuiDayCalendar', 'weekNumberLabel', dayLabel);
  addStyleOverride(components, 'MuiDayCalendar', 'weekNumber', {
    width: `min(${touchTarget}, calc(${dayColumnWidth}))`,
    minWidth: minTargetSize,
    height: touchTarget,
    marginInline: 0,
  });
  addStyleOverride(components, 'MuiDayCalendar', 'header', dayGridRow);
  addStyleOverride(components, 'MuiDayCalendar', 'weekContainer', {
    marginBlock: dayGutter,
    ...dayGridRow,
    containerType: 'inline-size',
  });
  addStyleOverride(components, 'MuiDayCalendar', 'slideTransition', { minHeight: weeksHeight });
  addStyleOverride(components, 'MuiDayCalendar', 'loadingContainer', { minHeight: weeksHeight });
  addStyleOverride(components, 'MuiDayCalendarSkeleton', 'root', { width: '100%' });
  addStyleOverride(components, 'MuiDayCalendarSkeleton', 'week', {
    marginBlock: dayGutter,
    ...dayGridRow,
  });
  addStyleOverride(components, 'MuiDayCalendarSkeleton', 'daySkeleton', {
    width: touchTarget,
    height: touchTarget,
    marginInline: 0,
  });

  // The calendar view is the header block plus seven rows (weekday labels and
  // six weeks). The header block is `small` plus one row, so the view is `small`
  // plus eight rows, the sum master hardcodes as its view height (336 = 16 + 8 * 40).
  // The date time picker caps its clock columns at that constant with
  // `maxHeight`, so a shorter calendar leaves that row at the clock height.
  const viewWidth = calendarWidth(7);
  addStyleOverride(components, 'MuiDateCalendar', 'root', {
    height: viewHeight,
    maxHeight: 'none',
    width: calendarWidth(dayColumns),
    maxWidth: '100%',
    minWidth: 'min-content',
    '--DateCalendar-dayColumns': 7,
    variants: [{ props: { displayWeekNumber: true }, style: { '--DateCalendar-dayColumns': 8 } }],
  });

  addStyleOverride(components, 'MuiPickersCalendarHeader', 'root', {
    minHeight: touchTarget,
    maxHeight: touchTarget,
    marginTop: spacing('small'),
    marginBottom: spacing('xxSmall'),
    paddingInline: 0,
    width: cellsWidth,
    minWidth: 'fit-content',
    marginInline: 'auto',
  });
  addStyleOverride(components, 'MuiPickersCalendarHeader', 'labelContainer', {
    paddingLeft: spacing('xSmall'),
  });
  addStyleOverride(components, 'MuiPickersCalendarHeader', 'label', {
    marginRight: spacing('xSmall'),
  });
  addStyleOverride(components, 'MuiPickersArrowSwitcher', 'button', {
    [`&.${iconButtonClasses.edgeEnd}`]: { marginRight: 0 },
    [`&.${iconButtonClasses.edgeStart}`]: { marginLeft: 0 },
  });
  addStyleOverride(components, 'MuiPickersArrowSwitcher', 'spacer', {
    width: spacing('xxSmall'),
  });

  const pill = {
    height: touchTarget,
    lineHeight: touchTarget,
    paddingBlock: 0,
    width: `calc(${touchTarget} * 2)`,
    maxWidth: '100%',
    borderRadius: `calc(${touchTarget} / 2)`,
  };
  addStyleOverride(components, 'MuiMonthCalendar', 'root', {
    width: cellsWidth,
    marginInline: 'auto',
    rowGap: spacing('medium'),
    paddingBlock: spacing('xSmall'),
    paddingInline: 0,
    display: 'grid',
    justifyContent: 'space-between',
    variants: [
      {
        props: { monthsPerRow: 3 },
        style: {
          gridTemplateColumns: 'repeat(3, minmax(0, max-content))',
          columnGap: spacing('large'),
        },
      },
      {
        props: { monthsPerRow: 4 },
        style: { gridTemplateColumns: 'repeat(4, minmax(0, max-content))' },
      },
    ],
  });
  addStyleOverride(components, 'MuiMonthCalendar', 'button', pill);
  // The four-per-row variant resets the block padding after the base rule, so
  // the block inset is scoped to the three-per-row layout.
  addStyleOverride(components, 'MuiYearCalendar', 'root', {
    width: cellsWidth,
    marginInline: 'auto',
    rowGap: spacing('small'),
    maxHeight: `calc(${dayRow} * 7)`,
    paddingInline: 0,
    display: 'grid',
    justifyContent: 'space-between',
    variants: [
      {
        props: { yearsPerRow: 3 },
        style: {
          gridTemplateColumns: 'repeat(3, minmax(0, max-content))',
          columnGap: spacing('large'),
          paddingBlock: spacing('xSmall'),
        },
      },
      {
        props: { yearsPerRow: 4 },
        style: { gridTemplateColumns: 'repeat(4, minmax(0, max-content))' },
      },
    ],
    // The fillers that complete the last row have a slot but no class key.
    '& > div:empty': { height: pill.height, width: pill.width, maxWidth: pill.maxWidth },
  });
  addStyleOverride(components, 'MuiYearCalendar', 'button', pill);

  // The first item's extra 4px top margin is subtracted as a literal by the digital clock's
  // scroll code, so it is left alone there.
  const clockItem = {
    minHeight: touchTarget,
    paddingBlock: 0,
    marginBlock: dayGutter,
    marginInline: spacing('xxSmall'),
  };
  addStyleOverride(components, 'MuiDigitalClock', 'item', {
    ...clockItem,
    paddingInline: spacing('medium'),
    '&:first-of-type': { marginTop: 4 },
  });
  addStyleOverride(components, 'MuiDigitalClock', 'list', { padding: 0 });
  addStyleOverride(components, 'MuiMultiSectionDigitalClockSection', 'root', { padding: 0 });
  addStyleOverride(components, 'MuiMultiSectionDigitalClockSection', 'item', {
    ...clockItem,
    marginInline: 'auto',
    paddingInline: spacing('xSmall'),
    '&:first-of-type': { marginTop: spacing('xxSmall') },
  });
  addStyleOverride(components, 'MuiClock', 'root', { margin: spacing('medium') });
  const meridiemButton = { minWidth: 0, minHeight: 0, height: 36, paddingInline: 4 };
  addStyleOverride(components, 'MuiClock', 'amButton', meridiemButton);
  addStyleOverride(components, 'MuiClock', 'pmButton', meridiemButton);
  addStyleOverride(components, 'MuiPickersLayout', 'root', {
    variants: [
      {
        props: { pickerOrientation: 'portrait', hasShortcuts: false },
        style: { gridAutoColumns: 'max-content minmax(0, auto) minmax(0, max-content)' },
      },
    ],
    [`&:has(.${dateCalendarClasses.root})`]: {
      [`& .${multiSectionDigitalClockClasses.root}, & .${multiSectionDigitalClockSectionClasses.root}, & .${digitalClockClasses.root}`]:
        { maxHeight: viewHeight },
      [`& .${pickersLayoutClasses.shortcuts}`]: { maxHeight: viewHeight },
    },
    [`&:has(.${dateTimePickerTabsClasses.root})`]: {
      [`& .${multiSectionDigitalClockClasses.root}`]: {
        width: viewWidth,
        maxWidth: '100%',
        maxHeight: viewHeight,
      },
      [`& .${multiSectionDigitalClockSectionClasses.root}`]: {
        maxHeight: clockColumnHeight,
      },
    },
  });
  addStyleOverride(components, 'MuiPickersLayout', 'contentWrapper', { minWidth: 0 });
  addStyleOverride(components, 'MuiPickersLayout', 'actionBar', {
    padding: spacing('xSmall'),
    gap: spacing('xSmall'),
  });

  // The landscape padding resets the portrait one after the base
  // rule, so it is restated in the same variant.
  addStyleOverride(components, 'MuiPickersToolbar', 'root', {
    padding: `${spacing('medium')} ${spacing('large')}`,
    variants: [
      { props: { pickerOrientation: 'landscape' }, style: { padding: spacing('medium') } },
    ],
  });
  addStyleOverride(components, 'MuiPickersToolbarButton', 'root', {
    minHeight: 0,
    padding: 0,
    textTransform: 'none',
  });
  addStyleOverride(components, 'MuiDatePickerToolbar', 'title', {
    variants: [
      { props: { pickerOrientation: 'landscape' }, style: { marginRight: spacing('medium') } },
    ],
  });
  const toolbarSeparator = { marginLeft: dayGutter, marginRight: spacing('xxSmall') };
  // The landscape am/pm block resets the inline margins after the base rule.
  const ampmSelection = {
    marginLeft: spacing('small'),
    variants: [
      {
        props: { pickerOrientation: 'landscape' },
        style: { marginTop: spacing('xxSmall'), marginLeft: 0 },
      },
    ],
  };
  addStyleOverride(components, 'MuiTimePickerToolbar', 'separator', toolbarSeparator);
  addStyleOverride(components, 'MuiTimePickerToolbar', 'ampmSelection', ampmSelection);
  addStyleOverride(components, 'MuiDateTimePickerToolbar', 'root', {
    paddingInline: spacing('medium'),
    variants: [
      {
        props: { toolbarVariant: 'desktop', pickerOrientation: 'portrait' },
        style: { paddingLeft: spacing('large'), paddingRight: 0 },
      },
    ],
  });
  addStyleOverride(components, 'MuiDateTimePickerToolbar', 'timeContainer', {
    variants: [
      {
        props: { toolbarVariant: 'desktop', pickerOrientation: 'portrait' },
        style: { gap: spacing('xSmall'), marginRight: spacing('xxSmall') },
      },
    ],
  });
  addStyleOverride(components, 'MuiDateTimePickerToolbar', 'separator', {
    variants: [{ props: { toolbarVariant: 'mobile' }, style: toolbarSeparator }],
  });
  addStyleOverride(components, 'MuiDateTimePickerToolbar', 'ampmSelection', ampmSelection);

  // Material's enhancer places every form control label through
  // `--_restY` / `--_shrinkY` / `--_inlinePad`, read with no fallback, and only
  // its own inputs write them; the picker inputs write the same values for
  // their label, and size their sections container the way material sizes its
  // input element, so a picker field and a TextField of the same variant and
  // size line up.
  const padBlock = `calc((${touchTarget} - 1lh) / 2)`;
  const padBlockSmall = `calc((${touchTarget} - ${spacing('xxSmall')} - 1lh) / 2)`;
  const inlinePad = theme.direction === 'rtl' ? `calc(-1 * ${spacing('small')})` : spacing('small');
  const label = `.${inputLabelClasses.root}:has(~ &)`;
  // The open picker and clear buttons are medium IconButtons whatever the
  // field size; in master a medium button is exactly as high as a small field,
  // so the small field sizes its adornment buttons to material's small box.
  const smallBox = `calc(${touchTarget} - ${spacing('xxSmall')})`;
  const smallEdgePull = `calc((${iconSize} - ${smallBox}) / 2)`;
  addStyleOverride(components, 'MuiPickersInputBase', 'root', {
    gap: spacing('xSmall'),
    variants: [
      {
        props: { inputSize: 'small' },
        style: {
          gap: spacing('xxSmall'),
          [`& .${inputAdornmentClasses.root} .${iconButtonClasses.sizeMedium}`]: {
            minWidth: smallBox,
            minHeight: smallBox,
            [`&.${iconButtonClasses.edgeEnd}`]: { marginRight: smallEdgePull },
            [`&.${iconButtonClasses.edgeStart}`]: { marginLeft: smallEdgePull },
          },
        },
      },
    ],
  });
  addStyleOverride(components, 'MuiPickersInputBase', 'sectionsContainer', {
    paddingBlock: padBlock,
    variants: [{ props: { inputSize: 'small' }, style: { paddingBlock: padBlockSmall } }],
  });

  addStyleOverride(components, 'MuiPickersOutlinedInput', 'root', {
    paddingInline: spacing('small'),
    [label]: { '--_restY': padBlock, '--_inlinePad': inlinePad },
    variants: [
      { props: { inputSize: 'small' }, style: { [label]: { '--_restY': padBlockSmall } } },
    ],
  });
  addStyleOverride(components, 'MuiPickersOutlinedInput', 'sectionsContainer', {
    paddingBlock: padBlock,
    variants: [{ props: { inputSize: 'small' }, style: { paddingBlock: padBlockSmall } }],
  });

  const filledPadTop = `calc(${spacing('medium')} + (${touchTarget} - 1lh) / 2)`;
  const filledPadTopSmall = `calc(${spacing('medium')} + (${touchTarget} - 1lh) / 4)`;
  addStyleOverride(components, 'MuiPickersFilledInput', 'root', {
    '--_filledInputPadTop': filledPadTop,
    '--_filledInputPadBottom': padBlock,
    [label]: {
      '--_restY': `calc((${filledPadTop} + ${padBlock}) / 2)`,
      '--_shrinkY': '6px',
      '--_inlinePad': inlinePad,
    },
    variants: [
      {
        props: { inputSize: 'small' },
        style: {
          '--_filledInputPadTop': filledPadTopSmall,
          '--_filledInputPadBottom': padBlockSmall,
          [label]: {
            '--_restY': `calc((${filledPadTopSmall} + ${padBlockSmall}) / 2)`,
            '--_shrinkY': '4px',
          },
        },
      },
      { props: { hasStartAdornment: true }, style: { paddingLeft: spacing('small') } },
      { props: { hasEndAdornment: true }, style: { paddingRight: spacing('small') } },
    ],
  });
  addStyleOverride(components, 'MuiPickersFilledInput', 'sectionsContainer', {
    paddingTop: filledPadTop,
    paddingBottom: padBlock,
    paddingInline: spacing('small'),
    variants: [
      {
        props: { inputSize: 'small' },
        style: { paddingTop: filledPadTopSmall, paddingBottom: padBlockSmall },
      },
      { props: { hasStartAdornment: true }, style: { paddingLeft: 0 } },
      { props: { hasEndAdornment: true }, style: { paddingRight: 0 } },
      { props: { hiddenLabel: true }, style: { paddingBlock: padBlock } },
      {
        props: { hiddenLabel: true, inputSize: 'small' },
        style: { paddingBlock: padBlockSmall },
      },
    ],
  });

  addStyleOverride(components, 'MuiPickersInput', 'root', {
    'label + &': { marginTop: spacing('small') },
    [label]: { '--_restY': `calc(${spacing('small')} + ${padBlock})` },
    variants: [
      {
        props: { inputSize: 'small' },
        style: { [label]: { '--_restY': `calc(${spacing('small')} + ${padBlockSmall})` } },
      },
    ],
  });

  for (const name of ['MuiDateField', 'MuiTimeField', 'MuiDateTimeField'] as const) {
    addDefaultProps(components, name, { slotProps: { clearIcon: { fontSize: 'medium' } } });
  }

  return markDensityEnhanced(theme, { ...theme, components }, 'Date and Time Pickers');
}
