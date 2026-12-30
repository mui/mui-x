import {
  addDays,
  addMonths,
  addYears,
  createDate,
  EventBuilder,
  setSystemTimezone,
} from 'test/utils/scheduler';
import { beforeEach, describe, it, expect } from 'vitest';
import { isJSDOM } from 'test/utils/skipIf';
import type {
  RecurringEventWeekDayCode,
  SchedulerEventOccurrence,
} from '@mui/x-scheduler-internals/models';
import {
  BaseTemporal,
  toEpochMs,
  toZonedDateTime,
  toPlainDate,
  toPlainDateTime,
} from '@mui/x-scheduler-internals/internals';
import { getRecurringEventOccurrencesForVisibleDays } from './getRecurringEventOccurrencesForVisibleDays';
import { getPlainDateWeekDayCode } from './internal-utils';

// The date and the wall-clock time of an instant in `timezone`, as `YYYY-MM-DD HH:mm`.
function formatWallClock(epochMs: number, timezone: string): string {
  return toPlainDateTime(epochMs, timezone).toString().slice(0, 16).replace('T', ' ');
}

// From the first instant of the day `visibleStart` falls on in `timezone` to the last instant of
// the day `visibleDays` days later.
function getWholeDaysRange(visibleStart: string, visibleDays: number, timezone: string) {
  const firstDay = toPlainDate(Date.parse(visibleStart), timezone);
  return {
    start: toEpochMs(firstDay, timezone),
    end: toEpochMs(firstDay.add({ days: visibleDays + 1 }), timezone) - 1,
  };
}

// The date of the start of a timed occurrence in the timezone of its event, as `YYYY-MM-DD`.
function getDataKey(occurrence: SchedulerEventOccurrence): string {
  return toPlainDate(occurrence.start.epochMilliseconds, occurrence.timezone).toString();
}

// The date of the start of an occurrence in the display timezone, as `YYYY-MM-DD`.
function getDisplayKey(occurrence: SchedulerEventOccurrence): string {
  return occurrence.start.toPlainDate().toString();
}

// The first instant of a date in `timezone`.
function startOfDate(date: string, timezone: string): number {
  return toEpochMs(BaseTemporal.PlainDate.from(date), timezone);
}

describe('recurring-events/getRecurringEventOccurrencesForVisibleDays', () => {
  describe('getRecurringEventOccurrencesForVisibleDays', () => {
    it('generates daily timed occurrences within visible range preserving duration', () => {
      const visibleStart = createDate('2025-01-10T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-01-10T09:00:00Z', 90)
        .rrule({ freq: 'DAILY', interval: 1 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 5).getTime() - 1,
        'default',
      );
      expect(result).to.have.length(5);
      for (let i = 0; i < result.length; i += 1) {
        const occ = result[i];
        expect(occ.start.toPlainDate().toString()).to.equal(
          toPlainDate(addDays(visibleStart, i).getTime(), 'default').toString(),
        );
        expect((occ.end.epochMilliseconds - occ.start.epochMilliseconds) / 60_000).to.equal(90);
        expect(occ.key).to.equal(`${event.id}::${occ.start.toPlainDate().toString()}`);
      }
    });

    it('includes last day defined by "until" but excludes the following day', () => {
      const visibleStart = createDate('2025-01-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-01-01T09:00:00Z')
        .rrule({ freq: 'DAILY', interval: 1, until: '2025-01-05T23:59:59Z' })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 9).getTime(),
        'default',
      );
      // Jan 1..5 inclusive
      expect(result.map((o) => o.start.day)).to.deep.equal([1, 2, 3, 4, 5]);
    });

    it('respects "count" end rule (count=3 gives 3 occurrences)', () => {
      const visibleStart = createDate('2025-01-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-01-01T09:00:00Z')
        .rrule({ freq: 'DAILY', interval: 1, count: 3 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 6).getTime(),
        'default',
      );
      expect(result).to.have.length(3);
      expect(result.map((o) => o.start.day)).to.deep.equal([1, 2, 3]);
    });

    it('applies weekly interval > 1 (e.g. every 2 weeks)', () => {
      const visibleStart = createDate('2025-01-03T09:00:00Z'); // Friday
      const event = EventBuilder.new()
        .singleDay('2025-01-03T09:00:00Z')
        .rrule({ freq: 'WEEKLY', interval: 2 }) // byDay omitted -> defaults to start weekday
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 29).getTime(),
        'default',
      );
      // Expect Fridays at week 0, 2 and 4
      const dates = result.map((o) => o.start.day);
      expect(dates).to.deep.equal([3, 17, 31]);
    });

    it('generates monthly byMonthDay occurrences only on matching day and within visible range', () => {
      const visibleStart = createDate('2025-01-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-01-01T00:00:00Z')
        .rrule({
          freq: 'MONTHLY',
          interval: 1,
          byMonthDay: [10],
        })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 119).getTime(),
        'default',
      );
      const daysOfMonth = result.map((o) => o.start.day);
      expect(daysOfMonth).to.deep.equal([10, 10, 10, 10]);
    });

    it('generates yearly occurrences with interval', () => {
      const visibleStart = createDate('2025-01-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-07-20T09:00:00Z')
        .rrule({ freq: 'YEARLY', interval: 2 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addYears(visibleStart, 5).getTime(),
        'default',
      );
      const years = result.map((o) => o.start.year);
      expect(years).to.deep.equal([2025, 2027, 2029]);
    });

    it('creates all-day multi-day occurrence spanning into visible range even if start precedes first visible day', () => {
      // Visible: Jan 05-09
      const visibleStart = createDate('2025-01-05T00:00:00Z');
      // All-day multi-day spanning Jan 03-06
      const event = EventBuilder.new()
        .span('2025-01-03', '2025-01-07', { allDay: true })
        .rrule({ freq: 'DAILY', interval: 7 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 4).getTime(),
        'default',
      );
      expect(result).to.have.length(1);
      expect(result[0].start.day).to.equal(3);
      expect(result[0].end.day).to.equal(7);
    });

    it.each(['Asia/Tokyo', 'America/New_York'])(
      'should expand an all-day series on the same days displayed in %s',
      (displayTimezone) => {
        const event = EventBuilder.new()
          .span('2025-07-04', '2025-07-07', { allDay: true })
          .rrule({ freq: 'DAILY' })
          .withDisplayTimezone(displayTimezone)
          .toProcessed();
        const day = startOfDate('2025-07-04', displayTimezone);

        const result = getRecurringEventOccurrencesForVisibleDays(event, day, day, displayTimezone);

        expect(result).to.have.length(1);
        expect(result[0].key).to.equal(`${event.id}::2025-07-04`);
        expect(result[0].start.toPlainDateTime().toString()).to.equal('2025-07-04T00:00:00');
        expect(result[0].end.toPlainDateTime().toString()).to.equal('2025-07-07T00:00:00');
        expect(result[0].start.epochMilliseconds).to.equal(day);
      },
    );

    it('should keep whole days across a DST transition of the display timezone', () => {
      // Europe/Paris springs forward on March 29th, 2026: two days from March 28th last 47 hours.
      const event = EventBuilder.new()
        .span('2026-03-01', '2026-03-03', { allDay: true })
        .rrule({ freq: 'DAILY' })
        .withDisplayTimezone('Europe/Paris')
        .toProcessed();
      const day = startOfDate('2026-03-28', 'Europe/Paris');

      const result = getRecurringEventOccurrencesForVisibleDays(event, day, day, 'Europe/Paris');

      const occurrence = result.find((o) => o.key === `${event.id}::2026-03-28`)!;
      expect(occurrence.start.toPlainDateTime().toString()).to.equal('2026-03-28T00:00:00');
      expect(occurrence.end.toPlainDateTime().toString()).to.equal('2026-03-30T00:00:00');
      expect(new Date(occurrence.end.epochMilliseconds).toISOString()).to.equal(
        '2026-03-29T22:00:00.000Z',
      );
    });

    it('should keep whole days of a weekly all-day series across a DST transition of the display timezone', () => {
      // America/New_York springs forward on March 9th, 2025: the day lasts 23 hours.
      const event = EventBuilder.new()
        .span('2025-03-02', '2025-03-03', { allDay: true })
        .rrule({ freq: 'WEEKLY' })
        .withDisplayTimezone('America/New_York')
        .toProcessed();
      const day = startOfDate('2025-03-09', 'America/New_York');

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        day,
        day,
        'America/New_York',
      );

      const occurrence = result.find((o) => o.key === `${event.id}::2025-03-09`)!;
      expect(occurrence.start.toPlainDateTime().toString()).to.equal('2025-03-09T00:00:00');
      expect(occurrence.end.toPlainDateTime().toString()).to.equal('2025-03-10T00:00:00');
      expect(occurrence.end.epochMilliseconds - occurrence.start.epochMilliseconds).to.equal(
        23 * 60 * 60 * 1000,
      );
    });

    // December 30th, 2011 does not exist in Pacific/Apia; it was a Friday.
    it.each(['UTC', 'Pacific/Apia'])(
      'should count the same dates of an all-day series displayed in %s',
      (timezone) => {
        const event = EventBuilder.new()
          .span('2011-12-28', '2011-12-29', { allDay: true })
          .rrule({ freq: 'DAILY', count: 4 })
          .withDisplayTimezone(timezone)
          .toProcessed();

        const result = getRecurringEventOccurrencesForVisibleDays(
          event,
          startOfDate('2011-12-28', timezone),
          startOfDate('2012-01-02', timezone),
          timezone,
        );

        expect(result.map((occurrence) => occurrence.key)).to.deep.equal(
          ['2011-12-28', '2011-12-29', '2011-12-30', '2011-12-31'].map(
            (date) => `${event.id}::${date}`,
          ),
        );
      },
    );

    it('should give no time to the occurrence on the day the display timezone skips, like a single all-day event', () => {
      const event = EventBuilder.new()
        .span('2011-12-28', '2011-12-29', { allDay: true })
        .rrule({ freq: 'DAILY', count: 4 })
        .withDisplayTimezone('Pacific/Apia')
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        startOfDate('2011-12-28', 'Pacific/Apia'),
        startOfDate('2012-01-02', 'Pacific/Apia'),
        'Pacific/Apia',
      );

      const occurrence = result.find((o) => o.key === `${event.id}::2011-12-30`)!;
      expect(occurrence.start.epochMilliseconds).to.equal(occurrence.end.epochMilliseconds);
    });

    it('should show the days that exist of an all-day occurrence starting on the day the display timezone skips', () => {
      // Two days every Friday: the one of December 30th only shows on the 31st.
      const event = EventBuilder.new()
        .span('2011-12-23', '2011-12-25', { allDay: true })
        .rrule({ freq: 'WEEKLY' })
        .withDisplayTimezone('Pacific/Apia')
        .toProcessed();
      const day = startOfDate('2011-12-31', 'Pacific/Apia');

      const result = getRecurringEventOccurrencesForVisibleDays(event, day, day, 'Pacific/Apia');

      expect(result.map((occurrence) => occurrence.key)).to.deep.equal([`${event.id}::2011-12-30`]);
      expect(result[0].start.toPlainDateTime().toString()).to.equal('2011-12-31T00:00:00');
      expect(result[0].end.toPlainDateTime().toString()).to.equal('2012-01-01T00:00:00');
    });

    it('should repeat a weekly all-day series from its first date when the display timezone skips it', () => {
      const event = EventBuilder.new()
        .span('2011-12-30', '2011-12-31', { allDay: true })
        .rrule({ freq: 'WEEKLY' })
        .withDisplayTimezone('Pacific/Apia')
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        startOfDate('2012-01-02', 'Pacific/Apia'),
        startOfDate('2012-01-08', 'Pacific/Apia'),
        'Pacific/Apia',
      );

      expect(result.map((occurrence) => occurrence.key)).to.deep.equal([`${event.id}::2012-01-06`]);
    });

    it('does not generate occurrences earlier than DTSTART within the first week even if byDay spans the week', () => {
      // Take the full week (Mon–Sun) and set DTSTART on Wednesday
      const visibleStart = createDate('2025-01-05T00:00:00Z');

      // DTSTART on Wednesday of that same week
      const event = EventBuilder.new()
        .singleDay('2025-01-08T00:00:00Z')
        .rrule({ freq: 'WEEKLY', interval: 1, byDay: ['MO', 'TU', 'WE', 'TH', 'FR'] })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 7).getTime(),
        'default',
      );
      const dows = result.map((o) => getPlainDateWeekDayCode(o.start.toPlainDate()));

      // Only WE, TH, FR in the first week
      expect(dows).to.deep.equal(['WE', 'TH', 'FR']);
    });

    it('returns empty array when no dates match recurrence in visible window', () => {
      const visibleStart = createDate('2025-02-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-01-10T09:00:00Z')
        .rrule({
          freq: 'MONTHLY',
          interval: 1,
          byMonthDay: [10],
          until: '2025-01-31T23:59:59Z',
        })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 28).getTime(),
        'default',
      );
      expect(result).to.have.length(0);
    });
  });

  describe('range edges and hidden days', () => {
    // From Monday, January 6th, 2025 to Friday, January 17th, 2025, with the weekend hidden.
    const twoWeeksStart = Date.parse('2025-01-06T00:00:00Z');
    const twoWeeksEnd = Date.parse('2025-01-18T00:00:00Z') - 1;
    const weekdayRanges = [
      { start: twoWeeksStart, end: Date.parse('2025-01-11T00:00:00Z') - 1 },
      { start: Date.parse('2025-01-13T00:00:00Z'), end: twoWeeksEnd },
    ];

    function getStartDates(occurrences: SchedulerEventOccurrence[]) {
      return occurrences.map((o) => toPlainDate(o.start.epochMilliseconds, 'UTC').toString());
    }

    function buildUtcEvent() {
      return EventBuilder.new().withDataTimezone('UTC').withDisplayTimezone('UTC');
    }

    it('should leave out the occurrences that end before the range or start after it', () => {
      const event = buildUtcEvent()
        .singleDay('2025-01-06T09:00:00')
        .rrule({ freq: 'DAILY' })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        Date.parse('2025-01-06T10:30:00Z'),
        Date.parse('2025-01-08T08:00:00Z'),
        'UTC',
      );

      expect(getStartDates(result)).to.deep.equal(['2025-01-07']);
    });

    it.each([false, true])(
      'should leave out the occurrences that only cover hidden days (allDay: %s)',
      (allDay) => {
        const builder = buildUtcEvent();
        if (allDay) {
          builder.span('2025-01-06', '2025-01-07', { allDay: true });
        } else {
          builder.singleDay('2025-01-06T09:00:00');
        }
        const event = builder.rrule({ freq: 'DAILY' }).toProcessed();

        const result = getRecurringEventOccurrencesForVisibleDays(
          event,
          twoWeeksStart,
          twoWeeksEnd,
          'UTC',
          weekdayRanges,
        );

        expect(getStartDates(result)).to.deep.equal([
          '2025-01-06',
          '2025-01-07',
          '2025-01-08',
          '2025-01-09',
          '2025-01-10',
          '2025-01-13',
          '2025-01-14',
          '2025-01-15',
          '2025-01-16',
          '2025-01-17',
        ]);
      },
    );

    it.each([
      {
        start: '2025-01-04T20:00:00',
        end: '2025-01-06T10:00:00',
        allDay: false,
        expected: ['2025-01-04', '2025-01-11'],
      },
      {
        start: '2025-01-04',
        end: '2025-01-07',
        allDay: true,
        expected: ['2025-01-04', '2025-01-11'],
      },
      { start: '2025-01-04', end: '2025-01-06', allDay: true, expected: [] },
    ])(
      'should keep a hidden-day occurrence only if it covers a visible day ($start to $end)',
      ({ start, end, allDay, expected }) => {
        const event = buildUtcEvent()
          .span(start, end, { allDay })
          .rrule({ freq: 'WEEKLY' })
          .toProcessed();

        const result = getRecurringEventOccurrencesForVisibleDays(
          event,
          twoWeeksStart,
          twoWeeksEnd,
          'UTC',
          weekdayRanges,
        );

        expect(getStartDates(result)).to.deep.equal(expected);
      },
    );
  });

  describe('daily frequency', () => {
    it('should skip the days outside BYDAY without counting them toward COUNT', () => {
      const visibleStart = createDate('2026-03-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2026-03-06T09:00:00Z') // Friday
        .rrule({ freq: 'DAILY', byDay: ['MO', 'TU', 'WE', 'TH', 'FR'], count: 4 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 30).getTime(),
        'default',
      );

      expect(result.map((occurrence) => occurrence.start.day)).to.deep.equal([6, 9, 10, 11]);
    });

    it('does not generate occurrences before series start', () => {
      const visibleStart = createDate('2025-01-05T00:00:00Z'); // before event start
      const event = EventBuilder.new()
        .singleDay('2025-01-10T09:00:00Z')
        .rrule({ freq: 'DAILY', interval: 1 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 11).getTime() - 1,
        'default',
      );
      // Should only have occurrences from Jan 10 onwards (6 days: 10,11,12,13,14,15)
      expect(result).to.have.length(6);
      expect(result[0].start.day).to.equal(10);
    });

    it('respects interval > 1 (every 2 days)', () => {
      const visibleStart = createDate('2025-01-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-01-01T00:00:00Z')
        .rrule({ freq: 'DAILY', interval: 2 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 6).getTime(),
        'default',
      );
      // Days: 1, 3, 5, 7 => 4 occurrences
      expect(result.map((o) => o.start.day)).to.deep.equal([1, 3, 5, 7]);
    });

    it('should round a fractional COUNT up', () => {
      const event = EventBuilder.new()
        .singleDay('2025-01-01T09:00:00Z')
        .rrule({ freq: 'DAILY', count: 1.5 })
        .toProcessed();
      const expand = (start: string, end: string) =>
        getRecurringEventOccurrencesForVisibleDays(
          event,
          Date.parse(start),
          Date.parse(end),
          'default',
        ).map((o) => o.start.day);

      expect(expand('2025-01-01T00:00:00Z', '2025-01-31T00:00:00Z')).to.deep.equal([1, 2]);
      expect(expand('2025-01-03T00:00:00Z', '2025-01-05T00:00:00Z')).to.deep.equal([]);
    });
  });

  describe('weekly frequency', () => {
    it('generates occurrences only on weekdays specified in byDay', () => {
      const visibleStart = createDate('2025-01-06T00:00:00Z'); // Monday
      const event = EventBuilder.new()
        .singleDay('2025-01-06T00:00:00Z')
        .rrule({ freq: 'WEEKLY', interval: 1, byDay: ['MO', 'WE', 'FR'] })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 6).getTime(), // Mon-Sun
        'default',
      );
      const dows = result.map((o) => getPlainDateWeekDayCode(o.start.toPlainDate()));
      expect(dows).to.deep.equal(['MO', 'WE', 'FR']);
    });

    it('does not generate occurrences when weekday is not in byDay', () => {
      const visibleStart = createDate('2025-01-06T00:00:00Z'); // Monday
      const event = EventBuilder.new()
        .singleDay('2025-01-06T00:00:00Z')
        .rrule({ freq: 'WEEKLY', interval: 1, byDay: ['TU', 'TH'] }) // Tue, Thu only
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 6).getTime(),
        'default',
      );
      const dows = result.map((o) => getPlainDateWeekDayCode(o.start.toPlainDate()));
      // Monday is DTSTART but not in byDay, so Tue(7) and Thu(9) are generated
      expect(dows).to.deep.equal(['TU', 'TH']);
    });

    it('defaults to DTSTART weekday when byDay is omitted', () => {
      const visibleStart = createDate('2025-01-10T00:00:00Z'); // Friday
      const event = EventBuilder.new()
        .singleDay('2025-01-10T00:00:00Z')
        .rrule({ freq: 'WEEKLY', interval: 1 }) // no byDay
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 14).getTime(),
        'default',
      );
      // Should only generate Fridays: Jan 10, 17, 24
      const dows = result.map((o) => getPlainDateWeekDayCode(o.start.toPlainDate()));
      expect(dows).to.deep.equal(['FR', 'FR', 'FR']);
    });

    it('does not go backwards when BYDAY includes SU + another day with enUS week start and COUNT', () => {
      // DTSTART: Sunday Mar 2, 2025
      const visibleStart = createDate('2025-03-01T00:00:00Z');
      const visibleEnd = addDays(visibleStart, 20);

      const event = EventBuilder.new()
        .singleDay('2025-03-02T09:00:00Z')
        .rrule({ freq: 'WEEKLY', byDay: ['TU', 'SU'], count: 5 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        visibleEnd.getTime(),
        'default',
      );

      // Expected occurrences in chronological order:
      // SU 2, TU 4, SU 9, TU 11, SU 16
      const days = result.map((o) => o.start.toPlainDate().toString());
      expect(days).to.deep.equal([
        '2025-03-02',
        '2025-03-04',
        '2025-03-09',
        '2025-03-11',
        '2025-03-16',
      ]);

      // And ensure they are strictly increasing (no backwards/duplicates)
      for (let i = 1; i < result.length; i += 1) {
        expect(result[i].start.epochMilliseconds).to.be.greaterThan(
          result[i - 1].start.epochMilliseconds,
        );
      }
    });
  });

  describe('monthly frequency - byMonthDay', () => {
    it('respects interval > 1 (every 2 months)', () => {
      const visibleStart = createDate('2025-01-10T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-01-10T00:00:00Z')
        .rrule({ freq: 'MONTHLY', interval: 2, byMonthDay: [10] })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addMonths(visibleStart, 6).getTime(),
        'default',
      );
      // Jan, Mar, May, Jul => 4 occurrences
      const months = result.map((o) => o.start.month);
      expect(months).to.deep.equal([1, 3, 5, 7]);
    });

    it('falls back to DTSTART day-of-month when byMonthDay is omitted', () => {
      const visibleStart = createDate('2025-03-15T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-03-15T00:00:00Z')
        .rrule({ freq: 'MONTHLY', interval: 1 }) // no byMonthDay
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addMonths(visibleStart, 3).getTime(),
        'default',
      );
      // Should generate on the 15th: Mar, Apr, May, Jun
      const days = result.map((o) => o.start.day);
      expect(days).to.deep.equal([15, 15, 15, 15]);
    });

    it('skips months where the day does not exist (e.g., 31st)', () => {
      const visibleStart = createDate('2025-01-31T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-01-31T00:00:00Z')
        .rrule({ freq: 'MONTHLY', interval: 1, byMonthDay: [31] })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addMonths(visibleStart, 5).getTime(),
        'default',
      );
      // Jan(31), Feb(skip), Mar(31), Apr(skip), May(31), Jun(skip)
      const months = result.map((o) => o.start.month);
      expect(months).to.deep.equal([1, 3, 5]); // Jan, Mar, May
    });
  });

  describe('monthly frequency - byDay ordinals', () => {
    it('generates the 2nd Tuesday of each month (2TU)', () => {
      const visibleStart = createDate('2025-07-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-07-01T00:00:00Z')
        .rrule({ freq: 'MONTHLY', interval: 1, byDay: ['2TU'] })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addMonths(visibleStart, 4).getTime(), // Jul, Aug, Sep, Oct
        'default',
      );
      // Jul 8, Aug 12, Sep 9, Oct 14
      const dates = result.map((o) => o.start.day);
      expect(dates).to.deep.equal([8, 12, 9, 14]);
    });

    it('generates the 2nd last Wednesday of each month (-2WE)', () => {
      const visibleStart = createDate('2025-07-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-07-01T00:00:00Z')
        .rrule({ freq: 'MONTHLY', interval: 1, byDay: ['-2WE'] })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addMonths(visibleStart, 3).getTime(), // Jul, Aug, Sep
        'default',
      );
      // July: Wednesdays are 2,9,16,23,30 → 2nd last is 23
      // Aug: Wednesdays are 6,13,20,27 → 2nd last is 20
      // Sep: Wednesdays are 3,10,17,24 → 2nd last is 17
      const dates = result.map((o) => o.start.day);
      expect(dates).to.deep.equal([23, 20, 17]);
    });

    it('respects interval > 1 with byDay ordinals (every 2 months)', () => {
      const visibleStart = createDate('2025-07-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-07-01T00:00:00Z')
        .rrule({ freq: 'MONTHLY', interval: 2, byDay: ['1FR'] })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addMonths(visibleStart, 5).getTime(),
        'default',
      );
      // Jul 4, Sep 5, Nov 7 (every 2 months)
      const dates = result.map((o) => o.start.day);
      expect(dates).to.deep.equal([4, 5, 7]);
    });

    it('does not generate ordinal occurrence that falls before DTSTART within the same month', () => {
      // DTSTART: July 20. 2nd Tuesday in July is July 8 (before DTSTART)
      const visibleStart = createDate('2025-07-01T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-07-20T09:00:00Z')
        .rrule({ freq: 'MONTHLY', interval: 1, byDay: ['2TU'] })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addMonths(visibleStart, 3).getTime(), // Jul, Aug, Sep
        'default',
      );
      // July 8 is skipped (before DTSTART), Aug 12, Sep 9
      const dates = result.map((o) => o.start.day);
      expect(dates).to.deep.equal([12, 9]);
    });
  });

  describe('yearly frequency', () => {
    it('generates occurrences only on the same month/day as DTSTART', () => {
      const visibleStart = createDate('2025-07-20T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2025-07-20T00:00:00Z')
        .rrule({ freq: 'YEARLY', interval: 1 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addYears(visibleStart, 3).getTime(),
        'default',
      );
      // Jul 20 each year: 2025, 2026, 2027, 2028
      const years = result.map((o) => o.start.year);
      const months = result.map((o) => o.start.month);
      const days = result.map((o) => o.start.day);
      expect(years).to.deep.equal([2025, 2026, 2027, 2028]);
      expect(months).to.deep.equal([7, 7, 7, 7]); // July
      expect(days).to.deep.equal([20, 20, 20, 20]);
    });

    it('skips non-leap years for Feb 29 start', () => {
      const visibleStart = createDate('2024-02-29T00:00:00Z');
      const event = EventBuilder.new()
        .singleDay('2024-02-29T00:00:00Z')
        .rrule({ freq: 'YEARLY', interval: 1 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addYears(visibleStart, 8).getTime(),
        'default',
      );
      // Only leap years: 2024, 2028, 2032
      const years = result.map((o) => o.start.year);
      expect(years).to.deep.equal([2024, 2028, 2032]);
    });

    it('finds yearly Feb-29 occurrence spanning the century non-leap year 2100 (8 consecutive non-leap years)', () => {
      // 2096 is a leap year. The following years 2097–2103 are NOT leap years:
      // 2100 is a century year not divisible by 400, so it is NOT a leap year.
      // This creates 8 consecutive non-leap years (2097–2103), with 2104 being the next leap year.
      const event = EventBuilder.new()
        .singleDay('2096-02-29T09:00:00Z')
        .rrule({ freq: 'YEARLY', interval: 1 })
        .toProcessed();

      const visibleStart = createDate('2097-01-01T00:00:00Z');
      const visibleEnd = createDate('2105-01-01T00:00:00Z');

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        visibleEnd.getTime(),
        'default',
      );

      // The only Feb 29 in [2097, 2105) is 2104 (leap year)
      const years = result.map((o) => o.start.year);
      expect(years).to.deep.equal([2104]);
    });

    it.each([
      { freq: 'YEARLY', interval: 10_000, count: 1 },
      { freq: 'YEARLY', interval: 300_000 },
      { freq: 'DAILY', interval: 200_000_000 },
    ] as const)(
      'should only return DTSTART when the next occurrence of %j is after the last supported day',
      (rule) => {
        const event = EventBuilder.new()
          .withDataTimezone('America/New_York')
          .singleDay('2024-01-01T09:00:00')
          .rrule(rule)
          .toProcessed();
        const expand = (start: string, end: string) =>
          getRecurringEventOccurrencesForVisibleDays(
            event,
            createDate(start, 'America/New_York').getTime(),
            createDate(end, 'America/New_York').getTime(),
            'America/New_York',
          ).map(getDataKey);

        expect(expand('2024-01-01T00:00:00', '2024-01-31T23:59:59')).to.deep.equal(['2024-01-01']);
        expect(expand('2025-01-01T00:00:00', '2025-01-31T23:59:59')).to.deep.equal([]);
      },
    );
  });

  describe('timezone handling', () => {
    it('converts recurring occurrences from the data timezone into the display timezone before grouping', () => {
      // DTSTART in New York
      // 2024-01-10 23:00 NY = 2024-01-11 04:00 UTC
      // Display timezone = Europe/Madrid (UTC+1 in January)
      // → final rendering = 2024-01-11 05:00 → should fall on day 11, 12 and 13.

      const event = EventBuilder.new()
        .singleDay('2024-01-10T23:00:00Z')
        .withDataTimezone('America/New_York')
        .withDisplayTimezone('Europe/Madrid')
        .rrule({ freq: 'DAILY' })
        .toProcessed();

      const visibleStart = createDate('2024-01-10T00:00:00Z');
      const visibleEnd = addDays(visibleStart, 3);

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        visibleEnd.getTime(),
        'Europe/Madrid',
      );

      // Should appear only on the 11th, 12th and 13th in Europe/Madrid
      const days = result.map((o) =>
        String(toPlainDate(o.start.epochMilliseconds, 'Europe/Madrid').day),
      );
      expect(days).to.deep.equal(['11', '12', '13']);
    });

    it('keeps each recurrence tied to the event’s original local day even when display timezone conversion crosses midnight', () => {
      // Event at 00:30 in Tokyo (UTC+9)
      // In Madrid this becomes 16:30 of the previous day.
      // Recurrence must still belong to the original day (Tokyo's day), not Madrid's previous day.

      const event = EventBuilder.new()
        // 2025-01-10 00:30 JST → 2025-01-09T15:30:00Z
        .singleDay('2025-01-09T15:30:00Z', 30)
        .withDataTimezone('Asia/Tokyo')
        .withDisplayTimezone('Europe/Madrid')
        .rrule({ freq: 'DAILY' })
        .toProcessed();

      const visibleStart = createDate('2025-01-09T00:00:00Z');
      const visibleEnd = addDays(visibleStart, 3);

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        visibleEnd.getTime(),
        'Europe/Madrid',
      );

      // Only three occurrences, still belonging to Jan 10
      expect(result).to.have.length(3);
      // Check local day in the data timezone (Tokyo)
      expect(toPlainDate(result[0].start.epochMilliseconds, 'Asia/Tokyo').day).to.equal(10);
    });

    it('preserves multi-day duration when converting occurrences to the display timezone', () => {
      // 48-hour event starting in Los Angeles
      // LA UTC−8 → Madrid UTC+1 → +9 hours
      // Duration must remain exactly 48h after expanding + converting.

      const event = EventBuilder.new()
        .span('2025-03-01T08:00:00Z', '2025-03-03T08:00:00Z') // 48h
        .withDataTimezone('America/Los_Angeles')
        .withDisplayTimezone('Europe/Madrid')
        .rrule({ freq: 'DAILY' })
        .toProcessed();

      const visibleStart = createDate('2025-03-01T00:00:00Z');
      const visibleEnd = addDays(visibleStart, 4);

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        visibleEnd.getTime(),
        'Europe/Madrid',
      );

      result.forEach((occ) => {
        expect(
          occ.start.epochMilliseconds >= visibleStart.getTime() &&
            occ.start.epochMilliseconds <= visibleEnd.getTime(),
        ).to.equal(true);
      });
      // Duration must remain exactly 48h
      result.forEach((occ) => {
        const hours = (occ.end.epochMilliseconds - occ.start.epochMilliseconds) / 3_600_000;
        expect(hours).to.equal(48);
      });
    });

    it('weekly BYDAY + COUNT stays correct when data tz day differs from display tz day', () => {
      // Pick a time that is Sunday in LA but Monday in Paris:
      // 2025-03-03T00:30Z = 2025-03-02 16:30 in America/Los_Angeles (Sunday)
      //                 = 2025-03-03 01:30 in Europe/Paris (Monday)
      const event = EventBuilder.new()
        .singleDay('2025-03-03T00:30:00Z', 60)
        .withDataTimezone('America/Los_Angeles')
        .withDisplayTimezone('Europe/Paris')
        .rrule({ freq: 'WEEKLY', byDay: ['SU', 'TU'], count: 5 })
        .toProcessed();

      const visibleStart = createDate('2025-03-01T00:00:00Z');
      const visibleEnd = addDays(visibleStart, 25);

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        visibleEnd.getTime(),
        'Europe/Paris',
      );

      // In data tz (LA): SU Mar2, TU Mar4, SU Mar9, TU Mar11, SU Mar16
      // In display tz (Paris): MO Mar3, WE Mar5, MO Mar10, WE Mar12, MO Mar17
      const displayDays = result.map((o) => o.start.toPlainDate().toString());

      expect(displayDays).to.deep.equal([
        '2025-03-03',
        '2025-03-05',
        '2025-03-10',
        '2025-03-12',
        '2025-03-17',
      ]);

      // Sanity: COUNT respected
      expect(result).to.have.length(5);
    });

    it('should exclude an instant-string exDate on its data-timezone day', () => {
      // July 12th 03:00Z is July 11th 23:00 in New York: the exDate excludes the
      // data-timezone day, not the UTC one.
      const event = EventBuilder.new()
        .withDataTimezone('America/New_York')
        .singleDay('2025-07-04T13:00:00Z')
        .exDates(['2025-07-12T03:00:00Z'])
        .rrule({ freq: 'WEEKLY', byDay: ['FR'] })
        .toProcessed();

      const visibleStart = createDate('2025-07-04T00:00:00Z');
      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 15).getTime(),
        'default',
      );

      expect(result.map(getDataKey)).to.deep.equal(['2025-07-04', '2025-07-18']);
    });

    it('should exclude a date from the displayed days of an all-day series', () => {
      // A daily series of two days displayed in Tokyo, with July 10th excluded: only the
      // occurrence of July 9th reaches July 10th.
      const event = EventBuilder.new()
        .span('2025-07-04', '2025-07-06', { allDay: true })
        .exDates(['2025-07-10'])
        .rrule({ freq: 'DAILY' })
        .withDisplayTimezone('Asia/Tokyo')
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        startOfDate('2025-07-10', 'Asia/Tokyo'),
        startOfDate('2025-07-11', 'Asia/Tokyo') - 1,
        'Asia/Tokyo',
      );

      expect(result.map(getDisplayKey)).to.deep.equal(['2025-07-09']);
    });

    it('should exclude an instant-string exDate across the DST fall-back on its data-timezone day', () => {
      // Nov 3rd 04:30Z is Nov 2nd 23:30 in New York — EST, after the fall-back.
      const event = EventBuilder.new()
        .withDataTimezone('America/New_York')
        .singleDay('2025-10-26T13:00:00Z')
        .exDates(['2025-11-03T04:30:00Z'])
        .rrule({ freq: 'WEEKLY', byDay: ['SU'] })
        .toProcessed();

      const visibleStart = createDate('2025-10-26T00:00:00Z');
      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 15).getTime(),
        'default',
      );

      expect(result.map(getDataKey)).to.deep.equal(['2025-10-26', '2025-11-09']);
    });

    it.each([
      { until: '2025-01-05T05:00:00Z', includesLastDay: false },
      { until: '2025-01-05T14:00:00Z', includesLastDay: true },
    ])('should respect the UNTIL cutoff $until of a timed series', ({ until, includesLastDay }) => {
      // Jan 5th 05:00Z is midnight in New York, before the timed occurrence at 09:00.
      const event = EventBuilder.new()
        .withDataTimezone('America/New_York')
        .singleDay('2025-01-01T14:00:00Z')
        .rrule({ freq: 'DAILY', interval: 1, until })
        .toProcessed();

      const visibleStart = createDate('2025-01-01T00:00:00Z');
      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        visibleStart.getTime(),
        addDays(visibleStart, 9).getTime(),
        'default',
      );

      expect(result.map(getDataKey)).to.deep.equal([
        '2025-01-01',
        '2025-01-02',
        '2025-01-03',
        '2025-01-04',
        ...(includesLastDay ? ['2025-01-05'] : []),
      ]);
    });

    it.each(['Asia/Tokyo', 'America/New_York'])(
      'should end an all-day series on its until date displayed in %s',
      (timezone) => {
        const event = EventBuilder.new()
          .span('2025-01-01', '2025-01-02', { allDay: true })
          .rrule({ freq: 'DAILY', until: '2025-01-05' })
          .withDisplayTimezone(timezone)
          .toProcessed();

        const result = getRecurringEventOccurrencesForVisibleDays(
          event,
          startOfDate('2025-01-01', timezone),
          startOfDate('2025-01-10', timezone),
          timezone,
        );

        expect(result.map(getDisplayKey)).to.deep.equal([
          '2025-01-01',
          '2025-01-02',
          '2025-01-03',
          '2025-01-04',
          '2025-01-05',
        ]);
      },
    );
  });

  it('should keep expanding a monthly rule whose next matching month is decades away', () => {
    // February has a 5th Tuesday in 2000, 2028 and 2056.
    const event = EventBuilder.new()
      .withDataTimezone('UTC')
      .singleDay('2000-02-29T09:00:00')
      .rrule({ freq: 'MONTHLY', interval: 12, byDay: ['5TU'] })
      .toProcessed();

    const result = getRecurringEventOccurrencesForVisibleDays(
      event,
      Date.parse('2000-01-01T00:00:00Z'),
      Date.parse('2060-12-31T00:00:00Z'),
      'UTC',
    );

    expect(result.map(getDataKey)).to.deep.equal(['2000-02-29', '2028-02-29', '2056-02-29']);
  });

  describe('days skipped by the timezone', () => {
    // Pacific/Apia skipped December 30th, 2011 when it moved across the date line.
    function expandDailyInApia(
      start: string,
      count: number | undefined,
      visibleStart: string,
      byDay?: RecurringEventWeekDayCode[],
    ) {
      const event = EventBuilder.new()
        .withDataTimezone('Pacific/Apia')
        .singleDay(start)
        .rrule({ freq: 'DAILY', count, byDay })
        .toProcessed();
      // The 8 days from the one `visibleStart` falls on in Apia.
      const { start: rangeStart, end: rangeEnd } = getWholeDaysRange(
        visibleStart,
        7,
        'Pacific/Apia',
      );
      return getRecurringEventOccurrencesForVisibleDays(
        event,
        rangeStart,
        rangeEnd,
        'Pacific/Apia',
      ).map((o) => formatWallClock(o.start.epochMilliseconds, o.timezone));
    }

    it('should not create an occurrence on a day the timezone skips', () => {
      expect(
        expandDailyInApia('2011-12-29T09:00:00', undefined, '2011-12-28T12:00:00Z'),
      ).to.deep.equal([
        '2011-12-29 09:00',
        '2011-12-31 09:00',
        '2012-01-01 09:00',
        '2012-01-02 09:00',
        '2012-01-03 09:00',
        '2012-01-04 09:00',
      ]);
    });

    it('should not count a skipped BYDAY day toward COUNT', () => {
      // Friday 30th is skipped, Saturday 31st and Sunday 1st are filtered.
      expect(
        expandDailyInApia('2011-12-29T09:00:00', 3, '2011-12-28T12:00:00Z', [
          'MO',
          'TU',
          'WE',
          'TH',
          'FR',
        ]),
      ).to.deep.equal(['2011-12-29 09:00', '2012-01-02 09:00', '2012-01-03 09:00']);
    });

    it('should find a skipped day even when the timezone repeated a day earlier in the series', () => {
      // Pacific/Kwajalein repeated a day in September 1969 and skipped August 21st, 1993.
      const event = EventBuilder.new()
        .withDataTimezone('Pacific/Kwajalein')
        .singleDay('1969-09-29T09:00:00')
        .rrule({ freq: 'DAILY', count: 8728 })
        .toProcessed();
      const expand = (visibleStart: string) =>
        getRecurringEventOccurrencesForVisibleDays(
          event,
          Date.parse(visibleStart),
          Date.parse('1993-08-25T00:00:00Z'),
          'Pacific/Kwajalein',
        ).map(getDataKey);

      // 8728 days from September 29th, 1969 without August 21st, 1993 end on August 22nd, 1993.
      expect(expand('1993-08-19T12:00:00Z')).to.deep.equal([
        '1993-08-19',
        '1993-08-20',
        '1993-08-22',
      ]);
      expect(expand('1993-08-21T12:00:00Z')).to.deep.equal(['1993-08-22']);
    });

    it('should not count a day the timezone skips toward COUNT', () => {
      expect(expandDailyInApia('2011-12-29T09:00:00', 4, '2011-12-28T12:00:00Z')).to.deep.equal([
        '2011-12-29 09:00',
        '2011-12-31 09:00',
        '2012-01-01 09:00',
        '2012-01-02 09:00',
      ]);
      // Dec 25 to 29, then Dec 31: Jan 4th is the 10th occurrence.
      expect(expandDailyInApia('2011-12-25T09:00:00', 10, '2012-01-01T12:00:00Z')).to.deep.equal([
        '2012-01-02 09:00',
        '2012-01-03 09:00',
        '2012-01-04 09:00',
      ]);
    });

    it('should not count a skipped day toward COUNT in a weekly rule', () => {
      // Friday, December 30th was skipped: Dec 23, Jan 6 and Jan 13 are the 3 occurrences.
      const event = EventBuilder.new()
        .withDataTimezone('Pacific/Apia')
        .singleDay('2011-12-23T09:00:00')
        .rrule({ freq: 'WEEKLY', count: 3 })
        .toProcessed();

      const result = getRecurringEventOccurrencesForVisibleDays(
        event,
        createDate('2012-01-01T00:00:00', 'Pacific/Apia').getTime(),
        createDate('2012-01-31T00:00:00', 'Pacific/Apia').getTime(),
        'Pacific/Apia',
      );

      expect(
        result.map(
          (occurrence) => toPlainDate(occurrence.start.epochMilliseconds, occurrence.timezone).day,
        ),
      ).to.deep.equal([6, 13]);
    });
  });

  it('should display the occurrences at their data instants in the data timezone', () => {
    // Europe/Paris springs forward on March 30th, 2025.
    const event = EventBuilder.new()
      .withDataTimezone('Europe/Paris')
      .withDisplayTimezone('Europe/Paris')
      .span('2025-03-29T01:30:00', '2025-03-29T03:30:00')
      .rrule({ freq: 'DAILY', count: 3 })
      .toProcessed();

    const result = getRecurringEventOccurrencesForVisibleDays(
      event,
      Date.parse('2025-03-29T00:00:00Z'),
      Date.parse('2025-03-31T23:00:00Z'),
      'Europe/Paris',
    );

    expect(result).to.have.length(3);
    for (const occurrence of result) {
      for (const bound of ['start', 'end'] as const) {
        const display = occurrence[bound];
        expect(display).to.deep.equal(toZonedDateTime(display.epochMilliseconds, 'Europe/Paris'));
      }
    }
  });

  it('should read the dates with an offset between -01:00 and 00:00', () => {
    const event = EventBuilder.new()
      .withDataTimezone('-00:30')
      .singleDay('2026-01-01T00:30:00')
      .rrule({ freq: 'MONTHLY', count: 3 })
      .toProcessed();

    const result = getRecurringEventOccurrencesForVisibleDays(
      event,
      Date.parse('2025-12-31T00:00:00Z'),
      Date.parse('2026-04-30T00:00:00Z'),
      '-00:30',
    );

    expect(result.map((o) => formatWallClock(o.start.epochMilliseconds, o.timezone))).to.deep.equal(
      ['2026-01-01 00:30', '2026-02-01 00:30', '2026-03-01 00:30'],
    );
    // 00:30 at -00:30 is 01:00 UTC. Reading the offset as +00:30 gives the same wall-clock times
    // but 00:00 UTC.
    expect(result.map((o) => new Date(o.start.epochMilliseconds).toISOString())).to.deep.equal([
      '2026-01-01T01:00:00.000Z',
      '2026-02-01T01:00:00.000Z',
      '2026-03-01T01:00:00.000Z',
    ]);
    expect(result.map(getDataKey)).to.deep.equal(['2026-01-01', '2026-02-01', '2026-03-01']);
  });

  // The DST transitions must resolve the same way whatever the timezone of the system.
  describe.each(['UTC', 'America/New_York', 'Australia/Lord_Howe', 'Europe/London'])(
    'system timezone: %s',
    (systemTimezone) => {
      beforeEach(() => {
        // Browsers cannot change their timezone through process.env.TZ.
        if (isJSDOM) {
          setSystemTimezone(systemTimezone);
        }
      });

      describe.skipIf(!isJSDOM && systemTimezone !== 'UTC')('week days', () => {
        it('should expand BYDAY on the matching days of the data timezone', () => {
          const event = EventBuilder.new()
            .withDataTimezone('America/New_York')
            .singleDay('2025-10-21T09:00:00')
            .rrule({ freq: 'WEEKLY', byDay: ['TU', 'SA'] })
            .toProcessed();

          const result = getRecurringEventOccurrencesForVisibleDays(
            event,
            Date.parse('2025-10-20T00:00:00Z'),
            Date.parse('2025-11-02T00:00:00Z'),
            'America/New_York',
          );

          expect(
            result.map((o) => toPlainDate(o.start.epochMilliseconds, o.timezone).toString()),
          ).to.deep.equal(['2025-10-21', '2025-10-25', '2025-10-28', '2025-11-01']);
          expect(
            result.map((o) =>
              getPlainDateWeekDayCode(toPlainDate(o.start.epochMilliseconds, o.timezone)),
            ),
          ).to.deep.equal(['TU', 'SA', 'TU', 'SA']);
        });
      });

      // RFC 5545 §3.3.5 and §3.8.5.3: a recurrence instance whose local time is repeated refers to its
      // first occurrence, and one whose local time is skipped uses the UTC offset before the gap.
      describe.skipIf(!isJSDOM && systemTimezone !== 'UTC')('DST transitions', () => {
        function expandDaily(
          start: string,
          timezone: string,
          visibleStart: string,
          visibleDays: number,
          allDay = false,
        ) {
          const builder = EventBuilder.new()
            .withDataTimezone(timezone)
            .withDisplayTimezone(timezone);
          if (allDay) {
            const day = BaseTemporal.PlainDate.from(start.slice(0, 10));
            builder.span(day.toString(), day.add({ days: 1 }).toString(), { allDay: true });
          } else {
            builder.singleDay(start);
          }
          const event = builder.rrule({ freq: 'DAILY' }).toProcessed();
          const { start: rangeStart, end: rangeEnd } = getWholeDaysRange(
            visibleStart,
            visibleDays,
            timezone,
          );
          return getRecurringEventOccurrencesForVisibleDays(event, rangeStart, rangeEnd, timezone);
        }

        it('should start an occurrence on the first instant of a local time repeated by the transition', () => {
          // Europe/Paris falls back from 03:00 CEST to 02:00 CET on October 25th, 2026.
          const result = expandDaily(
            '2026-10-01T02:30:00',
            'Europe/Paris',
            '2026-10-25T00:00:00Z',
            1,
          );

          expect(
            result.map((o) => new Date(o.start.epochMilliseconds).toISOString()),
          ).to.deep.equal(['2026-10-25T00:30:00.000Z', '2026-10-26T01:30:00.000Z']);
        });

        it('should move an occurrence on a local time skipped by the transition forward by the gap', () => {
          // Europe/Paris springs forward from 02:00 CET to 03:00 CEST on March 29th, 2026.
          const result = expandDaily(
            '2026-03-01T02:30:00',
            'Europe/Paris',
            '2026-03-29T00:00:00Z',
            1,
          );

          expect(
            result.map((o) => new Date(o.start.epochMilliseconds).toISOString()),
          ).to.deep.equal(['2026-03-29T01:30:00.000Z', '2026-03-30T00:30:00.000Z']);
          expect(formatWallClock(result[0].start.epochMilliseconds, result[0].timezone)).to.match(
            / 03:30$/,
          );
        });

        it('should keep the last visible day after a transition at midnight', () => {
          // America/Havana springs forward from 00:00 to 01:00 on March 8th, 2026.
          const result = expandDaily(
            '2026-03-01T09:00:00',
            'America/Havana',
            '2026-03-08T12:00:00Z',
            8,
          );

          expect(
            result.map((o) => formatWallClock(o.start.epochMilliseconds, o.timezone)),
          ).to.deep.equal([
            '2026-03-08 09:00',
            '2026-03-09 09:00',
            '2026-03-10 09:00',
            '2026-03-11 09:00',
            '2026-03-12 09:00',
            '2026-03-13 09:00',
            '2026-03-14 09:00',
            '2026-03-15 09:00',
            '2026-03-16 09:00',
          ]);
        });

        it('should move an occurrence on a local time skipped at midnight forward by the gap', () => {
          // America/Asuncion springs forward from 00:00 to 01:00 on October 6th, 2024.
          const result = expandDaily(
            '2024-09-01T00:30:00',
            'America/Asuncion',
            '2024-10-06T12:00:00Z',
            0,
          );

          expect(
            result.map((o) => new Date(o.start.epochMilliseconds).toISOString()),
          ).to.deep.equal(['2024-10-06T04:30:00.000Z']); // 01:30 -03:00
          expect(formatWallClock(result[0].start.epochMilliseconds, result[0].timezone)).to.match(
            / 01:30$/,
          );
        });

        it('should start an occurrence on the first instant of a local time repeated by a transition in the southern hemisphere', () => {
          // Pacific/Auckland falls back from 03:00 NZDT to 02:00 NZST on April 5th, 2026.
          const result = expandDaily(
            '2026-03-01T02:30:00',
            'Pacific/Auckland',
            '2026-04-04T12:00:00Z',
            1,
          );

          expect(
            result.map((o) => new Date(o.start.epochMilliseconds).toISOString()),
          ).to.deep.equal(['2026-04-04T13:30:00.000Z', '2026-04-05T14:30:00.000Z']);
        });

        it('should end an all-day occurrence after the day whose last hour is repeated in Santiago', () => {
          // America/Santiago falls back from 00:00 to 23:00 on the night of April 6th, 2024.
          const result = expandDaily(
            '2024-04-01T00:00:00',
            'America/Santiago',
            '2024-04-06T12:00:00Z',
            0,
            true,
          );

          expect(new Date(result[0].end.epochMilliseconds).toISOString()).to.equal(
            '2024-04-07T04:00:00.000Z', // The next midnight, after the repeated hour.
          );
        });

        it('should keep the local time of an occurrence on a day the system timezone skips it', () => {
          // Australia/Lord_Howe springs forward from 02:00 to 02:30 on October 4th, 2026.
          // Europe/London has no transition that day.
          const result = expandDaily(
            '2026-09-01T02:00:00',
            'Europe/London',
            '2026-10-03T12:00:00Z',
            2,
          );

          expect(
            result.map((o) => formatWallClock(o.start.epochMilliseconds, o.timezone)),
          ).to.deep.equal(['2026-10-03 02:00', '2026-10-04 02:00', '2026-10-05 02:00']);
        });

        it('should create one occurrence per day when the system timezone has its own transition', () => {
          // Australia/Lord_Howe falls back from 02:00 to 01:30 on April 5th, 2026 (April 4th, 15:00 UTC),
          // and America/Santiago falls back from 00:00 to 23:00 twelve hours later.
          const result = expandDaily(
            '2026-03-01T09:00:00',
            'America/Santiago',
            '2026-04-03T12:00:00Z',
            3,
          );

          expect(
            result.map((o) => formatWallClock(o.start.epochMilliseconds, o.timezone)),
          ).to.deep.equal([
            '2026-04-03 09:00',
            '2026-04-04 09:00',
            '2026-04-05 09:00',
            '2026-04-06 09:00',
          ]);
        });

        it('should not loop forever on a weekly rule when the system timezone has its own transition', () => {
          // Australia/Lord_Howe falls back on April 4th, 2026 at 15:00 UTC,
          // and America/Santiago falls back twelve hours later.
          const event = EventBuilder.new()
            .withDataTimezone('America/Santiago')
            .withDisplayTimezone('America/Santiago')
            .singleDay('2026-03-01T09:00:00')
            .rrule({ freq: 'WEEKLY', byDay: ['SU'] })
            .toProcessed();

          const result = getRecurringEventOccurrencesForVisibleDays(
            event,
            Date.parse('2026-04-03T12:00:00Z'),
            Date.parse('2026-04-06T12:00:00Z'),
            'America/Santiago',
          );

          expect(
            result.map((o) => formatWallClock(o.start.epochMilliseconds, o.timezone)),
          ).to.deep.equal(['2026-04-05 09:00']);
        });

        it('should end an all-day occurrence after the day whose last hour is repeated', () => {
          // Asia/Beirut falls back from 00:00 to 23:00 on the night of October 26th, 2024.
          const result = expandDaily(
            '2024-10-01T00:00:00',
            'Asia/Beirut',
            '2024-10-26T12:00:00Z',
            0,
            true,
          );

          expect(new Date(result[0].end.epochMilliseconds).toISOString()).to.equal(
            '2024-10-26T22:00:00.000Z', // The next midnight, after the repeated hour.
          );
        });
      });
    },
  );
});
