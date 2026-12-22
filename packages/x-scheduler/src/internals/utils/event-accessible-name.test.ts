import { EventBuilder, setSystemTimezone } from 'test/utils/scheduler';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { deDE } from '../../locales/deDE';
import { enUS } from '../../locales/enUS';
import type { SchedulerEventLocaleText } from '../../models/translations';
import { getEventAccessibleName } from './event-accessible-name';

const localeText = enUS.components.MuiEventCalendar.defaultProps
  .localeText as SchedulerEventLocaleText;

function timedOccurrence(title: string, start: string, end: string) {
  return EventBuilder.new().title(title).startAt(start).endAt(end).toOccurrence();
}

function getName(
  occurrence: ReturnType<EventBuilder['toOccurrence']>,
  overrides: Partial<Omit<Parameters<typeof getEventAccessibleName>[0], 'occurrence'>> = {},
) {
  return getEventAccessibleName({
    occurrence,
    locale: 'en-US',
    ampm: true,
    localeText,
    isRecurring: false,
    isReadOnly: false,
    resourceNames: [],
    ...overrides,
  });
}

describe('getEventAccessibleName', () => {
  // 2025-07-03 is a Thursday.
  it('should announce the title, the time range and the date of a timed event', () => {
    const occurrence = timedOccurrence('Running', '2025-07-03T07:30:00', '2025-07-03T08:30:00');

    expect(getName(occurrence)).to.equal('Running, 7:30 AM to 8:30 AM, Thursday, July 3, 2025');
  });

  it('should format the time range in 24-hour format when ampm is false', () => {
    const occurrence = timedOccurrence('Running', '2025-07-03T16:00:00', '2025-07-03T17:00:00');

    expect(getName(occurrence, { ampm: false })).to.equal(
      'Running, 16:00 to 17:00, Thursday, July 3, 2025',
    );
  });

  it('should announce "All day" instead of a time range for a single-day all-day event', () => {
    const occurrence = EventBuilder.new().title('Conference').fullDay('2025-07-03').toOccurrence();

    expect(getName(occurrence)).to.equal('Conference, All day, Thursday, July 3, 2025');
  });

  it('should announce the date range of a multi-day all-day event', () => {
    const occurrence = EventBuilder.new()
      .title('Conference')
      .span('2025-07-03', '2025-07-06', { allDay: true })
      .toOccurrence();

    expect(getName(occurrence)).to.equal(
      'Conference, All day, From Thursday, July 3, 2025 to Saturday, July 5, 2025',
    );
  });

  it('should announce the date and time range of a multi-day timed event', () => {
    const occurrence = timedOccurrence('Trip', '2025-07-03T07:30:00', '2025-07-05T17:00:00');

    expect(getName(occurrence)).to.equal(
      'Trip, From Thursday, July 3, 2025 7:30 AM to Saturday, July 5, 2025 5:00 PM',
    );
  });

  it('should append the resource when a resource name is provided', () => {
    const occurrence = timedOccurrence('Running', '2025-07-03T07:30:00', '2025-07-03T08:30:00');

    expect(getName(occurrence, { resourceNames: ['Sport'] })).to.equal(
      'Running, 7:30 AM to 8:30 AM, Thursday, July 3, 2025, Resource: Sport',
    );
  });

  it('should append "Recurring" for a recurring event', () => {
    const occurrence = timedOccurrence('Running', '2025-07-03T07:30:00', '2025-07-03T08:30:00');

    expect(getName(occurrence, { isRecurring: true })).to.equal(
      'Running, 7:30 AM to 8:30 AM, Thursday, July 3, 2025, Recurring',
    );
  });

  it('should append "Read-only" after "Recurring" for a read-only event', () => {
    const occurrence = timedOccurrence('Running', '2025-07-03T07:30:00', '2025-07-03T08:30:00');

    expect(getName(occurrence, { isRecurring: true, isReadOnly: true })).to.equal(
      'Running, 7:30 AM to 8:30 AM, Thursday, July 3, 2025, Recurring, Read-only',
    );
  });

  it('should use the provided locale text for every sentence', () => {
    const occurrence = timedOccurrence('Correr', '2025-07-03T07:30:00', '2025-07-03T08:30:00');

    const esLocaleText = {
      ...localeText,
      eventAriaLabelTimeRange: (start: string, end: string) => `de ${start} a ${end}`,
      eventAriaLabelRecurring: 'Recurrente',
      resourceAriaLabel: (name: string) => `Recurso: ${name}`,
    };

    expect(
      getName(occurrence, {
        localeText: esLocaleText,
        isRecurring: true,
        resourceNames: ['Deporte'],
      }),
    ).to.equal(
      'Correr, de 7:30 AM a 8:30 AM, Thursday, July 3, 2025, Recurso: Deporte, Recurrente',
    );
  });

  it('should format resource labels independently of the date locale', () => {
    const occurrence = timedOccurrence('Meeting', '2025-07-03T07:30:00', '2025-07-03T08:30:00');

    const name = getName(occurrence, {
      localeText: {
        ...localeText,
        ...deDE.components.MuiEventCalendar.defaultProps.localeText,
      },
      resourceNames: ['Madrid', 'Projektor'],
    });

    expect(name).to.contain('Thursday, July 3, 2025, Ressourcen: Madrid, Projektor');
  });

  it('should skip an empty title instead of announcing a leading separator', () => {
    const occurrence = timedOccurrence('', '2025-07-03T07:30:00', '2025-07-03T08:30:00');

    expect(getName(occurrence)).to.equal('7:30 AM to 8:30 AM, Thursday, July 3, 2025');
  });

  it('should let the locale reorder the parts through eventAriaLabel', () => {
    const occurrence = timedOccurrence('Running', '2025-07-03T07:30:00', '2025-07-03T08:30:00');

    const reorderingLocaleText: SchedulerEventLocaleText = {
      ...localeText,
      eventAriaLabel: ({ title, when, date, readOnly }) =>
        [readOnly, date, when, title].filter(Boolean).join(' '),
    };

    expect(getName(occurrence, { localeText: reorderingLocaleText })).to.equal(
      'Thursday, July 3, 2025 7:30 AM to 8:30 AM Running',
    );
    expect(getName(occurrence, { localeText: reorderingLocaleText, isReadOnly: true })).to.equal(
      'Read-only Thursday, July 3, 2025 7:30 AM to 8:30 AM Running',
    );
  });

  it('should announce the day and time in the display timezone', () => {
    const occurrence = EventBuilder.new()
      .title('Late call')
      .startAt('2025-07-03T23:30:00Z')
      .endAt('2025-07-04T00:30:00Z')
      .withDisplayTimezone('Asia/Tokyo')
      .toOccurrence();

    expect(getName(occurrence)).to.equal('Late call, 8:30 AM to 9:30 AM, Friday, July 4, 2025');
  });

  // Browsers cannot change their timezone through process.env.TZ.
  it.skipIf(!isJSDOM)(
    'should announce the days of the display timezone, whatever the timezone of the system',
    () => {
      // Pacific/Apia skipped December 30th, 2011.
      setSystemTimezone('Pacific/Apia');
      const occurrence = EventBuilder.new()
        .title('Trip')
        .startAt('2011-12-30T15:00:00Z')
        .endAt('2011-12-31T15:00:00Z')
        .withDisplayTimezone('America/New_York')
        .toOccurrence();

      expect(getName(occurrence)).to.equal(
        'Trip, From Friday, December 30, 2011 10:00 AM to Saturday, December 31, 2011 10:00 AM',
      );
    },
  );
});
