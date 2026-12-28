import * as React from 'react';
import { screen } from '@mui/internal-test-utils';
import { CalendarGrid } from '@mui/x-scheduler-internals/calendar-grid';
import { EventCalendarProvider } from '@mui/x-scheduler-internals/event-calendar-provider';
import {
  createDate,
  createSchedulerRenderer,
  describeConformance,
  endOfDay,
  EventBuilder,
} from 'test/utils/scheduler';
import { toZonedDateTime } from '@mui/x-scheduler-internals/internals';
import { describe, it, expect } from 'vitest';
import { toPlainDate } from '../../internals/utils/plain-date-utils/timeZone';

describe('<CalendarGrid.DayEvent />', () => {
  const { render } = createSchedulerRenderer();

  const eventStart = toZonedDateTime(Date.now(), 'default');
  const eventEnd = toZonedDateTime(eventStart.epochMilliseconds + 3_600_000, 'default');

  type ProviderProps = React.ComponentProps<typeof EventCalendarProvider>;

  // Mounts the event in the row and cell contexts it needs. The cell is the first day of the row.
  function renderEvent(
    node: React.ReactElement,
    options: Partial<Pick<ProviderProps, 'events' | 'resources'>> & {
      rowStart?: Date;
      rowEnd?: Date;
    } = {},
  ) {
    const {
      events = [],
      resources = [],
      rowStart = new Date(eventStart.epochMilliseconds),
      rowEnd = new Date(eventEnd.epochMilliseconds),
    } = options;
    const cellDate = toPlainDate(rowStart.getTime(), 'default');
    return render(
      <EventCalendarProvider events={events} resources={resources}>
        <CalendarGrid.Root>
          <CalendarGrid.DayRow start={rowStart.getTime()} end={rowEnd.getTime()} days={[cellDate]}>
            <CalendarGrid.DayCell value={cellDate}>{node}</CalendarGrid.DayCell>
          </CalendarGrid.DayRow>
        </CalendarGrid.Root>
      </EventCalendarProvider>,
    );
  }

  describeConformance(
    <CalendarGrid.DayEvent
      eventId="fake-id"
      occurrenceKey="fake-key"
      start={eventStart}
      end={eventEnd}
      renderDragPreview={() => null}
    />,
    () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return renderEvent(node);
      },
    }),
  );

  describe('edge flags', () => {
    // Week row Jul 7 → Jul 13 2025.
    const rowStart = createDate('2025-07-07T00:00:00Z');
    const rowEnd = endOfDay(createDate('2025-07-13T00:00:00Z'));

    function renderDayEvent(start: string, end: string) {
      return renderEvent(
        <CalendarGrid.DayEvent
          eventId="fake-id"
          occurrenceKey="fake-key"
          start={toZonedDateTime(createDate(start).getTime(), 'default')}
          end={toZonedDateTime(createDate(end).getTime(), 'default')}
          renderDragPreview={() => null}
          data-testid="event"
        />,
        { rowStart, rowEnd },
      );
    }

    it('should not flag an event ending exactly at midnight after the row as continuing', () => {
      // The rendered right edge is the real end: nothing is hidden behind it, so a
      // continuation arrow would lie and the end resize handle is safe to expose.
      renderDayEvent('2025-07-12T20:00:00Z', '2025-07-14T00:00:00Z');
      expect(screen.getByTestId('event')).not.to.have.attribute('data-ending-after-edge');
    });

    it('should flag an event continuing into the next row', () => {
      renderDayEvent('2025-07-12T20:00:00Z', '2025-07-14T10:00:00Z');
      expect(screen.getByTestId('event')).to.have.attribute('data-ending-after-edge');
    });
  });

  it('should leave the accessible name to the consumer', () => {
    renderEvent(
      <CalendarGrid.DayEvent
        eventId="fake-id"
        occurrenceKey="fake-key"
        start={eventStart}
        end={eventEnd}
        renderDragPreview={() => null}
        data-testid="event"
      />,
    );

    const event = screen.getByTestId('event');
    expect(event).not.to.have.attribute('aria-label');
    expect(event).not.to.have.attribute('aria-labelledby');
  });

  it('should set data-readonly when the event is read-only', () => {
    const readOnlyEvent = EventBuilder.new().id('read-only').readOnly().build();
    const editableEvent = EventBuilder.new().id('editable').build();

    renderEvent(
      <React.Fragment>
        <CalendarGrid.DayEvent
          eventId="read-only"
          occurrenceKey="read-only-key"
          start={eventStart}
          end={eventEnd}
          renderDragPreview={() => null}
          data-testid="read-only"
        />
        <CalendarGrid.DayEvent
          eventId="editable"
          occurrenceKey="editable-key"
          start={eventStart}
          end={eventEnd}
          renderDragPreview={() => null}
          data-testid="editable"
        />
      </React.Fragment>,
      { events: [readOnlyEvent, editableEvent] },
    );

    expect(screen.getByTestId('read-only')).to.have.attribute('data-readonly');
    expect(screen.getByTestId('editable')).not.to.have.attribute('data-readonly');
  });

  it('should render a link instead of a button when an href is provided', () => {
    renderEvent(
      <CalendarGrid.DayEvent
        eventId="fake-id"
        occurrenceKey="fake-key"
        start={eventStart}
        end={eventEnd}
        renderDragPreview={() => null}
        href="/orders/1"
        data-testid="event"
      />,
    );

    const event = screen.getByTestId('event');
    expect(event.tagName).to.equal('A');
    expect(event).to.have.attribute('href', '/orders/1');
    expect(event).to.have.attribute('data-link');
    expect(event).not.to.have.attribute('role');
    // An `<a href>` is focusable by default, so the roving `tabIndex` must be set explicitly.
    expect(event).to.have.attribute('tabindex', '-1');
  });

  it('should render a button when the href is empty', () => {
    renderEvent(
      <CalendarGrid.DayEvent
        eventId="fake-id"
        occurrenceKey="fake-key"
        start={eventStart}
        end={eventEnd}
        renderDragPreview={() => null}
        href=""
        data-testid="event"
      />,
    );

    const event = screen.getByTestId('event');
    expect(event.tagName).to.equal('DIV');
    expect(event).to.have.attribute('role', 'button');
  });
});
