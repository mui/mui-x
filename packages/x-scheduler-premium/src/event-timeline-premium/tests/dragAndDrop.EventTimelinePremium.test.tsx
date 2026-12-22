import * as React from 'react';
import { screen, within, act, fireEvent } from '@mui/internal-test-utils';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { StandaloneEvent } from '@mui/x-scheduler-internals/standalone-event';
import {
  createDate,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
  getResizeHandle,
  mockElementBounds,
  ResourceBuilder,
  simulateDragAndDrop,
  utcJuly4AllDayBuilder,
} from 'test/utils/scheduler';
import type { SchedulerResource } from '@mui/x-scheduler-internals/models';
import type {
  TimelineEventContentProps,
  TimelineEventContentPropsOverrides,
} from '@mui/x-scheduler-premium/models';
import { vi, describe, it, expect } from 'vitest';
import { getEventRow, mockAllEventRowBounds } from './dependencyTestUtils';

const engineering = ResourceBuilder.new().build();
const design = ResourceBuilder.new().build();
const marketing = ResourceBuilder.new().build();

const resources: SchedulerResource[] = [engineering, design];

/**
 * Mocks the event bounds from the position the component actually rendered, on rows of
 * `axisWidth` pixels, so a render↔drag mismatch cannot slip through hard-coded coordinates.
 */
function mockEventBoundsFromRender(
  axisWidth: number,
  title: string,
): { element: HTMLElement; left: number } {
  const element = screen.getByText(title).closest('.MuiEventTimeline-event') as HTMLElement;
  const xPosition = parseFloat(element.style.getPropertyValue('--x-position'));
  const width = parseFloat(element.style.getPropertyValue('--width'));
  expect(Number.isNaN(xPosition), '--x-position must be set on the event').to.equal(false);
  const left = (xPosition / 100) * axisWidth;
  mockElementBounds(element, {
    left,
    width: (width / 100) * axisWidth,
    height: 30,
  });
  return { element, left };
}

describe('EventTimelinePremium - Drag and Drop', () => {
  const { renderSettled } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  it('should move an event to a different resource', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .title('Team Standup')
      .singleDay('2025-07-03T09:00:00Z', 60)
      .resource(engineering)
      .draggable(true)
      .build();

    await renderSettled(
      <EventTimelinePremium
        resources={resources}
        events={[event]}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        preset="dayAndMonth"
        presets={['dayAndMonth']}
        onEventsChange={handleEventsChange}
      />,
    );

    mockAllEventRowBounds();

    const eventElement = screen.getByText('Team Standup');
    mockElementBounds(eventElement, { left: 100, width: 120, height: 30 });

    const designRow = getEventRow(design.id);

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: designRow,
        sourceClientX: 160,
        targetClientX: 160,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].resource).to.equal(design.id);
  });

  describe('resource declared without a setter', () => {
    const event = {
      ...EventBuilder.new()
        .title('Team Standup')
        .singleDay('2025-07-03T09:00:00Z', 60)
        .draggable(true)
        .resizable(true)
        .build(),
      team: engineering.id,
    };

    async function dragEventToRow(rowResourceId: string, resize = false) {
      const handleEventsChange = vi.fn();
      await renderSettled(
        <EventTimelinePremium
          resources={resources}
          events={[event]}
          eventModelStructure={{ resource: { getter: (item) => item.team } }}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndMonth"
          presets={['dayAndMonth']}
          onEventsChange={handleEventsChange}
        />,
      );

      mockAllEventRowBounds();
      const eventElement = screen
        .getByText('Team Standup')
        .closest<HTMLElement>('.MuiEventTimeline-event')!;
      mockElementBounds(eventElement, { left: 100, width: 120, height: 30 });

      await act(async () => {
        simulateDragAndDrop({
          source: resize ? getResizeHandle(eventElement, 'end') : eventElement,
          target: getEventRow(rowResourceId),
          sourceClientX: 160,
          targetClientX: 400,
        });
      });

      return handleEventsChange;
    }

    it('should not drop the event on another row', async () => {
      const handleEventsChange = await dragEventToRow(design.id);

      expect(handleEventsChange.mock.calls.length).to.equal(0);
    });

    it('should resize in the original row when released over another row', async () => {
      const handleEventsChange = await dragEventToRow(design.id, true);

      const [updatedEvent] = handleEventsChange.mock.calls[0][0];
      expect(updatedEvent.start).to.equal(event.start);
      expect(Date.parse(updatedEvent.end)).to.be.greaterThan(Date.parse(event.end));
      expect(updatedEvent.team).to.equal(engineering.id);
      expect(updatedEvent).not.to.have.property('resource');
    });

    it('should move the event in its own row without writing the resource', async () => {
      const handleEventsChange = await dragEventToRow(engineering.id);

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const [updatedEvent] = handleEventsChange.mock.calls[0][0];
      expect(updatedEvent.start).not.to.equal(event.start);
      expect(updatedEvent.team).to.equal(engineering.id);
      expect(updatedEvent).not.to.have.property('resource');
    });
  });

  it('should replace only the source resource when moving a multi-resource event to a different row', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .title('All Hands')
      .singleDay('2025-07-03T09:00:00Z', 60)
      .resources([engineering, design])
      .draggable(true)
      .build();

    await renderSettled(
      <EventTimelinePremium
        resources={[engineering, design, marketing]}
        events={[event]}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        preset="dayAndMonth"
        presets={['dayAndMonth']}
        onEventsChange={handleEventsChange}
      />,
    );

    mockAllEventRowBounds();

    const engineeringRow = getEventRow(engineering.id);
    const eventElement = within(engineeringRow).getByText('All Hands');
    mockElementBounds(eventElement, { left: 100, width: 120, height: 30 });

    const marketingRow = getEventRow(marketing.id);

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: marketingRow,
        sourceClientX: 160,
        targetClientX: 160,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    // The engineering row was replaced by marketing; design is untouched.
    expect(updatedEvents[0].resource).to.deep.equal([marketing.id, design.id]);
  });

  it('should dedupe instead of duplicating the resource id when dropping onto a row the event already occupies', async () => {
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .title('All Hands')
      .singleDay('2025-07-03T09:00:00Z', 60)
      .resources([engineering, design])
      .draggable(true)
      .build();

    await renderSettled(
      <EventTimelinePremium
        resources={[engineering, design]}
        events={[event]}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        preset="dayAndMonth"
        presets={['dayAndMonth']}
        onEventsChange={handleEventsChange}
      />,
    );

    mockAllEventRowBounds();

    const engineeringRow = getEventRow(engineering.id);
    const eventElement = within(engineeringRow).getByText('All Hands');
    mockElementBounds(eventElement, { left: 100, width: 120, height: 30 });

    const designRow = getEventRow(design.id);

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: designRow,
        sourceClientX: 160,
        targetClientX: 160,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    // Engineering is dropped and design was already present: no duplicate entry.
    expect(updatedEvents[0].resource).to.deep.equal([design.id]);
  });

  it('should render the timelineEventContent slot in the drag placeholder, with the dragged event and without naming it', async () => {
    function CustomEventContent(props: TimelineEventContentProps<{ code: string }>) {
      return (
        <span
          data-testid="custom-event-content"
          data-variant={props.variant}
          data-code={props.eventModel?.code}
        >
          {props.occurrence.title}
        </span>
      );
    }
    const event = {
      ...EventBuilder.new()
        .title('Team Standup')
        .singleDay('2025-07-03T09:00:00Z', 60)
        .resource(engineering)
        .draggable(true)
        .build(),
      code: 'WEB-101',
    };
    const namedResourceIds: SchedulerResource['id'][] = [];

    await renderSettled(
      <EventTimelinePremium
        resources={resources}
        events={[event]}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        preset="dayAndMonth"
        presets={['dayAndMonth']}
        onEventsChange={() => {}}
        getEventAriaLabel={({ resource, defaultAriaLabel }) => {
          namedResourceIds.push(resource.id);
          return defaultAriaLabel;
        }}
        slots={{
          // The overrides interface is only populated through module augmentation on the consumer side.
          timelineEventContent: CustomEventContent as React.ComponentType<
            TimelineEventContentProps & TimelineEventContentPropsOverrides
          >,
        }}
      />,
    );

    mockAllEventRowBounds();

    const eventElement = screen.getByText('Team Standup');
    mockElementBounds(eventElement, { left: 100, width: 120, height: 30 });

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getEventRow(design.id),
        sourceClientX: 160,
        targetClientX: 160,
        hold: true,
      });
      // pragmatic-drag-and-drop delivers `onDrag` on the next animation frame.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });

    try {
      const placeholder = document.querySelector<HTMLElement>('.MuiEventTimeline-eventPlaceholder');
      expect(placeholder).not.to.equal(null);
      const content = within(placeholder!).getByTestId('custom-event-content');
      expect(content.textContent).to.equal('Team Standup');
      expect(content.getAttribute('data-variant')).to.equal('placeholder');
      // The placeholder of a drag gets the event it moves.
      expect(content.getAttribute('data-code')).to.equal('WEB-101');
      // The placeholder is a preview: its content is neither announced nor focusable.
      expect(placeholder!.getAttribute('aria-hidden')).to.equal('true');
      expect(placeholder!.hasAttribute('inert')).to.equal(true);
      // So `getEventAriaLabel` only names the block of the row the event is dragged from.
      expect(namedResourceIds).to.include(engineering.id);
      expect(namedResourceIds).not.to.include(design.id);
    } finally {
      // Finish the held drag even when an assertion fails, so it does not leak into the next test.
      fireEvent.dragEnd(eventElement);
    }

    expect(document.querySelector('.MuiEventTimeline-eventPlaceholder')).to.equal(null);
  });

  it('should exclude the dragged occurrence of its own day when moved from another timezone', async () => {
    const handleEventsChange = vi.fn();
    // A UTC all-day weekly series displayed in New York: an all-day event is the same date in
    // every timezone.
    const event = utcJuly4AllDayBuilder()
      .title('Weekly sync')
      .recurrent('WEEKLY')
      .resource(engineering)
      .draggable(true)
      .build();

    const { user } = await renderSettled(
      <EventTimelinePremium
        resources={resources}
        events={[event]}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        displayTimezone="America/New_York"
        preset="dayAndMonth"
        presets={['dayAndMonth']}
        onEventsChange={handleEventsChange}
        features={{ recurringEvents: recurringEventsFeature }}
      />,
    );

    mockAllEventRowBounds();
    const eventElement = screen.getAllByText('Weekly sync')[0];
    mockElementBounds(eventElement, { left: 100, width: 120, height: 30 });

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getEventRow(engineering.id),
        sourceClientX: 160,
        targetClientX: 1000,
      });
    });

    // A recurring drop opens the scope dialog.
    await user.click(await screen.findByText(/Only this event/i));
    await user.click(screen.getByRole('button', { name: /Confirm/i }));

    // The exception is the occurrence's own day, as a date.
    const updatedEvents = handleEventsChange.mock.lastCall?.[0];
    const series = updatedEvents.find((item: { id: string }) => item.id === event.id)!;
    expect(series.exDates).to.deep.equal(['2025-07-04']);

    // The dragged occurrence detaches as a one-off keeping its all-day span. The landing
    // day depends on the pointer-to-axis math, so it is pinned in the month view instead,
    // where the drop targets a cell.
    const detached = updatedEvents.find((item: { id: string }) => item.id !== event.id)!;
    expect(detached.rrule).to.equal(undefined);
    expect(detached.allDay).to.equal(true);
  });

  it('should exclude the dragged occurrence of its own day when dragged from a secondary resource row', async () => {
    const handleEventsChange = vi.fn();
    // The same cross-timezone weekly occurrence renders once per resource row; the
    // appearance does not change which occurrence identity the drag carries.
    const event = utcJuly4AllDayBuilder()
      .title('Weekly sync')
      .recurrent('WEEKLY')
      .resources([engineering, design])
      .draggable(true)
      .build();

    const { user } = await renderSettled(
      <EventTimelinePremium
        resources={resources}
        events={[event]}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        displayTimezone="America/New_York"
        preset="dayAndMonth"
        presets={['dayAndMonth']}
        onEventsChange={handleEventsChange}
        features={{ recurringEvents: recurringEventsFeature }}
      />,
    );

    mockAllEventRowBounds();
    const eventElement = within(getEventRow(design.id)).getAllByText('Weekly sync')[0];
    mockElementBounds(eventElement, { left: 100, width: 120, height: 30 });

    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getEventRow(design.id),
        sourceClientX: 160,
        targetClientX: 1000,
      });
    });

    await user.click(await screen.findByText(/Only this event/i));
    await user.click(screen.getByRole('button', { name: /Confirm/i }));

    const updatedEvents = handleEventsChange.mock.lastCall?.[0];
    const series = updatedEvents.find((item: { id: string }) => item.id === event.id)!;
    expect(series.exDates).to.deep.equal(['2025-07-04']);

    // Dragging a secondary appearance detaches the occurrence without dropping the
    // resources it belongs to: the key does not identify which row it was dragged from.
    const detached = updatedEvents.find((item: { id: string }) => item.id !== event.id)!;
    expect(detached.rrule).to.equal(undefined);
    expect(detached.resource).to.deep.equal([engineering.id, design.id]);
  });

  it('should drop an event starting in the hour repeated by a DST transition where the cursor is', async () => {
    // Europe/Paris falls back from 03:00 to 02:00 on October 25th, 2026: the event starts at the
    // second 02:30, CET, which renders at the same position as the first one.
    const handleEventsChange = vi.fn();
    const event = EventBuilder.new()
      .title('Night shift')
      .span('2026-10-25T01:30:00Z', '2026-10-25T02:30:00Z')
      .resource(engineering)
      .draggable(true)
      .build();

    await renderSettled(
      <EventTimelinePremium
        resources={resources}
        events={[event]}
        displayTimezone="Europe/Paris"
        visibleDate={createDate('2026-10-25T12:00:00', 'Europe/Paris')}
        preset="dayAndHour"
        presets={['dayAndHour']}
        onEventsChange={handleEventsChange}
      />,
    );
    // 4 days of 1440 minutes: 1px per axis minute.
    const axisWidth = 4 * 1440;
    mockAllEventRowBounds(axisWidth);
    const { element: eventElement, left } = mockEventBoundsFromRender(axisWidth, 'Night shift');
    // 02:30 on the first day of the axis.
    expect(left).to.be.closeTo(150, 0.001);

    // Grabbed 10 minutes after its start and dropped 10 minutes after 10:00 on the same day.
    await act(async () => {
      simulateDragAndDrop({
        source: eventElement,
        target: getEventRow(engineering.id),
        sourceClientX: left + 10,
        targetClientX: 610,
      });
    });

    expect(handleEventsChange.mock.calls.length).to.equal(1);
    const updatedEvents = handleEventsChange.mock.calls[0][0];
    expect(updatedEvents[0].start).to.equal('2026-10-25T09:00:00.000Z'); // 10:00 CET
    expect(updatedEvents[0].end).to.equal('2026-10-25T10:00:00.000Z'); // 11:00 CET
  });

  describe('trimmed hour window (presetConfig)', () => {
    // dayAndHour trimmed to 8:00 → 20:00: 4 days × 720 visible minutes = 2880 axis
    // minutes. Rows are mocked at 2880px so 1px = 1 axis minute.
    const AXIS_WIDTH = 2880;

    async function renderTimeline(
      event: ReturnType<typeof EventBuilder.prototype.build>,
      spyFn: any,
    ) {
      const view = await renderSettled(
        <EventTimelinePremium
          resources={resources}
          events={[event]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
          presetConfig={{ dayAndHour: { startTime: 8, endTime: 20 } }}
          onEventsChange={spyFn}
        />,
      );
      mockAllEventRowBounds(AXIS_WIDTH);
      return view;
    }

    async function renderTimelineWithStandaloneEvent(
      data: Partial<React.ComponentProps<typeof StandaloneEvent>['data']>,
      spyFn: any,
      eventCreation?: React.ComponentProps<typeof EventTimelinePremium>['eventCreation'],
      preset: 'dayAndHour' | 'dayAndMonth' = 'dayAndHour',
      eventModelStructure?: React.ComponentProps<
        typeof EventTimelinePremium
      >['eventModelStructure'],
      onEventDrop?: () => void,
      slots?: React.ComponentProps<typeof EventTimelinePremium>['slots'],
    ) {
      const view = await renderSettled(
        <div>
          <StandaloneEvent
            data={{ id: 'external-1', title: 'External Job', ...data }}
            onEventDrop={onEventDrop}
            renderDragPreview={() => null}
          >
            External Job
          </StandaloneEvent>
          <EventTimelinePremium
            resources={resources}
            events={[]}
            visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            preset={preset}
            presets={[preset]}
            presetConfig={{ dayAndHour: { startTime: 8, endTime: 20 } }}
            canDragEventsFromTheOutside
            eventCreation={eventCreation}
            eventModelStructure={eventModelStructure}
            onEventsChange={spyFn}
            slots={slots}
          />
        </div>,
      );
      mockAllEventRowBounds(AXIS_WIDTH);
      return view;
    }

    it('should resize the end of an event spanning the hidden gap without jumping', async () => {
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .title('Overnight Job')
        .span('2025-07-03T18:00:00Z', '2025-07-04T10:00:00Z')
        .resource(engineering)
        .resizable(true)
        .build();

      await renderTimeline(event, handleEventsChange);

      // Rendered from axis minute 600 (18:00) with a 240 axis-minute span
      // (2h before the gap + 2h after it).
      const { element: eventElement, left } = mockEventBoundsFromRender(
        AXIS_WIDTH,
        'Overnight Job',
      );
      expect(left).to.be.closeTo(600, 0.001);

      const endHandle = getResizeHandle(eventElement, 'end');
      const sameRow = getEventRow(engineering.id);

      // Drag the end handle 60 axis minutes to the right: the end moves from
      // 10:00 to 11:00 on July 4. Using the real 16h duration instead of the
      // axis span would push the end a full hidden gap further.
      await act(async () => {
        simulateDragAndDrop({
          source: endHandle,
          target: sameRow,
          sourceClientX: 825,
          targetClientX: 885,
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-03T18:00:00Z');
      expect(updatedEvents[0].end).to.equal('2025-07-04T11:00:00.000Z');
    });

    it('should shift a window-clipped start by the dragged amount instead of snapping it to the window edge', async () => {
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .title('Early Shift')
        .span('2025-07-03T07:00:00Z', '2025-07-03T18:00:00Z')
        .resource(engineering)
        .draggable(true)
        .build();

      await renderTimeline(event, handleEventsChange);

      // The 07:00 start hides inside the hidden hours: the event renders clamped
      // to the window edge (axis minute 0).
      const { element: eventElement, left } = mockEventBoundsFromRender(AXIS_WIDTH, 'Early Shift');
      expect(left).to.be.closeTo(0, 0.001);

      const sameRow = getEventRow(engineering.id);

      // Drag one hour to the right: the real dates shift by one hour.
      await act(async () => {
        simulateDragAndDrop({
          source: eventElement,
          target: sameRow,
          sourceClientX: 10,
          targetClientX: 70,
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-03T08:00:00.000Z');
      expect(updatedEvents[0].end).to.equal('2025-07-03T19:00:00.000Z');
    });

    it('should not emit a change when the drag of a window-clipped event returns to its origin', async () => {
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .title('Early Shift')
        .span('2025-07-03T07:00:00Z', '2025-07-03T18:00:00Z')
        .resource(engineering)
        .draggable(true)
        .build();

      await renderTimeline(event, handleEventsChange);

      const { element: eventElement } = mockEventBoundsFromRender(AXIS_WIDTH, 'Early Shift');
      const sameRow = getEventRow(engineering.id);

      await act(async () => {
        simulateDragAndDrop({
          source: eventElement,
          target: sameRow,
          sourceClientX: 10,
          targetClientX: 10,
        });
      });

      // The reconstructed dates equal the original ones, so the drop is a no-op
      // (the buggy clamped reconstruction used to commit 07:00 → 08:00 here).
      expect(handleEventsChange.mock.calls.length).to.equal(0);
    });

    it('should move an event spanning the hidden gap by the dragged amount and keep its real duration', async () => {
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .title('Overnight Job')
        .span('2025-07-03T18:00:00Z', '2025-07-04T10:00:00Z')
        .resource(engineering)
        .draggable(true)
        .build();

      await renderTimeline(event, handleEventsChange);

      const { element: eventElement, left } = mockEventBoundsFromRender(
        AXIS_WIDTH,
        'Overnight Job',
      );
      expect(left).to.be.closeTo(600, 0.001);

      const sameRow = getEventRow(engineering.id);

      // +60 axis minutes: 16h real duration is preserved across the hidden gap.
      await act(async () => {
        simulateDragAndDrop({
          source: eventElement,
          target: sameRow,
          sourceClientX: 610,
          targetClientX: 670,
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-03T19:00:00.000Z');
      expect(updatedEvents[0].end).to.equal('2025-07-04T11:00:00.000Z');
    });

    it('should move an event starting before the collection without shifting it by the hidden hours', async () => {
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .title('Long Job')
        .span('2025-07-02T10:00:00Z', '2025-07-03T12:00:00Z')
        .resource(engineering)
        .draggable(true)
        .build();

      await renderTimeline(event, handleEventsChange);

      // Starts before the collection: rendered from the row start.
      const { element: eventElement, left } = mockEventBoundsFromRender(AXIS_WIDTH, 'Long Job');
      expect(left).to.be.closeTo(0, 0.001);

      const sameRow = getEventRow(engineering.id);

      await act(async () => {
        simulateDragAndDrop({
          source: eventElement,
          target: sameRow,
          sourceClientX: 10,
          targetClientX: 70,
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-02T11:00:00.000Z');
      expect(updatedEvents[0].end).to.equal('2025-07-03T13:00:00.000Z');
    });

    it('should resize the start of an event through the axis instead of real milliseconds', async () => {
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .title('Overnight Job')
        .span('2025-07-03T18:00:00Z', '2025-07-04T10:00:00Z')
        .resource(engineering)
        .resizable(true)
        .build();

      await renderTimeline(event, handleEventsChange);

      const { element: eventElement, left } = mockEventBoundsFromRender(
        AXIS_WIDTH,
        'Overnight Job',
      );
      expect(left).to.be.closeTo(600, 0.001);

      const startHandle = getResizeHandle(eventElement, 'start');
      const sameRow = getEventRow(engineering.id);

      // 60 axis minutes to the left: 18:00 → 17:00. A real-milliseconds mapping
      // would land at 09:00.
      await act(async () => {
        simulateDragAndDrop({
          source: startHandle,
          target: sameRow,
          sourceClientX: 600,
          targetClientX: 540,
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-03T17:00:00.000Z');
      expect(updatedEvents[0].end).to.equal('2025-07-04T10:00:00Z');
    });

    // Whole days: four days of 1440 axis minutes, mocked at 5760px so 1px = 1 axis minute.
    const WHOLE_DAYS_AXIS_WIDTH = 5760;

    async function renderWholeDaysTimeline(
      event: ReturnType<typeof EventBuilder.prototype.build>,
      spyFn: any,
    ) {
      const view = await renderSettled(
        <EventTimelinePremium
          resources={resources}
          events={[event]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          presets={['dayAndHour']}
          presetConfig={{ dayAndHour: { startTime: 0, endTime: 24 } }}
          onEventsChange={spyFn}
        />,
      );
      mockAllEventRowBounds(WHOLE_DAYS_AXIS_WIDTH);
      return view;
    }

    // The rendered bounds of an all-day event of `dayCount` days, and the axis pixels of a
    // minute. The events start on the visible date: the browser only renders the first days.
    function mockAllDayEventBounds(title: string, dayCount: number) {
      const { element, left } = mockEventBoundsFromRender(WHOLE_DAYS_AXIS_WIDTH, title);
      const width =
        (parseFloat(element.style.getPropertyValue('--width')) / 100) * WHOLE_DAYS_AXIS_WIDTH;
      return { element, left, right: left + width, pxPerMinute: width / (dayCount * 1440) };
    }

    it('should resize an all-day event to the next whole day and keep its row when released over another row', async () => {
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .title('Holiday')
        .span('2025-07-03', '2025-07-04', { allDay: true })
        .resource(engineering)
        .resizable(true)
        .build();

      await renderWholeDaysTimeline(event, handleEventsChange);
      const { element, right, pxPerMinute } = mockAllDayEventBounds('Holiday', 1);

      // Half a day to the right: the end snaps to the start of July 5th.
      await act(async () => {
        simulateDragAndDrop({
          source: getResizeHandle(element, 'end'),
          target: getEventRow(design.id),
          sourceClientX: right,
          targetClientX: right + 720 * pxPerMinute,
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-03');
      expect(updatedEvents[0].end).to.equal('2025-07-05');
      expect(updatedEvents[0].resource).to.equal(engineering.id);
    });

    it('should resize the start of an all-day event to a whole day and keep its end', async () => {
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .title('Holiday')
        .span('2025-07-03', '2025-07-05', { allDay: true })
        .resource(engineering)
        .resizable(true)
        .build();

      await renderWholeDaysTimeline(event, handleEventsChange);
      const { element, left, pxPerMinute } = mockAllDayEventBounds('Holiday', 2);

      // A day and a half to the right: the start snaps to July 4th, the end stays.
      await act(async () => {
        simulateDragAndDrop({
          source: getResizeHandle(element, 'start'),
          target: getEventRow(engineering.id),
          sourceClientX: left,
          targetClientX: left + 2160 * pxPerMinute,
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-04');
      expect(updatedEvents[0].end).to.equal('2025-07-05');
    });

    it('should not offer a resize handle on a bound hidden by the hour window', async () => {
      const handleEventsChange = vi.fn();
      const event = EventBuilder.new()
        .title('Early Shift')
        .span('2025-07-03T06:00:00Z', '2025-07-03T12:00:00Z')
        .resource(engineering)
        .resizable(true)
        .build();

      await renderTimeline(event, handleEventsChange);

      const eventElement = screen
        .getByText('Early Shift')
        .closest('.MuiEventTimeline-event') as HTMLElement;

      // The 06:00 start renders clamped to the window edge, so its handle would
      // resize from a position that is not the real start.
      expect(eventElement.querySelector('[data-start]')).to.equal(null);
      expect(eventElement.querySelector('[data-end]')).not.to.equal(null);
    });

    it('should drop a standalone event into a trimmed row through the axis', async () => {
      const handleEventsChange = vi.fn();
      await renderTimelineWithStandaloneEvent({ duration: 60 }, handleEventsChange);

      const standaloneElement = screen.getByText('External Job');
      const row = getEventRow(engineering.id);

      // Axis minute 840 = one full visible day (720) + 120 → July 4, 10:00.
      await act(async () => {
        simulateDragAndDrop({
          source: standaloneElement,
          target: row,
          targetClientX: 840,
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents.length).to.equal(1);
      expect(updatedEvents[0].start).to.equal('2025-07-04T10:00:00.000Z');
      expect(updatedEvents[0].end).to.equal('2025-07-04T11:00:00.000Z');
    });

    it('should pass a null event to the timelineEventContent slot of the placeholder of a standalone event', async () => {
      function CustomEventContent(props: TimelineEventContentProps) {
        return (
          <span data-testid="custom-event-content">
            {props.eventModel === null ? 'no event' : 'event'}
          </span>
        );
      }
      await renderTimelineWithStandaloneEvent(
        { duration: 60 },
        () => {},
        undefined,
        'dayAndHour',
        undefined,
        undefined,
        {
          timelineEventContent: CustomEventContent as React.ComponentType<
            TimelineEventContentProps & TimelineEventContentPropsOverrides
          >,
        },
      );

      const standaloneElement = screen.getByText('External Job');

      await act(async () => {
        simulateDragAndDrop({
          source: standaloneElement,
          target: getEventRow(engineering.id),
          targetClientX: 840,
          hold: true,
        });
        // pragmatic-drag-and-drop delivers `onDrag` on the next animation frame.
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
      });

      try {
        const placeholder = document.querySelector<HTMLElement>(
          '.MuiEventTimeline-eventPlaceholder',
        );
        expect(placeholder).not.to.equal(null);
        expect(within(placeholder!).getByTestId('custom-event-content').textContent).to.equal(
          'no event',
        );
      } finally {
        // Finish the held drag even when an assertion fails, so it does not leak into the next test.
        fireEvent.dragEnd(standaloneElement);
      }
    });

    it.each([
      ['its own duration in its unit', { duration: 2, durationUnit: 'hour' }, undefined, '12:00'],
      [
        'its own duration in minutes, whatever the unit of the `eventCreation` prop',
        { duration: 90 },
        { duration: 2, durationUnit: 'day' },
        '11:30',
      ],
      [
        'the duration of the `eventCreation` prop when it has none',
        { durationUnit: 'day' },
        { duration: 45 },
        '10:45',
      ],
    ] as const)(
      'should give a dropped standalone event %s',
      async (_, data, eventCreation, expectedEndTime) => {
        const handleEventsChange = vi.fn();
        await renderTimelineWithStandaloneEvent(data, handleEventsChange, eventCreation);

        // Axis minute 840 → July 4, 10:00.
        await act(async () => {
          simulateDragAndDrop({
            source: screen.getByText('External Job'),
            target: getEventRow(engineering.id),
            targetClientX: 840,
          });
        });

        const created = handleEventsChange.mock.calls[0][0][0];
        expect(created.start).to.equal('2025-07-04T10:00:00.000Z');
        expect(created.end).to.equal(`2025-07-04T${expectedEndTime}:00.000Z`);
        // The duration is not a property of the event.
        expect(created).not.to.have.property('duration');
        expect(created).not.to.have.property('durationUnit');
      },
    );

    it('should make a dropped all-day standalone event last its duration in days from the day it is dropped on', async () => {
      const handleEventsChange = vi.fn();
      await renderTimelineWithStandaloneEvent(
        { allDay: true, duration: 2, durationUnit: 'day' },
        handleEventsChange,
      );

      // Axis minute 840 → July 4, 10:00.
      await act(async () => {
        simulateDragAndDrop({
          source: screen.getByText('External Job'),
          target: getEventRow(engineering.id),
          targetClientX: 840,
        });
      });

      const created = handleEventsChange.mock.calls[0][0][0];
      expect(created.start).to.equal('2025-07-04');
      expect(created.end).to.equal('2025-07-06');
    });

    it.each([
      ['all-day when its data does not say', { duration: 2, durationUnit: 'day' }, true],
      ['timed when its data says so', { allDay: false, duration: 2, durationUnit: 'day' }, false],
    ] as const)(
      'should make a standalone event dropped on a preset without hours %s',
      async (_, data, expectedAllDay) => {
        const handleEventsChange = vi.fn();
        await renderTimelineWithStandaloneEvent(data, handleEventsChange, undefined, 'dayAndMonth');

        // The 19th of the 56 days of the preset.
        await act(async () => {
          simulateDragAndDrop({
            source: screen.getByText('External Job'),
            target: getEventRow(engineering.id),
            targetClientX: (AXIS_WIDTH / 56) * 18.5,
          });
        });

        const created = handleEventsChange.mock.calls[0][0][0];
        expect(created.allDay).to.equal(expectedAllDay);
        expect(created.start.slice(0, 10)).to.equal('2025-07-21');
        // An all-day event has date-only bounds.
        expect(created.start.length === 10).to.equal(expectedAllDay);
        expect(created.end.slice(0, 10)).to.equal('2025-07-23');
      },
    );

    it.each([
      {
        name: 'reject an implicitly all-day drop',
        data: {},
        structure: { allDay: { getter: () => false } },
        expectedCalls: 0,
      },
      {
        name: 'accept an explicitly timed drop',
        data: { allDay: false },
        structure: { allDay: { getter: () => false } },
        expectedCalls: 1,
      },
      {
        name: 'reject a drop on a read-only resource field',
        data: { allDay: false },
        structure: { resource: { getter: () => undefined } },
        expectedCalls: 0,
      },
    ])(
      'should $name on a preset without hours with a getter-only field',
      async ({ data, structure, expectedCalls }) => {
        const onEventsChange = vi.fn();
        const onEventDrop = vi.fn();
        await renderTimelineWithStandaloneEvent(
          data,
          onEventsChange,
          undefined,
          'dayAndMonth',
          structure,
          onEventDrop,
        );

        await act(async () => {
          simulateDragAndDrop({
            source: screen.getByText('External Job'),
            target: getEventRow(engineering.id),
            targetClientX: (AXIS_WIDTH / 56) * 18.5,
          });
        });

        expect(onEventsChange).toHaveBeenCalledTimes(expectedCalls);
        expect(onEventDrop).toHaveBeenCalledTimes(expectedCalls);
      },
    );

    it('should keep a drop on the exact right edge of the axis inside the collection', async () => {
      const handleEventsChange = vi.fn();
      await renderTimelineWithStandaloneEvent({ duration: 60 }, handleEventsChange);

      const standaloneElement = screen.getByText('External Job');
      const row = getEventRow(engineering.id);

      // Axis minute 2880 is the seam after the last visible day: unclamped it maps
      // to July 7 (outside the collection) and the created event would vanish.
      await act(async () => {
        simulateDragAndDrop({
          source: standaloneElement,
          target: row,
          targetClientX: AXIS_WIDTH,
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-06T19:45:00.000Z');
    });

    it('should keep a drop past the left edge of the axis inside the collection', async () => {
      const handleEventsChange = vi.fn();
      await renderTimelineWithStandaloneEvent({ duration: 60 }, handleEventsChange);

      const standaloneElement = screen.getByText('External Job');
      const row = getEventRow(engineering.id);

      // A negative axis offset would resolve into the day before the collection,
      // where the created event would not be rendered at all.
      await act(async () => {
        simulateDragAndDrop({
          source: standaloneElement,
          target: row,
          targetClientX: -10,
        });
      });

      expect(handleEventsChange.mock.calls.length).to.equal(1);
      const updatedEvents = handleEventsChange.mock.calls[0][0];
      expect(updatedEvents[0].start).to.equal('2025-07-03T08:00:00.000Z');
    });
  });
});
