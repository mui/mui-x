import { screen, act, fireEvent } from '@mui/internal-test-utils';
import {
  createSchedulerRenderer,
  cancelDrag,
  EventBuilder,
  simulateDragAndDrop,
  startDrag,
  startLongPressDrag,
  moveDrag,
  moveDragAndWait,
  dropDrag,
  mockElementBounds,
  clientYForTime,
  getResizeHandle,
  getTimeGridColumns,
  setSystemTimezone,
} from 'test/utils/scheduler';
import { isJSDOM } from 'test/utils/skipIf';
import { StandaloneWeekView } from '@mui/x-scheduler/week-view';
import { vi, describe, it, expect } from 'vitest';

/**
 * Returns the day grid cell (all-day row) for a given day-of-month number.
 * E.g., `getDayGridCell(3)` returns the cell for the 3rd of the month.
 */
function getDayGridCell(dayOfMonth: number): HTMLElement {
  return screen.getByRole('gridcell', {
    name: new RegExp(`^All-day and multi-day events .* ${dayOfMonth}, has `),
  });
}

/**
 * Applies mock bounds to all time grid columns.
 * Uses 1440px height (= 1 pixel per minute of a 24-hour day).
 *
 * This is needed because the drag start calculation (`initialCursorPositionInEventMs`)
 * uses `offsetHeight` and `getBoundingClientRect()` on the source column.
 */
function mockAllTimeGridColumnBounds(height = 1440) {
  const columns = getTimeGridColumns();
  for (const column of columns) {
    mockElementBounds(column, { top: 0, height, width: 200 });
  }
}

/**
 * Releases the mouse over `target` after its drag was canceled. The compatibility click lands on
 * `clickTarget`, where Safari and Firefox can put it: back on the drag source.
 */
function releaseWithClickOn(target: Element, clickTarget: Element, clientY: number) {
  const pointer = { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse' };
  fireEvent(target, new PointerEvent('pointerup', { ...pointer, isPrimary: true, clientY }));
  fireEvent(clickTarget, new PointerEvent('click', { ...pointer, detail: 1, clientY }));
}

// Week containing July 3, 2025 (Thursday): Sun Jun 29 – Sat Jul 5
// With the default locale (en-US, week starts Sunday),
// days rendered are: [29, 30, 1, 2, 3, 4, 5]
// July 3 is at index 4 in the week.
const JULY_3_COLUMN_INDEX = 4;
const JULY_4_COLUMN_INDEX = 5;

describe('WeekView - Drag and Drop', () => {
  const { render } = createSchedulerRenderer({ clockConfig: new Date('2025-07-03Z') });

  it('should discard the event move when the pointer gesture is canceled', async () => {
    const onEventsChange = vi.fn();
    const event = EventBuilder.new()
      .title('Canceled meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .draggable(true)
      .build();
    render(<StandaloneWeekView events={[event]} resources={[]} onEventsChange={onEventsChange} />);
    mockAllTimeGridColumnBounds();
    startDrag(screen.getByRole('button', { name: /Canceled meeting/i }));
    await moveDragAndWait(getDayGridCell(4));
    expect(document.querySelector('.MuiEventCalendar-dayGridEventPlaceholder')).not.toBe(null);
    cancelDrag();
    expect(document.querySelector('.MuiEventCalendar-dayGridEventPlaceholder')).toBe(null);
    expect(onEventsChange).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: /Canceled meeting/i }).hasAttribute('data-dragging'),
    ).toBe(false);
  });

  it('should discard the resize placeholder when the pointer gesture is canceled', async () => {
    const onEventsChange = vi.fn();
    const event = EventBuilder.new()
      .title('Canceled resize')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .resizable(true)
      .build();
    render(<StandaloneWeekView events={[event]} resources={[]} onEventsChange={onEventsChange} />);
    mockAllTimeGridColumnBounds();
    const eventElement = screen.getByRole('button', { name: /Canceled resize/i });
    startDrag(getResizeHandle(eventElement, 'end'));
    await moveDragAndWait(getTimeGridColumns()[JULY_3_COLUMN_INDEX], {
      clientY: clientYForTime(0, 24, 16),
    });
    expect(document.querySelector('.MuiEventCalendar-timeGridEventPlaceholder')).not.toBe(null);
    await act(async () => cancelDrag());
    expect(onEventsChange).not.toHaveBeenCalled();
    expect(document.querySelector('.MuiEventCalendar-timeGridEventPlaceholder')).toBe(null);
    expect(
      screen.getByRole('button', { name: /Canceled resize/i }).hasAttribute('data-resizing'),
    ).toBe(false);
  });

  it('should discard the event move when Escape is pressed, and swallow the click of the release', async () => {
    const onEventsChange = vi.fn();
    const event = EventBuilder.new()
      .title('Escaped meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .draggable(true)
      .build();
    render(<StandaloneWeekView events={[event]} resources={[]} onEventsChange={onEventsChange} />);
    mockAllTimeGridColumnBounds();
    const eventElement = screen.getByRole('button', { name: /Escaped meeting/i });
    const columns = getTimeGridColumns();

    startDrag(eventElement);
    await moveDragAndWait(columns[JULY_4_COLUMN_INDEX], { clientY: clientYForTime(0, 24, 14) });
    expect(document.querySelector('.MuiEventCalendar-timeGridEventPlaceholder')).not.toBe(null);

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(document.querySelector('.MuiEventCalendar-timeGridEventPlaceholder')).toBe(null);
    expect(document.querySelector('[data-dragging]')).toBe(null);

    releaseWithClickOn(columns[JULY_4_COLUMN_INDEX + 1], eventElement, clientYForTime(0, 24, 16));

    expect(onEventsChange).not.toHaveBeenCalled();
    expect(document.querySelector('.MuiEventCalendar-timeGridEventPlaceholder')).toBe(null);
    // The click belongs to the canceled drag, so it must not open the event.
    expect(screen.queryByRole('dialog')).toBe(null);
  });

  it('should discard the resize when Escape is pressed, and swallow the click of the release', async () => {
    const onEventsChange = vi.fn();
    const event = EventBuilder.new()
      .title('Escaped resize')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .resizable(true)
      .build();
    render(<StandaloneWeekView events={[event]} resources={[]} onEventsChange={onEventsChange} />);
    mockAllTimeGridColumnBounds();
    const eventElement = screen.getByRole('button', { name: /Escaped resize/i });
    const endHandle = getResizeHandle(eventElement, 'end');
    const columns = getTimeGridColumns();

    startDrag(endHandle);
    await moveDragAndWait(columns[JULY_3_COLUMN_INDEX], { clientY: clientYForTime(0, 24, 16) });
    expect(document.querySelector('.MuiEventCalendar-timeGridEventPlaceholder')).not.toBe(null);

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(document.querySelector('.MuiEventCalendar-timeGridEventPlaceholder')).toBe(null);
    expect(document.querySelector('[data-dragging]')).toBe(null);

    releaseWithClickOn(columns[JULY_4_COLUMN_INDEX], endHandle, clientYForTime(0, 24, 18));

    expect(onEventsChange).not.toHaveBeenCalled();
    expect(document.querySelector('.MuiEventCalendar-timeGridEventPlaceholder')).toBe(null);
    expect(screen.queryByRole('dialog')).toBe(null);
  });

  it('should move a time event to the day grid on the same day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Morning Meeting/i });
    const dayGridCell = getDayGridCell(3); // July 3

    await act(async () => {
      simulateDragAndDrop({ source: eventElement, target: dayGridCell });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].allDay).to.equal(true);
  });

  it('should move a time event to the day grid on a different day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Morning Meeting/i });
    const dayGridCell = getDayGridCell(4); // July 4

    await act(async () => {
      simulateDragAndDrop({ source: eventElement, target: dayGridCell });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].allDay).to.equal(true);
    // The event becomes a one-day all-day event on the drop day.
    expect(updatedEvents[0].start).to.equal('2025-07-04');
    expect(updatedEvents[0].end).to.equal('2025-07-05');
  });

  it('should preview a time event held over the day grid on the day of the cell only', async () => {
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .draggable(true)
      .build();

    render(<StandaloneWeekView events={[event]} resources={[]} onEventsChange={vi.fn()} />);

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Morning Meeting/i });
    const dayGridCell = getDayGridCell(2); // July 2

    await act(async () => {
      simulateDragAndDrop({ source: eventElement, target: dayGridCell, hold: true });
      // pragmatic-drag-and-drop delivers `onDrag` on the next animation frame.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });

    try {
      // The only element positioned in the day grid is the placeholder.
      const placeholder = document.querySelector<HTMLElement>('[style*="--grid-column-span"]');
      expect(placeholder).not.to.equal(null);
      expect(placeholder!.style.getPropertyValue('--grid-column-span')).to.equal('1');
    } finally {
      // Finish the held drag even when an assertion fails, so it does not leak into the next test.
      fireEvent.dragEnd(eventElement);
    }
  });

  it('should move a time event to a different time on the same day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Morning Meeting/i });
    const columns = getTimeGridColumns();
    const sameColumn = columns[JULY_3_COLUMN_INDEX];

    // Target 14:00 (2 PM). With 1440px height for 24h, clientY = 840 for 14:00
    const targetClientY = clientYForTime(0, 24, 14);

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: sameColumn,
        targetClientY,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].allDay).to.not.equal(true);
    expect(updatedEvents[0].start).to.equal('2025-07-03T14:00:00.000Z');
    expect(updatedEvents[0].end).to.equal('2025-07-03T15:00:00.000Z');
  });

  it('should move a time event to a different day in the time grid', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Morning Meeting/i });
    const columns = getTimeGridColumns();
    const nextDayColumn = columns[JULY_4_COLUMN_INDEX];

    // Drop at 10:00 on July 4 (same time, different day)
    const targetClientY = clientYForTime(0, 24, 10);

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: nextDayColumn,
        targetClientY,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].allDay).to.not.equal(true);
    expect(updatedEvents[0].start).to.equal('2025-07-04T10:00:00.000Z');
  });

  it('should move a time event to another day and time after a touch long press', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Morning Meeting/i });
    mockElementBounds(eventElement, { top: clientYForTime(0, 24, 10), height: 60, width: 200 });
    const july4Column = getTimeGridColumns()[JULY_4_COLUMN_INDEX];

    // The finger holds the event 30 minutes below its start, then drops that point at 14:30.
    await startLongPressDrag(eventElement, { clientY: clientYForTime(0, 24, 10.5) });
    moveDrag(july4Column, { pointerType: 'touch', clientY: clientYForTime(0, 24, 14.5) });
    dropDrag(july4Column, { pointerType: 'touch', clientY: clientYForTime(0, 24, 14.5) });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvent = handleEventsChange.mock.calls[0][0][0];
    expect(new Date(updatedEvent.start).toISOString()).to.equal('2025-07-04T14:00:00.000Z');
    expect(new Date(updatedEvent.end).toISOString()).to.equal('2025-07-04T15:00:00.000Z');
  });

  it('should keep a same-day time event within its day when moved', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Morning Meeting/i });
    const columns = getTimeGridColumns();

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: columns[JULY_3_COLUMN_INDEX],
        targetClientY: clientYForTime(0, 24, 23.5),
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].end).to.equal('2025-07-03T23:59:59.999Z');
  });

  it('should move a time event crossing midnight without clamping it to a single day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Night shift')
      .span('2025-07-03T22:00:00Z', '2025-07-04T06:00:00Z')
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const parts = screen.getAllByRole('button', { name: /Night shift/i });
    expect(parts).to.have.length(2);
    const columns = getTimeGridColumns();

    await act(async () => {
      simulateDragAndDrop({
        source: parts[0],
        target: columns[JULY_3_COLUMN_INDEX],
        targetClientY: clientYForTime(0, 24, 23),
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-03T23:00:00.000Z');
    expect(updatedEvents[0].end).to.equal('2025-07-04T07:00:00.000Z');
  });

  it('should move a time event crossing midnight from the part on its second day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Night shift')
      .span('2025-07-03T22:00:00Z', '2025-07-04T06:00:00Z')
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const parts = screen.getAllByRole('button', { name: /Night shift/i });
    expect(parts).to.have.length(2);
    const columns = getTimeGridColumns();

    // The part is grabbed at its top edge, 2 hours after the event start.
    await act(async () => {
      simulateDragAndDrop({
        source: parts[1],
        target: columns[JULY_4_COLUMN_INDEX],
        targetClientY: clientYForTime(0, 24, 1),
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-03T23:00:00.000Z');
    expect(updatedEvents[0].end).to.equal('2025-07-04T07:00:00.000Z');
  });

  // Browsers cannot change their timezone through process.env.TZ.
  it.skipIf(!isJSDOM)(
    'should read whether a time event crosses midnight in the display timezone, whatever the timezone of the system',
    async () => {
      // Pacific/Apia skipped December 30th, 2011.
      setSystemTimezone('Pacific/Apia');
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .id('event-1')
        .title('Night shift')
        .span('2011-12-30T23:30:00Z', '2011-12-31T00:30:00Z')
        .draggable(true)
        .build();

      render(
        <StandaloneWeekView
          events={[event]}
          resources={[]}
          displayTimezone="UTC"
          visibleDate={new Date('2011-12-30T12:00:00Z')}
          onEventsChange={handleEventsChange}
        />,
      );

      mockAllTimeGridColumnBounds();

      // Dropped on the 23:45 row of December 30th, the sixth column of the week: the event isn't
      // clamped to the day.
      await act(async () => {
        simulateDragAndDrop({
          source: screen.getAllByRole('button', { name: /Night shift/i })[0],
          target: getTimeGridColumns()[5],
          targetClientY: clientYForTime(0, 24, 23.75),
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2011-12-30T23:45:00.000Z');
      expect(updatedEvents[0].end).to.equal('2011-12-31T00:45:00.000Z');
    },
  );

  it('should move a part of a time event crossing midnight to the day grid', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Night shift')
      .span('2025-07-03T22:00:00Z', '2025-07-04T06:00:00Z')
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const parts = screen.getAllByRole('button', { name: /Night shift/i });
    expect(parts).to.have.length(2);

    // The July 4 part is dropped on July 5: the event becomes a one-day all-day event there.
    await act(async () => {
      simulateDragAndDrop({ source: parts[1], target: getDayGridCell(5) });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].allDay).to.equal(true);
    expect(updatedEvents[0].start).to.equal('2025-07-05');
    expect(updatedEvents[0].end).to.equal('2025-07-06');
  });

  it('should resize the end of the part of a time event crossing midnight on its end day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Night shift')
      .span('2025-07-03T22:00:00Z', '2025-07-04T06:00:00Z')
      .resizable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const parts = screen.getAllByRole('button', { name: /Night shift/i });
    expect(parts).to.have.length(2);
    const columns = getTimeGridColumns();
    // The July 4 part covers 00:00 to 06:00, its end handle is grabbed at 06:00.
    mockElementBounds(parts[1], { top: 0, height: clientYForTime(0, 24, 6) });

    await act(async () => {
      simulateDragAndDrop({
        source: getResizeHandle(parts[1], 'end'),
        target: columns[JULY_4_COLUMN_INDEX],
        sourceClientY: clientYForTime(0, 24, 6),
        targetClientY: clientYForTime(0, 24, 8),
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-03T22:00:00Z');
    expect(updatedEvents[0].end).to.equal('2025-07-04T08:00:00.000Z');
  });

  it('should resize the start of the part of a time event crossing midnight on its start day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Night shift')
      .span('2025-07-03T22:00:00Z', '2025-07-04T06:00:00Z')
      .resizable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const parts = screen.getAllByRole('button', { name: /Night shift/i });
    expect(parts).to.have.length(2);
    const columns = getTimeGridColumns();
    // The July 3 part covers 22:00 to 24:00, its start handle is grabbed at 22:00.
    mockElementBounds(parts[0], {
      top: clientYForTime(0, 24, 22),
      height: clientYForTime(0, 24, 2),
    });

    await act(async () => {
      simulateDragAndDrop({
        source: getResizeHandle(parts[0], 'start'),
        target: columns[JULY_3_COLUMN_INDEX],
        sourceClientY: clientYForTime(0, 24, 22),
        targetClientY: clientYForTime(0, 24, 20),
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-03T20:00:00.000Z');
    expect(updatedEvents[0].end).to.equal('2025-07-04T06:00:00Z');
  });

  it('should keep the span of a time event crossing midnight that the visible hours also clip', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Night shift')
      .span('2025-07-03T18:00:00Z', '2025-07-04T06:00:00Z')
      .draggable(true)
      .resizable(true)
      .build();

    render(
      <StandaloneWeekView
        events={[event]}
        resources={[]}
        onEventsChange={handleEventsChange}
        viewConfig={{ week: { startTime: 0, endTime: 20 } }}
      />,
    );

    // 1px per minute of the 00:00 to 20:00 window.
    const columns = getTimeGridColumns();
    for (const column of columns) {
      mockElementBounds(column, { top: 0, height: clientYForTime(0, 20, 20), width: 200 });
    }

    const parts = screen.getAllByRole('button', { name: /Night shift/i });
    expect(parts).to.have.length(2);

    // The July 3 part stops at the 20:00 window edge, so its end can't be resized from there.
    expect(parts[0].querySelector('[data-start]')).not.to.equal(null);
    expect(parts[0].querySelector('[data-end]')).to.equal(null);

    mockElementBounds(parts[0], {
      top: clientYForTime(0, 20, 18),
      height: clientYForTime(0, 20, 2),
    });

    await act(async () => {
      simulateDragAndDrop({
        source: parts[0],
        target: columns[JULY_3_COLUMN_INDEX],
        sourceClientY: clientYForTime(0, 20, 18),
        targetClientY: clientYForTime(0, 20, 19),
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-03T19:00:00.000Z');
    expect(updatedEvents[0].end).to.equal('2025-07-04T07:00:00.000Z');
  });

  it('should keep the time elapsed between the event start and the cursor when moving an event across a DST transition', async () => {
    // America/New_York springs forward from 02:00 to 03:00 on March 8th, 2026: the column keeps
    // 24 hour rows, so the event, from 01:00 EST to 05:00 EDT, spans 4 rows for 3 hours.
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Night shift')
      .span('2026-03-08T06:00:00Z', '2026-03-08T09:00:00Z')
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView
        events={[event]}
        resources={[]}
        displayTimezone="America/New_York"
        visibleDate={new Date('2026-03-08T12:00:00Z')}
        onEventsChange={handleEventsChange}
      />,
    );

    mockAllTimeGridColumnBounds();
    const eventElement = screen.getByRole('button', { name: /Night shift/i });
    mockElementBounds(eventElement, {
      top: clientYForTime(0, 24, 1),
      height: clientYForTime(0, 24, 4),
    });

    // Grabbed on the 04:00 row, 2 hours after the event start, and dropped on the 10:00 row of
    // the same day, the first column of the week.
    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getTimeGridColumns()[0],
        sourceClientY: clientYForTime(0, 24, 4),
        targetClientY: clientYForTime(0, 24, 10),
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2026-03-08T12:00:00.000Z'); // 08:00 EDT
    expect(updatedEvents[0].end).to.equal('2026-03-08T15:00:00.000Z'); // 11:00 EDT
  });

  it.each([
    {
      grabbed: 'after that hour',
      grabHour: 2,
      start: '2026-11-01T14:00:00.000Z', // 09:00 EST
      end: '2026-11-01T16:00:00.000Z', // 11:00 EST
    },
    {
      grabbed: 'inside that hour',
      grabHour: 1.5,
      start: '2026-11-01T14:30:00.000Z', // 09:30 EST
      end: '2026-11-01T16:30:00.000Z', // 11:30 EST
    },
  ])(
    'should keep the time elapsed between the event start and the cursor when moving an event starting in the hour repeated by a DST transition, grabbed $grabbed',
    async ({ grabHour, start, end }) => {
      // America/New_York falls back from 02:00 to 01:00 on November 1st, 2026: the event starts in
      // the second 01:00, EST, which renders on the same row as the first one.
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .id('event-1')
        .title('Night shift')
        .span('2026-11-01T06:00:00Z', '2026-11-01T08:00:00Z')
        .draggable(true)
        .build();

      render(
        <StandaloneWeekView
          events={[event]}
          resources={[]}
          displayTimezone="America/New_York"
          visibleDate={new Date('2026-11-01T12:00:00Z')}
          onEventsChange={handleEventsChange}
        />,
      );

      mockAllTimeGridColumnBounds();
      const eventElement = screen.getByRole('button', { name: /Night shift/i });
      // `TimeGridEvent` renders 1px below the start of the event.
      mockElementBounds(eventElement, {
        top: clientYForTime(0, 24, 1) + 1,
        height: clientYForTime(0, 24, 2),
      });

      // Dropped on the 10:00 row of the same day, the first column of the week.
      await act(async () => {
        simulateDragAndDrop({
          source: eventElement,
          target: getTimeGridColumns()[0],
          sourceClientY: clientYForTime(0, 24, grabHour),
          targetClientY: clientYForTime(0, 24, 10),
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal(start);
      expect(updatedEvents[0].end).to.equal(end);
    },
  );

  it('should drop an event on the row under the cursor when the day starts in the hour repeated by a DST transition', async () => {
    // Europe/Paris falls back from 03:00 to 02:00 on October 25th, 2026: the window starts at the
    // first 02:00, CEST, like the rows of the column.
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Meeting')
      .span('2026-10-25T07:00:00Z', '2026-10-25T08:00:00Z') // 08:00 to 09:00 CET
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView
        events={[event]}
        resources={[]}
        displayTimezone="Europe/Paris"
        visibleDate={new Date('2026-10-25T12:00:00Z')}
        onEventsChange={handleEventsChange}
        viewConfig={{ week: { startTime: 2, endTime: 24 } }}
      />,
    );

    // 1px per minute of the 02:00 to 24:00 window.
    mockAllTimeGridColumnBounds(clientYForTime(2, 24, 24));
    const eventElement = screen.getByRole('button', { name: /Meeting/i });
    mockElementBounds(eventElement, {
      top: clientYForTime(2, 24, 8),
      height: clientYForTime(2, 24, 3),
    });

    // Grabbed at its start and dropped on the 10:00 row of the same day, the first column of the
    // week.
    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getTimeGridColumns()[0],
        sourceClientY: clientYForTime(2, 24, 8),
        targetClientY: clientYForTime(2, 24, 10),
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2026-10-25T09:00:00.000Z'); // 10:00 CET
    expect(updatedEvents[0].end).to.equal('2026-10-25T10:00:00.000Z'); // 11:00 CET
  });

  it('should render an event in the second occurrence of the last hour of a day a DST transition repeats', () => {
    // America/Santiago falls back from 24:00 to 23:00 on April 4th, 2026: the event starts in the
    // second 23:00, -04, which still belongs to April 4th.
    const event = EventBuilder.new()
      .id('event-1')
      .title('Late shift')
      .span('2026-04-05T03:15:00Z', '2026-04-05T03:45:00Z')
      .build();

    render(
      <StandaloneWeekView
        events={[event]}
        resources={[]}
        displayTimezone="America/Santiago"
        visibleDate={new Date('2026-04-04T12:00:00Z')}
      />,
    );

    expect(screen.getByRole('button', { name: /Late shift/i })).not.to.equal(null);
  });

  it('should move an all-day event to a different day in the day grid', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('All Day Event')
      .fullDay('2025-07-03')
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /All Day Event/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });
    const dayGridCell = getDayGridCell(4); // July 4

    await act(async () => {
      simulateDragAndDrop({ source: eventElement, target: dayGridCell, sourceClientX: 50 });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].allDay).to.equal(true);
    expect(updatedEvents[0].start).to.equal('2025-07-04');
    expect(updatedEvents[0].end).to.equal('2025-07-05');
  });

  it('should move an all-day event to the time grid on the same day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('All Day Event')
      .fullDay('2025-07-03')
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /All Day Event/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });
    const columns = getTimeGridColumns();
    const july3Column = columns[JULY_3_COLUMN_INDEX];

    const targetClientY = clientYForTime(0, 24, 14);

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: july3Column,
        sourceClientX: 50,
        targetClientY,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(Boolean(updatedEvents[0].allDay)).to.equal(false);
    // The dropped slot, lasting the default duration, as a wall time in the event's timezone.
    expect(updatedEvents[0].start).to.equal('2025-07-03T14:00:00');
    expect(updatedEvents[0].end).to.equal('2025-07-03T14:30:00');
  });

  it('should give a multi-day all-day event dropped on the time grid the default duration', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('All Day Event')
      .span('2025-07-01', '2025-07-04', { allDay: true })
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView
        events={[event]}
        resources={[]}
        onEventsChange={handleEventsChange}
        eventCreation={{ duration: 60 }}
      />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /All Day Event/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });
    const columns = getTimeGridColumns();
    const july3Column = columns[JULY_3_COLUMN_INDEX];

    const targetClientY = clientYForTime(0, 24, 14);

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: july3Column,
        sourceClientX: 50,
        targetClientY,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(Boolean(updatedEvents[0].allDay)).to.equal(false);
    expect(updatedEvents[0].start).to.equal('2025-07-03T14:00:00');
    expect(updatedEvents[0].end).to.equal('2025-07-03T15:00:00');
  });

  it('should move an all-day event to the time grid on a different day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('All Day Event')
      .fullDay('2025-07-03')
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /All Day Event/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });
    const columns = getTimeGridColumns();
    const july4Column = columns[JULY_4_COLUMN_INDEX];

    const targetClientY = clientYForTime(0, 24, 14);

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: july4Column,
        sourceClientX: 50,
        targetClientY,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].allDay).to.not.equal(true);
    // A timed event written after a date-only start keeps the wall-time format.
    expect(updatedEvents[0].start).to.equal('2025-07-04T14:00:00');
  });

  it('should give an all-day event dropped in the time grid the default event duration', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('All Day Event')
      .fullDay('2025-07-03')
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView
        events={[event]}
        resources={[]}
        eventCreation={{ duration: 90 }}
        onEventsChange={handleEventsChange}
      />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /All Day Event/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getTimeGridColumns()[JULY_3_COLUMN_INDEX],
        sourceClientX: 50,
        targetClientY: clientYForTime(0, 24, 14),
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvent = handleEventsChange.mock.calls[0][0][0];
    expect(new Date(updatedEvent.start).toISOString()).to.equal('2025-07-03T14:00:00.000Z');
    expect(new Date(updatedEvent.end).toISOString()).to.equal('2025-07-03T15:30:00.000Z');
  });

  it('should start an all-day event dropped at the end of a day one slot before the day ends', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('All Day Event')
      .fullDay('2025-07-03')
      .draggable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /All Day Event/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getTimeGridColumns()[JULY_3_COLUMN_INDEX],
        sourceClientX: 50,
        targetClientY: 1440,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    // The last quarter of the day: the event starts where the grid still renders it.
    expect(new Date(handleEventsChange.mock.calls[0][0][0].start).toISOString()).to.equal(
      '2025-07-03T23:45:00.000Z',
    );
  });

  it('should resize a time event end to a later time', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .resizable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Morning Meeting/i });
    // 10:00 → 11:00 on the 1px-per-minute column, grabbed by its end handle at the bottom.
    mockElementBounds(eventElement, { top: clientYForTime(0, 24, 10), height: 60, width: 200 });
    const endHandle = getResizeHandle(eventElement, 'end');
    const columns = getTimeGridColumns();
    const sameColumn = columns[JULY_3_COLUMN_INDEX];

    const targetClientY = clientYForTime(0, 24, 16);

    await act(async () => {
      simulateDragAndDrop({
        source: endHandle,
        target: sameColumn,
        sourceClientY: clientYForTime(0, 24, 11),
        targetClientY,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-03T10:00:00Z');
    expect(updatedEvents[0].end).to.equal('2025-07-03T16:00:00.000Z');
  });

  it('should commit a mouse resize that ends within a few pixels of where it started', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .resizable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    // Ten minutes per pixel: a few pixels are half an hour.
    for (const column of getTimeGridColumns()) {
      mockElementBounds(column, { top: 0, height: 144, width: 200 });
    }

    // The event spans 10:00 to 11:00, and the pointer presses its bottom edge.
    const eventElement = screen.getByRole('button', { name: /Morning Meeting/i });
    mockElementBounds(eventElement, { top: 60, height: 6, width: 100 });
    const column = getTimeGridColumns()[JULY_3_COLUMN_INDEX];

    // The mouse moves 6px down to start the resize, then comes back 3px before releasing.
    startDrag(getResizeHandle(eventElement, 'end'), {
      press: { clientX: 0, clientY: 66 },
      clientX: 0,
      clientY: 72,
    });
    moveDrag(column, { clientY: 69 });
    dropDrag(column, { clientY: 69 });

    // The resize keeps the offset measured where it started: 3px above that is 30 minutes earlier.
    expect(handleEventsChange.mock.calls.length).to.equal(1);
    expect(new Date(handleEventsChange.mock.calls[0][0][0].end).toISOString()).to.equal(
      '2025-07-03T10:30:00.000Z',
    );
  });

  it('should resize a time event start to an earlier time', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Morning Meeting')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .resizable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Morning Meeting/i });
    const startHandle = getResizeHandle(eventElement, 'start');
    const columns = getTimeGridColumns();
    const sameColumn = columns[JULY_3_COLUMN_INDEX];

    const targetClientY = clientYForTime(0, 24, 8);

    await act(async () => {
      simulateDragAndDrop({
        source: startHandle,
        target: sameColumn,
        targetClientY,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-03T08:00:00.000Z');
    expect(updatedEvents[0].end).to.equal('2025-07-03T11:00:00.000Z');
  });

  it('should resize an all-day event end to a different day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Multi Day Event')
      .span('2025-07-03', '2025-07-05', { allDay: true })
      .resizable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Multi Day Event/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });
    const endHandle = getResizeHandle(eventElement, 'end');
    const dayGridCell = getDayGridCell(5); // July 5

    await act(async () => {
      simulateDragAndDrop({ source: endHandle, target: dayGridCell });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-03');
    expect(updatedEvents[0].end).to.equal('2025-07-06');
  });

  it('should resize an all-day event start to a different day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Multi Day Event')
      .span('2025-07-02', '2025-07-05', { allDay: true })
      .resizable(true)
      .build();

    render(
      <StandaloneWeekView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    mockAllTimeGridColumnBounds();

    const eventElement = screen.getByRole('button', { name: /Multi Day Event/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });
    const startHandle = getResizeHandle(eventElement, 'start');
    const dayGridCell = getDayGridCell(1); // July 1

    await act(async () => {
      simulateDragAndDrop({ source: startHandle, target: dayGridCell });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-01');
    expect(updatedEvents[0].end).to.equal('2025-07-05');
  });
});
