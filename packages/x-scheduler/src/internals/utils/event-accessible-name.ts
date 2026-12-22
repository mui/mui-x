import type { SchedulerRenderableEventOccurrence } from '@mui/x-scheduler-internals/models';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import {
  formatFullDate,
  formatTime,
  getMinutesInDay,
  getOccurrenceLastDayNumber,
  plainDateFromDayNumber,
} from '@mui/x-scheduler-internals/internals';
import type { SchedulerEventLocaleText } from '../../models/translations';
import { isOccurrenceMultiDay } from './event-utils';

export interface GetEventAccessibleNameParameters {
  occurrence: SchedulerRenderableEventOccurrence;
  /**
   * The locale the dates are formatted in.
   */
  locale: string;
  ampm: boolean;
  localeText: SchedulerEventLocaleText;
  isRecurring: boolean;
  isReadOnly: boolean;
  /**
   * Names of the resources to announce, in assignment order.
   */
  resourceNames: string[];
}

/**
 * Builds the accessible name of an event from its title, when it happens, its resources,
 * whether it recurs, and whether it is read-only.
 * @example "Running, 7:30 AM to 8:30 AM, Monday, May 26, 2025, Resource: Sport, Recurring, Read-only"
 */
export function getEventAccessibleName(parameters: GetEventAccessibleNameParameters): string {
  const { occurrence, locale, ampm, localeText, isRecurring, isReadOnly, resourceNames } =
    parameters;
  const { start, end } = occurrence;
  const isMultiDay = isOccurrenceMultiDay(occurrence);

  const formatDate = (date: BaseTemporal.PlainDate) => formatFullDate(locale, date);
  const formatDateTime = (date: BaseTemporal.ZonedDateTime) =>
    `${formatDate(date.toPlainDate())} ${formatTime(locale, getMinutesInDay(date), ampm)}`;

  // A multi-day timed event carries its times inside the date range, since they belong to
  // different days, so it has no separate `when`.
  const when = (() => {
    if (occurrence.allDay) {
      return localeText.eventAriaLabelAllDay;
    }
    if (isMultiDay) {
      return undefined;
    }
    return localeText.eventAriaLabelTimeRange(
      formatTime(locale, getMinutesInDay(start), ampm),
      formatTime(locale, getMinutesInDay(end), ampm),
    );
  })();

  let date: string;
  if (!isMultiDay) {
    date = formatDate(start.toPlainDate());
  } else if (occurrence.allDay) {
    // The end of an all-day occurrence is the start of the day after its last day.
    date = localeText.eventAriaLabelDateRange(
      formatDate(start.toPlainDate()),
      formatDate(plainDateFromDayNumber(getOccurrenceLastDayNumber(occurrence))),
    );
  } else {
    date = localeText.eventAriaLabelDateRange(formatDateTime(start), formatDateTime(end));
  }

  let resource: string | undefined;
  if (resourceNames.length === 1) {
    resource = localeText.resourceAriaLabel(resourceNames[0]);
  } else if (resourceNames.length > 1) {
    resource = resourceNames
      .map((name, index) => localeText.resourceAriaLabel(name, index === 0 ? 'first' : 'following'))
      .filter(Boolean)
      .join(', ');
  }

  return localeText.eventAriaLabel({
    title: occurrence.title,
    when,
    date,
    resource,
    recurring: isRecurring ? localeText.eventAriaLabelRecurring : undefined,
    readOnly: isReadOnly ? localeText.eventAriaLabelReadOnly : undefined,
  });
}
