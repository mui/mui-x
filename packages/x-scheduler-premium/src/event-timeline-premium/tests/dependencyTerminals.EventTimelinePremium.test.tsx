import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { isJSDOM } from 'test/utils/skipIf';
import {
  absorbObserverFrames,
  createDate,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
  mockElementBounds,
  ResourceBuilder,
  simulateDragAndDrop,
} from 'test/utils/scheduler';
import { StandaloneDayViewPremium } from '@mui/x-scheduler-premium/day-view-premium';
import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildDependency,
  createDependencyTimelineRenderer,
  getArrowPaths,
  getEventElement,
  getPathCoordinates,
  getRecurringEventElement,
  resource1,
  resource2,
  TestTimeline,
} from './dependencyTestUtils';
import { eventTimelinePremiumClasses } from '../eventTimelinePremiumClasses';

const eventA = EventBuilder.new()
  .id('event-a')
  .title('Event A')
  .singleDay('2025-07-03T09:00:00Z')
  .resource(resource1)
  .build();
const eventB = EventBuilder.new()
  .id('event-b')
  .title('Event B')
  .singleDay('2025-07-03T11:00:00Z')
  .resource(resource1)
  .build();
const recurringEvent = EventBuilder.new()
  .id('event-r')
  .title('Recurring event')
  .singleDay('2025-07-03T13:00:00Z')
  .recurrent('DAILY')
  .resource(resource1)
  .build();

function getTerminal(title: string, resourceId?: string, side: 'start' | 'end' = 'end') {
  // The terminals render in an overlay outside the event elements, tied to their
  // event by the occurrence key — qualified by the resource for events appearing on
  // several rows. The key is appearance-invariant, so any rendered appearance serves
  // to read it.
  const occurrenceKey = screen
    .getAllByText(title)[0]
    .closest('[data-occurrence-key]')!
    .getAttribute('data-occurrence-key');
  const resourceSelector =
    resourceId === undefined ? '' : `[data-resource-id="${CSS.escape(resourceId)}"]`;
  return document.querySelector<HTMLElement>(
    `[data-dependency-terminal="${CSS.escape(occurrenceKey!)}"]${resourceSelector}[data-side="${side}"]`,
  );
}

function getAppearanceElement(title: string, resourceId: string) {
  // An event assigned to several resources renders one appearance per row: pick the
  // one inside the requested resource's row.
  return screen
    .getAllByText(title)
    .map((element) => element.closest('[data-occurrence-key]')!)
    .find(
      (element) =>
        element.closest('[data-resource-id]')?.getAttribute('data-resource-id') === resourceId,
    )!;
}

function simulateTerminalDrag(
  sourceTitle: string,
  targetElement: Element,
  sourceSide: 'start' | 'end' = 'end',
) {
  act(() => {
    simulateDragAndDrop({
      source: getTerminal(sourceTitle, undefined, sourceSide)!,
      target: targetElement,
    });
  });
}

/**
 * The point where a drawn path ends, parsed from its last `L` command.
 */
function getLineEnd(path: Element) {
  const match = path.getAttribute('d')!.match(/L ([\d.-]+) ([\d.-]+)$/)!;
  return { x: Number(match[1]), y: Number(match[2]) };
}

/**
 * The x where a drawn path starts, parsed from its `M` command.
 */
function getLineStartX(path: Element): number {
  return Number(path.getAttribute('d')!.match(/^M ([\d.-]+)/)![1]);
}

describe('<EventTimelinePremium /> dependency terminals', () => {
  const { renderSettled } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });
  const { renderTimeline } = createDependencyTimelineRenderer(renderSettled);

  afterEach(() => {
    // A failed assertion mid-gesture must not leak pragmatic's global drag state or
    // an armed click swallow into the next test.
    fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
    fireEvent.dragEnd(document.body, { dataTransfer: new DataTransfer() });
    fireEvent.click(document.body);
  });

  describe('terminal rendering', () => {
    it('should not render a start terminal on an event starting before the collection start', async () => {
      // Starts a month early and ends inside the initial viewport: the end edge can
      // anchor a gesture, the start edge cannot — same rule as the resize handles.
      const clippedEvent = EventBuilder.new()
        .id('event-clipped')
        .title('Clipped event')
        .singleDay('2025-06-01T09:00:00Z', 32 * 24 * 60 + 60)
        .resource(resource1)
        .build();
      await renderTimeline({ events: [eventA, clippedEvent], dependencies: [] });

      expect(getTerminal('Clipped event', undefined, 'end')).not.to.equal(null);
      expect(getTerminal('Clipped event', undefined, 'start')).to.equal(null);
    });

    it('should slide the start terminal over the event at the collection start', async () => {
      // Starts exactly on the collection start: the edge is inside the collection, but
      // the outside circle would overflow the events area.
      const edgeEvent = EventBuilder.new()
        .id('event-edge')
        .title('Edge event')
        .singleDay(DEFAULT_TESTING_VISIBLE_DATE_STR)
        .resource(resource1)
        .build();
      await renderTimeline({ events: [edgeEvent], dependencies: [] });

      expect(getTerminal('Edge event', undefined, 'start')!.style.insetInlineStart).to.equal(
        '10px',
      );
    });

    it('should reveal both terminals while its event is hovered', async () => {
      await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      fireEvent.pointerOver(getEventElement('Event A'));

      expect(getTerminal('Event A', undefined, 'start')!.hasAttribute('data-visible')).to.equal(
        true,
      );
      expect(getTerminal('Event A', undefined, 'end')!.hasAttribute('data-visible')).to.equal(true);
    });

    it('should not render terminals when the dependencies feature is not enabled', async () => {
      await renderTimeline({ events: [eventA, eventB] });

      expect(getTerminal('Event A')).to.equal(null);
    });

    it('should not render a terminal on recurring events', async () => {
      await renderTimeline({ events: [eventA, recurringEvent], dependencies: [] });

      expect(getTerminal('Event A')).not.to.equal(null);
      expect(getTerminal('Recurring event')).to.equal(null);
    });

    it('should not render an end terminal on an event ending after the collection end', async () => {
      // ~20 days: overflows the dayAndHour preset range, so the end edge is outside
      // the collection — same rule as the end resize handle.
      const overflowingEvent = EventBuilder.new()
        .id('event-overflow')
        .title('Overflowing event')
        .singleDay('2025-07-03T09:00:00Z', 20 * 24 * 60)
        .resource(resource1)
        .build();
      await renderTimeline({ events: [eventA, overflowingEvent], dependencies: [] });

      expect(getTerminal('Event A')).not.to.equal(null);
      expect(getTerminal('Overflowing event')).to.equal(null);
    });

    it('should reveal a terminal that appears while its event stays hovered', async () => {
      // The two terminals of an appearance come and go separately: an end edge
      // pulled back inside the collection mounts its terminal under a pointer that
      // already revealed the start one.
      const overflowingEvent = EventBuilder.new()
        .id('event-overflow')
        .title('Overflowing event')
        .singleDay('2025-07-03T09:00:00Z', 20 * 24 * 60)
        .resource(resource1)
        .build();
      const { store } = await renderTimeline({ events: [overflowingEvent], dependencies: [] });

      fireEvent.pointerOver(getEventElement('Overflowing event'));
      expect(
        getTerminal('Overflowing event', undefined, 'start')!.hasAttribute('data-visible'),
      ).to.equal(true);

      act(() => {
        store.updateEvent({
          id: 'event-overflow',
          end: createDate('2025-07-03T11:00:00Z'),
        });
      });
      fireEvent.pointerOver(getEventElement('Overflowing event'));

      expect(
        getTerminal('Overflowing event', undefined, 'end')!.hasAttribute('data-visible'),
      ).to.equal(true);
    });

    it('should reveal the terminal while its event is hovered', async () => {
      await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(false);

      fireEvent.pointerOver(getEventElement('Event A'));
      expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(true);
      expect(getTerminal('Event B')!.hasAttribute('data-visible')).to.equal(false);

      fireEvent.pointerOver(getEventElement('Event B'));
      expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(false);
      expect(getTerminal('Event B')!.hasAttribute('data-visible')).to.equal(true);
    });

    it('should keep the terminal revealed while the pointer stays near the event', async () => {
      await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      fireEvent.pointerOver(getEventElement('Event A'));
      expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(true);

      mockElementBounds(getEventElement('Event A'), { left: 0, top: 0, width: 100, height: 20 });
      const cell = document.querySelector<HTMLElement>(
        `.${eventTimelinePremiumClasses.eventsCell}`,
      )!;

      // A diagonal exit through the event's corner rests on the empty cell, still
      // within the proximity surface around the event: the reveal survives.
      fireEvent.pointerOver(cell);
      fireEvent.pointerMove(cell, { clientX: 108, clientY: 28 });
      expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(true);

      // Straying beyond the surface hides immediately — proximity, not a timer,
      // defines the hover.
      fireEvent.pointerMove(cell, { clientX: 160, clientY: 28 });
      expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(false);
    });

    it('should reveal the terminal of an event whose id needs escaping in a selector', async () => {
      // The occurrence key is the event id, and the reveal looks its terminal up
      // through an attribute selector. A raw control character cannot appear in a
      // quoted CSS string, so an id carrying one makes the lookup throw unless it is
      // escaped — mid-`pointerover`, taking the whole hover handler down with it.
      const trickyEvent = EventBuilder.new()
        .id('event\na"quoted"')
        .title('Tricky event')
        .singleDay('2025-07-03T09:00:00Z')
        .resource(resource1)
        .build();

      await renderTimeline({ events: [trickyEvent, eventB], dependencies: [] });

      fireEvent.pointerOver(getEventElement('Tricky event'));

      expect(getTerminal('Tricky event')!.hasAttribute('data-visible')).to.equal(true);
    });

    it('should reveal the terminal when the pointer comes from another document', async () => {
      await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      // A pointer target of an iframe portal: its constructors belong to that realm,
      // so it fails an `instanceof` guard while behaving like any other element.
      // Standing one in front of the real event avoids mounting a second document
      // just to prove the reveal does not depend on the realm.
      const eventElement = getEventElement('Event A');
      const foreignTarget = {
        nodeType: 1,
        closest: (selector: string) => eventElement.closest(selector),
      };
      const event = new MouseEvent('pointerover', { bubbles: true });
      Object.defineProperty(event, 'target', { value: foreignTarget });
      eventElement.dispatchEvent(event);

      expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(true);
    });

    it('should keep the terminal revealed when the pointer crosses an arrow hit-area', async () => {
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.pointerOver(getEventElement('Event A'));
      expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(true);

      // The invisible hit band of an arrow rides over the events it crosses: pointing
      // at it must not hide the terminal, or the pointer could never reach a terminal
      // that a band covers.
      fireEvent.pointerOver(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(true);
    });

    // jsdom only: in browser mode the virtualizer does not mount an event that far
    // right without scrolling, and the clamp is a pure style computation anyway.
    it.skipIf(!isJSDOM)(
      'should keep the terminal inside the events area for an event ending at the collection end',
      async () => {
        // Ends one minute before the dayAndHour collection end: the outside circle
        // would overflow the events area (96 ticks × 64px) and be clipped by the
        // viewport, so it slides back over the event's tail.
        const edgeEvent = EventBuilder.new()
          .id('event-edge')
          .title('Edge event')
          .singleDay('2025-07-06T23:00:00Z', 59)
          .resource(resource1)
          .build();
        await renderTimeline({ events: [eventA, edgeEvent], dependencies: [] });

        expect(getTerminal('Edge event')!.style.insetInlineStart).to.equal('6134px');
      },
    );
  });

  describe.skipIf(isJSDOM)('terminal placement', () => {
    const adjacentEvent = EventBuilder.new()
      .id('event-adj')
      .title('Adjacent event')
      .singleDay('2025-07-03T10:00:00Z')
      .resource(resource1)
      .build();

    it('should sit outside the end edge, leaving the end resize strip free', async () => {
      await renderTimeline({ events: [eventA, adjacentEvent], dependencies: [] });

      fireEvent.pointerOver(getEventElement('Event A'));
      await waitFor(() => {
        expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(true);
      });

      const adjacentRect = getEventElement('Adjacent event').getBoundingClientRect();
      const centerY = adjacentRect.top + adjacentRect.height / 2;

      // Just inside the hovered event's tail: its own surface, so the end resize
      // strip stays a resize grab — not a dependency drag.
      const onTail = document.elementFromPoint(adjacentRect.left - 3, centerY)!;
      expect(onTail.closest('[data-dependency-terminal]')).to.equal(null);

      // Just outside the end edge: the terminal. Accepted trade-off: while revealed
      // it covers the first pixels of the back-to-back neighbor, whose start-resize
      // grab must aim above or below the circle.
      const outside = document.elementFromPoint(adjacentRect.left + 2, centerY)!;
      expect(outside.closest('[data-dependency-terminal]')).not.to.equal(null);

      // The invisible halo amplifies the target beyond the visible 10px circle, both
      // outward and vertically.
      const beyondCircle = document.elementFromPoint(adjacentRect.left + 14, centerY)!;
      expect(beyondCircle.closest('[data-dependency-terminal]')).not.to.equal(null);
      const aboveCircle = document.elementFromPoint(adjacentRect.left + 4, centerY - 10)!;
      expect(aboveCircle.closest('[data-dependency-terminal]')).not.to.equal(null);
    });

    it('should sit outside the start edge, leaving the start resize strip free', async () => {
      await renderTimeline({ events: [eventA, adjacentEvent], dependencies: [] });

      fireEvent.pointerOver(getEventElement('Adjacent event'));
      await waitFor(() => {
        expect(
          getTerminal('Adjacent event', undefined, 'start')!.hasAttribute('data-visible'),
        ).to.equal(true);
      });

      const adjacentRect = getEventElement('Adjacent event').getBoundingClientRect();
      const centerY = adjacentRect.top + adjacentRect.height / 2;

      // Just inside the hovered event's head: its own surface, so the start resize
      // strip stays a resize grab.
      const onHead = document.elementFromPoint(adjacentRect.left + 3, centerY)!;
      expect(onHead.closest('[data-dependency-terminal]')).to.equal(null);

      // Just outside the start edge, over the preceding event's tail: the start terminal.
      const outside = document.elementFromPoint(adjacentRect.left - 2, centerY)!;
      expect(outside.closest('[data-dependency-terminal]')?.getAttribute('data-side')).to.equal(
        'start',
      );

      // The halo mirrors the end terminal's: outward to the left, and vertically.
      const beyondCircle = document.elementFromPoint(adjacentRect.left - 14, centerY)!;
      expect(beyondCircle.closest('[data-dependency-terminal]')).not.to.equal(null);
      const aboveCircle = document.elementFromPoint(adjacentRect.left - 4, centerY - 10)!;
      expect(aboveCircle.closest('[data-dependency-terminal]')).not.to.equal(null);
    });

    it('should keep the delete button of a selected arrow reachable while the target terminals are revealed', async () => {
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      const getButton = () =>
        document.querySelector<SVGGElement>('[data-dependency-delete-button]')!;
      await waitFor(() => {
        expect(getButton()).not.to.equal(null);
      });

      // The pointer brushes the target on its way to the button, revealing the
      // target's terminals — the start one sits exactly where the button is.
      fireEvent.pointerOver(getEventElement('Event B'));
      await waitFor(() => {
        expect(getTerminal('Event B', undefined, 'start')!.hasAttribute('data-visible')).to.equal(
          true,
        );
      });

      await waitFor(() => {
        const rect = getButton().getBoundingClientRect();
        const atButton = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        )!;
        expect(atButton.closest('[data-dependency-delete-button]')).not.to.equal(null);
      });
    });

    it('should keep the revealed terminal reachable under a crossing arrow', async () => {
      // The straight A → C arrow rides over the middle event; the middle event's
      // revealed terminal must still win the pointer over the arrow's hit band.
      const middleEvent = EventBuilder.new()
        .id('event-m')
        .title('Middle event')
        .singleDay('2025-07-03T10:30:00Z')
        .resource(resource1)
        .build();
      const eventC = EventBuilder.new()
        .id('event-c')
        .title('Event C')
        .singleDay('2025-07-03T13:00:00Z')
        .resource(resource1)
        .build();
      await renderTimeline({
        events: [eventA, middleEvent, eventC],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-c')],
      });

      fireEvent.pointerOver(getEventElement('Middle event'));
      await waitFor(() => {
        expect(getTerminal('Middle event')!.hasAttribute('data-visible')).to.equal(true);
      });

      const middleRect = getEventElement('Middle event').getBoundingClientRect();
      const centerY = middleRect.top + middleRect.height / 2;
      const atTerminal = document.elementFromPoint(middleRect.right + 4, centerY)!;
      expect(atTerminal.closest('[data-dependency-terminal]')).not.to.equal(null);
    });

    it('should leave the pointer to an event the arrow crosses', async () => {
      // The straight A → C arrow rides over the middle event, but its hit band is cut
      // around the box: grabbing the middle event at its natural center must start
      // its own drag, not select the arrow.
      const middleEvent = EventBuilder.new()
        .id('event-m')
        .title('Middle event')
        .singleDay('2025-07-03T10:30:00Z')
        .resource(resource1)
        .build();
      const eventC = EventBuilder.new()
        .id('event-c')
        .title('Event C')
        .singleDay('2025-07-03T13:00:00Z')
        .resource(resource1)
        .build();
      await renderTimeline({
        events: [eventA, middleEvent, eventC],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-c')],
      });

      const middleElement = getEventElement('Middle event');
      const middleRect = middleElement.getBoundingClientRect();
      const centerX = middleRect.left + middleRect.width / 2;
      const centerY = middleRect.top + middleRect.height / 2;
      const atCenter = document.elementFromPoint(centerX, centerY)!;
      expect(atCenter.closest('[data-dependency-hit]')).to.equal(null);
      expect(atCenter.closest('[data-occurrence-key]')).to.equal(middleElement);
    });
  });

  describe('create gesture', () => {
    it('should create a FinishToStart dependency when dropping a terminal on another event', async () => {
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event A', getEventElement('Event B'));

      expect(handleDependenciesChange.mock.calls.length).to.equal(1);
      const dependencies = handleDependenciesChange.mock.calls[0][0];
      expect(dependencies).to.have.length(1);
      expect(dependencies[0].source).to.equal('event-a');
      expect(dependencies[0].target).to.equal('event-b');
      expect(dependencies[0].type).to.equal('FinishToStart');
      // The harness closes the controlled loop, so the created arrow actually renders.
      expect(getArrowPaths()).to.have.length(1);
    });

    it('should create a StartToStart dependency when dragging the start terminal onto another event', async () => {
      // Dropping on the event body targets its start edge: the dragged edge alone
      // picks the type.
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event A', getEventElement('Event B'), 'start');

      const [dependency] = handleDependenciesChange.mock.calls[0][0];
      expect(dependency.source).to.equal('event-a');
      expect(dependency.target).to.equal('event-b');
      expect(dependency.type).to.equal('StartToStart');
    });

    it('should create a FinishToFinish dependency when dropping the end terminal on the end terminal of another event', async () => {
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event A', getTerminal('Event B', undefined, 'end')!, 'end');

      const [dependency] = handleDependenciesChange.mock.calls[0][0];
      expect(dependency.type).to.equal('FinishToFinish');
    });

    it('should create a StartToFinish dependency when dropping the start terminal on the end terminal of another event', async () => {
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event A', getTerminal('Event B', undefined, 'end')!, 'start');

      const [dependency] = handleDependenciesChange.mock.calls[0][0];
      expect(dependency.type).to.equal('StartToFinish');
    });

    it('should create a FinishToStart dependency when dropping the end terminal on the start terminal of another event', async () => {
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event A', getTerminal('Event B', undefined, 'start')!, 'end');

      const [dependency] = handleDependenciesChange.mock.calls[0][0];
      expect(dependency.type).to.equal('FinishToStart');
    });

    it('should create a second dependency of another type between the same events', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event A', getTerminal('Event B', undefined, 'end')!, 'end');

      expect(handleDependenciesChange.mock.calls.length).to.equal(1);
      expect(store.state.errors).to.have.length(0);
      expect(getArrowPaths()).to.have.length(2);
    });

    it('should reveal the terminals of the hovered target during the gesture', async () => {
      await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      // A real drag starts from a hovered event, which has both terminals revealed.
      fireEvent.pointerOver(getEventElement('Event A'));
      expect(getTerminal('Event A', undefined, 'start')!.hasAttribute('data-visible')).to.equal(
        true,
      );
      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const target = getEventElement('Event B');
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(target, { dataTransfer: new DataTransfer() });

      // A native drag suppresses the hover: the target's terminals must show by state
      // so the user can drop on the edge they want.
      await waitFor(() => {
        expect(getTerminal('Event B', undefined, 'start')!.hasAttribute('data-visible')).to.equal(
          true,
        );
      });
      expect(getTerminal('Event B', undefined, 'end')!.hasAttribute('data-visible')).to.equal(true);
      // The source only keeps the dragged edge revealed.
      expect(getTerminal('Event A', undefined, 'end')!.hasAttribute('data-visible')).to.equal(true);
      expect(getTerminal('Event A', undefined, 'start')!.hasAttribute('data-visible')).to.equal(
        false,
      );

      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });
    });

    it('should mark the terminal of the edge the gesture would drop on', async () => {
      await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const target = getEventElement('Event B');
      const startTerminal = getTerminal('Event B', undefined, 'start')!;
      const endTerminal = getTerminal('Event B', undefined, 'end')!;
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(target, { dataTransfer: new DataTransfer() });

      // Over the body the drop targets the start edge: its terminal reads as acquired,
      // the other one only as available.
      await waitFor(() => {
        expect(startTerminal.hasAttribute('data-dependency-drop-target')).to.equal(true);
      });
      expect(endTerminal.hasAttribute('data-dependency-drop-target')).to.equal(false);

      fireEvent.dragEnter(endTerminal, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(endTerminal, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(endTerminal.hasAttribute('data-dependency-drop-target')).to.equal(true);
      });
      expect(startTerminal.hasAttribute('data-dependency-drop-target')).to.equal(false);

      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });
    });

    it('should anchor the provisional line on the dragged edge', async () => {
      await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      const startSource = getTerminal('Event A', undefined, 'start')!.closest(
        '[draggable="true"]',
      )!;
      const target = getEventElement('Event B');
      fireEvent.dragStart(startSource, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(target, { dataTransfer: new DataTransfer() });
      await waitFor(() => {
        expect(document.querySelector('[data-dependency-drag-line]')).not.to.equal(null);
      });
      const fromStartX = getLineStartX(document.querySelector('[data-dependency-drag-line]')!);
      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(startSource, { dataTransfer: new DataTransfer() });
      await waitFor(() => {
        expect(document.querySelector('[data-dependency-drag-line]')).to.equal(null);
      });

      const endSource = getTerminal('Event A')!.closest('[draggable="true"]')!;
      fireEvent.dragStart(endSource, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(target, { dataTransfer: new DataTransfer() });
      await waitFor(() => {
        expect(document.querySelector('[data-dependency-drag-line]')).not.to.equal(null);
      });
      const fromEndX = getLineStartX(document.querySelector('[data-dependency-drag-line]')!);

      expect(fromStartX).to.be.lessThan(fromEndX);

      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(endSource, { dataTransfer: new DataTransfer() });
    });

    it('should snap the provisional line to the hovered terminal edge', async () => {
      await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const target = getEventElement('Event B');
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(target, { dataTransfer: new DataTransfer() });
      await waitFor(() => {
        expect(document.querySelector('[data-dependency-drag-line]')).not.to.equal(null);
      });
      const snappedToStartX = getLineEnd(document.querySelector('[data-dependency-drag-line]')!).x;

      const endTerminal = getTerminal('Event B', undefined, 'end')!;
      fireEvent.dragEnter(endTerminal, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(endTerminal, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(
          getLineEnd(document.querySelector('[data-dependency-drag-line]')!).x,
        ).to.be.greaterThan(snappedToStartX);
      });

      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });
    });

    it('should ignore dropping a terminal on its own event', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const ownEvent = getEventElement('Event A');
      const validTarget = getEventElement('Event B');

      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(validTarget, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(validTarget, { dataTransfer: new DataTransfer() });

      // Hovering the valid target proves the drag reached the highlight stage before
      // asserting that the source event never gets it.
      await waitFor(() => {
        expect(validTarget.hasAttribute('data-dependency-drop-target')).to.equal(true);
      });

      fireEvent.dragEnter(ownEvent, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(ownEvent, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(validTarget.hasAttribute('data-dependency-drop-target')).to.equal(false);
      });
      expect(ownEvent.hasAttribute('data-dependency-drop-target')).to.equal(false);

      fireEvent.drop(ownEvent, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(store.state.errors).to.have.length(0);
    });

    it.skipIf(isJSDOM)(
      'should complete the drop after virtualization unmounts the source terminal',
      async () => {
        // The reason the gesture is monitored from the grid root rather than from the
        // terminal: a long drag scrolls the source out of the rendered window, and the
        // terminal that started it goes with it.
        const manyResources = Array.from({ length: 30 }, (_, index) =>
          ResourceBuilder.new()
            .id(`resource-${String(index).padStart(2, '0')}`)
            .title(`Resource ${String(index).padStart(2, '0')}`)
            .build(),
        );
        const firstRowEvent = EventBuilder.new()
          .id('event-first-row')
          .title('Event first row')
          .singleDay('2025-07-03T09:00:00Z')
          .resource(manyResources[0])
          .build();
        const lastRowEvent = EventBuilder.new()
          .id('event-last-row')
          .title('Event last row')
          .singleDay('2025-07-03T11:00:00Z')
          .resource(manyResources[29])
          .build();

        const handleDependenciesChange = vi.fn();
        const { store } = await renderTimeline({
          events: [firstRowEvent, lastRowEvent],
          resources: manyResources,
          dependencies: [],
          onDependenciesChange: handleDependenciesChange,
        });

        const grid = document.querySelector<HTMLElement>(`.${eventTimelinePremiumClasses.grid}`)!;
        await waitFor(() => {
          expect(grid.scrollHeight).to.be.greaterThan(grid.clientHeight);
        });

        const source = getTerminal('Event first row')!.closest('[draggable="true"]')!;
        fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
        fireEvent.dragOver(document.body, {
          dataTransfer: new DataTransfer(),
          clientX: 120,
          clientY: 40,
        });
        await waitFor(() => {
          expect(store.state.dependencyCreation).not.to.equal(null);
        });

        act(() => {
          grid.scrollTop = grid.scrollHeight;
        });
        await absorbObserverFrames();
        await waitFor(() => {
          expect(screen.queryByText('Event first row')).to.equal(null);
        });
        expect(store.state.dependencyCreation).not.to.equal(null);

        const target = getEventElement('Event last row');
        fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() });
        fireEvent.dragOver(target, { dataTransfer: new DataTransfer() });
        await waitFor(() => {
          expect(target.hasAttribute('data-dependency-drop-target')).to.equal(true);
        });

        fireEvent.drop(target, { dataTransfer: new DataTransfer() });
        fireEvent.dragEnd(document.body, { dataTransfer: new DataTransfer() });

        expect(handleDependenciesChange.mock.calls.length).to.equal(1);
        const [dependency] = handleDependenciesChange.mock.calls[0][0];
        expect(dependency.source).to.equal('event-first-row');
        expect(dependency.target).to.equal('event-last-row');
        await waitFor(() => {
          expect(store.state.dependencyCreation).to.equal(null);
        });
      },
    );

    it('should dissolve the gesture when dropping on empty space', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(document.body, {
        dataTransfer: new DataTransfer(),
        clientX: 120,
        clientY: 40,
      });
      await waitFor(() => {
        expect(store.state.dependencyCreation).not.to.equal(null);
      });

      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(store.state.dependencyCreation).to.equal(null);
      });
      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(store.state.errors).to.have.length(0);
    });

    it('should discard the gesture on a cancel without creating anything', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const target = getEventElement('Event B');
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(target, { dataTransfer: new DataTransfer() });
      await waitFor(() => {
        expect(target.hasAttribute('data-dependency-drop-target')).to.equal(true);
      });

      // Canceling (e.g. with Escape) ends the drag without a drop: pragmatic routes
      // it through `onDrop` with no drop targets.
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(store.state.dependencyCreation).to.equal(null);
      });
      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(target.hasAttribute('data-dependency-drop-target')).to.equal(false);
    });

    it('should not highlight a recurring event during a terminal drag', async () => {
      await renderTimeline({ events: [eventA, eventB, recurringEvent], dependencies: [] });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const validTarget = getEventElement('Event B');
      const recurringTarget = getRecurringEventElement('Recurring event');

      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(validTarget, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(validTarget, { dataTransfer: new DataTransfer() });

      // Hovering the valid target proves the drag reached the highlight stage before
      // asserting that the recurring one never gets it.
      await waitFor(() => {
        expect(validTarget.hasAttribute('data-dependency-drop-target')).to.equal(true);
      });

      fireEvent.dragEnter(recurringTarget, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(recurringTarget, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(validTarget.hasAttribute('data-dependency-drop-target')).to.equal(false);
      });
      expect(recurringTarget.hasAttribute('data-dependency-drop-target')).to.equal(false);

      // End the gesture: a drag left in flight leaks into the next test's timeline.
      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });
    });

    it('should surface an error when dropping a terminal on a recurring event', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, recurringEvent],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event A', getRecurringEventElement('Recurring event'));

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(store.state.errors).to.have.length(1);
      expect(store.state.errors[0].code).to.equal('dependencyRecurringEventError');
    });

    it('should auto-dismiss a rejection toast', async () => {
      vi.useFakeTimers();
      try {
        const { store } = await renderTimeline({
          events: [eventA, recurringEvent],
          dependencies: [],
        });

        simulateTerminalDrag('Event A', getRecurringEventElement('Recurring event'));
        expect(store.state.errors).to.have.length(1);

        act(() => {
          vi.advanceTimersByTime(5000);
        });
        expect(store.state.errors).to.have.length(0);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should highlight the hovered target event during a terminal drag', async () => {
      const { store } = await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const target = getEventElement('Event B');

      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(target, { dataTransfer: new DataTransfer() });

      // Pragmatic-dnd processes drag events asynchronously.
      await waitFor(() => {
        expect(target.hasAttribute('data-dependency-drop-target')).to.equal(true);
      });
      // The source feedback is the terminal staying revealed for the whole gesture.
      expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(true);
      expect(store.state.dependencyCreation?.sourceSide).to.equal('end');

      // End the gesture: a drag left in flight leaks into the next test's timeline.
      fireEvent.drop(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });
    });

    it('should render the provisional line during a terminal drag', async () => {
      await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const target = getEventElement('Event B');

      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(target, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(document.querySelector('[data-dependency-drag-line]')).not.to.equal(null);
      });

      // Snapped on the hovered target: solid straight line into an arrowhead.
      const snappedLine = document.querySelector('[data-dependency-drag-line]')!;
      expect(snappedLine.getAttribute('d')).to.match(/^M [\d.-]+ [\d.-]+ L [\d.-]+ [\d.-]+$/);
      expect(snappedLine.getAttribute('stroke-dasharray')).to.equal(null);
      expect(snappedLine.getAttribute('marker-end')).to.contain('dependency-arrowhead-creation');

      fireEvent.drop(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(document.querySelector('[data-dependency-drag-line]')).to.equal(null);
      });
    });

    it('should render the provisional line when dragging over empty space with no visible arrows', async () => {
      const { store } = await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;

      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(document.body, {
        dataTransfer: new DataTransfer(),
        clientX: 120,
        clientY: 40,
      });

      // Pragmatic publishes the drag start asynchronously; the svg must mount on it
      // even though there is no line to draw yet — its rect is what the line needs.
      await waitFor(() => {
        expect(store.state.dependencyCreation).not.to.equal(null);
      });
      expect(document.querySelector('[data-dependency-arrows]')).not.to.equal(null);

      // The next cursor move draws the line, away from any drop target: the
      // cursor-following monitor writes the path attribute directly on the DOM.
      fireEvent.dragOver(document.body, {
        dataTransfer: new DataTransfer(),
        clientX: 140,
        clientY: 60,
      });

      await waitFor(() => {
        expect(document.querySelector('[data-dependency-drag-line]')).not.to.equal(null);
      });
      await waitFor(() => {
        expect(document.querySelector('[data-dependency-drag-line]')!.getAttribute('d')).to.match(
          /^M /,
        );
      });

      // The free end tracks the cursor 1:1: a further move shifts the line's tail by
      // exactly the cursor delta, pinning the client → viewBox mapping.
      // Every drag frame overwrites the path, so a sample must wait for the frame its
      // own move produced: the previous cursor position also matches "a line is drawn"
      // and would be measured instead. The x the move maps to is read against the
      // overlay's live rect, which only settles a frame after it mounts.
      const sampleLineEnd = async (clientX: number) => {
        const svg = document.querySelector('[data-dependency-arrows]')!;
        await waitFor(() => {
          const end = getLineEnd(document.querySelector('[data-dependency-drag-line]')!);
          expect(end.x).to.equal(clientX - svg.getBoundingClientRect().left);
        });
        return getLineEnd(document.querySelector('[data-dependency-drag-line]')!);
      };

      const firstEnd = await sampleLineEnd(140);
      fireEvent.dragOver(document.body, {
        dataTransfer: new DataTransfer(),
        clientX: 170,
        clientY: 85,
      });
      const nextEnd = await sampleLineEnd(170);

      expect(nextEnd.x - firstEnd.x).to.equal(30);
      expect(nextEnd.y - firstEnd.y).to.equal(25);

      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });
    });

    it('should surface an error and select the existing arrow when the drop duplicates a dependency', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event A', getEventElement('Event B'));

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });
      expect(store.state.errors).to.have.length(1);
      expect(store.state.errors[0].code).to.equal('dependencyDuplicateError');
      expect(
        document.querySelector('[data-dependency-id="dep-1"]')!.hasAttribute('data-selected'),
      ).to.equal(true);
    });

    it('should surface an error without selecting anything when the drop would create a cycle', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event B', getEventElement('Event A'));

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(store.state.selection).to.equal(null);
      expect(store.state.errors).to.have.length(1);
      expect(store.state.errors[0].code).to.equal('dependencyCycleError');
    });

    it('should reject a reversed link of another type as a cycle', async () => {
      // The graph is what matters, not the type.
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event B', getTerminal('Event A', undefined, 'end')!, 'end');

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(store.state.errors).to.have.length(1);
      expect(store.state.errors[0].code).to.equal('dependencyCycleError');
    });
  });

  describe('selection and deletion', () => {
    it('should select an arrow on click and delete it with the arrowhead button', async () => {
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        onDependenciesChange: handleDependenciesChange,
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

      const selectedPath = document.querySelector('[data-dependency-id="dep-1"]')!;
      expect(selectedPath.hasAttribute('data-selected')).to.equal(true);

      fireEvent.click(document.querySelector('[data-dependency-delete-button]')!);

      expect(handleDependenciesChange.mock.calls.length).to.equal(1);
      expect(handleDependenciesChange.mock.calls[0][0]).to.deep.equal([]);
      expect(getArrowPaths()).to.have.length(0);
    });

    it('should place the delete button past the target end edge of a FinishToFinish arrow', async () => {
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b', 'FinishToFinish')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

      // The arrow enters the target from the right, so the button sits on that side
      // of the tip instead of covering the event's tail.
      const tipX = getLineEnd(document.querySelector('[data-dependency-id="dep-1"]')!).x;
      const button = document.querySelector('[data-dependency-delete-button] circle')!;
      expect(Number(button.getAttribute('cx'))).to.be.greaterThan(tipX);
    });

    it.skipIf(!isJSDOM)(
      'should keep the delete button inside the events area when the target ends at the collection end',
      async () => {
        // Far columns are not rendered in the browser (virtualization), so the arrow
        // only exists in jsdom.
        const edgeEvent = EventBuilder.new()
          .id('event-edge')
          .title('Edge event')
          .singleDay('2025-07-06T23:00:00Z', 59)
          .resource(resource1)
          .build();
        await renderTimeline({
          events: [eventA, edgeEvent],
          dependencies: [buildDependency('dep-1', 'event-a', 'event-edge', 'FinishToFinish')],
        });

        fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

        const eventsWidth = Number(
          document.querySelector('[data-dependency-interactions]')!.getAttribute('width'),
        );
        const button = document.querySelector('[data-dependency-delete-button] circle')!;
        expect(Number(button.getAttribute('cx')) + Number(button.getAttribute('r'))).to.be.at.most(
          eventsWidth,
        );
      },
    );

    it('should hide the terminal under the delete button of the selected arrow', async () => {
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

      // Only the target's edge terminal, where the button sits, steps aside.
      expect(
        getTerminal('Event B', undefined, 'start')!.hasAttribute('data-dependency-muted'),
      ).to.equal(true);
      expect(
        getTerminal('Event B', undefined, 'end')!.hasAttribute('data-dependency-muted'),
      ).to.equal(false);
      expect(
        getTerminal('Event A', undefined, 'end')!.hasAttribute('data-dependency-muted'),
      ).to.equal(false);

      fireEvent.keyDown(document.body, { key: 'Escape' });

      expect(
        getTerminal('Event B', undefined, 'start')!.hasAttribute('data-dependency-muted'),
      ).to.equal(false);
    });

    it('should delete the selected arrow with the Delete key', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        onDependenciesChange: handleDependenciesChange,
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      fireEvent.keyDown(document.body, { key: 'Delete' });

      expect(handleDependenciesChange.mock.calls.length).to.equal(1);
      expect(handleDependenciesChange.mock.calls[0][0]).to.deep.equal([]);
      expect(store.state.selection).to.equal(null);
    });

    it('should survive the pointerdown of a real click on the delete button', async () => {
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        onDependenciesChange: handleDependenciesChange,
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      const deleteButton = document.querySelector('[data-dependency-delete-button]')!;

      // A real click emits pointerdown first: the click-away guard must ignore it, or
      // the selection clears and the button unmounts before its own click can land.
      fireEvent.pointerDown(deleteButton);
      expect(document.querySelector('[data-dependency-delete-button]')).not.to.equal(null);

      fireEvent.click(deleteButton);
      expect(handleDependenciesChange.mock.calls.length).to.equal(1);
      expect(handleDependenciesChange.mock.calls[0][0]).to.deep.equal([]);
    });

    it('should delete the selected arrow with the Backspace key', async () => {
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        onDependenciesChange: handleDependenciesChange,
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      fireEvent.keyDown(document.body, { key: 'Backspace' });

      expect(handleDependenciesChange.mock.calls.length).to.equal(1);
    });

    it('should deselect the arrow when an event receives focus, and delete the event', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        onDependenciesChange: handleDependenciesChange,
      });
      const event = getEventElement('Event A');

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      act(() => event.focus());
      expect(store.state.selection).to.equal(null);

      fireEvent.keyDown(event, { key: 'Delete' });
      await screen.findByRole('dialog', { name: /delete this event/i });

      expect(store.state.pendingDeleteConfirmation?.eventId).to.equal('event-a');
      expect(handleDependenciesChange).not.toHaveBeenCalled();
    });

    it.each(['Delete', 'Escape'])(
      'should keep the selected arrow when another widget stops the propagation of %s',
      async (key) => {
        const { store } = await renderTimeline({
          events: [eventA, eventB],
          dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        });
        const widget = document.createElement('button');
        widget.addEventListener('keydown', (event) => event.stopPropagation());
        document.body.appendChild(widget);

        fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
        act(() => widget.focus());
        fireEvent.keyDown(widget, { key });
        widget.remove();

        expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });
        expect(getArrowPaths()).to.have.length(1);
      },
    );

    it('should keep the selected arrow when an event of a calendar on the same page is deleted', async () => {
      const handleEventsChange = vi.fn();
      let store!: any;
      await renderSettled(
        <div style={{ width: 1200, height: 1400 }}>
          <TestTimeline
            events={[eventA, eventB]}
            resources={[resource1]}
            dependencies={[buildDependency('dep-1', 'event-a', 'event-b')]}
            onStoreReady={(mountedStore) => {
              store = mountedStore;
            }}
          />
          <StandaloneDayViewPremium
            events={[
              EventBuilder.new().title('Calendar event').singleDay('2025-07-03T09:00:00Z').build(),
            ]}
            onEventsChange={handleEventsChange}
            defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            eventDeletion={{ confirmation: false }}
          />
        </div>,
      );
      const calendarEvent = screen.getByRole('button', { name: /^Calendar event,/ });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      act(() => calendarEvent.focus());
      fireEvent.keyDown(calendarEvent, { key: 'Delete' });

      expect(handleEventsChange.mock.calls[0][0]).to.deep.equal([]);
      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });
      expect(getArrowPaths()).to.have.length(1);
    });

    it('should deselect with the Escape key', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });

      fireEvent.keyDown(document.body, { key: 'Escape' });

      expect(store.state.selection).to.equal(null);
    });

    it('should keep the selection when Escape cancels an in-flight creation drag', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });

      const source = getTerminal('Event B')!.closest('[draggable="true"]')!;
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(document.body, {
        dataTransfer: new DataTransfer(),
        clientX: 120,
        clientY: 40,
      });
      await waitFor(() => {
        expect(store.state.dependencyCreation).not.to.equal(null);
      });

      // Escape cancels the drag (pragmatic handles it); the same keystroke must not
      // also drop the selection.
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });

      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });
      await waitFor(() => {
        expect(store.state.dependencyCreation).to.equal(null);
      });

      // With no gesture in flight, Escape deselects again.
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(store.state.selection).to.equal(null);
    });

    it('should deselect when clicking away from the arrow', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });

      fireEvent.pointerDown(document.body);
      // A press always produces a click: complete the gesture so the deselection's
      // one-shot click swallow does not stay armed into the next test.
      fireEvent.click(document.body);

      expect(store.state.selection).to.equal(null);
    });

    async function setupSelectedArrow() {
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        onDependenciesChange: handleDependenciesChange,
      });
      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      return handleDependenciesChange;
    }

    function pressBackspaceIn(element: HTMLElement) {
      document.body.appendChild(element);
      act(() => element.focus());
      fireEvent.keyDown(element, { key: 'Backspace' });
      element.remove();
    }

    it('should not deselect the arrow on an auxiliary button press', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      fireEvent.pointerDown(document.body, { button: 2 });

      expect(store.state.selection).not.to.equal(null);
    });

    it('should not deselect the arrow when pressing inside a dialog', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

      const dialog = document.createElement('div');
      dialog.setAttribute('role', 'dialog');
      const button = document.createElement('button');
      dialog.appendChild(button);
      document.body.appendChild(dialog);
      fireEvent.pointerDown(button);
      fireEvent.click(button);
      dialog.remove();

      expect(store.state.selection).not.to.equal(null);
    });

    it('should not swallow a keyboard-activated click after a deselecting press without a click', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

      // A press whose click never arrives (drag, canceled pointer) leaves the
      // swallow armed; a keystroke disarms it so a keyboard-activated click passes.
      fireEvent.pointerDown(document.body);
      expect(store.state.selection).to.equal(null);
      fireEvent.keyDown(document.body, { key: 'Tab' });

      const cell = document.querySelector<HTMLElement>(
        `.${eventTimelinePremiumClasses.eventsCell}`,
      )!;
      mockElementBounds(cell, { left: 0, top: 0, width: 6144, height: 60 });
      fireEvent.click(cell, { clientX: 100, clientY: 10 });
      expect(store.state.occurrencePlaceholder).not.to.equal(null);
    });

    it('should not create an event with the click that deselects the arrow', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(store.state.selection).not.to.equal(null);

      // A real click-away emits pointerdown (deselecting) then click: the click must
      // be swallowed, like the event dialog's backdrop swallows its closing click.
      const cell = document.querySelector<HTMLElement>(
        `.${eventTimelinePremiumClasses.eventsCell}`,
      )!;
      mockElementBounds(cell, { left: 0, top: 0, width: 6144, height: 60 });
      fireEvent.pointerDown(cell, { clientX: 100, clientY: 10 });
      fireEvent.click(cell, { clientX: 100, clientY: 10 });

      expect(store.state.selection).to.equal(null);
      expect(store.state.occurrencePlaceholder).to.equal(null);

      // The next press acts normally again.
      fireEvent.pointerDown(cell, { clientX: 100, clientY: 10 });
      fireEvent.click(cell, { clientX: 100, clientY: 10 });
      expect(store.state.occurrencePlaceholder).not.to.equal(null);
    });

    it('should not follow a link event with the click that deselects the arrow', async () => {
      const linkEvent = EventBuilder.new()
        .id('event-link')
        .title('Link event')
        .singleDay('2025-07-03T13:00:00Z')
        .resource(resource1)
        .readOnly()
        .href('#link-event')
        .build();
      const { store } = await renderTimeline({
        events: [eventA, eventB, linkEvent],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(store.state.selection).not.to.equal(null);

      const link = getEventElement('Link event');
      fireEvent.pointerDown(link);
      // `fireEvent` returns `false` when a handler prevented the default behavior.
      expect(fireEvent.click(link)).to.equal(false);
      expect(store.state.selection).to.equal(null);
    });

    it('should keep the native behavior of a link that is not an event with the click that deselects the arrow', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });
      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(store.state.selection).not.to.equal(null);

      // Like a link rendered by the `timelineResourceTitle` slot.
      const link = document.createElement('a');
      link.href = '#resource';
      document.querySelector('[role="grid"]')!.appendChild(link);
      fireEvent.pointerDown(link);
      // `fireEvent` returns `false` when a handler prevented the default behavior.
      expect(fireEvent.click(link)).to.equal(true);
      expect(store.state.selection).to.equal(null);
      link.remove();
    });

    it('should not deselect the arrow when pressing inside a shadow-rooted dialog', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });
      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

      // At the document level the press is retargeted to the shadow host, which does
      // not match the dialog guard: the guard must look at the composed path, like
      // its keyboard sibling.
      const host = document.createElement('div');
      const dialog = document.createElement('div');
      dialog.setAttribute('role', 'dialog');
      const button = document.createElement('button');
      dialog.appendChild(button);
      host.attachShadow({ mode: 'open' }).appendChild(dialog);
      document.body.appendChild(host);
      fireEvent.pointerDown(button, { composed: true });
      host.remove();

      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });
    });

    it('should disarm the pending click swallow when the timeline unmounts', async () => {
      const { store, unmount } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

      // A press inside the timeline arms the one-shot swallow; unmounting before the
      // click arrives (a view switch triggered by the press) must disarm it, or it
      // eats the next unrelated click on the page.
      const cell = document.querySelector<HTMLElement>(
        `.${eventTimelinePremiumClasses.eventsCell}`,
      )!;
      fireEvent.pointerDown(cell);
      expect(store.state.selection).to.equal(null);
      act(() => {
        unmount();
      });

      const appButton = document.createElement('button');
      document.body.appendChild(appButton);
      const handleClick = vi.fn();
      appButton.addEventListener('click', handleClick);
      fireEvent.click(appButton);
      appButton.remove();

      expect(handleClick.mock.calls.length).to.equal(1);
    });

    it('should not swallow the click of a press outside the timeline', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(store.state.selection).not.to.equal(null);

      // A press on the host app outside the scheduler deselects, but its click
      // belongs to the app: a button elsewhere on the page must not need two clicks.
      const appButton = document.createElement('button');
      document.body.appendChild(appButton);
      const handleClick = vi.fn();
      appButton.addEventListener('click', handleClick);
      fireEvent.pointerDown(appButton);
      fireEvent.click(appButton);
      appButton.remove();

      expect(store.state.selection).to.equal(null);
      expect(handleClick.mock.calls.length).to.equal(1);
    });

    it('should not delete the arrow when typing Backspace in an editable element', async () => {
      const handleDependenciesChange = await setupSelectedArrow();

      pressBackspaceIn(document.createElement('input'));

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
    });

    it('should not delete the arrow when typing Backspace in another document', async () => {
      const handleDependenciesChange = await setupSelectedArrow();

      // A form control the timeline reaches through its `ownerDocument` — an iframe
      // portal. Its constructors belong to that realm, so it fails an `instanceof`
      // guard while behaving like any other element; standing one in avoids mounting
      // a second document just to prove the guard does not depend on the realm.
      const foreignInput = { nodeType: 1, closest: () => foreignInput };
      const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true });
      Object.defineProperty(event, 'composedPath', { value: () => [foreignInput] });
      document.dispatchEvent(event);

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
    });

    it('should not delete the arrow when typing Backspace in a select', async () => {
      const handleDependenciesChange = await setupSelectedArrow();

      pressBackspaceIn(document.createElement('select'));

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
    });

    it('should not delete the arrow when typing Backspace in a non-native combobox', async () => {
      const handleDependenciesChange = await setupSelectedArrow();

      // A MUI non-native Select: focus lands on a div with the combobox role, not on
      // a hidden input.
      const combobox = document.createElement('div');
      combobox.setAttribute('role', 'combobox');
      combobox.tabIndex = 0;
      pressBackspaceIn(combobox);

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
    });

    it('should not delete the arrow when typing Backspace in a contenteditable element', async () => {
      const handleDependenciesChange = await setupSelectedArrow();

      const editable = document.createElement('div');
      editable.setAttribute('contenteditable', 'true');
      editable.tabIndex = 0;
      pressBackspaceIn(editable);

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
    });

    it('should not delete the arrow when typing Backspace in an input inside a shadow root', async () => {
      const handleDependenciesChange = await setupSelectedArrow();

      // At the document level the event is retargeted to the host, which is not
      // editable itself: the guard must look at the composed path.
      const host = document.createElement('div');
      const shadowInput = document.createElement('input');
      host.attachShadow({ mode: 'open' }).appendChild(shadowInput);
      document.body.appendChild(host);
      act(() => shadowInput.focus());
      shadowInput.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, composed: true }),
      );
      host.remove();

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
    });

    it('should not deselect the arrow with Escape pressed inside a dialog', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });
      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

      // Escape aimed at a dialog closes the dialog; the selection underneath must
      // survive so one keystroke does not do both.
      const dialog = document.createElement('div');
      dialog.setAttribute('role', 'dialog');
      dialog.tabIndex = 0;
      document.body.appendChild(dialog);
      act(() => dialog.focus());
      fireEvent.keyDown(dialog, { key: 'Escape' });
      dialog.remove();

      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });
    });

    it('should clear the selection when the selected dependency is removed externally, and only then', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [
          buildDependency('dep-1', 'event-a', 'event-b'),
          buildDependency('dep-2', 'event-b', 'event-a'),
        ],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });

      // Removing an unrelated dependency leaves the selection alone.
      act(() => {
        store.deleteDependency('dep-2');
      });
      await waitFor(() => {
        expect(getArrowPaths()).to.have.length(1);
      });
      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });
      expect(document.querySelector('[data-dependency-delete-button]')).not.to.equal(null);

      // Removing the selected one clears the raw selection — not just its rendering —
      // so a consumer re-adding the same id cannot resurrect it selected.
      act(() => {
        store.deleteDependency('dep-1');
      });
      await waitFor(() => {
        expect(document.querySelector('[data-selected]')).to.equal(null);
      });
      expect(document.querySelector('[data-dependency-delete-button]')).to.equal(null);
      expect(store.state.selection).to.equal(null);
    });

    it('should clear the selection when the type of the selected dependency becomes unknown', async () => {
      const dependency = buildDependency('dep-1', 'event-a', 'event-b');
      const view = await renderTimeline({ events: [eventA, eventB], dependencies: [dependency] });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(view.store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });

      // Same id, unsupported type: the arrows drop it and the terminals must not
      // resolve the edges of a type they cannot draw.
      expect(() => {
        view.setProps({ dependencies: [{ ...dependency, type: 'FS' as any }] });
      }).toWarnDev(['MUI X Scheduler: The dependency "dep-1" has the unknown type "FS".']);

      await waitFor(() => {
        expect(getArrowPaths()).to.have.length(0);
      });
      expect(document.querySelector('[data-dependency-delete-button]')).to.equal(null);
      expect(view.store.state.selection).to.equal(null);
    });

    it('should discard the creation gesture when the timeline unmounts mid-drag', async () => {
      const { store, unmount } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
      });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(document.body, {
        dataTransfer: new DataTransfer(),
        clientX: 120,
        clientY: 40,
      });
      await waitFor(() => {
        expect(store.state.dependencyCreation).not.to.equal(null);
      });

      act(() => {
        unmount();
      });

      expect(store.state.dependencyCreation).to.equal(null);

      // Unmounting does not deliver a native dragend: end the gesture so pragmatic's
      // global drag state does not leak into the next test.
      fireEvent.dragEnd(document.body, { dataTransfer: new DataTransfer() });
    });
  });

  describe('read-only', () => {
    const readOnlyEvent = EventBuilder.new()
      .id('event-ro')
      .title('Read-only event')
      .singleDay('2025-07-03T13:00:00Z')
      .readOnly()
      .resource(resource1)
      .build();

    it('should not render any terminal when the component is read-only', async () => {
      await renderTimeline({ events: [eventA, eventB], dependencies: [], readOnly: true });

      expect(getTerminal('Event A')).to.equal(null);
      expect(getTerminal('Event B')).to.equal(null);
    });

    it('should render the terminals of a read-only event', async () => {
      await renderTimeline({ events: [eventA, readOnlyEvent], dependencies: [] });

      expect(getTerminal('Event A')).not.to.equal(null);
      expect(getTerminal('Read-only event')).not.to.equal(null);
    });

    it('should render the terminals on the events of a resource with read-only events', async () => {
      const readOnlyResource = ResourceBuilder.new()
        .id('r1')
        .title('Resource 1')
        .areEventsReadOnly()
        .build();
      await renderTimeline({
        events: [eventA, eventB],
        resources: [readOnlyResource],
        dependencies: [],
      });

      expect(getTerminal('Event A')).not.to.equal(null);
      expect(getTerminal('Event B')).not.to.equal(null);
    });

    it('should create a dependency to a read-only event that does not need to move', async () => {
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, readOnlyEvent],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event A', getEventElement('Read-only event'));

      expect(handleDependenciesChange.mock.calls.length).to.equal(1);
      expect(handleDependenciesChange.mock.lastCall![0][0]).to.deep.include({
        source: 'event-a',
        target: 'event-ro',
      });
    });

    it('should reject the drop when the read-only event would need to move, and surface an error', async () => {
      const handleDependenciesChange = vi.fn();
      const earlyReadOnlyEvent = EventBuilder.new()
        .id('event-ro')
        .title('Read-only event')
        .singleDay('2025-07-03T09:30:00Z')
        .readOnly()
        .resource(resource1)
        .build();
      const { store } = await renderTimeline({
        events: [eventA, earlyReadOnlyEvent],
        dependencies: [],
        onDependenciesChange: handleDependenciesChange,
      });

      simulateTerminalDrag('Event A', getEventElement('Read-only event'));

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(store.state.errors).to.have.length(1);
      expect(store.state.errors[0].code).to.equal('dependencyCascadeBlockedError');
    });

    it('should reject addDependency when the component is read-only', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
        readOnly: true,
        onDependenciesChange: handleDependenciesChange,
      });

      let result;
      act(() => {
        result = store.addDependency({
          source: 'event-a',
          target: 'event-b',
          type: 'FinishToStart',
        });
      });

      expect(result).to.deep.equal({ status: 'rejected', reason: 'readOnly' });
      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
    });

    it('should delete a dependency of a read-only event', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, readOnlyEvent],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-ro')],
        onDependenciesChange: handleDependenciesChange,
      });

      act(() => {
        store.deleteDependency('dep-1');
      });

      expect(handleDependenciesChange.mock.lastCall![0]).to.deep.equal([]);
    });

    it('should ignore deleteDependency when the component is read-only', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        readOnly: true,
        onDependenciesChange: handleDependenciesChange,
      });

      act(() => {
        store.deleteDependency('dep-1');
      });

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(getArrowPaths()).to.have.length(1);
    });

    it('should keep the arrowhead and the selection on a selected read-only dependency', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        readOnly: true,
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

      // No delete button replaces the arrowhead, so the arrow keeps its tip...
      expect(
        document.querySelector('[data-dependency-id="dep-1"]')!.getAttribute('marker-end'),
      ).to.contain('dependency-arrowhead');
      // ...and a refused deletion keeps the selection instead of silently clearing it.
      fireEvent.keyDown(document.body, { key: 'Delete' });
      expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });
    });

    it('should select a read-only dependency without offering the delete button', async () => {
      const handleDependenciesChange = vi.fn();
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        readOnly: true,
        onDependenciesChange: handleDependenciesChange,
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);

      expect(
        document.querySelector('[data-dependency-id="dep-1"]')!.hasAttribute('data-selected'),
      ).to.equal(true);
      expect(document.querySelector('[data-dependency-delete-button]')).to.equal(null);

      fireEvent.keyDown(document.body, { key: 'Delete' });

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(getArrowPaths()).to.have.length(1);
    });
  });

  describe('unwritable date', () => {
    // Outside the test: the store compares `eventModelStructure` by reference.
    const getterOnlyStart = { start: { getter: (event: any) => event.start } };

    it('should reject the drop when the target would need a date that cannot be written back, and surface an error', async () => {
      const handleDependenciesChange = vi.fn();
      const overlappingEvent = EventBuilder.new()
        .id('event-o')
        .title('Overlapping event')
        .singleDay('2025-07-03T09:30:00Z')
        .resource(resource1)
        .build();
      const { store } = await renderTimeline({
        events: [eventA, overlappingEvent],
        dependencies: [],
        eventModelStructure: getterOnlyStart,
        onDependenciesChange: handleDependenciesChange,
      });

      expect(() => simulateTerminalDrag('Event A', getEventElement('Overlapping event'))).toWarnDev(
        [
          'MUI X Scheduler: A change was not applied because keeping a dependency would move an event whose date could not be written back.',
        ],
      );

      expect(handleDependenciesChange.mock.calls.length).to.equal(0);
      expect(store.state.errors).to.have.length(1);
      expect(store.state.errors[0].code).to.equal('dependencyDatesNotWritableError');
    });
  });

  describe('multi-resource events', () => {
    // Both appearances share the occurrence key (it derives from the event id): only
    // the resource distinguishes them.
    const sharedEvent = EventBuilder.new()
      .id('event-shared')
      .title('Shared event')
      .singleDay('2025-07-03T09:00:00Z')
      .resources([resource1, resource2])
      .build();

    it('should render one terminal per row appearance', async () => {
      await renderTimeline({ events: [sharedEvent], dependencies: [] });

      expect(getTerminal('Shared event', 'r1')).not.to.equal(null);
      expect(getTerminal('Shared event', 'r2')).not.to.equal(null);
    });

    it('should reveal only the terminal of the hovered row appearance', async () => {
      await renderTimeline({ events: [sharedEvent], dependencies: [] });

      fireEvent.pointerOver(getAppearanceElement('Shared event', 'r1'));

      expect(getTerminal('Shared event', 'r1')!.hasAttribute('data-visible')).to.equal(true);
      expect(getTerminal('Shared event', 'r2')!.hasAttribute('data-visible')).to.equal(false);
    });

    it('should keep only the dragged appearance terminal revealed during the gesture', async () => {
      const { store } = await renderTimeline({ events: [sharedEvent, eventB], dependencies: [] });

      const source = getTerminal('Shared event', 'r2')!.closest('[draggable="true"]')!;
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(document.body, {
        dataTransfer: new DataTransfer(),
        clientX: 120,
        clientY: 40,
      });

      await waitFor(() => {
        expect(store.state.dependencyCreation).not.to.equal(null);
      });
      expect(getTerminal('Shared event', 'r2')!.hasAttribute('data-visible')).to.equal(true);
      expect(getTerminal('Shared event', 'r1')!.hasAttribute('data-visible')).to.equal(false);

      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });
    });

    it('should render a delete button on every appearance of a selected dependency', async () => {
      await renderTimeline({
        events: [eventA, sharedEvent],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-shared')],
      });

      // One arrow per pair of row appearances: the multi-resource target draws two.
      const hits = document.querySelectorAll('[data-dependency-hit="dep-1"]');
      expect(hits.length).to.equal(2);

      fireEvent.click(hits[0]);

      // Each appearance carries its own button, so the affordance is always on the
      // arrow the user selected — the one they clicked may not be the first rendered.
      expect(document.querySelectorAll('[data-dependency-delete-button]').length).to.equal(2);
    });

    it('should delete the dependency from any appearance button', async () => {
      const handleDependenciesChange = vi.fn();
      const { store } = await renderTimeline({
        events: [eventA, sharedEvent],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-shared')],
        onDependenciesChange: handleDependenciesChange,
      });

      fireEvent.click(document.querySelectorAll('[data-dependency-hit="dep-1"]')[0]);
      // The second appearance's button deletes the same selected dependency.
      fireEvent.click(document.querySelectorAll('[data-dependency-delete-button]')[1]);

      expect(handleDependenciesChange.mock.lastCall?.[0]).to.deep.equal([]);
      expect(store.state.selection).to.equal(null);
    });

    it('should highlight only the hovered row appearance of a multi-resource drop target', async () => {
      await renderTimeline({ events: [eventA, sharedEvent], dependencies: [] });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const r1Appearance = getAppearanceElement('Shared event', 'r1');
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(r1Appearance, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(r1Appearance, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(r1Appearance.hasAttribute('data-dependency-drop-target')).to.equal(true);
      });
      expect(
        getAppearanceElement('Shared event', 'r2').hasAttribute('data-dependency-drop-target'),
      ).to.equal(false);
      // Only the hovered appearance's terminals are offered, the drop edge marked.
      expect(
        getTerminal('Shared event', 'r1', 'start')!.hasAttribute('data-dependency-drop-target'),
      ).to.equal(true);
      expect(getTerminal('Shared event', 'r1', 'end')!.hasAttribute('data-visible')).to.equal(true);
      expect(getTerminal('Shared event', 'r2', 'start')!.hasAttribute('data-visible')).to.equal(
        false,
      );
      expect(getTerminal('Shared event', 'r2', 'end')!.hasAttribute('data-visible')).to.equal(
        false,
      );

      fireEvent.drop(r1Appearance, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });
    });
  });

  describe('feature lifecycle', () => {
    it('should enable the feature when the dependencies parameter appears after mount', async () => {
      const view = await renderTimeline({ events: [eventA, eventB] });

      expect(view.store.state.areDependenciesEnabled).to.equal(false);
      expect(getTerminal('Event A')).to.equal(null);

      view.setProps({ dependencies: [] });

      await waitFor(() => {
        expect(view.store.state.areDependenciesEnabled).to.equal(true);
      });
      expect(getTerminal('Event A')).not.to.equal(null);
    });

    it('should discard the in-flight gesture when the feature is disabled mid-drag', async () => {
      const view = await renderTimeline({ events: [eventA, eventB], dependencies: [] });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(document.body, {
        dataTransfer: new DataTransfer(),
        clientX: 120,
        clientY: 40,
      });
      await waitFor(() => {
        expect(view.store.state.dependencyCreation).not.to.equal(null);
      });

      view.setProps({ dependencies: undefined });

      await waitFor(() => {
        expect(view.store.state.areDependenciesEnabled).to.equal(false);
      });
      // The gesture leaves nothing behind: neither in the state nor on screen.
      expect(view.store.state.dependencyCreation).to.equal(null);
      expect(document.querySelector('[data-dependency-drag-line]')).to.equal(null);
      expect(getTerminal('Event A')).to.equal(null);

      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(document.body, { dataTransfer: new DataTransfer() });
    });

    it('should drop the selection and its arrows when the feature is disabled', async () => {
      const view = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-1"]')!);
      expect(view.store.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-1' });

      view.setProps({ dependencies: undefined });

      await waitFor(() => {
        expect(view.store.state.selection).to.equal(null);
      });
      expect(getArrowPaths()).to.have.length(0);
    });
  });

  describe('several timelines on one page', () => {
    const eventC = EventBuilder.new()
      .id('event-c')
      .title('Event C')
      .singleDay('2025-07-03T09:00:00Z')
      .resource(resource1)
      .build();
    const eventD = EventBuilder.new()
      .id('event-d')
      .title('Event D')
      .singleDay('2025-07-03T11:00:00Z')
      .resource(resource1)
      .build();

    async function renderTwoTimelines({
      dependenciesA = [],
      dependenciesB = [],
      onDependenciesChangeB,
    }: {
      dependenciesA?: ReturnType<typeof buildDependency>[];
      dependenciesB?: ReturnType<typeof buildDependency>[];
      onDependenciesChangeB?: () => void;
    } = {}) {
      let storeA!: any;
      let storeB!: any;
      await renderSettled(
        <div className="test-timeline-host" style={{ width: 1200, height: 1200 }}>
          <style>{'.test-timeline-host, .test-timeline-host * { box-sizing: border-box; }'}</style>
          <TestTimeline
            events={[eventA, eventB]}
            resources={[resource1, resource2]}
            dependencies={dependenciesA}
            onStoreReady={(mountedStore) => {
              storeA = mountedStore;
            }}
          />
          <TestTimeline
            events={[eventC, eventD]}
            resources={[resource1, resource2]}
            dependencies={dependenciesB}
            onDependenciesChange={onDependenciesChangeB}
            onStoreReady={(mountedStore) => {
              storeB = mountedStore;
            }}
          />
        </div>,
      );
      return { storeA, storeB };
    }

    it('should move the selection when clicking an arrow of another timeline', async () => {
      const { storeA, storeB } = await renderTwoTimelines({
        dependenciesA: [buildDependency('dep-a1', 'event-a', 'event-b')],
        dependenciesB: [buildDependency('dep-b1', 'event-c', 'event-d')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-a1"]')!);
      expect(storeA.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-a1' });

      // A real click on the other timeline's arrow presses first: timeline A must
      // treat it as a click-away, or one Delete would delete a link in each timeline.
      const otherHit = document.querySelector('[data-dependency-hit="dep-b1"]')!;
      fireEvent.pointerDown(otherHit);
      fireEvent.click(otherHit);

      expect(storeB.state.selection).to.deep.equal({ type: 'dependency', id: 'dep-b1' });
      expect(storeA.state.selection).to.equal(null);
    });

    it('should not react to a creation gesture started in another timeline', async () => {
      const handleDependenciesChangeB = vi.fn();
      const { storeA, storeB } = await renderTwoTimelines({
        onDependenciesChangeB: handleDependenciesChangeB,
      });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const target = getEventElement('Event B');
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(target, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(storeA.state.dependencyCreation).not.to.equal(null);
      });
      expect(storeB.state.dependencyCreation).to.equal(null);

      fireEvent.drop(target, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(storeA.state.dependencyCreation).to.equal(null);
      });
      expect(handleDependenciesChangeB.mock.calls.length).to.equal(0);
      expect(storeB.state.errors).to.have.length(0);
    });

    it('should deselect the arrow when an event of another timeline receives focus', async () => {
      const { storeA } = await renderTwoTimelines({
        dependenciesA: [buildDependency('dep-a1', 'event-a', 'event-b')],
      });

      fireEvent.click(document.querySelector('[data-dependency-hit="dep-a1"]')!);
      act(() => getEventElement('Event C').focus());

      expect(storeA.state.selection).to.equal(null);
    });

    it('should not accept a terminal dropped from another timeline', async () => {
      const handleDependenciesChangeB = vi.fn();
      const { storeA, storeB } = await renderTwoTimelines({
        onDependenciesChangeB: handleDependenciesChangeB,
      });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      const sameTimelineTarget = getEventElement('Event B');
      const otherTimelineTarget = getEventElement('Event C');

      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnter(sameTimelineTarget, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(sameTimelineTarget, { dataTransfer: new DataTransfer() });

      // Hovering the same-timeline target proves the drag reached the highlight stage
      // before asserting that the other timeline's event never gets it.
      await waitFor(() => {
        expect(sameTimelineTarget.hasAttribute('data-dependency-drop-target')).to.equal(true);
      });

      fireEvent.dragEnter(otherTimelineTarget, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(otherTimelineTarget, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(sameTimelineTarget.hasAttribute('data-dependency-drop-target')).to.equal(false);
      });
      expect(otherTimelineTarget.hasAttribute('data-dependency-drop-target')).to.equal(false);

      fireEvent.drop(otherTimelineTarget, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });

      await waitFor(() => {
        expect(storeA.state.dependencyCreation).to.equal(null);
      });
      expect(handleDependenciesChangeB.mock.calls.length).to.equal(0);
      expect(storeA.state.errors).to.have.length(0);
      expect(storeB.state.errors).to.have.length(0);
    });
  });

  // Reads the laid out overlays, so this only runs in the browser.
  describe.skipIf(isJSDOM).each(['ltr', 'rtl'] as const)('%s', (direction) => {
    const getInlineStart = (rect: DOMRect) => (direction === 'rtl' ? rect.right : rect.left);
    const getInlineEnd = (rect: DOMRect) => (direction === 'rtl' ? rect.left : rect.right);
    // A point the given distance outside the inline edge of a rect.
    const pastInlineEnd = (rect: DOMRect, distance: number) =>
      direction === 'rtl' ? rect.left - distance : rect.right + distance;
    const pastInlineStart = (rect: DOMRect, distance: number) =>
      direction === 'rtl' ? rect.right + distance : rect.left - distance;

    // The client coordinates of a point of an overlay path, so the overlay transform counts.
    const toClientPoint = (path: SVGGraphicsElement, x: number, y: number) =>
      new DOMPoint(x, y).matrixTransform(path.getScreenCTM()!);

    it('should draw the arrow from the inline end of the source to the inline start of the target', async () => {
      await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        direction,
      });

      await waitFor(() => {
        expect(getArrowPaths()).to.have.length(1);
      });

      const path = getArrowPaths()[0];
      const coordinates = getPathCoordinates(path);
      const start = toClientPoint(path, coordinates[0], coordinates[1]);
      const end = toClientPoint(path, coordinates.at(-2)!, coordinates.at(-1)!);

      expect(start.x).to.be.closeTo(
        getInlineEnd(getEventElement('Event A').getBoundingClientRect()),
        1,
      );
      expect(end.x).to.be.closeTo(
        getInlineStart(getEventElement('Event B').getBoundingClientRect()),
        1,
      );
    });

    it('should place the terminals past the inline edges of their event, leaving the resize strips free', async () => {
      await renderTimeline({ events: [eventA], dependencies: [], direction });

      fireEvent.pointerOver(getEventElement('Event A'));
      await waitFor(() => {
        expect(getTerminal('Event A')!.hasAttribute('data-visible')).to.equal(true);
      });

      const rect = getEventElement('Event A').getBoundingClientRect();
      const centerY = rect.top + rect.height / 2;
      const getTerminalSideAt = (x: number, y: number) =>
        document
          .elementFromPoint(x, y)!
          .closest('[data-dependency-terminal]')
          ?.getAttribute('data-side') ?? null;

      for (const [side, getPointPast] of [
        ['end', pastInlineEnd],
        ['start', pastInlineStart],
      ] as const) {
        // Just inside the edge: the event's own resize strip.
        expect(getTerminalSideAt(getPointPast(rect, -3), centerY)).to.equal(null);
        // Just outside the edge, and on the halo beyond the circle and above it.
        expect(getTerminalSideAt(getPointPast(rect, 2), centerY)).to.equal(side);
        expect(getTerminalSideAt(getPointPast(rect, 14), centerY)).to.equal(side);
        expect(getTerminalSideAt(getPointPast(rect, 4), centerY - 10)).to.equal(side);
      }
    });

    it('should draw the provisional line to the cursor', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [],
        direction,
      });

      const source = getTerminal('Event A')!.closest('[draggable="true"]')!;
      fireEvent.dragStart(source, { dataTransfer: new DataTransfer() });
      fireEvent.dragOver(document.body, {
        dataTransfer: new DataTransfer(),
        clientX: 300,
        clientY: 60,
      });
      await waitFor(() => {
        expect(store.state.dependencyCreation).not.to.equal(null);
      });

      fireEvent.dragOver(document.body, {
        dataTransfer: new DataTransfer(),
        clientX: 320,
        clientY: 80,
      });

      await waitFor(() => {
        const line = document.querySelector<SVGPathElement>('[data-dependency-drag-line]');
        expect(line?.getAttribute('d')).to.match(/^M /);
        const { x, y } = getLineEnd(line!);
        expect(toClientPoint(line!, x, y).x).to.be.closeTo(320, 1);
      });

      fireEvent.drop(document.body, { dataTransfer: new DataTransfer() });
      fireEvent.dragEnd(source, { dataTransfer: new DataTransfer() });
    });

    it('should open the dependency editor at the double-clicked point of the arrow', async () => {
      const { store } = await renderTimeline({
        events: [eventA, eventB],
        dependencies: [buildDependency('dep-1', 'event-a', 'event-b')],
        direction,
      });

      await waitFor(() => {
        expect(getArrowPaths()).to.have.length(1);
      });

      // The middle of the drawn arrow, which is straight.
      const path = getArrowPaths()[0];
      const coordinates = getPathCoordinates(path);
      const start = toClientPoint(path, coordinates[0], coordinates[1]);
      const end = toClientPoint(path, coordinates.at(-2)!, coordinates.at(-1)!);
      const clientX = (start.x + end.x) / 2;
      const clientY = (start.y + end.y) / 2;

      // The hit-area lies under the drawn arrow.
      const hitArea = document.elementFromPoint(clientX, clientY)!;
      expect(hitArea.getAttribute('data-dependency-hit')).to.equal('dep-1');

      fireEvent.doubleClick(hitArea, { clientX, clientY });

      // The editor anchor is measured from the inline start of the overlay.
      const overlayRect = document
        .querySelector('[data-dependency-interactions]')!
        .getBoundingClientRect();
      expect(store.state.dependencyEditor?.anchor.x).to.be.closeTo(
        direction === 'rtl' ? overlayRect.right - clientX : clientX - overlayRect.left,
        1,
      );
      await waitFor(() => {
        expect(document.querySelector('[data-dependency-dialog-anchor]')).not.to.equal(null);
      });
      expect(
        document.querySelector('[data-dependency-dialog-anchor]')!.getBoundingClientRect().left,
      ).to.be.closeTo(clientX, 1);
    });
  });
});
