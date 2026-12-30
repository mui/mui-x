import type {
  RecurringEventPresetKey,
  RecurringEventScope,
  SchedulerEvent,
  SchedulerEventOccurrence,
  SchedulerEventRecurrenceRule,
  SchedulerEventUpdatedProperties,
  SchedulerProcessedEvent,
  SchedulerProcessedEventRecurrenceRule,
} from '../../models';
import type { BaseTemporal } from '../utils/base-temporal';
import type { UpdateEventsParameters } from '../utils/SchedulerStore/SchedulerStore.types';

/** Contract implemented by the premium recurring-events plugin. */
export interface SchedulerRecurringEventsPluginInterface {
  /**
   * Parses a recurrence rule into a canonical `SchedulerProcessedEventRecurrenceRule`
   * expressed in the given timezone. String inputs are validated against RFC5545; object
   * inputs are trusted and normalized.
   * The `until` has the type of the start of the series: a date on an all-day series, and on a
   * timed one (`allDay` false, the default) a date-time, its exact cutoff. The other type is read
   * leniently, with a warning: a date-time on an all-day series counts by its date in `timezone`,
   * and a date on a timed series covers its whole day.
   * Throws when the rule is not valid.
   */
  parseRRule(
    input: string | SchedulerEventRecurrenceRule,
    timezone: string,
    allDay?: boolean,
  ): SchedulerProcessedEventRecurrenceRule;

  /**
   * Writes a rule in the shape of the model: an object when the event it comes from had an object
   * (`asObject`), an RRULE string otherwise. Its `until` is written in `timezone`, with the type
   * of the start of the event (`allDay`) and, in an object, in the format of `untilReference`.
   */
  getRRuleInModelShape(
    rrule: SchedulerEventRecurrenceRule | SchedulerProcessedEventRecurrenceRule | string,
    parameters: { asObject: boolean; untilReference: string; timezone: string; allDay: boolean },
  ): NonNullable<SchedulerEvent['rrule']>;

  /**
   * Expands a recurring event into the occurrences that fall within the visible range, from the
   * timestamp `start` to the timestamp `end`, both included, honoring COUNT/UNTIL boundaries and
   * EXDATE exclusions. When `visibleRanges`, the sorted and disjoint ranges of the visible days, is
   * given, the occurrences that don't overlap one of them are left out too.
   */
  getOccurrencesForVisibleDays(
    event: SchedulerProcessedEvent,
    start: number,
    end: number,
    displayTimezone: string,
    visibleRanges?: readonly { start: number; end: number }[],
  ): SchedulerEventOccurrence[];

  /**
   * Generates the update payload to apply when editing a recurring event, scoped to
   * a single occurrence, the occurrence and the following ones, or the entire series.
   */
  updateRecurringEvent(
    originalEvent: SchedulerProcessedEvent,
    occurrence: SchedulerEventOccurrence,
    changes: SchedulerEventUpdatedProperties,
    scope: RecurringEventScope,
    displayTimezone: string,
  ): UpdateEventsParameters;

  /**
   * Moves the whole series to a paste destination. Returns null when the rule or its
   * exceptions can't be preserved there.
   */
  getPastedRecurrence(
    originalEvent: SchedulerProcessedEvent,
    start: number,
    allDay: boolean,
    displayTimezone: string,
  ): Pick<SchedulerEventUpdatedProperties, 'rrule' | 'exDates'> | null;

  /**
   * Generates the update payload to apply when deleting a recurring event, scoped to
   * a single occurrence, the occurrence and the following ones, or the entire series.
   */
  deleteRecurringEvent(
    originalEvent: SchedulerProcessedEvent,
    occurrence: SchedulerEventOccurrence,
    scope: RecurringEventScope,
  ): UpdateEventsParameters;

  /**
   * Builds the recurrence presets (Daily / Weekly / Monthly / Yearly)
   * the user can choose from when editing an event.
   * `plainDate` is the date of the event's start in its own timezone.
   */
  computePresets(
    plainDate: BaseTemporal.PlainDate,
  ): Record<RecurringEventPresetKey, SchedulerProcessedEventRecurrenceRule>;

  /**
   * Determines which preset (if any) the given rule corresponds to.
   * Returns 'custom' if the rule does not match any preset, or `null` if no rule is provided.
   * `occurrenceStartPlainDate` is the date of the occurrence's start in the event's timezone.
   */
  getDefaultPresetKey(
    rule: SchedulerProcessedEventRecurrenceRule | undefined,
    occurrenceStartPlainDate: BaseTemporal.PlainDate,
  ): RecurringEventPresetKey | 'custom' | null;

  /**
   * Returns `true` if both recurrence rules serialize to the same RRULE string.
   */
  isSameRRule(
    rruleA: SchedulerProcessedEventRecurrenceRule | undefined,
    rruleB: SchedulerProcessedEventRecurrenceRule | undefined,
  ): boolean;
}
