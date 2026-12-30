import type {
  EventCalendarTimeGridEvents,
  SchedulerRenderableEventOccurrence,
} from '@mui/x-scheduler-internals/models';
import {
  addDaysOnWallClock,
  getOccurrenceFirstDayNumber,
  getOccurrenceLastDayNumber,
} from '@mui/x-scheduler-internals/internals';

/**
 * Whether the occurrence starts and ends on different days of the display timezone.
 */
export function isOccurrenceMultiDay(occurrence: SchedulerRenderableEventOccurrence) {
  return getOccurrenceFirstDayNumber(occurrence) !== getOccurrenceLastDayNumber(occurrence);
}

/**
 * Whether the occurrence lasts at least a day on the wall clock of the display timezone.
 */
export function doesOccurrenceLastAtLeastOneDay(occurrence: SchedulerRenderableEventOccurrence) {
  const { start, end } = occurrence;
  return end.epochMilliseconds >= addDaysOnWallClock(start.epochMilliseconds, 1, start.timeZoneId);
}

export function isOccurrenceAllDayOrMultipleDay(occurrence: SchedulerRenderableEventOccurrence) {
  return !!occurrence.allDay || isOccurrenceMultiDay(occurrence);
}

/** Whether the occurrence is rendered in the day grid of the day and week views. */
export function isOccurrenceInDayGrid(
  occurrence: SchedulerRenderableEventOccurrence,
  timeGridEvents: EventCalendarTimeGridEvents,
) {
  switch (timeGridEvents) {
    case 'same-day-only':
      return isOccurrenceAllDayOrMultipleDay(occurrence);
    // Invalid values fall back to the default.
    case 'shorter-than-one-day':
    default:
      return !!occurrence.allDay || doesOccurrenceLastAtLeastOneDay(occurrence);
  }
}
