import { describe, it, expect } from 'vitest';
import { readAllDayBounds, readAllDayExDate } from './readAllDayDate';

describe('readAllDayBounds', () => {
  it('should read date-only bounds as plain dates', () => {
    const { start, end } = readAllDayBounds({ id: 'e', start: '2025-07-04', end: '2025-07-05' })!;
    expect(start).toEqualPlainDate('2025-07-04');
    expect(end).toEqualPlainDate('2025-07-05');
  });

  it.each([
    '2025-07-04T00:00:00',
    '2025-07-04T23:59:59',
    '2025-07-04T00:00:00Z',
    '2025-07-04T10:00:00+02:00',
    '2025-02-30',
    '07/04/2025',
  ])('should return null with an error for the start %s', (start) => {
    let bounds: ReturnType<typeof readAllDayBounds>;
    expect(() => {
      bounds = readAllDayBounds({ id: 'e', start, end: '2025-07-05' });
    }).toErrorDev(
      `MUI X Scheduler: The start "${start}" of the all-day event "e" is not an existing date in the YYYY-MM-DD format.`,
    );
    expect(bounds!).to.equal(null);
  });

  it.each(['2025-07-04', '2025-07-03'])(
    'should return null with an error for the end %s, which is not after the start',
    (end) => {
      let bounds: ReturnType<typeof readAllDayBounds>;
      expect(() => {
        bounds = readAllDayBounds({ id: 'e', start: '2025-07-04', end });
      }).toErrorDev(
        `MUI X Scheduler: The all-day event "e" ends on ${end}, which is not after its start 2025-07-04.`,
      );
      expect(bounds!).to.equal(null);
    },
  );

  it('should name the event and the bound in the error', () => {
    expect(() =>
      readAllDayBounds({ id: 'trip', start: '2025-07-04', end: '2025-07-05T00:00:00' }),
    ).toErrorDev('The end "2025-07-05T00:00:00" of the all-day event "trip"');
  });
});

describe('readAllDayExDate', () => {
  it('should read a date-only exception date as a plain date', () => {
    expect(readAllDayExDate('2025-07-11', 'e')).toEqualPlainDate('2025-07-11');
  });

  it('should return null with an error for an exception date with a time', () => {
    let exDate: ReturnType<typeof readAllDayExDate>;
    expect(() => {
      exDate = readAllDayExDate('2025-07-11T00:00:00Z', 'e');
    }).toErrorDev('The exception date "2025-07-11T00:00:00Z" of the all-day event "e"');
    expect(exDate!).to.equal(null);
  });
});
