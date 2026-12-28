import { createSelectorMemoized } from '@base-ui/utils/store';
import type {
  SchedulerEvent,
  SchedulerEventId,
  SchedulerEventSide,
  SchedulerResource,
  SchedulerResourceId,
} from '../models';
import type { SchedulerState as State } from '../internals/utils/SchedulerStore/SchedulerStore.types';
import { resolveResourceProperty } from './schedulerResourceSelectors';
import { DEFAULT_EVENT_CREATION_CONFIG } from '../constants';
import { getPrimaryResourceId, isPropertyMissingSetter } from '../internals/utils/event-utils';
import { resolveDuration } from '../internals/utils/duration-utils';
import type { SchedulerDuration } from '../internals/utils/duration-utils';
import { createEventRangeIndex } from '../internals/utils/event-range-index';

/**
 * Scans the events in order and returns whether the first one with a defined `resource`
 * carries an array (multi-resource) or a string (single-resource). `undefined` when no
 * event in the data has a resource at all, letting the caller fall back to "multiple".
 */
function inferCanHaveMultipleResourcesFromEvents(
  eventIdList: State['eventIdList'],
  processedEventLookup: State['processedEventLookup'],
): boolean | undefined {
  for (const id of eventIdList) {
    const resource = processedEventLookup.get(id)?.resource;
    if (Array.isArray(resource)) {
      return true;
    }
    if (resource != null) {
      return false;
    }
  }
  return undefined;
}

/**
 * The id an event has now, for one that can be the temporary id it was created with. For example a
 * drag can start before the data source replaces the id, and end after it.
 */
const currentIdSelector = (state: State, eventId: SchedulerEventId): SchedulerEventId => {
  if (state.eventCreationIds.size === 0 || state.processedEventLookup.has(eventId)) {
    return eventId;
  }
  for (const [currentId, creationId] of state.eventCreationIds) {
    if (creationId === eventId) {
      return currentId;
    }
  }
  return eventId;
};

const processedEventSelector = (state: State, eventId: SchedulerEventId | null | undefined) =>
  eventId == null ? null : state.processedEventLookup.get(currentIdSelector(state, eventId));

const processedEventListSelector = createSelectorMemoized(
  (state: State) => state.eventIdList,
  (state: State) => state.processedEventLookup,
  (eventIds, processedEventLookup) => eventIds.map((id) => processedEventLookup.get(id)!),
);

const isEventReadOnlySelector = (state: State, eventId: SchedulerEventId) => {
  const processedEvent = processedEventSelector(state, eventId);
  if (!processedEvent) {
    return false;
  }
  if (state.isDataSourceReadOnly) {
    return true;
  }

  return resolveEventProperty({
    state,
    resourceId: getPrimaryResourceId(processedEvent.resource),
    valueInEvent: processedEvent.modelInBuiltInFormat?.readOnly,
    getValueInResource: (r) => r.areEventsReadOnly,
    valueInState: state.readOnly ?? false,
  });
};

/**
 * Whether `eventModelStructure` can write both `start` and `end` back to the model. A date
 * declared with a getter but no setter is unrepresentable in the consumer's model — independent
 * of any particular event, so it also gates creating a brand new one.
 */
const canWriteEventDatesSelector = (eventModelStructure: State['eventModelStructure']) =>
  !isPropertyMissingSetter(eventModelStructure, 'start') &&
  !isPropertyMissingSetter(eventModelStructure, 'end');

/**
 * Whether an event's dates can be moved: the event, its resources and the scheduler are all
 * editable, and `eventModelStructure` can write both `start` and `end` back to the model.
 * All-or-nothing because a drag commits both dates together (`{ id, start, end }`) — used by
 * `isDraggable`. A resize, which only touches one side, uses the per-property check on
 * `isResizable` instead; a paste re-derives the same all-or-nothing rule inline, since it also
 * needs the event's own `readOnly` folded in only when the paste actually moves a date.
 */
const canMoveDatesSelector = (state: State, eventId: SchedulerEventId) =>
  !isEventReadOnlySelector(state, eventId) && canWriteEventDatesSelector(state.eventModelStructure);

export const schedulerEventSelectors = {
  creationConfig: createSelectorMemoized(
    (state: State) => state.readOnly,
    (state: State) => state.eventCreation,
    // Keyed on the boolean it derives, not the `eventModelStructure` reference: an inline prop is
    // a new object every render, which would otherwise invalidate the memo on every render.
    (state: State) => canWriteEventDatesSelector(state.eventModelStructure),
    (isSchedulerReadOnly, creationConfig, canWriteEventDates) => {
      if (isSchedulerReadOnly) {
        return false;
      }
      // Unlike an update, a creation has no old date to fall back to, so it's refused entirely.
      if (!canWriteEventDates) {
        return false;
      }
      if (creationConfig === false) {
        return false;
      }
      if (creationConfig === true) {
        return DEFAULT_EVENT_CREATION_CONFIG;
      }
      const { duration, durationUnit } = resolveDuration(
        creationConfig,
        DEFAULT_EVENT_CREATION_CONFIG,
      );
      return { ...DEFAULT_EVENT_CREATION_CONFIG, ...creationConfig, duration, durationUnit };
    },
  ),
  /**
   * Gets the default duration for newly created events.
   * This can be used when you need the value even on a read-only calendar.
   */
  defaultEventDuration: (state: State): SchedulerDuration => {
    const { duration, durationUnit } = resolveDuration(
      typeof state.eventCreation === 'boolean' ? undefined : state.eventCreation,
      DEFAULT_EVENT_CREATION_CONFIG,
    );
    return { duration, durationUnit };
  },
  /**
   * Whether an occurrence whose own `resource` carries no shape (`null`/`undefined`) should
   * be edited/created as multi-resource. Reads `eventCreation.canHaveMultipleResources`
   * directly off the raw prop — not through `creationConfig` — so it still resolves when
   * creation is disabled (`eventCreation={false}` or a read-only scheduler), since editing
   * needs it too. Falls back to inferring from the `events` data when the prop isn't set.
   */
  canHaveMultipleResources: createSelectorMemoized(
    (state: State) => state.eventCreation,
    (state: State) => state.eventIdList,
    (state: State) => state.processedEventLookup,
    (eventCreation, eventIdList, processedEventLookup) => {
      const configured =
        typeof eventCreation === 'boolean' ? undefined : eventCreation?.canHaveMultipleResources;
      if (configured != null) {
        return configured;
      }

      return inferCanHaveMultipleResourcesFromEvents(eventIdList, processedEventLookup) ?? true;
    },
  ),
  processedEvent: processedEventSelector,
  processedEventRequired: (state: State, eventId: SchedulerEventId) => {
    const event = processedEventSelector(state, eventId);
    if (!event) {
      throw new Error(
        `Scheduler: Event with id="${eventId}" was not found. ` +
          'The requested event does not exist in the scheduler state. ' +
          'Verify the event id is correct and the event has been added.',
      );
    }

    return event;
  },
  canMoveDates: canMoveDatesSelector,
  canWriteEventProperty: (state: State, property: keyof SchedulerEvent) =>
    !isPropertyMissingSetter(state.eventModelStructure, property),
  isReadOnly: isEventReadOnlySelector,
  currentId: currentIdSelector,
  creationIds: (state: State) => state.eventCreationIds,
  /** Whether the event has a change the data source did not confirm yet. */
  isPending: (state: State, eventId: SchedulerEventId) => state.pendingEventIds.has(eventId),
  /** Used by writers where no event exists yet (a creation), or that write the whole model into a new one (a copy). */
  canWriteEventDates: (state: State) => canWriteEventDatesSelector(state.eventModelStructure),
  /** A creation must be able to store the all-day flag and row imposed by its target. */
  creationConfigForTarget: (
    state: State,
    allDay: boolean,
    resourceId: SchedulerResourceId | null,
  ) => {
    if (
      (allDay && isPropertyMissingSetter(state.eventModelStructure, 'allDay')) ||
      (resourceId != null && isPropertyMissingSetter(state.eventModelStructure, 'resource'))
    ) {
      return false;
    }
    return schedulerEventSelectors.creationConfig(state);
  },
  /**
   * The dates `eventModelStructure` declares with a getter but no setter, so they can't be
   * written back to the model. The scheduling plugin refuses a cascade carrying one, and every
   * refusal names them in its dev warning (`datesNotWritableReason`).
   */
  unwritableDates: (state: State): SchedulerEventSide[] =>
    (['start', 'end'] as const).filter((property) =>
      isPropertyMissingSetter(state.eventModelStructure, property),
    ),
  /**
   * Resolves an event's color. `resourceId` picks which resource's `eventColor` counts when the
   * event itself has none — pass the row's resource id on a resource-row surface (the Event
   * Timeline) so the same multi-resource event can render a different color per row instead of
   * always taking its primary resource's color. Pass `undefined` to fall back to the event's
   * primary resource, which is the only sensible choice on a surface with no row identity (the
   * Event Calendar). The argument can't be optional: the selector's memoization keys off
   * `Function.length`, which requires every parameter to be explicitly passed.
   */
  color: (
    state: State,
    eventId: SchedulerEventId,
    resourceId: SchedulerResourceId | null | undefined,
  ) => {
    const event = processedEventSelector(state, eventId);
    if (!event) {
      return state.eventColor;
    }

    return resolveEventProperty({
      state,
      resourceId: resourceId === undefined ? getPrimaryResourceId(event.resource) : resourceId,
      valueInEvent: event.color,
      getValueInResource: (r) => r.eventColor,
      valueInState: state.eventColor,
    });
  },
  isPropertyReadOnly: createSelectorMemoized(
    isEventReadOnlySelector,
    (state: State) => state.eventModelStructure,
    (isEventReadOnly, eventModelStructure, _eventId: SchedulerEventId) => {
      if (isEventReadOnly) {
        return () => true;
      }

      return (property: keyof SchedulerEvent) =>
        isPropertyMissingSetter(eventModelStructure, property);
    },
  ),
  processedEventRangeIndex: createSelectorMemoized(
    processedEventListSelector,
    (state: State) => state.recurringEventsPlugin,
    (events, recurringEventsPlugin) => createEventRangeIndex(events, recurringEventsPlugin != null),
  ),
  idList: (state: State) => state.eventIdList,
  modelList: (state: State) => state.eventModelList,
  modelLookup: (state: State) => state.eventModelLookup,
  /**
   * Returns the event as it was provided, or `null` if no event has this id.
   */
  model: (state: State, eventId: SchedulerEventId) => state.eventModelLookup.get(eventId) ?? null,
  processedEventLookup: (state: State) => state.processedEventLookup,
  // Dragging in creates an event, so the scheduler's readOnly prop always applies.
  // Dragging out moves an existing event whose own permissions were checked by isDraggable.
  canDragEventsFromTheOutside: (state: State) =>
    state.canDragEventsFromTheOutside && !state.readOnly,
  canDropEventsToTheOutside: (state: State) => state.canDropEventsToTheOutside,
  isDraggable: (state: State, eventId: SchedulerEventId) => {
    if (!canMoveDatesSelector(state, eventId)) {
      return false;
    }

    const processedEvent = processedEventSelector(state, eventId);
    if (!processedEvent) {
      return false;
    }

    return resolveEventProperty({
      state,
      resourceId: getPrimaryResourceId(processedEvent.resource),
      valueInEvent: processedEvent.draggable,
      getValueInResource: (r) => r.areEventsDraggable,
      valueInState: state.areEventsDraggable,
    });
  },
  /**
   * Whether the UI can offer Delete for this event. Confirmation checks the event again.
   */
  isDeletable: (state: State, eventId: SchedulerEventId) =>
    state.eventDeletion !== false &&
    processedEventSelector(state, eventId) != null &&
    !isEventReadOnlySelector(state, eventId),
  isResizable: (state: State, eventId: SchedulerEventId, side: SchedulerEventSide) => {
    if (isEventReadOnlySelector(state, eventId)) {
      return false;
    }

    // Per-side, unlike a drag: only the handle for an unwritable side is disabled, so a
    // getter-only `start` blocks the "start" handle but leaves a writable "end" resizable.
    if (isPropertyMissingSetter(state.eventModelStructure, side)) {
      return false;
    }

    const processedEvent = processedEventSelector(state, eventId);
    if (!processedEvent) {
      return false;
    }

    return resolveEventProperty({
      state,
      resourceId: getPrimaryResourceId(processedEvent.resource),
      valueInEvent: getIsResizableFromProperty(processedEvent.resizable, side) ?? undefined,
      getValueInResource: (r) =>
        getIsResizableFromProperty(r.areEventsResizable, side) ?? undefined,
      valueInState: getIsResizableFromProperty(state.areEventsResizable, side) ?? false,
    });
  },
  isRecurring: (state: State, eventId: SchedulerEventId) =>
    state.recurringEventsPlugin != null && Boolean(processedEventSelector(state, eventId)?.rrule),
};

function getIsResizableFromProperty(
  propertyValue: boolean | SchedulerEventSide | undefined,
  side: SchedulerEventSide,
): boolean | null {
  if (propertyValue === undefined) {
    return null;
  }

  if (propertyValue === true) {
    return true;
  }

  if (propertyValue === false) {
    return false;
  }

  if (propertyValue === side) {
    return true;
  }

  // If the property is a specific side (e.g., 'start' or 'end') but doesn't match the current side,
  // return false because the property explicitly restricts resizing to a specific side.
  return false;
}

/**
 * Resolves an event property by checking (in order of priority):
 * 1. The event itself (`valueInEvent`)
 * 2. The resource hierarchy, child → parent → … (`getValueInResource`)
 * 3. The component-level state (`valueInState`)
 */
function resolveEventProperty<T>(parameters: {
  state: State;
  resourceId: string | null | undefined;
  valueInEvent: T | undefined;
  getValueInResource: (resource: SchedulerResource) => T | undefined;
  valueInState: T;
}): T {
  const { state, resourceId, valueInEvent, getValueInResource, valueInState } = parameters;
  if (valueInEvent !== undefined) {
    return valueInEvent;
  }

  return resolveResourceProperty(state, resourceId, getValueInResource, valueInState);
}
