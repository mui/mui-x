import {
  DisposableStack,
  disposeSymbol,
  unwrapSuppressedErrors,
} from '@mui/x-internals/disposable';
import { Store } from '@base-ui/utils/store';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { fastObjectShallowCompare } from '@base-ui/utils/fastObjectShallowCompare';
// TODO: Use the Base UI warning utility once it supports cleanup in tests.
import { warnOnce } from '@mui/x-internals/warning';
import { isDeepEqual } from '@mui/x-internals/isDeepEqual';
import { EventManager } from '@mui/x-internals/EventManager';
import { createChangeEventDetails } from '@base-ui/react/internals/createBaseUIEventDetails';
import type {
  SchedulerEventId,
  SchedulerOccurrencePlaceholder,
  SchedulerResourceId,
  SchedulerEventUpdatedProperties,
  SchedulerProcessedEvent,
  RecurringEventScope,
  SchedulerPreferences,
  SchedulerEventCreationProperties,
  SchedulerEventPasteProperties,
  SchedulerSelection,
  SchedulerRenderableEventOccurrence,
  SchedulerEventOccurrence,
  SchedulerEventOccurrencePlaceholder,
  SchedulerEventDeletionConfig,
} from '../../../models';
import type {
  SchedulerState,
  SchedulerParameters,
  UpdateRecurringEventParameters,
  DeleteRecurringEventParameters,
  SchedulerParametersToStateMapper,
  SchedulerModelUpdater,
  UpdateEventsParameters,
  SchedulerUpdateEventResult,
  SchedulerHeldSave,
  SchedulerUserFacingErrorDescriptor,
  SchedulerInstanceName,
  SchedulerEditingMode,
  SchedulerEventEditingStartEventDetails,
  RequestEventDeletionParameters,
  SchedulerVisibleDateChangeEventDetails,
  SchedulerActions,
} from './SchedulerStore.types';
import {
  toZonedDateTime,
  addDaysToDayStart,
  getStartOfDayMs,
  toEpochMs,
  toLocalDayNumber,
  toPlainDate,
} from '../plain-date-utils/timeZone';
import { snapAllDayBounds, snapToOwnDays } from '../plain-date-utils/date';
import { addDuration } from '../duration-utils';
import type { SchedulerRecurringEventsPluginInterface } from '../../plugins/SchedulerRecurringEventsPlugin.types';
import type { SchedulerSchedulingPluginInterface } from '../../plugins/SchedulerSchedulingPlugin.types';
import type {
  SchedulerEvents,
  SchedulerEventListener,
  SchedulerEventParameters,
} from '../../models/events';
import {
  schedulerEventSelectors,
  schedulerOtherSelectors,
  schedulerResourceSelectors,
} from '../../../scheduler-selectors';
import {
  buildEventsState,
  buildResourcesState,
  createEventModel,
  datesNotWritableReason,
  getProcessedEventOfModel,
  getUpdatedEventModelFromChanges,
  hasInvalidRRule,
} from './SchedulerStore.utils';
import { getAllDayDayCount, getOccurrenceEnd } from '../date-utils';
import {
  getDayTimezone,
  getLastInstant,
  getOccurrenceLastDayNumber,
  getOccurrenceKey,
  replaceOccurrenceKeyId,
  getRecurringOccurrenceKey,
  isEventOccurrence,
  isPropertyMissingSetter,
  getEventResourceIds,
  getPrimaryResourceId,
} from '../event-utils';
import { extractStandaloneEvent } from '../extractStandaloneEvent';
import { stringifyEventDateChanges } from '../event-date-changes';
import { TimeoutManager } from '../TimeoutManager';
import { checkDateLocale, DEFAULT_DATE_LOCALE } from '../date-locale';
import { MS_PER_MINUTE } from '../plain-date-utils/dayNumber';
import { plainDateFromDayNumber } from '../plain-date-utils/plainDate';

/**
 * The bounds of an edited occurrence after a change: the changed ones, or its own when the change
 * leaves one out, snapped to whole days when it is all-day. A timed occurrence made all-day without
 * bounds keeps the days of `dayTimezone`, its timezone.
 */
function getEditedBounds(
  changedStart: number | undefined,
  changedEnd: number | undefined,
  occurrence: Pick<SchedulerEventOccurrence, 'start' | 'end' | 'allDay'>,
  allDay: boolean | undefined,
  dayTimezone: string,
  displayTimezone: string,
): { start: number; end: number } {
  let start = occurrence.start.epochMilliseconds;
  let end = occurrence.end.epochMilliseconds;
  if (allDay && !occurrence.allDay && changedStart === undefined && changedEnd === undefined) {
    ({ start, end } = snapToOwnDays(start, end, dayTimezone, displayTimezone));
  }
  start = changedStart ?? start;
  end = changedEnd ?? end;
  return allDay ? snapAllDayBounds(start, end, displayTimezone) : { start, end };
}

/**
 * The occurrence read again after the display timezone moved to `toTimezone`: an all-day
 * occurrence keeps its days, a timed one its instants.
 */
function reprojectOccurrence<
  TOccurrence extends Pick<SchedulerEventOccurrence, 'start' | 'end' | 'allDay'>,
>(occurrence: TOccurrence, toTimezone: string): TOccurrence {
  if (!occurrence.allDay) {
    return {
      ...occurrence,
      start: occurrence.start.withTimeZone(toTimezone),
      end: occurrence.end.withTimeZone(toTimezone),
    };
  }
  const firstDay = occurrence.start.toPlainDate();
  const lastDay = plainDateFromDayNumber(getOccurrenceLastDayNumber(occurrence));
  return {
    ...occurrence,
    start: toZonedDateTime(toEpochMs(firstDay, toTimezone), toTimezone),
    end: toZonedDateTime(toEpochMs(lastDay.add({ days: 1 }), toTimezone), toTimezone),
  };
}

/**
 * The first instant of today in `timezone`. A day whose midnight a DST transition skips starts at
 * the end of the gap.
 */
function createStartOfToday(nowTimestamp: number, timezone: string) {
  return new Date(getStartOfDayMs(nowTimestamp, timezone));
}

/**
 * How long a transient error stays in `state.errors` before dismissing itself.
 */
const TRANSIENT_ERROR_DURATION_MS = 5000;

export const DEFAULT_SCHEDULER_PREFERENCES: SchedulerPreferences = {};

const EMPTY_SET: ReadonlySet<SchedulerEventId> = new Set();
const EMPTY_MAP: ReadonlyMap<SchedulerEventId, SchedulerEventId> = new Map();

const MOCK_EVENT_STATE = {
  eventIdList: [],
  eventModelLookup: new Map(),
  eventModelStructure: {},
  processedEventLookup: new Map(),
  eventModelList: [],
};

/**
 * Surfaced to the user (like a scheduling veto) when an action targets an event the store does
 * not hold anymore: it was deleted meanwhile, or left the loaded range.
 */
const EVENT_NOT_LOADED_ERROR: SchedulerUserFacingErrorDescriptor = { code: 'eventNotLoadedError' };

/**
 * Surfaced when a confirmed delete no longer matches what the confirmation was requested for: the
 * event, its resource, or the scheduler became read-only, or (with the recurring events plugin)
 * the event gained a recurrence rule and now needs a scope choice instead of a flat delete.
 */
const EVENT_CHANGED_WHILE_CONFIRMING_ERROR: SchedulerUserFacingErrorDescriptor = {
  code: 'eventChangedWhileConfirmingError',
};

/**
 * Normalizes the `eventDeletion` parameter: `false` disables deletion, `true`, an object or
 * `undefined` resolve to a full config. Returns `previous` when its `confirmation` is unchanged,
 * so `update()` doesn't treat a new inline object as a change and notify every subscriber.
 */
function getEventDeletionState(
  parameter: Partial<SchedulerEventDeletionConfig> | boolean | undefined,
  previous?: SchedulerEventDeletionConfig | false,
): SchedulerEventDeletionConfig | false {
  if (parameter === false) {
    return false;
  }

  const confirmation = (typeof parameter === 'object' ? parameter.confirmation : undefined) ?? true;
  return previous && previous.confirmation === confirmation ? previous : { confirmation };
}

/**
 * The display timezone of the state: the identifier of the timezone, as the zoned date-times of the
 * occurrences spell it, where `default` becomes the timezone of the system. `Intl` reads it in tens
 * of microseconds, so `previous` is kept while the parameter doesn't change: when the timezone of
 * the system changes afterwards, the display keeps the previous one, while the events without a
 * timezone, read through `Date`, follow it.
 */
function getDisplayTimezoneState(
  parameter: string | undefined,
  previous?: { parameter: string | undefined; displayTimezone: string },
): string {
  const displayTimezone = parameter ?? 'default';
  if (previous !== undefined && (previous.parameter ?? 'default') === displayTimezone) {
    return previous.displayTimezone;
  }
  if (displayTimezone === 'system') {
    throw new Error(
      'Scheduler: The `displayTimezone` "system" is not a supported timezone. ' +
        'The "system" alias of the timezone of the system was removed, so the dates cannot be read in it. ' +
        'Pass `displayTimezone="default"` instead.',
    );
  }
  try {
    return toZonedDateTime(0, displayTimezone).timeZoneId;
  } catch {
    throw new Error(
      `Scheduler: The \`displayTimezone\` "${displayTimezone}" is not a supported timezone. ` +
        'The dates of the occurrences are read in it, so the Scheduler cannot display them. ' +
        'Pass an IANA timezone identifier such as "America/New_York", "UTC", an offset such as "+05:30", or "default" for the timezone of the system.',
    );
  }
}

function toUpdateEventResult(result: {
  updatedEntries: SchedulerEventUpdatedProperties[];
  rejection: SchedulerUserFacingErrorDescriptor | null;
}): SchedulerUpdateEventResult {
  return result.rejection
    ? { applied: false, rejection: result.rejection }
    : { applied: true, changes: result.updatedEntries[0] };
}

/**
 * Surfaced to the user (like `EVENT_NOT_LOADED_ERROR`). Its `localeText` message is a plain
 * sentence, not the `eventModelStructure` / `setter` explanation, which belongs in the dev
 * warning instead — the end user looking at a field error or a toast has no `setter` to add.
 */
const DATES_NOT_WRITABLE_ERROR: SchedulerUserFacingErrorDescriptor = {
  code: 'datesNotWritableError',
};

/**
 * Surfaced to the user, for a refused creation — unlike a move, nothing the user did
 * necessarily touched a date: a recurring split detaching an occurrence hits this from an edit
 * to any field (the title, say), so its `localeText` message doesn't blame "this date" for it.
 */
const EVENT_NOT_CREATABLE_ERROR: SchedulerUserFacingErrorDescriptor = {
  code: 'eventNotCreatableError',
};

/**
 * Whether `changes` is a move of both bounds, as opposed to a resize that only submits one. A
 * submitted bound is a request, not information, so both present is unconditionally a move.
 */
function isDatesMove(changes: SchedulerEventUpdatedProperties): boolean {
  return 'start' in changes && 'end' in changes;
}

/**
 * Reads the Premium-only `dataSource` parameter (see `SchedulerLazyLoadingParameters`), which is
 * ignored without its feature.
 * Truthiness on purpose, to match the Premium plugin guards.
 */
function hasDataSource(parameters: object): boolean {
  const { dataSource, storeFeatures } = parameters as {
    dataSource?: unknown;
    storeFeatures?: { dataSource?: unknown };
  };
  return Boolean(dataSource && storeFeatures?.dataSource);
}

/**
 * Whether the events come from a data source that cannot save the changes.
 */
function isDataSourceReadOnly(parameters: object): boolean {
  const { dataSource } = parameters as {
    dataSource?: { capabilities?: { editing?: unknown } };
  };
  return hasDataSource(parameters) && !dataSource!.capabilities?.editing;
}

/**
 * Instance shared by the Event Calendar and the Event Timeline Premium components.
 */
export class SchedulerStore<
  TEvent extends object,
  TResource extends object,
  State extends SchedulerState,
  Parameters extends SchedulerParameters<TEvent, TResource>,
> extends Store<State> {
  declare public parameters: Parameters;

  private initialParameters: Parameters | null = null;

  declare public instanceName: SchedulerInstanceName;

  declare private mapper: SchedulerParametersToStateMapper<State, Parameters>;

  protected readonly disposables = new DisposableStack();

  // Registered first via field init so they're disposed last (LIFO): plugins
  // added by subclasses in their constructors dispose first, then the store's
  // own resources.
  protected timeoutManager = this.disposables.use(new TimeoutManager());

  private eventManager = this.disposables.adopt(new EventManager(), (m) => m.removeAllListeners());

  /**
   * Plugin that provides event-scheduling support (dependencies). `null` when not attached.
   */
  protected schedulingPlugin: SchedulerSchedulingPluginInterface | null = null;

  public constructor(
    parameters: Parameters,
    instanceName: SchedulerInstanceName,
    mapper: SchedulerParametersToStateMapper<State, Parameters>,
    recurringEventsPlugin: SchedulerRecurringEventsPluginInterface | null = null,
  ) {
    const stateFromParameters = SchedulerStore.deriveStateFromParameters(parameters);
    const displayTimezone = getDisplayTimezoneState(parameters.displayTimezone);
    const nowTimestamp = Date.now();

    const schedulerInitialState: Omit<SchedulerState<TEvent>, 'shouldEventRequireResource'> = {
      ...stateFromParameters,
      displayTimezone,
      ...(hasDataSource(parameters)
        ? { ...MOCK_EVENT_STATE, eventModelStructure: parameters.eventModelStructure ?? {} }
        : buildEventsState({
            events: parameters.events,
            eventModelStructure: parameters.eventModelStructure,
            displayTimezone,
            recurringEventsPlugin,
          })),
      ...buildResourcesState(parameters),
      preferences: DEFAULT_SCHEDULER_PREFERENCES,
      occurrencePlaceholder: null,
      editingOccurrence: null,
      copiedEvent: null,
      selection: null,
      nowTimestamp,
      pendingRecurringEventOperation: null,
      visibleResources:
        parameters.visibleResources ?? parameters.defaultVisibleResources ?? EMPTY_OBJECT,
      collapsedResources:
        parameters.collapsedResources ?? parameters.defaultCollapsedResources ?? EMPTY_OBJECT,
      visibleDate:
        parameters.visibleDate ??
        parameters.defaultVisibleDate ??
        createStartOfToday(nowTimestamp, displayTimezone),
      errors: [],
      isLoading: hasDataSource(parameters),
      pendingEventIds: EMPTY_SET,
      isSaving: false,
      eventCreationIds: EMPTY_MAP,
      recurringEventsPlugin,
      eventDeletion: getEventDeletionState(parameters.eventDeletion),
      pendingDeleteConfirmation: null,
    };

    const initialState = mapper.getInitialState(schedulerInitialState, parameters);

    super(initialState);
    this.parameters = parameters;
    this.instanceName = instanceName;
    this.mapper = mapper;

    // The edited occurrence is a snapshot, so a date change can leave its toolbar acting on an event
    // that is no longer on screen. Timestamp, not the object: a re-passed equal date is not a change.
    this.disposables.defer(
      this.registerStoreEffect(schedulerOtherSelectors.visibleTimestamp, this.stopEditing),
    );

    const timeUntilNextMinuteMs = MS_PER_MINUTE - (Date.now() % MS_PER_MINUTE);

    this.timeoutManager.startTimeout('set-now', timeUntilNextMinuteMs, () => {
      this.set('nowTimestamp', Date.now());
      this.timeoutManager.startInterval('set-now', MS_PER_MINUTE, () => {
        this.set('nowTimestamp', Date.now());
      });
    });

    if (process.env.NODE_ENV !== 'production') {
      this.initialParameters = parameters;
    }
  }

  /**
   * Returns the properties of the state that are derived from the parameters.
   * This do not contain state properties that don't update whenever the parameters update.
   */
  private static deriveStateFromParameters<TEvent extends object, TResource extends object>(
    parameters: SchedulerParameters<TEvent, TResource>,
  ) {
    const dateLocale = parameters.dateLocale ?? DEFAULT_DATE_LOCALE;
    checkDateLocale(dateLocale);
    return {
      dateLocale,
      areEventsDraggable: parameters.areEventsDraggable ?? true,
      areEventsResizable: parameters.areEventsResizable ?? true,
      canDragEventsFromTheOutside: parameters.canDragEventsFromTheOutside ?? false,
      canDropEventsToTheOutside: parameters.canDropEventsToTheOutside ?? false,
      eventColor: parameters.eventColor ?? 'teal',
      showCurrentTimeIndicator: parameters.showCurrentTimeIndicator ?? true,
      readOnly: parameters.readOnly || isDataSourceReadOnly(parameters),
      isDataSourceReadOnly: isDataSourceReadOnly(parameters),
      eventCreation: parameters.eventCreation ?? true,
    };
  }

  /**
   * The `displayTimezone` parameter as given, `"default"` when it's left out, which the writes
   * use: an all-day event made timed moves to the display timezone, and with the default one, it
   * keeps no `timezone` and follows the timezone of the system like the other events.
   * `state.displayTimezone` holds the identifier of the timezone instead.
   */
  public getDisplayTimezoneParameter = (): string => this.parameters.displayTimezone ?? 'default';

  /**
   * Updates the state of the calendar based on the new parameters provided to the root component.
   */
  public updateStateFromParameters = (parameters: Parameters) => {
    // TODO: Move the lazy loading plugin
    const updateModel: SchedulerModelUpdater<State, Parameters> = (
      mutableNewState,
      controlledProp,
      defaultProp,
    ) => {
      if (parameters[controlledProp] !== undefined) {
        mutableNewState[controlledProp] = parameters[controlledProp] as any;
      }

      if (process.env.NODE_ENV !== 'production') {
        const defaultValue = parameters[defaultProp];
        const isControlled = parameters[controlledProp] !== undefined;
        const initialDefaultValue = this.initialParameters?.[defaultProp];
        const initialIsControlled = this.initialParameters?.[controlledProp] !== undefined;

        if (initialIsControlled !== isControlled) {
          warnOnce(
            [
              `MUI X Scheduler: A component is changing the ${
                initialIsControlled ? '' : 'un'
              }controlled ${controlledProp} state of ${this.instanceName} to be ${initialIsControlled ? 'un' : ''}controlled.`,
              'Elements should not switch from uncontrolled to controlled (or vice versa).',
              `Decide between using a controlled or uncontrolled ${controlledProp} element for the lifetime of the component.`,
              "The nature of the state is determined during the first render. It's considered controlled if the value is not `undefined`.",
              'More info: https://fb.me/react-controlled-components',
            ].join('\n'),
          );
        } else if (JSON.stringify(initialDefaultValue) !== JSON.stringify(defaultValue)) {
          warnOnce(
            [
              `MUI X Scheduler: A component is changing the default ${controlledProp} state of an uncontrolled ${this.instanceName} after being initialized. `,
              `To suppress this warning opt to use a controlled ${this.instanceName}.`,
            ].join('\n'),
          );
        }
      }
    };

    const newSchedulerState = SchedulerStore.deriveStateFromParameters(
      parameters,
    ) as Partial<State>;

    // Kept out of `deriveStateFromParameters`, which has no previous state to compare against:
    // a fresh object on every call would make `update()` treat an unchanged `confirmation` as a
    // change and notify every subscriber, and `Intl` would read the system timezone again.
    newSchedulerState.eventDeletion = getEventDeletionState(
      parameters.eventDeletion,
      this.state.eventDeletion,
    );
    newSchedulerState.displayTimezone = getDisplayTimezoneState(parameters.displayTimezone, {
      parameter: this.parameters.displayTimezone,
      displayTimezone: this.state.displayTimezone,
    });

    if (
      !hasDataSource(parameters) &&
      (parameters.events !== this.parameters.events ||
        parameters.eventModelStructure !== this.parameters.eventModelStructure ||
        newSchedulerState.displayTimezone !== this.state.displayTimezone)
    ) {
      Object.assign(
        newSchedulerState,
        buildEventsState({
          events: parameters.events,
          eventModelStructure: parameters.eventModelStructure,
          displayTimezone: newSchedulerState.displayTimezone!,
          previousState: this.state,
        }),
      );
    }
    if (
      parameters.resources !== this.parameters.resources ||
      parameters.resourceModelStructure !== this.parameters.resourceModelStructure
    ) {
      Object.assign(newSchedulerState, buildResourcesState(parameters));
    }

    const { editingOccurrence } = this.state;
    if (
      editingOccurrence != null &&
      newSchedulerState.displayTimezone !== this.state.displayTimezone
    ) {
      // The surfaces read the edited occurrence in the display timezone.
      newSchedulerState.editingOccurrence = {
        ...editingOccurrence,
        occurrence: reprojectOccurrence(
          editingOccurrence.occurrence,
          newSchedulerState.displayTimezone!,
        ),
      };
    }

    updateModel(newSchedulerState, 'visibleDate', 'defaultVisibleDate');
    updateModel(newSchedulerState, 'visibleResources', 'defaultVisibleResources');
    updateModel(newSchedulerState, 'collapsedResources', 'defaultCollapsedResources');

    const newState = this.mapper.updateStateFromParameters(
      newSchedulerState,
      parameters,
      updateModel,
      this.state,
    );

    this.update(newState as State);
    this.parameters = parameters;
    this.onParametersUpdated();
  };

  /**
   * Called once `parameters` and the state are up to date with the new parameters.
   */
  protected onParametersUpdated() {}

  /**
   * Disposes the store synchronously. The React consumer (`useDisposable`)
   * handles the StrictMode double-invocation by suppressing the simulated
   * unmount, so this method does not need to defer the teardown itself.
   */
  [disposeSymbol](): void {
    if (this.disposables.disposed) {
      return;
    }
    try {
      this.disposables.dispose();
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') {
        console.error(
          'MUI X Scheduler: error while disposing the store.',
          ...unwrapSuppressedErrors(error),
        );
      }
    }
  }

  /**
   * Selects an entity, or clears the selection when called with `null`. A single
   * slice shared by every selectable type keeps the selection mutually exclusive
   * across features.
   */
  public setSelection = (selection: SchedulerSelection | null) => {
    if (isDeepEqual(this.state.selection, selection)) {
      return;
    }
    this.set('selection', selection);
  };

  /**
   * Removes the error with the given key from `state.errors`, canceling its
   * auto-dismiss timer if it was transient.
   * The key is the one carried by the matching `UserFacingError` entry.
   */
  public dismissError = (key: string) => {
    this.timeoutManager.clearTimeout(`transient-error-${key}`);
    this.transientErrorKeys.delete(key);
    this.set(
      'errors',
      this.state.errors.filter((entry) => entry.key !== key),
    );
  };

  /**
   * Runs a change that waits for the data source to accept it. Set when there is one.
   */
  protected holdSave: ((change: () => void) => SchedulerHeldSave | null) | null = null;

  /**
   * Runs a change made from a surface that stays open until it is saved. `save` is `null` when
   * there is nothing to wait for.
   */
  public saveFromSurface = <Result>(
    change: () => Result,
  ): { result: Result; save: SchedulerHeldSave | null } => {
    if (this.holdSave === null) {
      return { result: change(), save: null };
    }
    let result: Result;
    const save = this.holdSave(() => {
      result = change();
    });
    return { result: result!, save };
  };

  private nextErrorKey = 0;

  private transientErrorKeys = new Set<string>();

  /**
   * Appends an error to `state.errors`, to show it to the user. `options.error` is the original
   * failure, if any: it is logged to the console and never stored.
   * The store owns the key counter so uniqueness is enforced in one place. Does not dedupe —
   * pushing the same error twice produces two entries (intentional; e.g. a retried failure that
   * should re-display after the previous one was dismissed).
   * With `transient: true` the entry behaves as gesture feedback instead of a
   * failure that must stay until acknowledged: it replaces a previous transient
   * entry with the same code and params (refreshing its timer) rather than stacking,
   * and dismisses itself after `TRANSIENT_ERROR_DURATION_MS`.
   * With `retry`, the error shows a button to try again, and the one to close it only with
   * `isDismissible`.
   * Returns the entry's key, so the caller can `dismissError` it later.
   * @internal
   */
  public pushUserFacingError = (
    userFacingError: SchedulerUserFacingErrorDescriptor,
    options?: {
      error?: unknown;
      transient?: boolean;
      retry?: () => void;
      isDismissible?: boolean;
    },
  ): string => {
    if (options && 'error' in options) {
      this.logUserFacingError(userFacingError.code, options.error);
    }
    if (options?.transient) {
      const existing = this.state.errors.find(
        (entry) =>
          this.transientErrorKeys.has(entry.key) &&
          entry.code === userFacingError.code &&
          isDeepEqual(entry.params, userFacingError.params),
      );
      if (existing !== undefined) {
        this.dismissError(existing.key);
      }
    }
    this.nextErrorKey += 1;
    const key = String(this.nextErrorKey);
    this.set('errors', [
      ...this.state.errors,
      {
        ...userFacingError,
        key,
        ...(options?.retry && { retry: options.retry, isDismissible: options.isDismissible }),
      },
    ]);
    if (options?.transient) {
      this.transientErrorKeys.add(key);
      this.timeoutManager.startTimeout(`transient-error-${key}`, TRANSIENT_ERROR_DURATION_MS, () =>
        this.dismissError(key),
      );
    }
    return key;
  };

  /**
   * Logs the failure behind an error shown to the user.
   * @internal
   */
  public logUserFacingError = (
    code: SchedulerUserFacingErrorDescriptor['code'],
    error: unknown,
  ) => {
    console.error(`MUI X Scheduler: The user was shown the \`${code}\` error, caused by:`, error);
  };

  /**
   * Registers an effect to be run when the value returned by the selector changes.
   */
  public registerStoreEffect = <Value>(
    selector: (state: State) => Value,
    effect: (previous: Value, next: Value) => void,
  ) => {
    let previousValue = selector(this.state);

    return this.subscribe((state) => {
      const nextValue = selector(state);
      if (nextValue !== previousValue) {
        effect(previousValue, nextValue);
        previousValue = nextValue;
      }
    });
  };

  /**
   * Publishes an event to all its subscribers.
   */
  public publishEvent = <E extends SchedulerEvents>(
    name: E,
    params: SchedulerEventParameters<TEvent, E>,
  ) => {
    this.eventManager.emit(name, params);
  };

  /**
   * Subscribe to an event emitted by the store. Returns an unsubscribe function.
   */
  public subscribeEvent = <E extends SchedulerEvents>(
    eventName: E,
    handler: SchedulerEventListener<TEvent, E>,
  ): (() => void) => {
    this.eventManager.on(eventName, handler);
    return () => this.eventManager.removeListener(eventName, handler);
  };

  protected setVisibleDate = ({
    visibleDate,
    event,
    reason = 'none',
  }: {
    visibleDate: Date;
    event?: React.UIEvent | null;
    reason?: SchedulerVisibleDateChangeEventDetails['reason'];
  }) => {
    const { visibleDate: visibleDateProp, onVisibleDateChange } = this.parameters;
    const hasChange =
      visibleDate.getTime() !== schedulerOtherSelectors.visibleTimestamp(this.state);

    if (hasChange) {
      const eventDetails = createChangeEventDetails(reason, event?.nativeEvent);
      onVisibleDateChange?.(visibleDate, eventDetails);

      if (!eventDetails.isCanceled && visibleDateProp === undefined) {
        this.set('visibleDate', visibleDate);
      }
    }
  };

  /**
   * Adds, updates and / or deletes events in the calendar.
   * A batch the scheduling plugin vetoes, or that moves a date `eventModelStructure` can't write
   * back, is not applied nor emitted: the result then carries the `rejection` for the caller to
   * surface, and empty lists. `updatedEntries` are the entries as applied — the dates the plugin
   * clamped or cascaded, with every property `eventModelStructure` can't write back dropped (a
   * cascaded unwritable date makes the plugin veto the batch instead) — in `id` order
   * matching `updated`, which itself preserves the caller's own entries first, then the
   * plugin's. An entry stripped down to `{ id }` alone is still reported rather than dropped, so
   * this never returns fewer entries than `updated` had ids for. `onEventsChange` / `eventsUpdated`
   * are skipped entirely when the whole batch amounts to no real change — no deletion, no
   * creation, and every `updated` entry stripped down to `{ id }` — not just when the batch is
   * empty to begin with.
   * `skipScheduling` applies the batch without running the scheduling plugin on it, for the
   * plugin's own cascade.
   */
  protected updateEvents(
    rawParameters: UpdateEventsParameters,
    {
      skipScheduling = false,
      createdId,
    }: { skipScheduling?: boolean; createdId?: SchedulerEventId } = {},
  ) {
    const parameters = this.toCurrentEventIds(rawParameters);
    const { deleted: deletedParam, updated: updatedParam = [], created = [] } = parameters;

    const eventDetails = createChangeEventDetails('none');
    const updated = new Map(updatedParam.map((ev) => [ev.id, ev]));
    const deleted = new Set(deletedParam);

    if (process.env.NODE_ENV !== 'production') {
      for (const id of deleted) {
        if (updated.has(id)) {
          warnOnce(
            [
              `MUI X Scheduler: id "${String(id)}" appears in both \`deleted\` and \`updated\`.`,
              'These two arrays must be disjoint, otherwise the order of operations is undefined.',
            ].join('\n'),
          );
        }
      }
    }

    // Doesn't depend on the plugin at all, so checked first: letting the plugin run (and commit
    // its own side effects, like a dependency cleanup for a deleted event in the same batch) only
    // to refuse the batch a moment later for a reason that never needed it would be wrong.
    const createdDatesNotWritableRejection = this.checkCreatedDatesWritable(created);
    if (createdDatesNotWritableRejection) {
      return {
        deleted: [],
        updated: [],
        updatedEntries: [],
        created: [],
        rejection: createdDatesNotWritableRejection,
      };
    }

    // Strip unwritable properties from a resize before the plugin computes its cascade. A move
    // needs both dates, so check it as a whole after merging the plugin's changes.
    for (const [id, entry] of updated) {
      if ('start' in entry === 'end' in entry) {
        continue;
      }
      if (this.state.processedEventLookup.has(id)) {
        updated.set(id, this.removeUnwritableProperties(entry));
      }
    }

    const contributions = skipScheduling
      ? undefined
      : this.schedulingPlugin?.handleEventsUpdate({
          ...parameters,
          updated: Array.from(updated.values()),
        });
    if (contributions && 'rejected' in contributions) {
      return {
        deleted: [],
        updated: [],
        updatedEntries: [],
        created: [],
        rejection: contributions.rejection,
      };
    }
    if (contributions?.updated) {
      for (const entry of contributions.updated) {
        if (deleted.has(entry.id)) {
          continue;
        }
        // Append, never rebuild: `pasteEvent` reads the caller's entry from `.updated[0]`. Only
        // the bound(s) the contribution carries override the existing entry, so a single-bound
        // clamp can't manufacture a two-bound move.
        const existing = updated.get(entry.id);
        if (!existing) {
          updated.set(entry.id, entry);
          continue;
        }
        const merged = { ...existing };
        if ('start' in entry) {
          merged.start = entry.start;
        }
        if ('end' in entry) {
          merged.end = entry.end;
        }
        updated.set(entry.id, merged);
      }
    }

    // Only the caller's own moves can trip this: the plugin already vetoed any cascaded entry
    // carrying a date `eventModelStructure` can't write back. Refuses the whole call, not only
    // the offending entry: `updated` / `deleted` in the same call can be one edit (a recurring
    // scope split truncates the series), and applying part of it while dropping the rest would
    // corrupt the series instead of leaving it untouched.
    const datesNotWritableRejection = this.checkUpdatedDatesWritable(updated.values());
    if (datesNotWritableRejection) {
      return {
        deleted: [],
        updated: [],
        updatedEntries: [],
        created: [],
        rejection: datesNotWritableRejection,
      };
    }

    // Only now that the batch is confirmed to go ahead: a plugin side effect (e.g. the dependency
    // cleanup for a deleted event) must not have happened if either refusal above fired.
    contributions?.commit?.();

    const originalEventModelLookup = schedulerEventSelectors.modelLookup(this.state);
    const newEvents: TEvent[] = [];
    const updatedEvents: TEvent[] = [];
    const updatedFrom: TEvent[] = [];
    // Keyed by id, filled in `events`-prop order below, then read back out in `updated`'s own
    // insertion order (caller's entries first, cascaded ones appended) to build `updatedIds` /
    // `updatedEntries` — `toUpdateEventResult` reads `updatedEntries[0]` and `pasteEvent` reads
    // `updated[0]`, both expecting the caller's own entry, not whichever id the `events` prop
    // happens to list first. Holds `{ id }` alone for an entry stripped down to a no-op, so
    // `toUpdateEventResult` never has to report `{ applied: true, changes: undefined }`.
    const reportedChanges = new Map<SchedulerEventId, SchedulerEventUpdatedProperties>();
    // Unlike `reportedChanges`, only set when something was actually written — a no-op strip
    // must not trigger `onEventsChange` with an unchanged model as though it were a real update.
    let hasRealUpdate = false;

    if (deleted.size > 0 || updated.size > 0) {
      const { processedEventLookup } = this.state;
      const visitedEventIds = new Set<SchedulerEventId>();
      for (const eventModel of schedulerEventSelectors.modelList(this.state)) {
        const processedEvent = getProcessedEventOfModel(processedEventLookup, eventModel);
        // The events that are not rendered stay in the list, so the changes don't remove them.
        if (processedEvent == null) {
          newEvents.push(eventModel);
          continue;
        }
        // The events that share an id are handled once, as the last of them.
        const eventId = processedEvent.id;
        if (visitedEventIds.has(eventId)) {
          continue;
        }
        visitedEventIds.add(eventId);
        if (deleted.has(eventId)) {
          continue;
        }
        if (updated.has(eventId)) {
          const processedEvent = this.state.processedEventLookup.get(eventId)!;
          const changes = this.removeUnwritableProperties(updated.get(eventId)!);
          // Nothing survived the strip beyond `id`: a no-op, not an update.
          if (Object.keys(changes).length <= 1) {
            newEvents.push(originalEventModelLookup.get(eventId));
            reportedChanges.set(eventId, changes);
            continue;
          }
          const newEvent = getUpdatedEventModelFromChanges<TEvent>(
            originalEventModelLookup.get(eventId),
            changes,
            this.state.eventModelStructure,
            processedEvent.modelInBuiltInFormat,
            this.getDisplayTimezoneParameter(),
            this.state.recurringEventsPlugin,
            hasInvalidRRule(processedEvent, this.state.recurringEventsPlugin),
          );
          newEvents.push(newEvent);
          updatedEvents.push(newEvent);
          updatedFrom.push(originalEventModelLookup.get(eventId));
          reportedChanges.set(eventId, changes);
          hasRealUpdate = true;
        } else {
          newEvents.push(originalEventModelLookup.get(eventId));
        }
      }
    } else {
      newEvents.push(...schedulerEventSelectors.modelList(this.state));
    }

    const updatedIds: SchedulerEventId[] = [];
    const updatedEntries: SchedulerEventUpdatedProperties[] = [];
    for (const eventId of updated.keys()) {
      const changes = reportedChanges.get(eventId);
      if (changes) {
        updatedIds.push(eventId);
        updatedEntries.push(changes);
      }
    }

    const createdIds: SchedulerEventId[] = [];
    const createdEvents: TEvent[] = [];
    for (const createdEvent of created) {
      // Events created from an existing one (split, duplicate, paste) inherit its custom fields.
      const sourceId = createdEvent.extractedFromId;
      const source = sourceId == null ? undefined : originalEventModelLookup.get(sourceId);
      const processedSource =
        sourceId == null ? undefined : this.state.processedEventLookup.get(sourceId);
      const response = createEventModel(
        createdEvent,
        source,
        this.state.eventModelStructure,
        this.state.displayTimezone,
        this.state.recurringEventsPlugin,
        processedSource?.modelInBuiltInFormat,
        processedSource != null &&
          hasInvalidRRule(processedSource, this.state.recurringEventsPlugin),
        createdId,
      );
      newEvents.push(response.model);
      createdEvents.push(response.model);
      createdIds.push(response.id);
    }

    // A deletion, a real update, or a creation — not merely an `updated` entry that stripped
    // down to `{ id }` and reported as applied anyway (see `reportedChanges` above). If none of
    // these happened, there is nothing to write back — calling `onEventsChange` with an
    // unchanged list would persist a no-op as though it were a real change.
    const hasChanges = deleted.size > 0 || hasRealUpdate || createdIds.length > 0;

    if (hasChanges) {
      const usesDataSource = hasDataSource(this.parameters);
      if (process.env.NODE_ENV !== 'production') {
        if (!this.parameters.onEventsChange && !usesDataSource) {
          warnOnce(
            [
              'MUI X Scheduler: An event update was ignored because no `onEventsChange` handler nor `dataSource` is provided.',
              'The `events` prop is fully controlled, so without one of them the changes are lost and the UI does not update.',
              'Pass an `onEventsChange` handler that updates the `events` prop, provide a `dataSource`, or set `readOnly` to disable editing.',
            ].join('\n'),
          );
        }
      }

      if (!usesDataSource) {
        this.parameters.onEventsChange?.(newEvents, eventDetails);
      }

      // Lets the premium plugins (e.g., lazy loading) show and save the change.
      this.publishEvent('eventsUpdated', {
        deleted: deletedParam ?? [],
        updated: updatedEvents,
        updatedFrom,
        created: createdEvents,
      });
    }

    return {
      deleted: deletedParam ?? [],
      updated: updatedIds,
      updatedEntries,
      created: createdIds,
      rejection: null,
    };
  }

  /**
   * Replaces the temporary ids with the ones the data source gave to the events since.
   */
  private toCurrentEventIds(parameters: UpdateEventsParameters): UpdateEventsParameters {
    if (this.state.eventCreationIds.size === 0) {
      return parameters;
    }
    const toCurrentId = (id: SchedulerEventId) => schedulerEventSelectors.currentId(this.state, id);
    return {
      ...parameters,
      deleted: parameters.deleted?.map(toCurrentId),
      updated: parameters.updated?.map((event) => ({ ...event, id: toCurrentId(event.id) })),
      created: parameters.created?.map((event) =>
        event.extractedFromId == null
          ? event
          : { ...event, extractedFromId: toCurrentId(event.extractedFromId) },
      ),
    };
  }

  /**
   * Goes to today's date without changing the view.
   */
  public goToToday = (event: React.UIEvent) => {
    this.setVisibleDate({
      // Not `state.nowTimestamp`, which lags up to a minute behind.
      visibleDate: createStartOfToday(Date.now(), this.state.displayTimezone),
      event,
    });
  };

  /**
   * Goes to a specific date without changing the view.
   */
  public goToDate = (visibleDate: Date, event: React.UIEvent) => {
    this.setVisibleDate({ visibleDate, event });
  };

  /**
   * Creates a new event in the calendar.
   * Returns `undefined` when the creation was refused — see `updateEvents`.
   */
  public createEvent = (
    calendarEvent: SchedulerEventCreationProperties,
    createdId?: SchedulerEventId,
  ): SchedulerEventId | undefined => {
    if (this.state.recurringEventsPlugin == null && calendarEvent.rrule) {
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
            'Recurring events are a Premium feature: pass `features={{ recurringEvents: recurringEventsFeature }}`, with `recurringEventsFeature` imported from `@mui/x-scheduler-premium/recurring-events`, to <EventCalendarPremium />, to a premium standalone view or to <EventTimelinePremium />.',
            'See https://mui.com/x/react-scheduler/recurring-events/ for more details.',
          ].join('\n'),
        );
      }
      return this.updateEvents({ created: [{ ...calendarEvent, rrule: undefined }] }, { createdId })
        .created[0];
    }
    return this.updateEvents({ created: [calendarEvent] }, { createdId }).created[0];
  };

  /**
   * Drops from `changes` the properties `eventModelStructure` declares with a getter but no
   * setter, so an update made only of them is a no-op and `updatedEntries` reports only what was
   * written. For a date, only for a resize-style change (one bound present) — `updateEvents`
   * refuses a move outright instead of calling this.
   * Only the dates warn: a drop or the event dialog re-sends an unchanged `allDay` or `resource`
   * with every save, so dropping one doesn't mean the caller's change was lost.
   */
  private removeUnwritableProperties(
    changes: SchedulerEventUpdatedProperties,
  ): SchedulerEventUpdatedProperties {
    let result: SchedulerEventUpdatedProperties | undefined;

    for (const property of Object.keys(changes) as (keyof SchedulerEventUpdatedProperties)[]) {
      // `id` identifies the event to update, it is never written.
      if (property === 'id' || !isPropertyMissingSetter(this.state.eventModelStructure, property)) {
        continue;
      }

      if (process.env.NODE_ENV !== 'production' && (property === 'start' || property === 'end')) {
        warnOnce(
          [
            `MUI X Scheduler: An event's \`${property}\` date was not updated.`,
            `\`eventModelStructure.${property}\` declares a getter but no setter, so it cannot be written back to your event model. Add a \`setter\` to make it editable.`,
          ].join('\n'),
        );
      }

      result ??= { ...changes };
      delete result[property];
    }

    return result ?? changes;
  }

  /**
   * Refuses a creation whose date `eventModelStructure` can't write back — a new event has no old
   * date to fall back to. Checked before the scheduling plugin runs: unlike a move, this doesn't
   * depend on anything the plugin's cascade could contribute, so there's no reason to let the
   * plugin's own side effects (e.g. the dependency cleanup for a deleted event in the same batch)
   * go out first only to refuse the batch a moment later.
   */
  private checkCreatedDatesWritable(
    created: SchedulerEventCreationProperties[],
  ): SchedulerUserFacingErrorDescriptor | null {
    if (created.length === 0 || schedulerEventSelectors.canWriteEventDates(this.state)) {
      return null;
    }

    // Once, not once per created event: several refused creations in the same batch (or a
    // hundred events built with the same `eventModelStructure`) are one structural mistake, not
    // one per event — per-instance feedback is what `rejection` is for.
    if (process.env.NODE_ENV !== 'production') {
      warnOnce(
        [
          'MUI X Scheduler: An event was not created because a date could not be written back.',
          datesNotWritableReason(this.state),
        ].join('\n'),
      );
    }
    return EVENT_NOT_CREATABLE_ERROR;
  }

  /**
   * Refuses the whole `updateEvents` batch — like a scheduling veto — when a move (both bounds
   * present, per `isDatesMove`) of an updated event has a date `eventModelStructure` can't write
   * back: partially applying it would turn an intended shift into a stretch. A resize-style
   * update of the caller's own — only one bound present — isn't a move; `removeUnwritableProperties`
   * drops just the unwritable side for those instead.
   */
  private checkUpdatedDatesWritable(
    updated: Iterable<SchedulerEventUpdatedProperties>,
  ): SchedulerUserFacingErrorDescriptor | null {
    if (schedulerEventSelectors.canWriteEventDates(this.state)) {
      return null;
    }

    for (const entry of updated) {
      if (isDatesMove(entry)) {
        if (process.env.NODE_ENV !== 'production') {
          warnOnce(
            [
              'MUI X Scheduler: An event was not moved because a date could not be written back.',
              datesNotWritableReason(this.state),
            ].join('\n'),
          );
        }
        return DATES_NOT_WRITABLE_ERROR;
      }
    }

    return null;
  }

  /**
   * Updates an event in the calendar.
   * The result says whether the update was applied, with the rejection to surface
   * when the scheduling plugin vetoed it.
   */
  public updateEvent = (
    calendarEvent: SchedulerEventUpdatedProperties,
  ): SchedulerUpdateEventResult => {
    const original = schedulerEventSelectors.processedEventRequired(this.state, calendarEvent.id);
    if (this.state.recurringEventsPlugin != null && original.rrule) {
      throw new Error(
        'Scheduler: This event is recurring and cannot be updated with updateEvent(). ' +
          'Recurring events require special handling to manage series and exceptions. ' +
          'Use updateRecurringEvent() instead to update recurring events.',
      );
    }

    if (this.state.recurringEventsPlugin == null && calendarEvent.rrule != null) {
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
            'Recurring events are a Premium feature: pass `features={{ recurringEvents: recurringEventsFeature }}`, with `recurringEventsFeature` imported from `@mui/x-scheduler-premium/recurring-events`, to <EventCalendarPremium />, to a premium standalone view or to <EventTimelinePremium />.',
            'See https://mui.com/x/react-scheduler/recurring-events/ for more details.',
          ].join('\n'),
        );
      }
      // Drop the key rather than sending `undefined`, which would remove the stored rule.
      const { rrule, ...changes } = calendarEvent;
      return toUpdateEventResult(this.updateEvents({ updated: [changes] }));
    }

    return toUpdateEventResult(this.updateEvents({ updated: [calendarEvent] }));
  };

  /**
   * Updates a recurring event in the calendar.
   */
  public updateRecurringEvent = (params: UpdateRecurringEventParameters) => {
    if (this.state.recurringEventsPlugin == null) {
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            'MUI X Scheduler: Recurring events are not enabled. The recurring event update will be ignored.',
            'Recurring events are a Premium feature: pass `features={{ recurringEvents: recurringEventsFeature }}`, with `recurringEventsFeature` imported from `@mui/x-scheduler-premium/recurring-events`, to <EventCalendarPremium />, to a premium standalone view or to <EventTimelinePremium />.',
            'See https://mui.com/x/react-scheduler/recurring-events/ for more details.',
          ].join('\n'),
        );
      }
      return;
    }
    this.set('pendingRecurringEventOperation', { kind: 'update', ...params });
  };

  /**
   * Opens the recurring scope dialog to delete a recurring event.
   */
  public deleteRecurringEvent = (params: DeleteRecurringEventParameters) => {
    if (this.state.recurringEventsPlugin == null) {
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            'MUI X Scheduler: Recurring events are not enabled. The recurring event deletion will be ignored.',
            'Recurring events are a Premium feature: pass `features={{ recurringEvents: recurringEventsFeature }}`, with `recurringEventsFeature` imported from `@mui/x-scheduler-premium/recurring-events`, to <EventCalendarPremium />, to a premium standalone view or to <EventTimelinePremium />.',
            'See https://mui.com/x/react-scheduler/recurring-events/ for more details.',
          ].join('\n'),
        );
      }
      return;
    }
    this.set('pendingRecurringEventOperation', { kind: 'delete', ...params });
  };

  /**
   * Deletes an occurrence from a UI surface: a recurring one opens the scope dialog, any other
   * goes through `requestEventDeletion`. `onDelete` runs once the delete actually applied, with
   * the scope that was picked when the occurrence was recurring.
   */
  public deleteOccurrence = (
    occurrence: SchedulerRenderableEventOccurrence,
    onDelete?: (scope?: RecurringEventScope) => void,
  ) => {
    // Deleted meanwhile. Neither path can act on it, a scope confirmation reads the stored event.
    const liveEvent = schedulerEventSelectors.processedEvent(this.state, occurrence.id);
    if (liveEvent == null) {
      this.pushUserFacingError(EVENT_NOT_LOADED_ERROR, { transient: true });
      return;
    }
    const isRecurring =
      this.state.recurringEventsPlugin != null &&
      isEventOccurrence(occurrence) &&
      liveEvent.rrule != null;
    if (isRecurring) {
      this.deleteRecurringEvent({ occurrence, onSubmit: onDelete });
      return;
    }

    this.requestEventDeletion({ eventId: occurrence.id, onSubmit: onDelete });
  };

  /**
   * Applies the pending recurring event operation after the user selects a scope.
   * The armed occurrence follows a scope change onto the event it moved to; an in-place `all`
   * change that moves it off its day or edits the rule disarms it instead.
   * @param scope The selected scope, or null if canceled.
   */
  public selectRecurringEventScope = (scope: RecurringEventScope | null) => {
    const { recurringEventsPlugin, pendingRecurringEventOperation } = this.state;
    if (recurringEventsPlugin == null || pendingRecurringEventOperation == null) {
      return;
    }

    this.set('pendingRecurringEventOperation', null);
    if (scope == null) {
      return;
    }

    const { occurrence, onSubmit } = pendingRecurringEventOperation;
    const eventId =
      pendingRecurringEventOperation.kind === 'update'
        ? pendingRecurringEventOperation.changes.id
        : occurrence.id;
    // The event can leave the store between the dialog opening and the confirmation (a fetch
    // replacing the loaded range, a change of another user).
    const original = schedulerEventSelectors.processedEvent(this.state, eventId);
    if (original == null) {
      this.pushUserFacingError(EVENT_NOT_LOADED_ERROR, { transient: true });
      return;
    }
    // Nor can it be changed by scope once it lost its recurrence rule.
    if (!original.rrule) {
      this.pushUserFacingError(
        pendingRecurringEventOperation.kind === 'delete'
          ? EVENT_CHANGED_WHILE_CONFIRMING_ERROR
          : EVENT_NOT_LOADED_ERROR,
        { transient: true },
      );
      return;
    }

    let updatedEvents: UpdateEventsParameters;
    // The submitted changes, after the "all"-scope strip below — what the editing-surface sync
    // reads its start / end from, so it never resyncs to a date the model didn't actually end up
    // with.
    let changes: SchedulerEventUpdatedProperties | null = null;
    if (pendingRecurringEventOperation.kind === 'delete') {
      updatedEvents = recurringEventsPlugin.deleteRecurringEvent(original, occurrence, scope);
    } else {
      changes = pendingRecurringEventOperation.changes;
      // "all" edits the series in place off `changes.start` / `.end` (e.g. realigning `byDay`),
      // so an unwritable date has to be dealt with before the plugin computes from it, or the
      // pattern would realign to a date that was never applied. "only-this" / "this-and-following"
      // instead detach into a `created` entry, already covered by `updateEvents`'s own guard.
      if (scope === 'all') {
        // A move is refused the same way `updateEvents` refuses one directly — same check, same
        // message — and a resize is stripped the same way too.
        const rejection = this.checkUpdatedDatesWritable([changes]);
        if (rejection) {
          this.pushUserFacingError(rejection, { transient: true });
          return;
        }
        changes = this.removeUnwritableProperties(changes);
      }
      updatedEvents = recurringEventsPlugin.updateRecurringEvent(
        original,
        occurrence,
        changes,
        scope,
        this.getDisplayTimezoneParameter(),
      );
    }

    // A deletion or split can require an exception date or a new end to the original series.
    // Dropping that change would leave the old occurrence alongside its replacement.
    if (
      updatedEvents.updated?.some(
        (entry) =>
          ('exDates' in entry &&
            isPropertyMissingSetter(this.state.eventModelStructure, 'exDates')) ||
          ('rrule' in entry && isPropertyMissingSetter(this.state.eventModelStructure, 'rrule')),
      )
    ) {
      this.pushUserFacingError({ code: 'recurrenceNotWritableError' }, { transient: true });
      return;
    }

    const onSave =
      pendingRecurringEventOperation.kind === 'update'
        ? pendingRecurringEventOperation.onSave
        : undefined;
    const applyChange = () => this.updateEvents(updatedEvents);
    const {
      result: { created: createdIds, rejection },
      save,
    } = onSave ? this.saveFromSurface(applyChange) : { result: applyChange(), save: null };
    if (rejection) {
      // No other surface for the rejection; the scope dialog already closed.
      this.pushUserFacingError(rejection, { transient: true });
      return;
    }

    const reconcile = () => {
      if (changes != null) {
        this.reconcileEditingOccurrence({
          original,
          changedOccurrence: occurrence,
          changes,
          createdEvent: updatedEvents.created?.[0],
          createdEventId:
            createdIds[0] && schedulerEventSelectors.currentId(this.state, createdIds[0]),
        });
      }
    };

    if (onSave && save) {
      save.onSaved(() => {
        reconcile();
        // Not left to the surface: the reconciled occurrence can mount a new one.
        queueMicrotask(() => onSubmit?.(scope));
      });
      onSave(save);
      return;
    }

    reconcile();

    if (onSubmit) {
      queueMicrotask(() => onSubmit(scope));
    }
  };

  /**
   * Deletes an event from the calendar immediately, with no recurring scope step and no
   * confirmation: the interactive surfaces go through `deleteOccurrence` instead.
   */
  public deleteEvent = (eventId: SchedulerEventId) => {
    this.updateEvents({ deleted: [eventId] });
  };

  /**
   * Requests deletion of an event, opening the confirmation dialog when configured.
   */
  public requestEventDeletion = ({ eventId, onSubmit }: RequestEventDeletionParameters) => {
    // `eventDeletion={false}` only removes the UI affordances: a programmatic request still
    // deletes, with nothing to confirm.
    const { eventDeletion } = this.state;
    if (eventDeletion === false || !eventDeletion.confirmation) {
      this.deleteEvent(eventId);
      onSubmit?.();
      return;
    }

    this.set('pendingDeleteConfirmation', { eventId, onSubmit });
  };

  /**
   * Resolves the pending event deletion request, deleting the event if confirmed.
   */
  public resolveEventDeletion = (confirmed: boolean) => {
    const pending = this.state.pendingDeleteConfirmation;
    if (!pending) {
      return;
    }

    this.set('pendingDeleteConfirmation', null);
    if (!confirmed) {
      return;
    }

    // The event can leave the store while the dialog is open (a fetch replacing the loaded
    // range, a controlled `events` change).
    if (schedulerEventSelectors.processedEvent(this.state, pending.eventId) == null) {
      this.pushUserFacingError(EVENT_NOT_LOADED_ERROR, { transient: true });
      return;
    }

    // The confirmation was requested for a flat delete; that premise can also change while the
    // dialog is open — the event (or its resource, or the scheduler) can become read-only, or
    // gain a recurrence rule, which needs a scope choice instead.
    if (
      schedulerEventSelectors.isReadOnly(this.state, pending.eventId) ||
      schedulerEventSelectors.isRecurring(this.state, pending.eventId)
    ) {
      this.pushUserFacingError(EVENT_CHANGED_WHILE_CONFIRMING_ERROR, { transient: true });
      return;
    }

    this.deleteEvent(pending.eventId);
    pending.onSubmit?.();
  };

  /**
   * Creates an event from an event occurrence.
   * The new event will have the same properties as the original event except:
   * - the start and end dates will be those provided as parameters.
   * - the recurrence rule will be removed.
   * Returns `undefined` when the creation was refused — see `updateEvents`.
   */
  public duplicateEventOccurrence = (
    eventId: SchedulerEventId,
    start: Date,
    end: Date,
  ): SchedulerEventId | undefined => {
    const original = schedulerEventSelectors.processedEventRequired(this.state, eventId);
    const duplicatedEvent = extractStandaloneEvent(
      original,
      stringifyEventDateChanges(
        { start, end },
        original.modelInBuiltInFormat,
        this.getDisplayTimezoneParameter(),
      ),
    );
    return this.updateEvents({ created: [duplicatedEvent] }).created[0];
  };

  /**
   * Copies an event to be pasted later.
   */
  public copyEvent = (eventId: SchedulerEventId, sourceResourceId?: SchedulerResourceId) => {
    // Asserts that the event exists.
    schedulerEventSelectors.processedEventRequired(this.state, eventId);

    this.set('copiedEvent', {
      id: eventId,
      action: 'copy',
      ...(sourceResourceId != null && { sourceResourceId }),
    });
  };

  /**
   * Cuts an event to be pasted later.
   */
  public cutEvent = (eventId: SchedulerEventId, sourceResourceId?: SchedulerResourceId) => {
    // Asserts that the event exists.
    schedulerEventSelectors.processedEventRequired(this.state, eventId);

    this.set('copiedEvent', {
      id: eventId,
      action: 'cut',
      ...(sourceResourceId != null && { sourceResourceId }),
    });
  };

  private preparePaste(changes: SchedulerEventPasteProperties) {
    const { copiedEvent } = this.state;
    if (!copiedEvent) {
      return null;
    }

    const refuse = (reason: string) => ({ copiedEvent, reason });

    const original = schedulerEventSelectors.processedEvent(this.state, copiedEvent.id);
    if (!original) {
      return refuse(
        'It is not loaded anymore, for example because it was deleted or is out of the visible range of the `dataSource`.',
      );
    }

    const { displayTimezone } = this.state;
    const cleanChanges: Partial<SchedulerEventUpdatedProperties> = { ...changes };
    const allDay = cleanChanges.allDay ?? original.allDay ?? false;
    if (allDay && (cleanChanges.start != null || !original.allDay)) {
      // An all-day paste covers the days of an all-day source, or one day for a timed one, from
      // the pasted day, or from the own day of a timed source in its timezone.
      const start =
        cleanChanges.start?.getTime() ??
        toEpochMs(
          toPlainDate(original.start.epochMilliseconds, original.timezone),
          displayTimezone,
        );
      cleanChanges.start = new Date(start);
      cleanChanges.end = new Date(
        addDaysToDayStart(
          start,
          original.allDay ? getAllDayDayCount(original) : 1,
          displayTimezone,
        ),
      );
    } else if (!allDay && original.allDay) {
      // An all-day source pasted as timed starts at the pasted instant, or at the first instant of
      // its first day, and lasts the default event duration.
      const start = cleanChanges.start?.getTime() ?? original.start.epochMilliseconds;
      cleanChanges.start = new Date(start);
      const { duration, durationUnit } = schedulerEventSelectors.defaultEventDuration(this.state);
      cleanChanges.end = new Date(addDuration(start, duration, durationUnit, displayTimezone));
    } else if (cleanChanges.start != null) {
      // A timed source pasted as timed keeps its duration.
      cleanChanges.end = new Date(
        cleanChanges.start.getTime() +
          original.end.epochMilliseconds -
          original.start.epochMilliseconds,
      );
    }
    const isMovingDates = cleanChanges.start != null;

    // A change of row or all-day status must apply together with the new dates.
    const changesAllDay = allDay !== (original.allDay ?? false);
    if (changesAllDay && isPropertyMissingSetter(this.state.eventModelStructure, 'allDay')) {
      return refuse(
        'The all-day status is read-only. Add a setter to `eventModelStructure.allDay` to change it.',
      );
    }
    if (
      'resource' in cleanChanges &&
      isPropertyMissingSetter(this.state.eventModelStructure, 'resource') &&
      !isDeepEqual(
        getEventResourceIds(cleanChanges.resource),
        getEventResourceIds(original.resource),
      )
    ) {
      return refuse(
        'The resource is read-only. Add a setter to `eventModelStructure.resource` to change it.',
      );
    }

    // `null` is the documented "no resource" value, distinct from "not provided" (which keeps
    // the source's resource) — `??` would treat an explicit `resource: null` as the latter.
    const destinationResourceId = getPrimaryResourceId(
      'resource' in cleanChanges ? cleanChanges.resource : original.modelInBuiltInFormat.resource,
    );
    // A cut carries the event's own `readOnly: false` to the destination. Its source resource's
    // permissions stay behind. A copy creates an event, so the destination always decides.
    const overridesReadOnlyDestination =
      copiedEvent.action === 'cut' && original.modelInBuiltInFormat.readOnly === false;
    if (
      !overridesReadOnlyDestination &&
      schedulerResourceSelectors.isResourceReadOnly(this.state, destinationResourceId)
    ) {
      const reason =
        'The destination is read-only. Remove `areEventsReadOnly` from its resource, or `readOnly` from the scheduler, to allow it.';
      return refuse(
        copiedEvent.action === 'cut'
          ? `${reason} You can also set \`readOnly: false\` on the cut event.`
          : reason,
      );
    }

    if (
      copiedEvent.action === 'cut' &&
      isMovingDates &&
      schedulerEventSelectors.isReadOnly(this.state, copiedEvent.id)
    ) {
      return refuse(
        'The event is read-only. Remove `readOnly` from it, `areEventsReadOnly` from its resource, or `readOnly` from the scheduler, to allow it to move.',
      );
    }

    // Copy writes a whole new event. A cut only needs writable dates when it moves them.
    if (
      (copiedEvent.action === 'copy' || isMovingDates) &&
      !schedulerEventSelectors.canWriteEventDates(this.state)
    ) {
      return refuse(datesNotWritableReason(this.state));
    }

    const { recurringEventsPlugin } = this.state;
    if (recurringEventsPlugin && original.rrule && cleanChanges.start != null) {
      const recurrence = recurringEventsPlugin.getPastedRecurrence(
        original,
        cleanChanges.start.getTime(),
        allDay,
        displayTimezone,
      );
      if (recurrence == null) {
        return null;
      }
      Object.assign(cleanChanges, recurrence);
    }

    // Converting an all-day event to a timed one can change its timezone even without a rule.
    const converted = changesAllDay
      ? stringifyEventDateChanges(
          cleanChanges,
          original.modelInBuiltInFormat,
          this.getDisplayTimezoneParameter(),
          undefined,
          hasInvalidRRule(original, this.state.recurringEventsPlugin),
        )
      : {};

    for (const property of ['rrule', 'exDates', 'timezone'] as const) {
      const needsSetter = property in cleanChanges || property in converted;
      if (needsSetter && !schedulerEventSelectors.canWriteEventProperty(this.state, property)) {
        return null;
      }
    }

    return { copiedEvent, original, cleanChanges };
  }

  /**
   * Checks the grid destination without committing a scheduling cascade or consuming the clipboard.
   */
  public canPasteEvent = (changes: SchedulerEventPasteProperties) => {
    const paste = this.preparePaste(changes);
    if (!paste || 'reason' in paste) {
      return false;
    }

    if (paste.copiedEvent.action === 'copy') {
      return (
        schedulerEventSelectors.creationConfig(this.state) !== false &&
        schedulerEventSelectors.canWriteEventProperty(this.state, 'id')
      );
    }

    const result = this.schedulingPlugin?.handleEventsUpdate({
      updated: [{ id: paste.copiedEvent.id, ...paste.cleanChanges }],
    });
    return !result || !('rejected' in result);
  };

  /**
   * Pastes the copied or cut event with the provided changes.
   * An all-day event pasted as timed lasts the default event duration.
   * A cut event's own `readOnly: false` overrides a read-only destination.
   * Returns `null` when nothing was copied, the destination forbids the paste, a cut would
   * move a read-only event's own dates, a field `eventModelStructure` can't write back is
   * involved, the recurrence can't be preserved, or the scheduling plugin vetoes the paste.
   * A rejected paste keeps the clipboard. A successful paste returns the event id, keeps a copy
   * available for another paste, and clears a cut even if the dates didn't change.
   */
  public pasteEvent = (changes: SchedulerEventPasteProperties): SchedulerEventId | null => {
    const paste = this.preparePaste(changes);
    if (!paste) {
      return null;
    }

    if ('reason' in paste) {
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            `MUI X Scheduler: The event with id="${String(paste.copiedEvent.id)}" was not pasted.`,
            paste.reason,
          ].join('\n'),
        );
      }
      return null;
    }

    const { copiedEvent, original, cleanChanges } = paste;
    if (copiedEvent.action === 'cut') {
      const updatedEvent = { id: copiedEvent.id, ...cleanChanges };
      const { updated, rejection } = this.updateEvents({ updated: [updatedEvent] });
      if (rejection) {
        // No other surface for the rejection; the clipboard stays usable.
        this.pushUserFacingError(rejection, { transient: true });
        return null;
      }
      this.set('copiedEvent', null);
      return updated[0];
    }

    const { id, ...copiedEventWithoutId } = original.modelInBuiltInFormat;
    const createdEvent: SchedulerEventCreationProperties = {
      ...copiedEventWithoutId,
      ...cleanChanges,
      ...stringifyEventDateChanges(
        cleanChanges,
        original.modelInBuiltInFormat,
        this.getDisplayTimezoneParameter(),
        undefined,
        hasInvalidRRule(original, this.state.recurringEventsPlugin),
      ),
      extractedFromId: id,
    };
    return this.updateEvents({ created: [createdEvent] }).created[0];
  };

  /**
   * Updates the visible resources.
   */
  public setVisibleResources = (
    visibleResources: Record<SchedulerResourceId, boolean>,
    event: Event | undefined,
  ) => {
    const { visibleResources: visibleResourcesProp, onVisibleResourcesChange } = this.parameters;
    const hasChange = this.state.visibleResources !== visibleResources;
    if (hasChange) {
      const eventDetails = createChangeEventDetails('none', event);
      onVisibleResourcesChange?.(visibleResources, eventDetails);
      if (!eventDetails.isCanceled && visibleResourcesProp === undefined) {
        this.set('visibleResources', visibleResources);
      }
    }
  };

  /**
   * Updates the collapsed resources.
   */
  public setCollapsedResources = (
    collapsedResources: Record<SchedulerResourceId, boolean>,
    event: Event | undefined,
  ) => {
    const { collapsedResources: collapsedResourcesProp, onCollapsedResourcesChange } =
      this.parameters;
    const hasChange = this.state.collapsedResources !== collapsedResources;
    if (hasChange) {
      const eventDetails = createChangeEventDetails('none', event);
      onCollapsedResourcesChange?.(collapsedResources, eventDetails);
      if (!eventDetails.isCanceled && collapsedResourcesProp === undefined) {
        this.set('collapsedResources', collapsedResources);
      }
    }
  };

  /**
   * Toggles the collapsed state of a single resource.
   */
  public toggleResourceCollapse = (resourceId: SchedulerResourceId, event: Event | undefined) => {
    const isCollapsed = this.state.collapsedResources[resourceId] === true;
    const nextCollapsedResources = { ...this.state.collapsedResources };
    if (isCollapsed) {
      delete nextCollapsedResources[resourceId];
    } else {
      nextCollapsedResources[resourceId] = true;
    }
    this.setCollapsedResources(nextCollapsedResources, event);
  };

  /**
   * Sets the occurrence placeholder to render while creating a new event or dragging an existing event occurrence.
   */
  public setOccurrencePlaceholder = (
    newPlaceholder: SchedulerOccurrencePlaceholder | null,
    event?: Event,
  ) => {
    if (!fastObjectShallowCompare(this.state.occurrencePlaceholder, newPlaceholder)) {
      this.occurrencePlaceholderEvent = newPlaceholder == null ? undefined : event;
      this.set('occurrencePlaceholder', newPlaceholder);
    }
  };

  /**
   * Native event that initiated the current placeholder, forwarded to `onEventEditingStart`
   * when the creation flow reaches `startEditing` (which runs in an effect, past the DOM event).
   */
  private occurrencePlaceholderEvent: Event | undefined;

  private editingSessionCount = 0;

  /**
   * Runs `onEventEditingStart` right before the editing surface (dialog or drawer) opens. Arming
   * does not go through here — only the transitions that actually open the surface do.
   * Returns `false` when the handler canceled, cleaning up a pending creation draft.
   */
  private requestEditingStart(
    occurrence: SchedulerRenderableEventOccurrence,
    event?: Event,
    trigger?: HTMLElement,
    anchor?: HTMLElement,
  ): boolean {
    const isCreation = this.state.occurrencePlaceholder?.type === 'creation';
    // Callers whose trigger a cancellation would unmount pass a dedicated `anchor` that survives it;
    // everywhere else the trigger doubles as the positioning anchor.
    const resolvedAnchor = anchor ?? trigger;
    // The casts encode the runtime correlation the type system can't prove: a creation always
    // edits the draft placeholder, anything else edits a real occurrence.
    let eventDetails: SchedulerEventEditingStartEventDetails;
    if (isCreation) {
      eventDetails = createChangeEventDetails(
        'creation',
        event ?? this.occurrencePlaceholderEvent,
        trigger,
        {
          occurrence: occurrence as SchedulerEventOccurrencePlaceholder,
          anchor: resolvedAnchor,
        },
      );
    } else {
      // The dialog renders view-only content for read-only occurrences — surface that as its own reason.
      const reason = schedulerEventSelectors.isReadOnly(this.state, occurrence.id)
        ? 'view'
        : 'edit';
      eventDetails = createChangeEventDetails(reason, event, trigger, {
        occurrence: occurrence as SchedulerEventOccurrence,
        anchor: resolvedAnchor,
      });
    }
    this.parameters.onEventEditingStart?.(occurrence, eventDetails);
    if (eventDetails.isCanceled) {
      // Canceled during a creation: the draft placeholder already exists — drop it.
      if (isCreation) {
        this.setOccurrencePlaceholder(null);
      }
      return false;
    }
    return true;
  }

  /**
   * Marks an occurrence (existing or creation draft) as the one being edited, running
   * `onEventEditingStart` first when the mode opens the editing surface.
   * Returns `false` when the handler canceled and nothing was recorded.
   * Repeat calls for an occurrence already open in the surface are no-ops that return `true`.
   */
  public startEditing = (
    occurrence: SchedulerRenderableEventOccurrence,
    mode: SchedulerEditingMode = 'edit',
    event?: Event,
    trigger?: HTMLElement,
    anchor?: HTMLElement,
  ): boolean => {
    const current = this.state.editingOccurrence;
    // Creation effects re-run on placeholder churn: once the surface is open for this occurrence,
    // repeat calls are no-ops so the consumer callback stays one-shot per activation.
    if (mode === 'edit' && current?.mode === 'edit' && current.occurrence.key === occurrence.key) {
      return true;
    }
    if (mode === 'edit' && !this.requestEditingStart(occurrence, event, trigger, anchor)) {
      return false;
    }
    this.editingSessionCount += 1;
    this.set('editingOccurrence', { sessionId: this.editingSessionCount, occurrence, mode });
    return true;
  };

  /**
   * Switches the edited occurrence between the armed state (toolbar + resize) and the editing form,
   * keeping the same occurrence. No-op when nothing is being edited.
   */
  public setEditingMode = (
    mode: SchedulerEditingMode,
    event?: Event,
    trigger?: HTMLElement,
    anchor?: HTMLElement,
  ) => {
    const { editingOccurrence } = this.state;
    if (editingOccurrence == null || editingOccurrence.mode === mode) {
      return;
    }
    // Armed → edit opens the surface (e.g. the armed toolbar's Edit action). Canceling disarms:
    // the armed state keeps document-wide guards (scroll block, outside-pointer capture) that must
    // not stay active under the custom UI the consumer opens instead.
    if (
      mode === 'edit' &&
      !this.requestEditingStart(editingOccurrence.occurrence, event, trigger, anchor)
    ) {
      this.stopEditing();
      return;
    }
    // The armed snapshot carries the occurrence identity; the rule is the event's and may
    // predate a scope change (a split rewrites it), so the editor reads it from the store.
    let { occurrence } = editingOccurrence;
    const liveEvent = schedulerEventSelectors.processedEvent(this.state, occurrence.id);
    if (mode === 'edit' && liveEvent != null && isEventOccurrence(occurrence)) {
      occurrence = { ...occurrence, rrule: liveEvent.rrule };
    }
    this.set('editingOccurrence', { ...editingOccurrence, occurrence, mode });
  };

  /**
   * Refreshes the edited occurrence's times so a later edit (e.g. opening the form from the
   * armed toolbar) reflects a just-committed change such as a resize. A bound left out keeps its
   * current value. No-op when nothing is being edited.
   */
  public setEditingOccurrenceTimes = (
    changes: Pick<SchedulerEventUpdatedProperties, 'start' | 'end' | 'allDay'>,
  ) => {
    const { editingOccurrence, displayTimezone } = this.state;
    if (editingOccurrence == null) {
      return;
    }
    const { occurrence } = editingOccurrence;
    const { start, end } = changes;
    const allDay = changes.allDay ?? occurrence.allDay;
    const liveEvent = schedulerEventSelectors.processedEvent(this.state, occurrence.id);
    const displayBounds = getEditedBounds(
      start?.getTime(),
      end?.getTime(),
      occurrence,
      allDay,
      isEventOccurrence(occurrence) ? occurrence.timezone : 'default',
      displayTimezone,
    );
    const becomesAllDay = allDay && !occurrence.allDay;
    const bounds = {
      start:
        start == null && !becomesAllDay
          ? occurrence.start
          : toZonedDateTime(displayBounds.start, displayTimezone),
      end:
        end == null && !becomesAllDay
          ? occurrence.end
          : toZonedDateTime(displayBounds.end, displayTimezone),
    };
    this.set('editingOccurrence', {
      ...editingOccurrence,
      modelBounds:
        liveEvent == null
          ? undefined
          : { start: liveEvent.start.epochMilliseconds, end: liveEvent.end.epochMilliseconds },
      occurrence: {
        ...occurrence,
        ...bounds,
        allDay,
        // An all-day event made timed moves to the display timezone.
        ...(isEventOccurrence(occurrence) && occurrence.allDay && !allDay
          ? { timezone: this.getDisplayTimezoneParameter() }
          : {}),
      },
    });
  };

  /**
   * Keeps the armed occurrence in sync after a confirmed recurring scope change: it follows the
   * occurrence onto the event `only-this` / `this-and-following` created, stays in place on an
   * `all` change that keeps the occurrence on its day and leaves the rule alone, and is dropped
   * otherwise. No-op when the changed occurrence is not the armed one.
   */
  private reconcileEditingOccurrence = (parameters: {
    original: SchedulerProcessedEvent;
    /** The changed occurrence. */
    changedOccurrence: SchedulerEventOccurrence;
    /** The submitted changes. */
    changes: SchedulerEventUpdatedProperties;
    createdEvent: SchedulerEventCreationProperties | undefined;
    createdEventId: SchedulerEventId | undefined;
  }) => {
    const { original, changedOccurrence, changes, createdEvent, createdEventId } = parameters;
    const { displayTimezone } = this.state;
    const dayTimezone = getDayTimezone(original, displayTimezone);
    const occurrenceStart = changedOccurrence.start.epochMilliseconds;
    const occurrence = this.state.editingOccurrence?.occurrence;
    // Only the armed occurrence follows its own change, else a sibling drag hijacks the surface.
    if (
      occurrence == null ||
      !isEventOccurrence(occurrence) ||
      occurrence.key !== getRecurringOccurrenceKey(original.id, occurrenceStart, dayTimezone)
    ) {
      return;
    }

    const occurrenceEnd = getOccurrenceEnd({ event: original, occurrenceStart, displayTimezone });
    const targetsCreatedEvent = createdEvent != null && createdEventId != null;
    // In place, the pattern decides where a day or rule change lands: only a change that keeps
    // the occurrence on its own day can keep the surface armed.
    const allDay = changes.allDay ?? occurrence.allDay;
    const nextDayTimezone = getDayTimezone(original, displayTimezone, allDay);
    const changedStart = changes.start?.getTime();
    const changedEnd = changes.end?.getTime();
    const bounds: [number | undefined, number][] = [
      [changedStart, occurrenceStart],
      [
        changedEnd === undefined ? undefined : getLastInstant(changedEnd, allDay),
        getLastInstant(occurrenceEnd, original.allDay),
      ],
    ];
    const staysOnItsDay = bounds.every(
      ([changed, current]) =>
        changed === undefined ||
        toLocalDayNumber(current, dayTimezone) === toLocalDayNumber(changed, nextDayTimezone),
    );
    const keepsIdentity =
      targetsCreatedEvent ||
      (!Object.prototype.hasOwnProperty.call(changes, 'rrule') && staysOnItsDay);
    if (!keepsIdentity) {
      this.stopEditing();
      return;
    }

    const displayBounds = getEditedBounds(
      changedStart,
      changedEnd,
      occurrence,
      allDay,
      dayTimezone,
      displayTimezone,
    );
    const becomesAllDay = allDay && !occurrence.allDay;
    this.repointEditingOccurrence({
      eventId: targetsCreatedEvent ? createdEventId : original.id,
      start:
        changedStart == null && !becomesAllDay
          ? occurrence.start.epochMilliseconds
          : displayBounds.start,
      end:
        changedEnd == null && !becomesAllDay ? occurrence.end.epochMilliseconds : displayBounds.end,
      allDay,
      isRecurring: targetsCreatedEvent ? createdEvent.rrule != null : true,
    });
  };

  /**
   * Re-points the edited occurrence after a confirmed recurring scope change, so the action toolbar
   * and the selection highlight follow it instead of its now-stale key: onto the freshly-created
   * event for `only-this` / `this-and-following`, or in place for `all`. No-op when nothing is
   * being edited.
   */
  private repointEditingOccurrence = (parameters: {
    eventId: SchedulerEventId;
    /** The timestamps of the occurrence bounds, read in the display timezone. */
    start: number;
    end: number;
    allDay: boolean | undefined;
    isRecurring: boolean;
  }) => {
    const { eventId, start, end, allDay, isRecurring } = parameters;
    const { editingOccurrence, displayTimezone } = this.state;
    if (editingOccurrence == null) {
      return;
    }
    const { occurrence } = editingOccurrence;
    let timezone = isEventOccurrence(occurrence) ? occurrence.timezone : 'default';
    if (occurrence.allDay && !allDay) {
      // An all-day event made timed moves to the display timezone.
      timezone = this.getDisplayTimezoneParameter();
    }
    const repointed = {
      id: eventId,
      key: isRecurring
        ? // Keyed on the day of the occurrence, like the occurrence expansion.
          getRecurringOccurrenceKey(
            eventId,
            start,
            getDayTimezone({ allDay, timezone }, displayTimezone),
          )
        : getOccurrenceKey(eventId),
      start: toZonedDateTime(start, displayTimezone),
      end: toZonedDateTime(end, displayTimezone),
      allDay,
    };
    this.set('editingOccurrence', {
      ...editingOccurrence,
      occurrence: isEventOccurrence(occurrence)
        ? {
            ...occurrence,
            ...repointed,
            timezone,
            // Cleared by a `only-this` detach so the surface reads as non-recurring; otherwise
            // the rule is the series' and the editor refreshes it from the store when it opens.
            rrule: isRecurring ? occurrence.rrule : undefined,
          }
        : { ...occurrence, ...repointed },
    });
  };

  /**
   * The state once the data source replaced the ids of events it created.
   */
  public getReplacedEventIdsState(ids: ReadonlyMap<SchedulerEventId, SchedulerEventId>) {
    if (ids.size === 0) {
      return null;
    }
    const { copiedEvent, editingOccurrence, eventCreationIds } = this.state;
    const copiedEventId = copiedEvent && ids.get(copiedEvent.id);
    const occurrence = editingOccurrence?.occurrence;
    const editedEventId = occurrence && ids.get(occurrence.id);
    const newCreationIds = new Map(eventCreationIds);
    ids.forEach((id, creationId) => newCreationIds.set(id, creationId));
    return {
      eventCreationIds: newCreationIds,
      ...(copiedEvent &&
        copiedEventId != null && { copiedEvent: { ...copiedEvent, id: copiedEventId } }),
      ...(occurrence &&
        editedEventId !== undefined && {
          editingOccurrence: {
            ...editingOccurrence,
            occurrence: {
              ...occurrence,
              id: editedEventId,
              key: replaceOccurrenceKeyId(occurrence, editedEventId),
            },
          },
        }),
    };
  }

  /** Clears editing state and dismisses any in-progress event creation / live preview. */
  public stopEditing = () => {
    this.set('editingOccurrence', null);
    this.setOccurrencePlaceholder(null);
  };

  /**
   * Builds the imperative actions exposed through the `actionsRef` prop of the scheduler components.
   */
  public buildActions(): SchedulerActions {
    return {
      setVisibleDate: (visibleDate) =>
        this.setVisibleDate({ visibleDate, reason: 'imperative-action' }),
    };
  }
}
