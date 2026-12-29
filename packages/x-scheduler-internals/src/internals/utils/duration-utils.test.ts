import { describe, it, expect } from 'vitest';
import {
  addDuration,
  getAllDayDurationBounds,
  getDurationDays,
  getDurationMinutes,
  isDurationUnit,
  resolveDuration,
} from './duration-utils';

const HOUR = 3_600_000;
const FALLBACK = { duration: 30, durationUnit: 'minute' } as const;

describe('duration-utils', () => {
  describe('isDurationUnit', () => {
    it.each(['minute', 'hour', 'day', 'week'])('should accept %s', (unit) => {
      expect(isDurationUnit(unit)).to.equal(true);
    });

    it.each(['hours', 'month', 'toString', '', undefined, null, 60])('should reject %s', (unit) => {
      expect(isDurationUnit(unit)).to.equal(false);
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

  describe('getDurationDays', () => {
    it.each([
      [3, 'day', 3],
      [2, 'week', 14],
      [90, 'minute', null],
      [48, 'hour', null],
      [1.5, 'day', null],
      [0, 'day', null],
      [-1, 'week', null],
    ] as const)('should convert %d %s to %s days', (amount, unit, expected) => {
      expect(getDurationDays(amount, unit)).to.equal(expected);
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

    it.each([
      ['a start that is not a number', NaN, 1],
      ['an amount that is not a number', 0, NaN],
      ['days past the range of Date', 0, 1e12],
    ])('should return NaN for %s', (_, epochMs, amount) => {
      expect(Number.isNaN(addDuration(epochMs, amount, 'day', 'Europe/Paris'))).to.equal(true);
      expect(Number.isNaN(addDuration(epochMs, amount, 'week', 'Europe/Paris'))).to.equal(true);
    });
  });

  describe('resolveDuration', () => {
    it('should return the duration with its unit', () => {
      expect(resolveDuration({ duration: 2, durationUnit: 'hour' }, FALLBACK)).to.deep.equal({
        duration: 2,
        durationUnit: 'hour',
      });
    });

    it('should read a duration without unit in minutes, whatever the unit of the fallback', () => {
      expect(resolveDuration({ duration: 90 }, { duration: 2, durationUnit: 'day' })).to.deep.equal(
        { duration: 90, durationUnit: 'minute' },
      );
    });

    it('should return the fallback when there is no duration', () => {
      expect(resolveDuration(undefined, FALLBACK)).to.equal(FALLBACK);
      expect(resolveDuration({ durationUnit: 'day' }, FALLBACK)).to.equal(FALLBACK);
    });

    it('should warn and return the fallback when the unit is unknown', () => {
      expect(() => {
        expect(resolveDuration({ duration: 2, durationUnit: 'hours' as any }, FALLBACK)).to.equal(
          FALLBACK,
        );
      }).toWarnDev('MUI X Scheduler: The duration unit "hours" is unknown');
    });
  });

  describe('getAllDayDurationBounds', () => {
    const boundsOf = (amount: number, unit: Parameters<typeof getAllDayDurationBounds>[2]) => {
      const { start, end } = getAllDayDurationBounds(Date.UTC(2025, 6, 3, 10), amount, unit, 'UTC');
      return [new Date(start).toISOString().slice(0, 10), new Date(end).toISOString().slice(0, 10)];
    };

    it.each([
      [2, 'day', '2025-07-05'],
      [1, 'week', '2025-07-10'],
      [90, 'minute', '2025-07-04'],
      [48, 'hour', '2025-07-04'],
      [1.5, 'day', '2025-07-04'],
    ] as const)(
      'should start on the day of the instant and end %d %s later on %s',
      (amount, unit, end) => {
        expect(boundsOf(amount, unit)).to.deep.equal(['2025-07-03', end]);
      },
    );

    it('should end at the start of a day when a DST transition skips the midnight of the first day', () => {
      // America/Santiago skips from 00:00 to 01:00 on September 7th, 2025.
      const { start, end } = getAllDayDurationBounds(
        Date.UTC(2025, 8, 7, 15),
        1,
        'day',
        'America/Santiago',
      );
      expect(new Date(start).toISOString()).to.equal('2025-09-07T04:00:00.000Z'); // 01:00
      expect(new Date(end).toISOString()).to.equal('2025-09-08T03:00:00.000Z'); // 00:00
    });
  });
});
