import type {
  RecurringEventByDayValue,
  RecurringEventFrequency,
  SchedulerEvent,
  SchedulerProcessedEventRecurrenceRule,
  SchedulerEventRecurrenceRule,
} from '@mui/x-scheduler-internals/models';
import { warnOnce } from '@mui/x-internals/warning';
import {
  ALL_DAY_IGNORED_RRULE_KEYS,
  BaseTemporal,
  isDateOnlyString,
  toEpochMs,
  toPlainDate,
  toPlainDateTime,
  untilToEventString,
} from '@mui/x-scheduler-internals/internals';
import { resolveEventTimestamp } from '@mui/x-scheduler-internals/process-event';
import {
  NOT_LOCALIZED_WEEK_DAYS_INDEXES,
  parsesByDayForMonthlyFrequency,
  parsesByDayForWeeklyFrequency,
  tokenizeByDay,
} from './internal-utils';

// `yyyyMMdd`, the date form of `UNTIL`, or `yyyyMMddTHHmmssZ`, its UTC date-time form.
const UNTIL_REGEX = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z)?$/;

/**
 * Reads `UNTIL`, which has the type of the start of the series (RFC 5545): a date on an all-day
 * series, which covers its whole day, and a UTC date-time on a timed one, its exact cutoff read on
 * the wall clock of `timezone`. The other type is read leniently, with a warning: a date-time on an
 * all-day series counts by its date in `timezone`, and a date on a timed series covers its whole
 * day. Returns `null` for a malformed value or a date or time that does not exist, like
 * February 31st.
 */
function parseUntil(
  value: string,
  timezone: string,
  allDay: boolean,
): BaseTemporal.PlainDate | BaseTemporal.PlainDateTime | null {
  const match = UNTIL_REGEX.exec(value);
  if (!match) {
    return null;
  }
  const isDate = match[4] === undefined;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  let until: BaseTemporal.PlainDate | BaseTemporal.PlainDateTime;
  try {
    if (isDate) {
      until = BaseTemporal.PlainDate.from({ year, month, day }, { overflow: 'reject' });
    } else {
      // The trailing `Z` makes the value a UTC instant (RFC 5545).
      const utcDateTime = BaseTemporal.PlainDateTime.from(
        { year, month, day, hour, minute, second },
        { overflow: 'reject' },
      );
      const epochMs = toEpochMs(utcDateTime, 'UTC');
      until = allDay ? toPlainDate(epochMs, timezone) : toPlainDateTime(epochMs, timezone);
    }
  } catch {
    return null;
  }
  if (allDay !== isDate) {
    warnUntilOfOtherType(value, allDay);
  }
  return until;
}

/**
 * Warns about an `until` whose type isn't the one of the start of its series.
 */
function warnUntilOfOtherType(value: string, allDay: boolean) {
  if (process.env.NODE_ENV !== 'production') {
    warnOnce(
      allDay
        ? [
            `MUI X Scheduler: The until "${value}" of the recurrence rule of an all-day event is not a date.`,
            'RFC 5545 requires the until to have the type of the start, so other calendars can read it differently. The Scheduler uses its date in the timezone of the event.',
            'Write it as a date, like until: "2025-07-10" or UNTIL=20250710. See https://mui.com/x/react-scheduler/recurring-events/#end-boundary.',
          ].join('\n')
        : [
            `MUI X Scheduler: The until "${value}" of the recurrence rule of a timed event is not a date-time.`,
            'RFC 5545 requires the until to have the type of the start, so other calendars can read it differently. The Scheduler includes its whole day.',
            'Write it as a date-time, like until: "2025-07-10T23:59:59" or UNTIL=20250710T235959Z. See https://mui.com/x/react-scheduler/recurring-events/#end-boundary.',
          ].join('\n'),
    );
  }
}

const SUPPORTED_RRULE_KEYS = new Set([
  'FREQ',
  'INTERVAL',
  'BYDAY',
  'BYMONTHDAY',
  'BYMONTH',
  'UNTIL',
  'COUNT',
]);

// Fails to compile if `RecurringEventFrequency` gains or loses a member, keeping the runtime check in sync with the type.
const SUPPORTED_FREQUENCIES: Record<RecurringEventFrequency, true> = {
  DAILY: true,
  WEEKLY: true,
  MONTHLY: true,
  YEARLY: true,
};

function validateFreq(freq: string): RecurringEventFrequency {
  if (!freq) {
    throw new Error(
      'Scheduler: The recurrence rule must include a FREQ value. ' +
        'The frequency (DAILY, WEEKLY, MONTHLY, or YEARLY) is required for recurrence rules. ' +
        'Provide a freq value.',
    );
  }
  if (!Object.prototype.hasOwnProperty.call(SUPPORTED_FREQUENCIES, freq)) {
    throw new Error(
      `Scheduler: Invalid FREQ value "${freq}". ` +
        'The frequency must be one of DAILY, WEEKLY, MONTHLY, or YEARLY. ' +
        'Provide a supported frequency value.',
    );
  }
  return freq as RecurringEventFrequency;
}

function throwInvalidInterval(value: string | number): never {
  throw new Error(
    `Scheduler: Invalid INTERVAL value "${value}". ` +
      'INTERVAL must be a positive integer (1 or greater). ' +
      'Set it like `interval: 2` in a rule object, or `INTERVAL=2` in an RRULE string.',
  );
}

function throwInvalidCount(value: string | number): never {
  throw new Error(
    `Scheduler: Invalid COUNT value "${value}". ` +
      'COUNT must be a positive integer (1 or greater). ' +
      'Set it like `count: 2` in a rule object, or `COUNT=2` in an RRULE string.',
  );
}

function throwInvalidByMonthDay(value: string): never {
  throw new Error(
    `Scheduler: Invalid BYMONTHDAY values "${value}". ` +
      'BYMONTHDAY values must be integers between 1 and 31. ' +
      'Provide valid day of month values.',
  );
}

function isPositiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1;
}

/**
 * Reads a number made of digits only (RFC 5545), `NaN` otherwise.
 */
function readDigits(value: string): number {
  return /^\d+$/.test(value) ? Number(value) : NaN;
}

function isValidMonthDay(day: number): boolean {
  return Number.isInteger(day) && day >= 1 && day <= 31;
}

/**
 * Rejects the rules whose occurrences can't be computed, for the string and object forms.
 */
function validateRule(rule: SchedulerProcessedEventRecurrenceRule): void {
  const hasCount = rule.count != null;
  if (hasCount && rule.until) {
    throw new Error(
      'Scheduler: The recurring rule cannot have both count and until properties. ' +
        'A recurrence rule should specify either a count (number of occurrences) or an until date, but not both. ' +
        'Remove one of these properties from the recurrence rule.',
    );
  }

  switch (rule.freq) {
    case 'WEEKLY': {
      parsesByDayForWeeklyFrequency(rule.byDay);
      break;
    }
    case 'MONTHLY': {
      if (rule.byDay?.length && rule.byMonthDay?.length) {
        throw new Error(
          'Scheduler: Monthly recurrences cannot have both byDay and byMonthDay properties. ' +
            'Specify either specific weekdays (byDay) or specific dates (byMonthDay), but not both. ' +
            'Remove one of these properties from the recurrence rule.',
        );
      }
      if (rule.byDay?.length) {
        parsesByDayForMonthlyFrequency(rule.byDay);
      }
      // Without COUNT, only the first value is used.
      if (hasCount && (rule.byMonthDay?.length ?? 0) > 1) {
        throw new Error(
          'Scheduler: Monthly recurrences only support a single byMonthDay value. ' +
            'Multiple byMonthDay values are not supported. ' +
            'Provide only one day of the month value.',
        );
      }
      break;
    }
    case 'YEARLY': {
      // Only exact "same month + same day" recurrence is supported.
      if (rule.byMonth?.length || rule.byMonthDay?.length || rule.byDay?.length) {
        throw new Error(
          'Scheduler: Yearly recurrences only support exact same date recurrence. ' +
            'The yearly frequency repeats on the same month and day as DTSTART. ' +
            'Remove byMonth, byMonthDay, and byDay properties for yearly recurrence.',
        );
      }
      break;
    }
    default:
      break;
  }
}

/**
 * Reads a rule object. Its INTERVAL, COUNT and BYMONTHDAY are validated like the ones of an RRULE
 * string.
 */
function readRuleObject(
  input: SchedulerEventRecurrenceRule,
  timezone: string,
  allDay: boolean,
): SchedulerProcessedEventRecurrenceRule {
  // The typed object API validates `freq` as-is; unlike the RRULE string below, it is not normalized.
  validateFreq(input.freq);
  let rule = input as SchedulerProcessedEventRecurrenceRule;
  if (input.interval != null && !isPositiveInteger(input.interval)) {
    throwInvalidInterval(input.interval);
  }
  if (input.count != null && !isPositiveInteger(input.count)) {
    throwInvalidCount(input.count);
  }
  if (input.byMonthDay != null && !input.byMonthDay.every(isValidMonthDay)) {
    throwInvalidByMonthDay(input.byMonthDay.join(','));
  }
  if (input.until != null) {
    // Read first, to throw a clear error for an invalid date.
    const timestamp = resolveEventTimestamp(input.until, timezone);
    const isDate = isDateOnlyString(input.until);
    if (allDay !== isDate) {
      warnUntilOfOtherType(input.until, allDay);
    }
    let until: BaseTemporal.PlainDate | BaseTemporal.PlainDateTime;
    if (isDate) {
      // A date-only string covers its whole day, even one whose midnight the timezone skips.
      until = BaseTemporal.PlainDate.from(input.until);
    } else {
      until = allDay ? toPlainDate(timestamp, timezone) : toPlainDateTime(timestamp, timezone);
    }
    rule = { ...rule, until };
  }
  return rule;
}

/**
 * Drops the BYDAY of a daily rule that has an ordinal, with a warning.
 */
function ignoreUnsupportedDailyByDay(
  rule: SchedulerProcessedEventRecurrenceRule,
): SchedulerProcessedEventRecurrenceRule {
  if (rule.freq !== 'DAILY' || !rule.byDay?.length) {
    return rule;
  }
  // Every value is read, so an invalid one throws even after an ordinal.
  const tokens = rule.byDay.map((value) => tokenizeByDay(value));
  if (tokens.every((token) => token.ord === null)) {
    return rule;
  }
  if (process.env.NODE_ENV !== 'production') {
    warnOnce(
      [
        `MUI X Scheduler: The byDay "${rule.byDay.join(',')}" of a daily recurrence rule only supports plain weekday codes (MO..SU).`,
        'RFC 5545 only allows ordinals like "1MO" or "-1FR" with a monthly or yearly frequency, so the byDay is ignored and the event repeats every day.',
        'Remove the ordinal prefixes from the byDay values, or use a monthly frequency.',
      ].join('\n'),
    );
  }
  const { byDay, ...ruleWithoutByDay } = rule;
  return ruleWithoutByDay;
}

/**
 * Reads and validates a recurrence rule, from an RRULE string or a rule object.
 * The occurrences of the rules it returns can be computed. The `until` has the type of the start
 * of the series: a date on an all-day series, a date-time on a timed one. The other type is read
 * leniently, with a warning.
 */
export function parseRRule(
  input: string | SchedulerEventRecurrenceRule,
  timezone: string,
  allDay: boolean = false,
): SchedulerProcessedEventRecurrenceRule {
  const rule = ignoreUnsupportedDailyByDay(
    typeof input === 'object'
      ? readRuleObject(input, timezone, allDay)
      : readRuleString(input, timezone, allDay),
  );
  validateRule(rule);
  return rule;
}

function readRuleString(
  input: string,
  timezone: string,
  allDay: boolean,
): SchedulerProcessedEventRecurrenceRule {
  const rruleObject: Record<string, string> = {};
  const parts = input
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of parts) {
    const [rawKey, rawValue] = part.split('=');
    const key = rawKey?.trim().toUpperCase();
    const value = rawValue?.trim().toUpperCase();

    if (!key || !value) {
      throw new Error(
        `Scheduler: Invalid RRULE part "${part}". ` +
          'Each RRULE part must be in the format "KEY=VALUE". ' +
          'Check the recurrence rule string format.',
      );
    }

    if (allDay && ALL_DAY_IGNORED_RRULE_KEYS.has(key)) {
      continue;
    }

    if (!SUPPORTED_RRULE_KEYS.has(key)) {
      throw new Error(
        `Scheduler: Unsupported RRULE property "${key}". ` +
          `Supported properties are: ${Array.from(SUPPORTED_RRULE_KEYS).join(', ')}. ` +
          'Remove or replace the unsupported property.',
      );
    }

    rruleObject[key] = value;
  }

  if (!rruleObject.FREQ) {
    throw new Error(
      'Scheduler: RRULE must include a FREQ property. ' +
        'The frequency (DAILY, WEEKLY, MONTHLY, or YEARLY) is required for recurrence rules. ' +
        'Add a FREQ property to the RRULE string.',
    );
  }

  const rrule: SchedulerProcessedEventRecurrenceRule = {
    freq: validateFreq(rruleObject.FREQ),
  };

  if (rruleObject.INTERVAL) {
    const interval = readDigits(rruleObject.INTERVAL);
    if (!isPositiveInteger(interval)) {
      throwInvalidInterval(rruleObject.INTERVAL);
    }
    rrule.interval = interval;
  }

  if (rruleObject.BYDAY) {
    const tokens = rruleObject.BYDAY.split(',').map((v) => v.trim()) as RecurringEventByDayValue[];
    rrule.byDay = sortByDayValues(tokens);
  }

  if (rruleObject.BYMONTHDAY) {
    const days = rruleObject.BYMONTHDAY.split(',').map((d) => readDigits(d.trim()));
    if (!days.every(isValidMonthDay)) {
      throwInvalidByMonthDay(rruleObject.BYMONTHDAY);
    }
    rrule.byMonthDay = days.toSorted((a, b) => a - b);
  }

  if (rruleObject.BYMONTH) {
    const months = rruleObject.BYMONTH.split(',').map((m) => Number(m.trim()));
    if (months.some((m) => Number.isNaN(m) || m < 1 || m > 12)) {
      throw new Error(
        `Scheduler: Invalid BYMONTH values "${rruleObject.BYMONTH}". ` +
          'BYMONTH values must be integers between 1 and 12. ' +
          'Provide valid month values.',
      );
    }
    rrule.byMonth = months.toSorted((a, b) => a - b);
  }

  if (rruleObject.COUNT) {
    const count = readDigits(rruleObject.COUNT);
    if (!isPositiveInteger(count)) {
      throwInvalidCount(rruleObject.COUNT);
    }
    rrule.count = count;
  }

  if (rruleObject.UNTIL) {
    const until = parseUntil(rruleObject.UNTIL, timezone, allDay);

    if (until === null) {
      throw new Error(
        `Scheduler: Invalid UNTIL date "${rruleObject.UNTIL}". ` +
          'The recurrence rule cannot tell when the series ends. ' +
          'Use a date like 20250315 or a UTC date-time like 20250315T093000Z.',
      );
    }

    rrule.until = until;
  }

  return rrule;
}

/**
 * Writes a rule as an RRULE string. A timed `until` is a wall-clock time in `timezone`, written in
 * the UTC date-time form of RFC 5545.
 */
export function serializeRRule(
  rule: SchedulerProcessedEventRecurrenceRule,
  timezone: string,
): string {
  const parts: string[] = [];

  parts.push(`FREQ=${rule.freq}`);

  const interval = rule.interval ?? 1;
  if (interval !== 1) {
    parts.push(`INTERVAL=${interval}`);
  }

  if (rule.byDay?.length) {
    parts.push(`BYDAY=${sortByDayValues(rule.byDay).join(',')}`);
  }

  if (rule.byMonthDay?.length) {
    parts.push(`BYMONTHDAY=${rule.byMonthDay.toSorted((a, b) => a - b).join(',')}`);
  }

  if (rule.byMonth?.length) {
    parts.push(`BYMONTH=${rule.byMonth.toSorted((a, b) => a - b).join(',')}`);
  }

  if (typeof rule.count === 'number') {
    parts.push(`COUNT=${rule.count}`);
  }

  if (rule.until instanceof BaseTemporal.PlainDateTime) {
    // A rule runs on the wall clock: a time that a DST transition repeats covers both instants.
    const isoString = new Date(toEpochMs(rule.until, timezone, 'later')).toISOString();
    parts.push(`UNTIL=${isoString.slice(0, 19).replace(/[-:]/g, '')}Z`);
  } else if (rule.until) {
    parts.push(`UNTIL=${rule.until.toString().replace(/-/g, '')}`);
  }

  return parts.join(';');
}

interface RRuleShapeParameters {
  asObject: boolean;
  untilReference: string;
  timezone: string;
  allDay: boolean;
}

/**
 * Writes a rule in the shape of the model: an object when the event it comes from had an object
 * (`asObject`), an RRULE string otherwise. An invalid rule is written as it is: the error is logged
 * when the event is read.
 */
export function getRRuleInModelShape(
  rrule: SchedulerEventRecurrenceRule | SchedulerProcessedEventRecurrenceRule | string,
  parameters: RRuleShapeParameters,
): NonNullable<SchedulerEvent['rrule']> {
  try {
    return convertRRuleToModelShape(rrule, parameters);
  } catch {
    return rrule as NonNullable<SchedulerEvent['rrule']>;
  }
}

function convertRRuleToModelShape(
  rrule: SchedulerEventRecurrenceRule | SchedulerProcessedEventRecurrenceRule | string,
  parameters: RRuleShapeParameters,
): NonNullable<SchedulerEvent['rrule']> {
  const { asObject, untilReference, timezone, allDay } = parameters;

  let rule = rrule;
  if (typeof rule === 'string') {
    if (!asObject) {
      return rule;
    }
    rule = parseRRule(rule, timezone, allDay);
  }

  let until = rule.until;
  if (typeof until === 'string' && isDateOnlyString(until) !== allDay) {
    // A string of the other type than the start of the event: read it to write it with that type.
    until = isDateOnlyString(until)
      ? BaseTemporal.PlainDate.from(until)
      : toPlainDateTime(resolveEventTimestamp(until, timezone), timezone);
  }
  const ruleObject: SchedulerEventRecurrenceRule =
    until != null && typeof until !== 'string'
      ? { ...rule, until: untilToEventString(until, untilReference, timezone, allDay) }
      : (rule as SchedulerEventRecurrenceRule);
  if (asObject) {
    return ruleObject;
  }
  // `serializeRRule()` takes a processed rule.
  return serializeRRule(parseRRule(ruleObject, timezone, allDay), timezone);
}

export function isSameRRule(
  rruleA: SchedulerProcessedEventRecurrenceRule | undefined,
  rruleB: SchedulerProcessedEventRecurrenceRule | undefined,
): boolean {
  if (!rruleA && !rruleB) {
    return true;
  }
  if (!rruleA || !rruleB) {
    return false;
  }
  // The `until` of both rules are on the same wall clock: reading them in UTC compares their
  // wall-clock times.
  return serializeRRule(rruleA, 'UTC') === serializeRRule(rruleB, 'UTC');
}

/**
 * Sort the values provided to the BYDAY property of an RRULE by their order in the week.
 */
function sortByDayValues(temp: RecurringEventByDayValue[]): RecurringEventByDayValue[] {
  return temp
    .map((t) => tokenizeByDay(t))
    .sort(
      (a, b) =>
        NOT_LOCALIZED_WEEK_DAYS_INDEXES.get(a.code)! - NOT_LOCALIZED_WEEK_DAYS_INDEXES.get(b.code)!,
    )
    .map((t) => (t.ord != null ? (`${t.ord}${t.code}` as RecurringEventByDayValue) : t.code));
}
