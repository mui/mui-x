'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import type { BaseUIComponentProps } from '@base-ui/react/internals/types';
import { useRenderElement } from '@base-ui/react/internals/useRenderElement';
import { schedulerEventSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { useEventOccurrencesWithTimelinePosition } from '@mui/x-scheduler-internals/use-event-occurrences-with-timeline-position';
import {
  addDuration,
  floorToWallClockMinutes,
  getAllDayDurationBounds,
  useEventCreation,
  useEventCreationContextMenu,
  useKeyboardEventCreation,
  timelineAxisOffsetToTimestamp,
} from '@mui/x-scheduler-internals/internals';
import type { GetCreationPlaceholderParams } from '@mui/x-scheduler-internals/internals';
import { EVENT_CREATION_PRECISION_MINUTE } from '@mui/x-scheduler-internals/constants';
import type {
  SchedulerEventCreationConfig,
  SchedulerResourceId,
} from '@mui/x-scheduler-internals/models';
import { TimelineGridEventRowContext } from './TimelineGridEventRowContext';
import { useEventRowDropTarget } from './useEventRowDropTarget';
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
  const { getCursorPositionInElementMs, ref: dropTargetRef } = useEventRowDropTarget({
    resourceId,
    addPropertiesToDroppedEvent,
  });

  const createsTimedEvents = config.timeResolution === 'hour';
  const getCreationBounds = (
    creationStart: number,
    { duration, durationUnit }: SchedulerEventCreationConfig,
    timezone: string,
  ) =>
    createsTimedEvents
      ? {
          start: creationStart,
          end: addDuration(creationStart, duration, durationUnit, timezone),
          allDay: false,
        }
      : {
          ...getAllDayDurationBounds(creationStart, duration, durationUnit, timezone),
          allDay: true,
        };

  const getPointerTarget = ({ event, creationConfig, timezone }: GetCreationPlaceholderParams) => {
    const offsetMs = getCursorPositionInElementMs({
      input: { clientX: event.clientX },
      elementRef: dropTargetRef,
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
      // A day preset rounds new events to midnight, but a timed paste keeps the cursor time.
      pasteStart: startTimestamp,
      fields: {
        surfaceType: 'timeline' as const,
        ...getCreationBounds(startTimestamp, creationConfig, timezone),
        resourceId,
        lockSurfaceType: true,
      },
    };
  };

  const targetCreationConfig = useStore(
    store,
    schedulerEventSelectors.creationConfigForTarget,
    !createsTimedEvents,
    resourceId,
  );
  const eventCreationProps = useEventCreation(
    targetCreationConfig,
    (params) => getPointerTarget(params).fields,
  );

  const getKeyboardPlaceholderFields = ({
    creationConfig,
    timezone,
  }: Omit<GetCreationPlaceholderParams, 'event'>) => {
    // Start at the first visible hour: with a trimmed window an event created at
    // midnight would be hidden. Offset 0 resolves it as a wall-clock hour, which
    // `addMinutes` from midnight would miss on a DST day.
    const creationStart = timelineAxisOffsetToTimestamp(config, 0);
    return {
      surfaceType: 'timeline' as const,
      ...getCreationBounds(creationStart, creationConfig, timezone),
      resourceId,
      lockSurfaceType: true,
    };
  };

  const triggerKeyboardCreation = useKeyboardEventCreation(
    targetCreationConfig,
    getKeyboardPlaceholderFields,
  );
  const contextMenuProps = useEventCreationContextMenu({
    creationConfig: targetCreationConfig,
    getPointerTarget,
    getKeyboardPlaceholder: getKeyboardPlaceholderFields,
    isTargetValid: () => eventTimelinePremiumPresetSelectors.config(store.state) === config,
  });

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
    ref: [forwardedRef, dropTargetRef, rowRef],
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
      {element}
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
    extends Omit<BaseUIComponentProps<'div', State>, 'children'>, useEventRowDropTarget.Parameters {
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
