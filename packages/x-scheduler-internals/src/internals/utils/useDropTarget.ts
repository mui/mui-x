'use client';
import * as React from 'react';
import { dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { isDeepEqual } from '@mui/x-internals/isDeepEqual';
import type {
  SchedulerEvent,
  SchedulerEventOccurrence,
  SchedulerOccurrencePlaceholder,
  SchedulerOccurrencePlaceholderExternalDrag,
  SchedulerOccurrencePlaceholderInternalDragOrResize,
  SchedulerProcessedEvent,
  EventSurfaceType,
  SchedulerEventUpdatedProperties,
  SchedulerResourceId,
} from '../../models';
import type {
  EventDropData,
  EventDropDataLookup,
} from '../../build-is-valid-drop-target/buildIsValidDropTarget';
import type { SchedulerStoreInContext } from '../../use-scheduler-store-context';
import { useSchedulerStoreContext } from '../../use-scheduler-store-context';
import {
  schedulerEventSelectors,
  schedulerOccurrencePlaceholderSelectors,
  schedulerOtherSelectors,
} from '../../scheduler-selectors';
import { isInternalDragOrResizePlaceholder } from './drag-utils';
import type { StandaloneEvent } from '../../standalone-event';
import { getResourceChange, isPropertyMissingSetter } from './event-utils';
import { getAllDayDayCount } from './date-utils';
import { snapAllDayBounds } from './plain-date-utils/date';
import { addDaysToDayStart, getStartOfDayMs } from './plain-date-utils/timeZone';
import { addDuration, getAllDayDurationBounds, resolveDuration } from './duration-utils';

/**
 * The bounds of a drop as whole days of the display timezone when its result is all-day: a move
 * keeps the days of its source from the day under its start, a resize or a creation snaps its
 * bounds. The bounds of a timed result are unchanged.
 */
function snapDropBounds(
  type: SchedulerOccurrencePlaceholder['type'],
  allDay: boolean,
  start: number,
  end: number,
  timezone: string,
  source?: Pick<SchedulerEventOccurrence, 'allDay' | 'modelInBuiltInFormat'>,
): { start: number; end: number } {
  if (!allDay) {
    return { start, end };
  }
  if (type === 'internal-drag' && source?.allDay) {
    // A move keeps the day count of an all-day source.
    const dayStart = getStartOfDayMs(start, timezone);
    return {
      start: dayStart,
      end: addDaysToDayStart(dayStart, getAllDayDayCount(source), timezone),
    };
  }
  // Otherwise, the days the bounds cover, at least one.
  return snapAllDayBounds(start, end, timezone);
}

// Not every drag source exposes `sourceResourceId` (only rows that know which
// resource they represent, e.g. the Event Timeline Premium, can report it) —
// it's declared as optional on each drag data contract, so this normalizes
// `undefined` to `null` rather than narrowing anything.
function getSourceResourceId(
  data: Exclude<EventDropData, StandaloneEvent.DragData>,
): SchedulerResourceId | null {
  return data.sourceResourceId ?? null;
}

/**
 * Whether dropping an event of the Scheduler on a target would change a property that
 * `eventModelStructure` declares without a setter. Such a drop is refused, the same way a `start`
 * or `end` without a setter disables dragging, rather than applied without that property.
 */
function changesReadOnlyProperty(
  store: SchedulerStoreInContext<any, any>,
  data: Exclude<EventDropData, StandaloneEvent.DragData>,
  resourceId: SchedulerResourceId | null,
  allDay: boolean | undefined,
): boolean {
  const changesAllDay =
    allDay !== undefined && allDay !== (data.originalOccurrence.allDay ?? false);
  const changesResource =
    resourceId != null &&
    !data.source.endsWith('ResizeHandler') &&
    resourceId !== getSourceResourceId(data);
  // `canDrop` runs on every drag update, and most drops change neither property.
  if (!changesAllDay && !changesResource) {
    return false;
  }

  const isPropertyReadOnly = schedulerEventSelectors.isPropertyReadOnly(store.state, data.eventId);
  return (
    (changesAllDay && isPropertyReadOnly('allDay')) ||
    (changesResource && isPropertyReadOnly('resource'))
  );
}

export function useDropTarget<Targets extends keyof EventDropDataLookup>(
  parameters: useDropTarget.Parameters<Targets>,
) {
  const {
    surfaceType,
    ref,
    resourceId = null,
    getEventDropData,
    isValidDropTarget,
    addPropertiesToDroppedEvent,
    isAllDayByDefault = false,
  } = parameters;

  const store = useSchedulerStoreContext();

  React.useEffect(() => {
    if (!ref.current) {
      return undefined;
    }
    const getDropProperties = (data: EventDropData) => {
      const properties = addPropertiesToDroppedEvent?.();
      // Timed multi-day events already occupy the day grid. Moving or resizing one there can
      // keep its times, even though a drop from the time grid must turn into an all-day event.
      if (
        surfaceType === 'day-grid' &&
        (data.source === 'CalendarGridDayEvent' ||
          data.source === 'CalendarGridDayEventResizeHandler') &&
        isPropertyMissingSetter(store.state.eventModelStructure, 'allDay')
      ) {
        return { ...properties, allDay: data.originalOccurrence.allDay ?? false };
      }
      return properties;
    };

    const getDataFromInside: useDropTarget.GetDataFromInside = (data, newStart, newEnd) => {
      // The source of every resize handler, on every surface, ends with `ResizeHandler`.
      const type = data.source.endsWith('ResizeHandler') ? 'internal-resize' : 'internal-drag';
      const allDay = getDropProperties(data)?.allDay ?? data.originalOccurrence.allDay ?? false;
      const { start, end } = snapDropBounds(
        type,
        allDay,
        newStart,
        newEnd,
        schedulerOtherSelectors.displayTimezone(store.state),
        data.originalOccurrence,
      );

      return {
        type,
        surfaceType,
        start,
        end,
        allDay,
        eventId: data.eventId,
        occurrenceKey: data.occurrenceKey,
        originalOccurrence: data.originalOccurrence,
        sourceResourceId: getSourceResourceId(data),
        // A resize changes one edge, even if the pointer ends over another row.
        resourceId: type === 'internal-resize' ? getSourceResourceId(data) : resourceId,
      };
    };

    const getExternalCreation = (data: StandaloneEvent.DragData) => {
      const properties = addPropertiesToDroppedEvent?.();
      const allDay = properties?.allDay ?? data.eventData.allDay ?? isAllDayByDefault;
      const config = schedulerEventSelectors.creationConfigForTarget(
        store.state,
        allDay,
        resourceId,
      );
      return config === false ? null : { config, properties, allDay };
    };

    const getDataFromOutside: useDropTarget.GetDataFromOutside = (data, start) => {
      const creation = getExternalCreation(data);
      if (!creation) {
        return undefined;
      }

      const { config, properties, allDay } = creation;
      const eventData = { ...data.eventData, ...properties };
      if (allDay) {
        eventData.allDay = true;
      }
      const timezone = schedulerOtherSelectors.displayTimezone(store.state);
      const { duration, durationUnit } = resolveDuration(eventData, config);
      // TODO: Improve the start and end time of a non all-day event dropped in the Month View.
      const bounds = allDay
        ? getAllDayDurationBounds(start, duration, durationUnit, timezone)
        : { start, end: addDuration(start, duration, durationUnit, timezone) };

      return {
        type: 'external-drag',
        surfaceType,
        start: bounds.start,
        end: bounds.end,
        eventData,
        onEventDrop: data.onEventDrop,
        resourceId,
      };
    };

    return dropTargetForElements({
      element: ref.current,
      getData: () => ({ isSchedulerDropTarget: true, surfaceType }),
      canDrop: ({ source }) => {
        if (!isValidDropTarget(source.data)) {
          return false;
        }

        const data: EventDropData = source.data;
        if (data.source === 'StandaloneEvent') {
          return (
            schedulerEventSelectors.canDragEventsFromTheOutside(store.state) &&
            getExternalCreation(data) !== null
          );
        }

        return !changesReadOnlyProperty(store, data, resourceId, getDropProperties(data)?.allDay);
      },
      onDrag: ({ source, location }) => {
        const newPlaceholder = getEventDropData({
          data: source.data,
          getDataFromInside,
          getDataFromOutside,
          input: location.current.input,
          timezone: schedulerOtherSelectors.displayTimezone(store.state),
        });
        if (newPlaceholder) {
          store.setOccurrencePlaceholder(newPlaceholder);
        }
      },
      onDrop: ({ source, location }) => {
        const data = source.data;
        if (!isValidDropTarget(data)) {
          return;
        }
        const dropData = getEventDropData({
          data,
          getDataFromInside,
          getDataFromOutside,
          input: location.current.input,
          timezone: schedulerOtherSelectors.displayTimezone(store.state),
        });

        const placeholder = dropData ?? schedulerOccurrencePlaceholderSelectors.value(store.state);

        if (isInternalDragOrResizePlaceholder(placeholder)) {
          applyInternalDragOrResizeOccurrencePlaceholder(
            store,
            placeholder,
            () => getDropProperties(data) ?? {},
          );
        } else if (placeholder?.type === 'external-drag') {
          applyExternalDragOccurrencePlaceholder(store, placeholder);
        }
      },
      onDragLeave: () => {
        const currentPlaceholder = schedulerOccurrencePlaceholderSelectors.value(store.state);
        if (currentPlaceholder?.surfaceType !== surfaceType) {
          return;
        }

        const type = currentPlaceholder.type;
        const shouldHidePlaceholder =
          type === 'external-drag' ||
          (isInternalDragOrResizePlaceholder(currentPlaceholder) &&
            schedulerEventSelectors.canDropEventsToTheOutside(store.state));

        if (shouldHidePlaceholder) {
          store.setOccurrencePlaceholder({ ...currentPlaceholder, isHidden: true });
        }
      },
    });
  }, [
    ref,
    surfaceType,
    resourceId,
    getEventDropData,
    isValidDropTarget,
    addPropertiesToDroppedEvent,
    isAllDayByDefault,
    store,
  ]);
}

export namespace useDropTarget {
  export interface Parameters<Targets extends keyof EventDropDataLookup> {
    surfaceType: EventSurfaceType;
    ref: React.RefObject<HTMLDivElement | null>;
    isValidDropTarget: (data: any) => data is EventDropDataLookup[Targets];
    getEventDropData: GetEventDropData;
    /**
     * Add properties to the event dropped in the element before storing it in the store.
     */
    addPropertiesToDroppedEvent?: () => Partial<SchedulerEvent>;
    /**
     * Whether an event dropped from outside is all-day when its data does not say.
     * @default false
     */
    isAllDayByDefault?: boolean;
    /**
     * The id of the resource onto which to drop the event.
     * If omitted or null, the event keeps its resource.
     */
    resourceId?: SchedulerResourceId | null;
  }

  /**
   * Builds the placeholder of an event moved or resized inside the Scheduler.
   * `newStart` and `newEnd` are timestamps in milliseconds.
   */
  export type GetDataFromInside = (
    data: Exclude<EventDropData, StandaloneEvent.DragData>,
    newStart: number,
    newEnd: number,
  ) => SchedulerOccurrencePlaceholderInternalDragOrResize;

  /**
   * Builds the placeholder of an event dragged from outside the Scheduler.
   * `start` is a timestamp in milliseconds.
   */
  export type GetDataFromOutside = (
    data: StandaloneEvent.DragData,
    start: number,
  ) => SchedulerOccurrencePlaceholderExternalDrag | undefined;

  export type GetEventDropData = (parameters: {
    data: any;
    input: { clientX: number; clientY: number };
    getDataFromInside: GetDataFromInside;
    getDataFromOutside: GetDataFromOutside;
    /**
     * The display timezone, in which the dates of the drop are read.
     */
    timezone: string;
  }) => SchedulerOccurrencePlaceholder | undefined;
}

/**
 * Whether the event changed since `occurrence`, the occurrence a drag or a resize started from,
 * was read. The values are compared: loading the events again creates new objects.
 */
function hasOccurrenceChanged(
  store: SchedulerStoreInContext<any, any>,
  liveEvent: SchedulerProcessedEvent,
  occurrence: SchedulerEventOccurrence,
): boolean {
  if (
    (liveEvent.allDay ?? false) !== (occurrence.allDay ?? false) ||
    !isDeepEqual(liveEvent.resource ?? null, occurrence.resource ?? null)
  ) {
    return true;
  }

  const start = occurrence.start.epochMilliseconds;
  const end = occurrence.end.epochMilliseconds;
  const { recurringEventsPlugin } = store.state;
  if (!liveEvent.rrule || recurringEventsPlugin == null) {
    return liveEvent.start.epochMilliseconds !== start || liveEvent.end.epochMilliseconds !== end;
  }

  // The rule, and the timezone it is read in.
  if (
    liveEvent.timezone !== occurrence.timezone ||
    !recurringEventsPlugin.isSameRRule(liveEvent.rrule, occurrence.rrule)
  ) {
    return true;
  }
  // The dates of an occurrence are its own: the series must still have an occurrence with them.
  return !recurringEventsPlugin
    .getOccurrencesForVisibleDays(
      liveEvent,
      start,
      start,
      schedulerOtherSelectors.displayTimezone(store.state),
    )
    .some((item) => item.start.epochMilliseconds === start && item.end.epochMilliseconds === end);
}

/**
 * Applies the data from the placeholder occurrence to the event it represents.
 */
export function applyInternalDragOrResizeOccurrencePlaceholder(
  store: SchedulerStoreInContext<any, any>,
  placeholder: SchedulerOccurrencePlaceholderInternalDragOrResize,
  addPropertiesToDroppedEvent?: () => Partial<SchedulerEvent>,
): void {
  // TODO: Try to do a single state update.
  store.setOccurrencePlaceholder(null);

  const { eventId, originalOccurrence } = placeholder;

  // The event can be deleted during the drag, for example by another user, or its recurrence rule
  // added or removed: the dragged occurrence is not one of the event anymore.
  const liveEvent = schedulerEventSelectors.processedEvent(store.state, eventId);
  if (liveEvent == null || Boolean(liveEvent.rrule) !== Boolean(originalOccurrence.rrule)) {
    store.pushUserFacingError({ code: 'eventNotLoadedError' }, { transient: true });
    return;
  }

  // Or changed, for example when the data source rejects a pending change of the event: the drop
  // was computed from dates and resources the event does not have anymore.
  if (hasOccurrenceChanged(store, liveEvent, originalOccurrence)) {
    store.pushUserFacingError({ code: 'eventChangedWhileDraggingError' }, { transient: true });
    return;
  }

  const additionalChanges = addPropertiesToDroppedEvent?.() ?? {};
  const allDay = additionalChanges.allDay ?? originalOccurrence.allDay ?? false;
  const { start, end } = snapDropBounds(
    placeholder.type,
    allDay,
    placeholder.start,
    placeholder.end,
    schedulerOtherSelectors.displayTimezone(store.state),
    originalOccurrence,
  );

  // Only the bounds the drop moved, as displayed: an untouched bound keeps its stored value. A
  // drop that toggles all-day resends both, since the stored bounds belong to the other
  // representation.
  const allDayToggled = allDay !== (originalOccurrence.allDay ?? false);
  const changes: SchedulerEventUpdatedProperties = { id: eventId };
  if (allDayToggled || originalOccurrence.start.epochMilliseconds !== start) {
    changes.start = new Date(start);
  }
  if (allDayToggled || originalOccurrence.end.epochMilliseconds !== end) {
    changes.end = new Date(end);
  }

  if (placeholder.resourceId !== null) {
    Object.assign(
      changes,
      getResourceChange(
        originalOccurrence.resource,
        placeholder.sourceResourceId,
        placeholder.resourceId,
      ),
    );
  }

  Object.assign(changes, additionalChanges);

  const hasChanged = Object.entries(changes).some(([key, value]) => {
    if (key === 'id') {
      return false;
    }
    if (key === 'start' || key === 'end') {
      return true;
    }
    return originalOccurrence[key as keyof typeof originalOccurrence] !== value;
  });

  if (!hasChanged) {
    return;
  }

  if (originalOccurrence.rrule) {
    store.updateRecurringEvent({
      occurrence: originalOccurrence,
      changes,
    });
    // Editing surface is refreshed (or disarmed) in `selectRecurringEventScope` once the user
    // confirms a scope.
    return;
  }

  const result = store.updateEvent(changes);
  if (!result.applied) {
    // The drop has no other surface for the rejection.
    store.pushUserFacingError(result.rejection, { transient: true });
    return;
  }

  // Sync the editing surface (if this occurrence is being edited) with the committed times:
  // the scheduling plugin can clamp the drop.
  // Only the committed bounds: an untouched one keeps its stored value on the occurrence.
  if (schedulerOtherSelectors.isEditedOccurrence(store.state, placeholder.occurrenceKey)) {
    const { start, end, allDay } = result.changes;
    store.setEditingOccurrenceTimes({ start, end, allDay });
  }
}

/**
 * Creates the event an external drag dropped in the Scheduler.
 */
export function applyExternalDragOccurrencePlaceholder(
  store: SchedulerStoreInContext<any, any>,
  placeholder: SchedulerOccurrencePlaceholderExternalDrag,
) {
  const allDay = placeholder.eventData.allDay ?? false;
  const { start, end } = snapDropBounds(
    'external-drag',
    allDay,
    placeholder.start,
    placeholder.end,
    schedulerOtherSelectors.displayTimezone(store.state),
  );
  const { duration, durationUnit, ...eventData } = placeholder.eventData;
  const event = {
    start: new Date(start),
    end: new Date(end),
    ...eventData,
  };

  // If `undefined`, we want to set the event resource to `undefined` (no resource).
  // If `null`, we want to keep the original event resource.
  if (placeholder.resourceId !== null) {
    event.resource = placeholder.resourceId;
  }

  store.setOccurrencePlaceholder(null);
  if (store.createEvent(event) !== undefined) {
    placeholder.onEventDrop?.();
  }
}
