import { act, fireEvent } from '@mui/internal-test-utils';
import { vi } from 'vitest';

interface DragPointerOptions {
  clientX?: number;
  clientY?: number;
  pointerType?: string;
  mockHitTest?: boolean;
}

interface StartDragOptions extends DragPointerOptions {
  /**
   * Whether the gesture should start a drag. The helper throws when it doesn't match, so a test
   * never asserts on a drag that did not happen, or on a pickup it thinks it prevented.
   * @default true
   */
  expectDrag?: boolean;
}

/**
 * How far from the press the mouse and the pen start a drag, one pixel past Base UI's 5px
 * activation distance.
 */
const ACTIVATION_OFFSET_PX = 6;

/** How long a finger holds still before Base UI starts a touch drag. */
const TOUCH_HOLD_MS = 250;

let restoreDragHitTest: (() => void) | undefined;
let dragPoint = { clientX: 0, clientY: 0 };
let hitElement: Element | null = null;

function mockDragHitTest(element: Element) {
  hitElement = element;
  if (restoreDragHitTest) {
    return;
  }
  const doc = element.ownerDocument;
  const original = Object.getOwnPropertyDescriptor(doc, 'elementFromPoint');
  Object.defineProperty(doc, 'elementFromPoint', {
    configurable: true,
    value: () => hitElement,
  });
  restoreDragHitTest = () => {
    if (original) {
      Object.defineProperty(doc, 'elementFromPoint', original);
    } else {
      delete (doc as Partial<Document>).elementFromPoint;
    }
    restoreDragHitTest = undefined;
    hitElement = null;
  };
}

function dispatchDragPointer(type: string, element: Element, options: DragPointerOptions = {}) {
  dragPoint = {
    clientX: options.clientX ?? dragPoint.clientX,
    clientY: options.clientY ?? dragPoint.clientY,
  };
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    pointerType: options.pointerType ?? 'mouse',
    isPrimary: true,
    button: 0,
    buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
    ...dragPoint,
  });
  fireEvent(element, event);
}

function assertDragStarted(element: Element, expectDrag: boolean) {
  // Base UI marks the source when the drag starts, synchronously.
  const started = element.closest('[data-dragging]') !== null;
  if (started !== expectDrag) {
    throw new Error(
      expectDrag
        ? 'The gesture did not start a drag. A touch drag needs `startLongPressDrag`, unless its source starts on the press.'
        : 'The gesture started a drag.',
    );
  }
}

/**
 * Starts a mouse or pen drag that reaches (`clientX`, `clientY`) as it starts.
 * The pointer presses at `press`, then moves to the point. For the mouse and the pen, the point has
 * to be more than 5px from the press, or the gesture stays a click.
 * The drag starts at the point, so it is the input `getDragData` reads.
 */
export function startDrag(
  element: Element,
  options: StartDragOptions & {
    /**
     * Where the pointer presses.
     * @default 6px to the left of the point where the drag starts
     */
    press?: { clientX?: number; clientY?: number };
  } = {},
) {
  const { press, expectDrag = true, ...pointerOptions } = options;
  if (pointerOptions.mockHitTest !== false) {
    mockDragHitTest(element);
  }
  const clientX = pointerOptions.clientX ?? 0;
  const clientY = pointerOptions.clientY ?? 0;
  dispatchDragPointer('pointerdown', element, {
    ...pointerOptions,
    clientX: press?.clientX ?? clientX - ACTIVATION_OFFSET_PX,
    clientY: press?.clientY ?? clientY,
  });
  dispatchDragPointer('pointermove', element, { ...pointerOptions, clientX, clientY });
  assertDragStarted(element, expectDrag);
}

/**
 * Starts a touch drag the way Base UI starts one by default: the finger presses at (`clientX`,
 * `clientY`) and holds still. Advances the fake timers when the test installed them, and waits
 * otherwise.
 */
export async function startLongPressDrag(
  element: Element,
  options: Omit<StartDragOptions, 'pointerType'> = {},
) {
  const { expectDrag = true, clientX = 0, clientY = 0, ...pointerOptions } = options;
  if (pointerOptions.mockHitTest !== false) {
    mockDragHitTest(element);
  }
  dispatchDragPointer('pointerdown', element, {
    ...pointerOptions,
    clientX,
    clientY,
    pointerType: 'touch',
  });
  await act(async () => {
    if (vi.isFakeTimers()) {
      await vi.advanceTimersByTimeAsync(TOUCH_HOLD_MS);
    } else {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, TOUCH_HOLD_MS + 20);
      });
    }
  });
  assertDragStarted(element, expectDrag);
}

/** Moves an active drag over a target. Hit testing is mocked because jsdom has no layout. */
export function moveDrag(element: Element, options: DragPointerOptions = {}) {
  if (options.mockHitTest !== false) {
    mockDragHitTest(element);
  }
  dispatchDragPointer('pointermove', element, options);
}

/**
 * Moves an active drag over a target and waits for the engine to handle the move, which it does on
 * the next animation frame.
 */
export async function moveDragAndWait(element: Element, options: DragPointerOptions = {}) {
  await act(async () => {
    moveDrag(element, options);
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  });
}

/** Releases over a target. Base UI flushes the pending move before committing the drop. */
export function dropDrag(element: Element, options: DragPointerOptions = {}) {
  if (options.mockHitTest !== false) {
    mockDragHitTest(element);
  }
  dispatchDragPointer('pointerup', element, options);
  // Pointer capture redirects the browser's compatibility click to the body.
  // Deliver it so Base UI consumes it instead of swallowing a later test's click.
  fireEvent(
    element.ownerDocument.body,
    new PointerEvent('click', {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: options.pointerType ?? 'mouse',
      detail: 1,
    }),
  );
  restoreDragHitTest?.();
}

/** Cancels the active drag and restores hit testing, including after an assertion fails. */
export function cancelDrag() {
  dispatchDragPointer('pointercancel', document.body);
  // A canceled touch or pen gesture swallows the next `contextmenu`, the one a long press fires.
  // Deliver it, so it can't swallow a right-click of a later test.
  fireEvent.contextMenu(document.body);
  restoreDragHitTest?.();
}

interface SimulateDragAndDropParameters {
  /**
   * The element being dragged (or a child of the draggable element).
   * The pointer press bubbles to the registered drag source.
   */
  source: Element;
  /**
   * The element to drop onto (or a child of the drop target element).
   * The closest registered drop target ancestor will be used as the drop target.
   */
  target: Element;
  /**
   * The clientX coordinate where the drag starts, the input `getDragData` reads. The pointer
   * presses 6px to its left, see {@link startDrag}.
   * Relevant for day grid event drags where the X position determines which day is being dragged.
   * @default 0
   */
  sourceClientX?: number;
  /**
   * The clientY coordinate where the drag starts, the input `getDragData` reads.
   * @default 0
   */
  sourceClientY?: number;
  /**
   * The clientX coordinate for the drop position.
   * @default 0
   */
  targetClientX?: number;
  /**
   * The clientY coordinate for the drop position.
   * Relevant for time grid drops where the Y position determines the time.
   * @default 0
   */
  targetClientY?: number;
  /**
   * Stop after the pointer move, leaving the drag in progress so the placeholder stays on screen and
   * can be asserted on.
   * @default false
   */
  hold?: boolean;
  /**
   * Whether the gesture should start a drag, see {@link startDrag}.
   * @default true
   */
  expectDrag?: boolean;
}

/** Simulates the pointer gesture used by Scheduler event moves and resize handles. */
export function simulateDragAndDrop(parameters: SimulateDragAndDropParameters): void {
  const {
    source,
    target,
    sourceClientX = 0,
    sourceClientY = 0,
    targetClientX = 0,
    targetClientY = 0,
    hold = false,
    expectDrag = true,
  } = parameters;

  startDrag(source, { clientX: sourceClientX, clientY: sourceClientY, expectDrag });
  moveDrag(target, { clientX: targetClientX, clientY: targetClientY });
  if (!hold) {
    dropDrag(target, { clientX: targetClientX, clientY: targetClientY });
  }
}

interface MockElementBoundsRect {
  top?: number;
  left?: number;
  width?: number;
  height?: number;
}

/**
 * Mocks `getBoundingClientRect()`, `offsetHeight`, and `offsetWidth` on a DOM element.
 *
 * Needed for:
 * - Time grid column drops where the cursor's Y position determines the event time
 * - Day grid event drags where the element width is used to compute the dragged day
 * - Timeline row drops where the cursor's X position determines the event time
 *
 * @example
 * ```tsx
 * // A column that spans 1440px (1px per minute of the day)
 * mockElementBounds(columnElement, { top: 0, height: 1440, width: 200 });
 * ```
 */
export function mockElementBounds(element: HTMLElement, rect: MockElementBoundsRect): void {
  const fullRect = {
    top: rect.top ?? 0,
    left: rect.left ?? 0,
    width: rect.width ?? 200,
    height: rect.height ?? 1440,
    get bottom() {
      return this.top + this.height;
    },
    get right() {
      return this.left + this.width;
    },
    get x() {
      return this.left;
    },
    get y() {
      return this.top;
    },
    toJSON() {
      return {};
    },
  };

  element.getBoundingClientRect = () => fullRect as DOMRect;
  Object.defineProperty(element, 'offsetHeight', {
    value: fullRect.height,
    configurable: true,
  });
  Object.defineProperty(element, 'offsetWidth', {
    value: fullRect.width,
    configurable: true,
  });
}

/**
 * Calculates the `clientY` value that corresponds to a target hour in a time grid column.
 *
 * Assumes the column element has top=0 and height = (endHour - startHour) * 60 pixels
 * (i.e., 1 pixel per minute), matching the default mock from `mockElementBounds`.
 *
 * @param startHour - The hour at which the column starts (e.g., 0 for midnight)
 * @param endHour - The hour at which the column ends (e.g., 24 for end of day)
 * @param targetHour - The desired hour (e.g., 14.5 for 2:30 PM)
 * @returns The clientY value to use in `simulateDragAndDrop`
 *
 * @example
 * ```tsx
 * // Column spans midnight to midnight (24 hours), target is 2:00 PM
 * const clientY = clientYForTime(0, 24, 14); // returns 840
 * ```
 */
export function clientYForTime(startHour: number, endHour: number, targetHour: number): number {
  const totalMinutes = (endHour - startHour) * 60;
  const targetMinutes = (targetHour - startHour) * 60;
  // With the default 1px-per-minute mapping, clientY equals the minute offset
  return (targetMinutes / totalMinutes) * totalMinutes;
}

/**
 * Finds the resize handle element (start or end) within an event element.
 *
 * Resize handlers are rendered as child elements with `data-start` or `data-end`
 * attributes. They are only present when resizing is enabled for the event
 * (via `areEventsResizable` on the component or `resizable` on the event).
 *
 * @param eventElement - The event DOM element containing the resize handle
 * @param side - Which resize handle to find: `'start'` or `'end'`
 * @returns The resize handle element
 *
 * @example
 * ```tsx
 * const eventElement = screen.getByRole('button', { name: /my event/i });
 * const endHandle = getResizeHandle(eventElement, 'end');
 * simulateDragAndDrop({ source: endHandle, target: column, targetClientY });
 * ```
 */
export function getResizeHandle(eventElement: HTMLElement, side: 'start' | 'end'): HTMLElement {
  const handle = eventElement.querySelector<HTMLElement>(`[data-${side}]`);
  if (!handle) {
    throw new Error(
      `Could not find ${side} resize handle. Make sure the event has areEventsResizable or resizable enabled.`,
    );
  }
  return handle;
}

interface SimulatePointerResizeParameters {
  /** The resize handle element (carries `data-start` / `data-end`). */
  handle: HTMLElement;
  /** Final pointer position (gesture end). Its `clientY` decides the time under the pointer. */
  to: { clientX?: number; clientY?: number };
  /**
   * Initial pointer position (gesture start). Pair it with {@link mockElementBounds} on the event
   * element: the resize keeps the distance between this point and the edge it grabbed.
   * @default { clientX: 0, clientY: 0 }
   */
  from?: { clientX?: number; clientY?: number };
  /**
   * The drop target under the pointer, defaulting to the closest ancestor of the handle that is one.
   * Pair it with {@link mockElementBounds} so the gesture maps to a known time.
   */
  target?: Element;
  /** The input device, defaulting to touch. */
  pointerType?: 'touch' | 'pen';
  /**
   * Cancel the gesture instead of releasing the pointer.
   * @default false
   */
  cancel?: boolean;
  /**
   * Stop after the pointer move, leaving the gesture in progress so the resize placeholder stays on
   * screen and can be asserted on.
   * @default false
   */
  hold?: boolean;
}

/**
 * Simulates a touch or pen resize: press the handle, move over the column, release.
 * Touch and pen resizes start on the first contact, unlike the mouse, which crosses a threshold.
 *
 * @example
 * ```tsx
 * const handle = getResizeHandle(eventElement, 'end');
 * simulatePointerResize({
 *   handle,
 *   from: { clientY: clientYForTime(0, 24, 11) },
 *   to: { clientY: clientYForTime(0, 24, 15) },
 * });
 * ```
 */
export function simulatePointerResize(parameters: SimulatePointerResizeParameters): void {
  const { handle, to, from = {}, pointerType = 'touch', cancel = false, hold = false } = parameters;
  const target = parameters.target ?? handle.closest('.MuiEventCalendar-dayTimeGridColumn');
  if (!target) {
    throw new Error('Could not find the drop target of the resize handle.');
  }

  const down = { clientX: from.clientX ?? 0, clientY: from.clientY ?? 0 };
  const move = { clientX: to.clientX ?? down.clientX, clientY: to.clientY ?? down.clientY };

  // The drag starts on the press, so the first move is already over the target.
  mockDragHitTest(handle);
  dispatchDragPointer('pointerdown', handle, { ...down, pointerType });
  assertDragStarted(handle, true);
  moveDrag(target, { ...move, pointerType });
  if (hold) {
    return;
  }
  if (cancel) {
    cancelDrag();
    return;
  }
  dropDrag(target, { ...move, pointerType });
}
