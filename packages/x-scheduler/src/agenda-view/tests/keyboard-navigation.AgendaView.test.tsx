import * as React from 'react';
import { act, screen, within } from '@mui/internal-test-utils';
import { createSchedulerRenderer, EventBuilder } from 'test/utils/scheduler';
import { StandaloneAgendaView } from '@mui/x-scheduler/agenda-view';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import { describe, it, expect } from 'vitest';

const VISIBLE_DATE = new Date('2025-07-03T00:00:00Z');

// Thursday 3 has two events, Saturday 5 one, Tuesday 8 two; the days between have none.
const events = [
  EventBuilder.new().id('a').title('Alpha').singleDay('2025-07-03T09:00:00Z', 60).build(),
  EventBuilder.new().id('b').title('Bravo').singleDay('2025-07-03T11:00:00Z', 60).build(),
  EventBuilder.new().id('c').title('Charlie').singleDay('2025-07-05T09:00:00Z', 60).build(),
  EventBuilder.new().id('d').title('Delta').singleDay('2025-07-08T09:00:00Z', 60).build(),
  EventBuilder.new().id('e').title('Echo').singleDay('2025-07-08T11:00:00Z', 60).build(),
];

const getEvent = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title}`) });

function focusEvent(title: string) {
  act(() => getEvent(title).focus());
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
          visibleDate={VISIBLE_DATE}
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
    it('should make the first event the only tab stop of the agenda', () => {
      renderAgenda();

      const grid = screen.getByRole('grid');
      const tabStops = grid.querySelectorAll('[tabindex="0"]');
      expect(tabStops).to.have.length(1);
      expect(tabStops[0]).to.equal(getEvent('Alpha'));
    });

    it('should move into the agenda on the first event, and out of it with the next Tab', async () => {
      const { user } = renderAgenda();

      await user.click(screen.getByRole('button', { name: 'Before' }));
      await user.keyboard('{Tab}');
      expect(getEvent('Alpha')).toHaveFocus();

      await user.keyboard('{Tab}');
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });

    it('should come back to the last focused event', async () => {
      const { user } = renderAgenda();

      await user.click(screen.getByRole('button', { name: 'Before' }));
      await user.keyboard('{Tab}{ArrowDown}{ArrowDown}');
      expect(getEvent('Charlie')).toHaveFocus();

      await user.keyboard('{Tab}');
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();

      await user.keyboard('{Shift>}{Tab}{/Shift}');
      expect(getEvent('Charlie')).toHaveFocus();
    });

    it('should reset the tab stop to the first event when the visible dates change', async () => {
      const { user, setProps } = renderAgenda();

      await user.click(screen.getByRole('button', { name: 'Before' }));
      await user.keyboard('{Tab}{End}');
      expect(getEvent('Echo')).to.have.attribute('tabindex', '0');

      setProps({ visibleDate: new Date('2025-07-05T00:00:00Z') });

      expect(getEvent('Charlie')).to.have.attribute('tabindex', '0');
      expect(getEvent('Echo')).to.have.attribute('tabindex', '-1');
    });
  });

  describe('arrow keys', () => {
    it('should move to the next and the previous event across the days, skipping the days without events', async () => {
      const { user } = renderAgenda();

      focusEvent('Alpha');

      await user.keyboard('{ArrowDown}');
      expect(getEvent('Bravo')).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(getEvent('Charlie')).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(getEvent('Delta')).toHaveFocus();

      await user.keyboard('{ArrowUp}');
      expect(getEvent('Charlie')).toHaveFocus();
    });

    it('should not move past the first and the last event', async () => {
      const { user } = renderAgenda();

      focusEvent('Alpha');
      await user.keyboard('{ArrowUp}');
      expect(getEvent('Alpha')).toHaveFocus();

      focusEvent('Echo');
      await user.keyboard('{ArrowDown}');
      expect(getEvent('Echo')).toHaveFocus();
    });

    it('should not move with Arrow Left and Arrow Right', async () => {
      const { user } = renderAgenda();

      focusEvent('Bravo');
      await user.keyboard('{ArrowRight}');
      expect(getEvent('Bravo')).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(getEvent('Bravo')).toHaveFocus();
    });

    it('should make the focused event the tab stop', async () => {
      const { user } = renderAgenda();

      focusEvent('Alpha');
      await user.keyboard('{ArrowDown}');

      expect(getEvent('Bravo')).to.have.attribute('tabindex', '0');
      expect(getEvent('Alpha')).to.have.attribute('tabindex', '-1');
    });
  });

  describe('Home and End', () => {
    it('should move to the first and the last event of the agenda', async () => {
      const { user } = renderAgenda();

      focusEvent('Charlie');
      await user.keyboard('{End}');
      expect(getEvent('Echo')).toHaveFocus();

      await user.keyboard('{Home}');
      expect(getEvent('Alpha')).toHaveFocus();
    });
  });

  describe('Page Up and Page Down', () => {
    it('should move to the first event of the next and the previous day with events', async () => {
      const { user } = renderAgenda();

      focusEvent('Bravo');
      await user.keyboard('{PageDown}');
      expect(getEvent('Charlie')).toHaveFocus();
      await user.keyboard('{PageDown}');
      expect(getEvent('Delta')).toHaveFocus();

      focusEvent('Echo');
      await user.keyboard('{PageUp}');
      expect(getEvent('Charlie')).toHaveFocus();
      await user.keyboard('{PageUp}');
      expect(getEvent('Alpha')).toHaveFocus();
    });

    it('should not move before the first day or after the last day', async () => {
      const { user } = renderAgenda();

      focusEvent('Bravo');
      await user.keyboard('{PageUp}');
      expect(getEvent('Bravo')).toHaveFocus();

      focusEvent('Delta');
      await user.keyboard('{PageDown}');
      expect(getEvent('Delta')).toHaveFocus();
    });

    it('should not change the visible dates', async () => {
      const { user } = renderAgenda();

      focusEvent('Delta');
      await user.keyboard('{PageDown}');

      expect(screen.getByRole('rowgroup', { name: 'Thursday, July 3' })).not.to.equal(null);
    });
  });

  describe('ARIA', () => {
    it('should name the grid after the days it displays', () => {
      renderAgenda();

      // The range is formatted with thin spaces around its dash.
      expect(screen.getByRole('grid').getAttribute('aria-label')).to.match(
        /^July 3\s–\s14, 2025, events calendar$/,
      );
    });

    it('should name each day group after its date, with the day header as the row header of its first row', () => {
      renderAgenda();

      const day = screen.getByRole('rowgroup', { name: 'Thursday, July 3' });
      const rows = within(day).getAllByRole('row');
      expect(rows).to.have.length(2);
      expect(within(rows[0]).getByRole('rowheader')).to.have.attribute(
        'aria-label',
        'Thursday, July 3',
      );
      expect(within(rows[0]).getByRole('gridcell')).to.contain(getEvent('Alpha'));
      expect(within(rows[1]).queryByRole('rowheader')).to.equal(null);
      expect(within(rows[1]).getByRole('gridcell')).to.contain(getEvent('Bravo'));
    });

    it('should render a row with its header for a day without events', () => {
      renderAgenda();

      const day = screen.getByRole('rowgroup', { name: 'Friday, July 4' });
      const rows = within(day).getAllByRole('row');
      expect(rows).to.have.length(1);
      expect(within(rows[0]).getByRole('rowheader')).not.to.equal(null);
      expect(within(rows[0]).getByRole('gridcell')).to.have.text('');
    });

    it('should number the rows of the grid, the days without events and the week numbers included', () => {
      renderAgenda({ defaultPreferences: { showWeekNumber: true } });

      const grid = screen.getByRole('grid');
      const rows = within(grid).getAllByRole('row');
      expect(grid).to.have.attribute('aria-rowcount', String(rows.length));
      rows.forEach((row, index) => {
        expect(row).to.have.attribute('aria-rowindex', String(index + 1));
      });
    });
  });

  describe('in the Event Calendar', () => {
    it('should open the event with Enter', async () => {
      const { user } = render(
        <EventCalendar events={events} visibleDate={VISIBLE_DATE} view="agenda" />,
      );

      focusEvent('Bravo');
      await user.keyboard('{Enter}');

      expect(screen.getByRole('dialog')).not.to.equal(null);
    });
  });
});
