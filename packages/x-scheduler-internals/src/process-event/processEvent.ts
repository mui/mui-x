import { errorOnce, warnOnce } from '@mui/x-internals/warning';
import type { SchedulerEvent, SchedulerEventId, SchedulerProcessedEvent } from '../models';
import type { BaseTemporal } from '../internals/utils/base-temporal';
import {
  isSupportedTimezone,
  toZonedDateTime,
  toEpochMs,
  toPlainDateTime,
} from '../internals/utils/plain-date-utils/timeZone';
import type { SchedulerRecurringEventsPluginInterface } from '../internals/plugins/SchedulerRecurringEventsPlugin.types';
import { readEventTimestamp } from './resolveEventTimestamp';
import { readAllDayBounds, readAllDayExDate } from './readAllDayDate';

/**
 * Reads a date of a timed event, `null` with an error in the console when it is not a valid date.
 */
function readEventDate(
  property: 'start' | 'end' | 'exception date',
  value: string,
  dataTimezone: string,
  eventId: SchedulerEventId,
): number | null {
  const epochMs = readEventTimestamp(value, dataTimezone);
  if (!Number.isNaN(epochMs)) {
    return epochMs;
  }
  if (process.env.NODE_ENV !== 'production') {
    errorOnce(
      [
        `MUI X Scheduler: The ${property} "${value}" of the event "${eventId}" is not a valid date.`,
        property === 'exception date'
          ? 'An exception needs a date to match an occurrence of the series. The exception date is ignored.'
          : 'Without it, the Scheduler cannot place the event. The event is not rendered.',
        'Provide a valid ISO 8601 date string (for example "2025-01-01T09:00:00" or "2025-01-01T09:00:00Z").',
      ].join('\n'),
    );
  }
  return null;
}

/**
 * Reads the exception dates of an event, with `read` returning `null` for one that cannot be read.
 * Returns them with the model of the event, without the exception dates that cannot be read.
 */
function readExDates(
  model: SchedulerEvent,
  read: (exDate: string) => BaseTemporal.PlainDateTime | null,
): { exDates: BaseTemporal.PlainDateTime[] | undefined; model: SchedulerEvent } {
  if (model.exDates == null) {
    return { exDates: undefined, model };
  }
  const exDates: BaseTemporal.PlainDateTime[] = [];
  const readableExDates: string[] = [];
  for (const exDate of model.exDates) {
    const date = read(exDate);
    if (date != null) {
      exDates.push(date);
      readableExDates.push(exDate);
    }
  }
  return {
    exDates,
    model:
      readableExDates.length === model.exDates.length
        ? model
        : { ...model, exDates: readableExDates },
  };
}

/**
 * Reads the recurrence rule of an event.
 * Returns `undefined`, with an error in the console, when the rule is not valid.
 */
function readRRule(
  model: SchedulerEvent,
  dataTimezone: string,
  recurringEventsPlugin: SchedulerRecurringEventsPluginInterface,
): SchedulerProcessedEvent['rrule'] {
  try {
    return recurringEventsPlugin.parseRRule(model.rrule!, dataTimezone, model.allDay);
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      errorOnce(
        [
          `MUI X Scheduler: The recurrence rule of the event "${model.id}" is not valid, so the event is rendered without its recurrence.`,
          // Built packages put `MUI X error #<code>: ` before the message of the parser error.
          (error instanceof Error ? error.message : String(error)).replace(
            /^(?:MUI X error #\d+: )?Scheduler: /,
            '',
          ),
        ].join('\n'),
      );
    }
    return undefined;
  }
}

/**
 * Converts an event to its processed form.
 * Returns `null`, with an error in the console, when the event cannot be placed on the calendar:
 * its timezone is not supported, its start or its end cannot be read, or it is an all-day event
 * that ends on or before its start.
 */
export function processEvent(
  model: SchedulerEvent,
  displayTimezone: string,
  recurringEventsPlugin: SchedulerRecurringEventsPluginInterface | null = null,
): SchedulerProcessedEvent | null {
  const dataTimezone = model.timezone ?? 'default';
  if (!isSupportedTimezone(dataTimezone)) {
    if (process.env.NODE_ENV !== 'production') {
      errorOnce(
        (dataTimezone === 'system'
          ? [
              `MUI X Scheduler: The timezone "system" of the event "${model.id}" is not a supported timezone.`,
              'The "system" alias of the timezone of the system was removed, so the dates of the event cannot be read in it. The event is not rendered.',
              'Set its `timezone` to "default" instead.',
            ]
          : [
              `MUI X Scheduler: The timezone "${dataTimezone}" of the event "${model.id}" is not a supported timezone.`,
              'The dates of the event are read in it, so the Scheduler cannot place the event. The event is not rendered.',
              'Set its `timezone` to an IANA timezone identifier such as "America/New_York", "UTC", an offset such as "+05:30", or "default" for the timezone of the system.',
            ]
        ).join('\n'),
      );
    }
    return null;
  }

  let start: BaseTemporal.ZonedDateTime;
  let end: BaseTemporal.ZonedDateTime;
  let exDates: ReturnType<typeof readExDates>;
  if (model.allDay) {
    // An all-day event is a span of dates: it covers the same days in every timezone, so its
    // bounds are the first instants of those days in the display timezone.
    const bounds = readAllDayBounds(model);
    if (bounds == null) {
      return null;
    }
    start = toZonedDateTime(toEpochMs(bounds.start, displayTimezone), displayTimezone);
    end = toZonedDateTime(toEpochMs(bounds.end, displayTimezone), displayTimezone);
    exDates = readExDates(
      model,
      (exDate) => readAllDayExDate(exDate, model.id)?.toPlainDateTime() ?? null,
    );
  } else {
    const startMs = readEventDate('start', model.start, dataTimezone, model.id);
    const endMs = readEventDate('end', model.end, dataTimezone, model.id);
    if (startMs == null || endMs == null) {
      return null;
    }
    start = toZonedDateTime(startMs, displayTimezone);
    end = toZonedDateTime(endMs, displayTimezone);
    exDates = readExDates(model, (exDate) => {
      const exDateMs = readEventDate('exception date', exDate, dataTimezone, model.id);
      return exDateMs == null ? null : toPlainDateTime(exDateMs, dataTimezone);
    });
  }

  if (recurringEventsPlugin == null && model.rrule != null) {
    if (process.env.NODE_ENV !== 'production') {
      warnOnce(
        [
          'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
          'Recurring events are a Premium feature: pass `features={{ recurringEvents: recurringEventsFeature }}`, with `recurringEventsFeature` imported from `@mui/x-scheduler-premium/recurring-events`, to <EventCalendarPremium />, to a premium standalone view or to <EventTimelinePremium />.',
          'See https://mui.com/x/react-scheduler/recurring-events/ for more details.',
        ].join('\n'),
      );
    }
  }

  const parsedDataRRule =
    recurringEventsPlugin && model.rrule
      ? readRRule(model, dataTimezone, recurringEventsPlugin)
      : undefined;

  return {
    id: model.id,
    title: model.title,
    description: model.description,
    start,
    end,
    timezone: dataTimezone,
    rrule: parsedDataRRule,
    exDates: exDates.exDates,
    resource: model.resource,
    allDay: model.allDay ?? false,
    readOnly: model.readOnly ?? false,
    extractedFromId: model.extractedFromId,
    modelInBuiltInFormat: exDates.model,
    color: model.color,
    draggable: model.draggable,
    resizable: model.resizable,
    className: model.className,
    href: model.href,
  };
}
