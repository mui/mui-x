import * as React from 'react';
import { act, screen, fireEvent, waitFor, within } from '@mui/internal-test-utils';
import { dependenciesFeature } from '@mui/x-scheduler-premium/dependencies';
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
import {
  buildDependency,
  getEventElement,
  getEventRow,
  mockAllEventRowBounds,
} from './dependencyTestUtils';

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
    const event = EventBuilder.new()
      .id('standup')
      .title('Team Standup')
      .singleDay('2025-07-03T09:00:00Z', 60)
      .resource(engineering)
      .build();

    async function chooseEventAction(element: HTMLElement, name: string) {
      fireEvent.contextMenu(element);
      fireEvent.click(screen.getByRole('menuitem', { name }));
      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
    }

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

    it.each(['Copy', 'Cut'])(
      'should keep the clicked time for a timed %s when new events are all-day',
      async (action) => {
        const onEventsChange = vi.fn();
        await renderSettled(
          <EventTimelinePremium
            resources={[engineering, design]}
            events={[event]}
            displayTimezone="UTC"
            visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            preset="dayAndMonth"
            presets={['dayAndMonth']}
            eventCreation={{ duration: 2, durationUnit: 'day' }}
            onEventsChange={onEventsChange}
          />,
        );
        // The preset shows eight weeks, with one pixel per minute here.
        mockAllEventRowBounds(56 * 1440);

        await chooseEventAction(getEventElement('Team Standup'), action);
        fireEvent.contextMenu(getEventRow(design.id), { clientX: 1440 + 14 * 60 });
        fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

        const events = onEventsChange.mock.lastCall![0];
        const pasted = events[events.length - 1];
        expect(events).to.have.length(action === 'Copy' ? 2 : 1);
        expect(pasted.id === event.id).to.equal(action === 'Cut');
        expect(pasted.resource).to.equal(design.id);
        expect(pasted.start).to.equal('2025-07-04T14:00:00.000Z');
        expect(pasted.end).to.equal('2025-07-04T15:00:00.000Z');
      },
    );

    it('should keep New event but omit Paste on a read-only destination', async () => {
      const readOnlyResource = ResourceBuilder.new().areEventsReadOnly().build();
      await renderSettled(
        <EventTimelinePremium
          resources={[engineering, readOnlyResource]}
          events={[event]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
        />,
      );
      mockAllEventRowBounds(4 * 1440);

      await chooseEventAction(getEventElement('Team Standup'), 'Copy');
      fireEvent.contextMenu(getEventRow(readOnlyResource.id), { clientX: 14 * 60 });

      expect(screen.getByRole('menuitem', { name: 'New event' })).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'Paste' })).to.equal(null);
    });

    it('should paste a cut event only on a writable row when `eventCreation` is `false`', async () => {
      const onEventsChange = vi.fn();
      const readOnlyResource = ResourceBuilder.new().areEventsReadOnly().build();
      await renderSettled(
        <EventTimelinePremium
          resources={[engineering, readOnlyResource, design]}
          events={[event]}
          displayTimezone="UTC"
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
          eventCreation={false}
          onEventsChange={onEventsChange}
        />,
      );
      mockAllEventRowBounds(4 * 1440);
      await chooseEventAction(getEventElement('Team Standup'), 'Cut');

      const clientX = 1440 + 14 * 60 + 10;
      fireEvent.contextMenu(getEventRow(readOnlyResource.id), { clientX });
      expect(screen.queryByRole('menu')).to.equal(null);

      fireEvent.contextMenu(getEventRow(design.id), { clientX });
      expect(screen.queryByRole('menuitem', { name: 'New event' })).to.equal(null);
      fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      expect(onEventsChange.mock.calls[0][0]).to.deep.equal([
        {
          ...event,
          resource: design.id,
          start: '2025-07-04T14:00:00.000Z',
          end: '2025-07-04T15:00:00.000Z',
        },
      ]);
    });

    it.each(['Copy', 'Cut'])(
      'should keep the day count and replace only the selected resource on %s and Paste',
      async (action) => {
        const onEventsChange = vi.fn();
        const marketing = ResourceBuilder.new().build();
        const retreat = EventBuilder.new()
          .title('Team Retreat')
          .span('2025-07-03', '2025-07-05', { allDay: true })
          .resources([engineering, design])
          .build();
        await renderSettled(
          <EventTimelinePremium
            resources={[engineering, design, marketing]}
            events={[retreat]}
            displayTimezone="UTC"
            visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            preset="dayAndHour"
            presets={['dayAndHour']}
            onEventsChange={onEventsChange}
          />,
        );
        mockAllEventRowBounds(4 * 1440);

        await chooseEventAction(within(getEventRow(design.id)).getByText('Team Retreat'), action);
        fireEvent.contextMenu(getEventRow(marketing.id), { clientX: 1440 + 14 * 60 });
        fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

        expect(onEventsChange.mock.calls.length).to.equal(1);
        const events = onEventsChange.mock.calls[0][0];
        expect(events).to.have.length(action === 'Copy' ? 2 : 1);
        const pasted = events[events.length - 1];
        expect(pasted.resource).to.deep.equal([engineering.id, marketing.id]);
        expect(pasted.allDay).to.equal(true);
        expect(pasted.start).to.equal('2025-07-04');
        expect(pasted.end).to.equal('2025-07-06');
      },
    );

    it.each([
      { resource: [engineering.id], type: 'an array' },
      { resource: engineering.id, type: 'a single ID' },
    ])(
      'should not paste after the source row is removed and the remaining resource is $type',
      async ({ resource }) => {
        const marketing = ResourceBuilder.new().build();
        const meeting = { ...event, resource: [engineering.id, design.id] };
        const { setProps } = await renderSettled(
          <EventTimelinePremium
            resources={[engineering, design, marketing]}
            events={[meeting]}
            visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            preset="dayAndHour"
            presets={['dayAndHour']}
            eventCreation={false}
          />,
        );
        mockAllEventRowBounds(4 * 1440);

        await chooseEventAction(within(getEventRow(design.id)).getByText('Team Standup'), 'Cut');
        setProps({ events: [{ ...meeting, resource }] });
        fireEvent.contextMenu(getEventRow(marketing.id), { clientX: 14 * 60 });

        expect(screen.queryByRole('menu')).to.equal(null);
      },
    );

    it('should close Paste if the destination row is removed', async () => {
      const { setProps } = await renderSettled(
        <EventTimelinePremium
          resources={[engineering, design]}
          events={[event]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
          eventCreation={false}
        />,
      );
      mockAllEventRowBounds(4 * 1440);

      await chooseEventAction(getEventElement('Team Standup'), 'Cut');
      fireEvent.contextMenu(getEventRow(design.id), { clientX: 14 * 60 });
      expect(screen.getByRole('menuitem', { name: 'Paste' })).not.to.equal(null);

      setProps({ resources: [engineering] });

      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
    });

    it('should move a secondary resource to a read-only row when the event overrides readOnly', async () => {
      const onEventsChange = vi.fn();
      const room = ResourceBuilder.new().areEventsReadOnly().build();
      const meeting = { ...event, resource: [engineering.id, design.id], readOnly: false };
      await renderSettled(
        <EventTimelinePremium
          resources={[engineering, design, room]}
          events={[meeting]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
          eventCreation={false}
          onEventsChange={onEventsChange}
        />,
      );
      mockAllEventRowBounds(4 * 1440);

      await chooseEventAction(within(getEventRow(design.id)).getByText('Team Standup'), 'Cut');
      fireEvent.contextMenu(getEventRow(room.id), { clientX: 14 * 60 });
      fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      const [moved] = onEventsChange.mock.calls[0][0];
      expect(moved.id).to.equal(meeting.id);
      expect(moved.resource).to.deep.equal([engineering.id, room.id]);
    });

    it('should allow a copy on the same row when the resource has no setter', async () => {
      const onEventsChange = vi.fn();
      await renderSettled(
        <EventTimelinePremium
          resources={[engineering, design]}
          events={[event]}
          eventModelStructure={{ resource: { getter: (item) => item.resource } }}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
          onEventsChange={onEventsChange}
        />,
      );
      mockAllEventRowBounds(4 * 1440);

      await chooseEventAction(getEventElement('Team Standup'), 'Copy');
      fireEvent.contextMenu(getEventRow(design.id), { clientX: 14 * 60 });
      expect(screen.queryByRole('menu')).to.equal(null);

      fireEvent.contextMenu(getEventRow(engineering.id), { clientX: 14 * 60 });
      expect(screen.queryByRole('menuitem', { name: 'New event' })).to.equal(null);
      fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      const events = onEventsChange.mock.calls[0][0];
      expect(events).to.have.length(2);
      expect(events[1].id).not.to.equal(event.id);
      expect(events[1].resource).to.equal(engineering.id);
    });

    it('should recheck the destination row even if the primary resource stays writable', async () => {
      const room = ResourceBuilder.new().areEventsReadOnly(false).build();
      const meeting = { ...event, resource: [room.id, design.id] };
      const { setProps } = await renderSettled(
        <EventTimelinePremium
          resources={[room, design, engineering]}
          events={[meeting]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
          eventCreation={false}
        />,
      );
      mockAllEventRowBounds(4 * 1440);

      await chooseEventAction(within(getEventRow(design.id)).getByText('Team Standup'), 'Cut');
      fireEvent.contextMenu(getEventRow(engineering.id), { clientX: 14 * 60 });
      expect(screen.getByRole('menuitem', { name: 'Paste' })).not.to.equal(null);

      setProps({ readOnly: true });

      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
    });

    it('should omit Paste when moving the event would push a read-only successor', async () => {
      const successor = EventBuilder.new()
        .id('review')
        .title('Review')
        .singleDay('2025-07-03T10:00:00Z', 60)
        .resource(engineering)
        .readOnly()
        .build();
      const onEventsChange = vi.fn();
      await renderSettled(
        <EventTimelinePremium
          resources={[engineering]}
          events={[event, successor]}
          features={{ dependencies: dependenciesFeature }}
          dependencies={[buildDependency('dep-1', 'standup', 'review')]}
          displayTimezone="UTC"
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
          eventCreation={false}
          onEventsChange={onEventsChange}
        />,
      );
      mockAllEventRowBounds(4 * 1440);
      await chooseEventAction(getEventElement('Team Standup'), 'Cut');

      const row = getEventRow(engineering.id);
      fireEvent.contextMenu(row, { clientX: 11 * 60 });
      expect(screen.queryByRole('menu')).to.equal(null);
      expect(onEventsChange.mock.calls.length).to.equal(0);

      fireEvent.contextMenu(row, { clientX: 8 * 60 });
      expect(screen.getByRole('menuitem', { name: 'Paste' })).not.to.equal(null);
    });

    it('should use the new preset when reopening the row menu from the keyboard', async () => {
      const onEventEditingStart = vi.fn();
      const { setProps } = await renderSettled(
        <EventTimelinePremium
          resources={[engineering, design]}
          events={[]}
          displayTimezone="UTC"
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour', 'dayAndMonth']}
          eventCreation={{ duration: 2, durationUnit: 'day' }}
          onEventEditingStart={onEventEditingStart}
        />,
      );
      const row = getEventRow(design.id);
      act(() => row.focus());
      fireEvent.keyDown(row, { key: 'F10', shiftKey: true });
      const create = screen.getByRole('menuitem', { name: 'New event' });

      setProps({ preset: 'dayAndMonth' });
      fireEvent.click(create);
      expect(onEventEditingStart).not.toHaveBeenCalled();
      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });

      const updatedRow = getEventRow(design.id);
      act(() => updatedRow.focus());
      fireEvent.keyDown(updatedRow, { key: 'F10', shiftKey: true });
      fireEvent.click(screen.getByRole('menuitem', { name: 'New event' }));

      const [occurrence] = onEventEditingStart.mock.calls[0];
      expect(occurrence.allDay).to.equal(true);
      expect(occurrence.resource).to.equal(design.id);
      expect(new Date(occurrence.start.epochMilliseconds).toISOString()).to.equal(
        '2025-07-03T00:00:00.000Z',
      );
      expect(new Date(occurrence.end.epochMilliseconds).toISOString()).to.equal(
        '2025-07-05T00:00:00.000Z',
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
