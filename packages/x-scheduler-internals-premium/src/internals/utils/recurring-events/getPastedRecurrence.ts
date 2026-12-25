import type {
  SchedulerEventUpdatedProperties,
  SchedulerProcessedEvent,
} from '@mui/x-scheduler-internals/models';
import {
  getAllDayUntil,
  getDayNumber,
  getDayTimezone,
  moveTimestampToPlainDate,
  toEpochMs,
  toPlainDate,
  toPlainDateTime,
} from '@mui/x-scheduler-internals/internals';
import { RecurringSeries } from './RecurringSeries';
import {
  adjustRRuleForAllMove,
  isDailyMovedAsAWhole,
  shiftDailyByDay,
} from './updateRecurringEvent';
import { isSameRRule, serializeRRule } from './rRuleString';

/**
 * Re-anchor the series at the paste destination. The second Monday can become the second
 * Tuesday of a different month, so move the cutoff and exceptions by occurrence, not duration.
 */
export function getPastedRecurrence(
  originalEvent: SchedulerProcessedEvent,
  start: number,
  allDay: boolean,
  displayTimezone: string,
): Pick<SchedulerEventUpdatedProperties, 'rrule' | 'exDates'> | null {
  const rule = originalEvent.rrule!;
  const timezone = getDayTimezone(originalEvent, displayTimezone, allDay);
  const source = RecurringSeries.fromEvent(originalEvent, []);
  const oldDay = source.start.toPlainDate();
  const newDay = toPlainDate(start, timezone);
  const changes: Pick<SchedulerEventUpdatedProperties, 'rrule' | 'exDates'> = {};

  if (
    oldDay.equals(newDay) &&
    (allDay || originalEvent.allDay || start === originalEvent.start.epochMilliseconds)
  ) {
    // The store already converts the dates when switching between timed and all-day.
    return changes;
  }

  // The move can return its input. Updating UNTIL must leave the source rule intact.
  let movedRule = { ...rule };
  if (!oldDay.equals(newDay) && (rule.byDay?.length || rule.byMonthDay?.length)) {
    movedRule = isDailyMovedAsAWhole(rule)
      ? shiftDailyByDay(movedRule, getDayNumber(newDay) - getDayNumber(oldDay))
      : adjustRRuleForAllMove(movedRule, toEpochMs(oldDay, timezone), start, timezone);
  }

  // Moving a Monday + Wednesday series onto Wednesday would collapse two days into one.
  if (
    movedRule.byDay?.length !== rule.byDay?.length ||
    movedRule.byMonthDay?.length !== rule.byMonthDay?.length
  ) {
    return null;
  }

  const destination = new RecurringSeries({
    rule: { ...movedRule, until: undefined },
    start: allDay ? toEpochMs(newDay, 'UTC') : start,
    timezone: allDay ? 'UTC' : timezone,
  });
  if (!destination.getOccurrenceDayAt(0)?.equals(newDay)) {
    return null;
  }

  if (rule.until != null) {
    const until = getAllDayUntil(rule.until, source.start, source.timezone);
    const count = source.countOccurrencesBefore(until.add({ days: 1 }));
    const last = destination.getOccurrenceDayAt(count - 1);
    if (last == null) {
      return null;
    }
    if (allDay) {
      movedRule.until = last;
    } else {
      // String rules store whole seconds. Rounding down could drop the last occurrence.
      const lastStart = moveTimestampToPlainDate(start, last, timezone);
      const cutoff = toPlainDateTime(Math.ceil(lastStart / 1000) * 1000, timezone);
      // When the clocks go back, the rounded wall time can resolve to the earlier hour.
      if (!cutoff.toPlainDate().equals(last) || toEpochMs(cutoff, timezone) < lastStart) {
        return null;
      }
      movedRule.until = cutoff;
    }
  }
  if (!isSameRRule(rule, movedRule)) {
    changes.rrule =
      typeof originalEvent.modelInBuiltInFormat.rrule === 'string'
        ? serializeRRule(movedRule, timezone)
        : movedRule;
  }

  if (originalEvent.exDates?.length) {
    changes.exDates = [];
    for (const exception of originalEvent.exDates) {
      const day = exception.toPlainDate();
      const index = source.countOccurrencesBefore(day);
      const moved = destination.getOccurrenceDayAt(index);
      if (!moved || moved.equals(newDay) || !source.getOccurrenceDayAt(index)?.equals(day)) {
        return null;
      }
      changes.exDates.push(
        allDay ? moved.toString() : new Date(moveTimestampToPlainDate(start, moved, timezone)),
      );
    }
  }

  return changes;
}
