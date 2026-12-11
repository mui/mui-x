'use client';
import {
  SchedulerDraggable,
  useDraggableEvent,
  computeElementPositionInCollection,
  timestampToTimelineAxisOffsetMs,
  getEventLinkProps,
} from '@mui/x-scheduler-internals/internals';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import type { BaseUIComponentProps, NonNativeButtonProps } from '@base-ui/react/internals/types';
import { useButton } from '@base-ui/react/internals/use-button';
import { useRenderElement } from '@base-ui/react/internals/useRenderElement';
import type { SchedulerResourceId } from '@mui/x-scheduler-internals/models';
import type {
  SchedulerAxisEventDragData,
  useElementPositionInCollection,
} from '@mui/x-scheduler-internals/internals';
import { useEventTimelinePremiumStoreContext } from '../../use-event-timeline-premium-store-context';
import { useTimelineGridEventRowContext } from '../event-row/TimelineGridEventRowContext';
import { TimelineGridEventCssVars } from './TimelineGridEventCssVars';
import { TimelineGridEventContext } from './TimelineGridEventContext';
import { eventTimelinePremiumPresetSelectors } from '../../event-timeline-premium-selectors';
import { TimelineGridEventDataAttributes } from './TimelineGridEventDataAttributes';
import type { EventDependencyDropTarget } from './EventDependencyDropTarget';
import { schedulerTimelineEventMoveKind } from '../../internals/utils/schedulerTimelineDrag';

const useIsNotEventDropTarget = (_occurrenceKey: string, _resourceId: SchedulerResourceId) => false;

function NoEventDropTarget(props: EventDependencyDropTarget.Props) {
  return props.render;
}

const extraStateAttributesMapping = {
  startingBeforeEdge: (value: boolean) =>
    value ? { [TimelineGridEventDataAttributes.startingBeforeEdge]: '' } : null,
  endingAfterEdge: (value: boolean) =>
    value ? { [TimelineGridEventDataAttributes.endingAfterEdge]: '' } : null,
  dependencyDropTarget: (value: boolean) =>
    value ? { [TimelineGridEventDataAttributes.dependencyDropTarget]: '' } : null,
};

export const TimelineGridEvent = React.forwardRef(function TimelineGridEvent(
  componentProps: TimelineGridEvent.Props,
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
    isDraggable,
    elementPosition: elementPositionProp,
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
  const store = useEventTimelinePremiumStoreContext();
  const {
    resourceId: rowResourceId,
    hasFocus: rowHasFocus,
    getCursorPositionInElementMs,
  } = useTimelineGridEventRowContext();

  // Ref hooks
  const ref = React.useRef<HTMLDivElement>(null);

  // Selector hooks
  const config = useStore(store, eventTimelinePremiumPresetSelectors.config);

  // The feature is frozen at store construction, so the hook and the component are the same on
  // every render.
  const dependenciesFeature = store.state.dependenciesFeature;
  const useIsEventDropTarget =
    // eslint-disable-next-line react-compiler/react-compiler
    dependenciesFeature?.useIsEventDropTarget ?? useIsNotEventDropTarget;
  const EventDropTarget = dependenciesFeature?.EventDropTarget ?? NoEventDropTarget;
  // eslint-disable-next-line react-compiler/react-compiler
  const dependencyDropTarget = useIsEventDropTarget(occurrenceKey, rowResourceId);

  // Feature hooks
  const elementPosition = React.useMemo(
    () =>
      elementPositionProp ??
      computeElementPositionInCollection({
        start,
        end,
        collection: config,
        durationMs: config.durationMs,
      }),
    [config, elementPositionProp, end, start],
  );
  const { position, duration, startingBeforeEdge, endingAfterEdge } = elementPosition;

  const { state, draggableProps, contextValue } = useDraggableEvent({
    kind: schedulerTimelineEventMoveKind,
    start,
    end,
    occurrenceKey,
    eventId,
    isDraggable,
    renderDragPreview,
    getExtraDragData: (input) => {
      // Measured on the axis so it stays consistent with the cursor offsets when a
      // trimmed hour window compresses the days.
      const offsetBeforeRowStart = Math.max(
        -timestampToTimelineAxisOffsetMs(config, start.epochMilliseconds),
        0,
      );
      const offsetInsideRow = getCursorPositionInElementMs({ input, elementRef: ref });
      return {
        initialCursorPositionInEventMs: offsetBeforeRowStart + offsetInsideRow,
        sourceResourceId: rowResourceId,
      };
    },
    position: elementPosition,
  });

  const tabIndex = rowHasFocus ? 0 : -1;
  const { getButtonProps, buttonRef } = useButton({
    disabled: !isInteractive,
    native: nativeButton && !isLink,
    tabIndex,
  });

  const mergedState = {
    ...state,
    startingBeforeEdge,
    endingAfterEdge,
    dependencyDropTarget,
    link: isLink,
  };

  const element = useRenderElement(isLink ? 'a' : 'div', componentProps, {
    state: mergedState,
    ref: [forwardedRef, ref, buttonRef],
    props: [
      elementProps,
      {
        style: {
          [TimelineGridEventCssVars.xPosition]: `${position * 100}%`,
          [TimelineGridEventCssVars.width]: `${duration * 100}%`,
        } as React.CSSProperties,
      },
      { [TimelineGridEventDataAttributes.occurrenceKey]: occurrenceKey } as Record<string, string>,
      // A link keeps the native link behavior, so it only needs the roving `tabIndex`.
      isLink ? getEventLinkProps(href, tabIndex) : getButtonProps,
    ],
    stateAttributesMapping: extraStateAttributesMapping,
  });

  return (
    <TimelineGridEventContext.Provider value={contextValue}>
      <EventDropTarget
        eventId={eventId}
        occurrenceKey={occurrenceKey}
        resourceId={rowResourceId}
        render={<SchedulerDraggable {...draggableProps} render={element} />}
      />
    </TimelineGridEventContext.Provider>
  );
});

export namespace TimelineGridEvent {
  export interface State extends useDraggableEvent.State {
    startingBeforeEdge: boolean;
    endingAfterEdge: boolean;
    dependencyDropTarget: boolean;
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
    elementPosition?: useElementPositionInCollection.ReturnValue;
    /**
     * The URL the event links to.
     * When provided, the event renders as a link instead of a button.
     * A custom `render` element must be an `<a>`.
     */
    href?: string;
  }

  export interface DragData extends SchedulerAxisEventDragData {
    /**
     * The id of the resource row the occurrence was dragged from.
     */
    sourceResourceId: SchedulerResourceId;
  }
}
