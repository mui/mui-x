'use client';
import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import { gridClasses, useGridNativeEventListener } from '@mui/x-data-grid';
import type { GridPrivateApiPro } from '../../models/gridApiPro';

/**
 * Returns whether `element` belongs to the grid of `root`, and not to a grid nested in it, for example in a detail panel.
 * @param {Element | null | undefined} root The grid root element.
 * @param {Element} element The element to check.
 * @returns {boolean} `true` when the closest grid root of `element` is `root`.
 */
export function isElementInGrid(root: Element | null | undefined, element: Element): boolean {
  return !!root && element.closest(`.${gridClasses.root}`) === root;
}

// A slow tap on a control of a handle, like a menu button or a chip, must stay a tap
const INTERACTIVE_CONTROL_SELECTOR = 'button, a, input, select, textarea, [role="button"]';

/**
 * Returns whether a press on a drag handle is on one of its controls, and must not start a drag.
 * @param {PointerEvent} event The `pointerdown` event.
 * @param {Element} handle The pressed handle.
 * @returns {boolean} `true` when the press is on a control inside of `handle`.
 */
export function isPointerDownOnHandleControl(event: PointerEvent, handle: Element): boolean {
  const control = (event.target as Element | null)?.closest?.(INTERACTIVE_CONTROL_SELECTOR);
  return !!control && handle.contains(control);
}

// Allowlist, not `!== 'mouse'`: an empty or missing `pointerType` must keep HTML drag and drop
export const isPointerDragType = (pointerType: string | null | undefined) =>
  pointerType === 'touch' || pointerType === 'pen';

interface UseGridPointerDragRoutingOptions {
  /**
   * Selector of the drag handles. A handle that can't be dragged must not match it.
   */
  handleSelector: string;
  /**
   * Called when a handle is pressed with touch or pen. Mouse presses keep using HTML drag and drop.
   * @param {PointerEvent} event The `pointerdown` event.
   * @param {HTMLElement} handle The pressed handle.
   */
  onPointerDown: (event: PointerEvent, handle: HTMLElement) => void;
}

/**
 * Sends each press on a drag handle to one drag implementation, from its pointer type.
 * - Mouse, or an unknown pointer type: HTML drag and drop, unchanged.
 * - Touch and pen: `onPointerDown`, which starts a `usePointerDrag` session.
 *   The native drag that some browsers start on a long press is blocked, so it can't cancel the pointer events.
 */
export function useGridPointerDragRouting(
  apiRef: RefObject<GridPrivateApiPro>,
  options: UseGridPointerDragRoutingOptions,
) {
  const { handleSelector, onPointerDown } = options;
  // The pointer type of the last press on a handle
  const handlePointerTypeRef = React.useRef<string | null>(null);

  const getRootElement = () => apiRef.current.rootElementRef?.current;

  const getHandle = (target: EventTarget | null): HTMLElement | null => {
    const handle = (target as Element | null)?.closest?.<HTMLElement>(handleSelector);
    // Ignore the handles of nested grids
    if (!handle || !isElementInGrid(getRootElement(), handle)) {
      return null;
    }
    return handle;
  };

  const handlePointerDown = (event: PointerEvent) => {
    const handle = getHandle(event.target);
    if (!handle) {
      return;
    }
    handlePointerTypeRef.current = event.pointerType;
    if (isPointerDragType(event.pointerType)) {
      onPointerDown(event, handle);
    }
  };

  // A long press on a draggable element starts a native drag on some browsers (Chrome on Android).
  // It would cancel the pointer events, so it's blocked when the handle was pressed with touch or pen.
  // `pointerdown` always comes before `dragstart`, so the pointer type is the one of this press.
  // Stopping the propagation in the capture phase also keeps the HTML drag and drop handlers from seeing it.
  const handleNativeDragStart = (event: DragEvent) => {
    if (isPointerDragType(handlePointerTypeRef.current) && getHandle(event.target)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  useGridNativeEventListener(apiRef, getRootElement, 'pointerdown', handlePointerDown);
  useGridNativeEventListener(apiRef, getRootElement, 'dragstart', handleNativeDragStart, {
    capture: true,
  });
}
