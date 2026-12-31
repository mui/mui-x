import * as React from 'react';
import { act, screen, fireEvent, waitFor } from '@mui/internal-test-utils';
import { createMatchMedia, createSchedulerRenderer, EventBuilder } from 'test/utils/scheduler';
import { StandaloneDayView } from '@mui/x-scheduler/day-view';
import { StandaloneAgendaView } from '@mui/x-scheduler/agenda-view';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mergeProps } from '@base-ui/react/merge-props';
import type { WithBaseUIEvent } from '@base-ui/react/internals/types';
import { EventCalendarProvider } from '../EventCalendarProvider';
import { EventDialogProvider } from '../event-dialog';
import { EventContextMenuTrigger } from './index';

describe('EventContextMenu', () => {
  const { render } = createSchedulerRenderer({ clockConfig: new Date('2025-07-03Z') });

  const originalMatchMedia = window.matchMedia;
  beforeEach(() => {
    // Fine pointer: clicking (or activating) an event opens the dialog directly, no armed toolbar
    // to interfere with the context menu's own click/keyboard handling.
    window.matchMedia = createMatchMedia(false);
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  function renderEvent(onEventsChange = vi.fn(), extraProps: Record<string, unknown> = {}) {
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .build();

    const { setProps } = render(
      <StandaloneDayView
        events={[event]}
        resources={[]}
        onEventsChange={onEventsChange}
        {...extraProps}
      />,
    );

    return { onEventsChange, setProps, event };
  }

  function getEvent(name: RegExp | string = /Morning Meeting/i): HTMLElement {
    return screen.getByRole('button', { name });
  }

  // `events` is a fully-controlled prop (the store warns if nothing feeds `onEventsChange` back
  // into it) — `renderEvent`'s fixed array intentionally never does, since most tests here only
  // assert on the `onEventsChange` call args. Deleting through it never actually removes the
  // event from the DOM, so it can't exercise what happens once an occurrence really unmounts.
  function renderStatefulEvent(extraProps: Record<string, unknown> = {}) {
    const initialEvent = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .build();

    function StatefulDayView() {
      const [events, setEvents] = React.useState<SchedulerEvent[]>([initialEvent]);
      return (
        <StandaloneDayView
          events={events}
          resources={[]}
          onEventsChange={setEvents}
          {...extraProps}
        />
      );
    }

    render(<StatefulDayView />);
  }

  it('should open the menu with Edit and Delete on right-click', () => {
    renderEvent();

    fireEvent.contextMenu(getEvent());

    expect(screen.getByRole('menu')).not.to.equal(null);
    expect(screen.getByRole('menuitem', { name: /edit/i })).not.to.equal(null);
    expect(screen.getByRole('menuitem', { name: /delete/i })).not.to.equal(null);
  });

  it.each([
    { name: 'Shift+F10', key: 'F10', shiftKey: true },
    { name: 'the Menu key', key: 'ContextMenu', shiftKey: false },
  ])('should open the menu anchored to the event on $name', ({ key, shiftKey }) => {
    renderEvent();
    const event = getEvent();
    act(() => event.focus());

    fireEvent.keyDown(event, { key, shiftKey });

    expect(screen.getByRole('menu')).not.to.equal(null);
    expect(screen.queryByRole('textbox', { name: /Event title/i })).to.equal(null);
  });

  it('should offer Cut but not Duplicate or Copy when event creation is disabled', () => {
    renderEvent(vi.fn(), { eventCreation: false });
    const event = getEvent();
    act(() => event.focus());

    fireEvent.keyDown(event, { key: 'F10', shiftKey: true });

    expect(screen.getByRole('menuitem', { name: 'Cut' })).not.to.equal(null);
    expect(screen.queryByRole('menuitem', { name: 'Copy' })).to.equal(null);
    expect(screen.queryByRole('menuitem', { name: 'Duplicate' })).to.equal(null);
  });

  it('should duplicate an event only once when the menu item is double-clicked', () => {
    renderStatefulEvent();
    fireEvent.contextMenu(getEvent());
    const duplicate = screen.getByRole('menuitem', { name: 'Duplicate' });

    fireEvent.click(duplicate);
    fireEvent.click(duplicate);

    expect(screen.getAllByRole('button', { name: /Morning Meeting/i })).to.have.length(2);
  });

  it('should ignore a click on Duplicate after Escape closes the menu', () => {
    const { onEventsChange } = renderEvent();
    fireEvent.contextMenu(getEvent());
    const duplicate = screen.getByRole('menuitem', { name: 'Duplicate' });

    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Edit event' }), { key: 'Escape' });
    fireEvent.click(duplicate);

    expect(onEventsChange).not.toHaveBeenCalled();
  });

  it('should close the menu when the event time changes and duplicate the new time on retry', async () => {
    const { event, setProps, onEventsChange } = renderEvent();
    fireEvent.contextMenu(getEvent());

    setProps({ events: [{ ...event }] });
    const duplicate = screen.getByRole('menuitem', { name: 'Duplicate' });

    const end = '2025-07-03T12:00:00.000Z';
    setProps({ events: [{ ...event, end }] });
    fireEvent.click(duplicate);
    expect(onEventsChange).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });

    fireEvent.contextMenu(getEvent());
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));

    expect(onEventsChange.mock.calls.length).to.equal(1);
    const events = onEventsChange.mock.calls[0][0];
    expect(events).to.have.length(2);
    expect(events[1].end).to.equal(end);
  });

  it('should restore focus if a resource change removes the focused Duplicate item', async () => {
    const { setProps, event } = renderEvent(vi.fn(), {
      resources: [{ id: 'booked', title: 'Booked', areEventsReadOnly: true }],
    });
    const trigger = getEvent();
    act(() => trigger.focus());

    fireEvent.keyDown(trigger, { key: 'F10', shiftKey: true });
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Edit event' }), { key: 'ArrowDown' });
    expect(document.activeElement).to.equal(screen.getByRole('menuitem', { name: 'Duplicate' }));

    setProps({ events: [{ ...event, resource: 'booked' }] });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
    expect(document.activeElement).to.equal(trigger);

    fireEvent.contextMenu(trigger);
    expect(screen.getByRole('menuitem', { name: 'Show details' })).not.to.equal(null);
    expect(screen.queryByRole('menuitem', { name: 'Duplicate' })).to.equal(null);
  });

  it('should allow Cut but not Copy or Duplicate when a custom ID has no setter', () => {
    const booking = {
      bookingId: 'reservation',
      title: 'Morning Meeting',
      start: '2025-07-03T10:00:00Z',
      end: '2025-07-03T11:00:00Z',
    };
    render(
      <StandaloneDayView
        events={[booking]}
        resources={[]}
        eventModelStructure={{ id: { getter: (item) => item.bookingId } }}
      />,
    );

    fireEvent.contextMenu(getEvent());

    expect(screen.queryByRole('menuitem', { name: /Duplicate|Copy/ })).to.equal(null);
    expect(screen.getByRole('menuitem', { name: 'Cut' })).not.to.equal(null);
  });

  it('should omit clipboard actions when the start date has no setter', () => {
    renderEvent(vi.fn(), {
      eventModelStructure: { start: { getter: (event: SchedulerEvent) => event.start } },
    });

    fireEvent.contextMenu(getEvent());

    expect(screen.queryByRole('menuitem', { name: /Duplicate|Copy|Cut/ })).to.equal(null);
  });

  it('should keep the menu anchored to the event when the browser also fires contextmenu for the key', () => {
    renderEvent();
    const event = getEvent();
    act(() => event.focus());

    fireEvent.keyDown(event, { key: 'ContextMenu' });
    const paper = screen.getByRole('menu').parentElement!;
    const { top, left } = paper.style;

    // Not moved to the pointer.
    expect(fireEvent.contextMenu(event, { clientX: 500, clientY: 400 })).to.equal(false);
    expect([paper.style.top, paper.style.left]).to.deep.equal([top, left]);
    // Nor the browser menu once focus is in the menu.
    expect(fireEvent.contextMenu(screen.getAllByRole('menuitem')[0])).to.equal(false);
  });

  it('should open the menu at the pointer on a right-click after the keyboard opened it', async () => {
    renderEvent();
    const event = getEvent();
    event.focus();

    fireEvent.keyDown(event, { key: 'F10', shiftKey: true });
    fireEvent.keyDown(screen.getAllByRole('menuitem')[0], { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });

    fireEvent.contextMenu(event, { clientX: 500, clientY: 400 });

    expect(screen.getByRole('menu').parentElement!.style.top).to.equal('396px');
  });

  it.each([
    { name: 'Enter', key: 'Enter' },
    { name: 'Space', key: ' ' },
  ])('should open Edit directly on $name', ({ key }) => {
    renderEvent();
    const event = getEvent();
    event.focus();

    fireEvent.keyDown(event, { key });
    // Base UI's `useButton` clicks on key down for Enter and on key up for Space.
    if (key === ' ') {
      fireEvent.keyUp(event, { key });
    }

    expect(screen.getByRole('textbox', { name: /Event title/i })).not.to.equal(null);
    expect(screen.queryByRole('menu')).to.equal(null);
  });

  it('should not open the menu when the content of the event cancels the key', () => {
    renderEvent();
    const event = getEvent();
    event.focus();
    event.addEventListener('keydown', (nativeEvent) => nativeEvent.preventDefault());

    fireEvent.keyDown(event, { key: 'F10', shiftKey: true });

    expect(screen.queryByRole('menu')).to.equal(null);
  });

  it('should not open the menu when the event cancels the key with `preventBaseUIHandler`', () => {
    const occurrence = EventBuilder.new().title('Morning Meeting').toOccurrence();

    function Event(props: WithBaseUIEvent<React.ComponentProps<'button'>>) {
      return <button type="button" {...mergeProps<'button'>({ onKeyDown: () => {} }, props)} />;
    }

    render(
      <EventCalendarProvider events={[]} resources={[]}>
        <EventDialogProvider>
          <EventContextMenuTrigger occurrence={occurrence}>
            <Event onKeyDown={(event) => event.preventBaseUIHandler()}>Morning Meeting</Event>
          </EventContextMenuTrigger>
        </EventDialogProvider>
      </EventCalendarProvider>,
    );
    const event = getEvent();
    event.focus();

    fireEvent.keyDown(event, { key: 'F10', shiftKey: true });

    expect(screen.queryByRole('menu')).to.equal(null);
  });

  it('should close the menu on Escape', () => {
    renderEvent();

    fireEvent.contextMenu(getEvent());
    expect(screen.getByRole('menu')).not.to.equal(null);

    // MUI's Menu auto-focuses its first item ("Edit") on open; keydown can only target the
    // actually focused element.
    fireEvent.keyDown(screen.getByRole('menuitem', { name: /edit/i }), { key: 'Escape' });

    expect(screen.queryByRole('menu')).to.equal(null);
  });

  it('should open the same editing surface as a click when Edit is clicked', () => {
    renderEvent();

    fireEvent.contextMenu(getEvent());
    fireEvent.click(screen.getByRole('menuitem', { name: /edit/i }));

    expect(screen.getByRole('textbox', { name: /Event title/i })).not.to.equal(null);
  });

  // The dialog opens with focus on Cancel, and the focus ripple of that button is mounted
  // asynchronously: waiting for the dialog keeps its state update inside `act`.
  async function openDeleteConfirmation() {
    fireEvent.contextMenu(getEvent());
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));
    return screen.findByRole('dialog', { name: /delete this event/i });
  }

  it('should open the delete confirmation dialog instead of deleting immediately when Delete is clicked', async () => {
    const { onEventsChange } = renderEvent();

    await openDeleteConfirmation();

    // The menu itself closes right away; the confirmation dialog takes over.
    expect(screen.queryByRole('menu')).to.equal(null);
    expect(onEventsChange.mock.calls.length).to.equal(0);
    // The dialog leaves the background `aria-hidden`, so the event is read from the DOM's text
    // content directly rather than through a role query (which skips `aria-hidden` subtrees).
    expect(document.body.textContent).to.contain('Morning Meeting');
  });

  it('should describe the delete confirmation dialog with its message', async () => {
    renderEvent();

    const dialog = await openDeleteConfirmation();

    expect(screen.getDescriptionOf(dialog).textContent).to.equal(
      'This action is irreversible. Are you sure you want to proceed?',
    );
  });

  it('should delete the event once Delete event is confirmed in the dialog', async () => {
    const { onEventsChange } = renderEvent();

    fireEvent.contextMenu(getEvent());
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete event' }));

    expect(onEventsChange.mock.calls.length).to.equal(1);
    expect(onEventsChange.mock.calls[0][0]).to.have.length(0);
    // The dialog closes through an exit transition, so it lingers in the DOM for a tick.
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /delete this event/i })).to.equal(null);
    });
    expect(screen.queryByRole('textbox', { name: /Event title/i })).to.equal(null);
  });

  it('should not delete anything when Cancel is clicked in the confirmation dialog', async () => {
    const { onEventsChange } = renderEvent();

    fireEvent.contextMenu(getEvent());
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onEventsChange.mock.calls.length).to.equal(0);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /delete this event/i })).to.equal(null);
    });
    expect(getEvent()).not.to.equal(null);
  });

  it('should not delete anything when Escape is pressed in the confirmation dialog', async () => {
    const { onEventsChange } = renderEvent();

    await openDeleteConfirmation();
    const cancelButton = screen.getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).to.equal(cancelButton);
    fireEvent.keyDown(cancelButton, { key: 'Escape' });

    expect(onEventsChange.mock.calls.length).to.equal(0);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /delete this event/i })).to.equal(null);
    });
    expect(getEvent()).not.to.equal(null);
  });

  it('should delete a non-recurring event immediately, with no confirmation, when `eventDeletion.confirmation` is `false`', () => {
    const { onEventsChange } = renderEvent(vi.fn(), { eventDeletion: { confirmation: false } });

    fireEvent.contextMenu(getEvent());
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));

    expect(onEventsChange.mock.calls.length).to.equal(1);
    expect(onEventsChange.mock.calls[0][0]).to.have.length(0);
    expect(screen.queryByRole('menu')).to.equal(null);
    expect(screen.queryByRole('dialog', { name: /delete this event/i })).to.equal(null);
    expect(screen.queryByRole('textbox', { name: /Event title/i })).to.equal(null);
  });

  it('should open the menu with Edit but no Delete item when `eventDeletion` is `false`', () => {
    renderEvent(vi.fn(), { eventDeletion: false });

    fireEvent.contextMenu(getEvent());

    expect(screen.getByRole('menu')).not.to.equal(null);
    expect(screen.getByRole('menuitem', { name: /edit/i })).not.to.equal(null);
    expect(screen.queryByRole('menuitem', { name: /delete/i })).to.equal(null);
  });

  it('should open the delete confirmation dialog for a recurring event when there is no recurring-events plugin', async () => {
    const onEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .recurrent('DAILY')
      .build();

    expect(() => {
      render(<StandaloneDayView events={[event]} resources={[]} onEventsChange={onEventsChange} />);
    }).toWarnDev([
      'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
    ]);

    // No recurring-events plugin, so there's no scope to ask for: this goes through the same
    // confirmation dialog as any other non-recurring delete, not straight to `deleteEvent`.
    await openDeleteConfirmation();

    expect(onEventsChange.mock.calls.length).to.equal(0);
  });

  it('should move focus to the owning grid column after a confirmed Delete', async () => {
    renderStatefulEvent();
    const column = getEvent().closest<HTMLElement>('[role="gridcell"]')!;

    fireEvent.contextMenu(getEvent());
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete event' }));

    // Confirms the event actually unmounts here (unlike the other tests' fixed `events` array),
    // so the assertion below exercises the real focus-loss scenario, not a no-op.
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Morning Meeting/i })).to.equal(null);
    });

    // The fallback focus is deferred past the dialog's own focus trap releasing.
    await waitFor(() => {
      expect(document.activeElement).to.equal(column);
    });
  });

  it('should move focus to the owning grid column after a delete with no confirmation', async () => {
    renderStatefulEvent({ eventDeletion: { confirmation: false } });
    const column = getEvent().closest<HTMLElement>('[role="gridcell"]')!;

    fireEvent.contextMenu(getEvent());
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Morning Meeting/i })).to.equal(null);
    });
    await waitFor(() => {
      expect(document.activeElement).to.equal(column);
    });
  });

  it('should return focus to the event after Cancel', async () => {
    renderStatefulEvent();
    const eventElement = getEvent();
    // `fireEvent.contextMenu` alone doesn't focus the target the way a real keyboard/pointer
    // interaction would; focusing it first reflects what MUI's dialog actually captures on open.
    act(() => eventElement.focus());

    fireEvent.contextMenu(eventElement);
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // The dialog closes through an exit transition, so it lingers in the DOM for a tick — asserting
    // before it's gone would only catch focus still sitting on the (still-mounted) Cancel button.
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /delete this event/i })).to.equal(null);
    });
    // Nothing was deleted, so MUI's own restore-on-close returns focus to the event — the element
    // that had it when the confirmation dialog opened.
    expect(document.activeElement).to.equal(eventElement);
  });

  it('should close the menu and keep focus in the grid when its event is removed while it is open', async () => {
    const { setProps } = renderEvent();
    const event = getEvent();
    const column = event.closest<HTMLElement>('[role="gridcell"]')!;
    act(() => event.focus());

    fireEvent.keyDown(event, { key: 'F10', shiftKey: true });
    expect(screen.getByRole('menu')).not.to.equal(null);

    setProps({ events: [] });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
    await waitFor(() => {
      expect(document.activeElement).to.equal(column);
    });
  });

  it('should close the menu opened with a right-click and keep focus in the grid when its event is removed', async () => {
    const { setProps } = renderEvent();
    const event = getEvent();
    const column = event.closest<HTMLElement>('[role="gridcell"]')!;
    act(() => event.focus());

    fireEvent.contextMenu(event);
    expect(screen.getByRole('menu')).not.to.equal(null);

    setProps({ events: [] });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
    await waitFor(() => {
      expect(document.activeElement).to.equal(column);
    });
  });

  it('should close the menu and focus the next event when its event is removed in the agenda view', async () => {
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .build();
    const nextEvent = EventBuilder.new()
      .id('event-2')
      .title('Lunch')
      .singleDay('2025-07-03T12:00:00Z', 60)
      .build();
    const { setProps } = render(
      <StandaloneAgendaView events={[event, nextEvent]} resources={[]} />,
    );

    fireEvent.contextMenu(getEvent());
    expect(screen.getByRole('menu')).not.to.equal(null);

    setProps({ events: [nextEvent] });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
    await waitFor(() => {
      expect(document.activeElement).to.equal(getEvent(/Lunch/i));
    });
  });

  it('should focus the next remaining event when the next one is removed along with the menu event in the agenda view', async () => {
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .build();
    const nextEvent = EventBuilder.new()
      .id('event-2')
      .title('Lunch')
      .singleDay('2025-07-03T12:00:00Z', 60)
      .build();
    const lastEvent = EventBuilder.new()
      .id('event-3')
      .title('Review')
      .singleDay('2025-07-03T14:00:00Z', 60)
      .build();
    const { setProps } = render(
      <StandaloneAgendaView events={[event, nextEvent, lastEvent]} resources={[]} />,
    );

    fireEvent.contextMenu(getEvent());
    expect(screen.getByRole('menu')).not.to.equal(null);

    setProps({ events: [lastEvent] });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
    await waitFor(() => {
      expect(document.activeElement).to.equal(getEvent(/Review/i));
    });
  });

  it('should delete an event with `readOnly: false` in a read-only scheduler', () => {
    const onEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Editable event')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .readOnly(false)
      .build();

    renderEvent(onEventsChange, {
      events: [event],
      readOnly: true,
      eventDeletion: { confirmation: false },
    });

    fireEvent.contextMenu(getEvent(/Editable event/i));
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));

    expect(onEventsChange.mock.calls.length).to.equal(1);
    expect(onEventsChange.mock.calls[0][0]).to.have.length(0);
  });

  describe('Delete and Backspace', () => {
    function pressKey(event: HTMLElement, init: KeyboardEventInit) {
      act(() => event.focus());
      fireEvent.keyDown(event, init);
    }

    it.each(['Delete', 'Backspace'])(
      'should delete the focused event on %s, after a confirmation',
      async (key) => {
        renderStatefulEvent();
        const column = getEvent().closest<HTMLElement>('[role="gridcell"]')!;

        pressKey(getEvent(), { key });
        await screen.findByRole('dialog', { name: /delete this event/i });
        fireEvent.click(screen.getByRole('button', { name: 'Delete event' }));

        await waitFor(() => {
          expect(document.activeElement).to.equal(column);
        });
        expect(screen.queryByRole('button', { name: /Morning Meeting/i })).to.equal(null);
      },
    );

    it('should keep the event and return focus to it when the confirmation is canceled', async () => {
      const { onEventsChange } = renderEvent();

      pressKey(getEvent(), { key: 'Delete' });
      fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

      await waitFor(() => {
        expect(document.activeElement).to.equal(getEvent());
      });
      expect(onEventsChange).not.toHaveBeenCalled();
    });

    it('should delete the event immediately when `eventDeletion.confirmation` is `false`', () => {
      const { onEventsChange } = renderEvent(vi.fn(), { eventDeletion: { confirmation: false } });

      pressKey(getEvent(), { key: 'Delete' });

      expect(onEventsChange).toHaveBeenCalledOnce();
      expect(onEventsChange.mock.calls[0][0]).to.have.length(0);
    });

    it.each([
      { name: 'the key is held down', init: { repeat: true } },
      { name: 'Ctrl is pressed', init: { ctrlKey: true } },
      { name: 'Meta is pressed', init: { metaKey: true } },
      { name: 'Alt is pressed', init: { altKey: true } },
      { name: 'Shift is pressed', init: { shiftKey: true } },
    ])('should not delete the event when $name', ({ init }) => {
      const { onEventsChange } = renderEvent(vi.fn(), { eventDeletion: { confirmation: false } });

      pressKey(getEvent(), { key: 'Delete', ...init });

      expect(onEventsChange).not.toHaveBeenCalled();
    });

    it.each([
      { name: '`eventDeletion` is `false`', props: { eventDeletion: false } },
      {
        name: 'the scheduler is read-only',
        props: { readOnly: true, eventDeletion: { confirmation: false } },
      },
    ])('should not delete the event when $name', ({ props }) => {
      const { onEventsChange } = renderEvent(vi.fn(), props);

      pressKey(getEvent(), { key: 'Delete' });

      expect(onEventsChange).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).to.equal(null);
    });

    it('should not delete the event when the key comes from an element inside it', () => {
      const { onEventsChange } = renderEvent(vi.fn(), { eventDeletion: { confirmation: false } });
      const input = document.createElement('input');
      getEvent().appendChild(input);

      pressKey(input, { key: 'Backspace' });

      expect(onEventsChange).not.toHaveBeenCalled();
    });

    it('should not delete the event when its content cancels the key', () => {
      const { onEventsChange } = renderEvent(vi.fn(), { eventDeletion: { confirmation: false } });
      const event = getEvent();
      event.addEventListener('keydown', (nativeEvent) => nativeEvent.preventDefault());

      pressKey(event, { key: 'Delete' });

      expect(onEventsChange).not.toHaveBeenCalled();
    });
  });

  describe('read-only events', () => {
    function renderReadOnlyEvent(onEventsChange = vi.fn()) {
      const event = EventBuilder.new()
        .id('event-1')
        .title('Read-only event')
        .singleDay('2025-07-03T10:00:00Z', 60)
        .readOnly(true)
        .build();

      const { setProps } = render(
        <StandaloneDayView events={[event]} resources={[]} onEventsChange={onEventsChange} />,
      );

      return { onEventsChange, setProps, event };
    }

    it('should show "Show details" instead of Edit, and no Delete item', () => {
      renderReadOnlyEvent();

      fireEvent.contextMenu(getEvent(/Read-only event/i));

      expect(screen.getByRole('menu')).not.to.equal(null);
      expect(screen.getByRole('menuitem', { name: /show details/i })).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: /^edit/i })).to.equal(null);
      expect(screen.queryByRole('menuitem', { name: /delete/i })).to.equal(null);
    });

    it('should allow copying a read-only event but not cutting it', () => {
      renderReadOnlyEvent();

      fireEvent.contextMenu(getEvent(/Read-only event/i));

      expect(screen.getByRole('menuitem', { name: 'Copy' })).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'Cut' })).to.equal(null);
    });

    it('should close the menu when its event becomes a link', async () => {
      const { setProps, event } = renderReadOnlyEvent();

      fireEvent.contextMenu(getEvent(/Read-only event/i));
      expect(screen.getByRole('menu')).not.to.equal(null);

      setProps({ events: [{ ...event, href: '#details' }] });

      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
    });

    it('should open the read-only view, not the edit form, when "Show details" is clicked', () => {
      renderReadOnlyEvent();

      fireEvent.contextMenu(getEvent(/Read-only event/i));
      fireEvent.click(screen.getByRole('menuitem', { name: /show details/i }));

      expect(screen.getByRole('dialog')).not.to.equal(null);
      expect(screen.queryByRole('textbox', { name: /Event title/i })).to.equal(null);
    });

    it('should not open the confirmation dialog on Delete', () => {
      renderReadOnlyEvent();
      const event = getEvent(/Read-only event/i);
      act(() => event.focus());

      fireEvent.keyDown(event, { key: 'Delete' });

      expect(screen.queryByRole('dialog')).to.equal(null);
    });

    it('should not offer Delete when opened with the keyboard either', () => {
      renderReadOnlyEvent();
      const event = getEvent(/Read-only event/i);
      act(() => event.focus());

      fireEvent.keyDown(event, { key: 'F10', shiftKey: true });

      // Asserted first: without it, a regression that stops the key from opening the menu at all
      // would leave Delete absent for the wrong reason and this test would pass vacuously.
      expect(screen.getByRole('menuitem', { name: /show details/i })).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: /delete/i })).to.equal(null);
    });
  });

  describe('on a coarse pointer', () => {
    beforeEach(() => {
      // Activation arms the toolbar instead of opening the dialog directly on a coarse pointer;
      // that toolbar already exposes Edit and Delete, so the context menu should stay out of the way.
      window.matchMedia = createMatchMedia(true);
    });

    it('should not open the menu on right-click', () => {
      renderEvent();

      fireEvent.contextMenu(getEvent());

      expect(screen.queryByRole('menu')).to.equal(null);
    });

    it('should not open the menu on Shift+F10', () => {
      renderEvent();
      const event = getEvent();
      event.focus();

      fireEvent.keyDown(event, { key: 'F10', shiftKey: true });

      expect(screen.queryByRole('menu')).to.equal(null);
    });

    it('should arm the toolbar on Space', () => {
      renderEvent();
      const event = getEvent();
      act(() => event.focus());

      fireEvent.keyDown(event, { key: ' ' });
      fireEvent.keyUp(event, { key: ' ' });

      expect(screen.queryByRole('menu')).to.equal(null);
      expect(screen.getByRole('button', { name: 'Edit event' })).not.to.equal(null);
    });

    it('should close the toolbar when the armed event is deleted with the Delete key', () => {
      // The event stays rendered, so only disarming it closes the toolbar.
      renderEvent(vi.fn(), { eventDeletion: { confirmation: false } });
      fireEvent.click(getEvent());
      expect(screen.getByRole('button', { name: 'Edit event' })).not.to.equal(null);

      act(() => getEvent().focus());
      fireEvent.keyDown(getEvent(), { key: 'Delete' });

      expect(screen.queryByRole('button', { name: 'Edit event' })).to.equal(null);
    });

    it('should keep the toolbar open when the deletion of the armed event is canceled', async () => {
      renderEvent();
      fireEvent.click(getEvent());

      act(() => getEvent().focus());
      fireEvent.keyDown(getEvent(), { key: 'Delete' });
      fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

      expect(await screen.findByRole('button', { name: 'Edit event' })).not.to.equal(null);
    });

    it('should keep the toolbar open when another event is deleted with the Delete key', () => {
      const otherEvent = EventBuilder.new()
        .title('Lunch')
        .singleDay('2025-07-03T13:00:00Z', 60)
        .build();
      const { event, setProps, onEventsChange } = renderEvent(vi.fn(), {
        eventDeletion: { confirmation: false },
      });
      setProps({ events: [event, otherEvent] });
      fireEvent.click(getEvent());

      act(() => getEvent(/Lunch/).focus());
      fireEvent.keyDown(getEvent(/Lunch/), { key: 'Delete' });

      expect(onEventsChange.mock.calls[0][0]).to.deep.equal([event]);
      expect(screen.getByRole('button', { name: 'Edit event' })).not.to.equal(null);
    });
  });
});
