import * as React from 'react';
import { act, screen, waitFor, within } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import type { AnyEventCalendarStore } from 'test/utils/scheduler';
import { createSchedulerRenderer, EventBuilder, SchedulerStoreRunner } from 'test/utils/scheduler';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { AgendaView, StandaloneAgendaView } from '@mui/x-scheduler/agenda-view';
import { EventCalendar, eventCalendarClasses } from '@mui/x-scheduler/event-calendar';
import { describe, it, expect } from 'vitest';
import { isJSDOM } from 'test/utils/skipIf';
import { EventCalendarProvider } from '../../internals/components/EventCalendarProvider';
import { EventDialogProvider } from '../../internals/components/event-dialog';

const VISIBLE_DATE = new Date('2025-07-03T00:00:00Z');

// Thursday 3 has two events, Saturday 5 one, Tuesday 8 two, Wednesday 16 (next range) one.
const events = [
  EventBuilder.new().id('a').title('Alpha').singleDay('2025-07-03T09:00:00Z', 60).build(),
  EventBuilder.new().id('b').title('Bravo').singleDay('2025-07-03T11:00:00Z', 60).build(),
  EventBuilder.new().id('c').title('Charlie').singleDay('2025-07-05T09:00:00Z', 60).build(),
  EventBuilder.new().id('d').title('Delta').singleDay('2025-07-08T09:00:00Z', 60).build(),
  EventBuilder.new().id('e').title('Echo').singleDay('2025-07-08T11:00:00Z', 60).build(),
  EventBuilder.new().id('f').title('Foxtrot').singleDay('2025-07-16T09:00:00Z', 60).build(),
];

const getEvent = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title}`) });

// The cells are named after their day and their number of events.
const getDay = (date: string) => screen.getByRole('gridcell', { name: new RegExp(`^${date},`) });

function focusDay(date: string) {
  act(() => getDay(date).focus());
}

describe('AgendaView - keyboard navigation', () => {
  const { render } = createSchedulerRenderer({ clockConfig: new Date('2025-07-01Z') });

  type AgendaProps = Partial<React.ComponentProps<typeof StandaloneAgendaView>>;

  // A component, so `setProps` reaches the agenda.
  function AgendaBetweenButtons(props: AgendaProps) {
    return (
      <React.Fragment>
        <button type="button">Before</button>
        <StandaloneAgendaView
          events={events}
          resources={[]}
          // A controlled `visibleDate` replaces it.
          defaultVisibleDate={props.visibleDate == null ? VISIBLE_DATE : undefined}
          {...props}
        />
        <button type="button">After</button>
      </React.Fragment>
    );
  }

  function renderAgenda(props: AgendaProps = {}) {
    return render(<AgendaBetweenButtons {...props} />);
  }

  describe('tab sequence', () => {
    it('should make the cell of the first day the only tab stop when today is not displayed', () => {
      renderAgenda();

      const tabStops = screen.getByRole('grid').querySelectorAll('[tabindex="0"]');
      expect(tabStops).to.have.length(1);
      expect(tabStops[0]).to.equal(getDay('Thursday, July 3'));
    });

    it('should make the cell of today the tab stop when it is displayed', () => {
      renderAgenda({ defaultVisibleDate: new Date('2025-06-30T00:00:00Z') });

      expect(getDay('Tuesday, July 1')).to.have.attribute('tabindex', '0');
      expect(getDay('Monday, June 30')).to.have.attribute('tabindex', '-1');
    });

    it('should keep the events out of the tab sequence', () => {
      renderAgenda();

      expect(getEvent('Alpha')).to.have.attribute('tabindex', '-1');
      expect(getEvent('Delta')).to.have.attribute('tabindex', '-1');
    });

    it('should move into the agenda on its tab stop, and out of it with the next Tab', async () => {
      const { user } = renderAgenda();

      await user.click(screen.getByRole('button', { name: 'Before' }));
      await user.keyboard('{Tab}');
      expect(getDay('Thursday, July 3')).toHaveFocus();

      await user.keyboard('{Tab}');
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });

    it('should come back to the last focused day', async () => {
      const { user } = renderAgenda();

      await user.click(screen.getByRole('button', { name: 'Before' }));
      await user.keyboard('{Tab}{ArrowDown}{ArrowDown}');
      expect(getDay('Saturday, July 5')).toHaveFocus();

      await user.keyboard('{Tab}');
      await user.keyboard('{Shift>}{Tab}{/Shift}');
      expect(getDay('Saturday, July 5')).toHaveFocus();
    });

    it('should reset the tab stop to the first day when other days are displayed', async () => {
      const { setProps } = renderAgenda({ visibleDate: VISIBLE_DATE });

      // The third row, which the next days have too.
      focusDay('Saturday, July 5');
      await act(async () => {
        screen.getByRole('button', { name: 'After' }).focus();
      });

      setProps({ visibleDate: new Date('2025-07-15T00:00:00Z') });

      expect(getDay('Tuesday, July 15')).to.have.attribute('tabindex', '0');
      expect(getDay('Thursday, July 17')).to.have.attribute('tabindex', '-1');
    });

    it('should have a tab stop when the displayed days have no events', () => {
      renderAgenda({ events: [] });

      expect(getDay('Thursday, July 3')).to.have.attribute('tabindex', '0');
    });
  });

  describe('between the days', () => {
    it('should move to the next and the previous day with Arrow Down and Arrow Up, the days without events included', async () => {
      const { user } = renderAgenda();

      focusDay('Thursday, July 3');
      await user.keyboard('{ArrowDown}');
      expect(getDay('Friday, July 4')).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(getDay('Saturday, July 5')).toHaveFocus();

      await user.keyboard('{ArrowUp}');
      expect(getDay('Friday, July 4')).toHaveFocus();
    });

    it('should not move past the first and the last day', async () => {
      const { user } = renderAgenda();

      focusDay('Thursday, July 3');
      await user.keyboard('{ArrowUp}');
      expect(getDay('Thursday, July 3')).toHaveFocus();

      focusDay('Monday, July 14');
      await user.keyboard('{ArrowDown}');
      expect(getDay('Monday, July 14')).toHaveFocus();
    });

    it('should move to the first and the last day with Ctrl+Home and Ctrl+End', async () => {
      const { user } = renderAgenda();

      focusDay('Saturday, July 5');
      await user.keyboard('{Control>}{End}{/Control}');
      expect(getDay('Monday, July 14')).toHaveFocus();

      await user.keyboard('{Control>}{Home}{/Control}');
      expect(getDay('Thursday, July 3')).toHaveFocus();
    });

    it('should make the focused day the tab stop', async () => {
      const { user } = renderAgenda();

      focusDay('Thursday, July 3');
      await user.keyboard('{ArrowDown}');

      expect(getDay('Friday, July 4')).to.have.attribute('tabindex', '0');
      expect(getDay('Thursday, July 3')).to.have.attribute('tabindex', '-1');
    });
  });

  describe('showEmptyDaysInAgenda: false', () => {
    const hideEmptyDays = { defaultPreferences: { showEmptyDaysInAgenda: false } };

    it('should move between the days with events only, as the others are not displayed', async () => {
      const { user } = renderAgenda(hideEmptyDays);

      focusDay('Thursday, July 3');
      await user.keyboard('{ArrowDown}');
      expect(getDay('Saturday, July 5')).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(getDay('Tuesday, July 8')).toHaveFocus();
    });

    it('should move focus to the next day when the focused day loses its last event', async () => {
      const { setProps } = renderAgenda(hideEmptyDays);

      focusDay('Saturday, July 5');
      setProps({ events: events.filter((event) => event.id !== 'c') });

      await waitFor(() => {
        expect(getDay('Tuesday, July 8')).toHaveFocus();
      });
    });

    it('should move focus to the previous day when the focused last day loses its last event', async () => {
      // July 8 is the last day with events.
      const withoutJuly16 = events.filter((event) => event.id !== 'f');
      const { setProps } = renderAgenda({ ...hideEmptyDays, events: withoutJuly16 });

      focusDay('Tuesday, July 8');
      setProps({ events: withoutJuly16.filter((event) => event.id !== 'd' && event.id !== 'e') });

      await waitFor(() => {
        expect(getDay('Saturday, July 5')).toHaveFocus();
      });
    });

    it('should keep a cell to focus with Page Down when the next days have no events, and come back with Page Up', async () => {
      // No event after July 5.
      const { user } = renderAgenda({
        ...hideEmptyDays,
        events: events.filter((event) => ['a', 'b', 'c'].includes(event.id as string)),
      });

      focusDay('Thursday, July 3');
      await user.keyboard('{PageDown}');
      const emptyCell = await screen.findByRole('gridcell', { name: 'No upcoming events' });
      expect(emptyCell).toHaveFocus();
      expect(emptyCell).to.have.attribute('tabindex', '0');

      await user.keyboard('{PageUp}');
      await waitFor(() => {
        expect(getDay('Thursday, July 3')).toHaveFocus();
      });
    });
  });

  describe('Page Up and Page Down', () => {
    it('should display the next and the previous days and keep focus on the same row', async () => {
      const { user } = renderAgenda();

      focusDay('Friday, July 4');
      await user.keyboard('{PageDown}');
      await waitFor(() => {
        expect(getDay('Wednesday, July 16')).toHaveFocus();
      });

      await user.keyboard('{PageUp}');
      await waitFor(() => {
        expect(getDay('Friday, July 4')).toHaveFocus();
      });
    });

    it('should focus the last day when the next days are fewer', async () => {
      // Only the days with events are displayed: July 3, 5 and 8, then July 16.
      const { user } = renderAgenda({ defaultPreferences: { showEmptyDaysInAgenda: false } });

      focusDay('Tuesday, July 8');
      await user.keyboard('{PageDown}');
      await waitFor(() => {
        expect(getDay('Wednesday, July 16')).toHaveFocus();
      });
    });
  });

  describe('inside a day', () => {
    it('should move into the events with Enter, through them with the arrow keys, and back to the cell with Escape', async () => {
      const { user } = renderAgenda();

      focusDay('Thursday, July 3');
      await user.keyboard('{Enter}');
      expect(getEvent('Alpha')).toHaveFocus();

      await user.keyboard('{ArrowDown}');
      expect(getEvent('Bravo')).toHaveFocus();
      // Wraps around.
      await user.keyboard('{ArrowDown}');
      expect(getEvent('Alpha')).toHaveFocus();

      await user.keyboard('{Escape}');
      expect(getDay('Thursday, July 3')).toHaveFocus();
    });

    it('should move into the events and back with F2', async () => {
      const { user } = renderAgenda();

      focusDay('Tuesday, July 8');
      await user.keyboard('{F2}');
      expect(getEvent('Delta')).toHaveFocus();

      await user.keyboard('{F2}');
      expect(getDay('Tuesday, July 8')).toHaveFocus();
    });

    it('should move into a link event with Enter', async () => {
      const link = EventBuilder.new()
        .id('link')
        .title('Order 1042')
        .singleDay('2025-07-03T09:00:00Z', 60)
        .readOnly()
        .href('#order-1042')
        .build();
      const { user } = renderAgenda({ events: [link] });

      const linkElement = screen.getByRole('link', { name: /^Order 1042/ });
      expect(linkElement).to.have.attribute('tabindex', '-1');

      focusDay('Thursday, July 3');
      await user.keyboard('{Enter}');
      expect(linkElement).toHaveFocus();

      await user.keyboard('{Escape}');
      expect(getDay('Thursday, July 3')).toHaveFocus();
    });

    it('should stay on a day without events on Enter', async () => {
      const { user } = renderAgenda();

      focusDay('Friday, July 4');
      await user.keyboard('{Enter}');
      expect(getDay('Friday, July 4')).toHaveFocus();
    });

    it('should open the focused event with Enter', async () => {
      const { user } = render(
        <EventCalendar events={events} defaultVisibleDate={VISIBLE_DATE} defaultView="agenda" />,
      );

      act(() => getDay('Thursday, July 3').focus());
      await user.keyboard('{Enter}');
      expect(getEvent('Alpha')).toHaveFocus();
      await user.keyboard('{ArrowDown}{Enter}');

      expect(screen.getByRole('dialog')).not.to.equal(null);
    });
  });

  // The browser lays out and scrolls the agenda.
  describe.skipIf(isJSDOM)('scrolling', () => {
    it('should scroll the focused day into view', async () => {
      const { user } = render(
        <div style={{ height: 300 }}>
          <StandaloneAgendaView events={events} resources={[]} defaultVisibleDate={VISIBLE_DATE} />
        </div>,
      );
      const grid = screen.getByRole('grid');
      expect(grid.scrollHeight).to.be.greaterThan(grid.clientHeight);

      focusDay('Thursday, July 3');
      await user.keyboard('{Control>}{End}{/Control}');

      const lastDay = getDay('Monday, July 14');
      expect(lastDay).toHaveFocus();
      const gridRect = grid.getBoundingClientRect();
      const dayRect = lastDay.getBoundingClientRect();
      expect(dayRect.top).to.be.at.least(gridRect.top);
      expect(dayRect.bottom).to.be.at.most(gridRect.bottom + 1);
    });
  });

  describe('right-to-left', () => {
    function renderRtlAgenda() {
      return render(
        <ThemeProvider theme={createTheme({ direction: 'rtl' })}>
          <div dir="rtl">
            <StandaloneAgendaView
              events={events}
              resources={[]}
              defaultVisibleDate={VISIBLE_DATE}
            />
          </div>
        </ThemeProvider>,
      );
    }

    it('should move between the events with Arrow Left as the next one and Arrow Right as the previous one', async () => {
      const { user } = renderRtlAgenda();

      focusDay('Thursday, July 3');
      await user.keyboard('{Enter}');
      expect(getEvent('Alpha')).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(getEvent('Bravo')).toHaveFocus();
      await user.keyboard('{ArrowRight}');
      expect(getEvent('Alpha')).toHaveFocus();
    });

    it('should keep Arrow Up and Arrow Down between the days', async () => {
      const { user } = renderRtlAgenda();

      focusDay('Thursday, July 3');
      await user.keyboard('{ArrowDown}');
      expect(getDay('Friday, July 4')).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(getDay('Friday, July 4')).toHaveFocus();
    });
  });

  describe('loading', () => {
    function renderLoadingAgenda() {
      let store: AnyEventCalendarStore | null = null;
      const view = render(
        <EventCalendarProvider events={events} resources={[]} visibleDate={VISIBLE_DATE}>
          <EventDialogProvider>
            <AgendaView />
          </EventDialogProvider>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext as any}
            onMount={(instance) => {
              store = instance;
            }}
          />
        </EventCalendarProvider>,
      );
      act(() => {
        store!.set('isLoading', true);
      });
      return view;
    }

    // The events are unknown while loading.
    const getLoadingDay = (date: string) => screen.getByRole('gridcell', { name: date });

    it('should keep a tab stop and name the cells after their day only', () => {
      renderLoadingAgenda();

      expect(getLoadingDay('Thursday, July 3')).to.have.attribute('tabindex', '0');
      expect(
        getLoadingDay('Thursday, July 3').querySelector(`.${eventCalendarClasses.eventSkeleton}`),
      ).not.to.equal(null);
    });

    it('should move between the days and stay on the cell on Enter, as its events are not rendered', async () => {
      const { user } = renderLoadingAgenda();

      act(() => getLoadingDay('Thursday, July 3').focus());
      await user.keyboard('{ArrowDown}');
      expect(getLoadingDay('Friday, July 4')).toHaveFocus();
      await user.keyboard('{ArrowUp}');
      expect(getLoadingDay('Thursday, July 3')).toHaveFocus();

      // Thursday 3 has two events once loaded.
      await user.keyboard('{Enter}');
      expect(getLoadingDay('Thursday, July 3')).toHaveFocus();
      expect(screen.queryByRole('button', { name: /^Alpha/ })).to.equal(null);
    });
  });

  describe('ARIA', () => {
    it('should keep a custom name', () => {
      renderAgenda({ 'aria-label': 'Conference schedule' } as AgendaProps);

      expect(screen.getByRole('grid')).to.have.attribute('aria-label', 'Conference schedule');
    });

    it('should name the grid after the days it displays', () => {
      renderAgenda();

      // The range is formatted with thin spaces around its dash.
      expect(screen.getByRole('grid').getAttribute('aria-label')).to.match(
        /^July 3\s–\s14, 2025, events calendar$/,
      );
    });

    it('should render a row per day with the day header as its row header and the events in its cell', () => {
      renderAgenda();

      const row = getDay('Thursday, July 3').closest('[role="row"]') as HTMLElement;
      expect(within(row).getByRole('rowheader')).to.have.attribute(
        'aria-label',
        'Thursday, July 3',
      );
      expect(getDay('Thursday, July 3')).to.contain(getEvent('Alpha'));
      expect(getDay('Thursday, July 3')).to.contain(getEvent('Bravo'));
    });

    it('should name each cell after its day and its number of events', () => {
      renderAgenda();

      expect(screen.getByRole('gridcell', { name: 'Thursday, July 3, has 2 events' })).to.equal(
        getDay('Thursday, July 3'),
      );
      expect(screen.getByRole('gridcell', { name: 'Friday, July 4, has no events' })).to.equal(
        getDay('Friday, July 4'),
      );
    });

    it('should number the rows of the grid, the week numbers included', () => {
      renderAgenda({ defaultPreferences: { showWeekNumber: true } });

      const grid = screen.getByRole('grid');
      const rows = within(grid).getAllByRole('row');
      expect(grid).to.have.attribute('aria-rowcount', String(rows.length));
      rows.forEach((row, index) => {
        expect(row).to.have.attribute('aria-rowindex', String(index + 1));
      });
    });
  });
});
