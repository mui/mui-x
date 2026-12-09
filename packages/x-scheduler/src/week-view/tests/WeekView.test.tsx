import {
  addWeeks,
  createDate,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  EventBuilder,
  getAllEventsByTitle,
  getEventNamePattern,
  ResourceBuilder,
  startOfWeek,
} from 'test/utils/scheduler';
import { act, screen, within } from '@mui/internal-test-utils';
import { WeekView } from '@mui/x-scheduler/week-view';
import { EventCalendar, eventCalendarClasses } from '@mui/x-scheduler/event-calendar';
import { vi, describe, it, expect } from 'vitest';
import { EventDialogProvider } from '../../internals/components/event-dialog';
import { EventCalendarProvider } from '../../internals/components/EventCalendarProvider';

const multiDayEvent = EventBuilder.new().span('2025-05-05', '2025-05-08', { allDay: true }).build();
// Previous - current week
const longEvent = EventBuilder.new().span('2025-04-28', '2025-05-07', { allDay: true }).build();
const fourDayEvent = EventBuilder.new().span('2025-05-04', '2025-05-08', { allDay: true }).build();
const allDayEvents = [multiDayEvent, longEvent, fourDayEvent];

describe('<WeekView />', () => {
  const { render } = createSchedulerRenderer({ clockConfig: new Date('2025-05-04Z') });

  describe('All day events', () => {
    it('should render all-day events correctly with main event in start date cell', () => {
      render(
        <EventCalendarProvider
          events={[EventBuilder.new().span('2025-05-05', '2025-05-08', { allDay: true }).build()]}
          resources={[]}
        >
          <EventDialogProvider>
            <WeekView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const getEventsFromDate = (date: number) =>
        screen
          .getByRole('gridcell', {
            name: new RegExp(`^All-day and multi-day events .* ${date}, has `),
          })
          .querySelectorAll(`.${eventCalendarClasses.dayGridEvent}`);

      // Main event should render in the start date cell
      expect(getEventsFromDate(5)).toHaveLength(1);

      // Invisible events should exist in the spanned cells
      // Also check that invisible events have aria-hidden attribute
      expect(getEventsFromDate(6)).toHaveLength(1);
      expect(getEventsFromDate(6)[0]).to.have.attribute('aria-hidden', 'true');
      expect(getEventsFromDate(7)).toHaveLength(1);
      expect(getEventsFromDate(7)[0]).to.have.attribute('aria-hidden', 'true');
    });

    it('should render all-day event in first cell of week when event starts before the week', () => {
      render(
        <EventCalendarProvider events={allDayEvents} resources={[]}>
          <EventDialogProvider>
            <WeekView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const allDayGridContainer = document.querySelector(
        `.${eventCalendarClasses.dayTimeGridAllDayEventsGrid}`,
      ) as HTMLElement;
      const allDayRow = within(allDayGridContainer).getByRole('row');
      const gridCells = within(allDayRow).getAllByRole('gridcell');
      const firstCell = gridCells[0];

      expect(within(firstCell!).getByText(longEvent.title)).not.to.equal(null);
    });

    it('should place invisible events on the same grid row as the main event', () => {
      render(
        <EventCalendarProvider events={allDayEvents} resources={[]}>
          <EventDialogProvider>
            <WeekView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const allEvents = getAllEventsByTitle(multiDayEvent.title);
      const mainEvent = allEvents.find((event) => event.getAttribute('aria-hidden') !== 'true');
      const invisibleEvents = allEvents.filter(
        (event) => event.getAttribute('aria-hidden') === 'true',
      );

      // Extract grid row from style attribute
      const mainEventStyle = mainEvent?.getAttribute('style') || '';
      const mainGridRow = mainEventStyle.match(/--grid-row:\s*(\d+)/)?.[1];

      invisibleEvents.forEach((invisibleEvent) => {
        const invisibleStyle = invisibleEvent.getAttribute('style') || '';
        const invisibleGridRow = invisibleStyle.match(/--grid-row:\s*(\d+)/)?.[1];
        expect(invisibleGridRow).to.equal(mainGridRow);
      });
    });

    it('should handle multiple overlapping all-day events with different grid rows', () => {
      const event1 = EventBuilder.new().span('2025-05-04', '2025-05-07', { allDay: true }).build();
      const event2 = EventBuilder.new().span('2025-05-05', '2025-05-08', { allDay: true }).build();
      const event3 = EventBuilder.new().span('2025-05-08', '2025-05-10', { allDay: true }).build();
      const overlappingEvents = [event1, event2, event3];

      render(
        <EventCalendarProvider events={overlappingEvents} resources={[]}>
          <EventDialogProvider>
            <WeekView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const event1Elements = getAllEventsByTitle(event1.title);
      const event2Elements = getAllEventsByTitle(event2.title);
      const event3Elements = getAllEventsByTitle(event3.title);

      const event1Main = event1Elements.find((el) => el.getAttribute('aria-hidden') !== 'true');
      const event2Main = event2Elements.find((el) => el.getAttribute('aria-hidden') !== 'true');
      const event3Main = event3Elements.find((el) => el.getAttribute('aria-hidden') !== 'true');

      // Extract grid rows
      const event1Style = event1Main?.getAttribute('style') || '';
      const event2Style = event2Main?.getAttribute('style') || '';
      const event3Style = event3Main?.getAttribute('style') || '';
      const event1GridRow = event1Style.match(/--grid-row:\s*(\d+)/)?.[1];
      const event2GridRow = event2Style.match(/--grid-row:\s*(\d+)/)?.[1];
      const event3GridRow = event3Style.match(/--grid-row:\s*(\d+)/)?.[1];

      expect(event1GridRow).to.equal('1');
      expect(event2GridRow).to.equal('2');
      expect(event3GridRow).to.equal('1');
    });

    it('should render all-day events with correct grid column span', () => {
      render(
        <EventCalendarProvider events={allDayEvents} resources={[]}>
          <EventDialogProvider>
            <WeekView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const allDayGridContainer = document.querySelector(
        `.${eventCalendarClasses.dayTimeGridAllDayEventsGrid}`,
      ) as HTMLElement;
      const allDayRow = within(allDayGridContainer).getByRole('row');

      const mainEvent = within(allDayRow)
        .getAllByLabelText(getEventNamePattern(fourDayEvent.title))
        .find((el) => el.getAttribute('aria-hidden') !== 'true');
      const eventStyle = mainEvent?.getAttribute('style') || '';
      const gridColumnSpan = eventStyle.match(/--grid-column-span:\s*(\d+)/)?.[1];

      // Should span 4 columns (4 days)
      expect(gridColumnSpan).to.equal('4');
    });
  });

  describe('multi-resource events', () => {
    const resourceA = ResourceBuilder.new().title('Room A').build();
    const resourceB = ResourceBuilder.new().title('Room B').build();

    it('should render the event once when at least one of its assigned resources is visible', () => {
      const event = EventBuilder.new()
        .title('Team Sync')
        .span('2025-07-03T10:00:00Z', '2025-07-03T11:00:00Z')
        .resources([resourceA, resourceB])
        .build();

      render(
        <EventCalendar
          events={[event]}
          resources={[resourceA, resourceB]}
          defaultVisibleResources={{ [resourceB.id]: false }}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          view="week"
        />,
      );

      expect(screen.getAllByText('Team Sync')).toHaveLength(1);
    });

    it('should not render the event when all of its assigned resources are hidden', () => {
      const event = EventBuilder.new()
        .title('Team Sync')
        .span('2025-07-03T10:00:00Z', '2025-07-03T11:00:00Z')
        .resources([resourceA, resourceB])
        .build();

      render(
        <EventCalendar
          events={[event]}
          resources={[resourceA, resourceB]}
          defaultVisibleResources={{ [resourceA.id]: false, [resourceB.id]: false }}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          view="week"
        />,
      );

      expect(screen.queryByText('Team Sync')).to.equal(null);
    });
  });

  describe('time navigation', () => {
    it('should go to start of previous week when clicking on the Previous Week button', async () => {
      const onVisibleDateChange = vi.fn();

      const { user } = render(
        <EventCalendar
          events={[]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE} // Thursday
          onVisibleDateChange={onVisibleDateChange}
          view="week"
        />,
      );

      await user.click(screen.getByRole('button', { name: /previous week/i }));
      expect(onVisibleDateChange.mock.lastCall?.[0]).toEqualDateTime(
        addWeeks(startOfWeek(DEFAULT_TESTING_VISIBLE_DATE), -1),
      );
    });

    it('should go to start of next week when clicking on the Next Week button', async () => {
      const onVisibleDateChange = vi.fn();

      const { user } = render(
        <EventCalendar
          events={[]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE} // Thursday
          onVisibleDateChange={onVisibleDateChange}
          view="week"
        />,
      );

      await user.click(screen.getByRole('button', { name: /next week/i }));
      expect(onVisibleDateChange.mock.lastCall?.[0]).toEqualDateTime(
        addWeeks(startOfWeek(DEFAULT_TESTING_VISIBLE_DATE), 1),
      );
    });
  });

  describe('aria semantics', () => {
    it('should mark only the header of today with aria-current="date"', () => {
      const visibleDate = createDate('2025-05-04T00:00:00Z');
      render(<EventCalendar events={[]} visibleDate={visibleDate} view="week" />);

      // The side panel's mini calendar marks today too.
      const currentElements = Array.from(document.querySelectorAll('[aria-current]')).filter(
        (element) => !element.closest(`.${eventCalendarClasses.miniCalendar}`),
      );
      expect(currentElements.length).to.equal(1);
      expect(currentElements[0]).to.have.attribute('role', 'columnheader');
      expect(currentElements[0]).to.have.attribute('aria-label', 'Sunday, May 4');
      expect(currentElements[0]).to.have.attribute('aria-current', 'date');
      expect(currentElements[0]).to.have.attribute('data-current');
    });

    it('should declare 7 navigable columns and index every cell from 1 to 7', () => {
      const visibleDate = createDate('2025-05-04T00:00:00Z');
      render(<EventCalendar events={[]} visibleDate={visibleDate} view="week" />);

      const grids = screen.getAllByRole('grid');
      const dayTimeGrid = grids.find(
        (grid) => grid.getAttribute('aria-rowcount') === '3',
      ) as HTMLElement;
      expect(dayTimeGrid).not.to.equal(undefined);
      expect(dayTimeGrid.getAttribute('aria-colcount')).to.equal('7');

      const headerCells = within(dayTimeGrid).getAllByRole('columnheader');
      expect(headerCells.length).to.equal(7);
      headerCells.forEach((cell, i) => {
        expect(cell.getAttribute('aria-colindex')).to.equal(String(i + 1));
      });

      const rows = within(dayTimeGrid).getAllByRole('row');
      const headerRow = rows.find((row) => row.getAttribute('aria-rowindex') === '1');
      const allDayRow = rows.find((row) => row.getAttribute('aria-rowindex') === '2');
      const timeRow = rows.find((row) => row.getAttribute('aria-rowindex') === '3');
      expect(headerRow).not.to.equal(undefined);
      expect(allDayRow).not.to.equal(undefined);
      expect(timeRow).not.to.equal(undefined);

      const allDayCells = within(allDayRow!).getAllByRole('gridcell');
      expect(allDayCells.length).to.equal(7);
      allDayCells.forEach((cell, i) => {
        expect(cell.getAttribute('aria-colindex')).to.equal(String(i + 1));
      });

      const timeCells = within(timeRow!).getAllByRole('gridcell');
      expect(timeCells.length).to.equal(7);
      timeCells.forEach((cell, i) => {
        expect(cell.getAttribute('aria-colindex')).to.equal(String(i + 1));
      });
    });

    it('should name the day grid cells with a hidden label instead of a visible "All day" label', () => {
      const visibleDate = createDate('2025-05-04T00:00:00Z');
      render(<EventCalendar events={[]} visibleDate={visibleDate} view="week" />);

      expect(screen.queryByText('All day')).to.equal(null);

      const dayGridLabel = document.querySelector<HTMLElement>(
        `.${eventCalendarClasses.dayTimeGridAllDayEventsHeaderCell}`,
      );
      expect(dayGridLabel).not.to.equal(null);
      expect(dayGridLabel!.getAttribute('aria-hidden')).to.equal('true');
      expect(dayGridLabel!.getAttribute('role')).to.equal(null);

      const labelId = dayGridLabel!.id;
      expect(labelId.length).to.be.greaterThan(0);

      const allDayGridContainer = document.querySelector(
        `.${eventCalendarClasses.dayTimeGridAllDayEventsGrid}`,
      ) as HTMLElement;
      const allDayRow = within(allDayGridContainer).getByRole('row');
      const allDayCells = within(allDayRow).getAllByRole('gridcell', {
        name: /All-day and multi-day events/,
      });
      expect(allDayCells).to.have.length(7);
      allDayCells.forEach((cell) => {
        const labelledBy = cell.getAttribute('aria-labelledby') ?? '';
        expect(labelledBy.split(' ')).to.include(labelId);
      });
    });
  });

  describe('current time indicator', () => {
    it('renders one indicator per day when today is in view', () => {
      const visibleDate = createDate('2025-05-04T00:00:00Z');
      render(<EventCalendar events={[]} visibleDate={visibleDate} view="week" />);

      // The current time indicator is rendered once per day column when today is in view.
      expect(
        document.querySelectorAll(`.${eventCalendarClasses.dayTimeGridCurrentTimeIndicator}`),
      ).to.have.length(7);
    });

    it("doesn't render the current time indicator if today is not in view", () => {
      const visibleDate = createDate('2025-05-18T00:00:00Z');
      render(<EventCalendar events={[]} visibleDate={visibleDate} view="week" />);

      expect(
        document.querySelectorAll(`.${eventCalendarClasses.dayTimeGridCurrentTimeIndicator}`),
      ).to.have.length(0);
    });

    it('renders the current time indicator in the repeated last hour of a day', () => {
      // America/Santiago leaves summer time at the end of April 6th, 2024: 23:00 to 24:00 comes
      // twice, and 03:30 UTC is the second 23:30.
      vi.setSystemTime(new Date('2024-04-07T03:30:00Z'));
      render(
        <EventCalendar
          events={[]}
          visibleDate={new Date('2024-04-03T12:00:00Z')}
          displayTimezone="America/Santiago"
          view="week"
        />,
      );

      const todayColumn = document.querySelector(
        `.${eventCalendarClasses.dayTimeGridColumn}[data-current]`,
      );
      expect(todayColumn).not.to.equal(null);
      expect(
        todayColumn!.querySelector(`.${eventCalendarClasses.dayTimeGridCurrentTimeIndicator}`),
      ).not.to.equal(null);
    });

    it('respects flag: hides indicator when showCurrentTimeIndicator is false', () => {
      const visibleDate = createDate('2025-05-04T00:00:00Z');

      render(
        <EventCalendar
          events={[]}
          visibleDate={visibleDate}
          showCurrentTimeIndicator={false}
          view="week"
        />,
      );

      expect(
        document.querySelectorAll(`.${eventCalendarClasses.dayTimeGridCurrentTimeIndicator}`),
      ).to.have.length(0);
    });
  });

  describe('weekStartsOn preference', () => {
    const visibleDate = createDate('2025-01-08T00:00:00Z');

    function getFirstDayColumnHeader() {
      const grids = screen.getAllByRole('grid');
      const dayTimeGrid = grids.find(
        (grid) => grid.getAttribute('aria-rowcount') === '3',
      ) as HTMLElement;
      return within(dayTimeGrid).getAllByRole('columnheader')[0];
    }

    it('shows Sunday as the first column when weekStartsOn is 7', () => {
      render(
        <EventCalendar
          events={[]}
          visibleDate={visibleDate}
          view="week"
          defaultPreferences={{ weekStartsOn: 7 }}
        />,
      );

      expect(getFirstDayColumnHeader().getAttribute('aria-label')).to.match(/sunday/i);
    });

    it('shows Monday as the first column when weekStartsOn is 1', () => {
      render(
        <EventCalendar
          events={[]}
          visibleDate={visibleDate}
          view="week"
          defaultPreferences={{ weekStartsOn: 1 }}
        />,
      );

      expect(getFirstDayColumnHeader().getAttribute('aria-label')).to.match(/monday/i);
    });

    it('shows Saturday as the first column when weekStartsOn is 6', () => {
      render(
        <EventCalendar
          events={[]}
          visibleDate={visibleDate}
          view="week"
          defaultPreferences={{ weekStartsOn: 6 }}
        />,
      );

      expect(getFirstDayColumnHeader().getAttribute('aria-label')).to.match(/saturday/i);
    });

    it('starts the weeks on the first day of the week of the date locale by default', () => {
      render(
        <EventCalendar events={[]} visibleDate={visibleDate} view="week" dateLocale="fr-FR" />,
      );

      expect(getFirstDayColumnHeader().getAttribute('aria-label')).to.match(/^lundi/);
    });

    it('renders exactly 7 day columns regardless of weekStartsOn', () => {
      render(
        <EventCalendar
          events={[]}
          visibleDate={visibleDate}
          view="week"
          defaultPreferences={{ weekStartsOn: 1 }}
        />,
      );

      const grids = screen.getAllByRole('grid');
      const dayTimeGrid = grids.find(
        (grid) => grid.getAttribute('aria-rowcount') === '3',
      ) as HTMLElement;
      const headerCells = within(dayTimeGrid).getAllByRole('columnheader');
      expect(headerCells.length).to.equal(7);
    });
  });
  it("should name each cell with its number of events and make today's column the tab stop", () => {
    render(
      <EventCalendarProvider
        events={[
          EventBuilder.new().singleDay('2025-05-05T09:00:00Z').title('Standup').build(),
          EventBuilder.new().singleDay('2025-05-05T14:00:00Z').title('Review').build(),
        ]}
        resources={[]}
      >
        <EventDialogProvider>
          <WeekView />
        </EventDialogProvider>
      </EventCalendarProvider>,
    );

    const columns = Array.from(
      document.querySelectorAll<HTMLElement>(`.${eventCalendarClasses.dayTimeGridColumn}`),
    );
    expect(columns[1]).toHaveAccessibleName('Monday, May 5, has 2 events');
    expect(columns[2]).toHaveAccessibleName('Tuesday, May 6, has no events');
    expect(
      screen.getByRole('gridcell', {
        name: 'All-day and multi-day events Tuesday, May 6, has no events',
      }),
    ).not.to.equal(null);
    expect(
      screen.getAllByRole('gridcell').filter((cell) => cell.getAttribute('tabindex') === '0'),
    ).to.deep.equal([columns[0]]);
  });

  describe('keyboard navigation', () => {
    // A Wednesday, so today's column is not the first one.
    const { render: renderMidWeek } = createSchedulerRenderer({
      clockConfig: new Date('2025-05-07T12:00:00Z'),
    });

    function renderWeekView() {
      return renderMidWeek(
        <EventCalendarProvider
          events={[
            EventBuilder.new().singleDay('2025-05-07T09:00:00Z').title('Standup').build(),
            EventBuilder.new().singleDay('2025-05-07T14:00:00Z').title('Review').build(),
          ]}
          resources={[]}
        >
          <EventDialogProvider>
            <WeekView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );
    }

    function getColumns() {
      return Array.from(
        document.querySelectorAll<HTMLElement>(`.${eventCalendarClasses.dayTimeGridColumn}`),
      );
    }

    it("should make today's column the tab stop", () => {
      renderWeekView();

      expect(
        screen.getAllByRole('gridcell').filter((cell) => cell.getAttribute('tabindex') === '0'),
      ).to.deep.equal([getColumns()[3]]);
    });

    function renderControlledWeekView() {
      return renderMidWeek(
        <EventCalendarProvider
          events={[]}
          resources={[]}
          visibleDate={new Date('2025-05-07T12:00:00Z')}
        >
          <EventDialogProvider>
            <WeekView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );
    }

    function getTimeGridTabStops() {
      return getColumns().filter((column) => column.getAttribute('tabindex') === '0');
    }

    it('should keep the tab stop when the visible date changes within the week', () => {
      const { setProps } = renderControlledWeekView();

      act(() => {
        getColumns()[5].focus();
      });
      act(() => {
        (document.activeElement as HTMLElement).blur();
      });
      setProps({ visibleDate: new Date('2025-05-06T12:00:00Z') });

      expect(getTimeGridTabStops()).to.deep.equal([getColumns()[5]]);
    });

    it('should reset the tab stop when moving to another week', () => {
      const { setProps } = renderControlledWeekView();

      act(() => {
        getColumns()[5].focus();
      });
      act(() => {
        (document.activeElement as HTMLElement).blur();
      });
      setProps({ visibleDate: new Date('2025-05-14T12:00:00Z') });

      expect(getTimeGridTabStops()).to.deep.equal([getColumns()[0]]);
    });

    it('should move through the events of a time column with Enter, the arrow keys and Escape', async () => {
      const { user } = renderWeekView();
      const column = getColumns()[3];

      act(() => {
        column.focus();
      });
      await user.keyboard('{Enter}');
      expect(document.activeElement).to.equal(screen.getByRole('button', { name: /^Standup,/ }));

      await user.keyboard('{ArrowDown}');
      expect(document.activeElement).to.equal(screen.getByRole('button', { name: /^Review,/ }));

      await user.keyboard('{Escape}');
      expect(document.activeElement).to.equal(column);
    });

    it('should name each row of the grid', () => {
      renderWeekView();

      expect(screen.getAllByRole('row').map((row) => row.getAttribute('aria-label'))).to.deep.equal(
        ['Days', 'All-day and multi-day events', 'Timed events'],
      );
    });

    it('should name the grid with the visible days', () => {
      renderWeekView();

      expect(screen.getByRole('grid').getAttribute('aria-label')).to.match(
        /^May 4\s–\s10, 2025, events calendar$/,
      );
    });

    it('should move to the next and the previous week with Page Down and Page Up, keeping the focused column', async () => {
      const { user } = renderWeekView();

      act(() => {
        getColumns()[5].focus();
      });
      await user.keyboard('{PageDown}');

      expect(screen.getByRole('columnheader', { name: 'Friday, May 16' })).not.to.equal(null);
      expect(document.activeElement).to.equal(getColumns()[5]);
      expect(
        screen.getAllByRole('gridcell').filter((cell) => cell.getAttribute('tabindex') === '0'),
      ).to.deep.equal([getColumns()[5]]);

      await user.keyboard('{PageUp}{PageUp}');

      expect(screen.getByRole('columnheader', { name: 'Friday, May 2' })).not.to.equal(null);
      expect(document.activeElement).to.equal(getColumns()[5]);
    });
  });
});
