import { describe, it, expect } from 'vitest';
import { createDate, setSystemTimezone } from 'test/utils/scheduler';
import { isJSDOM } from 'test/utils/skipIf';
import { isInstantString, parseWallTimeString, snapAllDayBounds } from './date';
import { getMinutesInDay } from './plainDate';
import { getTimezoneId, toPlainDate, toZonedDateTime } from './timeZone';

/**
 * The date and the minutes of the day of an instant in `timezone`, as the getters of `Date` read
 * them for the timezone of the system and `Intl.DateTimeFormat` for the others: the reference the
 * plain dates and the zoned date-times are checked against.
 */
function readReference(epochMs: number, timezone: string) {
  const date = new Date(epochMs);
  if (timezone === 'default') {
    return {
      key: [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((field, index) => String(field).padStart(index === 0 ? 4 : 2, '0'))
        .join('-'),
      minutesInDay: date.getHours() * 60 + date.getMinutes(),
    };
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)!.value;
  return {
    key: `${read('year')}-${read('month')}-${read('day')}`,
    minutesInDay: Number(read('hour')) * 60 + Number(read('minute')),
  };
}

describe('plain-date-utils/date', () => {
  it('should build the plain date of a value in a timezone', () => {
    // 2025-03-03T00:30Z is March 2nd in Los Angeles.
    const value = createDate('2025-03-03T00:30:00Z');
    const plainDate = toPlainDate(value.getTime(), 'America/Los_Angeles');
    expect(plainDate.toString()).to.equal('2025-03-02');
  });

  // The instants around DST transitions, the transitions at midnight and the day Apia skipped.
  const INSTANTS = [
    '2026-03-08T04:30:00Z',
    '2026-03-08T05:30:00Z',
    '2026-04-05T03:30:00Z',
    '2026-04-05T15:30:00Z',
    '2026-10-25T00:30:00Z',
    '2026-10-25T01:30:00Z',
    '2011-12-30T09:59:59Z',
    '2011-12-30T10:00:00Z',
  ];

  it('should build the date Intl reads in the timezone', () => {
    for (const timezone of [
      'UTC',
      'America/New_York',
      'America/Havana',
      'America/St_Johns',
      'America/Santiago',
      'Europe/Paris',
      'Asia/Kolkata',
      'Australia/Lord_Howe',
      'Pacific/Apia',
    ]) {
      for (const instant of INSTANTS) {
        const value = createDate(instant);
        expect(
          toPlainDate(value.getTime(), timezone).toString(),
          `${instant} in ${timezone}`,
        ).to.equal(readReference(value.getTime(), timezone).key);
      }
    }
  });

  // Browsers cannot change their timezone through process.env.TZ.
  it.skipIf(!isJSDOM)(
    'should build the date the getters of Date read in the timezone of the system',
    () => {
      setSystemTimezone('Australia/Lord_Howe');
      for (const instant of INSTANTS) {
        const value = createDate(instant);
        expect(toPlainDate(value.getTime(), 'default').toString(), instant).to.equal(
          readReference(value.getTime(), 'default').key,
        );
      }
    },
  );

  it.each(['default', 'UTC', 'America/New_York', 'Asia/Kolkata'])(
    'should read an instant in %s like the reference reads it',
    (timezone) => {
      const epochMs = Date.UTC(2025, 10, 2, 5, 30);
      const reference = readReference(epochMs, timezone);

      const value = toZonedDateTime(epochMs, timezone);
      expect(value.epochMilliseconds).to.equal(epochMs);
      expect(value.timeZoneId).to.equal(getTimezoneId(timezone));
      expect(value.toPlainDate().toString()).to.equal(reference.key);
      expect(getMinutesInDay(value)).to.equal(reference.minutesInDay);
    },
  );

  it('should tell apart the two instances of the hour that a DST transition repeats by their offset', () => {
    // New York repeats 01:00 to 02:00 on November 2nd, 2025: 05:30Z and 06:30Z are both 01:30.
    const first = toZonedDateTime(Date.UTC(2025, 10, 2, 5, 30), 'America/New_York');
    const second = toZonedDateTime(Date.UTC(2025, 10, 2, 6, 30), 'America/New_York');
    expect(first.toPlainDateTime().toString()).to.equal('2025-11-02T01:30:00');
    expect(second.toPlainDateTime().toString()).to.equal('2025-11-02T01:30:00');
    expect(first.offset).to.equal('-04:00');
    expect(second.offset).to.equal('-05:00');
  });

  it('should read an instant with an offset between -01:00 and 00:00', () => {
    // Africa/Monrovia used -00:44:30 until 1972: the epoch is 23:15:30 on December 31st, 1969.
    const value = toZonedDateTime(0, 'Africa/Monrovia');
    expect(value.toPlainDateTime().toString()).to.equal('1969-12-31T23:15:30');
    expect(value.offset).to.equal('-00:44:30');
  });

  // Browsers cannot change their timezone through process.env.TZ.
  it.skipIf(!isJSDOM).each(['America/New_York', 'Australia/Lord_Howe', 'Asia/Kolkata'])(
    'should read an instant like the getters of Date read it in the system timezone %s',
    (systemTimezone) => {
      setSystemTimezone(systemTimezone);
      // 01:30 in New York, on the day it falls back, and 16:30 in Lord Howe.
      const epochMs = Date.UTC(2025, 10, 2, 5, 30);
      const reference = readReference(epochMs, 'default');

      const value = toZonedDateTime(epochMs, 'default');
      // ICU names some timezones by an older alias, like `Asia/Calcutta` for `Asia/Kolkata`.
      expect(value.timeZoneId).to.equal(Intl.DateTimeFormat().resolvedOptions().timeZone);
      expect(value.toPlainDate().toString()).to.equal(reference.key);
      expect(getMinutesInDay(value)).to.equal(reference.minutesInDay);
    },
  );

  describe('isInstantString', () => {
    it.each([
      '2025-01-01T09:00:00Z',
      '2025-01-01T09:00:00-05:00',
      '2025-01-01T09:00:00-03:30',
      '2025-01-01T09:00:00+0200',
      '2025-01-01T09:00:00.000+01:00',
      '2025-01-01t09:00:00z',
      '2025-01-01T09:00T10:00+02:00',
    ])('should read %s as an instant', (value) => {
      expect(isInstantString(value)).to.equal(true);
    });

    it.each(['2025-01-01T09:00:00', '2025-01-01', '2025/01/01', '+02', '2025-01-01+02:00'])(
      'should read %s as a wall-clock time',
      (value) => {
        expect(isInstantString(value)).to.equal(false);
      },
    );

    it('should not read an offset after a line break as an instant', () => {
      expect(isInstantString('2025-01-01T09:00\n+02:00')).to.equal(false);
    });

    // The previous polynomial regex needed minutes for this input and hit the test timeout.
    it('should handle long inputs in linear time', () => {
      expect(isInstantString('t'.repeat(1_000_000))).to.equal(false);
    });
  });

  describe('parseWallTimeString', () => {
    const resolve = (value: string, timezone: string) => {
      const epochMs = parseWallTimeString(value, timezone);
      return epochMs === null ? null : new Date(epochMs).toISOString();
    };

    it('should read dates and times with or without seconds and milliseconds', () => {
      expect(resolve('2025-01-01', 'America/New_York')).to.equal('2025-01-01T05:00:00.000Z');
      expect(resolve('2025-01-01T09:30', 'America/New_York')).to.equal('2025-01-01T14:30:00.000Z');
      expect(resolve('2025-01-01T09:30:15.5', 'UTC')).to.equal('2025-01-01T09:30:15.500Z');
      expect(resolve('2025-01-01T09:30:00', 'Asia/Tokyo')).to.equal('2025-01-01T00:30:00.000Z');
    });

    it('should read the years and the months at midnight of their first day', () => {
      expect(resolve('2025-01', 'America/New_York')).to.equal('2025-01-01T05:00:00.000Z');
      expect(resolve('2025', 'America/New_York')).to.equal('2025-01-01T05:00:00.000Z');
      expect(resolve('2025-02T09:30', 'America/New_York')).to.equal('2025-02-01T14:30:00.000Z');
    });

    it('should move the dates and times above their range forward, like Date', () => {
      expect(resolve('2025-02-30T09:00', 'UTC')).to.equal('2025-03-02T09:00:00.000Z');
      expect(resolve('2025-01-01T24:00', 'UTC')).to.equal('2025-01-02T00:00:00.000Z');
    });

    it('should return null for other formats and for unknown timezones', () => {
      expect(resolve('2025-01-01T09:00:00+02:00', 'UTC')).to.equal(null);
      expect(resolve('2025-01-01 09:00', 'UTC')).to.equal(null);
      expect(resolve('20250101', 'UTC')).to.equal(null);
      expect(resolve('2025-01-01T09:00', 'Not/A_Timezone')).to.equal(null);
    });
  });

  describe('snapAllDayBounds', () => {
    const read = (bounds: { start: number; end: number }) => [
      new Date(bounds.start).toISOString(),
      new Date(bounds.end).toISOString(),
    ];

    it('should keep day-aligned exclusive bounds', () => {
      const start = Date.UTC(2025, 6, 4);
      const end = Date.UTC(2025, 6, 6);
      expect(snapAllDayBounds(start, end, 'UTC')).to.deep.equal({ start, end });
    });

    it('should floor the start and ceil the end to the next day', () => {
      expect(
        read(snapAllDayBounds(Date.UTC(2025, 6, 4, 10, 30), Date.UTC(2025, 6, 5, 18), 'UTC')),
      ).to.deep.equal(['2025-07-04T00:00:00.000Z', '2025-07-06T00:00:00.000Z']);
    });

    it('should give one day to an end on or before the start', () => {
      const start = Date.UTC(2025, 6, 4, 10);
      const oneDay = ['2025-07-04T00:00:00.000Z', '2025-07-05T00:00:00.000Z'];
      expect(read(snapAllDayBounds(start, Date.UTC(2025, 6, 4, 9), 'UTC'))).to.deep.equal(oneDay);
      expect(read(snapAllDayBounds(start, Date.UTC(2025, 6, 3, 12), 'UTC'))).to.deep.equal(oneDay);
    });

    it('should keep one day across a 23-hour day', () => {
      // Europe/Paris springs forward from 02:00 CET to 03:00 CEST on March 29th, 2026.
      const start = Date.UTC(2026, 2, 28, 23); // March 29th 00:00 CET
      const end = Date.UTC(2026, 2, 29, 21); // March 29th 23:00 CEST
      expect(read(snapAllDayBounds(start, end, 'Europe/Paris'))).to.deep.equal([
        '2026-03-28T23:00:00.000Z',
        '2026-03-29T22:00:00.000Z', // March 30th 00:00 CEST
      ]);
    });

    it('should end at the next midnight when a DST transition repeats the last hour', () => {
      // America/Santiago falls back from 00:00 -03:00 to 23:00 -04:00 on April 6th, 2024.
      const start = Date.UTC(2024, 3, 6, 3); // April 6th 00:00 -03:00
      const end = Date.UTC(2024, 3, 6, 15); // April 6th 12:00 -03:00
      expect(read(snapAllDayBounds(start, end, 'America/Santiago'))).to.deep.equal([
        '2024-04-06T03:00:00.000Z',
        '2024-04-07T04:00:00.000Z', // April 7th 00:00 -04:00
      ]);
    });

    it('should start at the first instant of a day without midnight', () => {
      // America/Havana springs forward at midnight on March 9th, 2025: that day starts at 01:00.
      const start = Date.UTC(2025, 2, 9, 16); // March 9th 12:00 -04:00
      const end = Date.UTC(2025, 2, 9, 17); // March 9th 13:00 -04:00
      expect(read(snapAllDayBounds(start, end, 'America/Havana'))).to.deep.equal([
        '2025-03-09T05:00:00.000Z', // March 9th 01:00 -04:00
        '2025-03-10T04:00:00.000Z', // March 10th 00:00 -04:00
      ]);
    });
  });
});
