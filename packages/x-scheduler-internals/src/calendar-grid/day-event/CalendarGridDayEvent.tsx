'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useDirection } from '@base-ui/react/direction-provider';
import { useButton } from '@base-ui/react/internals/use-button';
import { useRenderElement } from '@base-ui/react/internals/useRenderElement';
import type { BaseUIComponentProps, NonNativeButtonProps } from '@base-ui/react/internals/types';
import { schedulerDayEventMoveKind } from '../../internals/utils/schedulerDrag';
import type { SchedulerEventDragData } from '../../internals/utils/schedulerDrag';
import { SchedulerDraggable } from '../../internals/utils/SchedulerDraggable';
import { useDraggableEvent } from '../../internals/utils/useDraggableEvent';
import { getEventLinkProps } from '../../internals/utils/event-link-props';
import { useElementPositionInCollection } from '../../internals/utils/useElementPositionInCollection';
import { toLocalDayNumber } from '../../internals/utils/plain-date-utils/timeZone';
import type { BaseTemporal } from '../../internals/utils/base-temporal';
import {
  getDayNumber,
  plainDateFromDayNumber,
} from '../../internals/utils/plain-date-utils/plainDate';
import type { SchedulerEventOccurrence } from '../../models';
import { useCalendarGridDayRowContext } from '../day-row/CalendarGridDayRowContext';
import {
  schedulerOccurrencePlaceholderSelectors,
  schedulerOtherSelectors,
} from '../../scheduler-selectors';
import { CalendarGridDayEventContext } from './CalendarGridDayEventContext';
import { useEventCalendarStoreContext } from '../../use-event-calendar-store-context';
import { getCalendarGridItemProps } from '../../internals/utils/calendar-grid-items';
import { getOccurrenceLastDayNumber } from '../../internals/utils/event-utils';

const overflowStateAttributesMapping = {
  startingBeforeEdge: (value: boolean) => (value ? { 'data-starting-before-edge': '' } : null),
  endingAfterEdge: (value: boolean) => (value ? { 'data-ending-after-edge': '' } : null),
};

export const CalendarGridDayEvent = React.forwardRef(function CalendarGridDayEvent(
  componentProps: CalendarGridDayEvent.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    // Rendering props
    className,
    render,
    style,
    // Internal props
    start,
    end,
    eventId,
    occurrenceKey,
    renderDragPreview,
    isDraggable = false,
    nativeButton = false,
    href,
    // Props forwarded to the DOM element
    ...elementProps
  } = componentProps;

  // TODO: Expose a real `interactive` prop
  // to control whether the event should behave like a button
  const isInteractive = true;
  // An empty `href` would link to the current page.
  const isLink = !!href;

  // Context hooks
  const store = useEventCalendarStoreContext();
  const { axis: rowAxis, dayNumbers } = useCalendarGridDayRowContext();
  const { start: rowStart, end: rowEnd } = rowAxis;
  const isRtl = useDirection() === 'rtl';

  // Ref hooks
  const ref = React.useRef<HTMLDivElement>(null);

  // Selector hooks
  const hasPlaceholder = useStore(store, schedulerOccurrencePlaceholderSelectors.isDefined);

  // Feature hooks
  const getDraggedDay = (input: { clientX: number }, occurrence: SchedulerEventOccurrence) => {
    const displayTimezone = schedulerOtherSelectors.displayTimezone(store.state);
    const startPlainDate = start.toPlainDate();
    const startDay = getDayNumber(startPlainDate);
    if (!ref.current) {
      return startPlainDate;
    }

    // The dates of the event in the row.
    const firstDay = Math.max(startDay, toLocalDayNumber(rowStart, displayTimezone));
    const lastDay = Math.min(
      getOccurrenceLastDayNumber(occurrence),
      toLocalDayNumber(rowEnd, displayTimezone),
    );
    const elementPosition = ref.current.getBoundingClientRect();
    // Measured from the inline start, where the first day of the event is.
    const offsetFromStart = isRtl
      ? elementPosition.right - input.clientX
      : input.clientX - elementPosition.left;
    const positionX = offsetFromStart / ref.current.offsetWidth;

    // The event covers the cells of these dates, and a row can skip dates (hidden weekends).
    // The event renders in one of them, so there is at least one.
    const cellDays = dayNumbers.filter((day) => day >= firstDay && day <= lastDay);
    const cellIndex = Math.min(
      Math.max(Math.ceil(positionX * cellDays.length) - 1, 0),
      cellDays.length - 1,
    );
    return plainDateFromDayNumber(cellDays[cellIndex]);
  };

  const elementPosition = useElementPositionInCollection({ start, end, collection: rowAxis });

  const { state, draggableProps, contextValue } = useDraggableEvent({
    kind: schedulerDayEventMoveKind,
    start,
    end,
    occurrenceKey,
    eventId,
    isDraggable,
    renderDragPreview,
    getExtraDragData: (input, originalOccurrence) => ({
      draggedDay: getDraggedDay(input, originalOccurrence),
    }),
    position: elementPosition,
  });

  const startingBeforeEdge = contextValue.isEventStartClipped;
  const endingAfterEdge = contextValue.isEventEndClipped;

  const mergedState = { ...state, startingBeforeEdge, endingAfterEdge, link: isLink };

  const { getButtonProps, buttonRef } = useButton({
    disabled: !isInteractive,
    native: nativeButton && !isLink,
    // The grid has a single tab stop, the events are reached by moving into their cell.
    tabIndex: -1,
  });

  // Rendering hooks
  const element = useRenderElement(isLink ? 'a' : 'div', componentProps, {
    state: mergedState,
    ref: [forwardedRef, buttonRef, ref],
    props: [
      elementProps,
      {
        style: hasPlaceholder ? { pointerEvents: 'none' as const } : undefined,
      },
      // A link keeps the native link behavior.
      isLink ? getEventLinkProps(href, -1) : getButtonProps,
      getCalendarGridItemProps(occurrenceKey),
    ],
    stateAttributesMapping: overflowStateAttributesMapping,
  });

  return (
    <CalendarGridDayEventContext.Provider value={contextValue}>
      <SchedulerDraggable {...draggableProps} render={element} />
    </CalendarGridDayEventContext.Provider>
  );
});

export namespace CalendarGridDayEvent {
  export interface State extends useDraggableEvent.State {
    startingBeforeEdge: boolean;
    endingAfterEdge: boolean;
    /**
     * Whether the event renders as a link.
     */
    link: boolean;
  }

  export interface Props
    extends
      BaseUIComponentProps<'div', State>,
      NonNativeButtonProps,
      useDraggableEvent.PublicParameters {
    /**
     * The URL the event links to.
     * When provided, the event renders as a link instead of a button.
     * A custom `render` element must be an `<a>`.
     */
    href?: string;
  }

  export interface DragData extends SchedulerEventDragData {
    /**
     * The day of the event the pointer grabbed, in the display timezone. A multi-day event moves
     * by whole days from it.
     */
    draggedDay: BaseTemporal.PlainDate;
  }
}
