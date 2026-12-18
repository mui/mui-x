import type {
  RecurringEventByDayValue,
  SchedulerProcessedEventRecurrenceRule,
  RecurringEventScope,
  RecurringEventWeekDayCode,
  SchedulerEventCreationProperties,
  SchedulerEventUpdatedProperties,
  SchedulerProcessedEvent,
  SchedulerEventOccurrence,
} from '@mui/x-scheduler-internals/models';
import type { UpdateEventsParameters } from '@mui/x-scheduler-internals/internals';
import {
  addDaysToDayStart,
  BaseTemporal,
  extractStandaloneEvent,
  getAllDayDayCount,
  getAllDayUntil,
  getDayTimezone,
  getLastInstant,
  getOccurrenceEnd,
  getOccurrencePlainDate,
  getOccurrenceStart,
  getStartOfDayMs,
  moveTimestampToPlainDate,
  parseDateOnlyString,
  snapAllDayBounds,
  stringifyEventDateChanges,
  toEpochMs,
  toLocalDayNumber,
  toPlainDate,
  toPlainDateTime,
} from '@mui/x-scheduler-internals/internals';
import { readEventTimestamp } from '@mui/x-scheduler-internals/process-event';
import {
  getPlainDateWeekDayCode,
  getWeekDayCode,
  moveEndToPlainDate,
  NOT_LOCALIZED_WEEK_DAYS,
  parsesByDayForWeeklyFrequency,
} from './internal-utils';
import { computeMonthlyOrdinal } from './computeMonthlyOrdinal';
import {
  applyRecurringDeleteFollowing,
  applyRecurringDeleteOnlyThis,
} from './deleteRecurringEvent';
import { RecurringSeries } from './RecurringSeries';
import { isSameRRule } from './rRuleString';

export function updateRecurringEvent(
  originalEvent: SchedulerProcessedEvent,
  occurrence: SchedulerEventOccurrence,
  changes: SchedulerEventUpdatedProperties,
  scope: RecurringEventScope,
  displayTimezone: string,
) {
  switch (scope) {
    case 'this-and-following': {
      return applyRecurringUpdateFollowing(originalEvent, occurrence, changes, displayTimezone);
    }

    case 'all': {
      return applyRecurringUpdateAll(originalEvent, occurrence, changes, displayTimezone);
    }

    case 'only-this': {
      return applyRecurringUpdateOnlyThis(originalEvent, occurrence, changes, displayTimezone);
    }

    default: {
      throw new Error(
        `MUI X Scheduler: The scope "${scope}" is not supported for recurring events. ` +
          'Supported scopes are "all", "only-this", and "this-and-following". ' +
          'Use one of the supported scope values.',
      );
    }
  }
}

/**
 * Applies a "this and following" update to a recurring series by splitting it into:
 * - the original series truncated up to the day before the edited occurrence, and
 * - a new series starting at the edited occurrence with the requested changes.
 * @returns The updated list of events with the split applied.
 */
export function applyRecurringUpdateFollowing(
  originalEvent: SchedulerProcessedEvent,
  occurrence: SchedulerEventOccurrence,
  changes: SchedulerEventUpdatedProperties,
  displayTimezone: string,
): UpdateEventsParameters {
  const occurrenceStart = getOccurrenceStart(occurrence, displayTimezone);

  // 1) New event: apply changes, decide RRULE for the new series
  const newRRule = decideSplitRRule(
    originalEvent,
    occurrenceStart,
    changes,
    displayTimezone,
    getOccurrencePlainDate(occurrence),
  );

  const originalModel = originalEvent.modelInBuiltInFormat;
  // When start/end are not explicitly changed, the new series must start at the occurrence
  // date (not at DTSTART), otherwise the split series and the truncated original would overlap.
  const occurrenceEnd = getOccurrenceEnd({
    event: originalEvent,
    occurrenceStart,
    displayTimezone,
  });
  const shiftedExDates = getShiftedExDates(
    originalEvent,
    changes,
    getAllDayConversionDaysShift(
      originalEvent,
      occurrenceStart,
      getOccurrencePlainDate(occurrence),
      changes,
      displayTimezone,
    ),
    displayTimezone,
  );
  const exDates =
    shiftedExDates ??
    (changes.start == null
      ? undefined
      : getExDatesWithoutDay(
          originalEvent,
          changes,
          toPlainDate(
            changes.start.getTime(),
            getDayTimezone(originalEvent, displayTimezone, changes.allDay),
          ),
        ));
  const newChanges = exDates == null ? changes : { ...changes, exDates };
  const stringified: Record<string, any> = {
    ...newChanges,
    ...stringifyEventDateChanges(newChanges, originalModel, displayTimezone, {
      start: occurrenceStart,
      end: occurrenceEnd,
    }),
    ...getAllDayOccurrenceDates(originalEvent, occurrence, changes),
  };
  // The store gives the new series its own id when it creates it.
  const { id: unusedId, ...newEvent } = {
    ...originalModel,
    ...stringified,
    rrule: newRRule,
    extractedFromId: originalModel.id,
  };

  // 2) Old series: truncated to end the day before the edited occurrence, like a deletion.
  return {
    created: [newEvent],
    ...applyRecurringDeleteFollowing(originalEvent, occurrence),
  };
}

/**
 * Applies an "all events" update to a recurring series.
 *
 * Rules:
 * - If the edited occurrence is not the first, keeps the original DTSTART
 *   and adjusts the RRULE pattern (e.g. weekday swap) so all past and future
 *   events follow the new pattern.
 * - If the edited occurrence is the first of the series, updates DTSTART/DTEND directly.
 * - When only the time changes, merges the new time into the original date. An all-day series
 *   keeps its days, and takes the day count of the edited occurrence.
 * - When the edited occurrence turns all-day or timed, the whole series does, from its own first
 *   day.
 * @returns The updated list of events.
 */
export function applyRecurringUpdateAll(
  originalEvent: SchedulerProcessedEvent,
  occurrence: SchedulerEventOccurrence,
  changes: SchedulerEventUpdatedProperties,
  displayTimezone: string,
): UpdateEventsParameters {
  const occurrenceStart = getOccurrenceStart(occurrence, displayTimezone);
  const eventUpdatedProperties: SchedulerEventUpdatedProperties = { ...changes };

  // 1) Detect if caller changed the date part of start or end (vs only time)
  const originalAllDay = originalEvent.allDay ?? false;
  const allDay = changes.allDay ?? originalAllDay;
  const dayTimezone = getDayTimezone(originalEvent, displayTimezone);
  // The timezone the days of the series are read in after the update.
  const nextDayTimezone = getDayTimezone(originalEvent, displayTimezone, changes.allDay);
  const occurrenceEnd = getOccurrenceEnd({
    occurrenceStart,
    event: originalEvent,
    displayTimezone,
  });
  // Changing the representation alone moves no day: the series keeps the days of its rule, and
  // the bounds of the changes are read in the new representation.
  const occurrencePlainDate = getOccurrencePlainDate(occurrence);
  const touchedStartDate =
    changes.start != null &&
    !toPlainDate(changes.start.getTime(), nextDayTimezone).equals(occurrencePlainDate);
  const touchedEndDate =
    changes.end != null &&
    !toPlainDate(getLastInstant(changes.end.getTime(), allDay), nextDayTimezone).equals(
      toPlainDate(getLastInstant(occurrenceEnd, originalAllDay), dayTimezone),
    );

  // 2) Is the edited occurrence the first of the series (DTSTART)?
  const seriesStartMs = originalEvent.start.epochMilliseconds;
  const seriesStartPlainDate = toPlainDate(seriesStartMs, dayTimezone);
  const editedIsDtstart = occurrencePlainDate.equals(seriesStartPlainDate);
  const displayedDaysShift = getDisplayedDaysShift(
    originalEvent,
    occurrenceStart,
    changes,
    displayTimezone,
  );
  // A daily series with BYDAY and an interval moves as a whole.
  const hasExplicitRRule = Object.prototype.hasOwnProperty.call(changes, 'rrule');
  const movesAsAWhole =
    originalEvent.rrule != null && isDailyMovedAsAWhole(originalEvent.rrule) && !hasExplicitRRule;
  const seriesDaysShift = movesAsAWhole
    ? getWholeSeriesDaysShift(changes, occurrencePlainDate, displayedDaysShift, nextDayTimezone)
    : 0;
  const firstPlainDate = seriesStartPlainDate.add({ days: seriesDaysShift });
  const conversionDaysShift = getAllDayConversionDaysShift(
    originalEvent,
    occurrenceStart,
    occurrencePlainDate,
    changes,
    displayTimezone,
  );
  const shiftedExDates = getShiftedExDates(
    originalEvent,
    changes,
    conversionDaysShift,
    displayTimezone,
  );
  const exDates =
    shiftedExDates ??
    (touchedStartDate
      ? getExDatesWithoutDay(
          originalEvent,
          changes,
          toPlainDate(changes.start!.getTime(), nextDayTimezone),
        )
      : undefined);
  if (exDates != null) {
    eventUpdatedProperties.exDates = exDates;
  }

  // 3) Decide new start/end: editing the first occurrence keeps the instants of the changes, which
  // can move DTSTART to another date. Otherwise, the series keeps its first day and takes the
  // representation of the edited occurrence: its times or its day count. Only the bounds in
  // `changes` are written.
  // The bounds of the edited occurrence in its new representation: the ones given, or its own.
  const changedStart = changes.start?.getTime() ?? occurrenceStart;
  const changedEnd = changes.end?.getTime() ?? occurrenceEnd;
  if (originalAllDay && !allDay && (!editedIsDtstart || changes.start == null)) {
    // The times of the edited occurrence on the first day of the series, in the display timezone
    // the series moves to.
    const startMs = moveTimestampToPlainDate(changedStart, firstPlainDate, nextDayTimezone);
    eventUpdatedProperties.start = new Date(startMs);
    eventUpdatedProperties.end = new Date(startMs + changedEnd - changedStart);
  } else if (!editedIsDtstart) {
    if (allDay !== originalAllDay) {
      // Whole days from the first day of the series, as many as the edited occurrence covers: in
      // the changes, or in its own timezone.
      const dayCount =
        changes.start == null && changes.end == null
          ? getSnappedDayCount(occurrenceStart, occurrenceEnd, dayTimezone)
          : getSnappedDayCount(changedStart, changedEnd, displayTimezone);
      const startMs = toEpochMs(
        movesAsAWhole
          ? firstPlainDate
          : shiftToDisplayedDay(seriesStartPlainDate, displayedDaysShift),
        displayTimezone,
      );
      eventUpdatedProperties.start = new Date(startMs);
      eventUpdatedProperties.end = new Date(addDaysToDayStart(startMs, dayCount, displayTimezone));
    } else if (allDay) {
      // The days of the series stay: only its day count follows the edited occurrence.
      delete eventUpdatedProperties.start;
      delete eventUpdatedProperties.end;
      if (changes.start != null || changes.end != null) {
        const dayCount = getSnappedDayCount(changedStart, changedEnd, displayTimezone);
        if (seriesDaysShift !== 0) {
          eventUpdatedProperties.start = new Date(
            addDaysToDayStart(seriesStartMs, seriesDaysShift, displayTimezone),
          );
        }
        if (seriesDaysShift !== 0 || dayCount !== getAllDayDayCount(originalEvent)) {
          eventUpdatedProperties.end = new Date(
            addDaysToDayStart(seriesStartMs, seriesDaysShift + dayCount, displayTimezone),
          );
        }
      }
    } else {
      let startMs = seriesStartMs;
      if (changes.start != null) {
        startMs = moveTimestampToPlainDate(changes.start.getTime(), firstPlainDate, dayTimezone);
        eventUpdatedProperties.start = new Date(startMs);
      }
      const endPlainDate = toPlainDate(originalEvent.end.epochMilliseconds, dayTimezone).add({
        days: seriesDaysShift,
      });
      if (changes.end != null) {
        eventUpdatedProperties.end = new Date(
          moveEndToPlainDate(changes.end.getTime(), endPlainDate, startMs, dayTimezone),
        );
      } else if (seriesDaysShift !== 0) {
        eventUpdatedProperties.end = new Date(
          moveTimestampToPlainDate(originalEvent.end.epochMilliseconds, endPlainDate, dayTimezone),
        );
      }
    }
  }

  // 4) RRULE adjustment: only if day changed, the event is recurring, and the user did not
  // provide an explicit rrule (same hasOwnProperty guard used in decideSplitRRule).
  if (originalEvent.rrule && !hasExplicitRRule) {
    let rrule = originalEvent.rrule;
    if (touchedStartDate || touchedEndDate) {
      // The days of the edited occurrence and of the destination, in the new representation.
      const nextOccurrenceStart = toEpochMs(occurrencePlainDate, nextDayTimezone);
      const newOccurrenceStart =
        changes.start == null
          ? nextOccurrenceStart
          : getStartOfDayMs(changes.start.getTime(), nextDayTimezone);
      rrule = adjustRRuleForAllMove(
        rrule,
        nextOccurrenceStart,
        newOccurrenceStart,
        nextDayTimezone,
      );
    }
    if (movesAsAWhole && seriesDaysShift !== 0) {
      rrule = shiftDailyByDay(rrule, seriesDaysShift);
    }
    // Without a moved day, the store writes the `until` of the stored rule as a date, in its own
    // format (`stringifyEventDateChanges()`).
    if (
      !originalAllDay &&
      allDay &&
      (conversionDaysShift != null || rrule !== originalEvent.rrule)
    ) {
      rrule = shiftUntilToDisplayedDay(rrule, originalEvent, conversionDaysShift);
    }
    if (rrule !== originalEvent.rrule) {
      eventUpdatedProperties.rrule = rrule;
    }
  } else if (hasExplicitRRule && !originalAllDay && allDay) {
    eventUpdatedProperties.rrule = getAllDayGivenRRule(
      changes.rrule,
      originalEvent,
      displayedDaysShift,
    );
  }

  // 5) Return the updated event
  return {
    updated: [eventUpdatedProperties],
  };
}

/**
 * Applies a "only-this" update to a recurring series by:
 *  - creating a detached one-off event with the requested changes, and
 *  - adding an EXDATE to the original event to exclude the occurrence from the series.
 * @returns The updated list of events.
 */
export function applyRecurringUpdateOnlyThis(
  originalEvent: SchedulerProcessedEvent,
  occurrence: SchedulerEventOccurrence,
  changes: SchedulerEventUpdatedProperties,
  displayTimezone: string,
): UpdateEventsParameters {
  const occurrenceStart = getOccurrenceStart(occurrence, displayTimezone);
  // default start/end to the edited occurrence so the detached event keeps its own day, not DTSTART
  const occurrenceEnd = getOccurrenceEnd({
    event: originalEvent,
    occurrenceStart,
    displayTimezone,
  });
  const stringifiedChanges: Partial<SchedulerEventCreationProperties> = {
    ...changes,
    ...stringifyEventDateChanges(changes, originalEvent.modelInBuiltInFormat, displayTimezone, {
      start: occurrenceStart,
      end: occurrenceEnd,
    }),
    ...getAllDayOccurrenceDates(originalEvent, occurrence, changes),
  };

  // The original series excludes the occurrence, like a deletion.
  return {
    created: [extractStandaloneEvent(originalEvent, stringifiedChanges)],
    ...applyRecurringDeleteOnlyThis(originalEvent, occurrence),
  };
}

/**
 * The dates of an all-day occurrence that stays all-day and gets no new bounds: its own date and
 * the day count of its series, even on a date the display timezone skips, where its start is on the
 * next day.
 */
function getAllDayOccurrenceDates(
  originalEvent: SchedulerProcessedEvent,
  occurrence: SchedulerEventOccurrence,
  changes: SchedulerEventUpdatedProperties,
): { start: string; end: string } | null {
  if (
    !originalEvent.allDay ||
    changes.allDay === false ||
    changes.start != null ||
    changes.end != null
  ) {
    return null;
  }
  const date = getOccurrencePlainDate(occurrence);
  return {
    start: date.toString(),
    end: date.add({ days: getAllDayDayCount(originalEvent) }).toString(),
  };
}

/**
 * Whether moving an occurrence swaps its weekday in BYDAY.
 */
function swapsWeekDay(rule: SchedulerProcessedEventRecurrenceRule): boolean {
  return (
    rule.freq === 'WEEKLY' ||
    (rule.freq === 'DAILY' && !!rule.byDay?.length && (rule.interval ?? 1) === 1)
  );
}

/**
 * Whether moving an occurrence moves the whole series: a daily rule with BYDAY and an interval.
 */
function isDailyMovedAsAWhole(rule: SchedulerProcessedEventRecurrenceRule): boolean {
  return rule.freq === 'DAILY' && !!rule.byDay?.length && (rule.interval ?? 1) !== 1;
}

/**
 * How many days a series that moves as a whole moves: up to the new start of the edited occurrence
 * or, without one, to its displayed day when it's made all-day.
 */
function getWholeSeriesDaysShift(
  changes: Partial<SchedulerEventUpdatedProperties>,
  occurrencePlainDate: BaseTemporal.PlainDate,
  displayedDaysShift: DisplayedDaysShift | null,
  nextDayTimezone: string,
): number {
  if (changes.start == null) {
    return displayedDaysShift?.days ?? 0;
  }
  return (
    toLocalDayNumber(changes.start.getTime(), nextDayTimezone) -
    toLocalDayNumber(toEpochMs(occurrencePlainDate, nextDayTimezone), nextDayTimezone)
  );
}

/**
 * Moves the BYDAY of a daily rule by a number of days.
 */
function shiftDailyByDay(
  rule: SchedulerProcessedEventRecurrenceRule,
  days: number,
): SchedulerProcessedEventRecurrenceRule {
  const weekDaysShift = ((days % 7) + 7) % 7;
  if (weekDaysShift === 0) {
    return rule;
  }
  const shiftedCodes = new Set(
    (rule.byDay as RecurringEventWeekDayCode[]).map(
      (code) =>
        NOT_LOCALIZED_WEEK_DAYS[(NOT_LOCALIZED_WEEK_DAYS.indexOf(code) + weekDaysShift) % 7],
    ),
  );
  return { ...rule, byDay: NOT_LOCALIZED_WEEK_DAYS.filter((code) => shiftedCodes.has(code)) };
}

interface DisplayedDaysShift {
  days: number;
  /**
   * On a rule that swaps its weekday, the weekday whose dates move, like its BYDAY.
   */
  weekDay: RecurringEventWeekDayCode | null;
}

/**
 * How many days the dates of a timed series move when it's made all-day on a given day: from the
 * days of its timezone to the days it's displayed on, measured on the edited occurrence.
 * Without a day given, the series keeps the days of its timezone.
 */
function getDisplayedDaysShift(
  originalEvent: SchedulerProcessedEvent,
  occurrenceStart: number,
  changes: Partial<SchedulerEventUpdatedProperties>,
  displayTimezone: string,
): DisplayedDaysShift | null {
  if (originalEvent.allDay || !changes.allDay || (changes.start == null && changes.end == null)) {
    return null;
  }
  const timezone = getDayTimezone(originalEvent, displayTimezone);
  const days =
    toLocalDayNumber(occurrenceStart, displayTimezone) -
    toLocalDayNumber(occurrenceStart, timezone);
  if (days === 0) {
    return null;
  }
  return {
    days,
    weekDay:
      originalEvent.rrule != null && swapsWeekDay(originalEvent.rrule)
        ? getWeekDayCode(occurrenceStart, timezone)
        : null,
  };
}

/**
 * How many days the exception dates and the `until` of a timed series move when it's made all-day
 * on a given day: like its occurrences, which all move together on a series that moves as a whole.
 */
function getAllDayConversionDaysShift(
  originalEvent: SchedulerProcessedEvent,
  occurrenceStart: number,
  occurrencePlainDate: BaseTemporal.PlainDate,
  changes: Partial<SchedulerEventUpdatedProperties>,
  displayTimezone: string,
): DisplayedDaysShift | null {
  const displayedDaysShift = getDisplayedDaysShift(
    originalEvent,
    occurrenceStart,
    changes,
    displayTimezone,
  );
  if (
    displayedDaysShift == null ||
    originalEvent.rrule == null ||
    !isDailyMovedAsAWhole(originalEvent.rrule) ||
    Object.prototype.hasOwnProperty.call(changes, 'rrule')
  ) {
    return displayedDaysShift;
  }
  return {
    days: getWholeSeriesDaysShift(
      changes,
      occurrencePlainDate,
      displayedDaysShift,
      getDayTimezone(originalEvent, displayTimezone, changes.allDay),
    ),
    weekDay: null,
  };
}

function shiftToDisplayedDay(
  day: BaseTemporal.PlainDate,
  shift: DisplayedDaysShift | null,
): BaseTemporal.PlainDate {
  if (shift == null || (shift.weekDay != null && getPlainDateWeekDayCode(day) !== shift.weekDay)) {
    return day;
  }
  return day.add({ days: shift.days });
}

/**
 * The rule of a timed series made all-day: its `until` becomes the last date it covers, on its
 * displayed day when the series is made all-day on a given day.
 */
function shiftUntilToDisplayedDay(
  rrule: SchedulerProcessedEventRecurrenceRule,
  originalEvent: SchedulerProcessedEvent,
  shift: DisplayedDaysShift | null,
): SchedulerProcessedEventRecurrenceRule {
  if (rrule.until == null) {
    return rrule;
  }
  const untilDay = getAllDayUntil(
    rrule.until,
    toPlainDateTime(originalEvent.start.epochMilliseconds, originalEvent.timezone),
    originalEvent.timezone,
  );
  const shiftedUntilDay = shiftToDisplayedDay(untilDay, shift);
  return !(rrule.until instanceof BaseTemporal.PlainDateTime) && shiftedUntilDay.equals(rrule.until)
    ? rrule
    : { ...rrule, until: shiftedUntilDay };
}

/**
 * A rule given with the changes that make a timed series all-day, like the rule the dialog edits:
 * a date-time `until`, still the one of the timed series, becomes the last date it covers, like
 * the `until` of the inherited rule. A date picked for it stays.
 */
function getAllDayGivenRRule(
  rrule: SchedulerEventUpdatedProperties['rrule'],
  originalEvent: SchedulerProcessedEvent,
  shift: DisplayedDaysShift | null,
): SchedulerEventUpdatedProperties['rrule'] {
  if (rrule == null || typeof rrule !== 'object') {
    return rrule;
  }
  return rrule.until instanceof BaseTemporal.PlainDateTime
    ? shiftUntilToDisplayedDay(rrule, originalEvent, shift)
    : rrule;
}

/**
 * The exception dates of a timed series made all-day on a given day, on their displayed days.
 */
function getShiftedExDates(
  originalEvent: SchedulerProcessedEvent,
  changes: SchedulerEventUpdatedProperties,
  shift: DisplayedDaysShift | null,
  displayTimezone: string,
): Date[] | undefined {
  const { exDates, timezone = 'default' } = originalEvent.modelInBuiltInFormat;
  if (shift == null || exDates == null || changes.exDates != null) {
    return undefined;
  }
  // An exception date that cannot be read is ignored, and dropped here.
  return exDates.flatMap((exDate) => {
    const exDateMs = readEventTimestamp(exDate, timezone);
    if (Number.isNaN(exDateMs)) {
      return [];
    }
    const day = toPlainDate(exDateMs, timezone);
    return new Date(toEpochMs(shiftToDisplayedDay(day, shift), displayTimezone));
  });
}

/**
 * The exception dates of the series without the one on `day`, the day the edited occurrence moves
 * to: the user puts an occurrence there, which that exception date would hide.
 * The other exception dates stay where they are.
 * @returns `undefined` when no exception date is on that day.
 */
function getExDatesWithoutDay(
  originalEvent: SchedulerProcessedEvent,
  changes: SchedulerEventUpdatedProperties,
  day: BaseTemporal.PlainDate,
): string[] | undefined {
  const { exDates, timezone = 'default' } = originalEvent.modelInBuiltInFormat;
  if (exDates == null || changes.exDates != null) {
    return undefined;
  }
  const keptExDates = exDates.filter((exDate) => {
    let exDateDay: BaseTemporal.PlainDate | null;
    if (originalEvent.allDay) {
      exDateDay = parseDateOnlyString(exDate);
    } else {
      const exDateMs = readEventTimestamp(exDate, timezone);
      exDateDay = Number.isNaN(exDateMs) ? null : toPlainDate(exDateMs, timezone);
    }
    // An exception date that cannot be read is on no day.
    return exDateDay == null || !exDateDay.equals(day);
  });
  return keptExDates.length === exDates.length ? undefined : keptExDates;
}

/**
 * The number of whole days the bounds cover once snapped to the days of `timezone`.
 */
function getSnappedDayCount(start: number, end: number, timezone: string): number {
  const bounds = snapAllDayBounds(start, end, timezone);
  return toLocalDayNumber(bounds.end, timezone) - toLocalDayNumber(bounds.start, timezone);
}

/**
 * Adjusts a recurring event's RRULE when applying an "all" update that changes the weekday.
 *
 * Rules:
 * - WEEKLY, or DAILY with BYDAY and no interval: realign BYDAY by swapping the weekday of the
 *   edited occurrence with the weekday of the destination.
 * - MONTHLY:
 *   - If BYMONTHDAY is used → set it to the new start date's day of month.
 *   - If BYDAY (ordinal) is used → recompute the ordinal (e.g. 2TU → 3WE) based on the new start.
 * @returns The adjusted RRULE object, or the original rrule if no change is needed.
 */
export function adjustRRuleForAllMove(
  rrule: SchedulerProcessedEventRecurrenceRule,
  occurrenceStart: number,
  newStart: number,
  timezone: string,
): SchedulerProcessedEventRecurrenceRule {
  let nextRRule = rrule;
  if (swapsWeekDay(rrule)) {
    const normalized = parsesByDayForWeeklyFrequency(rrule.byDay) ?? [
      getWeekDayCode(occurrenceStart, timezone),
    ];
    nextRRule = {
      ...rrule,
      byDay: realignWeeklyByDay(normalized, occurrenceStart, newStart, timezone),
    };
  } else if (rrule.freq === 'MONTHLY') {
    nextRRule = realignMonthlyRule(rrule, toPlainDate(newStart, timezone));
  }

  // The same object tells the caller that the rule is not rewritten.
  return isSameRRule(nextRRule, rrule) ? rrule : nextRRule;
}

/**
 * Realigns a MONTHLY rule on a new start: BYMONTHDAY moves to its day of the month, and an ordinal
 * BYDAY to its weekday and its ordinal (e.g. 2TU → 3WE).
 */
function realignMonthlyRule(
  rule: SchedulerProcessedEventRecurrenceRule,
  newStartPlainDate: BaseTemporal.PlainDate,
): SchedulerProcessedEventRecurrenceRule {
  const realignedRule: SchedulerProcessedEventRecurrenceRule = { ...rule };
  if (rule.byMonthDay?.length) {
    realignedRule.byMonthDay = [newStartPlainDate.day];
  }
  if (rule.byDay?.length) {
    const ord = computeMonthlyOrdinal(newStartPlainDate);
    const code = getPlainDateWeekDayCode(newStartPlainDate);
    realignedRule.byDay = [`${ord}${code}` as RecurringEventByDayValue];
  }
  return realignedRule;
}

/**
 * Decides the RRULE for the split (new) segment when editing "this and following".
 *
 * Rules:
 * - If user provided changes.rrule → use it as-is (preserve COUNT/UNTIL).
 * - If changes.rrule is explicitly undefined → non-recurring one-off.
 * - If changes.rrule is omitted → inherit pattern and recompute boundaries:
 *   * WEEKLY: if `changes.start` is provided, realign BYDAY by swapping the weekday of the
 *     edited occurrence with the weekday of the new start (dedupe if needed).
 *   * MONTHLY:
 *       - If BYMONTHDAY is present: set it to the day of `changes.start`.
 *       - If BYDAY (ordinal) is present: recompute `{ord}{code}` using `computeMonthlyOrdinal`
 *         and the weekday of `changes.start`.
 *   * Boundaries:
 *       - If original had COUNT: set COUNT = remaining occurrences from the split day.
 *       - If original had UNTIL: keep the same UNTIL.
 *
 * The split day is `occurrencePlainDate`, the date of the edited occurrence, or else the day of
 * `splitStart`.
 */
export function decideSplitRRule(
  originalEvent: SchedulerProcessedEvent,
  splitStart: number,
  changes: Partial<SchedulerEventUpdatedProperties>,
  displayTimezone: string,
  occurrencePlainDate?: BaseTemporal.PlainDate,
): SchedulerProcessedEventRecurrenceRule | string | undefined {
  const originalRule = originalEvent.rrule!;
  const dayTimezone = getDayTimezone(originalEvent, displayTimezone);
  // The timezone the days of the new series are read in.
  const nextDayTimezone = getDayTimezone(originalEvent, displayTimezone, changes.allDay);
  // Detect whether user touched rrule at all
  const hasRRuleProp = Object.prototype.hasOwnProperty.call(changes, 'rrule');
  const changesRRule = changes.rrule;

  // Case A — user provided a new RRULE → respect it (including COUNT/UNTIL)
  if (hasRRuleProp && changesRRule) {
    if (!originalEvent.allDay && changes.allDay) {
      return getAllDayGivenRRule(
        changesRRule,
        originalEvent,
        getDisplayedDaysShift(originalEvent, splitStart, changes, displayTimezone),
      );
    }
    return changesRRule;
  }

  // Case B — user explicitly removed recurrence → one-off
  if (hasRRuleProp && !changesRRule) {
    return undefined;
  }

  // Case C — user did not touch RRULE → inherit pattern and recompute boundaries
  let realignedRule: SchedulerProcessedEventRecurrenceRule = { ...originalRule };

  // Changing the representation alone moves no day: the new series keeps the days of the rule.
  const splitPlainDate = occurrencePlainDate ?? toPlainDate(splitStart, dayTimezone);

  // Freq WEEKLY, or DAILY with BYDAY and no interval: realign BYDAY, swap the old weekday for the new one while preserving the rest of the pattern.
  if (swapsWeekDay(originalRule) && realignedRule.byDay?.length && changes.start) {
    realignedRule.byDay = realignWeeklyByDay(
      realignedRule.byDay as RecurringEventWeekDayCode[],
      toEpochMs(splitPlainDate, nextDayTimezone),
      changes.start.getTime(),
      nextDayTimezone,
    );
  }
  // Freq DAILY with BYDAY and an interval: the new series moves as a whole.
  if (isDailyMovedAsAWhole(originalRule)) {
    realignedRule = shiftDailyByDay(
      realignedRule,
      getWholeSeriesDaysShift(
        changes,
        splitPlainDate,
        getDisplayedDaysShift(originalEvent, splitStart, changes, displayTimezone),
        nextDayTimezone,
      ),
    );
  }
  // Freq MONTHLY realignment
  if (originalRule.freq === 'MONTHLY' && changes.start) {
    realignedRule = realignMonthlyRule(
      realignedRule,
      toPlainDate(changes.start.getTime(), nextDayTimezone),
    );
  }

  if (!originalEvent.allDay && changes.allDay) {
    realignedRule = shiftUntilToDisplayedDay(
      realignedRule,
      originalEvent,
      getAllDayConversionDaysShift(
        originalEvent,
        splitStart,
        splitPlainDate,
        changes,
        displayTimezone,
      ),
    );
  }

  // Recalculate COUNT: original minus prior occurrences.
  if (originalRule.count) {
    // The excluded occurrences still count toward COUNT.
    const series = RecurringSeries.fromEvent(originalEvent);
    const remaining = originalRule.count - series.countOccurrencesBefore(splitPlainDate);
    // If no occurrences remain, the split segment is non-recurring.
    if (remaining <= 0) {
      return undefined;
    }

    realignedRule.count = remaining;
  }

  return realignedRule;
}

/**
 * Realigns a WEEKLY BYDAY pattern when splitting “this and following”.
 * Swaps the weekday of the edited occurrence (oldRefDay) with the weekday of the new
 * series start (newStart), preserving the rest of the pattern and avoiding duplicates.
 * @returns {RecurringEventByDayValue[]} - The realigned BYDAY list (deduplicated).
 */
export function realignWeeklyByDay(
  weekDayCodes: RecurringEventWeekDayCode[],
  oldRefDay: number,
  newStart: number,
  timezone: string,
): RecurringEventWeekDayCode[] {
  const oldCode = getWeekDayCode(oldRefDay, timezone);
  const newCode = getWeekDayCode(newStart, timezone);

  if (oldCode === newCode) {
    return weekDayCodes;
  }

  const weekDayCodesSet = new Set(weekDayCodes);

  // Iterate in canonical RFC 5545 order (MO → SU), independent of locale.
  // NOT_LOCALIZED_WEEK_DAYS is already in canonical order, so no offset is needed.
  const newWeekDayCodes: RecurringEventWeekDayCode[] = [];
  for (let i = 0; i < NOT_LOCALIZED_WEEK_DAYS.length; i += 1) {
    const code = NOT_LOCALIZED_WEEK_DAYS[i];

    let shouldAddCode: boolean;
    // Only add the newCode if the oldCode was present
    if (code === newCode && weekDayCodesSet.has(oldCode)) {
      shouldAddCode = true;
    }
    // Only add other codes if they were present originally and are not the oldCode
    else if (weekDayCodesSet.has(code) && code !== oldCode) {
      shouldAddCode = true;
    } else {
      shouldAddCode = false;
    }

    if (shouldAddCode) {
      newWeekDayCodes.push(code);
    }
  }

  return newWeekDayCodes;
}
