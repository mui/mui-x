import { screen, act, fireEvent } from '@mui/internal-test-utils';
import {
  createSchedulerRenderer,
  EventBuilder,
  getMonthViewCell,
  simulateDragAndDrop,
  mockElementBounds,
  getResizeHandle,
  setSystemTimezone,
} from 'test/utils/scheduler';
import { isJSDOM } from 'test/utils/skipIf';
import { StandaloneEvent } from '@mui/x-scheduler/standalone-event';
import { StandaloneMonthView } from '@mui/x-scheduler/month-view';
import { vi, describe, it, expect } from 'vitest';

describe('MonthView - Drag and Drop', () => {
  const { render } = createSchedulerRenderer({ clockConfig: new Date('2025-07-03Z') });

  it('should allow a timed move but no new all-day event when allDay is read-only', async () => {
    const onEventsChange = vi.fn();
    const onEventEditingStart = vi.fn();
    const event = EventBuilder.new()
      .title('Standup')
      .singleDay('2025-07-03T10:00:00Z', 60)
      .draggable(true)
      .build();
    render(
      <StandaloneMonthView
        events={[event]}
        resources={[]}
        eventModelStructure={{ allDay: { getter: () => false } }}
        onEventEditingStart={onEventEditingStart}
        onEventsChange={onEventsChange}
      />,
    );

    const target = getMonthViewCell(5);
    fireEvent.click(target);
    expect(onEventEditingStart).not.toHaveBeenCalled();

    const source = screen.getByRole('button', { name: /Standup/i });
    mockElementBounds(source, { left: 0, width: 100 });
    await act(async () => {
      simulateDragAndDrop({ source, target, sourceClientX: 50 });
    });
    expect(onEventsChange.mock.calls[0][0][0].start).to.equal('2025-07-05T10:00:00.000Z');
  });

  it('should accept a timed external drop when allDay is read-only', async () => {
    const onEventsChange = vi.fn();
    render(
      <div>
        <StandaloneEvent data={{ id: 'external', title: 'External job', duration: 60 }}>
          External job
        </StandaloneEvent>
        <StandaloneMonthView
          events={[]}
          resources={[]}
          displayTimezone="UTC"
          eventModelStructure={{ allDay: { getter: () => false } }}
          canDragEventsFromTheOutside
          onEventsChange={onEventsChange}
        />
      </div>,
    );

    await act(async () => {
      simulateDragAndDrop({
        source: screen.getByText('External job'),
        target: getMonthViewCell(5),
      });
    });

    const [created] = onEventsChange.mock.calls[0][0];
    expect(created.start).to.equal('2025-07-05T00:00:00.000Z');
    expect(created.end).to.equal('2025-07-05T01:00:00.000Z');
    expect(created).not.to.have.property('allDay');
  });

  it('should move an all-day event to a different day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Conference')
      .fullDay('2025-07-03')
      .draggable(true)
      .build();

    render(
      <StandaloneMonthView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    const eventElement = screen.getByRole('button', { name: /Conference/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });
    const targetCell = getMonthViewCell(5); // July 5

    await act(async () => {
      simulateDragAndDrop({ source: eventElement, target: targetCell, sourceClientX: 50 });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-05');
    expect(updatedEvents[0].end).to.equal('2025-07-06');
  });

  it('should resize a multi-day event end to a later day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Multi Day Conference')
      .span('2025-07-03', '2025-07-06', { allDay: true })
      .resizable(true)
      .build();

    render(
      <StandaloneMonthView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    const eventElement = screen.getByRole('button', { name: /Multi Day Conference/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });
    const endHandle = getResizeHandle(eventElement, 'end');
    const targetCell = getMonthViewCell(7); // July 7

    await act(async () => {
      simulateDragAndDrop({ source: endHandle, target: targetCell });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-03');
    expect(updatedEvents[0].end).to.equal('2025-07-08');
  });

  it('should resize a multi-day event start to an earlier day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Multi Day Conference')
      .span('2025-07-03', '2025-07-06', { allDay: true })
      .resizable(true)
      .build();

    render(
      <StandaloneMonthView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    const eventElement = screen.getByRole('button', { name: /Multi Day Conference/i });
    mockElementBounds(eventElement, { left: 0, width: 100 });
    const startHandle = getResizeHandle(eventElement, 'start');
    const targetCell = getMonthViewCell(2); // July 2

    await act(async () => {
      simulateDragAndDrop({ source: startHandle, target: targetCell });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-02');
    expect(updatedEvents[0].end).to.equal('2025-07-06');
  });

  describe('resizing an all-day event onto its own days', () => {
    // July 2nd to 4th.
    function renderAllDayConference() {
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .id('event-1')
        .title('Multi Day Conference')
        .span('2025-07-02', '2025-07-05', { allDay: true })
        .resizable(true)
        .build();
      render(
        <StandaloneMonthView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
      );
      const eventElement = screen.getByRole('button', { name: /Multi Day Conference/i });
      mockElementBounds(eventElement, { left: 0, width: 100 });
      return { handleEventsChange, eventElement };
    }

    it('should resize the start onto the last day', async () => {
      const { handleEventsChange, eventElement } = renderAllDayConference();

      await act(async () => {
        simulateDragAndDrop({
          source: getResizeHandle(eventElement, 'start'),
          target: getMonthViewCell(4),
        });
      });

      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-04');
      expect(updatedEvents[0].end).to.equal('2025-07-05');
    });

    it('should not resize the start past the last day', async () => {
      const { handleEventsChange, eventElement } = renderAllDayConference();

      await act(async () => {
        simulateDragAndDrop({
          source: getResizeHandle(eventElement, 'start'),
          target: getMonthViewCell(5),
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(0);
    });

    it('should resize the end onto the first day', async () => {
      const { handleEventsChange, eventElement } = renderAllDayConference();

      await act(async () => {
        simulateDragAndDrop({
          source: getResizeHandle(eventElement, 'end'),
          target: getMonthViewCell(2),
        });
      });

      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-02');
      expect(updatedEvents[0].end).to.equal('2025-07-03');
    });
  });

  it('should resize an event start onto the day of its end at the start of that day', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Trip')
      .span('2025-07-08T10:00:00Z', '2025-07-10T12:00:00Z')
      .resizable(true)
      .build();

    render(
      <StandaloneMonthView events={[event]} resources={[]} onEventsChange={handleEventsChange} />,
    );

    const eventElement = screen.getByRole('button', { name: /Trip/i });
    mockElementBounds(eventElement, { left: 0, width: 300 });

    await act(async () => {
      simulateDragAndDrop({
        source: getResizeHandle(eventElement, 'start'),
        target: getMonthViewCell(10),
      });
    });

    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-10T00:00:00.000Z');
    expect(updatedEvents[0].end).to.equal('2025-07-10T12:00:00Z');
  });

  it('should resize an event end onto the day of its start at the end of that day', async () => {
    // America/Havana springs forward from 00:00 to 01:00 on March 8th, 2026: the day starts at 01:00.
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Trip')
      .span('2026-03-08T14:00:00Z', '2026-03-10T16:00:00Z') // 10:00 CDT to 12:00 CDT
      .resizable(true)
      .build();

    render(
      <StandaloneMonthView
        events={[event]}
        resources={[]}
        displayTimezone="America/Havana"
        visibleDate={new Date('2026-03-15T12:00:00Z')}
        onEventsChange={handleEventsChange}
      />,
    );

    const eventElement = screen.getByRole('button', { name: /Trip/i });
    mockElementBounds(eventElement, { left: 0, width: 300 });

    await act(async () => {
      simulateDragAndDrop({
        source: getResizeHandle(eventElement, 'end'),
        target: getMonthViewCell(8),
      });
    });

    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2026-03-08T14:00:00Z');
    expect(updatedEvents[0].end).to.equal('2026-03-09T03:59:59.999Z'); // 23:59:59.999 CDT
  });

  it('should move a timed multi-day event by the day under the pointer', async () => {
    const handleEventsChange = vi.fn();
    // Monday 10:00 to Wednesday 09:00: the event covers the 3 cells of these dates.
    const event = EventBuilder.new()
      .id('event-1')
      .title('Trip')
      .span('2025-07-07T10:00:00Z', '2025-07-09T09:00:00Z')
      .draggable(true)
      .build();

    render(
      <StandaloneMonthView
        events={[event]}
        resources={[]}
        displayTimezone="UTC"
        onEventsChange={handleEventsChange}
      />,
    );

    const eventElement = screen.getAllByRole('button', { name: /Trip/i })[0];
    mockElementBounds(eventElement, { left: 0, width: 300 });

    // Grab the Wednesday part and drop it on Thursday: the event moves by one day.
    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getMonthViewCell(10),
        sourceClientX: 250,
      });
    });

    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-08T10:00:00.000Z');
    expect(updatedEvents[0].end).to.equal('2025-07-10T09:00:00.000Z');
  });

  it('should span and move an event by the cells of a row without weekends', async () => {
    const handleEventsChange = vi.fn();
    // Thursday 10:00 to Monday 09:00, in the row Wed 9th, Thu 10th, Fri 11th, Mon 14th and Tue 15th.
    const event = EventBuilder.new()
      .id('event-1')
      .title('Trip')
      .span('2025-07-10T10:00:00Z', '2025-07-14T09:00:00Z')
      .draggable(true)
      .build();

    render(
      <StandaloneMonthView
        events={[event]}
        resources={[]}
        displayTimezone="UTC"
        defaultPreferences={{ showWeekends: false, weekStartsOn: 3 }}
        onEventsChange={handleEventsChange}
      />,
    );

    // The event covers the cells of Thursday, Friday and Monday.
    const eventElement = screen.getAllByRole('button', { name: /Trip/i })[0];
    expect(eventElement.style.getPropertyValue('--grid-column-span')).to.equal('3');
    mockElementBounds(eventElement, { left: 0, width: 300 });

    // Grab the Monday cell and drop it on Tuesday: the event moves by one day.
    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getMonthViewCell(15),
        sourceClientX: 210,
      });
    });

    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2025-07-11T10:00:00.000Z');
    expect(updatedEvents[0].end).to.equal('2025-07-15T09:00:00.000Z');
  });

  it('should keep the time of day of an event moved across a DST transition', async () => {
    // Europe/Paris springs forward from 02:00 to 03:00 on March 29th, 2026.
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .id('event-1')
      .title('Meeting')
      .span('2026-03-28T09:00:00Z', '2026-03-28T10:00:00Z') // 10:00 to 11:00 CET
      .draggable(true)
      .build();

    render(
      <StandaloneMonthView
        events={[event]}
        resources={[]}
        displayTimezone="Europe/Paris"
        visibleDate={new Date('2026-03-15T12:00:00Z')}
        onEventsChange={handleEventsChange}
      />,
    );

    const eventElement = screen.getAllByRole('button', { name: /Meeting/i })[0];
    mockElementBounds(eventElement, { left: 0, width: 100 });

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getMonthViewCell(30),
        sourceClientX: 50,
      });
    });

    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2026-03-30T08:00:00.000Z'); // 10:00 CEST
    expect(updatedEvents[0].end).to.equal('2026-03-30T09:00:00.000Z'); // 11:00 CEST
  });

  // Browsers cannot change their timezone through process.env.TZ.
  it.skipIf(!isJSDOM)(
    'should move an event onto a repeated hour at its first instant, whatever the timezone of the system',
    async () => {
      // Europe/Paris falls back from 03:00 to 02:00 on October 25th, 2026: 02:30 comes twice.
      setSystemTimezone('America/New_York');
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .id('event-1')
        .title('Backup')
        .span('2026-10-24T00:30:00Z', '2026-10-24T00:45:00Z') // 02:30 CEST
        .draggable(true)
        .build();

      render(
        <StandaloneMonthView
          events={[event]}
          resources={[]}
          displayTimezone="Europe/Paris"
          visibleDate={new Date('2026-10-15T12:00:00Z')}
          onEventsChange={handleEventsChange}
        />,
      );

      const eventElement = screen.getAllByRole('button', { name: /Backup/i })[0];
      mockElementBounds(eventElement, { left: 0, width: 100 });

      await act(async () => {
        simulateDragAndDrop({
          source: eventElement,
          target: getMonthViewCell(25),
          sourceClientX: 50,
        });
      });

      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2026-10-25T00:30:00.000Z'); // the first 02:30
    },
  );

  // Browsers cannot change their timezone through process.env.TZ.
  it.skipIf(!isJSDOM)(
    'should resize an event end onto a repeated hour at its first instant, whatever the timezone of the system',
    async () => {
      // Europe/Paris falls back from 03:00 to 02:00 on October 25th, 2026: 02:45 comes twice.
      setSystemTimezone('America/New_York');
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .id('event-1')
        .title('Backup')
        .span('2026-10-23T10:00:00Z', '2026-10-24T00:45:00Z') // 12:00 CEST to 02:45 CEST
        .resizable(true)
        .build();

      render(
        <StandaloneMonthView
          events={[event]}
          resources={[]}
          displayTimezone="Europe/Paris"
          visibleDate={new Date('2026-10-15T12:00:00Z')}
          onEventsChange={handleEventsChange}
        />,
      );

      const eventElement = screen.getAllByRole('button', { name: /Backup/i })[0];
      mockElementBounds(eventElement, { left: 0, width: 200 });

      await act(async () => {
        simulateDragAndDrop({
          source: getResizeHandle(eventElement, 'end'),
          target: getMonthViewCell(25),
        });
      });

      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2026-10-23T10:00:00Z');
      expect(updatedEvents[0].end).to.equal('2026-10-25T00:45:00.000Z'); // the first 02:45
    },
  );

  // Browsers cannot change their timezone through process.env.TZ.
  it.skipIf(!isJSDOM)(
    'should move an event onto a day whose midnight a DST transition skips',
    async () => {
      // America/Havana springs forward from 00:00 to 01:00 on March 8th, 2026: the day starts at 01:00.
      setSystemTimezone('UTC');
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .id('event-1')
        .title('Lunch')
        .span('2026-03-09T16:00:00Z', '2026-03-09T17:00:00Z') // 12:00 to 13:00 CDT
        .draggable(true)
        .build();

      render(
        <StandaloneMonthView
          events={[event]}
          resources={[]}
          displayTimezone="America/Havana"
          visibleDate={new Date('2026-03-15T12:00:00Z')}
          onEventsChange={handleEventsChange}
        />,
      );

      const eventElement = screen.getAllByRole('button', { name: /Lunch/i })[0];
      mockElementBounds(eventElement, { left: 0, width: 100 });

      await act(async () => {
        simulateDragAndDrop({
          source: eventElement,
          target: getMonthViewCell(8),
          sourceClientX: 50,
        });
      });

      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2026-03-08T16:00:00.000Z');
      expect(updatedEvents[0].end).to.equal('2026-03-08T17:00:00.000Z');
    },
  );
});
