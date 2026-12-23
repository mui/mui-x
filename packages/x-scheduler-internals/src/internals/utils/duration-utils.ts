import { warnOnce } from '@mui/x-internals/warning';
import type { SchedulerDurationUnit, SchedulerEventCreationConfig } from '../../models';
import { MS_PER_DAY, MS_PER_MINUTE } from './plain-date-utils/dayNumber';
import {
  addDaysOnWallClock,
  addDaysToDayStart,
  getStartOfDayMs,
} from './plain-date-utils/timeZone';

export type SchedulerDuration = Pick<SchedulerEventCreationConfig, 'duration' | 'durationUnit'>;

const MINUTES_PER_DURATION_UNIT: Record<SchedulerDurationUnit, number> = {
  minute: 1,
  hour: 60,
  day: 24 * 60,
  week: 7 * 24 * 60,
};

// The range of `Date`, minus a margin for the offsets of the timezone read around the result.
const MAX_EPOCH_MS = 8.64e15 - 2 * MS_PER_DAY;

/**
 * Whether the value is one of the units of a duration.
 */
export function isDurationUnit(unit: unknown): unit is SchedulerDurationUnit {
  return typeof unit === 'string' && Object.hasOwn(MINUTES_PER_DURATION_UNIT, unit);
}

/**
 * A duration in minutes. A day counts as 24 hours.
 */
export function getDurationMinutes(amount: number, unit: SchedulerDurationUnit): number {
  return amount * MINUTES_PER_DURATION_UNIT[unit];
}

/**
 * A duration in whole days, or `null` when its unit is shorter than a day or its amount is not a
 * positive whole number.
 */
export function getDurationDays(amount: number, unit: SchedulerDurationUnit): number | null {
  if ((unit !== 'day' && unit !== 'week') || !Number.isInteger(amount) || amount <= 0) {
    return null;
  }
  return unit === 'week' ? amount * 7 : amount;
}

/**
 * The bounds of an all-day event that starts on the day of an instant, in `timezone`. It lasts
 * the days of the duration, or one day when the duration is not in whole days.
 */
export function getAllDayDurationBounds(
  epochMs: number,
  amount: number,
  unit: SchedulerDurationUnit,
  timezone: string,
): { start: number; end: number } {
  const start = getStartOfDayMs(epochMs, timezone);
  return { start, end: addDaysToDayStart(start, getDurationDays(amount, unit) ?? 1, timezone) };
}

/**
 * Adds a duration to an instant, in `timezone`. Minutes and hours are elapsed time. Days and
 * weeks keep the time of day on the wall clock, like `addDaysOnWallClock()`, and return `NaN`
 * past the range of `Date`, where `Intl` throws instead of giving the offsets of an IANA timezone.
 */
export function addDuration(
  epochMs: number,
  amount: number,
  unit: SchedulerDurationUnit,
  timezone: string,
): number {
  if (unit === 'day' || unit === 'week') {
    const dayCount = unit === 'week' ? amount * 7 : amount;
    return Math.abs(epochMs + dayCount * MS_PER_DAY) <= MAX_EPOCH_MS
      ? addDaysOnWallClock(epochMs, dayCount, timezone)
      : NaN;
  }
  return epochMs + getDurationMinutes(amount, unit) * MS_PER_MINUTE;
}

/**
 * The duration of `source` with its unit, `'minute'` by default, or `fallback` when `source` has
 * no duration or an unknown unit.
 */
export function resolveDuration(
  source: { duration?: number; durationUnit?: SchedulerDurationUnit } | undefined,
  fallback: SchedulerDuration,
): SchedulerDuration {
  if (source?.duration == null) {
    return fallback;
  }
  if (source.durationUnit != null && !isDurationUnit(source.durationUnit)) {
    if (process.env.NODE_ENV !== 'production') {
      warnOnce(
        [
          `MUI X Scheduler: The duration unit "${String(source.durationUnit)}" is unknown, so the duration is ignored.`,
          'Use one of "minute", "hour", "day" or "week".',
        ].join('\n'),
      );
    }
    return fallback;
  }
  return { duration: source.duration, durationUnit: source.durationUnit ?? 'minute' };
}
