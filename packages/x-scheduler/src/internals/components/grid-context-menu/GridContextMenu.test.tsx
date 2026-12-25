import * as React from 'react';
import { act, screen, fireEvent, waitFor } from '@mui/internal-test-utils';
import {
  createMatchMedia,
  createSchedulerRenderer,
  EventBuilder,
  getMonthViewCell,
  mockElementBounds,
} from 'test/utils/scheduler';
import { StandaloneDayView } from '@mui/x-scheduler/day-view';
import { StandaloneWeekView } from '@mui/x-scheduler/week-view';
import { StandaloneMonthView } from '@mui/x-scheduler/month-view';
import { eventCalendarClasses } from '@mui/x-scheduler/event-calendar';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { isJSDOM } from 'test/utils/skipIf';

describe('GridContextMenu', () => {
  const { render } = createSchedulerRenderer({ clockConfig: new Date('2025-07-03Z') });

  const originalMatchMedia = window.matchMedia;
  beforeEach(() => {
    window.matchMedia = createMatchMedia(false);
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  const event = EventBuilder.new()
    .id('event-1')
    .title('Morning Meeting')
    .singleDay('2025-07-03T10:00:00Z', 60)
    .build();

  const linkEvent = {
    ...EventBuilder.new()
      .id('link-event')
      .title('Linked Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .readOnly(true)
      .build(),
    href: '#details',
  };

  function getTimeColumn(): HTMLElement {
    // The time grid column is the only grid cell rendering the events of the time grid.
    return screen
      .getAllByRole('gridcell')
      .find((cell) => cell.querySelector('[role="button"]') != null)!;
  }

  function getNewEventItem() {
    return screen.getByRole('menuitem', { name: 'New event' });
  }

  it('should open the menu with a New event item on right-click of a time column', () => {
    render(<StandaloneDayView events={[event]} resources={[]} />);

    fireEvent.contextMenu(getTimeColumn(), { clientX: 10, clientY: 10 });

    expect(screen.getByRole('menu', { name: 'Grid actions' })).not.to.equal(null);
    expect(getNewEventItem()).not.to.equal(null);
  });

  it('should start the creation at the right-clicked time when New event is clicked', async () => {
    const onEventEditingStart = vi.fn();
    render(
      <StandaloneDayView
        events={[event]}
        resources={[]}
        displayTimezone="UTC"
        onEventEditingStart={onEventEditingStart}
      />,
    );

    const column = getTimeColumn();
    // 1px per minute of the day.
    mockElementBounds(column, { top: 0, height: 24 * 60 });
    fireEvent.contextMenu(column, { clientY: 14 * 60 + 10 });
    fireEvent.click(getNewEventItem());

    expect(onEventEditingStart.mock.calls.length).to.equal(1);
    const [occurrence, eventDetails] = onEventEditingStart.mock.calls[0];
    expect(eventDetails.reason).to.equal('creation');
    expect(new Date(occurrence.start.epochMilliseconds).toISOString()).to.equal(
      '2025-07-03T14:00:00.000Z',
    );
    expect(screen.getByRole('textbox', { name: /Event title/i })).not.to.equal(null);
    // The event dialog hides the rest of the page from the accessibility tree, so the menu is
    // looked up with `hidden` to check it actually unmounts, not just that it's hidden.
    await waitFor(() => {
      expect(screen.queryByRole('menu', { hidden: true })).to.equal(null);
    });
  });

  it('should dismiss a stale creation when only the duration unit changes', async () => {
    const onEventEditingStart = vi.fn();
    const { setProps } = render(
      <StandaloneDayView
        events={[event]}
        resources={[]}
        displayTimezone="UTC"
        eventCreation={{ duration: 2, durationUnit: 'hour' }}
        onEventEditingStart={onEventEditingStart}
      />,
    );
    const column = getTimeColumn();
    mockElementBounds(column, { top: 0, height: 24 * 60 });

    fireEvent.contextMenu(column, { clientY: 14 * 60 });
    const create = getNewEventItem();
    setProps({ eventCreation: { duration: 2, durationUnit: 'hour' } });
    expect(getNewEventItem()).to.equal(create);

    setProps({ eventCreation: { duration: 2, durationUnit: 'day' } });
    fireEvent.click(create);
    expect(onEventEditingStart).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });

    fireEvent.contextMenu(column, { clientY: 14 * 60 });
    fireEvent.click(getNewEventItem());

    const [occurrence] = onEventEditingStart.mock.calls[0];
    expect(new Date(occurrence.end.epochMilliseconds).toISOString()).to.equal(
      '2025-07-05T14:00:00.000Z',
    );
  });

  async function chooseEventAction(action: 'Copy' | 'Cut') {
    fireEvent.contextMenu(screen.getByRole('button', { name: /Morning Meeting/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: action }));

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
  }

  it('should paste a copy at the right-clicked time without changing its resource or duration', async () => {
    const onEventsChange = vi.fn();
    const meeting = { ...event, resource: 'room' };
    render(
      <StandaloneDayView
        events={[meeting]}
        resources={[{ id: 'room', title: 'Room' }]}
        displayTimezone="UTC"
        onEventsChange={onEventsChange}
      />,
    );
    const column = getTimeColumn();
    mockElementBounds(column, { top: 0, height: 24 * 60 });

    await chooseEventAction('Copy');
    fireEvent.contextMenu(column, { clientY: 14 * 60 + 10 });
    expect(getNewEventItem()).not.to.equal(null);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

    expect(onEventsChange).toHaveBeenCalledOnce();
    const [original, copy] = onEventsChange.mock.calls[0][0];
    expect(original).to.deep.equal(meeting);
    expect(copy.id).not.to.equal(event.id);
    expect(copy.resource).to.equal('room');
    expect(copy.start).to.equal('2025-07-03T14:00:00.000Z');
    expect(copy.end).to.equal('2025-07-03T15:00:00.000Z');
  });

  it('should keep the time of a meeting pasted onto another day in the month view', async () => {
    const onEventsChange = vi.fn();
    render(
      <StandaloneMonthView
        events={[event]}
        resources={[]}
        displayTimezone="UTC"
        onEventsChange={onEventsChange}
      />,
    );

    await chooseEventAction('Copy');
    fireEvent.contextMenu(getMonthViewCell(15));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

    const copy = onEventsChange.mock.calls[0][0][1];
    expect(copy.start).to.equal('2025-07-15T10:00:00.000Z');
    expect(copy.end).to.equal('2025-07-15T11:00:00.000Z');
  });

  it('should convert a timed meeting pasted into the all-day row', async () => {
    const onEventsChange = vi.fn();
    render(
      <StandaloneDayView
        events={[event]}
        resources={[]}
        displayTimezone="UTC"
        onEventsChange={onEventsChange}
      />,
    );

    await chooseEventAction('Copy');
    fireEvent.contextMenu(screen.getAllByRole('gridcell')[0]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

    const copy = onEventsChange.mock.calls[0][0][1];
    expect(copy.allDay).to.equal(true);
    expect(copy.start).to.equal('2025-07-03');
    expect(copy.end).to.equal('2025-07-04');
  });

  it('should still paste after the parent refreshes the same events and resources', async () => {
    const onEventsChange = vi.fn();
    const { setProps } = render(
      <StandaloneDayView
        events={[event]}
        resources={[]}
        displayTimezone="UTC"
        onEventsChange={onEventsChange}
      />,
    );
    const column = getTimeColumn();
    mockElementBounds(column, { top: 0, height: 24 * 60 });

    await chooseEventAction('Copy');
    fireEvent.contextMenu(column, { clientY: 14 * 60 });
    setProps({ events: [{ ...event }], resources: [] });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

    expect(onEventsChange).toHaveBeenCalledOnce();
    const [original, copy] = onEventsChange.mock.calls[0][0];
    expect(original).to.deep.equal(event);
    expect(copy.start).to.equal('2025-07-03T14:00:00.000Z');
  });

  it('should close the Paste menu when the calendar moves to another date', async () => {
    const { setProps } = render(
      <StandaloneDayView
        events={[event]}
        resources={[]}
        visibleDate={new Date('2025-07-03T12:00:00Z')}
      />,
    );

    await chooseEventAction('Copy');
    fireEvent.contextMenu(getTimeColumn());
    expect(screen.getByRole('menuitem', { name: 'Paste' })).not.to.equal(null);

    setProps({ visibleDate: new Date('2025-07-04T12:00:00Z') });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
  });

  it('should close an open grid menu if the copied event disappears', async () => {
    const { setProps } = render(<StandaloneDayView events={[event]} resources={[]} />);

    await chooseEventAction('Copy');
    fireEvent.contextMenu(getTimeColumn());
    expect(screen.getByRole('menuitem', { name: 'Paste' })).not.to.equal(null);

    setProps({ events: [] });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
  });

  it('should keep the original resource permissions when pasting in the calendar', async () => {
    const onEventsChange = vi.fn();
    render(
      <StandaloneDayView
        events={[{ ...event, resource: 'room' }]}
        resources={[{ id: 'room', title: 'Room', areEventsReadOnly: false }]}
        readOnly
        onEventsChange={onEventsChange}
      />,
    );

    const column = getTimeColumn();
    mockElementBounds(column, { top: 0, height: 24 * 60 });

    await chooseEventAction('Cut');
    fireEvent.contextMenu(column, { clientY: 14 * 60 });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

    expect(onEventsChange).toHaveBeenCalledOnce();
    expect(onEventsChange.mock.calls[0][0][0].resource).to.equal('room');
  });

  it('should ignore a click on Paste while the menu closes after creation is disabled', async () => {
    const onEventsChange = vi.fn();
    const { setProps } = render(
      <StandaloneDayView events={[event]} resources={[]} onEventsChange={onEventsChange} />,
    );
    const column = getTimeColumn();
    mockElementBounds(column, { top: 0, height: 24 * 60 });

    await chooseEventAction('Copy');
    fireEvent.contextMenu(column, { clientY: 14 * 60 });
    const paste = screen.getByRole('menuitem', { name: 'Paste' });

    setProps({ eventCreation: false });
    fireEvent.click(paste);

    expect(onEventsChange).not.toHaveBeenCalled();
  });

  it('should close the Paste menu if a cut is no longer allowed', async () => {
    const { setProps } = render(
      <StandaloneDayView events={[event]} resources={[]} eventCreation={false} />,
    );

    await chooseEventAction('Cut');
    fireEvent.contextMenu(getTimeColumn());
    expect(screen.getByRole('menuitem', { name: 'Paste' })).not.to.equal(null);

    setProps({ readOnly: true });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
  });

  it('should omit Paste if creation is disabled or the copied event is removed', async () => {
    const { setProps } = render(<StandaloneDayView events={[event]} resources={[]} />);

    await chooseEventAction('Copy');
    setProps({ eventCreation: false });
    fireEvent.contextMenu(getTimeColumn());
    expect(screen.queryByRole('menu')).to.equal(null);

    setProps({ eventCreation: true, events: [] });
    fireEvent.contextMenu(screen.getAllByRole('gridcell')[0]);
    expect(getNewEventItem()).not.to.equal(null);
    expect(screen.queryByRole('menuitem', { name: 'Paste' })).to.equal(null);
  });

  it('should open the event context menu, not the grid one, on right-click of an event', () => {
    render(<StandaloneDayView events={[event]} resources={[]} />);

    fireEvent.contextMenu(screen.getByRole('button', { name: /Morning Meeting/i }));

    expect(screen.getByRole('menu', { name: 'Event actions' })).not.to.equal(null);
    expect(screen.queryByRole('menuitem', { name: 'New event' })).to.equal(null);
  });

  it('should keep the native link menu on right-click of a read-only event link', () => {
    // Grid creation stays enabled: only the target decides whether the grid menu opens.
    render(<StandaloneDayView events={[linkEvent]} resources={[]} />);

    const link = screen.getByRole('link', { name: /Linked Meeting/i });
    const contextMenuEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    fireEvent(link, contextMenuEvent);

    expect(screen.queryByRole('menu')).to.equal(null);
    expect(contextMenuEvent.defaultPrevented).to.equal(false);
  });

  it('should open the menu in the week view', () => {
    render(<StandaloneWeekView events={[event]} resources={[]} />);

    fireEvent.contextMenu(getTimeColumn());

    expect(getNewEventItem()).not.to.equal(null);
  });

  it('should start an all-day creation on the right-clicked day of the month view', () => {
    const onEventEditingStart = vi.fn();
    render(
      <StandaloneMonthView
        events={[]}
        resources={[]}
        displayTimezone="UTC"
        onEventEditingStart={onEventEditingStart}
      />,
    );

    fireEvent.contextMenu(getMonthViewCell(15));
    fireEvent.click(getNewEventItem());

    expect(onEventEditingStart.mock.calls.length).to.equal(1);
    const [occurrence, eventDetails] = onEventEditingStart.mock.calls[0];
    expect(eventDetails.reason).to.equal('creation');
    expect(occurrence.allDay).to.equal(true);
    expect(occurrence.start.toString()).to.contain('2025-07-15');
  });

  it('should close the menu on Escape without creating anything', async () => {
    const onEventEditingStart = vi.fn();
    render(
      <StandaloneDayView events={[]} resources={[]} onEventEditingStart={onEventEditingStart} />,
    );

    fireEvent.contextMenu(screen.getAllByRole('gridcell')[0]);
    fireEvent.keyDown(getNewEventItem(), { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('menu')).to.equal(null);
    });
    expect(onEventEditingStart.mock.calls.length).to.equal(0);
  });

  it('should not open an empty menu when `eventCreation` is `false`', () => {
    render(<StandaloneDayView events={[]} resources={[]} eventCreation={false} />);

    const cell = screen.getAllByRole('gridcell')[0];
    const contextMenuEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    fireEvent(cell, contextMenuEvent);

    expect(screen.queryByRole('menu')).to.equal(null);
    // The native browser menu is kept.
    expect(contextMenuEvent.defaultPrevented).to.equal(false);
  });

  it('should only open the menu in the time grid when allDay has no setter', () => {
    render(
      <StandaloneWeekView
        events={[event]}
        resources={[]}
        eventModelStructure={{ allDay: { getter: () => false } }}
      />,
    );

    const allDayCell = screen.getAllByRole('gridcell', {
      name: /^All-day and multi-day events/,
    })[0];
    const contextMenuEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    fireEvent(allDayCell, contextMenuEvent);

    expect(screen.queryByRole('menu')).to.equal(null);
    expect(contextMenuEvent.defaultPrevented).to.equal(false);

    fireEvent.contextMenu(getTimeColumn());

    expect(getNewEventItem()).not.to.equal(null);
  });

  it('should not open the menu when the scheduler is read-only', () => {
    render(<StandaloneDayView events={[]} resources={[]} readOnly />);

    fireEvent.contextMenu(screen.getAllByRole('gridcell')[0]);

    expect(screen.queryByRole('menu')).to.equal(null);
  });

  it('should not open the menu on a coarse pointer', () => {
    window.matchMedia = createMatchMedia(true);
    render(<StandaloneDayView events={[]} resources={[]} />);

    fireEvent.contextMenu(screen.getAllByRole('gridcell')[0]);

    expect(screen.queryByRole('menu')).to.equal(null);
  });

  describe('keyboard', () => {
    it.each([
      { name: 'Shift+F10', key: 'F10', shiftKey: true },
      { name: 'the Menu key', key: 'ContextMenu', shiftKey: false },
    ])(
      'should open the menu on $name and start the keyboard creation from New event',
      ({ key, shiftKey }) => {
        const onEventEditingStart = vi.fn();
        render(
          <StandaloneDayView
            events={[event]}
            resources={[]}
            displayTimezone="UTC"
            onEventEditingStart={onEventEditingStart}
          />,
        );
        const column = getTimeColumn();
        act(() => column.focus());

        // The key doesn't reach the browser.
        expect(fireEvent.keyDown(column, { key, shiftKey })).to.equal(false);
        expect(screen.getByRole('menu', { name: 'Grid actions' })).not.to.equal(null);
        fireEvent.click(getNewEventItem());

        expect(onEventEditingStart.mock.calls.length).to.equal(1);
        const [occurrence] = onEventEditingStart.mock.calls[0];
        expect(new Date(occurrence.start.epochMilliseconds).toISOString()).to.equal(
          '2025-07-03T12:00:00.000Z',
        );
      },
    );

    it('should paste a cut event at the keyboard creation time when creation is disabled', async () => {
      const onEventsChange = vi.fn();
      render(
        <StandaloneDayView
          events={[event]}
          resources={[]}
          displayTimezone="UTC"
          eventCreation={false}
          onEventsChange={onEventsChange}
        />,
      );
      await chooseEventAction('Cut');

      const column = getTimeColumn();
      act(() => column.focus());
      fireEvent.keyDown(column, { key: 'F10', shiftKey: true });

      expect(screen.queryByRole('menuitem', { name: 'New event' })).to.equal(null);
      fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

      expect(onEventsChange).toHaveBeenCalledOnce();
      const [moved] = onEventsChange.mock.calls[0][0];
      expect(moved.id).to.equal(event.id);
      expect(moved.start).to.equal('2025-07-03T12:00:00.000Z');
    });

    it('should start an all-day creation on the focused day of the month view', () => {
      const onEventEditingStart = vi.fn();
      render(
        <StandaloneMonthView
          events={[]}
          resources={[]}
          displayTimezone="UTC"
          onEventEditingStart={onEventEditingStart}
        />,
      );
      const cell = getMonthViewCell(15);
      act(() => cell.focus());

      fireEvent.keyDown(cell, { key: 'F10', shiftKey: true });
      fireEvent.click(getNewEventItem());

      expect(onEventEditingStart.mock.calls.length).to.equal(1);
      const [occurrence] = onEventEditingStart.mock.calls[0];
      expect(occurrence.allDay).to.equal(true);
      expect(occurrence.start.toString()).to.contain('2025-07-15');
    });

    it('should keep the menu in place when the browser also fires contextmenu for the key', () => {
      render(<StandaloneDayView events={[]} resources={[]} />);
      const cell = screen.getAllByRole('gridcell')[0];
      act(() => cell.focus());

      fireEvent.keyDown(cell, { key: 'ContextMenu' });
      const paper = screen.getByRole('menu').parentElement!;
      const { top, left } = paper.style;

      expect(fireEvent.contextMenu(cell, { clientX: 500, clientY: 400 })).to.equal(false);
      expect([paper.style.top, paper.style.left]).to.deep.equal([top, left]);
      expect(fireEvent.contextMenu(getNewEventItem())).to.equal(false);
    });

    it('should start the creation at the pointer on a right-click after the keyboard opened the menu', async () => {
      const onEventEditingStart = vi.fn();
      render(
        <StandaloneDayView
          events={[event]}
          resources={[]}
          displayTimezone="UTC"
          onEventEditingStart={onEventEditingStart}
        />,
      );
      const column = getTimeColumn();
      // 1px per minute of the day.
      mockElementBounds(column, { top: 0, height: 24 * 60 });
      act(() => column.focus());

      fireEvent.keyDown(column, { key: 'F10', shiftKey: true });
      fireEvent.keyDown(getNewEventItem(), { key: 'Escape' });
      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });

      fireEvent.contextMenu(column, { clientY: 14 * 60 + 10 });
      fireEvent.click(getNewEventItem());

      const [occurrence] = onEventEditingStart.mock.calls[0];
      expect(new Date(occurrence.start.epochMilliseconds).toISOString()).to.equal(
        '2025-07-03T14:00:00.000Z',
      );
    });

    it('should return focus to the cell when the menu is closed with Escape', async () => {
      render(<StandaloneDayView events={[]} resources={[]} />);
      const cell = screen.getAllByRole('gridcell')[0];
      act(() => cell.focus());

      fireEvent.keyDown(cell, { key: 'F10', shiftKey: true });
      fireEvent.keyDown(getNewEventItem(), { key: 'Escape' });

      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
      expect(cell).toHaveFocus();
    });

    it('should open the event context menu, not the grid one, on Shift+F10 of a focused event', () => {
      render(<StandaloneDayView events={[event]} resources={[]} />);
      const eventElement = screen.getByRole('button', { name: /^Morning Meeting,/ });
      act(() => eventElement.focus());

      fireEvent.keyDown(eventElement, { key: 'F10', shiftKey: true });

      expect(screen.getByRole('menu', { name: 'Event actions' })).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'New event' })).to.equal(null);
    });

    it('should not open the menu on F10 without Shift', () => {
      render(<StandaloneDayView events={[]} resources={[]} />);
      const cell = screen.getAllByRole('gridcell')[0];
      act(() => cell.focus());

      expect(fireEvent.keyDown(cell, { key: 'F10' })).to.equal(true);
      expect(screen.queryByRole('menu')).to.equal(null);
    });

    it('should not open an empty menu when `eventCreation` is `false`', () => {
      render(<StandaloneDayView events={[]} resources={[]} eventCreation={false} />);
      const cell = screen.getAllByRole('gridcell')[0];
      act(() => cell.focus());

      // The key is left to the browser.
      expect(fireEvent.keyDown(cell, { key: 'F10', shiftKey: true })).to.equal(true);
      expect(screen.queryByRole('menu')).to.equal(null);
    });

    it('should not open the menu on a coarse pointer', () => {
      window.matchMedia = createMatchMedia(true);
      render(<StandaloneDayView events={[]} resources={[]} />);
      const cell = screen.getAllByRole('gridcell')[0];
      act(() => cell.focus());

      expect(fireEvent.keyDown(cell, { key: 'F10', shiftKey: true })).to.equal(true);
      expect(screen.queryByRole('menu')).to.equal(null);
    });

    it('should leave Shift+F10 on a read-only event link to the browser', () => {
      render(<StandaloneDayView events={[linkEvent]} resources={[]} />);
      const link = screen.getByRole('link', { name: /Linked Meeting/i });
      act(() => link.focus());

      expect(fireEvent.keyDown(link, { key: 'F10', shiftKey: true })).to.equal(true);
      expect(screen.queryByRole('menu')).to.equal(null);
    });

    // jsdom has no layout.
    it.skipIf(isJSDOM)(
      'should open the menu at the center of the part of the column in view',
      async () => {
        render(
          <div style={{ height: 400 }}>
            <StandaloneDayView events={[event]} resources={[]} />
          </div>,
        );
        const column = getTimeColumn();
        const columnRect = column.getBoundingClientRect();
        // The grid scrolls to the initial time on mount.
        const scroller = document.querySelector(`.${eventCalendarClasses.dayTimeGrid}`)!;
        const scrollerRect = scroller.getBoundingClientRect();
        expect(columnRect.top).to.be.lessThan(scrollerRect.top);
        act(() => column.focus({ preventScroll: true }));

        fireEvent.keyDown(column, { key: 'F10', shiftKey: true });

        const paper = screen.getByRole('menu').parentElement!;
        await waitFor(() => {
          const paperRect = paper.getBoundingClientRect();
          expect(paperRect.top).to.be.closeTo(
            (scrollerRect.top + Math.min(columnRect.bottom, scrollerRect.bottom)) / 2,
            2,
          );
          expect(paperRect.left).to.be.closeTo((columnRect.left + columnRect.right) / 2, 2);
        });
      },
    );
  });
});
