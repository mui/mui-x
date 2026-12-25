import type {
  SchedulerEvent,
  SchedulerEventModelStructure,
  SchedulerProcessedEvent,
  SchedulerEventOccurrence,
  SchedulerEventId,
  SchedulerRenderableEventOccurrence,
  SchedulerResourceId,
} from '../../models';
import type { SchedulerRecurringEventsPluginInterface } from '../plugins/SchedulerRecurringEventsPlugin.types';
import type { BaseTemporal } from './base-temporal';
import { toEpochMs, toLocalDayNumber, toPlainDate } from './plain-date-utils/timeZone';
import { getDayNumber, getPlainDateKey } from './plain-date-utils/plainDate';
import { parseDateOnlyString } from './plain-date-utils/date';
import type { SchedulerEventRangeIndex } from './event-range-index';

export function getEventPropertyStructure(
  structure: SchedulerEventModelStructure<any> | undefined,
  property: keyof SchedulerEvent,
) {
  // Custom event fields can have names inherited from Object.prototype.
  return structure && Object.prototype.hasOwnProperty.call(structure, property)
    ? structure[property]
    : undefined;
}

/**
 * Whether `eventModelStructure` declares `property` with a getter but no setter, so it can't be
 * written back to the model.
 */
export function isPropertyMissingSetter(
  eventModelStructure: SchedulerEventModelStructure<any> | undefined,
  property: keyof SchedulerEvent,
): boolean {
  const entry = getEventPropertyStructure(eventModelStructure, property);
  return entry != null && !entry.setter;
}

/**
 * The last instant an event covers: its end for a timed event, and the instant before its end for
 * an all-day one, whose end is exclusive (the first instant of the day after its last day).
 */
export function getLastInstant(end: number, allDay: boolean | undefined): number {
  return allDay ? end - 1 : end;
}

/**
 * The day number of the first day an occurrence covers in the display timezone.
 */
export function getOccurrenceFirstDayNumber(
  occurrence: Pick<SchedulerRenderableEventOccurrence, 'start'>,
): number {
  return getDayNumber(occurrence.start.toPlainDate());
}

/**
 * The day number of the last day an occurrence covers in the display timezone. The end of an
 * all-day occurrence is exclusive: the first instant of the day after its last day.
 */
export function getOccurrenceLastDayNumber(
  occurrence: Pick<SchedulerRenderableEventOccurrence, 'allDay' | 'end'>,
): number {
  const { end } = occurrence;
  return occurrence.allDay
    ? toLocalDayNumber(getLastInstant(end.epochMilliseconds, occurrence.allDay), end.timeZoneId)
    : getDayNumber(end.toPlainDate());
}

/**
 * Whether the occurrence is a persisted event occurrence, as opposed to a
 * placeholder (creation draft, drag preview) that has no event model.
 */
export function isEventOccurrence(
  occurrence: SchedulerRenderableEventOccurrence,
): occurrence is SchedulerEventOccurrence {
  return 'modelInBuiltInFormat' in occurrence;
}

/**
 * The timezone the day math of an event runs in: the display timezone for an all-day event, whose
 * days are the displayed ones, and its own timezone for a timed event.
 * With `nextAllDay`, the timezone after an update to `allDay`: an all-day event made timed moves to
 * the display timezone, where its days were read.
 */
export function getDayTimezone(
  event: Pick<SchedulerProcessedEvent, 'allDay' | 'timezone'>,
  displayTimezone: string,
  nextAllDay?: boolean,
): string {
  return event.allDay || nextAllDay ? displayTimezone : event.timezone;
}

/**
 * The day of an occurrence, which its recurring key and the recurring edits are based on: the date
 * of an all-day occurrence, and the day of a timed one in its timezone.
 */
export function getOccurrencePlainDate(
  occurrence: Pick<SchedulerProcessedEvent, 'id' | 'allDay' | 'start' | 'timezone'> & {
    key?: string;
  },
): BaseTemporal.PlainDate {
  if (occurrence.allDay) {
    // The key of a recurring occurrence names its date, even one the display timezone skips,
    // where the occurrence starts on the next day.
    const keyPrefix = getRecurringOccurrenceKeyFromDateKey(occurrence.id, '');
    const keyDate = occurrence.key?.startsWith(keyPrefix)
      ? parseDateOnlyString(occurrence.key.slice(keyPrefix.length))
      : null;
    return keyDate ?? occurrence.start.toPlainDate();
  }
  return toPlainDate(occurrence.start.epochMilliseconds, occurrence.timezone);
}

/**
 * The first instant of an occurrence in the display timezone. An all-day occurrence keeps its day
 * when the display timezone changes after it was read.
 */
export function getOccurrenceStart(
  occurrence: Pick<SchedulerProcessedEvent, 'allDay' | 'start'>,
  displayTimezone: string,
): number {
  if (occurrence.allDay) {
    return toEpochMs(occurrence.start.toPlainDate(), displayTimezone);
  }
  return occurrence.start.epochMilliseconds;
}

/**
 * The render key of a non-recurring occurrence: the event id stringified.
 * Single source of truth so producers (occurrence expansion) and consumers (the editing highlight)
 * derive identical keys.
 */
export function getOccurrenceKey(eventId: SchedulerEventId): string {
  return String(eventId);
}

/**
 * The React key of an occurrence. It keeps the id the event was created with, so the element
 * survives when the data source replaces that id with the one of the server.
 */
export function getOccurrenceReactKey(
  occurrence: Pick<SchedulerEventOccurrence, 'id' | 'key'>,
  creationIds: ReadonlyMap<SchedulerEventId, SchedulerEventId>,
): string {
  const creationId = creationIds.get(occurrence.id);
  return creationId === undefined ? occurrence.key : replaceOccurrenceKeyId(occurrence, creationId);
}

/**
 * The key of an occurrence once the id of its event is replaced. Both keys start with the id.
 */
export function replaceOccurrenceKeyId(
  { id, key }: Pick<SchedulerEventOccurrence, 'id' | 'key'>,
  newId: SchedulerEventId,
): string {
  return `${newId}${key.slice(String(id).length)}`;
}

/**
 * The render key of a recurring occurrence: the event id plus the occurrence's day key. Shared so the
 * occurrence expansion and any code re-deriving the key (e.g. re-pointing the edited occurrence after a
 * recurring scope change) stay in lockstep.
 */
export function getRecurringOccurrenceKey(
  eventId: SchedulerEventId,
  timestamp: number,
  timezone: string,
): string {
  return getRecurringOccurrenceKeyFromDateKey(
    eventId,
    getPlainDateKey(toPlainDate(timestamp, timezone)),
  );
}

/**
 * The render key of a recurring occurrence, from the key of its day (`getPlainDateKey()`).
 */
export function getRecurringOccurrenceKeyFromDateKey(
  eventId: SchedulerEventId,
  dateKey: string,
): string {
  return `${eventId}::${dateKey}`;
}

export function generateOccurrenceFromEvent({
  event,
  eventId,
  occurrenceKey,
  start,
  end,
}: {
  event: SchedulerProcessedEvent;
  eventId: SchedulerEventId;
  occurrenceKey: string;
  start: BaseTemporal.ZonedDateTime;
  end: BaseTemporal.ZonedDateTime;
}): SchedulerEventOccurrence {
  // `exDates` is cleared rather than left out with a rest destructuring, which is about 8 times
  // slower.
  const occurrence = {
    ...event,
    exDates: undefined,
    id: eventId,
    key: occurrenceKey,
    start,
    end,
  };
  return occurrence;
}

/**
 * Returns the keys of the days an event occurrence should be visible on.
 * `dayNumbers` and `dayKeys` are the day numbers and the keys, from `getPlainDateKey()`, of the
 * days, in their order, read once for all the occurrences of the days.
 */
export function getDaysTheOccurrenceIsVisibleOn(
  event: SchedulerEventOccurrence,
  dayNumbers: readonly number[],
  dayKeys: readonly string[],
) {
  const startDayNumber = getOccurrenceFirstDayNumber(event);
  const endDayNumber = getOccurrenceLastDayNumber(event);

  const visibleDayKeys: string[] = [];
  for (let index = 0; index < dayNumbers.length; index += 1) {
    const dayNumber = dayNumbers[index];
    // If the day is before the event start, skip to the next day
    if (dayNumber < startDayNumber) {
      continue;
    }

    // If the day is after the event end, break as the days are sorted by start date
    if (dayNumber > endDayNumber) {
      break;
    }
    visibleDayKeys.push(dayKeys[index]);
  }
  return visibleDayKeys;
}

/**
 * Returns the occurrences to render in the given date range, expanding recurring events.
 * Build eventRangeIndex with expandRecurringEvents set to whether recurringEventsPlugin is non-null.
 */
export function getOccurrencesFromEvents(parameters: GetOccurrencesFromEventsParameters) {
  const {
    start,
    end,
    eventRangeIndex,
    visibleResources,
    displayTimezone,
    recurringEventsPlugin,
    visibleRanges,
  } = parameters;
  const occurrences: SchedulerEventOccurrence[] = [];
  const eventsInRange = eventRangeIndex.getEventsForRange(start, end);

  for (const event of eventsInRange) {
    // STEP 1: Skip events from resources that are not visible
    const eventResourceIds = getEventResourceIds(event.resource);
    const allHidden =
      eventResourceIds.length > 0 && eventResourceIds.every((id) => visibleResources[id] === false);
    if (allHidden) {
      continue;
    }

    // STEP 2: Recurrent event processing, if it is recurrent expand it for the visible days
    if (event.rrule && recurringEventsPlugin != null) {
      occurrences.push(
        ...recurringEventsPlugin.getOccurrencesForVisibleDays(
          event,
          start,
          end,
          displayTimezone,
          visibleRanges,
        ),
      );
      continue;
    }

    // Without the recurring-events plugin, recurring events are treated as single events.
    // `exDates` is cleared rather than left out with a rest destructuring, which is about 8 times
    // slower.
    const occurrence = { ...event, exDates: undefined, key: getOccurrenceKey(event.id) };
    occurrences.push(occurrence);
  }

  return occurrences;
}

/**
 * Returns the resource IDs for the given resource, or an empty array if the resource is null or undefined.
 */
export function getEventResourceIds(
  resource: SchedulerResourceId | SchedulerResourceId[] | null | undefined,
): SchedulerResourceId[] {
  if (resource == null) {
    return [];
  }

  return Array.isArray(resource) ? resource : [resource];
}

/**
 * Returns the primary resource ID for the given resource, or null if the resource is null or undefined.
 */
export function getPrimaryResourceId(
  resource: SchedulerResourceId | SchedulerResourceId[] | null | undefined,
): SchedulerResourceId | null {
  if (resource == null) {
    return null;
  }

  if (Array.isArray(resource)) {
    return resource[0] ?? null;
  }

  return resource;
}

/**
 * Moving a multi-resource event replaces only the row it came from. If the destination
 * already holds the event, keep a single entry for that resource.
 */
export function getResourceChange(
  resource: SchedulerProcessedEvent['resource'],
  sourceResourceId: SchedulerResourceId | null | undefined,
  destinationResourceId: SchedulerResourceId,
) {
  if (!Array.isArray(resource)) {
    return { resource: destinationResourceId };
  }
  if (sourceResourceId == null || sourceResourceId === destinationResourceId) {
    return {};
  }

  return {
    resource: Array.from(
      new Set(resource.map((id) => (id === sourceResourceId ? destinationResourceId : id))),
    ),
  };
}

export type ResourceSelectionMode = 'single' | 'multiple';

/**
 * Resolves whether an occurrence should be edited (and saved) as single- or multi-resource.
 *
 * - Creating: `canHaveMultipleResources` decides, full stop. A creation placeholder can already
 *   carry a `resource` (e.g. the Event Timeline pre-selects the row it was created in), but that
 *   only seeds an entry — it doesn't get to pick the picker, exactly like the Event Calendar,
 *   whose creation placeholder never carries a resource at all.
 * - Editing: the shape of `resource` is the source of truth and is never overridden — a string
 *   means single, an array (including `[]`) means multiple. Only when `resource` carries no
 *   shape (`null` or `undefined`) does the mode fall back to `canHaveMultipleResources`.
 *
 * `canHaveMultipleResources` is resolved by the caller from the `eventCreation` prop, or
 * inferred from the rest of the data — see `schedulerEventSelectors.canHaveMultipleResources`.
 */
export function getResourceSelectionMode(
  resource: SchedulerResourceId | SchedulerResourceId[] | null | undefined,
  canHaveMultipleResources: boolean,
  isCreating: boolean,
): ResourceSelectionMode {
  if (isCreating) {
    return canHaveMultipleResources ? 'multiple' : 'single';
  }
  if (Array.isArray(resource)) {
    return 'multiple';
  }
  if (resource != null) {
    return 'single';
  }
  return canHaveMultipleResources ? 'multiple' : 'single';
}

export interface GetOccurrencesFromEventsParameters {
  /**
   * The first instant of the range, as a timestamp.
   */
  start: number;
  /**
   * The last instant of the range, as a timestamp.
   */
  end: number;
  eventRangeIndex: SchedulerEventRangeIndex;
  visibleResources: Record<string, boolean>;
  displayTimezone: string;
  recurringEventsPlugin: SchedulerRecurringEventsPluginInterface | null;
  /**
   * The sorted and disjoint ranges of the visible days, from the first instant of a day to the last
   * instant of a day, when the range has hidden days, like the weekends of a month view that hides
   * them. The occurrences of recurring events that don't overlap one of them are left out.
   */
  visibleRanges?: readonly { start: number; end: number }[];
}
