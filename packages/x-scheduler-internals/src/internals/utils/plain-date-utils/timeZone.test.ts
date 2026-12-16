import { describe, it, expect } from 'vitest';
import { setSystemTimezone } from 'test/utils/scheduler';
import { isJSDOM } from 'test/utils/skipIf';
import { BaseTemporal } from '../base-temporal';
import {
  addDaysOnWallClock,
  addDuration,
  getDurationMinutes,
  getEndOfDayMs,
  getPlainDateRangeMs,
  getStartOfDayMs,
  getTimezoneId,
  toEpochMs,
  toLocalMs,
  toMsInDay,
  toPlainDateTime,
  toPlainDate,
} from './timeZone';

const HOUR = 3_600_000;

function epochMsOf(date: string, time: string, timezone: string) {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(
    toEpochMs(
      BaseTemporal.PlainDateTime.from({ year, month, day, hour: hours, minute: minutes }),
      timezone,
    ),
  ).toISOString();
}

describe('timeZone', () => {
  describe('getTimezoneId', () => {
    it('should return the identifier of a named timezone as is', () => {
      expect(getTimezoneId('Europe/Paris')).to.equal('Europe/Paris');
    });

    it.skipIf(!isJSDOM)('should read the default timezone as the timezone of the system', () => {
      setSystemTimezone('America/New_York');
      expect(getTimezoneId('default')).to.equal('America/New_York');
    });

    // `Intl` names none of these, or names them with the opposite offset (`+05:00` for `GMT+5`).
    // `Date` applies the same offset all year to them.
    it.skipIf(!isJSDOM).each([
      ['UTC+3', '-03:00'],
      ['UTC-5', '+05:00'],
      ['GMT+5', '-05:00'],
      ['Foo/Bar', '+00:00'],
      ['Etc/Unknown', '+00:00'],
    ])('should read the default timezone of TZ=%s as the offset Date applies, %s', (tz, id) => {
      setSystemTimezone(tz);
      expect(getTimezoneId('default')).to.equal(id);
      expect(toPlainDateTime(Date.UTC(2025, 6, 1, 12), id).toString()).to.equal(
        toPlainDateTime(Date.UTC(2025, 6, 1, 12), 'default').toString(),
      );
    });
  });

  describe('toLocalMs', () => {
    const getOffsetMs = (timezone: string, epochMs: number) =>
      toLocalMs(epochMs, timezone) - epochMs;

    it('should read IANA offsets, with and without DST', () => {
      expect(getOffsetMs('America/New_York', Date.UTC(2025, 0, 15))).to.equal(-5 * HOUR);
      expect(getOffsetMs('America/New_York', Date.UTC(2025, 6, 15))).to.equal(-4 * HOUR);
      expect(getOffsetMs('Asia/Kolkata', Date.UTC(2025, 0, 15))).to.equal(5.5 * HOUR);
      expect(getOffsetMs('Europe/London', Date.UTC(2025, 0, 15))).to.equal(0);
      expect(getOffsetMs('UTC', Date.UTC(2025, 0, 15))).to.equal(0);
    });

    // Browsers cannot change their timezone through process.env.TZ.
    it.skipIf(!isJSDOM)('should read the system offset for the default timezone', () => {
      setSystemTimezone('Australia/Lord_Howe');
      // +11:00 in DST, +10:30 otherwise.
      expect(getOffsetMs('default', Date.UTC(2025, 0, 15))).to.equal(11 * HOUR);
      expect(getOffsetMs('default', Date.UTC(2025, 6, 15))).to.equal(10.5 * HOUR);
    });
  });

  describe('toPlainDate and toMsInDay', () => {
    // Browsers cannot change their timezone through process.env.TZ.
    it.skipIf(!isJSDOM)(
      'should keep the seconds of a local mean time offset of the system timezone',
      () => {
        // Paris used +00:09:21 until 1911.
        setSystemTimezone('Europe/Paris');
        const epochMs = new Date(1890, 0, 1).getTime();
        expect(toPlainDate(epochMs, 'default').toString()).to.equal('1890-01-01');
        expect(toMsInDay(epochMs, 'default')).to.equal(0);

        // Years 0 to 99 aren't remapped to the 1900s.
        const year99 = new Date(1890, 0, 1);
        year99.setFullYear(99);
        expect(toPlainDate(year99.getTime(), 'default').toString()).to.equal('0099-01-01');
      },
    );

    it('should read the date and wall-clock time in the timezone', () => {
      const epochMs = Date.UTC(2025, 2, 3, 0, 30);
      expect(toPlainDate(epochMs, 'America/Los_Angeles').toString()).to.equal('2025-03-02');
      expect(toMsInDay(epochMs, 'America/Los_Angeles')).to.equal((16 * 60 + 30) * 60_000);
    });

    it('should read the date and wall-clock time of a day whose midnight a DST transition skips', () => {
      // America/Havana springs forward from 00:00 to 01:00 on March 8th, 2026.
      const epochMs = Date.UTC(2026, 2, 8, 5);
      expect(toPlainDate(epochMs, 'America/Havana').toString()).to.equal('2026-03-08');
      expect(toMsInDay(epochMs, 'America/Havana')).to.equal(HOUR);
    });
  });

  describe('toPlainDateTime', () => {
    it('should read the wall-clock time in the offset of the instant', () => {
      // 01:30:15.999Z is the second 02:30 of the night Paris falls back.
      expect(
        toPlainDateTime(Date.UTC(2026, 9, 25, 1, 30, 15, 999), 'Europe/Paris').toString(),
      ).to.equal('2026-10-25T02:30:15.999');
    });

    it('should read the wall-clock time in a timezone with a half-hour offset', () => {
      // Asia/Kolkata is at +05:30, which moves the instant to the next day.
      expect(
        toPlainDateTime(Date.UTC(2025, 0, 15, 18, 45, 10, 500), 'Asia/Kolkata').toString(),
      ).to.equal('2025-01-16T00:15:10.5');
    });
  });

  describe('toEpochMs', () => {
    it('should resolve a wall-clock time outside DST transitions', () => {
      expect(epochMsOf('2025-07-04', '09:00', 'America/New_York')).to.equal(
        '2025-07-04T13:00:00.000Z',
      );
    });

    it('should move a time skipped by a DST transition forward by the length of the gap', () => {
      expect(epochMsOf('2025-03-09', '02:30', 'America/New_York')).to.equal(
        '2025-03-09T07:30:00.000Z', // 03:30 EDT
      );
      // 30-minute gap
      expect(epochMsOf('2025-10-05', '02:15', 'Australia/Lord_Howe')).to.equal(
        '2025-10-04T15:45:00.000Z', // 02:45 +11:00
      );
      // Gap at midnight
      expect(epochMsOf('2026-03-08', '00:00', 'America/Havana')).to.equal(
        '2026-03-08T05:00:00.000Z', // 01:00 CDT
      );
    });

    it('should resolve a time repeated by a DST transition to its earlier instant', () => {
      expect(epochMsOf('2025-11-02', '01:30', 'America/New_York')).to.equal(
        '2025-11-02T05:30:00.000Z', // 01:30 EDT
      );
      expect(epochMsOf('2026-10-25', '02:30', 'Europe/Paris')).to.equal(
        '2026-10-25T00:30:00.000Z', // 02:30 CEST
      );
    });

    it('should resolve a wall-clock time with an offset between -01:00 and 00:00', () => {
      // Africa/Monrovia used -00:44:30 until 1972.
      expect(epochMsOf('1970-01-01', '00:00', 'Africa/Monrovia')).to.equal(
        '1970-01-01T00:44:30.000Z',
      );
      expect(epochMsOf('2026-01-01', '00:30', '-00:30')).to.equal('2026-01-01T01:00:00.000Z');
    });

    it('should round-trip with toPlainDateTime outside DST transitions', () => {
      const epochMs = Date.UTC(2025, 4, 20, 17, 45, 12, 345);
      for (const timezone of ['default', 'UTC', 'Europe/Paris', 'Asia/Kathmandu', 'Pacific/Apia']) {
        expect(toEpochMs(toPlainDateTime(epochMs, timezone), timezone)).to.equal(epochMs);
      }
    });
  });

  describe('getStartOfDayMs and getEndOfDayMs', () => {
    const bounds = (iso: string, timezone: string) => {
      const epochMs = new Date(iso).getTime();
      return [getStartOfDayMs(epochMs, timezone), getEndOfDayMs(epochMs, timezone)].map((ms) =>
        new Date(ms).toISOString(),
      );
    };

    it('should return the first and last instants of the day in the timezone', () => {
      expect(bounds('2025-07-04T02:00:00Z', 'America/New_York')).to.deep.equal([
        '2025-07-03T04:00:00.000Z',
        '2025-07-04T03:59:59.999Z',
      ]);
    });

    it('should start a day whose midnight a DST transition skips at the end of the gap', () => {
      // America/Havana springs forward from 00:00 to 01:00 on March 8th, 2026.
      expect(bounds('2026-03-08T12:00:00Z', 'America/Havana')[0]).to.equal(
        '2026-03-08T05:00:00.000Z', // 01:00 CDT
      );
    });

    it('should end a day whose last hour a DST transition repeats on the later 23:59:59.999', () => {
      // America/Santiago falls back from 00:00 -03:00 to 23:00 -04:00 on April 6th, 2024.
      expect(bounds('2024-04-06T12:00:00Z', 'America/Santiago')[1]).to.equal(
        '2024-04-07T03:59:59.999Z', // 23:59:59.999 -04:00
      );
      // Asia/Beirut falls back from 00:00 +03:00 to 23:00 +02:00 on October 26th, 2024.
      expect(bounds('2024-10-26T12:00:00Z', 'Asia/Beirut')[1]).to.equal(
        '2024-10-26T21:59:59.999Z', // 23:59:59.999 +02:00
      );
    });

    it('should end the day before a day the timezone skips when the skipped day starts', () => {
      // Pacific/Apia skipped December 30th, 2011, going from -10:00 to +14:00.
      expect(bounds('2011-12-29T12:00:00Z', 'Pacific/Apia')[1]).to.equal(
        '2011-12-30T09:59:59.999Z', // December 29th, 23:59:59.999 -10:00
      );
    });
  });

  describe('getPlainDateRangeMs', () => {
    const range = (first: string, last: string, timezone: string) => {
      const { start, end } = getPlainDateRangeMs(
        BaseTemporal.PlainDate.from(first),
        BaseTemporal.PlainDate.from(last),
        timezone,
      );
      return [start, end].map((ms) => new Date(ms).toISOString());
    };

    it('should return the first instant of the first day and the last instant of the last day', () => {
      expect(range('2025-07-01', '2025-07-07', 'America/New_York')).to.deep.equal([
        '2025-07-01T04:00:00.000Z',
        '2025-07-08T03:59:59.999Z',
      ]);
    });

    it('should cover a single day across a DST transition', () => {
      // Europe/Paris springs forward from 02:00 to 03:00 on March 29th, 2026: the day lasts 23 hours.
      const [start, end] = range('2026-03-29', '2026-03-29', 'Europe/Paris');
      expect([start, end]).to.deep.equal(['2026-03-28T23:00:00.000Z', '2026-03-29T21:59:59.999Z']);
      expect(Date.parse(end) - Date.parse(start) + 1).to.equal(23 * HOUR);
    });

    it('should start on a day whose midnight a DST transition skips at the end of the gap', () => {
      // America/Havana springs forward from 00:00 to 01:00 on March 8th, 2026.
      expect(range('2026-03-08', '2026-03-09', 'America/Havana')[0]).to.equal(
        '2026-03-08T05:00:00.000Z', // 01:00 CDT
      );
    });
  });

  describe('addDaysOnWallClock', () => {
    it('should return an instant in the second occurrence of a repeated time unchanged for 0 days', () => {
      // Europe/Paris falls back from 03:00 to 02:00 on October 25th, 2026.
      const secondOccurrence = Date.UTC(2026, 9, 25, 1, 30); // the second 02:30, CET
      expect(addDaysOnWallClock(secondOccurrence, 0, 'Europe/Paris')).to.equal(secondOccurrence);
    });
  });

  describe('addDuration', () => {
    it.each([
      [30, 'minute', '2026-06-10T09:30:00.000Z'],
      [2, 'hour', '2026-06-10T11:00:00.000Z'],
      [3, 'day', '2026-06-13T09:00:00.000Z'],
      [2, 'week', '2026-06-24T09:00:00.000Z'],
    ] as const)('should add %i %s', (amount, unit, expected) => {
      const start = Date.UTC(2026, 5, 10, 9);
      expect(new Date(addDuration(start, amount, unit, 'UTC')).toISOString()).to.equal(expected);
    });

    it('should keep the time of day when days cross a DST transition', () => {
      // Europe/Paris falls back from 03:00 to 02:00 on October 25th, 2026.
      const start = Date.UTC(2026, 9, 24, 7); // 09:00 CEST
      expect(new Date(addDuration(start, 2, 'day', 'Europe/Paris')).toISOString()).to.equal(
        '2026-10-26T08:00:00.000Z', // 09:00 CET
      );
      expect(new Date(addDuration(start, 1, 'week', 'Europe/Paris')).toISOString()).to.equal(
        '2026-10-31T08:00:00.000Z',
      );
    });

    it('should add hours as elapsed time across a DST transition', () => {
      const start = Date.UTC(2026, 9, 24, 7);
      expect(addDuration(start, 48, 'hour', 'Europe/Paris')).to.equal(start + 48 * HOUR);
    });
  });

  describe('getDurationMinutes', () => {
    it.each([
      [45, 'minute', 45],
      [2, 'hour', 120],
      [1, 'day', 1440],
      [1, 'week', 10080],
    ] as const)('should convert %i %s to minutes', (amount, unit, expected) => {
      expect(getDurationMinutes(amount, unit)).to.equal(expected);
    });
  });
});
