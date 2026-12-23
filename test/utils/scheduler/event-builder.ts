import type {
  RecurringEventPresetKey,
  SchedulerEventRecurrenceRule,
  SchedulerResource,
} from '@mui/x-scheduler-internals/models';
import type {
  SchedulerEvent,
  SchedulerEventColor,
  SchedulerEventCreationProperties,
  SchedulerEventId,
  SchedulerEventOccurrence,
  SchedulerEventSide,
  SchedulerProcessedEvent,
} from '@mui/x-scheduler-internals/models/event';
import { processEvent, resolveEventTimestamp } from '@mui/x-scheduler-internals/process-event';
import { schedulerEventSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import type { SchedulerState } from '@mui/x-scheduler-internals/internals';
import { getAllDayDayCount, toPlainDate } from '@mui/x-scheduler-internals/internals';
import {
  schedulerRecurringEventsPlugin,
  getWeekDayCode,
} from '@mui/x-scheduler-internals-premium/internals';
import { addMinutes, createDate } from './dates';

function processBuiltEvent(
  event: SchedulerEvent,
  displayTimezone: string,
): SchedulerProcessedEvent {
  const processed = processEvent(event, displayTimezone, schedulerRecurringEventsPlugin);
  if (processed === null) {
    throw new Error(`The event "${event.id}" cannot be processed.`);
  }
  return processed;
}

export const DEFAULT_TESTING_VISIBLE_DATE_STR = '2025-07-03T00:00:00Z';
export const DEFAULT_TESTING_VISIBLE_DATE = createDate(DEFAULT_TESTING_VISIBLE_DATE_STR);

/**
 * Minimal event builder for tests.
 *
 * Scope:
 * - Builds a valid SchedulerEvent with string dates (instant or wall-time).
 * - Can optionally derive a SchedulerEventOccurrence via .toOccurrence().
 */
export class EventBuilder {
  declare protected event: SchedulerEvent;

  protected displayTimezone = 'default';

  protected constructor() {
    const id = crypto.randomUUID();
    const start = DEFAULT_TESTING_VISIBLE_DATE;
    const end = addMinutes(start, 60);

    this.event = {
      id,
      title: `Event ${id}`,
      start: start.toISOString(),
      end: end.toISOString(),
      description: `Event ${id} description`,
    };
  }

  /**
   * Create a new builder.
   */
  static new() {
    return new EventBuilder();
  }

  // ─────────────────────────────────────────────
  // Field setters (pure)
  // ─────────────────────────────────────────────

  /** Set a custom id. */
  id(id: SchedulerEventId) {
    this.event.id = id;
    return this;
  }

  /** Set the title. */
  title(title: string) {
    this.event.title = title;
    return this;
  }

  /** Set a description. */
  description(description?: string) {
    this.event.description = description;
    return this;
  }

  /** Associate a single resource. */
  resource(resource: SchedulerResource) {
    this.event.resource = resource.id;
    return this;
  }

  /** Associate multiple resources. */
  resources(resourceList: SchedulerResource[]) {
    this.event.resource = resourceList.map((r) => r.id);
    return this;
  }

  /** Mark as all-day (defaults to true when called). */
  allDay(v = true) {
    this.event.allDay = v;
    return this;
  }

  /** Mark as read-only (defaults to true when called). */
  readOnly(v = true) {
    this.event.readOnly = v;
    return this;
  }

  /** Set exception dates for recurrence. */
  exDates(dates?: string[]) {
    this.event.exDates = dates;
    return this;
  }

  /** Set an RRULE */
  rrule(rule?: SchedulerEventRecurrenceRule) {
    this.event.rrule = rule;
    return this;
  }

  /** Reference an original event id (split origin). */
  extractedFromId(id?: SchedulerEventId) {
    this.event.extractedFromId = id;
    return this;
  }

  /** Set the data timezone. */
  withDataTimezone(timezone: string) {
    this.event.timezone = timezone;
    return this;
  }

  /** Set the display timezone for processed events. */
  withDisplayTimezone(timezone: string) {
    this.displayTimezone = timezone;
    return this;
  }

  color(color: SchedulerEventColor) {
    this.event.color = color;
    return this;
  }

  resizable(resizable: boolean | SchedulerEventSide) {
    this.event.resizable = resizable;
    return this;
  }

  draggable(draggable: boolean) {
    this.event.draggable = draggable;
    return this;
  }

  /** Set a custom class name for the event. */
  className(className: string) {
    this.event.className = className;
    return this;
  }

  /** Set the URL the event links to. */
  href(href: string) {
    this.event.href = href;
    return this;
  }

  // ─────────────────────────────────────────────
  // Time setters
  // ─────────────────────────────────────────────

  /** Sets the start date/time as a string (instant or wall-time). */
  startAt(start: string) {
    this.event.start = start;
    return this;
  }

  /** Sets the end date/time as a string (instant or wall-time). */
  endAt(end: string) {
    this.event.end = end;
    return this;
  }

  /**
   * Create a single-day timed event starting at `start` with the given duration (minutes).
   * Computes the end from the start.
   */
  singleDay(start: string, durationMinutes = 60) {
    const dataTimezone = this.event.timezone ?? 'default';
    const startDate = new Date(resolveEventTimestamp(start, dataTimezone));
    const endDate = addMinutes(startDate, durationMinutes);
    this.event.start = start;
    this.event.end = endDate.toISOString();
    return this;
  }

  /**
   * Create an all-day event on the provided calendar day, read in the data timezone.
   * Sets `allDay=true`.
   */
  fullDay(date: string) {
    const dataTimezone = this.event.timezone ?? 'default';
    const day = toPlainDate(resolveEventTimestamp(date, dataTimezone), dataTimezone);
    this.event.start = day.toString();
    this.event.end = day.add({ days: 1 }).toString();
    this.event.allDay = true;
    return this;
  }

  /**
   * Sets start and end as strings (instant or wall-time).
   * Optionally override `allDay`.
   */
  span(start: string, end: string, opts?: { allDay?: boolean }) {
    this.event.start = start;
    this.event.end = end;
    if (opts?.allDay !== undefined) {
      this.event.allDay = opts.allDay;
    }
    return this;
  }

  // ─────────────────────────────────────────────
  // Recurrence
  // ─────────────────────────────────────────────

  /**
   * Sets a recurrence rule.
   * - If only kind: auto-generates a preset based on start or DEFAULT_VISIBLE_DATE.
   * - If kind + rule: merges your rrule over the preset.
   */
  recurrent(kind: RecurringEventPresetKey, rrule?: Omit<SchedulerEventRecurrenceRule, 'freq'>) {
    const dataTimezone = this.event.timezone ?? 'default';
    const anchor = this.event.start
      ? resolveEventTimestamp(this.event.start, dataTimezone)
      : DEFAULT_TESTING_VISIBLE_DATE.getTime();

    let base: SchedulerEventRecurrenceRule = { freq: kind, interval: 1 };

    if (kind === 'WEEKLY') {
      const code = getWeekDayCode(anchor, dataTimezone);
      base = { ...base, byDay: [code] };
    } else if (kind === 'MONTHLY') {
      const dayOfMonth = toPlainDate(anchor, dataTimezone).day;
      base = { ...base, byMonthDay: [dayOfMonth] };
    }

    this.event.rrule = { ...base, ...(rrule ?? {}) };
    return this;
  }

  // ─────────────────────────────────────────────
  // Build methods
  // ─────────────────────────────────────────────
  /**
   * Returns the built SchedulerEvent.
   */
  build(): SchedulerEvent {
    return this.event;
  }

  /**
   * Derives a SchedulerEventOccurrence from the built event.
   * @param occurrenceStartDate Start date of the recurrence occurrence, read in the display
   * timezone for an all-day event and in the data timezone otherwise.
   * Defaults to the event start date.
   */
  toOccurrence(occurrenceStartDate?: string): SchedulerEventOccurrence {
    const baseProcessed = processBuiltEvent(this.event, this.displayTimezone);

    let occurrenceModel: SchedulerEvent;
    if (this.event.allDay) {
      const day = toPlainDate(
        occurrenceStartDate == null
          ? baseProcessed.start.epochMilliseconds
          : resolveEventTimestamp(occurrenceStartDate, this.displayTimezone),
        this.displayTimezone,
      );
      occurrenceModel = {
        ...this.event,
        start: day.toString(),
        end: day.add({ days: getAllDayDayCount(baseProcessed) }).toString(),
      };
    } else {
      const dataTimezone = this.event.timezone ?? 'default';
      const rawStart = resolveEventTimestamp(occurrenceStartDate ?? this.event.start, dataTimezone);
      const originalDurationMs =
        baseProcessed.end.epochMilliseconds - baseProcessed.start.epochMilliseconds;
      occurrenceModel = {
        ...this.event,
        start: new Date(rawStart).toISOString(),
        end: new Date(rawStart + originalDurationMs).toISOString(),
      };
    }

    const processed = processBuiltEvent(occurrenceModel, this.displayTimezone);

    const { exDates: unusedExDates, ...occurrenceProperties } = processed;
    return {
      ...occurrenceProperties,
      key: crypto.randomUUID(),
    };
  }

  /**
   * Derives a processed event from the built event.
   */
  toProcessed() {
    return processBuiltEvent(this.event, this.displayTimezone);
  }

  /**
   * Derives a SchedulerEventCreationProperties from the built event.
   */
  toCreationProperties(): SchedulerEventCreationProperties {
    const { id, ...rest } = this.event;
    return rest;
  }
}

/**
 * The occurrence of a recurring processed event that starts at `occurrenceStart`, as the
 * recurring-events plugin expands it in `displayTimezone`, the timezone the event was processed in.
 */
export function createOccurrence(
  event: SchedulerProcessedEvent,
  occurrenceStart: Date,
  displayTimezone: string = 'default',
): SchedulerEventOccurrence {
  const startMs = occurrenceStart.getTime();
  const occurrence = schedulerRecurringEventsPlugin
    .getOccurrencesForVisibleDays(event, startMs, startMs, displayTimezone)
    .find((item) => item.start.epochMilliseconds === startMs);
  if (occurrence == null) {
    throw new Error(
      `No occurrence of the event "${event.id}" starts at ${occurrenceStart.toISOString()}.`,
    );
  }
  return occurrence;
}

/**
 * The occurrence of an event of a store that starts at `occurrenceStart`.
 */
export function createStoreOccurrence(
  store: { state: SchedulerState },
  eventId: SchedulerEventId,
  occurrenceStart: Date,
): SchedulerEventOccurrence {
  return createOccurrence(
    schedulerEventSelectors.processedEvent(store.state, eventId)!,
    occurrenceStart,
    store.state.displayTimezone,
  );
}
