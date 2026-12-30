import { BaseTemporal } from '../base-temporal';
import type { PlainDateDuration } from './plainDate';
import {
  addDaysToDayStart,
  getStartOfDayMs,
  localToEpochMs,
  moveTimestampToPlainDate,
  toEpochMs,
  toLocalMs,
  toPlainDate,
} from './timeZone';

// Creates and reads the `Date` objects of the Scheduler. Their getters read the timezone of the
// system, so their date and time are always read in an explicit timezone.

/**
 * Creates the date of the first instant of a plain date in `timezone`, the reverse of
 * `toPlainDate()`. A day whose midnight a DST transition skips starts at the end of the
 * gap.
 */
export function createStartOfPlainDate(plainDate: BaseTemporal.PlainDate, timezone: string): Date {
  return new Date(toEpochMs(plainDate, timezone));
}

// A string that ends with `Z`, or a date-time that ends with an offset, like
// `2025-01-01T09:00:00+02:00`. `Date.parse()` also reads a lowercase `t` or `z`.
// `[^T...]` instead of `.` stops each attempt at the next `T`, so matching stays linear.
const INSTANT_REGEXP = /(?:Z|T[^T\n\r\u2028\u2029]*[+-]\d{2}:?\d{2})$/i;

/**
 * Whether an event date string is an instant: it ends with `Z` or with an offset.
 * Other strings are wall-clock times read in the data timezone.
 */
export function isInstantString(value: string): boolean {
  return INSTANT_REGEXP.test(value);
}

// An ISO date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`), alone or followed by a time.
const ISO_DATE_REGEXP = /^\d{4}(?:-\d{2}){0,2}(?:(T)|$)/i;

/**
 * Whether an event date string is an ISO date without a time, like `2025-07-10`.
 */
export function isDateOnlyString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/**
 * Reads a `YYYY-MM-DD` string as a plain date, or returns `null` when it isn't an existing date.
 * `BaseTemporal.PlainDate.from()` rejects the dates that don't exist, like 2025-06-31, but also
 * reads other formats and calendar annotations, hence the format check first.
 */
export function parseDateOnlyString(value: string): BaseTemporal.PlainDate | null {
  if (!isDateOnlyString(value)) {
    return null;
  }
  try {
    return BaseTemporal.PlainDate.from(value);
  } catch {
    return null;
  }
}

/**
 * The instant of an ISO date or date-time without an offset, read as a wall-clock time in
 * `timezone`. The times a DST transition skips or repeats resolve like `localToEpochMs()`,
 * as the occurrences of recurring events do.
 * Returns `null` for other formats and for unknown timezones.
 */
export function parseWallTimeString(value: string, timezone: string): number | null {
  const match = ISO_DATE_REGEXP.exec(value);
  if (match === null) {
    return null;
  }
  const hasTime = match[1] !== undefined;
  // `Date.parse()` reads an ISO date-time on the wall clock of the system, and resolves the times a
  // DST transition skips or repeats like `localToEpochMs()`, about 3 times faster.
  if (hasTime && timezone === 'default') {
    return Date.parse(value);
  }
  // Read as UTC, the fields of the string are its wall-clock time, whatever the timezone of the
  // system. `Date.parse()` already reads an ISO date as UTC.
  const wallClockMs = Date.parse(hasTime ? `${value}Z` : value);
  const epochMs = Number.isNaN(wallClockMs) ? NaN : localToEpochMs(wallClockMs, timezone);
  return Number.isNaN(epochMs) ? null : epochMs;
}

/**
 * The instant of a string in a format other than ISO 8601, like `2025/01/01 09:00`, or `NaN`.
 * `Date.parse()` reads it in the timezone of the system, and its wall-clock time there is then read
 * in `timezone`.
 */
export function parseNonIsoString(value: string, timezone: string): number {
  const epochMs = Date.parse(value);
  return Number.isNaN(epochMs) ? NaN : localToEpochMs(toLocalMs(epochMs, 'default'), timezone);
}

/**
 * Snaps the bounds of an all-day event to whole days in `timezone`: the start to the first instant
 * of its day, the end to the first instant of the day after its last instant, at least one day
 * after the start.
 */
export function snapAllDayBounds(
  start: number,
  end: number,
  timezone: string,
): { start: number; end: number } {
  const snappedStart = getStartOfDayMs(start, timezone);
  let snappedEnd = addDaysToDayStart(end - 1, 1, timezone);
  if (snappedEnd <= snappedStart) {
    snappedEnd = addDaysToDayStart(snappedStart, 1, timezone);
  }
  return { start: snappedStart, end: snappedEnd };
}

/**
 * Snaps the bounds of a timed event made all-day to the whole days it covers in its own
 * `timezone`, as the first instants of those days in `displayTimezone`.
 */
export function snapToOwnDays(
  start: number,
  end: number,
  timezone: string,
  displayTimezone: string,
): { start: number; end: number } {
  const ownDays = snapAllDayBounds(start, end, timezone);
  return {
    start: toEpochMs(toPlainDate(ownDays.start, timezone), displayTimezone),
    end: toEpochMs(toPlainDate(ownDays.end, timezone), displayTimezone),
  };
}

/**
 * Moves a date by a duration of the calendar, keeping its time of day on the wall clock of
 * `timezone`. A time that a DST transition skips moves forward by the length of the gap, and a
 * repeated one resolves to its first instant, like `toEpochMs()`.
 */
export function addToDate(date: Date, duration: PlainDateDuration, timezone: string): Date {
  const epochMs = date.getTime();
  return new Date(
    moveTimestampToPlainDate(epochMs, toPlainDate(epochMs, timezone).add(duration), timezone),
  );
}
