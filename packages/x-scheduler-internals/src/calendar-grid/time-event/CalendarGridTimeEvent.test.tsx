import { screen } from '@mui/internal-test-utils';
import { CalendarGrid } from '@mui/x-scheduler-internals/calendar-grid';
import * as React from 'react';
import { createSchedulerRenderer, describeConformance, EventBuilder } from 'test/utils/scheduler';
import type { SchedulerEvent } from '@mui/x-scheduler-internals/models';
import { EventCalendarProvider } from '@mui/x-scheduler-internals/event-calendar-provider';
import { toZonedDateTime } from '@mui/x-scheduler-internals/internals';
import { describe, it, expect } from 'vitest';

describe('<CalendarGrid.TimeEvent />', () => {
  const { render } = createSchedulerRenderer();

  const eventStart = toZonedDateTime(Date.now(), 'default');
  const eventEnd = toZonedDateTime(eventStart.epochMilliseconds + 3_600_000, 'default');

  // Mounts the event in the column context it needs.
  function renderEvent(node: React.ReactElement, events: SchedulerEvent[] = []) {
    return render(
      <EventCalendarProvider events={events}>
        <CalendarGrid.Root>
          <CalendarGrid.TimeColumn value={eventStart.toPlainDate()}>{node}</CalendarGrid.TimeColumn>
        </CalendarGrid.Root>
      </EventCalendarProvider>,
    );
  }

  describeConformance(
    <CalendarGrid.TimeEvent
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

  it('should use a precomputed position', () => {
    renderEvent(
      <CalendarGrid.TimeEvent
        eventId="fake-id"
        occurrenceKey="fake-key"
        start={eventStart}
        end={eventEnd}
        elementPosition={{
          position: 0.25,
          duration: 0.5,
          startingBeforeEdge: true,
          endingAfterEdge: false,
        }}
        renderDragPreview={() => null}
        data-testid="event"
      >
        <CalendarGrid.TimeEventResizeHandler side="start" data-testid="start-handle" />
        <CalendarGrid.TimeEventResizeHandler side="end" data-testid="end-handle" />
      </CalendarGrid.TimeEvent>,
    );

    const event = screen.getByTestId('event');
    expect(event.style.getPropertyValue('--y-position')).to.equal('25%');
    expect(event.style.getPropertyValue('--height')).to.equal('50%');
    expect(screen.queryByTestId('start-handle')).to.equal(null);
    expect(screen.queryByTestId('end-handle')).not.to.equal(null);
  });

  it('should leave the accessible name to the consumer', () => {
    renderEvent(
      <CalendarGrid.TimeEvent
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
        <CalendarGrid.TimeEvent
          eventId="read-only"
          occurrenceKey="read-only-key"
          start={eventStart}
          end={eventEnd}
          renderDragPreview={() => null}
          data-testid="read-only"
        />
        <CalendarGrid.TimeEvent
          eventId="editable"
          occurrenceKey="editable-key"
          start={eventStart}
          end={eventEnd}
          renderDragPreview={() => null}
          data-testid="editable"
        />
      </React.Fragment>,
      [readOnlyEvent, editableEvent],
    );

    expect(screen.getByTestId('read-only')).to.have.attribute('data-readonly');
    expect(screen.getByTestId('editable')).not.to.have.attribute('data-readonly');
  });

  it('should render a link instead of a button when an href is provided', () => {
    renderEvent(
      <CalendarGrid.TimeEvent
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
});
