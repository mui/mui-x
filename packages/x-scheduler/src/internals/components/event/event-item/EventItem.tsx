'use client';
import * as React from 'react';
import clsx from 'clsx';
import { styled } from '@mui/material/styles';
import { useStore } from '@base-ui/utils/store';
import RepeatRounded from '@mui/icons-material/RepeatRounded';
import {
  schedulerEventSelectors,
  schedulerOtherSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import { Button } from '@base-ui/react/button';
import { useEventCalendarStoreContext } from '@mui/x-scheduler-internals/use-event-calendar-store-context';
import type { SchedulerEventOccurrence } from '@mui/x-scheduler-internals/models';
import {
  formatMonthShortAndDayOfMonth,
  getDayNumber,
  getEventLinkProps,
  getOccurrenceFirstDayNumber,
  getOccurrenceLastDayNumber,
  plainDateFromDayNumber,
} from '@mui/x-scheduler-internals/internals';
import { useEventAccessibleName } from '../../../hooks/useEventAccessibleName';
import { useEventHref } from '../../../hooks/useEventHref';
import type { EventItemProps } from './EventItem.types';
import { useFormatTime } from '../../../hooks/useFormatTime';
import { useEventCalendarStyledContext } from '../../../../event-calendar/EventCalendarStyledContext';
import type { PaletteName } from '../../../utils/tokens';
import { getPaletteVariants } from '../../../utils/tokens';
import { getArrowEdgeStyles, getArrowFocusVisibleStyles } from '../arrowClips';
import { doesOccurrenceLastAtLeastOneDay, isOccurrenceMultiDay } from '../../../utils/event-utils';
import { eventCalendarContentCompactQuery } from '../../../constants';

// On a narrow calendar, the title of an agenda event wraps beside its time.
const REGULAR_VARIANT_DESCENDANT = '[data-variant="regular"] &';
const TIME_LINE_HEIGHT = 1.43;
const RESOURCE_LEGEND_COLOR_SIZE = 8;

const EventItemCard = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'EventItemCard',
})<{
  'data-variant'?: 'compact' | 'filled' | 'regular';
  palette?: PaletteName;
  href?: string;
}>(({ theme }) => ({
  display: 'block',
  padding: 0,
  borderRadius: theme.shape.borderRadius,
  cursor: 'pointer',
  color: 'inherit',
  textDecoration: 'none',
  '&:hover': {
    backgroundColor: (theme.vars || theme).palette.action.hover,
  },
  '&:focus-visible': {
    outline: '2px solid var(--event-surface-accent)',
    outlineOffset: 1,
  },
  '&[data-variant="compact"], &[data-variant="regular"]': {
    containerType: 'inline-size',
    height: 'fit-content',
  },
  '&[data-variant="filled"]': {
    backgroundColor: 'var(--event-surface-bold)',
    color: 'var(--event-on-surface-bold)',
    '&:hover': {
      backgroundColor: 'var(--event-surface-bold-hover)',
    },
    '&[data-editing]': {
      backgroundColor: 'var(--event-surface-selected)',
      color: 'var(--event-on-surface-selected)',
      '&:hover': {
        backgroundColor: 'var(--event-surface-selected-hover)',
      },
    },
    ...getArrowEdgeStyles(theme),
    ...getArrowFocusVisibleStyles(theme.shape.borderRadius),
  },
  '&[data-editing]': {
    backgroundColor: 'var(--event-surface-selected)',
    '&:hover': {
      backgroundColor: 'var(--event-surface-selected-hover)',
    },
  },
  variants: getPaletteVariants(theme),
}));

const EventItemCardWrapper = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'EventItemCardWrapper',
})<{ 'data-variant'?: 'compact' | 'filled' | 'regular' }>(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
  padding: theme.spacing(0.5, 1),
  '&[data-variant="compact"], &[data-variant="filled"]': {
    padding: `0 ${theme.spacing(0.5)}`,
  },
  [eventCalendarContentCompactQuery]: {
    '&[data-variant="regular"]': {
      alignItems: 'flex-start',
      gap: theme.spacing(0.5),
      paddingBlock: theme.spacing(1),
    },
  },
}));

const EventItemTitle = styled('span', {
  name: 'MuiEventCalendar',
  slot: 'EventItemTitle',
})(({ theme }) => ({
  margin: 0,
  color: (theme.vars || theme).palette.text.primary,
  fontWeight: theme.typography.fontWeightMedium,
  fontSize: 'var(--EventCalendar-fontSize-eventTitle, 0.75rem)',
  lineHeight: 1.43,
  [eventCalendarContentCompactQuery]: {
    // A title that wraps has room for its full size.
    [REGULAR_VARIANT_DESCENDANT]: {
      fontSize: 'var(--EventCalendar-fontSize-eventTitle-lg, 0.75rem)',
      minWidth: 0,
    },
  },
  '[data-editing] &': {
    color: 'var(--event-on-surface-selected)',
  },
}));

const EventItemTime = styled('time', {
  name: 'MuiEventCalendar',
  slot: 'EventItemTime',
})<{ 'data-compact'?: boolean }>(({ theme }) => ({
  display: 'inline-block',
  color: (theme.vars || theme).palette.text.secondary,
  fontWeight: theme.typography.fontWeightRegular,
  fontSize: theme.typography.caption.fontSize,
  lineHeight: TIME_LINE_HEIGHT,
  whiteSpace: 'nowrap',
  width: 150,
  [eventCalendarContentCompactQuery]: {
    [REGULAR_VARIANT_DESCENDANT]: {
      flexShrink: 0,
      width: 'auto',
      minWidth: 120,
    },
  },
  '&[data-compact]': {
    width: 'fit-content',
    marginInlineEnd: theme.spacing(0.5),
  },
  '[data-editing] &': {
    color: 'var(--event-on-surface-selected)',
  },
}));

const EventItemRecurringIcon = styled(RepeatRounded, {
  name: 'MuiEventCalendar',
  slot: 'EventItemRecurringIcon',
})(({ theme }) => ({
  color: (theme.vars || theme).palette.text.primary,
  flexShrink: 0,
  '[data-editing] &': {
    color: 'var(--event-on-surface-selected)',
  },
}));

const ResourceLegendColor = styled('span', {
  name: 'MuiEventCalendar',
  slot: 'ResourceLegendColor',
})(({ theme }) => ({
  width: RESOURCE_LEGEND_COLOR_SIZE,
  height: RESOURCE_LEGEND_COLOR_SIZE,
  borderRadius: '50%',
  flexShrink: 0,
  backgroundColor: 'var(--event-main)',
  '[data-editing] &': {
    backgroundColor: 'var(--event-on-surface-selected)',
  },
  [eventCalendarContentCompactQuery]: {
    [REGULAR_VARIANT_DESCENDANT]: {
      // Centers the dot on the line of the time.
      marginTop: `calc((${theme.typography.caption.fontSize} * ${TIME_LINE_HEIGHT} - ${RESOURCE_LEGEND_COLOR_SIZE}px) / 2)`,
      // Centers the dot under the day number of the agenda, so the time starts under the weekday.
      fontSize: 'var(--EventCalendar-fontSize-agendaDayNumber, 1.5rem)',
      fontWeight: theme.typography.fontWeightMedium,
      marginInlineStart: `calc((4ch - ${RESOURCE_LEGEND_COLOR_SIZE}px) / 2 - ${theme.spacing(1)})`,
      marginInlineEnd: `calc((4ch - ${RESOURCE_LEGEND_COLOR_SIZE}px) / 2)`,
    },
  },
}));

const EventItemCardContent = styled('p', {
  name: 'MuiEventCalendar',
  slot: 'EventItemCardContent',
})(({ theme }) => ({
  margin: 0,
  height: 20,
  lineHeight: '20px',
  [eventCalendarContentCompactQuery]: {
    [REGULAR_VARIANT_DESCENDANT]: {
      display: 'flex',
      alignItems: 'baseline',
      gap: theme.spacing(1),
      height: 'auto',
    },
  },
}));

const EventItemLinesClamp = styled('span', {
  name: 'MuiEventCalendar',
  slot: 'EventItemLinesClamp',
})({
  display: '-webkit-box',
  WebkitLineClamp: 'var(--number-of-lines)',
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  wordBreak: 'break-word',
  overflowWrap: 'break-word',
  [eventCalendarContentCompactQuery]: {
    [REGULAR_VARIANT_DESCENDANT]: {
      display: 'block',
      flexGrow: 1,
      minWidth: 0,
    },
  },
});

/**
 * Component used to display an event occurrence, without any positioning capabilities
 * Used in <AgendaView /> and in the event popover of <MonthView /> to display the list of events for a specific day.
 */
export const EventItem = React.forwardRef(function EventItem(
  props: EventItemProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { occurrence, date, variant = 'regular', className, onClick, ...other } = props;

  // Context hooks
  const { classes, localeText } = useEventCalendarStyledContext();
  const store = useEventCalendarStoreContext();
  const isEditing = useStore(store, schedulerOtherSelectors.isEditedOccurrence, occurrence.key);

  // Selector hooks
  const color = useStore(store, schedulerEventSelectors.color, occurrence.id, undefined);
  const isRecurring = useStore(store, schedulerEventSelectors.isRecurring, occurrence.id);

  const formatTime = useFormatTime();
  const accessibleName = useEventAccessibleName({
    occurrence,
    isRecurring,
    localeText,
  });
  const href = useEventHref(occurrence);

  // The bounds of the occurrence are read in the display timezone, like the day.
  const dayNumber = getDayNumber(date);
  const startsBeforeDay = getOccurrenceFirstDayNumber(occurrence) < dayNumber;
  const endsAfterDay = getOccurrenceLastDayNumber(occurrence) > dayNumber;

  const content = React.useMemo(() => {
    switch (variant) {
      case 'compact':
        return (
          <React.Fragment>
            <ResourceLegendColor className={classes.resourceLegendColor} aria-hidden="true" />
            <EventItemLinesClamp
              className={classes.eventItemLinesClamp}
              style={{ '--number-of-lines': 1 } as React.CSSProperties}
            >
              <EventItemCardContent className={classes.eventItemCardContent}>
                <EventItemTime className={classes.eventItemTime} data-compact>
                  <span>{formatTime(occurrence.start)}</span>
                </EventItemTime>
                <EventItemTitle className={classes.eventItemTitle}>
                  {occurrence.title}
                </EventItemTitle>
              </EventItemCardContent>
            </EventItemLinesClamp>
          </React.Fragment>
        );

      case 'filled':
        return (
          <EventItemLinesClamp
            className={classes.eventItemLinesClamp}
            style={{ '--number-of-lines': 1 } as React.CSSProperties}
          >
            <EventItemTitle className={classes.eventItemTitle}>{occurrence.title}</EventItemTitle>
          </EventItemLinesClamp>
        );
      case 'regular':
        return (
          <React.Fragment>
            <ResourceLegendColor className={classes.resourceLegendColor} aria-hidden="true" />
            <EventItemLinesClamp
              className={classes.eventItemLinesClamp}
              style={{ '--number-of-lines': 1 } as React.CSSProperties}
            >
              <EventItemCardContent className={classes.eventItemCardContent}>
                <MultiDayDateLabel
                  occurrence={occurrence}
                  startsBeforeDay={startsBeforeDay}
                  formatTime={formatTime}
                />
                <EventItemTitle className={classes.eventItemTitle}>
                  {occurrence.title}
                </EventItemTitle>
              </EventItemCardContent>
            </EventItemLinesClamp>
          </React.Fragment>
        );
      default:
        throw new Error(
          'MUI X Scheduler: Unsupported variant provided to EventItem component. ' +
            'The EventItem component only supports specific variant values. ' +
            'Check the component documentation for supported variants.',
        );
    }
  }, [variant, formatTime, occurrence, startsBeforeDay, classes]);

  const cardProps = {
    'data-variant': variant,
    'data-palette': color,
    'data-editing': isEditing || undefined,
    // Read by the agenda's delete-focus fallback (`captureFocusFallback`).
    'data-event-id': occurrence.id,
    // Read by the agenda's delete-focus fallback (`captureFocusFallback`).
    'data-occurrence-timestamp': occurrence.start.epochMilliseconds,
    'aria-label': accessibleName,
    ...(startsBeforeDay ? { 'data-starting-before-edge': '' } : {}),
    ...(endsAfterDay ? { 'data-ending-after-edge': '' } : {}),
    ...other,
    className: clsx(className, classes.eventItemCard, occurrence.className),
  };

  const children = (
    <EventItemCardWrapper className={classes.eventItemCardWrapper} data-variant={variant}>
      {content}
      {isRecurring && (
        <EventItemRecurringIcon
          className={classes.eventItemRecurringIcon}
          aria-hidden="true"
          fontSize="small"
        />
      )}
    </EventItemCardWrapper>
  );

  if (href != null) {
    return (
      <EventItemCard
        as="a"
        ref={forwardedRef}
        // The agenda's delete-focus fallback finds the events by their `tabindex`.
        {...getEventLinkProps(href, 0)}
        data-link=""
        {...cardProps}
      >
        {children}
      </EventItemCard>
    );
  }

  return (
    <Button
      nativeButton={false}
      onClick={onClick}
      render={<EventItemCard ref={forwardedRef} {...cardProps} />}
    >
      {children}
    </Button>
  );
});

function MultiDayDateLabel(props: {
  occurrence: SchedulerEventOccurrence;
  /**
   * Whether the occurrence starts before the day it is rendered in.
   */
  startsBeforeDay: boolean;
  formatTime: ReturnType<typeof useFormatTime>;
}) {
  const { occurrence, startsBeforeDay, formatTime } = props;

  const store = useEventCalendarStoreContext();
  const locale = useStore(store, schedulerOtherSelectors.dateLocale);
  const { classes, localeText } = useEventCalendarStyledContext();

  // A timed event shorter than a day keeps its times when it crosses midnight: an end date alone
  // would not say when it starts or ends.
  if (
    isOccurrenceMultiDay(occurrence) &&
    (occurrence.allDay || doesOccurrenceLastAtLeastOneDay(occurrence))
  ) {
    return (
      <EventItemTime className={classes.eventItemTime} as="span">
        {localeText.eventItemMultiDayLabel(
          formatMonthShortAndDayOfMonth(
            locale,
            plainDateFromDayNumber(getOccurrenceLastDayNumber(occurrence)),
          ),
        )}
      </EventItemTime>
    );
  }
  if (occurrence.allDay) {
    return (
      <EventItemTime className={classes.eventItemTime} as="span">
        {localeText.allDay}
      </EventItemTime>
    );
  }
  // On the day after its start, the start time would read as a time of that day.
  if (startsBeforeDay) {
    return (
      <EventItemTime className={classes.eventItemTime} as="span">
        {localeText.eventItemEndTimeLabel(formatTime(occurrence.end))}
      </EventItemTime>
    );
  }
  return (
    <EventItemTime className={classes.eventItemTime}>
      <span>{formatTime(occurrence.start)}</span>
      <span> - {formatTime(occurrence.end)}</span>
    </EventItemTime>
  );
}
