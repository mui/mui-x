import type { SchedulerChangeErrors } from '@mui/x-scheduler-internals/internals';
import type { SchedulerEvent } from '@mui/x-scheduler-internals/models';
import type { SchedulerDependency } from './dependency';

/**
 * What the component needs from the data source.
 */
export interface SchedulerDataSourceQuery {
  /**
   * The visible range, in whole days of the display timezone. `end` is exclusive.
   */
  range: { start: Date; end: Date };
  /**
   * The timezone the days are displayed in, as an identifier such as "America/New_York".
   * Needed to read the days of the range, for example to find its all-day events.
   */
  displayTimezone: string;
}

/**
 * A request of the component. `signal` is aborted when the user leaves the range.
 */
export interface SchedulerDataSourceRequest {
  query: SchedulerDataSourceQuery;
  signal: AbortSignal;
}

export interface SchedulerDataSourceEventsResult<TEvent extends object> {
  /**
   * The events that overlap the range, even when they start before it or end after it.
   * A recurring event is returned once, with its `rrule`, when one of its occurrences overlaps the
   * range. Events outside of the range are allowed.
   */
  events: readonly TEvent[];
}

export interface SchedulerDataSourceDependenciesResult {
  /**
   * The dependencies of the events that overlap the range.
   */
  dependencies: readonly SchedulerDependency[];
}

/**
 * An event created by the user. The properties that are not in the event dialog can be missing.
 */
export type SchedulerDataSourceCreatedEvent<TEvent extends object> = Partial<TEvent> &
  Pick<TEvent, Extract<keyof TEvent, 'id' | 'title' | 'start' | 'end'>>;

/**
 * A model changed by the user, with the last one the data source returned or saved.
 */
export interface SchedulerDataSourceUpdate<TModel extends object> {
  model: TModel;
  previousModel: TModel;
}

/**
 * A change to save. It is all-or-nothing: moving an event can move its successors, and editing a
 * recurring event can update one event and create another.
 */
export interface SchedulerDataSourceChanges<TEvent extends object> {
  events: {
    created: SchedulerDataSourceCreatedEvent<TEvent>[];
    updated: SchedulerDataSourceUpdate<TEvent>[];
    deleted: TEvent[];
  };
  /**
   * Empty when the dependencies do not come from the data source: without
   * `capabilities.dependencies`, with the `dependencies` prop, or in the Event Calendar.
   */
  dependencies: {
    created: SchedulerDependency[];
    updated: SchedulerDataSourceUpdate<SchedulerDependency>[];
    deleted: SchedulerDependency[];
  };
}

export interface SchedulerDataSourcePersistRequest<TEvent extends object> {
  changes: SchedulerDataSourceChanges<TEvent>;
}

/**
 * - `accept`: the change is saved. The returned models replace the ones on screen. `created` must
 *   have the length and order of the request, `updated` can contain any other event the server changed.
 *   Without `created`, the created models keep the id they were sent with.
 * - `reject`: the change is undone, and `errors` tells the user why, or a generic error without it.
 *   The event dialog stays open with what the user wrote. The range is loaded again, as the events
 *   on screen can be old.
 * - `discard`: the change is undone without showing an error, and the event dialog closes.
 */
export type SchedulerDataSourcePersistResult<TEvent extends object> =
  | {
      action: 'accept';
      events?: { created?: readonly TEvent[]; updated?: readonly TEvent[] };
      dependencies?: {
        created?: readonly SchedulerDependency[];
        updated?: readonly SchedulerDependency[];
      };
    }
  | {
      action: 'reject';
      errors?: SchedulerChangeErrors;
      events?: never;
      dependencies?: never;
    }
  | { action: 'discard'; events?: never; dependencies?: never };

export interface SchedulerDataSourceEditingCapability<TEvent extends object> {
  /**
   * Saves a change, once the previous one is saved. Returning nothing accepts it as it was sent, so
   * a server that gives its own ids must return the created models.
   * Throwing undoes the change, shows a generic error, and loads the range again, as the server
   * can have saved a part of it.
   */
  persist: (
    request: SchedulerDataSourcePersistRequest<TEvent>,
  ) =>
    | SchedulerDataSourcePersistResult<TEvent>
    | void
    | Promise<SchedulerDataSourcePersistResult<TEvent> | void>;
}

export interface SchedulerDataSourceDependenciesCapability {
  /**
   * Loads the dependencies of the visible range, next to `getEvents`.
   */
  getDependencies: (
    request: SchedulerDataSourceRequest,
  ) => SchedulerDataSourceDependenciesResult | Promise<SchedulerDataSourceDependenciesResult>;
  /**
   * Same as `getInitialEvents`, for the dependencies.
   */
  getInitialDependencies?: (request: {
    query: SchedulerDataSourceQuery;
  }) => SchedulerDataSourceDependenciesResult | undefined;
}

/**
 * What a data source supports besides loading the events.
 */
export interface SchedulerDataSourceCapabilities<TEvent extends object> {
  /**
   * Lets the users edit. Without it, the component is read-only.
   */
  editing?: SchedulerDataSourceEditingCapability<TEvent>;
  /**
   * Loads the dependencies of the Event Timeline from the data source, and saves them with the
   * events. Ignored when the `dependencies` prop is provided.
   */
  dependencies?: SchedulerDataSourceDependenciesCapability;
}

/**
 * What a data source can notify, with the payload of each event.
 */
export interface SchedulerDataSourceEventMap {
  /**
   * The data changed outside of the component.
   */
  change: void;
}

/**
 * An event and its listener, kept together so checking the event narrows both.
 */
export type SchedulerDataSourceSubscribeArgs = {
  [Event in keyof SchedulerDataSourceEventMap]: [
    event: Event,
    listener: SchedulerDataSourceEventMap[Event] extends void
      ? () => void
      : (payload: SchedulerDataSourceEventMap[Event]) => void,
  ];
}[keyof SchedulerDataSourceEventMap];

export interface SchedulerDataSource<TEvent extends object = SchedulerEvent> {
  /**
   * Loads the events of the visible range. When they are already loaded, return them without a
   * promise to display them at once, without a loading state.
   */
  getEvents: (
    request: SchedulerDataSourceRequest,
  ) => SchedulerDataSourceEventsResult<TEvent> | Promise<SchedulerDataSourceEventsResult<TEvent>>;
  /**
   * Returns the events of the first render, or `undefined` when a part of the range is missing.
   * It must be synchronous, as it is called while rendering, on the server too. `getEvents` is
   * still called after the first render.
   */
  getInitialEvents?: (request: {
    query: SchedulerDataSourceQuery;
  }) => SchedulerDataSourceEventsResult<TEvent> | undefined;
  /**
   * Registers a listener to call when the data changed outside of the component.
   * The component then loads its range again. Ignore the events you don't know: others can be added.
   */
  subscribe?: (...args: SchedulerDataSourceSubscribeArgs) => () => void;
  /**
   * The optional operations of the data source.
   */
  capabilities?: SchedulerDataSourceCapabilities<TEvent>;
}

/**
 * Parameters to enable lazy loading through a data source.
 */
export interface SchedulerLazyLoadingParameters<TEvent extends object> {
  /**
   * Data source for fetching events asynchronously.
   * When provided, events are fetched through the data source instead of the `events` prop,
   * and the changes are saved with it instead of calling `onEventsChange`.
   */
  dataSource?: SchedulerDataSource<TEvent>;
}
