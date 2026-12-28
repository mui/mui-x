import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { errorOnce, warnOnce } from '@mui/x-internals/warning';
import { generateUniqueId } from '../generateUniqueId';
import type {
  SchedulerProcessedEvent,
  SchedulerEventId,
  SchedulerResource,
  SchedulerResourceId,
  SchedulerEventModelStructure,
  SchedulerResourceModelStructure,
  SchedulerEvent,
  SchedulerEventCreationProperties,
  SchedulerEventUpdatedProperties,
} from '../../../models';
import { processEvent } from '../../../process-event';
import type { SchedulerParameters, SchedulerState } from './SchedulerStore.types';
import type { SchedulerRecurringEventsPluginInterface } from '../../plugins/SchedulerRecurringEventsPlugin.types';
import { allDayBoundToEventString, getUntilReferenceString } from '../date-utils';
import { getEventPropertyStructure } from '../event-utils';
import { stringifyEventDateChanges } from '../event-date-changes';
import { schedulerEventSelectors } from '../../../scheduler-selectors/schedulerEventSelectors';

/**
 * Names the `eventModelStructure` date(s) — `start`, `end`, or both — that have a getter but no
 * setter, so every writer that refuses a whole event (a creation, a move, a paste, or a
 * dependency push) because of it can point at the specific property instead of a generic
 * "start and / or end".
 */
export function datesNotWritableReason(state: SchedulerState): string {
  const properties = schedulerEventSelectors.unwritableDates(state);
  const names = properties.map((property) => `\`${property}\``).join(' and ');
  const pronoun = properties.length > 1 ? 'they' : 'it';
  return `\`eventModelStructure\` declares ${names} with a getter but no setter, so ${pronoun} cannot be written back to your event model. Add a \`setter\` to make ${pronoun === 'it' ? 'it' : 'them'} editable.`;
}

/**
 * Resolves `shouldEventRequireResource` and warns when it is enabled without any resource.
 */
export function getShouldEventRequireResource(
  parameters: SchedulerParameters<any, any>,
  defaultValue: boolean,
): boolean {
  const shouldEventRequireResource = parameters.shouldEventRequireResource ?? defaultValue;
  if (
    shouldEventRequireResource &&
    (parameters.resources == null || parameters.resources.length === 0)
  ) {
    warnOnce(
      [
        'MUI X Scheduler: `shouldEventRequireResource` is `true` but no resources are configured.',
        'Users will not be able to select a resource, and events cannot be saved from the event dialog.',
        'Either provide at least one resource, or set `shouldEventRequireResource={false}`.',
      ].join('\n'),
    );
  }
  return shouldEventRequireResource;
}

const EVENT_PROPERTIES_LOOKUP: { [P in keyof SchedulerEvent]-?: true } = {
  id: true,
  title: true,
  description: true,
  start: true,
  end: true,
  resource: true,
  rrule: true,
  allDay: true,
  readOnly: true,
  extractedFromId: true,
  exDates: true,
  color: true,
  draggable: true,
  resizable: true,
  className: true,
  timezone: true,
  href: true,
};

const EVENT_PROPERTIES = Object.keys(EVENT_PROPERTIES_LOOKUP) as (keyof SchedulerEvent)[];

/**
 * Whether the key is one of the built-in `SchedulerEvent` properties.
 */
export function isBuiltInEventProperty(key: string): boolean {
  return EVENT_PROPERTIES_LOOKUP.hasOwnProperty(key);
}

// Custom model keys are arbitrary consumer strings: a plain assignment of a key
// like `__proto__` would hit the legacy prototype setter instead of creating an
// own property.
function setOwnProperty(target: object, key: string, value: unknown) {
  Object.defineProperty(target, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/**
 * Returns the properties of an event model that are not part of the built-in `SchedulerEvent` shape.
 */
export function getCustomEventProperties<TEvent extends object>(model: TEvent): Partial<TEvent> {
  const customProperties: Record<string, unknown> = {};
  for (const key in model) {
    // `call` form: a custom event property named `hasOwnProperty` would shadow the method.
    if (
      Object.prototype.hasOwnProperty.call(model, key) &&
      !EVENT_PROPERTIES_LOOKUP.hasOwnProperty(key)
    ) {
      setOwnProperty(customProperties, key, model[key as keyof TEvent]);
    }
  }
  return customProperties as Partial<TEvent>;
}

const RESOURCE_PROPERTIES_LOOKUP: { [P in keyof SchedulerResource]-?: true } = {
  id: true,
  title: true,
  eventColor: true,
  children: true,
  areEventsDraggable: true,
  areEventsResizable: true,
  areEventsReadOnly: true,
};

const RESOURCE_PROPERTIES = Object.keys(RESOURCE_PROPERTIES_LOOKUP) as (keyof SchedulerResource)[];

/**
 * Converts an event model to a processed event using the provided model structure.
 * Returns `null` when the event cannot be processed.
 */
export function getProcessedEventFromModel<TEvent extends object>(
  model: TEvent,
  eventModelStructure: SchedulerEventModelStructure<TEvent> | undefined,
  displayTimezone: string,
  recurringEventsPlugin: SchedulerRecurringEventsPluginInterface | null = null,
): SchedulerProcessedEvent | null {
  // 1. Convert the model to a default event model
  const modelInDefaultFormat = {} as SchedulerEvent;

  for (const key of EVENT_PROPERTIES) {
    const getter = eventModelStructure?.[key]?.getter;

    // @ts-expect-error Each property getter returns its corresponding property type, but the key is a union.
    modelInDefaultFormat[key] = getter ? getter(model) : model[key];
  }

  if (!checkSchedulerEventIdIsValid(modelInDefaultFormat.id, model)) {
    return null;
  }

  // 2. Convert the default event model to a processed event
  return processEvent(modelInDefaultFormat, displayTimezone, recurringEventsPlugin);
}

/**
 * Whether the recurrence rule of the event is not valid: its model has one that could not be read.
 * Such a rule is written back as it is.
 */
export function hasInvalidRRule(
  event: SchedulerProcessedEvent,
  recurringEventsPlugin: SchedulerRecurringEventsPluginInterface | null,
): boolean {
  return recurringEventsPlugin != null && !!event.modelInBuiltInFormat.rrule && event.rrule == null;
}

/**
 * Updates an event model based on the provided changes and model structure.
 * Converts the `Date` objects to strings before applying them to the user's model, because
 * `SchedulerEvent` date fields are strings, with `stringifyEventDateChanges()`.
 * With `keepsRRule`, the rule of the event is not rewritten.
 */
export function getUpdatedEventModelFromChanges<TEvent extends object>(
  oldModel: TEvent,
  changes: SchedulerEventUpdatedProperties,
  eventModelStructure: SchedulerEventModelStructure<TEvent> | undefined,
  originalBuiltInModel: SchedulerEvent,
  displayTimezone: string,
  recurringEventsPlugin: SchedulerRecurringEventsPluginInterface | null,
  keepsRRule: boolean = false,
): TEvent {
  const stringified: Record<string, any> = {
    ...changes,
    ...stringifyEventDateChanges(
      changes,
      originalBuiltInModel,
      displayTimezone,
      undefined,
      keepsRRule,
    ),
  };
  if (stringified.rrule && recurringEventsPlugin != null) {
    stringified.rrule = recurringEventsPlugin.getRRuleInModelShape(stringified.rrule, {
      asObject: isRuleObject(originalBuiltInModel.rrule),
      untilReference: getUntilReferenceString(originalBuiltInModel),
      timezone: stringified.timezone ?? originalBuiltInModel.timezone ?? 'default',
      allDay: changes.allDay ?? originalBuiltInModel.allDay ?? false,
    });
  }

  return createOrUpdateEventModelFromBuiltInEventModel<TEvent, false>(
    oldModel,
    stringified as SchedulerEventUpdatedProperties,
    eventModelStructure,
  );
}

function isRuleObject(rrule: SchedulerEvent['rrule'] | null): boolean {
  return rrule != null && typeof rrule === 'object';
}

/**
 * Creates an event model from the creation properties using the provided model structure.
 * The dates of an all-day event are the days of its instants in the display timezone.
 * `sourceBuiltInModel` is the event the new one is extracted from, if any: the rule of the new
 * event is written like its rule, or as it is with `keepsRRule`.
 * `id` is generated, unless the same creation is submitted again.
 */
export function createEventModel<TEvent extends object>(
  event: SchedulerEventCreationProperties,
  sourceModel: TEvent | undefined,
  eventModelStructure: SchedulerEventModelStructure<TEvent> | undefined,
  displayTimezone: string,
  recurringEventsPlugin: SchedulerRecurringEventsPluginInterface | null,
  sourceBuiltInModel?: SchedulerEvent,
  keepsRRule: boolean = false,
  id: SchedulerEventId = generateUniqueId(),
) {
  const formatNewDate = (value: string | Date): string => {
    if (typeof value === 'string') {
      return value;
    }
    return event.allDay
      ? allDayBoundToEventString(value.getTime(), displayTimezone)
      : value.toISOString();
  };
  const start = formatNewDate(event.start);

  const rrule =
    !event.rrule || recurringEventsPlugin == null || keepsRRule
      ? (event.rrule as SchedulerEvent['rrule'])
      : recurringEventsPlugin.getRRuleInModelShape(event.rrule, {
          asObject: isRuleObject(sourceBuiltInModel?.rrule),
          untilReference:
            sourceBuiltInModel == null ? start : getUntilReferenceString(sourceBuiltInModel),
          timezone: event.timezone ?? 'default',
          allDay: !!event.allDay,
        });

  const builtInEvent: SchedulerEvent = {
    ...(sourceModel && getCustomEventProperties(sourceModel)),
    ...event,
    id,
    start,
    end: formatNewDate(event.end),
    exDates: event.exDates?.map(formatNewDate),
    rrule,
  };

  const model = createOrUpdateEventModelFromBuiltInEventModel<TEvent, true>(
    null,
    builtInEvent,
    eventModelStructure,
    sourceModel,
  );

  return { id, model };
}

function createOrUpdateEventModelFromBuiltInEventModel<
  TEvent extends object,
  TIsCreating extends boolean,
>(
  oldModel: TIsCreating extends true ? null : TEvent,
  changes: TIsCreating extends true ? SchedulerEvent : SchedulerEventUpdatedProperties,
  eventModelStructure: SchedulerEventModelStructure<any> | undefined,
  sourceModel?: TEvent,
) {
  let eventModel = oldModel == null ? {} : { ...oldModel };
  const propertiesWithSetter: [AnyEventSetter<TEvent>, any][] = [];

  for (const key in changes) {
    if (Object.prototype.hasOwnProperty.call(changes, key)) {
      const propertyStructure = getEventPropertyStructure(
        eventModelStructure,
        key as keyof SchedulerEvent,
      );
      if (propertyStructure?.setter) {
        propertiesWithSetter.push([propertyStructure.setter, changes[key]]);
      } else if (oldModel == null && key === 'id') {
        // A new event needs its generated id even when a getter normalizes it.
        setOwnProperty(eventModel, key, changes[key]);
      } else if (propertyStructure) {
        // A copy inherits the raw value behind a getter, never its computed result.
        if (
          sourceModel &&
          changes[key] !== undefined &&
          Object.prototype.hasOwnProperty.call(sourceModel, key)
        ) {
          setOwnProperty(eventModel, key, sourceModel[key as keyof TEvent]);
        }
      } else if (changes[key] === undefined) {
        // @ts-expect-error Custom event models do not declare an index signature for property names.
        delete eventModel[key];
      }
      // If the property was set to its default value, remove it from the model
      else if (oldModel != null && key === 'allDay' && changes[key] === false) {
        // @ts-expect-error Custom event models do not declare an index signature for property names.
        delete eventModel[key];
      } else {
        setOwnProperty(eventModel, key, changes[key]);
      }
    }
  }

  for (const [setter, value] of propertiesWithSetter) {
    eventModel = setter(eventModel, value);
  }

  return eventModel as TEvent;
}

/**
 * Converts a resource model to a processed resource using the provided model structure.
 */
export function getProcessedResourceFromModel<TResource extends object>(
  resource: TResource,
  resourceModelStructure: SchedulerResourceModelStructure<TResource> | undefined,
): SchedulerResource {
  const processedResource = {} as SchedulerResource;

  for (const key of RESOURCE_PROPERTIES) {
    const getter = resourceModelStructure?.[key]?.getter;

    // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- Custom resource indexing errors only in consumers enabling noImplicitAny.
    // @ts-ignore Custom resource indexing errors only in consumers enabling noImplicitAny.
    const resourceProperty = getter ? getter(resource) : resource[key];

    if (key === 'children' && Array.isArray(resourceProperty)) {
      // Process children recursively
      const children = resourceProperty.map((child) =>
        getProcessedResourceFromModel(child, resourceModelStructure),
      );
      processedResource[key] = children;
      continue;
    }

    // @ts-expect-error The resource getter returns the value for this key, but TypeScript loses the correlation.
    processedResource[key] = resourceProperty;
  }

  return processedResource;
}

type AnyEventSetter<TEvent extends object> = (
  event: TEvent | Partial<TEvent>,
  value: any,
) => TEvent;

/**
 * Whether the resolved event id is present, with an error in the console when it is missing.
 */
export function checkSchedulerEventIdIsValid(id: SchedulerEventId, event: object): boolean {
  if (id != null) {
    return true;
  }
  if (process.env.NODE_ENV !== 'production') {
    errorOnce(
      [
        'MUI X Scheduler: All events must have a unique `id`.',
        'Without an `id`, an event cannot be tracked, so it is not rendered.',
        'Add an `id` to every event, or set `eventModelStructure.id.getter` to derive one from your event model.',
        `An event was provided without an \`id\`: ${JSON.stringify(event)}`,
      ].join('\n'),
    );
  }
  return false;
}

type ProcessedEventLookupContext = [
  displayTimezone: string,
  eventModelStructure: SchedulerEventModelStructure<any> | undefined,
  processedEventByModel: WeakMap<object, SchedulerProcessedEvent | null>,
  recurringEventsPlugin: SchedulerRecurringEventsPluginInterface | null,
];

const processedEventLookupContext = new WeakMap<
  Map<SchedulerEventId, SchedulerProcessedEvent>,
  ProcessedEventLookupContext
>();

type BuildEventsStateParameters<TEvent extends object, TResource extends object> = Pick<
  SchedulerParameters<TEvent, TResource>,
  'events' | 'eventModelStructure'
> & {
  displayTimezone: string;
} & (
    | {
        recurringEventsPlugin?: SchedulerRecurringEventsPluginInterface | null;
        previousState?: never;
      }
    | {
        recurringEventsPlugin?: never;
        previousState: Pick<
          SchedulerState<TEvent>,
          'eventIdList' | 'eventModelLookup' | 'processedEventLookup' | 'recurringEventsPlugin'
        >;
      }
  );

/**
 * The processed event of a model of the events `processedEventLookup` was built from.
 * `null` when the model cannot be processed, so it has no entry in the lookup.
 */
export function getProcessedEventOfModel(
  processedEventLookup: Map<SchedulerEventId, SchedulerProcessedEvent>,
  model: object,
): SchedulerProcessedEvent | null | undefined {
  return processedEventLookupContext.get(processedEventLookup)?.[2].get(model);
}

export function buildEventsState<TEvent extends object, TResource extends object>(
  options: BuildEventsStateParameters<TEvent, TResource>,
): Pick<
  SchedulerState<TEvent>,
  | 'eventIdList'
  | 'eventModelLookup'
  | 'processedEventLookup'
  | 'eventModelStructure'
  | 'eventModelList'
> {
  const { displayTimezone, previousState, eventModelStructure } = options;
  const events = options.events ?? EMPTY_ARRAY;
  const recurringEventsPlugin =
    options.recurringEventsPlugin ?? previousState?.recurringEventsPlugin ?? null;

  const eventIdList: SchedulerEventId[] = [];
  const eventModelLookup = new Map<SchedulerEventId, TEvent>();
  const processedEventLookup = new Map<SchedulerEventId, SchedulerProcessedEvent>();
  const previousContext = previousState
    ? processedEventLookupContext.get(previousState.processedEventLookup)
    : undefined;
  const canReusePrevious =
    previousState !== undefined &&
    previousContext !== undefined &&
    previousContext[0] === displayTimezone &&
    previousContext[1] === eventModelStructure &&
    previousContext[3] === recurringEventsPlugin;
  const previousProcessedEventByModel = canReusePrevious ? previousContext[2] : null;
  const processedEventByModel = new WeakMap<object, SchedulerProcessedEvent | null>();
  let hasSameEventIds = canReusePrevious;
  let eventModelMismatchCount = 0;
  let processedEventMismatchCount = 0;

  for (const event of events) {
    let processedEvent = previousProcessedEventByModel?.get(event);
    if (processedEvent === undefined) {
      processedEvent = getProcessedEventFromModel(
        event,
        eventModelStructure,
        displayTimezone,
        recurringEventsPlugin,
      );
    }
    processedEventByModel.set(event, processedEvent);
    if (processedEvent === null) {
      continue;
    }
    const { id } = processedEvent;

    const alreadySeen = eventModelLookup.has(id);
    if (canReusePrevious) {
      const previousEventModel = previousState.eventModelLookup.get(id);
      const previousProcessedEvent = previousState.processedEventLookup.get(id);

      // For duplicate ids, keep one mismatch per id based on the latest occurrence.
      if (alreadySeen) {
        if (eventModelLookup.get(id) !== previousEventModel) {
          eventModelMismatchCount -= 1;
        }
        if (processedEventLookup.get(id) !== previousProcessedEvent) {
          processedEventMismatchCount -= 1;
        }
      }
      if (event !== previousEventModel) {
        eventModelMismatchCount += 1;
      }
      if (processedEvent !== previousProcessedEvent) {
        processedEventMismatchCount += 1;
      }
    }

    if (alreadySeen) {
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            `MUI X Scheduler: Two or more events share the same id "${String(id)}".`,
            'Event ids must be unique. Only the last event with a given id is kept, the others are ignored.',
          ].join('\n'),
        );
      }
    } else {
      if (
        hasSameEventIds &&
        canReusePrevious &&
        previousState.eventIdList[eventIdList.length] !== id
      ) {
        hasSameEventIds = false;
      }
      eventIdList.push(id);
    }

    eventModelLookup.set(id, event);
    processedEventLookup.set(id, processedEvent);
  }

  hasSameEventIds &&= canReusePrevious && eventIdList.length === previousState.eventIdList.length;
  const hasSameEventModels = hasSameEventIds && eventModelMismatchCount === 0;
  const hasSameProcessedEvents = hasSameEventIds && processedEventMismatchCount === 0;
  const nextProcessedEventLookup = hasSameProcessedEvents
    ? previousState!.processedEventLookup
    : processedEventLookup;

  processedEventLookupContext.set(nextProcessedEventLookup, [
    displayTimezone,
    eventModelStructure,
    processedEventByModel,
    recurringEventsPlugin,
  ]);

  return {
    eventIdList: hasSameEventIds ? previousState!.eventIdList : eventIdList,
    eventModelLookup: hasSameEventModels ? previousState!.eventModelLookup : eventModelLookup,
    eventModelStructure,
    processedEventLookup: nextProcessedEventLookup,
    eventModelList: events,
  };
}

export function buildResourcesState<TEvent extends object, TResource extends object>(
  parameters: Pick<SchedulerParameters<TEvent, TResource>, 'resources' | 'resourceModelStructure'>,
): Pick<
  SchedulerState<TEvent>,
  | 'resourceIdList'
  | 'processedResourceLookup'
  | 'resourceModelStructure'
  | 'resourceChildrenIdLookup'
> {
  const { resources = EMPTY_ARRAY, resourceModelStructure } = parameters;

  const resourceIdList: string[] = [];
  const processedResourceLookup = new Map<SchedulerResourceId, SchedulerResource>();
  const resourceChildrenIdLookup = new Map<SchedulerResourceId, SchedulerResourceId[]>();

  const addResourceToState = (processedResource: SchedulerResource) => {
    const { children, ...resourceWithoutChildren } = processedResource;
    processedResourceLookup.set(processedResource.id, resourceWithoutChildren);
    if (children) {
      for (const child of children) {
        if (!resourceChildrenIdLookup.get(processedResource.id)) {
          resourceChildrenIdLookup.set(processedResource.id, []);
        }
        resourceChildrenIdLookup.get(processedResource.id)?.push(child.id);
        addResourceToState(child);
      }
    }
  };

  for (const resource of resources) {
    const processedResource = getProcessedResourceFromModel(resource, resourceModelStructure);
    resourceIdList.push(processedResource.id);
    addResourceToState(processedResource);
  }

  return {
    resourceIdList,
    processedResourceLookup,
    resourceModelStructure,
    resourceChildrenIdLookup,
  };
}
