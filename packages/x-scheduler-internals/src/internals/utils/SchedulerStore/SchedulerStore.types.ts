import type { BaseUIChangeEventDetails } from '@base-ui/react';
import type {
  SchedulerEventColor,
  SchedulerEventCreationConfig,
  SchedulerEventCreationProperties,
  SchedulerEventId,
  SchedulerEventOccurrence,
  SchedulerEventOccurrencePlaceholder,
  SchedulerEventModelStructure,
  SchedulerEventUpdatedProperties,
  SchedulerOccurrencePlaceholder,
  SchedulerPreferences,
  SchedulerProcessedEvent,
  SchedulerRenderableEventOccurrence,
  SchedulerResource,
  SchedulerResourceId,
  SchedulerResourceModelStructure,
  SchedulerSelection,
  SchedulerEventSide,
  SchedulerEventDeletionConfig,
  RecurringEventScope,
} from '../../../models';
import type { SchedulerRecurringEventsPluginInterface } from '../../plugins/SchedulerRecurringEventsPlugin.types';

/**
 * The user-facing errors whose message needs no params. Every code is a `localeText` key, so the
 * UI shows the error in the user's language.
 */
export type SchedulerUserFacingErrorCode =
  | 'somethingWentWrongError'
  | 'loadingError'
  | 'savingError'
  | 'eventNotLoadedError'
  | 'eventChangedWhileConfirmingError'
  | 'eventChangedWhileDraggingError'
  | 'datesNotWritableError'
  | 'recurrenceNotWritableError'
  | 'eventNotCreatableError'
  | 'dependencyCascadeBlockedError'
  | 'dependencyDatesNotWritableError'
  | 'dependencyCycleError'
  | 'dependencyDuplicateError'
  | 'dependencyRecurringEventError'
  | 'dependencyReadOnlyError'
  | 'dependencyUnknownEventError';

/**
 * An error to show to the user: a `localeText` key and the params its message needs.
 */
export type SchedulerUserFacingErrorDescriptor =
  | { code: SchedulerUserFacingErrorCode; params?: undefined }
  | { code: 'readOnlyEventMovedError' | 'unwritableEventMovedError'; params: { title: string } }
  // The messages come from the app.
  | { code: 'changeRejectedError'; params: { messages: string[] } };

/**
 * Why the data source rejected a change.
 */
export interface SchedulerChangeErrors {
  /**
   * The reason for the whole change.
   */
  message?: string;
  /**
   * The reasons by property of the event, for example `start` or a custom one.
   */
  fields?: Record<string, string | undefined>;
}

export type SchedulerSaveOutcome =
  | { status: 'saved' | 'discarded' | 'failed' }
  | { status: 'rejected'; errors?: SchedulerChangeErrors };

/**
 * A change that a surface is saving. It is not on screen until it is accepted or released, and the
 * surface shows why it could not be saved.
 */
export interface SchedulerHeldSave {
  settled: Promise<SchedulerSaveOutcome>;
  /**
   * Registers what to run in the same tick as the saved change shows, unless it was released.
   * After `settled`, the components have already rendered.
   */
  onSaved: (callback: () => void) => void;
  /**
   * Shows the change, and its errors on the component, because the surface is gone.
   */
  release: () => void;
}

export type UserFacingError = SchedulerUserFacingErrorDescriptor & {
  /**
   * Stable identifier assigned at push time. Suitable as a React key and as the
   * argument to `store.dismissError(key)`.
   */
  key: string;
  /**
   * Tries what failed again.
   */
  retry?: () => void;
  /**
   * Whether an error with a `retry` can be closed. Otherwise it stays until a retry succeeds.
   */
  isDismissible?: boolean;
};

/**
 * Which face the edited occurrence is in:
 * - `'armed'`: no surface is shown; the event displays its resize handles and an action toolbar
 *   (Edit / Delete). A resize commits immediately. The drawer surface always arms; the dialog
 *   surface arms only on a coarse pointer.
 * - `'edit'`: the editing surface (dialog or drawer) is shown; the event is not resizable while open.
 */
export type SchedulerEditingMode = 'armed' | 'edit';

export interface SchedulerEditingState {
  /**
   * Identifies the editing session: its occurrence can be replaced while it is open.
   */
  sessionId: number;
  /** The occurrence being edited — existing or a creation draft. */
  occurrence: SchedulerRenderableEventOccurrence;
  /**
   * Whether the occurrence is armed (toolbar + resize handles, no surface) or being edited (surface open).
   * The toolbar's Edit switches `'armed'` to `'edit'`. The drawer surface always opens in `'armed'`;
   * the dialog surface opens in `'armed'` on a coarse pointer and directly in `'edit'` otherwise.
   */
  mode: SchedulerEditingMode;
  /**
   * The stored model's data-timezone bounds (as timestamps) when the occurrence's times were
   * last refreshed from a committed change. A bound the model still holds is a change the
   * `events` prop does not have yet, which the editing surface resends; a bound the host moved
   * since is kept.
   */
  modelBounds?: { start: number; end: number };
}

export interface SchedulerState<TEvent extends object = any> {
  /**
   * The locale the dates are formatted in.
   */
  dateLocale: string;
  /**
   * The date used to determine the visible date range.
   */
  visibleDate: Date;
  /**
   * The model of the events available in the calendar as provided to props.events.
   */
  eventModelList: readonly TEvent[];
  /**
   * The IDs of the events available in the calendar.
   */
  eventIdList: SchedulerEventId[];
  /**
   * A lookup to get the event model as provided to props.events from its ID.
   */
  eventModelLookup: Map<SchedulerEventId, TEvent>;
  /**
   * A lookup to get the processed event from its ID.
   */
  processedEventLookup: Map<SchedulerEventId, SchedulerProcessedEvent>;
  /**
   * The structure of the event model.
   * It defines how to read and write properties of the event model.
   * If not provided, the event model is assumed to match the `CalendarEvent` interface.
   */
  eventModelStructure: SchedulerEventModelStructure<any> | undefined;
  /**
   * The IDs of the resources the events can be assigned to.
   */
  resourceIdList: readonly SchedulerResourceId[];
  /**
   * A lookup to get the children of a resource from its ID.
   */
  resourceChildrenIdLookup: Map<SchedulerResourceId, SchedulerResourceId[]>;
  /**
   * A lookup to get the processed resource from its ID.
   */
  processedResourceLookup: Map<SchedulerResourceId, SchedulerResource>;
  /**
   * The structure of the resource model.
   * It defines how to read properties of the resource model.
   * If not provided, the resource model is assumed to match the `CalendarResource` interface.
   */
  resourceModelStructure: SchedulerResourceModelStructure<any> | undefined;
  /**
   * Visibility status for each resource.
   * A resource is visible if it is registered in this lookup with `true` value or if it is not registered at all.
   */
  visibleResources: Record<SchedulerResourceId, boolean>;
  /**
   * Collapse status for each resource.
   * A resource is expanded unless it is registered here with a `true` value.
   * Collapsing a resource hides its descendants.
   */
  collapsedResources: Record<SchedulerResourceId, boolean>;
  /**
   * Whether the event can be dragged to change its start and end dates without changing the duration.
   */
  areEventsDraggable: boolean;
  /**
   * Whether each event must be assigned to a resource. When true, the resource cannot be cleared in the edit dialog and the form cannot be submitted without one.
   */
  shouldEventRequireResource: boolean;
  /**
   * Whether the event start or end can be dragged to change its duration without changing its other date.
   * If `true`, both start and end can be resized.
   * If `false`, the events are not resizable.
   * If `"start"`, only the start can be resized.
   * If `"end"`, only the end can be resized.
   */
  areEventsResizable: boolean | SchedulerEventSide;
  /**
   * Whether events can be dragged from outside of the calendar and dropped into it.
   */
  canDragEventsFromTheOutside: boolean;
  /**
   * Whether events can be dragged from inside of the calendar and dropped outside of it.
   * If true, when the mouse leaves the calendar, the event won't be rendered inside the calendar anymore.
   * If false, when the mouse leaves the calendar, the event will be rendered in its last valid position inside the calendar.
   */
  canDropEventsToTheOutside: boolean;
  /**
   * The color palette used for all events.
   */
  eventColor: SchedulerEventColor;
  /**
   * Whether the component should display the current time indicator.
   */
  showCurrentTimeIndicator: boolean;
  /**
   * The placeholder occurrence of the event being created or the event occurrences being dragged
   */
  occurrencePlaceholder: SchedulerOccurrencePlaceholder | null;
  /**
   * The timestamp of the current date and time, updated every minute.
   * Read it in the display timezone.
   */
  nowTimestamp: number;
  /**
   * Whether the calendar is in read-only mode.
   * @default false
   */
  readOnly: boolean;
  /**
   * Whether the data source cannot save the changes, which makes every event read-only.
   */
  isDataSourceReadOnly: boolean;
  /**
   * Pending operation to apply when the user selects the scope in the recurring scope dialog.
   */
  pendingRecurringEventOperation: PendingRecurringEventOperation | null;
  /**
   * Preferences for the scheduler.
   */
  preferences: Partial<SchedulerPreferences>;
  /**
   * Configures how event are created.
   * If `false`, event creation is disabled.
   * If `true`, event creation is enabled with default configuration.
   * If an object, event creation is enabled with the provided configuration.
   */
  eventCreation: Partial<SchedulerEventCreationConfig> | boolean;
  /**
   * The timezone used to display events in the scheduler: an IANA timezone name
   * (for example "America/New_York", "Europe/Paris", "Asia/Tokyo"), "UTC", or an offset such as
   * "+05:30".
   * The `displayTimezone` parameter "default", the timezone of the system, is stored as the name
   * of that timezone, or as the offset the system applies when that timezone has no name.
   *
   * Events keep their original data timezone. The visible range starts on the day of the visible
   * date in this timezone, and the next and previous navigation move the visible date on its days.
   */
  displayTimezone: string;
  /**
   * The occurrence currently being edited (existing or a creation draft), or `null`.
   * Single source of truth for *what* is edited, decoupled from *which* surface is open; surfaces
   * and the highlight read from here.
   */
  editingOccurrence: SchedulerEditingState | null;
  /**
   * The event that has been copied or cut, if any.
   */
  copiedEvent: {
    id: SchedulerEventId;
    action: 'cut' | 'copy';
    /** The row from which a multi-resource event was copied or cut in the Event Timeline. */
    sourceResourceId?: SchedulerResourceId;
  } | null;
  /**
   * The selected entity (a dependency arrow, later an event...), or `null`.
   * See `SchedulerSelectionTypeLookup` for how features register their type.
   */
  selection: SchedulerSelection | null;
  /**
   * Whether the store is currently loading events from the data source.
   */
  isLoading: boolean;
  /**
   * The events with a change the data source did not confirm yet.
   */
  pendingEventIds: ReadonlySet<SchedulerEventId>;
  /**
   * Whether the data source has changes to confirm, deletions included.
   */
  isSaving: boolean;
  /**
   * The ids the events were created with, by the id the data source gave them.
   */
  eventCreationIds: ReadonlyMap<SchedulerEventId, SchedulerEventId>;
  /**
   * The scheduler errors surfaced through the error container: persistent data-source
   * failures, and transient interaction feedback that dismisses itself.
   * Each entry carries a stable `key` assigned at push time so the UI can use it
   * directly as a React key and as the argument to `store.dismissError(key)`.
   */
  errors: readonly UserFacingError[];
  /**
   * Plugin that provides recurring-events support. `null` when not attached.
   */
  recurringEventsPlugin: SchedulerRecurringEventsPluginInterface | null;
  /**
   * Configures how events are deleted, normalized from the `eventDeletion` parameter.
   * `false` when event deletion is disabled.
   */
  eventDeletion: SchedulerEventDeletionConfig | false;
  /**
   * The event for which the delete confirmation dialog is open, if any. `null` when the dialog is closed.
   */
  pendingDeleteConfirmation: { eventId: SchedulerEventId; onSubmit?: () => void } | null;
}

export interface SchedulerParameters<TEvent extends object, TResource extends object> {
  /**
   * The events currently available in the calendar.
   *
   * Event models are compared by reference to avoid reprocessing unchanged events.
   * Replace an event model with a new object when updating it instead of mutating it in place.
   * @default []
   */
  events?: readonly TEvent[];
  /**
   * Callback fired when some event of the calendar change.
   */
  onEventsChange?: (value: TEvent[], eventDetails: SchedulerChangeEventDetails) => void;
  /**
   * The structure of the event model.
   * It defines how to read and write the properties of the event model.
   * If not provided, the event model is assumed to match the `CalendarEvent` interface.
   */
  eventModelStructure?: SchedulerEventModelStructure<TEvent>;
  /**
   * The resources the events can be assigned to.
   */
  resources?: readonly TResource[];
  /**
   * The structure of the resource model.
   * It defines how to read and write the properties of the resource model.
   * If not provided, the resource model is assumed to match the `CalendarResource` interface.
   */
  resourceModelStructure?: SchedulerResourceModelStructure<TResource>;
  /**
   * The IDs of the resources currently visible.
   * A resource is visible if it is not included in this object or if it is included with `true` value.
   */
  visibleResources?: Record<SchedulerResourceId, boolean>;
  /**
   * The IDs of the resources initially visible.
   * To render a controlled scheduler, use the `visibleResources` prop.
   * @default {} - all resources are visible
   */
  defaultVisibleResources?: Record<SchedulerResourceId, boolean>;
  /**
   * Event handler called when the visible resources change.
   */
  onVisibleResourcesChange?: (
    visibleResources: Record<SchedulerResourceId, boolean>,
    eventDetails: SchedulerChangeEventDetails,
  ) => void;
  /**
   * The collapsed resources. A resource is expanded unless included here with a `true` value.
   */
  collapsedResources?: Record<SchedulerResourceId, boolean>;
  /**
   * The resources initially collapsed.
   * To render a controlled scheduler, use the `collapsedResources` prop.
   * @default {} - all resources are expanded
   */
  defaultCollapsedResources?: Record<SchedulerResourceId, boolean>;
  /**
   * Event handler called when the collapsed resources change.
   */
  onCollapsedResourcesChange?: (
    collapsedResources: Record<SchedulerResourceId, boolean>,
    eventDetails: SchedulerChangeEventDetails,
  ) => void;
  /**
   * The date currently used to determine the visible date range.
   */
  visibleDate?: Date;
  /**
   * The date initially used to determine the visible date range.
   * To render a controlled component, use the `visibleDate` prop.
   * @default today
   */
  defaultVisibleDate?: Date;
  /**
   * Event handler called when the visible date changes.
   */
  onVisibleDateChange?: (
    visibleDate: Date,
    eventDetails: SchedulerVisibleDateChangeEventDetails,
  ) => void;
  /**
   * Whether the event can be dragged to change its start and end dates without changing the duration.
   * @default true
   */
  areEventsDraggable?: boolean;
  /**
   * Whether each event must be assigned to a resource. When true, the resource cannot be cleared in the edit dialog and the form cannot be submitted without one.
   */
  shouldEventRequireResource?: boolean;
  /**
   * Whether the event start or end can be dragged to change its duration without changing its other date.
   * If `true`, both start and end can be resized.
   * If `false`, the events are not resizable.
   * If `"start"`, only the start can be resized.
   * If `"end"`, only the end can be resized.
   * @default true
   */
  areEventsResizable?: boolean | SchedulerEventSide;
  /**
   * Whether events can be dragged from outside of the calendar and dropped into it.
   * @default false
   */
  canDragEventsFromTheOutside?: boolean;
  /**
   * Whether events can be dragged from inside of the calendar and dropped outside of it.
   * If true, when the mouse leaves the calendar, the event won't be rendered inside the calendar anymore.
   * If false, when the mouse leaves the calendar, the event will be rendered in its last valid position inside the calendar.
   * @default false
   */
  canDropEventsToTheOutside?: boolean;
  /**
   * Whether the component should display the current time indicator.
   * @default true
   */
  showCurrentTimeIndicator?: boolean;
  /**
   * The color palette used for all events.
   * Can be overridden per resource using the `eventColor` property on the resource model.
   * Can be overridden per event using the `color` property on the event model.
   * @default "teal"
   */
  eventColor?: SchedulerEventColor;
  /**
   * Whether the calendar is in read-only mode.
   * @default false
   */
  readOnly?: boolean;
  /**
   * Configures how events are created.
   * If `false`, event creation is disabled.
   * If `true`, event creation is enabled with default configuration.
   * If an object, event creation is enabled with the provided configuration.
   */
  eventCreation?: Partial<SchedulerEventCreationConfig> | boolean;
  /**
   * Event handler called right before the built-in event dialog (or its mobile drawer variant) opens,
   * regardless of what triggered it (pointer, keyboard, the armed toolbar's Edit action or event creation).
   * `eventDetails.reason` is `"creation"` when the user is creating a new event, `"view"` when the
   * occurrence is read-only (through the event, its resource or the `readOnly` prop) and the dialog
   * opens in view-only mode, and `"edit"` otherwise.
   * Call `eventDetails.cancel()` to keep it closed and handle the interaction in your own UI.
   */
  onEventEditingStart?: (
    occurrence: SchedulerRenderableEventOccurrence,
    eventDetails: SchedulerEventEditingStartEventDetails,
  ) => void;
  /**
   * The timezone used to display events in the scheduler.
   *
   * Accepts any valid IANA timezone name
   * (for example "America/New_York", "Europe/Paris", "Asia/Tokyo"),
   * "default" (the timezone of the system), or "UTC".
   *
   * Events keep their original data timezone. The visible range starts on the day of the visible
   * date in this timezone, and the next and previous navigation move the visible date on its days.
   * @default "default"
   */
  displayTimezone?: string;
  /**
   * The locale of the dates, as a BCP 47 language tag such as `"fr-FR"`, like the locales of
   * `Intl.DateTimeFormat`.
   * This affects day names, month names, the first day of the week, the days of the weekend,
   * week numbers, the 12-hour or 24-hour clock and the other locale-dependent formatting.
   * @default "en-US"
   */
  dateLocale?: string;

  /**
   * Configures how events are deleted.
   * If `false`, event deletion is disabled.
   * If `true`, event deletion is enabled with default configuration.
   * If an object, event deletion is enabled with the provided configuration.
   * @default true
   */
  eventDeletion?: Partial<SchedulerEventDeletionConfig> | boolean;
}

/**
 * Parameters for updating a recurring event.
 */
export type UpdateRecurringEventParameters = {
  /**
   * The occurrence affected by the update, before the update is applied.
   */
  occurrence: SchedulerEventOccurrence;
  /**
   * The changes to apply.
   */
  changes: SchedulerEventUpdatedProperties;
  /**
   * Callback fired when the user submits the recurring scope dialog.
   */
  onSubmit?: () => void;
  /**
   * Callback fired instead of `onSubmit` when a data source has to accept the update first.
   */
  onSave?: (save: SchedulerHeldSave) => void;
};

/**
 * Parameters for deleting a recurring event.
 */
export type DeleteRecurringEventParameters = {
  /**
   * The occurrence affected by the deletion.
   */
  occurrence: SchedulerEventOccurrence;
  /**
   * Callback fired when the user submits the recurring scope dialog, with the scope they picked.
   */
  onSubmit?: (scope: RecurringEventScope) => void;
};

/**
 * Parameters for requesting an event deletion.
 */
export type RequestEventDeletionParameters = {
  /**
   * The id of the event to delete.
   */
  eventId: SchedulerEventId;
  /**
   * Callback fired after the deletion is submitted.
   */
  onSubmit?: () => void;
};

/**
 * A recurring event operation waiting for the user to pick a scope in the recurring scope dialog.
 */
export type PendingRecurringEventOperation =
  | ({ kind: 'update' } & UpdateRecurringEventParameters)
  | ({ kind: 'delete' } & DeleteRecurringEventParameters);

/**
 * Mapper between a Scheduler instance's state and parameters.
 * Used by classes extending `SchedulerStore` to manage the state based on the parameters.
 */
export interface SchedulerParametersToStateMapper<
  State extends SchedulerState,
  Parameters extends SchedulerParameters<any, any>,
> {
  /**
   * Gets the initial state of the store based on the initial parameters.
   * `shouldEventRequireResource` is left for the mapper to set, because its default depends on the component
   * (`false` on the Event Calendar, `true` on the Event Timeline).
   */
  getInitialState: (
    schedulerInitialState: Omit<SchedulerState, 'shouldEventRequireResource'>,
    parameters: Parameters,
  ) => State;
  /**
   * Updates the state based on the new parameters.
   * `currentState` is the state before the update.
   */
  updateStateFromParameters: (
    newState: Partial<SchedulerState>,
    parameters: Parameters,
    updateModel: SchedulerModelUpdater<State, Parameters>,
    currentState: State,
  ) => Partial<State>;
}

export type SchedulerModelUpdater<
  State extends SchedulerState,
  Parameters extends SchedulerParameters<any, any>,
> = (
  newState: Partial<State>,
  controlledProp: keyof Parameters & keyof State & string,
  defaultProp: keyof Parameters,
) => void;

export interface UpdateEventsParameters {
  deleted?: SchedulerEventId[];
  created?: SchedulerEventCreationProperties[];
  updated?: SchedulerEventUpdatedProperties[];
}

/**
 * Outcome of `updateEvent`: applied, with the changes as the batch applied them (the
 * scheduling plugin can clamp the dates), or vetoed by that plugin with the error to surface.
 */
export type SchedulerUpdateEventResult =
  | { applied: true; changes: SchedulerEventUpdatedProperties }
  | { applied: false; rejection: SchedulerUserFacingErrorDescriptor };

export type SchedulerChangeEventDetails = BaseUIChangeEventDetails<'none'>;

export type SchedulerVisibleDateChangeEventDetails = BaseUIChangeEventDetails<
  'none' | 'imperative-action'
>;

export interface SchedulerActions {
  /**
   * Sets the visible date.
   */
  setVisibleDate: (visibleDate: Date) => void;
}

/**
 * Properties shared by every `onEventEditingStart` reason on top of the Base UI change details.
 */
interface SchedulerEventEditingStartCustomProperties {
  /**
   * An element that stays in the DOM after the callback returns, even when it cancels.
   * Position custom UI against it rather than `trigger`, which some flows unmount right
   * after a canceled activation.
   */
  anchor: HTMLElement | undefined;
}

export type SchedulerEventEditingStartEventDetails =
  | BaseUIChangeEventDetails<
      'edit',
      SchedulerEventEditingStartCustomProperties & { occurrence: SchedulerEventOccurrence }
    >
  | BaseUIChangeEventDetails<
      'view',
      SchedulerEventEditingStartCustomProperties & { occurrence: SchedulerEventOccurrence }
    >
  | BaseUIChangeEventDetails<
      'creation',
      SchedulerEventEditingStartCustomProperties & {
        occurrence: SchedulerEventOccurrencePlaceholder;
      }
    >;

/**
 * The unique identifier for each scheduler store type.
 * Used by context hooks to assert the store type at runtime.
 */
export type SchedulerInstanceName =
  'EventCalendarStore' | 'EventCalendarPremiumStore' | 'EventTimelinePremiumStore';
