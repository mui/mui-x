'use client';
import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import ownerWindow from '@mui/utils/ownerWindow';
import { gridClasses, gridDimensionsSelector } from '@mui/x-data-grid-pro';
import type { GridCellCoordinates } from '@mui/x-data-grid-pro';
import {
  autoScrollGridOnPointerDrag,
  clamp,
  getElementAtPoint,
  getGridScrollableCellsBounds,
  getVisibleViewportBounds,
  hasReachedAutoScrollDistance,
  isElementInGrid,
  isPointerDownOnHandleControl,
  isPointerDragType,
  useGridNativeEventListener,
  usePointerDrag,
} from '@mui/x-data-grid-pro/internals';
import type { PointerDragFrame, PointerDragPosition } from '@mui/x-data-grid-pro/internals';
import type { DataGridPremiumProcessedProps } from '../../../models/dataGridPremiumProps';
import type { GridPrivateApiPremium } from '../../../models/gridApiPremium';
import {
  applyFill,
  clearFillPreview,
  createFillSource,
  decorateFillPreview,
  getFillTargetCell,
  getFillTargets,
  isPointerOnFillHandle,
} from './fillHandleUtils';
import type { FillProps, FillSourceState, FillTargets } from './fillHandleUtils';

// Centered on the handle corner. WCAG 2.5.8 asks for 24px at least.
const FILL_HANDLE_TOUCH_HIT_AREA = 32;

// The scrollbars and their corner. They are at least 14px wide, so they cover cells when the real ones are thinner.
const SCROLLBARS_SELECTOR = `.${gridClasses.virtualScroller} ~ *`;

// The drag handle of another feature, like the row reorder cell
function isPointerDownOnDraggable(event: PointerEvent, cell: Element) {
  const draggable = (event.target as Element | null)?.closest?.('[draggable="true"]');
  return !!draggable && cell.contains(draggable);
}

interface FillHandlePress {
  cell: HTMLElement;
}

interface FillDragSession {
  source: FillSourceState;
  targets: FillTargets;
  decoratedElements: Set<Element>;
  startX: number;
  startY: number;
  // From the point the fill is hit-tested from, to the pointer
  offsetX: number;
  offsetY: number;
  hasMoved: boolean;
}

/**
 * Drag to fill with pointer events, for touch and pen input.
 * Mouse input keeps the mouse events of `useGridCellSelection`.
 * @param {RefObject<GridPrivateApiPremium>} apiRef The grid API.
 * @param {object} props The props of the grid used by the fill.
 * @returns {Function} A function that returns `true` while a touch or pen fill is in progress.
 */
export const useGridFillHandlePointer = (
  apiRef: RefObject<GridPrivateApiPremium>,
  props: Pick<DataGridPremiumProcessedProps, 'cellSelection' | 'cellSelectionFillHandle'> &
    FillProps,
): (() => boolean) => {
  const sessionRef = React.useRef<FillDragSession | null>(null);
  const isEnabled = !!props.cellSelection && !!props.cellSelectionFillHandle;

  const canFillFromCell = (root: HTMLElement, cell: HTMLElement) =>
    cell.classList.contains(gridClasses['cell--withFillHandle']) &&
    !cell.classList.contains(gridClasses['cell--editing']) &&
    // A nested grid, for example in a detail panel, can show its own handle
    isElementInGrid(root, cell);

  // A selection made of several blocks shows one handle per block
  const getFillHandleCells = (root: HTMLElement): HTMLElement[] => {
    const cells = root.querySelectorAll<HTMLElement>(`.${gridClasses['cell--withFillHandle']}`);
    return Array.from(cells).filter((cell) => canFillFromCell(root, cell));
  };

  // The handle is hidden during the fill, and the cell classes only update with the grid store
  const refreshFillHandle = () => {
    apiRef.current.store.notifyAll();
  };

  // A handle under an overlay scrollbar can be grabbed. A classic scrollbar keeps its own long press.
  const getPressedElement = (root: HTMLElement, clientX: number, clientY: number) => {
    const hasOverlayScrollbars = gridDimensionsSelector(apiRef).scrollbarSize === 0;
    return getElementAtPoint(
      root,
      clientX,
      clientY,
      hasOverlayScrollbars ? SCROLLBARS_SELECTOR : undefined,
    );
  };

  // A cell scrolled out of view keeps its position: its hidden handle must not be grabbed
  const isFillHandleVisible = (root: HTMLElement, cell: HTMLElement, isRtl: boolean) => {
    const rect = cell.getBoundingClientRect();
    const elementAtCorner = getPressedElement(
      root,
      isRtl ? rect.left + 1 : rect.right - 1,
      rect.bottom - 1,
    );
    return !!elementAtCorner && cell.contains(elementAtCorner);
  };

  // The empty space after the scrollable columns is a cell with no field, before the right pinned ones.
  // The fill follows its row, with the column on the side of the source.
  const getCellNextToFiller = (session: FillDragSession, filler: Element): Element | null => {
    const nextField = filler.nextElementSibling?.getAttribute('data-field');
    if (
      nextField &&
      apiRef.current.getColumnIndex(nextField) <= session.source.columnIndexRange.start
    ) {
      return filler.nextElementSibling;
    }
    let cell = filler.previousElementSibling;
    while (cell && !cell.hasAttribute('data-field')) {
      cell = cell.previousElementSibling;
    }
    return cell;
  };

  const getTargetCellAtPoint = (
    session: FillDragSession,
    root: HTMLElement,
    clientX: number,
    clientY: number,
  ): GridCellCoordinates | null => {
    const cell = getElementAtPoint(root, clientX, clientY, SCROLLBARS_SELECTOR)?.closest(
      `.${gridClasses.cell}`,
    );
    if (!cell || !isElementInGrid(root, cell)) {
      return null;
    }
    const targetCell = cell.classList.contains(gridClasses.cellEmpty)
      ? getCellNextToFiller(session, cell)
      : cell;
    if (!targetCell) {
      return null;
    }
    return getFillTargetCell([targetCell], session.source.rowIdMap);
  };

  const updateTargets = (session: FillDragSession, clientX: number, clientY: number) => {
    const root = apiRef.current.rootElementRef?.current;
    const scroller = apiRef.current.virtualScrollerRef?.current;
    if (!root || !scroller) {
      return;
    }
    // A held finger moves a little, at the edge of the handle cell: it must not fill the next cell
    session.hasMoved ||= hasReachedAutoScrollDistance(
      session.startX,
      session.startY,
      clientX,
      clientY,
    );
    if (!session.hasMoved) {
      return;
    }
    const x = clientX - session.offsetX;
    const y = clientY - session.offsetY;
    let targetCell = getTargetCellAtPoint(session, root, x, y);
    if (!targetCell) {
      // Past the cells, the grid can auto-scroll: the fill follows it with the cell at that edge.
      // Pinned rows are never targets, but pinned columns are.
      const scrollerRect = scroller.getBoundingClientRect();
      const bounds = getGridScrollableCellsBounds(apiRef, scrollerRect);
      const { hasScrollY, scrollbarSize } = gridDimensionsSelector(apiRef);
      const scrollbarWidth = hasScrollY ? scrollbarSize : 0;
      const isRtl = apiRef.current.state.isRtl;
      const left = scrollerRect.left + (isRtl ? scrollbarWidth : 0);
      const right = scrollerRect.right - (isRtl ? 0 : scrollbarWidth);
      // Nothing can be hit-tested off-screen, where the edge of a tall grid can be
      const viewport = getVisibleViewportBounds(ownerWindow(root));
      targetCell = getTargetCellAtPoint(
        session,
        root,
        clamp(x, Math.max(left, viewport.left) + 1, Math.min(right, viewport.right) - 1),
        clamp(
          y,
          Math.max(bounds.top, viewport.top) + 1,
          Math.min(bounds.bottom, viewport.bottom) - 1,
        ),
      );
    }
    // With no cell there either, the fill keeps its last target
    if (targetCell) {
      session.targets = getFillTargets(apiRef, session.source, targetCell);
    }
  };

  const autoScroll = (
    session: FillDragSession,
    scroller: HTMLElement,
    frame: PointerDragFrame<FillHandlePress>,
  ) => {
    const { direction } = session.targets;
    // Inside of the source, the fill has no direction: the main direction of the drag is used
    const isVertical = direction
      ? direction === 'vertical'
      : Math.abs(frame.clientY - session.startY) >= Math.abs(frame.clientX - session.startX);
    const rect = scroller.getBoundingClientRect();
    // A fill scrolls on its axis only. On the other one, the pointer can be out of the grid.
    autoScrollGridOnPointerDrag(apiRef, scroller, {
      clientX: isVertical ? clamp(frame.clientX, rect.left, rect.right) : frame.clientX,
      clientY: isVertical ? frame.clientY : clamp(frame.clientY, rect.top, rect.bottom),
      axis: isVertical ? 'y' : 'x',
    });
  };

  const stopSession = (session: FillDragSession) => {
    clearFillPreview(session.decoratedElements);
    apiRef.current.rootElementRef?.current?.classList.remove(
      gridClasses['root--disableUserSelection'],
    );
    if (sessionRef.current === session) {
      sessionRef.current = null;
      refreshFillHandle();
    }
  };

  // Runs on every frame of the drag: the cells move under a still pointer while auto-scrolling,
  // and cells that mount during the drag must get the preview classes.
  const onDragFrame = (frame: PointerDragFrame<FillHandlePress>) => {
    const session = sessionRef.current;
    const root = apiRef.current.rootElementRef?.current;
    const scroller = apiRef.current.virtualScrollerRef?.current;
    // A re-render can null the refs for a frame. The next frames still run, so the drag resumes.
    if (!session || !root || !scroller) {
      return;
    }
    updateTargets(session, frame.clientX, frame.clientY);
    if (frame.canAutoScroll) {
      autoScroll(session, scroller, frame);
    }
    session.decoratedElements = decorateFillPreview(
      root,
      session.targets,
      session.decoratedElements,
    );
  };

  const startDrag = (position: PointerDragPosition<FillHandlePress>) => {
    const root = apiRef.current.rootElementRef?.current;
    // The feature can get disabled, or the cell can enter edit mode, before the drag starts
    if (!root || !isEnabled || !canFillFromCell(root, position.data.cell)) {
      return false;
    }
    const source = createFillSource(apiRef);
    if (!source) {
      return false;
    }
    root.classList.add(gridClasses['root--disableUserSelection']);
    // A pen press is inside of the handle cell, and its drag starts with a move.
    // A touch drag starts where the finger is after the long press.
    const isTouch = position.pointerType === 'touch';
    const rect = position.data.cell.getBoundingClientRect();
    const insetY = Math.min(FILL_HANDLE_TOUCH_HIT_AREA / 2, rect.height / 2);
    sessionRef.current = {
      source,
      targets: { direction: null, targetRowIds: [], targetFields: [] },
      decoratedElements: new Set(),
      startX: position.clientX,
      startY: position.clientY,
      // A finger next to the handle cell fills like one inside of it.
      // A finger that drags along a row drifts across the bottom edge of the cell, and the fill
      // would turn vertical: it is hit-tested from higher up, so it only reaches the next row
      // once the finger moved half of the hit area down. Fills are vertical first, so a drift
      // across the side edge during a vertical fill changes nothing.
      offsetX: isTouch
        ? position.clientX - clamp(position.clientX, rect.left + 1, rect.right - 1)
        : 0,
      offsetY: isTouch ? position.clientY - (rect.bottom - insetY) : 0,
      hasMoved: !isTouch,
    };
    refreshFillHandle();
    return true;
  };

  const endDrag = (position: PointerDragPosition<FillHandlePress>) => {
    const session = sessionRef.current;
    if (!session) {
      return;
    }
    try {
      updateTargets(session, position.clientX, position.clientY);
      if (isEnabled) {
        applyFill(apiRef, session.source, session.targets, props);
      }
    } finally {
      // `processRowUpdate` and the listeners of `clipboardPasteStart` can throw: the preview must not stay
      stopSession(session);
    }
  };

  const cancelDrag = () => {
    const session = sessionRef.current;
    if (session) {
      stopSession(session);
    }
  };

  const pointerDrag = usePointerDrag<FillHandlePress>({
    getCaptureElement: () => apiRef.current.rootElementRef?.current,
    onDragStart: startDrag,
    onDragEnd: endDrag,
    onDragCancel: cancelDrag,
    onDragFrame,
  });

  const isTouchPressOnHandle = (
    event: PointerEvent,
    root: HTMLElement,
    cell: HTMLElement,
    isRtl: boolean,
  ) => {
    // The hit area only covers cells, and their controls keep their long press
    const pressedCell = getPressedElement(root, event.clientX, event.clientY)?.closest(
      `.${gridClasses.cell}`,
    );
    if (
      !pressedCell ||
      !isElementInGrid(root, pressedCell) ||
      pressedCell.classList.contains(gridClasses['cell--editing']) ||
      isPointerDownOnHandleControl(event, pressedCell) ||
      isPointerDownOnDraggable(event, pressedCell)
    ) {
      return false;
    }
    return (
      isPointerOnFillHandle(cell, event, isRtl, FILL_HANDLE_TOUCH_HIT_AREA) &&
      isFillHandleVisible(root, cell, isRtl)
    );
  };

  const handlePointerDown = (event: PointerEvent) => {
    const root = apiRef.current.rootElementRef?.current;
    if (!isPointerDragType(event.pointerType) || !isEnabled || !root) {
      return;
    }
    const isRtl = apiRef.current.state.isRtl;
    // A pen is as precise as a mouse: it gets the mouse hit area, which is inside of the cell
    const cell = getFillHandleCells(root).find((handleCell) =>
      event.pointerType === 'touch'
        ? isTouchPressOnHandle(event, root, handleCell, isRtl)
        : handleCell.contains(getPressedElement(root, event.clientX, event.clientY)) &&
          isPointerOnFillHandle(handleCell, event, isRtl),
    );
    if (cell) {
      pointerDrag.onPointerDown(event, { cell });
    }
  };

  useGridNativeEventListener(
    apiRef,
    () => apiRef.current.rootElementRef?.current,
    'pointerdown',
    handlePointerDown,
  );

  const { cancel: cancelPointerDrag } = pointerDrag;
  React.useEffect(() => {
    if (!isEnabled) {
      cancelPointerDrag();
    }
  }, [isEnabled, cancelPointerDrag]);

  React.useEffect(() => {
    return () => {
      // The grid is unmounting: only clean the DOM, without filling
      const session = sessionRef.current;
      if (session) {
        clearFillPreview(session.decoratedElements);
        sessionRef.current = null;
      }
    };
  }, []);

  return React.useCallback(() => sessionRef.current !== null, []);
};
