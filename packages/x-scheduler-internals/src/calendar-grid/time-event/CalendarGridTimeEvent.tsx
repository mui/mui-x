'use client';
import * as React from 'react';
import { useButton } from '@base-ui/react/internals/use-button';
import { useRenderElement } from '@base-ui/react/internals/useRenderElement';
import type { BaseUIComponentProps, NonNativeButtonProps } from '@base-ui/react/internals/types';
import { schedulerTimeEventMoveKind } from '../../internals/utils/schedulerDrag';
import type { SchedulerAxisEventDragData } from '../../internals/utils/schedulerDrag';
import { SchedulerDraggable } from '../../internals/utils/SchedulerDraggable';
import { CalendarGridTimeEventCssVars } from './CalendarGridTimeEventCssVars';
import { getCalendarGridItemProps } from '../../internals/utils/calendar-grid-items';
import { useCalendarGridTimeColumnContext } from '../time-column/CalendarGridTimeColumnContext';
import { useDraggableEvent } from '../../internals/utils/useDraggableEvent';
import { getEventLinkProps } from '../../internals/utils/event-link-props';
import { computeElementPositionInCollection } from '../../internals/utils/useElementPositionInCollection';
import type { useElementPositionInCollection } from '../../internals/utils/useElementPositionInCollection';
import { CalendarGridTimeEventContext } from './CalendarGridTimeEventContext';

export const CalendarGridTimeEvent = React.forwardRef(function CalendarGridTimeEvent(
  componentProps: CalendarGridTimeEvent.Props,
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
    elementPosition: elementPositionProp,
    nativeButton = false,
    interactive = true,
    href,
    // Props forwarded to the DOM element
    ...elementProps
  } = componentProps;

  // Context hooks
  const { axis: columnAxis, getCursorPositionInElementMs } = useCalendarGridTimeColumnContext();
  const columnStart = columnAxis.start;

  // Ref hooks
  const ref = React.useRef<HTMLDivElement>(null);

  // Feature hooks
  const elementPosition = React.useMemo(
    () =>
      elementPositionProp ??
      computeElementPositionInCollection({ start, end, collection: columnAxis }),
    [columnAxis, elementPositionProp, end, start],
  );
  const { position, duration } = elementPosition;

  const { state, draggableProps, contextValue } = useDraggableEvent({
    kind: schedulerTimeEventMoveKind,
    start,
    end,
    occurrenceKey,
    eventId,
    isDraggable,
    renderDragPreview,
    getExtraDragData: (input) => ({
      initialCursorPositionInEventMs:
        Math.max(columnStart - start.epochMilliseconds, 0) +
        getCursorPositionInElementMs({
          input,
          elementRef: ref,
          elementStart: start.epochMilliseconds,
        }),
    }),
    position: elementPosition,
  });

  // An empty `href` would link to the current page.
  const isLink = interactive && !!href;
  const { getButtonProps, buttonRef } = useButton({
    disabled: false,
    native: nativeButton && !isLink,
    // The grid has a single tab stop, the events are reached by moving into their column.
    tabIndex: -1,
  });

  const mergedState = { ...state, link: isLink };

  const element = useRenderElement(isLink ? 'a' : 'div', componentProps, {
    state: mergedState,
    ref: [forwardedRef, buttonRef, ref],
    props: [
      elementProps,
      {
        style: {
          [CalendarGridTimeEventCssVars.yPosition]: `${position * 100}%`,
          [CalendarGridTimeEventCssVars.height]: `${duration * 100}%`,
        } as React.CSSProperties,
      },
      // A link keeps the native link behavior.
      ...(interactive
        ? [
            isLink ? getEventLinkProps(href, -1) : getButtonProps,
            getCalendarGridItemProps(occurrenceKey),
          ]
        : []),
    ],
  });

  return (
    <CalendarGridTimeEventContext.Provider value={contextValue}>
      <SchedulerDraggable {...draggableProps} render={element} />
    </CalendarGridTimeEventContext.Provider>
  );
});

export namespace CalendarGridTimeEvent {
  export interface State extends useDraggableEvent.State {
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
     * Whether the event behaves like a button, or like a link when `href` is set.
     * It is not in the Tab sequence: Enter or F2 on its column moves focus to it.
     * Set it to `false` for an inert preview (creation / resize placeholder) that
     * only hosts pointer interactions — it then renders a plain `div`, so it is never focusable.
     * @default true
     */
    interactive?: boolean;
    /**
     * The URL the event links to.
     * When provided, the event renders as a link instead of a button, unless `interactive` is `false`.
     * A custom `render` element must be an `<a>`.
     */
    href?: string;
    /**
     * The position of the event in its column, computed from `start` and `end` when not provided.
     */
    elementPosition?: useElementPositionInCollection.ReturnValue;
  }

  export interface DragData extends SchedulerAxisEventDragData {}
}
