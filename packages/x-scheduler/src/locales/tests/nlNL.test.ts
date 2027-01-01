import { describe, it, expect } from 'vitest';
import { nlNL } from '../nlNL';

const calendarLocaleText = nlNL.components.MuiEventCalendar.defaultProps.localeText;
const timelineLocaleText = nlNL.components.MuiEventTimeline.defaultProps.localeText;

describe('nlNL', () => {
  it('should announce the event count in each calendar cell', () => {
    expect(calendarLocaleText.gridCellAriaLabel!('maandag', 0)).to.equal(
      'maandag, geen gebeurtenissen',
    );
    expect(calendarLocaleText.gridCellAriaLabel!('maandag', 1)).to.equal('maandag, 1 gebeurtenis');
    expect(calendarLocaleText.gridCellAriaLabel!('maandag', 2)).to.equal(
      'maandag, 2 gebeurtenissen',
    );
  });

  it('should translate all 11 event colors and fall back for unknown colors', () => {
    const expectedColors: Record<string, string> = {
      red: 'rood',
      pink: 'roze',
      purple: 'paars',
      indigo: 'indigo',
      blue: 'blauw',
      teal: 'blauwgroen',
      green: 'groen',
      lime: 'limoengroen',
      amber: 'amber',
      orange: 'oranje',
      grey: 'grijs',
    };

    Object.entries(expectedColors).forEach(([color, dutchName]) => {
      expect(calendarLocaleText.selectColorAriaLabel!(color)).to.equal(
        `Selecteer ${dutchName} als gebeurteniskleur`,
      );
    });

    expect(calendarLocaleText.selectColorAriaLabel!('magenta')).to.equal(
      'Selecteer magenta als gebeurteniskleur',
    );
  });

  it('should map raw calendar views for navigation and view options', () => {
    expect(calendarLocaleText.nextTimeSpan!('day')).to.equal('Volgende dag');
    expect(calendarLocaleText.nextTimeSpan!('week')).to.equal('Volgende week');
    expect(calendarLocaleText.nextTimeSpan!('month')).to.equal('Volgende maand');
    expect(calendarLocaleText.nextTimeSpan!('agenda')).to.equal('Volgende agenda');

    expect(calendarLocaleText.previousTimeSpan!('day')).to.equal('Vorige dag');
    expect(calendarLocaleText.previousTimeSpan!('week')).to.equal('Vorige week');
    expect(calendarLocaleText.previousTimeSpan!('month')).to.equal('Vorige maand');
    expect(calendarLocaleText.previousTimeSpan!('agenda')).to.equal('Vorige agenda');

    expect(calendarLocaleText.viewSpecificOptions!('day')).to.equal('Opties voor dagweergave');
    expect(calendarLocaleText.viewSpecificOptions!('week')).to.equal('Opties voor weekweergave');
    expect(calendarLocaleText.viewSpecificOptions!('month')).to.equal('Opties voor maandweergave');
    expect(calendarLocaleText.viewSpecificOptions!('agenda')).to.equal(
      'Opties voor agendaweergave',
    );
  });

  it('should use the already-translated view in visibleRangeAnnouncement', () => {
    expect(calendarLocaleText.visibleRangeAnnouncement!('Week', '1 - 7 mei 2026')).to.equal(
      'Weekweergave, 1 - 7 mei 2026',
    );
    expect(calendarLocaleText.visibleRangeAnnouncement!('Maand', 'mei 2026')).to.equal(
      'Maandweergave, mei 2026',
    );
  });

  it('should format monthly ordinal weekday recurrence labels', () => {
    [1, 2, 3, 4].forEach((ord) => {
      expect(
        calendarLocaleText.recurrenceMonthlyWeekNumberAriaLabel!({
          ord,
          weekday: 'monday',
          weekdayName: 'maandag',
        }),
      ).to.equal(`${ord}e maandag van de maand`);
      expect(
        calendarLocaleText.recurrenceMonthlyWeekNumberLabel!({
          ord,
          weekday: 'monday',
          weekdayName: 'ma',
        }),
      ).to.equal(`${ord}e ma`);
    });

    expect(
      calendarLocaleText.recurrenceMonthlyLastWeekAriaLabel!({
        weekday: 'monday',
        weekdayName: 'maandag',
      }),
    ).to.equal('Laatste maandag van de maand');
    expect(
      calendarLocaleText.recurrenceMonthlyLastWeekLabel!({
        weekday: 'monday',
        weekdayName: 'ma',
      }),
    ).to.equal('Laatste ma');
  });

  it('should pluralize dependency lag units in Dutch', () => {
    expect(timelineLocaleText.dependencyLag!(0, 'minute')).to.equal('0 minuten');
    expect(timelineLocaleText.dependencyLag!(1, 'minute')).to.equal('1 minuut');
    expect(timelineLocaleText.dependencyLag!(2, 'minute')).to.equal('2 minuten');
    expect(timelineLocaleText.dependencyLag!(0, 'hour')).to.equal('0 uur');
    expect(timelineLocaleText.dependencyLag!(1, 'hour')).to.equal('1 uur');
    expect(timelineLocaleText.dependencyLag!(2, 'hour')).to.equal('2 uur');
    expect(timelineLocaleText.dependencyLag!(0, 'day')).to.equal('0 dagen');
    expect(timelineLocaleText.dependencyLag!(1, 'day')).to.equal('1 dag');
    expect(timelineLocaleText.dependencyLag!(2, 'day')).to.equal('2 dagen');
    expect(timelineLocaleText.dependencyLag!(0, 'week')).to.equal('0 weken');
    expect(timelineLocaleText.dependencyLag!(1, 'week')).to.equal('1 week');
    expect(timelineLocaleText.dependencyLag!(2, 'week')).to.equal('2 weken');
  });

  it('should format dependency descriptions with and without lag without double spaces', () => {
    const descriptions = [
      {
        fn: timelineLocaleText.dependencyFinishToStartDescription!,
        withoutLag: 'Kan niet starten totdat Ontwerp is afgelopen.',
        withLag: 'Kan niet starten tot 2 uur nadat Ontwerp is afgelopen.',
      },
      {
        fn: timelineLocaleText.dependencyStartToStartDescription!,
        withoutLag: 'Kan niet starten totdat Ontwerp is gestart.',
        withLag: 'Kan niet starten tot 2 uur nadat Ontwerp is gestart.',
      },
      {
        fn: timelineLocaleText.dependencyFinishToFinishDescription!,
        withoutLag: 'Kan niet eindigen totdat Ontwerp is afgelopen.',
        withLag: 'Kan niet eindigen tot 2 uur nadat Ontwerp is afgelopen.',
      },
      {
        fn: timelineLocaleText.dependencyStartToFinishDescription!,
        withoutLag: 'Kan niet eindigen totdat Ontwerp is gestart.',
        withLag: 'Kan niet eindigen tot 2 uur nadat Ontwerp is gestart.',
      },
    ];

    descriptions.forEach(({ fn, withoutLag, withLag }) => {
      const noLagText = fn({ title: 'Ontwerp', lag: null });
      const lagText = fn({ title: 'Ontwerp', lag: '2 uur' });

      expect(noLagText).to.equal(withoutLag);
      expect(lagText).to.equal(withLag);
      expect(noLagText).not.to.include('  ');
      expect(lagText).not.to.include('  ');
    });
  });
});
