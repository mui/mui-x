import * as React from 'react';
import { act, screen, fireEvent, waitFor, within } from '@mui/internal-test-utils';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import {
  createMatchMedia,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
  ResourceBuilder,
} from 'test/utils/scheduler';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getEventElement, getEventRow, mockAllEventRowBounds } from './dependencyTestUtils';

const engineering = ResourceBuilder.new().build();
const design = ResourceBuilder.new().build();

describe('EventTimelinePremium - Context menu', () => {
  const { renderSettled } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  const originalMatchMedia = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = createMatchMedia(false);
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('should close the menu when its event is removed', async () => {
    const event = EventBuilder.new()
      .title('Team Standup')
      .singleDay('2025-07-03T09:00:00Z', 60)
      .resource(engineering)
      .build();
    const { setProps } = await renderSettled(
      <EventTimelinePremium
        resources={[engineering]}
        events={[event]}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        preset="dayAndMonth"
        presets={['dayAndMonth']}
      />,
    );

    fireEvent.contextMenu(getEventElement('Team Standup'));
    expect(screen.getByRole('menu')).not.to.equal(null);

    setProps({ events: [] });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
  });

  describe('focus', () => {
    const event = EventBuilder.new()
      .title('Team Standup')
      .singleDay('2025-07-03T09:00:00Z', 60)
      .resource(engineering)
      .build();

    function getEventRow() {
      return getEventElement('Team Standup').parentElement!.closest<HTMLElement>('[tabindex]')!;
    }

    it('should move focus to the event row after Delete', async () => {
      function StatefulTimeline() {
        const [events, setEvents] = React.useState([event]);
        return (
          <EventTimelinePremium
            resources={[engineering]}
            events={events}
            onEventsChange={setEvents}
            visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            preset="dayAndMonth"
            presets={['dayAndMonth']}
          />
        );
      }
      await renderSettled(<StatefulTimeline />);
      const row = getEventRow();

      fireEvent.contextMenu(getEventElement('Team Standup'));
      fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));
      const dialog = screen.queryByRole('dialog', { name: /delete this event/i });
      if (dialog) {
        fireEvent.click(within(dialog).getByRole('button', { name: 'Delete event' }));
      }

      await waitFor(() => {
        expect(document.activeElement).to.equal(row);
      });
    });

    it('should move focus to the event row when the event is removed while its menu is open', async () => {
      const { setProps } = await renderSettled(
        <EventTimelinePremium
          resources={[engineering]}
          events={[event]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndMonth"
          presets={['dayAndMonth']}
        />,
      );
      const row = getEventRow();
      await act(async () => {
        getEventElement('Team Standup').focus();
      });
      fireEvent.contextMenu(getEventElement('Team Standup'));

      setProps({ events: [] });

      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
      await waitFor(() => {
        expect(document.activeElement).to.equal(row);
      });
    });

    it('should move focus to the event row when the focused event is removed', async () => {
      const { setProps } = await renderSettled(
        <EventTimelinePremium
          resources={[engineering]}
          events={[event]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndMonth"
          presets={['dayAndMonth']}
        />,
      );
      const row = getEventRow();
      await act(async () => {
        getEventElement('Team Standup').focus();
      });

      setProps({ events: [] });

      await waitFor(() => {
        expect(document.activeElement).to.equal(row);
      });
    });
  });

  describe('grid context menu', () => {
    it('should start the creation at the right-clicked time and row when New event is clicked', async () => {
      const onEventEditingStart = vi.fn();
      await renderSettled(
        <EventTimelinePremium
          resources={[engineering, design]}
          events={[]}
          displayTimezone="UTC"
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
          onEventEditingStart={onEventEditingStart}
        />,
      );
      // 4 days of 1440 minutes: 1px per axis minute.
      mockAllEventRowBounds(4 * 1440);

      // 14:10 on the second day of the axis.
      fireEvent.contextMenu(getEventRow(String(design.id)), { clientX: 1440 + 14 * 60 + 10 });
      expect(screen.getByRole('menu', { name: 'Grid actions' })).not.to.equal(null);
      fireEvent.click(screen.getByRole('menuitem', { name: 'New event' }));

      expect(onEventEditingStart.mock.calls.length).to.equal(1);
      const [occurrence, eventDetails] = onEventEditingStart.mock.calls[0];
      expect(eventDetails.reason).to.equal('creation');
      expect(occurrence.resource).to.equal(design.id);
      // Floored to the creation precision, like a click.
      expect(new Date(occurrence.start.epochMilliseconds).toISOString()).to.equal(
        '2025-07-04T14:00:00.000Z',
      );
    });

    it('should open the menu on Shift+F10 of a focused row and create the event in that row', async () => {
      const onEventEditingStart = vi.fn();
      await renderSettled(
        <EventTimelinePremium
          resources={[engineering, design]}
          events={[]}
          displayTimezone="UTC"
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
          onEventEditingStart={onEventEditingStart}
        />,
      );
      const row = getEventRow(String(design.id));
      act(() => row.focus());

      fireEvent.keyDown(row, { key: 'F10', shiftKey: true });
      expect(screen.getByRole('menu', { name: 'Grid actions' })).not.to.equal(null);
      fireEvent.click(screen.getByRole('menuitem', { name: 'New event' }));

      expect(onEventEditingStart.mock.calls.length).to.equal(1);
      const [occurrence, eventDetails] = onEventEditingStart.mock.calls[0];
      expect(eventDetails.reason).to.equal('creation');
      expect(occurrence.resource).to.equal(design.id);
      // The first visible hour, like Enter on the row.
      expect(new Date(occurrence.start.epochMilliseconds).toISOString()).to.equal(
        '2025-07-03T00:00:00.000Z',
      );
    });

    it('should open the event context menu, not the grid one, on right-click of an event', async () => {
      const event = EventBuilder.new()
        .title('Team Standup')
        .singleDay('2025-07-03T09:00:00Z', 60)
        .resource(engineering)
        .build();
      await renderSettled(
        <EventTimelinePremium
          resources={[engineering]}
          events={[event]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndMonth"
          presets={['dayAndMonth']}
        />,
      );

      fireEvent.contextMenu(getEventElement('Team Standup'));

      expect(screen.getByRole('menu', { name: 'Event actions' })).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'New event' })).to.equal(null);
    });

    it.each([
      ['event creation is disabled', { eventCreation: false }],
      [
        'allDay is read-only on a preset without hours',
        { eventModelStructure: { allDay: { getter: () => false } } },
      ],
      ['resource is read-only', { eventModelStructure: { resource: { getter: () => undefined } } }],
    ] as const)('should keep the native menu when %s', async (_, props) => {
      await renderSettled(
        <EventTimelinePremium
          resources={[engineering]}
          events={[]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndMonth"
          presets={['dayAndMonth']}
          {...props}
        />,
      );

      expect(fireEvent.contextMenu(getEventRow(String(engineering.id)))).to.equal(true);
      expect(screen.queryByRole('menu')).to.equal(null);
    });
  });
});
