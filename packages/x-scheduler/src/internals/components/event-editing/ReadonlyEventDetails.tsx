'use client';
import * as React from 'react';
import CalendarMonthRounded from '@mui/icons-material/CalendarMonthRounded';
import RepeatRoundedIcon from '@mui/icons-material/RepeatRounded';
import { useStore } from '@base-ui/utils/store';
import { styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import type { SchedulerRenderableEventOccurrence } from '@mui/x-scheduler-internals/models';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import {
  schedulerEventSelectors,
  schedulerOtherSelectors,
  schedulerRecurringEventSelectors,
  schedulerResourceSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import {
  formatFullDate,
  getOccurrenceLastDayNumber,
  getPrimaryResourceId,
  isEventOccurrence,
  plainDateFromDayNumber,
  toPlainDate,
} from '@mui/x-scheduler-internals/internals';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import { useEventEditingStyledContext } from './EventEditingStyledContext';
import {
  getRecurrenceLabel,
  getRecurrenceTimezoneName,
  getRuleTimezone,
  hasProp,
} from '../event-dialog/utils';
import { useFormatTime } from '../../hooks/useFormatTime';
import { isOccurrenceMultiDay } from '../../utils/event-utils';
import type { PaletteName } from '../../utils/tokens';
import { getPaletteVariants } from '../../utils/tokens';

const ReadonlyDetailsRoot = styled('div', {
  name: 'MuiEventDialog',
  slot: 'ReadonlyContent',
})(({ theme }) => ({
  display: 'flex',
  padding: theme.spacing(0, 3),
  flexDirection: 'column',
  gap: theme.spacing(2),
  // The dialog turns its whole read-only content into a drag handle, which disables selection.
  userSelect: 'text',
}));

const RecurrenceLabelContainer = styled('div', {
  name: 'MuiEventDialog',
  slot: 'RecurrenceLabelContainer',
})(({ theme }) => ({
  display: 'flex',
  gap: theme.spacing(1),
}));

const EventDialogDateTimeContainer = styled('div', {
  name: 'MuiEventDialog',
  slot: 'DateTimeContainer',
})(({ theme }) => ({
  display: 'flex',
  alignItems: 'flex-start',
  gap: theme.spacing(1),
}));

const EventDialogResourceContainer = styled('div', {
  name: 'MuiEventDialog',
  slot: 'ResourceContainer',
})(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
}));

const EventDialogResourceLegendContainer = styled('div', {
  name: 'MuiEventDialog',
  slot: 'ResourceLegendContainer',
})(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
}));

const ResourceLegendColorDot = styled('span', {
  name: 'MuiEventDialog',
  slot: 'ResourceLegendColor',
})<{ palette?: PaletteName }>(({ theme }) => ({
  width: 14,
  height: 14,
  margin: theme.spacing(0, 0.2),
  borderRadius: 2,
  flexShrink: 0,
  backgroundColor: 'var(--event-main)',
  variants: getPaletteVariants(theme),
}));

const EventDialogResourceTitle = styled(Typography, {
  name: 'MuiEventDialog',
  slot: 'ResourceTitle',
})(({ theme }) => ({
  margin: 0,
  fontSize: theme.typography.body2.fontSize,
  color: 'var(--event-on-surface-subtle-secondary)',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
}));

const EventDialogDescription = styled(Typography, {
  name: 'MuiEventDialog',
  slot: 'DescriptionLabel',
})({
  whiteSpace: 'pre-wrap',
});

interface ReadonlyEventDetailsProps {
  occurrence: SchedulerRenderableEventOccurrence;
}

/**
 * Read-only details of an occurrence (resource, date/time, recurrence, description). Shared by both
 * editing surfaces, each wrapping them with its own chrome.
 */
export function ReadonlyEventDetails(props: ReadonlyEventDetailsProps) {
  const { occurrence } = props;

  // Context hooks
  const { classes, localeText } = useEventEditingStyledContext();
  const store = useSchedulerStoreContext();

  // Selector hooks
  const color = useStore(store, schedulerEventSelectors.color, occurrence.id, undefined);
  const resource = useStore(
    store,
    schedulerResourceSelectors.processedResource,
    getPrimaryResourceId(occurrence.resource),
  );
  const displayTimezone = useStore(store, schedulerOtherSelectors.displayTimezone);
  const locale = useStore(store, schedulerOtherSelectors.dateLocale);
  // The rule is read in its own timezone.
  const ruleTimezone = getRuleTimezone(occurrence, !!occurrence.allDay, displayTimezone);
  const startPlainDate = React.useMemo(
    () => toPlainDate(occurrence.start.epochMilliseconds, ruleTimezone),
    [occurrence, ruleTimezone],
  );
  const defaultRecurrenceKey = useStore(
    store,
    schedulerRecurringEventSelectors.defaultPresetKey,
    isEventOccurrence(occurrence) ? occurrence.rrule : undefined,
    startPlainDate,
  );

  // Feature hook
  const formatTime = useFormatTime();
  const { start, end } = occurrence;
  // The end of an all-day occurrence is the start of the day after its last day.
  const endDay = plainDateFromDayNumber(getOccurrenceLastDayNumber(occurrence));
  const isMultiDay = isOccurrenceMultiDay(occurrence);
  const formatBound = (bound: BaseTemporal.ZonedDateTime, day = bound.toPlainDate()) => {
    const fullDate = formatFullDate(locale, day);
    return occurrence.allDay ? fullDate : `${fullDate}, ${formatTime(bound)}`;
  };
  const formatBoundDateTime = (bound: BaseTemporal.ZonedDateTime, day = bound.toPlainDate()) =>
    occurrence.allDay ? day.toString() : bound.toPlainDateTime().toString();
  const recurrenceTimezoneName = React.useMemo(
    () => getRecurrenceTimezoneName(locale, ruleTimezone, displayTimezone),
    [locale, ruleTimezone, displayTimezone],
  );
  const recurrenceLabel = React.useMemo(
    () => getRecurrenceLabel(locale, startPlainDate, defaultRecurrenceKey, localeText),
    [locale, startPlainDate, defaultRecurrenceKey, localeText],
  );

  return (
    <ReadonlyDetailsRoot className={classes.eventDialogReadonlyContent}>
      <EventDialogResourceContainer className={classes.eventDialogResourceContainer}>
        <EventDialogResourceLegendContainer className={classes.eventDialogResourceLegendContainer}>
          {resource?.eventColor && resource.eventColor !== color && (
            <ResourceLegendColorDot
              className={classes.eventDialogResourceLegendColor}
              data-palette={resource.eventColor}
            />
          )}

          <ResourceLegendColorDot
            className={classes.eventDialogResourceLegendColor}
            data-palette={color}
          />
        </EventDialogResourceLegendContainer>
        <EventDialogResourceTitle className={classes.eventDialogResourceTitle}>
          {resource?.title || localeText.noResourceAriaLabel}
        </EventDialogResourceTitle>
      </EventDialogResourceContainer>
      <EventDialogDateTimeContainer className={classes.eventDialogDateTimeContainer}>
        <CalendarMonthRounded className={classes.eventDialogDateTimeIcon} fontSize="small" />
        <Typography className={classes.eventDialogDateTimeLabel} variant="body2" component="p">
          <time dateTime={formatBoundDateTime(start)}>{formatBound(start)}</time>
          {(isMultiDay || !occurrence.allDay) && (
            <React.Fragment>
              {' - '}
              <time dateTime={formatBoundDateTime(end, endDay)}>
                {isMultiDay ? formatBound(end, endDay) : formatTime(end)}
              </time>
            </React.Fragment>
          )}
          {occurrence.allDay && `, ${localeText.allDayLabel}`}
        </Typography>
      </EventDialogDateTimeContainer>
      {defaultRecurrenceKey != null && (
        <RecurrenceLabelContainer className={classes.eventDialogRecurrenceLabelContainer}>
          <RepeatRoundedIcon className={classes.eventDialogRecurrenceIcon} fontSize="small" />
          <Typography
            className={classes.eventDialogRecurrenceLabel}
            variant="body2"
            component="em"
            sx={{
              color: 'text.secondary',
            }}
          >
            {recurrenceLabel}
            {recurrenceTimezoneName != null && (
              <span className={classes.eventDialogRecurrenceTimezoneLabel}>
                {' '}
                {localeText.recurrenceLabelTimezoneSuffix(recurrenceTimezoneName)}
              </span>
            )}
          </Typography>
        </RecurrenceLabelContainer>
      )}
      {hasProp(occurrence, 'description') && !!occurrence.description ? (
        <EventDialogDescription className={classes.eventDialogDescriptionLabel} variant="body2">
          {occurrence.description}
        </EventDialogDescription>
      ) : null}
    </ReadonlyDetailsRoot>
  );
}
