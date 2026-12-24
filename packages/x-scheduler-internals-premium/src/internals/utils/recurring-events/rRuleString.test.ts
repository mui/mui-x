import type {
  RecurringEventByDayValue,
  SchedulerEventRecurrenceRule,
} from '@mui/x-scheduler-internals/models';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { clearWarningsCache } from '@mui/x-internals/warning';
import { isJSDOM } from 'test/utils/skipIf';
import { BaseTemporal, toEpochMs } from '@mui/x-scheduler-internals/internals';
import { getRRuleInModelShape, isSameRRule, parseRRule, serializeRRule } from './rRuleString';
import { RecurringSeries } from './RecurringSeries';

describe('recurring-events/rRuleString', () => {
  describe('parseRRuleString', () => {
    it('should return the same object if the input is already an object without until', () => {
      const input: SchedulerEventRecurrenceRule = { freq: 'DAILY', interval: 2 };
      const result = parseRRule(input, 'default');
      expect(result).to.deep.equal(input);
    });

    it('should resolve string until from object input', () => {
      const result = parseRRule({ freq: 'DAILY', until: '2025-03-15' }, 'UTC', true);
      expect(result.freq).to.equal('DAILY');
      expect(result.until).toEqualPlainDate('2025-03-15');
    });

    it('should parse a simple RRULE string into an object', () => {
      const result = parseRRule('FREQ=DAILY;INTERVAL=2;COUNT=5', 'default');
      expect(result).to.deep.equal({
        freq: 'DAILY',
        interval: 2,
        count: 5,
      });
    });

    it('should parse BYDAY correctly', () => {
      const result = parseRRule('FREQ=WEEKLY;BYDAY=MO,WE,FR', 'default');
      expect(result).to.deep.equal({
        freq: 'WEEKLY',
        byDay: ['MO', 'WE', 'FR'],
      });

      const resultWithOrdinals = parseRRule('FREQ=MONTHLY;BYDAY=-1FR', 'default');
      expect(resultWithOrdinals).to.deep.equal({
        freq: 'MONTHLY',
        byDay: ['-1FR'],
      });
    });

    it('should keep the plain BYDAY of a daily rule', () => {
      expect(parseRRule('FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR;COUNT=4', 'default')).to.deep.equal({
        freq: 'DAILY',
        byDay: ['MO', 'TU', 'WE', 'TH', 'FR'],
        count: 4,
      });
    });

    it.each<[string, string | SchedulerEventRecurrenceRule]>([
      ['an RRULE string', 'FREQ=DAILY;BYDAY=1MO,TU'],
      ['a rule object', { freq: 'DAILY', byDay: ['1MO', 'TU'] }],
    ])('should ignore the BYDAY of a daily rule with an ordinal, from %s', (_name, input) => {
      clearWarningsCache();
      let result: ReturnType<typeof parseRRule> | undefined;
      expect(() => {
        result = parseRRule(input, 'default');
      }).toWarnDev('only supports plain weekday codes');
      expect(result).to.deep.equal({ freq: 'DAILY' });
    });

    it.each<[string, SchedulerEventRecurrenceRule]>([
      ['after an ordinal', { freq: 'DAILY', byDay: ['1MO', 'XX' as RecurringEventByDayValue] }],
      ['before an ordinal', { freq: 'DAILY', byDay: ['XX' as RecurringEventByDayValue, '1MO'] }],
    ])('should throw on an invalid BYDAY value of a daily rule object, %s', (_name, input) => {
      expect(() => parseRRule(input, 'default')).to.throw();
    });

    it('should keep the other parts of a daily rule whose BYDAY is ignored', () => {
      clearWarningsCache();
      let result: ReturnType<typeof parseRRule> | undefined;
      expect(() => {
        result = parseRRule('FREQ=DAILY;INTERVAL=2;COUNT=5;BYDAY=2TU', 'default');
      }).toWarnDev('only supports plain weekday codes');
      expect(result).to.deep.equal({ freq: 'DAILY', interval: 2, count: 5 });
    });

    it('should throw for a daily rule object with an invalid BYDAY value', () => {
      expect(() => parseRRule({ freq: 'DAILY', byDay: ['XX' as any] }, 'default')).to.throw(
        'byDay',
      );
    });

    it('should not mutate a daily rule object whose BYDAY is ignored', () => {
      clearWarningsCache();
      const input: SchedulerEventRecurrenceRule = { freq: 'DAILY', byDay: ['-1FR'] };
      expect(() => parseRRule(input, 'default')).toWarnDev('only supports plain weekday codes');
      expect(input).to.deep.equal({ freq: 'DAILY', byDay: ['-1FR'] });
    });

    it('should parse BYMONTHDAY correctly', () => {
      const result = parseRRule('FREQ=WEEKLY;BYMONTHDAY=15, 28', 'default');
      expect(result).to.deep.equal({
        freq: 'WEEKLY',
        byMonthDay: [15, 28],
      });
    });

    it('should read a UNTIL ending in Z as a UTC instant, like the object input', () => {
      const fromString = parseRRule('FREQ=DAILY;UNTIL=20250315T000000Z', 'America/New_York');
      const fromObject = parseRRule(
        { freq: 'DAILY', until: '2025-03-15T00:00:00Z' },
        'America/New_York',
      );

      // The wall time of the instant in the timezone of the event: 00:00 UTC is 20:00 EDT.
      expect(fromString.until?.toString()).to.equal('2025-03-14T20:00:00');
      expect(fromObject.until?.toString()).to.equal('2025-03-14T20:00:00');
    });

    it('should read a UNTIL date as that day', () => {
      const result = parseRRule('FREQ=DAILY;UNTIL=20250315', 'America/New_York', true);
      expect(result.until).toEqualPlainDate('2025-03-15');
    });

    describe('UNTIL', () => {
      const getLastDay = (
        rrule: string | SchedulerEventRecurrenceRule,
        allDay: boolean,
        timezone = 'UTC',
      ) => {
        const series = new RecurringSeries({
          rule: parseRRule(rrule, timezone, allDay),
          start: toEpochMs(
            BaseTemporal.PlainDateTime.from(allDay ? '2025-07-01T00:00' : '2025-07-01T09:00'),
            timezone,
          ),
          timezone,
        });
        return series
          .getOccurrenceDays(
            BaseTemporal.PlainDate.from('2025-07-01'),
            BaseTemporal.PlainDate.from('2025-07-10'),
          )
          .at(-1)
          ?.toString();
      };

      it.each<[string, string | SchedulerEventRecurrenceRule, string]>([
        ['an instant after the occurrence', 'FREQ=DAILY;UNTIL=20250704T120000Z', '2025-07-04'],
        [
          'the start of the occurrence',
          { freq: 'DAILY', until: '2025-07-04T09:00:00Z' },
          '2025-07-04',
        ],
        [
          'an instant before the occurrence',
          { freq: 'DAILY', until: '2025-07-04T08:59:59Z' },
          '2025-07-03',
        ],
        ['a midnight instant', 'FREQ=DAILY;UNTIL=20250704T000000Z', '2025-07-03'],
        ['a midnight wall time', { freq: 'DAILY', until: '2025-07-04T00:00:00' }, '2025-07-03'],
      ])('should end a timed series on %s at the latest start it allows', (_, rrule, expected) => {
        expect(getLastDay(rrule, false)).to.equal(expected);
      });

      it.each<string | SchedulerEventRecurrenceRule>([
        { freq: 'DAILY', until: '2025-07-04' },
        'FREQ=DAILY;UNTIL=20250704',
      ])('should end an all-day series on the day of UNTIL %s', (rrule) => {
        expect(getLastDay(rrule, true)).to.equal('2025-07-04');
      });

      it.each<string | SchedulerEventRecurrenceRule>([
        'FREQ=DAILY;UNTIL=20250703T230000Z',
        { freq: 'DAILY', until: '2025-07-03T23:00:00Z' },
        { freq: 'DAILY', until: '2025-07-04T00:00:00' },
      ])(
        'should read the date-time until of an all-day series as its date in the timezone of the event, with a warning: %s',
        (rrule) => {
          clearWarningsCache();
          let result: ReturnType<typeof parseRRule> | undefined;
          // 23:00 UTC on July 3rd is July 4th in Tokyo.
          expect(() => {
            result = parseRRule(rrule, 'Asia/Tokyo', true);
          }).toWarnDev('of the recurrence rule of an all-day event is not a date.');
          expect(result!.until).toEqualPlainDate('2025-07-04');
        },
      );

      it('should read a date-time as a plain date-time for a timed series', () => {
        const fromDateTime = parseRRule('FREQ=DAILY;UNTIL=20250704T080000Z', 'Europe/Paris');
        expect(fromDateTime.until).to.be.instanceOf(BaseTemporal.PlainDateTime);
        expect(fromDateTime.until?.toString()).to.equal('2025-07-04T10:00:00');
      });

      it.each<string | SchedulerEventRecurrenceRule>([
        'FREQ=DAILY;UNTIL=20250704',
        { freq: 'DAILY', until: '2025-07-04' },
      ])(
        'should read the date until of a timed series as its whole day, with a warning: %s',
        (rrule) => {
          clearWarningsCache();
          let result: ReturnType<typeof parseRRule> | undefined;
          expect(() => {
            result = parseRRule(rrule, 'Europe/Paris');
          }).toWarnDev('of the recurrence rule of a timed event is not a date-time.');
          expect(result!.until).to.be.instanceOf(BaseTemporal.PlainDate);
          expect(result!.until?.toString()).to.equal('2025-07-04');
        },
      );
    });

    describe('with a host timezone that observes daylight saving time', () => {
      afterEach(() => {
        vi.unstubAllEnvs();
      });

      // `TZ` only changes the host timezone under Node.
      it.skipIf(!isJSDOM)(
        'should not let the host timezone shift a UNTIL in its daylight saving gap',
        () => {
          // 02:30 on March 9th 2025 does not exist in New York (clocks jump from 02:00 to 03:00).
          vi.stubEnv('TZ', 'America/New_York');

          const fromString = parseRRule('FREQ=DAILY;UNTIL=20250309T023000Z', 'America/Sao_Paulo');
          const fromObject = parseRRule(
            { freq: 'DAILY', until: '2025-03-09T02:30:00Z' },
            'America/Sao_Paulo',
          );

          // 02:30 UTC is 23:30 the day before in São Paulo.
          expect(fromString.until?.toString()).to.equal('2025-03-08T23:30:00');
          expect(fromObject.until?.toString()).to.equal('2025-03-08T23:30:00');
        },
      );
    });

    it('should sort BYDAY values in standard order regardless of input order', () => {
      const result = parseRRule('FREQ=WEEKLY;BYDAY=FR,MO,WE', 'default');
      expect(result.byDay).to.deep.equal(['MO', 'WE', 'FR']);
    });

    it('should sort BYMONTHDAY numerically', () => {
      const result = parseRRule('FREQ=MONTHLY;BYMONTHDAY=28,5,15', 'default');
      expect(result.byMonthDay).to.deep.equal([5, 15, 28]);
    });

    it('should throw when the input is empty', () => {
      expect(() => parseRRule('', 'default')).to.throw(
        'Scheduler: RRULE must include a FREQ property. The frequency (DAILY, WEEKLY, MONTHLY, or YEARLY) is required for recurrence rules. Add a FREQ property to the RRULE string.',
      );
    });

    it('should throw when the key or the value are empty', () => {
      expect(() => parseRRule('FREQ=DAILY;=2', 'default')).to.throw(
        'Scheduler: Invalid RRULE part "=2". Each RRULE part must be in the format "KEY=VALUE". Check the recurrence rule string format.',
      );
      expect(() => parseRRule('FREQ=DAILY;INTERVAL=', 'default')).to.throw(
        'Scheduler: Invalid RRULE part "INTERVAL=". Each RRULE part must be in the format "KEY=VALUE". Check the recurrence rule string format.',
      );
    });

    it('should throw when UNTIL is invalid', () => {
      expect(() => parseRRule('FREQ=DAILY;UNTIL=not-a-date', 'default')).to.throw(
        'Scheduler: Invalid UNTIL date "NOT-A-DATE". The recurrence rule cannot tell when the series ends. Use a date like 20250315 or a UTC date-time like 20250315T093000Z.',
      );
    });

    it('should read a UNTIL in a year below 100 as that year', () => {
      const result = parseRRule('FREQ=DAILY;UNTIL=00990315T000000Z', 'UTC');
      expect(result.until!.year).to.equal(99);
    });

    it('should throw when UNTIL is a date that does not exist', () => {
      for (const until of [
        '20250231T000000Z',
        '20251301T000000Z',
        '20250001T000000Z',
        '20250100T000000Z',
        '20250101T240000Z',
        '20250101T006000Z',
        '20250231',
        '2025031',
      ]) {
        expect(() => parseRRule(`FREQ=DAILY;UNTIL=${until}`, 'default')).to.throw(
          `Scheduler: Invalid UNTIL date "${until}".`,
        );
      }
    });

    it('should throw when FREQ is missing', () => {
      expect(() => parseRRule('INTERVAL=2', 'default')).to.throw(
        'Scheduler: RRULE must include a FREQ property. The frequency (DAILY, WEEKLY, MONTHLY, or YEARLY) is required for recurrence rules. Add a FREQ property to the RRULE string.',
      );
    });

    it('should throw when FREQ has an unsupported value', () => {
      expect(() => parseRRule('FREQ=HOURLY', 'default')).to.throw(
        'Scheduler: Invalid FREQ value "HOURLY". The frequency must be one of DAILY, WEEKLY, MONTHLY, or YEARLY. Provide a supported frequency value.',
      );
    });

    it('should throw when the object input has an unsupported freq value', () => {
      expect(() =>
        parseRRule({ freq: 'HOURLY' as SchedulerEventRecurrenceRule['freq'] }, 'default'),
      ).to.throw(
        'Scheduler: Invalid FREQ value "HOURLY". The frequency must be one of DAILY, WEEKLY, MONTHLY, or YEARLY. Provide a supported frequency value.',
      );
    });

    it('should reject a non-canonical object freq instead of normalizing it', () => {
      expect(() =>
        parseRRule({ freq: 'daily' as SchedulerEventRecurrenceRule['freq'] }, 'default'),
      ).to.throw(
        'Scheduler: Invalid FREQ value "daily". The frequency must be one of DAILY, WEEKLY, MONTHLY, or YEARLY. Provide a supported frequency value.',
      );
    });

    it('should throw a dedicated message when the object input has no freq value', () => {
      expect(() => parseRRule({} as SchedulerEventRecurrenceRule, 'default')).to.throw(
        'Scheduler: The recurrence rule must include a FREQ value. The frequency (DAILY, WEEKLY, MONTHLY, or YEARLY) is required for recurrence rules. Provide a freq value.',
      );
    });

    it('should throw when the object freq matches a prototype key', () => {
      expect(() =>
        parseRRule({ freq: 'toString' as SchedulerEventRecurrenceRule['freq'] }, 'default'),
      ).to.throw(
        'Scheduler: Invalid FREQ value "toString". The frequency must be one of DAILY, WEEKLY, MONTHLY, or YEARLY. Provide a supported frequency value.',
      );
    });

    it('should throw when the RRULE contains unsupported properties', () => {
      expect(() => parseRRule('FREQ=DAILY;FOO=bar', 'default')).to.throw(
        'Scheduler: Unsupported RRULE property "FOO". Supported properties are: FREQ, INTERVAL, BYDAY, BYMONTHDAY, BYMONTH, UNTIL, COUNT. Remove or replace the unsupported property.',
      );
    });

    it('should ignore BYHOUR, BYMINUTE and BYSECOND in the rule of an all-day series', () => {
      expect(
        parseRRule('FREQ=DAILY;BYHOUR=9;BYMINUTE=30;BYSECOND=0;COUNT=3', 'UTC', true),
      ).to.deep.equal({ freq: 'DAILY', count: 3 });
    });

    it('should throw on BYHOUR in the rule of a timed series', () => {
      expect(() => parseRRule('FREQ=DAILY;BYHOUR=9', 'UTC')).to.throw(
        /Unsupported RRULE property "BYHOUR"/,
      );
    });

    it('should throw for invalid INTERVAL value', () => {
      expect(() => parseRRule('FREQ=DAILY;INTERVAL=zero', 'default')).to.throw(
        'Scheduler: Invalid INTERVAL value "ZERO". INTERVAL must be a positive integer (1 or greater). Set it like `interval: 2` in a rule object, or `INTERVAL=2` in an RRULE string.',
      );
    });

    it.each(['0', '-1', '+2', '1.5', '2.0', '1e1', '0x2', '1e999', '9'.repeat(22)])(
      'should throw for the INTERVAL "%s", which is not a positive integer',
      (value) => {
        expect(() => parseRRule(`FREQ=DAILY;INTERVAL=${value}`, 'default')).to.throw(
          `Scheduler: Invalid INTERVAL value "${value.toUpperCase()}".`,
        );
      },
    );

    it('should throw for invalid BYMONTHDAY values', () => {
      expect(() => parseRRule('FREQ=MONTHLY;BYMONTHDAY=0,50', 'default')).to.throw(
        'Scheduler: Invalid BYMONTHDAY values "0,50". BYMONTHDAY values must be integers between 1 and 31. Provide valid day of month values.',
      );
      expect(() => parseRRule('FREQ=MONTHLY;BYMONTHDAY=1.5', 'default')).to.throw(
        'Scheduler: Invalid BYMONTHDAY values "1.5".',
      );
    });

    it.each(['+2', '1e1', '0x2', '2.0'])(
      'should throw for the BYMONTHDAY "%s", which is not made of digits only',
      (value) => {
        expect(() => parseRRule(`FREQ=MONTHLY;BYMONTHDAY=${value}`, 'default')).to.throw(
          `Scheduler: Invalid BYMONTHDAY values "${value.toUpperCase()}".`,
        );
      },
    );

    it('should throw for byMonthDay values of a rule object that are not integers between 1 and 31', () => {
      for (const byMonthDay of [[-1], [0], [1.5], [32], [1, NaN]]) {
        expect(() => parseRRule({ freq: 'MONTHLY', byMonthDay }, 'default')).to.throw(
          `Scheduler: Invalid BYMONTHDAY values "${byMonthDay.join(',')}". BYMONTHDAY values must be integers between 1 and 31.`,
        );
      }
    });

    it('should throw for invalid BYMONTH values', () => {
      expect(() => parseRRule('FREQ=YEARLY;BYMONTH=0,13', 'default')).to.throw(
        'Scheduler: Invalid BYMONTH values "0,13". BYMONTH values must be integers between 1 and 12. Provide valid month values.',
      );
    });

    it('should throw for invalid COUNT value', () => {
      expect(() => parseRRule('FREQ=DAILY;COUNT=-2', 'default')).to.throw(
        'Scheduler: Invalid COUNT value "-2". COUNT must be a positive integer (1 or greater). Set it like `count: 2` in a rule object, or `COUNT=2` in an RRULE string.',
      );
    });

    it.each(['0', '+2', '1.5', '2.0', '1e1', '0x2', '1e999', '9'.repeat(22)])(
      'should throw for the COUNT "%s", which is not a positive integer',
      (value) => {
        expect(() => parseRRule(`FREQ=DAILY;COUNT=${value}`, 'default')).to.throw(
          `Scheduler: Invalid COUNT value "${value.toUpperCase()}".`,
        );
      },
    );

    describe('rules whose occurrences cannot be computed', () => {
      it.each([
        [
          'COUNT and UNTIL',
          'FREQ=DAILY;COUNT=3;UNTIL=20250315T000000Z',
          { freq: 'DAILY', count: 3, until: '2025-03-15T00:00:00Z' },
          /both count and until/,
        ],
        [
          'ordinal BYDAY in a weekly rule',
          'FREQ=WEEKLY;BYDAY=1MO',
          { freq: 'WEEKLY', byDay: ['1MO'] },
          /without ordinals/,
        ],
        [
          'BYDAY and BYMONTHDAY in a monthly rule',
          'FREQ=MONTHLY;BYDAY=2TU;BYMONTHDAY=10',
          { freq: 'MONTHLY', byDay: ['2TU'], byMonthDay: [10] },
          /both byDay and byMonthDay/,
        ],
        [
          'several BYDAY values in a monthly rule',
          'FREQ=MONTHLY;BYDAY=2TU,-1FR',
          { freq: 'MONTHLY', byDay: ['2TU', '-1FR'] },
          /single element with an ordinal/,
        ],
        [
          'several BYMONTHDAY values in a monthly rule with COUNT',
          'FREQ=MONTHLY;BYMONTHDAY=1,15;COUNT=5',
          { freq: 'MONTHLY', byMonthDay: [1, 15], count: 5 },
          /single byMonthDay value/,
        ],
        [
          'BYMONTH in a yearly rule',
          'FREQ=YEARLY;BYMONTH=6',
          { freq: 'YEARLY', byMonth: [6] },
          /Yearly recurrences only support/,
        ],
      ] as const)(
        'should throw for %s, from a string or an object',
        (_name, string, object, message) => {
          expect(() => parseRRule(string, 'default')).to.throw(message);
          expect(() => parseRRule(object as SchedulerEventRecurrenceRule, 'default')).to.throw(
            message,
          );
        },
      );
    });

    it.each([0, -1, 1.5, 1e21, NaN, Infinity])(
      'should throw for a rule object whose interval is %s',
      (interval) => {
        expect(() => parseRRule({ freq: 'DAILY', interval }, 'default')).to.throw(
          `Scheduler: Invalid INTERVAL value "${interval}". INTERVAL must be a positive integer (1 or greater).`,
        );
      },
    );

    it.each([0, -1, 1.5, 1e21, NaN, Infinity])(
      'should throw for a rule object whose count is %s',
      (count) => {
        expect(() => parseRRule({ freq: 'DAILY', count }, 'default')).to.throw(
          `Scheduler: Invalid COUNT value "${count}". COUNT must be a positive integer (1 or greater).`,
        );
      },
    );

    it('should trim whitespace and handle lowercase properties', () => {
      const result = parseRRule('  freq=weekly ; byday= mo, tu  ; interval= 3 ', 'default');
      expect(result).to.deep.equal({
        freq: 'WEEKLY',
        byDay: ['MO', 'TU'],
        interval: 3,
      });
    });
  });

  describe('serializeRRule', () => {
    it('should serialize a simple DAILY rule', () => {
      const rule = { freq: 'DAILY' as const };
      const result = serializeRRule(rule, 'UTC');
      expect(result).to.equal('FREQ=DAILY');
    });

    it('should include INTERVAL only when different from 1', () => {
      const ruleWithInterval1 = { freq: 'DAILY' as const, interval: 1 };
      const resultWithoutInterval = serializeRRule(ruleWithInterval1, 'UTC');
      expect(resultWithoutInterval).to.equal('FREQ=DAILY');

      const ruleWithInterval2 = { freq: 'DAILY' as const, interval: 2 };
      const resultWithInterval = serializeRRule(ruleWithInterval2, 'UTC');
      expect(resultWithInterval).to.equal('FREQ=DAILY;INTERVAL=2');
    });

    it('should serialize BYDAY correctly', () => {
      const rule = {
        freq: 'WEEKLY' as const,
        byDay: ['MO', 'WE', 'FR'] as RecurringEventByDayValue[],
      };
      const result = serializeRRule(rule, 'UTC');
      expect(result).to.equal('FREQ=WEEKLY;BYDAY=MO,WE,FR');
    });

    it('should serialize BYMONTHDAY correctly', () => {
      const rule = { freq: 'MONTHLY' as const, byMonthDay: [5, 15, 28] };
      const result = serializeRRule(rule, 'UTC');
      expect(result).to.equal('FREQ=MONTHLY;BYMONTHDAY=5,15,28');
    });

    it('should serialize BYMONTH correctly', () => {
      const rule = { freq: 'YEARLY' as const, byMonth: [1, 6, 12] };
      const result = serializeRRule(rule, 'UTC');
      expect(result).to.equal('FREQ=YEARLY;BYMONTH=1,6,12');
    });

    it('should serialize COUNT correctly', () => {
      const rule = { freq: 'DAILY' as const, count: 5 };
      const result = serializeRRule(rule, 'UTC');
      expect(result).to.equal('FREQ=DAILY;COUNT=5');
    });

    it('should serialize UNTIL as a date', () => {
      const rule = { freq: 'DAILY' as const, until: BaseTemporal.PlainDate.from('2025-03-15') };
      const result = serializeRRule(rule, 'UTC');
      expect(result).to.equal('FREQ=DAILY;UNTIL=20250315');
    });

    it('should serialize a timed UNTIL as a UTC date-time', () => {
      const rule = {
        freq: 'DAILY' as const,
        until: BaseTemporal.PlainDateTime.from('2025-03-15T10:30'),
      };
      expect(serializeRRule(rule, 'Europe/Paris')).to.equal('FREQ=DAILY;UNTIL=20250315T093000Z');
    });

    it.each([
      // 01:30 happens twice on November 7th, 2027 in New York.
      { until: '2027-11-07T01:30', expected: '20271107T063000Z' },
      { until: '2027-11-07T00:30', expected: '20271107T043000Z' },
      { until: '2027-11-07T03:00', expected: '20271107T080000Z' },
    ])(
      'should serialize the timed UNTIL $until of a day with a repeated hour as its last instant',
      ({ until, expected }) => {
        const rule = { freq: 'DAILY' as const, until: BaseTemporal.PlainDateTime.from(until) };
        expect(serializeRRule(rule, 'America/New_York')).to.equal(`FREQ=DAILY;UNTIL=${expected}`);
      },
    );

    it('should combine multiple properties correctly', () => {
      const until = BaseTemporal.PlainDate.from('2025-03-15');
      const rule = {
        freq: 'WEEKLY' as const,
        interval: 2,
        byDay: ['MO', 'FR'] as RecurringEventByDayValue[],
        until,
      };

      const result = serializeRRule(rule, 'UTC');
      expect(result).to.equal('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR;UNTIL=20250315');
    });

    it('should handle empty BYDAY, BYMONTHDAY AND BYMONTHgracefully', () => {
      const ruleWithEmptyByDay = { freq: 'WEEKLY' as const, byDay: [] };
      const resultWithoutByDay = serializeRRule(ruleWithEmptyByDay, 'UTC');
      expect(resultWithoutByDay).to.equal('FREQ=WEEKLY');

      const ruleWithEmptyByMonthDay = { freq: 'MONTHLY' as const, byMonthDay: [] };
      const resultWithoutByMonthDay = serializeRRule(ruleWithEmptyByMonthDay, 'UTC');
      expect(resultWithoutByMonthDay).to.equal('FREQ=MONTHLY');

      const ruleWithEmptyByMonth = { freq: 'YEARLY' as const, byMonth: [] };
      const resultWithoutByMonth = serializeRRule(ruleWithEmptyByMonth, 'UTC');
      expect(resultWithoutByMonth).to.equal('FREQ=YEARLY');
    });

    it('should serialize BYDAY values in correct order regardless of input order', () => {
      const rule = {
        freq: 'WEEKLY' as const,
        byDay: ['FR', 'MO', 'WE'] as RecurringEventByDayValue[],
      };
      const result = serializeRRule(rule, 'UTC');
      expect(result).to.equal('FREQ=WEEKLY;BYDAY=MO,WE,FR');
    });

    it('should serialize BYDAY with ordinals in correct order', () => {
      const rule = {
        freq: 'MONTHLY' as const,
        byDay: ['2TU', '-1FR', '1MO'] as RecurringEventByDayValue[],
      };
      const result = serializeRRule(rule, 'UTC');
      expect(result).to.equal('FREQ=MONTHLY;BYDAY=1MO,2TU,-1FR');
    });

    it('should serialize BYMONTHDAY and BYMONTH sorted numerically', () => {
      const rule = { freq: 'YEARLY' as const, byMonthDay: [28, 5, 15], byMonth: [12, 1, 6] };
      const result = serializeRRule(rule, 'UTC');
      expect(result).to.equal('FREQ=YEARLY;BYMONTHDAY=5,15,28;BYMONTH=1,6,12');
    });

    it.each([
      { allDay: true, until: '20250315' },
      { allDay: false, until: '20250315T093000Z' },
    ])('should round-trip UNTIL=$until for allDay=$allDay', ({ allDay, until }) => {
      const input = `FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR;UNTIL=${until}`;
      const parsed = parseRRule(input, 'America/New_York', allDay);
      const serialized = serializeRRule(parsed, 'America/New_York');
      expect(serialized).to.equal(input);
    });

    it('should round-trip even if BYDAY order differs in input', () => {
      const input = 'FREQ=WEEKLY;BYDAY=FR,MO,WE';
      const parsed = parseRRule(input, 'default');
      const serialized = serializeRRule(parsed, 'UTC');
      expect(serialized).to.equal('FREQ=WEEKLY;BYDAY=MO,WE,FR');
    });
  });

  describe('getRRuleInModelShape', () => {
    const timed = { untilReference: '2027-01-05T08:00:00Z', timezone: 'UTC', allDay: false };
    const allDay = { untilReference: '2027-01-05', timezone: 'UTC', allDay: true };
    const march2nd = BaseTemporal.PlainDate.from('2027-03-02');

    it('should write an invalid rule as it is', () => {
      const rule: SchedulerEventRecurrenceRule = { freq: 'DAILY', interval: 0 };
      expect(getRRuleInModelShape(rule, { ...timed, asObject: false })).to.equal(rule);
      expect(getRRuleInModelShape('FREQ=DAILY;INTERVAL=0', { ...timed, asObject: true })).to.equal(
        'FREQ=DAILY;INTERVAL=0',
      );
    });

    it('should return a string as it is when the model has a string', () => {
      const rrule = 'freq=daily;interval=1';
      expect(getRRuleInModelShape(rrule, { ...timed, asObject: false })).to.equal(rrule);
    });

    it('should return a string as an object when the model has an object', () => {
      expect(
        getRRuleInModelShape('FREQ=DAILY;UNTIL=20270302T100000Z', { ...timed, asObject: true }),
      ).to.deep.equal({ freq: 'DAILY', until: '2027-03-02T10:00:00.000Z' });
    });

    it('should write a date until as the end of its day on a timed event', () => {
      const rule = { freq: 'DAILY' as const, until: march2nd };
      expect(getRRuleInModelShape(rule, { ...timed, asObject: false })).to.equal(
        'FREQ=DAILY;UNTIL=20270302T235959Z',
      );
      expect(getRRuleInModelShape(rule, { ...timed, asObject: true })).to.deep.equal({
        freq: 'DAILY',
        until: '2027-03-02T23:59:59.999Z',
      });
    });

    it('should write a date until as a date on an all-day event', () => {
      const rule = { freq: 'DAILY' as const, until: march2nd };
      expect(getRRuleInModelShape(rule, { ...allDay, asObject: false })).to.equal(
        'FREQ=DAILY;UNTIL=20270302',
      );
      expect(getRRuleInModelShape(rule, { ...allDay, asObject: true })).to.deep.equal({
        freq: 'DAILY',
        until: '2027-03-02',
      });
    });

    it('should write a date string until as the end of its day on a timed event', () => {
      const rule = { freq: 'DAILY' as const, until: '2027-03-02' };
      expect(getRRuleInModelShape(rule, { ...timed, asObject: false })).to.equal(
        'FREQ=DAILY;UNTIL=20270302T235959Z',
      );
    });

    it('should keep a string until of the type of the start as it is', () => {
      const rule = { freq: 'DAILY' as const, until: '2027-03-02T10:00:00+01:00' };
      expect(getRRuleInModelShape(rule, { ...timed, asObject: true })).to.equal(rule);
    });
  });

  describe('isSameRRule', () => {
    const date = BaseTemporal.PlainDate.from('2025-07-04');

    it('should compare the UNTIL of both rules', () => {
      const dateTime = BaseTemporal.PlainDateTime.from('2025-07-04T09:00');
      expect(isSameRRule({ freq: 'DAILY', until: date }, { freq: 'DAILY', until: date })).to.equal(
        true,
      );
      expect(
        isSameRRule(
          { freq: 'DAILY', until: dateTime },
          { freq: 'DAILY', until: BaseTemporal.PlainDateTime.from('2025-07-04T09:00') },
        ),
      ).to.equal(true);
      expect(
        isSameRRule(
          { freq: 'DAILY', until: dateTime },
          { freq: 'DAILY', until: dateTime.with({ hour: 10 }) },
        ),
      ).to.equal(false);
    });

    it('should tell a whole day from its midnight', () => {
      expect(
        isSameRRule(
          { freq: 'DAILY', until: date },
          { freq: 'DAILY', until: date.toPlainDateTime() },
        ),
      ).to.equal(false);
    });
  });
});
