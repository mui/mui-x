'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useStore } from '@base-ui/utils/store';
import type { BaseUIComponentProps } from '@base-ui/react/internals/types';
import { useRenderElement } from '@base-ui/react/internals/useRenderElement';
import { useDirection } from '@base-ui/react/direction-provider';
import { useEventOccurrencesWithTimelinePosition } from '@mui/x-scheduler-internals/use-event-occurrences-with-timeline-position';
import {
  floorToWallClockMinutes,
  useEventCreation,
  useEventCreationContextMenu,
  useKeyboardEventCreation,
  timelineAxisOffsetToTimestamp,
} from '@mui/x-scheduler-internals/internals';
import type { GetCreationPlaceholderParams } from '@mui/x-scheduler-internals/internals';
import { EVENT_CREATION_PRECISION_MINUTE } from '@mui/x-scheduler-internals/constants';
import type { SchedulerResourceId } from '@mui/x-scheduler-internals/models';
import { TimelineGridEventRowContext } from './TimelineGridEventRowContext';
import { EventRowDropTarget } from './EventRowDropTarget';
import { usePlaceholderInRow } from './usePlaceholderInRow';
import { useEventTimelinePremiumStoreContext } from '../../use-event-timeline-premium-store-context';
import {
  addTimelinePositionsToOccurrences,
  eventTimelinePremiumPresetSelectors,
  eventTimelinePremiumOccurrenceSelectors,
} from '../../event-timeline-premium-selectors';
import type { EventTimelinePremiumLayoutOccurrence } from '../../event-timeline-premium-selectors';
import { TimelineGridEventRowDataAttributes } from './TimelineGridEventRowDataAttributes';
import { useTimelineGridRowKeyboard } from '../../internals/utils/useTimelineGridRowKeyboard';

const stateAttributesMapping = {
  resourceId: (value: SchedulerResourceId) => ({
    [TimelineGridEventRowDataAttributes.resourceId]: String(value),
  }),
  creationDisabled: (value: boolean) =>
    value ? { [TimelineGridEventRowDataAttributes.creationDisabled]: '' } : null,
};

export const TimelineGridEventRow = React.forwardRef(function TimelineGridEventRow(
  componentProps: TimelineGridEventRow.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    // Rendering props
    className,
    render,
    style,
    // Internal props
    resourceId,
    addPropertiesToDroppedEvent,
    children: childrenProp,
    // Props forwarded to the DOM element
    ...elementProps
  } = componentProps;

  // Context hooks
  const store = useEventTimelinePremiumStoreContext();
  const isRtl = useDirection() === 'rtl';

  const { rowRef, hasFocus, handleKeyDown, handleFocus } = useTimelineGridRowKeyboard({
    columnType: 'events',
  });

  // Selector hooks
  const config = useStore(store, eventTimelinePremiumPresetSelectors.config);
  // Occurrences fully inside the hidden hours would render as zero-width slivers and
  // inflate the lane count, so the selector excludes them before positioning.
  const occurrences = useStore(
    store,
    eventTimelinePremiumOccurrenceSelectors.visibleResourceOccurrences,
    resourceId,
  );
  const positionByOccurrenceKey = useStore(
    store,
    eventTimelinePremiumOccurrenceSelectors.visiblePositionByOccurrenceKey,
  );

  const occurrenceLayoutWithoutTimelinePositions = useEventOccurrencesWithTimelinePosition({
    occurrences,
    maxSpan: 1,
  });
  const occurrenceLayout = React.useMemo(
    () => ({
      ...occurrenceLayoutWithoutTimelinePositions,
      occurrences: addTimelinePositionsToOccurrences({
        config,
        occurrences: occurrenceLayoutWithoutTimelinePositions.occurrences,
        positionByOccurrenceKey,
      }),
    }),
    [config, occurrenceLayoutWithoutTimelinePositions, positionByOccurrenceKey],
  );

  // Feature hooks
  const getCursorPositionInElementMs: TimelineGridEventRowContext['getCursorPositionInElementMs'] =
    useStableCallback(({ input, elementRef }) => {
      if (!rowRef.current || !elementRef.current) {
        return 0;
      }

      const clientX = input.clientX;
      const elementPosition = elementRef.current.getBoundingClientRect();
      // The time axis starts at the inline-start edge, which is the right edge in RTL.
      const offsetFromStart = isRtl
        ? elementPosition.right - clientX
        : clientX - elementPosition.left;
      const positionX = offsetFromStart / rowRef.current.offsetWidth;

      // A cursor on (or past) either edge must not map beyond the axis: the offset
      // would resolve into the day before or after the collection.
      return Math.min(Math.max(Math.round(config.durationMs * positionX), 0), config.durationMs);
    });

  const getPointerPlaceholderFields = ({
    event,
    creationConfig,
    timezone,
  }: GetCreationPlaceholderParams) => {
    const offsetMs = getCursorPositionInElementMs({
      input: { clientX: event.clientX },
      elementRef: rowRef,
    });
    // The new event starts at the cursor: cap the offset to the last slot of the axis
    // so a click on the exact end edge does not create the event on the day after
    // the collection, where it would not be rendered at all.
    const lastStartOffsetMs = config.durationMs - EVENT_CREATION_PRECISION_MINUTE * 60_000;
    const startTimestamp = floorToWallClockMinutes(
      timelineAxisOffsetToTimestamp(config, Math.min(offsetMs, lastStartOffsetMs)),
      EVENT_CREATION_PRECISION_MINUTE,
      timezone,
    );
    return {
      surfaceType: 'timeline' as const,
      start: startTimestamp,
      end: startTimestamp + creationConfig.duration * 60_000,
      resourceId,
      lockSurfaceType: true,
    };
  };

  const eventCreationProps = useEventCreation(getPointerPlaceholderFields);

  const triggerKeyboardCreation = useKeyboardEventCreation(({ creationConfig }) => {
    // Start at the first visible hour: with a trimmed window an event created at
    // midnight would be hidden. Offset 0 resolves it as a wall-clock hour, which
    // `addMinutes` from midnight would miss on a DST day.
    const creationStart = timelineAxisOffsetToTimestamp(config, 0);
    return {
      surfaceType: 'timeline' as const,
      start: creationStart,
      end: creationStart + creationConfig.duration * 60_000,
      resourceId,
      lockSurfaceType: true,
    };
  });

  const contextMenuProps = useEventCreationContextMenu(
    getPointerPlaceholderFields,
    triggerKeyboardCreation,
  );

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (handleKeyDown(event)) {
      return;
    }
    if (event.key === 'Enter' && event.target === event.currentTarget && triggerKeyboardCreation) {
      event.preventDefault();
      triggerKeyboardCreation(event.nativeEvent);
    }
  };

  const contextValue: TimelineGridEventRowContext = React.useMemo(
    () => ({ resourceId, rowRef, hasFocus, getCursorPositionInElementMs }),
    [resourceId, rowRef, hasFocus, getCursorPositionInElementMs],
  );

  const placeholder = usePlaceholderInRow({
    resourceId,
    occurrences: occurrenceLayout.occurrences,
    maxIndex: occurrenceLayout.maxIndex,
  });

  const children = React.useMemo(
    () =>
      childrenProp({
        placeholder,
        occurrences: occurrenceLayout.occurrences,
        maxIndex: occurrenceLayout.maxIndex,
      }),
    [childrenProp, placeholder, occurrenceLayout],
  );

  const state: TimelineGridEventRow.State = {
    resourceId,
    creationDisabled: !triggerKeyboardCreation,
  };

  const keyboardProps = {
    tabIndex: 0,
    onKeyDown,
    onFocus: handleFocus,
  };

  const element = useRenderElement('div', componentProps, {
    ref: [forwardedRef, rowRef],
    state,
    stateAttributesMapping,
    props: [
      elementProps,
      {
        children,
        style: {
          '--lane-count': occurrenceLayout.maxIndex,
        } as React.CSSProperties,
      },
      keyboardProps,
      eventCreationProps,
      contextMenuProps,
    ],
  });

  return (
    <TimelineGridEventRowContext.Provider value={contextValue}>
      <EventRowDropTarget
        addPropertiesToDroppedEvent={addPropertiesToDroppedEvent}
        render={element}
      />
    </TimelineGridEventRowContext.Provider>
  );
});

export namespace TimelineGridEventRow {
  export interface State {
    /**
     * The ID of the resource for this event row.
     */
    resourceId: SchedulerResourceId;
    /**
     * Whether event creation is disabled.
     */
    creationDisabled: boolean;
  }

  export interface Props
    extends
      Omit<BaseUIComponentProps<'div', State>, 'children'>,
      Pick<EventRowDropTarget.Props, 'addPropertiesToDroppedEvent'> {
    /**
     * The id of the resource to drop the event onto.
     */
    resourceId: SchedulerResourceId;
    children: (parameters: ChildrenParameters) => React.ReactNode;
  }

  export interface ChildrenParameters extends Omit<
    useEventOccurrencesWithTimelinePosition.ReturnValue,
    'occurrences'
  > {
    occurrences: EventTimelinePremiumLayoutOccurrence[];
    placeholder: usePlaceholderInRow.ReturnValue;
  }
}
