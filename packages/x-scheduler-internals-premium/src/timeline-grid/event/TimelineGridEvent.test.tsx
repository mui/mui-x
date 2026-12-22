import * as React from 'react';
import { screen } from '@mui/internal-test-utils';
import type { SchedulerEvent } from '@mui/x-scheduler-internals/models';
import { TimelineGrid } from '@mui/x-scheduler-internals-premium/timeline-grid';
import { EventTimelinePremiumProvider } from '@mui/x-scheduler-internals-premium/event-timeline-premium-provider';
import {
  createSchedulerRenderer,
  describeConformance,
  endOfDay,
  EventBuilder,
  ResourceBuilder,
  startOfDay,
} from 'test/utils/scheduler';
import { toZonedDateTime } from '@mui/x-scheduler-internals/internals';
import { describe, it, expect } from 'vitest';

describe('<TimelineGrid.Event />', () => {
  const { render } = createSchedulerRenderer();

  const start = toZonedDateTime(startOfDay(new Date()).getTime(), 'default');
  const end = toZonedDateTime(endOfDay(new Date()).getTime(), 'default');

  // Mounts the event in the row context it needs.
  function renderEvent(node: React.ReactElement, events: SchedulerEvent[] = []) {
    return render(
      <EventTimelinePremiumProvider events={events} resources={[ResourceBuilder.new().build()]}>
        <TimelineGrid.Root>
          <TimelineGrid.BodyRow index={0}>
            <TimelineGrid.EventRow resourceId="r1">{() => node}</TimelineGrid.EventRow>
          </TimelineGrid.BodyRow>
        </TimelineGrid.Root>
      </EventTimelinePremiumProvider>,
    );
  }

  describeConformance(
    <TimelineGrid.Event
      eventId="fake-id"
      occurrenceKey="fake-key"
      start={start}
      end={end}
      renderDragPreview={() => null}
    />,
    () => ({
      refInstanceof: window.HTMLDivElement,
      render(node) {
        return renderEvent(node);
      },
    }),
  );

  it('should use a precomputed timeline position', () => {
    renderEvent(
      <TimelineGrid.Event
        eventId="fake-id"
        occurrenceKey="fake-key"
        start={start}
        end={end}
        elementPosition={{
          position: 0.25,
          duration: 0.5,
          startingBeforeEdge: true,
          endingAfterEdge: false,
        }}
        renderDragPreview={() => null}
        data-testid="event"
      />,
    );

    const event = screen.getByTestId('event');
    expect(event.style.getPropertyValue('--x-position')).to.equal('25%');
    expect(event.style.getPropertyValue('--width')).to.equal('50%');
    expect(event).to.have.attribute('data-starting-before-edge');
    expect(event).not.to.have.attribute('data-ending-after-edge');
  });

  it('should leave the accessible name to the consumer', () => {
    renderEvent(
      <TimelineGrid.Event
        eventId="fake-id"
        occurrenceKey="fake-key"
        start={start}
        end={end}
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
        <TimelineGrid.Event
          eventId="read-only"
          occurrenceKey="read-only-key"
          start={start}
          end={end}
          renderDragPreview={() => null}
          data-testid="read-only"
        />
        <TimelineGrid.Event
          eventId="editable"
          occurrenceKey="editable-key"
          start={start}
          end={end}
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
      <TimelineGrid.Event
        eventId="fake-id"
        occurrenceKey="fake-key"
        start={start}
        end={end}
        renderDragPreview={() => null}
        href="/orders/1"
        data-testid="event"
      />,
    );

    const event = screen.getByTestId('event');
    expect(event.tagName).to.equal('A');
    expect(event).to.have.attribute('href', '/orders/1');
    expect(event).to.have.attribute('data-link');
    expect(event).to.have.attribute('data-occurrence-key', 'fake-key');
    expect(event).not.to.have.attribute('role');
    // An `<a href>` is focusable by default, so the roving `tabIndex` must be set explicitly.
    expect(event).to.have.attribute('tabindex', '-1');
  });
});
