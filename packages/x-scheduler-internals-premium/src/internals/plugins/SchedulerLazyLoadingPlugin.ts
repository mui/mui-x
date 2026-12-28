import { DisposableStack, disposeSymbol } from '@mui/x-internals/disposable';
import type {
  SchedulerChangeErrors,
  SchedulerEventParameters,
  SchedulerHeldSave,
  SchedulerParameters,
  SchedulerSaveOutcome,
  SchedulerState,
  SchedulerStore,
} from '@mui/x-scheduler-internals/internals';
import {
  buildEventsState,
  getEventPropertyStructure,
  getOccurrenceEnd,
  getOccurrencePlainDate,
  getOccurrenceStart,
  getProcessedEventFromModel,
  MS_PER_DAY,
} from '@mui/x-scheduler-internals/internals';
import { isDeepEqual } from '@mui/x-internals/isDeepEqual';
import { warnOnce } from '@mui/x-internals/warning';
import type { SchedulerEvent, SchedulerEventId } from '@mui/x-scheduler-internals/models';
import { schedulerEventSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import type {
  SchedulerDataSource,
  SchedulerDataSourceDependenciesCapability,
  SchedulerDataSourceDependenciesResult,
  SchedulerDataSourceEventsResult,
  SchedulerDataSourcePersistResult,
  SchedulerDataSourceQuery,
  SchedulerDataSourceRequest,
  SchedulerDependenciesParameters,
  SchedulerDependency,
  SchedulerDependencyId,
  SchedulerLazyLoadingParameters,
} from '../../models';
import type { TimeRange } from '../data-source/ranges';
import { areDependenciesFromSource } from '../data-source/areDependenciesFromSource';
import type { SchedulerCachedDataSource } from '../data-source/createCachedDataSource';
import { isPromise, readDependencies, readEvents } from '../data-source/readResult';
import {
  applyChanges,
  copyChanges,
  getDependencyId,
  renameDependencyEvents,
  settleChanges,
  toModelChanges,
} from '../data-source/changes';
import type { LoadedData, ModelChanges, SettledChanges } from '../data-source/changes';
import { rebaseCopy, rebaseUpdates, resolveWrite } from '../data-source/pendingWrites';
import type {
  MergeModel,
  PendingListChanges,
  PendingUpdate,
  PendingWrite,
} from '../data-source/pendingWrites';

const EMPTY_RESULT = { events: [], dependencies: [] };

/**
 * What belongs to one `dataSource`, so replacing it never mixes the data of both.
 */
interface SourceSession<TEvent extends object> {
  source: SchedulerDataSource<TEvent>;
  /**
   * What the source returned for the last loaded range, with the changes it saved since.
   */
  loaded: LoadedData<TEvent>;
  pendingWrites: PendingWrite<TEvent>[];
}

const TIME_PROPERTIES = ['start', 'end', 'allDay'] as const;

const OCCURRENCE_TIME_PROPERTIES = [...TIME_PROPERTIES, 'timezone'] as const;

interface LoadRequest<TEvent extends object> {
  key: string;
  controller: AbortController;
  /**
   * Whether the source changed after the request was sent.
   */
  isOutdated: boolean;
  /**
   * The changes saved since the request was sent, which its response can miss.
   */
  saved: ModelChanges<TEvent>[];
}

export function getDateRangeKey(range: TimeRange): string {
  return `${range.start}:${range.end}`;
}

/**
 * Loads the visible range from the `dataSource` and saves the changes.
 *
 * Holds what the source returned, and shows it with the pending changes applied on top. Undoing a
 * change is dropping it from the pending ones, so it never touches another change nor a range
 * loaded meanwhile. The changes are saved one after the other.
 */
export class SchedulerLazyLoadingPlugin<
  TEvent extends object,
  State extends SchedulerState,
  Parameters extends SchedulerParameters<TEvent, any> &
    SchedulerLazyLoadingParameters<TEvent> &
    SchedulerDependenciesParameters,
> {
  declare protected store: SchedulerStore<TEvent, any, State, Parameters>;

  protected readonly disposables = new DisposableStack();

  private session: SourceSession<TEvent> | null = null;

  /**
   * What `hasSourceDependencies` returned for the previous parameters.
   */
  declare private usesSourceDependencies: boolean;

  private loadedKey: string | null = null;

  private request: LoadRequest<TEvent> | null = null;

  /**
   * The write of the current tick, not sent yet. An action can change the events and the
   * dependencies, which are saved together.
   */
  private unsentWrite: PendingWrite<TEvent> | null = null;

  private loadErrorKey: string | null = null;

  /**
   * The errors of the saves, with what each one was changing.
   */
  private saveErrors = new Map<string, Set<string>>();

  private isFetchScheduled = false;

  constructor(store: SchedulerStore<TEvent, any, State, Parameters>) {
    this.store = store;

    const { dataSource } = store.parameters;
    if (dataSource) {
      this.session = { source: dataSource, loaded: EMPTY_RESULT, pendingWrites: [] };
      this.usedSources.add(dataSource);
    }
    this.usesSourceDependencies = this.hasSourceDependencies();
    this.warnIgnoredParameters();
    this.disposables.defer(() => this.stopListening());
    this.disposables.defer(store.subscribeEvent('eventsUpdated', this.handleEventsUpdated));
    this.disposables.defer(() => {
      this.request?.controller.abort();
      this.request = null;
    });
  }

  [disposeSymbol](): void {
    this.disposables.dispose();
  }

  /**
   * Starts listening to the changes of the source. Not in the constructor, which also runs on the
   * server and for renders React throws away.
   */
  private subscribeToSource() {
    if (this.unsubscribeFromSource === null && this.session?.source.subscribe) {
      try {
        this.unsubscribeFromSource = this.session.source.subscribe('change', this.reload);
      } catch (error) {
        console.error(
          'MUI X Scheduler: `dataSource.subscribe()` failed, so the changes made outside of the component are not displayed.',
          error,
        );
        this.unsubscribeFromSource = () => {};
      }
    }
  }

  private unsubscribeFromSource: (() => void) | null = null;

  private stopListening() {
    const unsubscribe = this.unsubscribeFromSource;
    this.unsubscribeFromSource = null;
    try {
      unsubscribe?.();
    } catch (error) {
      console.error(
        'MUI X Scheduler: The function returned by `dataSource.subscribe()` failed, so the previous source can still notify its changes.',
        error,
      );
    }
  }

  /**
   * Loads the range from the new source when the `dataSource` parameter changes, or goes back to
   * the `events` when it is removed.
   */
  public handleParametersUpdated() {
    const dataSource = this.store.parameters.dataSource || undefined;
    this.warnIgnoredParameters();
    if (dataSource === this.session?.source) {
      this.sourceChangeCount = 0;
      const hadSourceDependencies = this.usesSourceDependencies;
      this.usesSourceDependencies = this.hasSourceDependencies();
      if (this.session && this.usesSourceDependencies && !hadSourceDependencies) {
        // The `dependencies` prop was removed.
        this.session.loaded = { ...this.session.loaded, dependencies: [] };
        this.publish();
        this.loadVisibleRange();
      }
      return;
    }
    // An app can switch between sources it keeps.
    this.sourceChangeCount =
      dataSource && this.usedSources.has(dataSource) ? 0 : this.sourceChangeCount + 1;
    if (dataSource) {
      this.usedSources.add(dataSource);
    }
    if (process.env.NODE_ENV !== 'production' && this.sourceChangeCount >= 3) {
      warnOnce(
        [
          'MUI X Scheduler: The `dataSource` changed on every one of the last renders.',
          'Each change loads the events again and drops what the user is editing, which can end in an infinite loop.',
          'Create the `dataSource` outside of the component, or memoize it with `React.useMemo()`.',
        ].join('\n'),
      );
    }
    // The saves of the previous source go on: their errors are displayed, their events are not.
    this.session = dataSource
      ? { source: dataSource, loaded: EMPTY_RESULT, pendingWrites: [] }
      : null;
    this.usesSourceDependencies = this.hasSourceDependencies();
    this.request?.controller.abort();
    this.request = null;
    this.loadedKey = null;
    this.unsentWrite = null;
    this.writesBeforeReload.clear();
    this.stopListening();
    this.dismissSaveErrors();
    this.dismissLoadError();
    // The events of the two sources can have the same ids.
    this.store.stopEditing();
    this.store.selectRecurringEventScope(null);
    this.store.resolveEventDeletion(false);
    this.store.set('copiedEvent', null);
    this.store.set('eventCreationIds', new Map());
    if (this.session) {
      this.publish();
      this.loadVisibleRange();
      return;
    }
    this.updateEventsState(this.store.parameters.events, {
      isLoading: false,
      pendingEventIds: new Set(),
      isSaving: false,
    });
  }

  /**
   * How many updates in a row changed the source to a new one.
   */
  private sourceChangeCount = 0;

  private usedSources = new WeakSet<object>();

  private warnIgnoredParameters() {
    const { dataSource, events, onEventsChange, onDependenciesChange } = this.store.parameters;
    if (process.env.NODE_ENV === 'production' || !dataSource) {
      return;
    }
    if (events && events.length > 0) {
      warnOnce(
        [
          'MUI X Scheduler: `events` is ignored when there is a `dataSource`.',
          'Only the events of the data source are displayed.',
          'Return them from `dataSource.getEvents()`, or remove one of the two.',
        ].join('\n'),
      );
    }
    if ('persistEvents' in dataSource) {
      warnOnce(
        [
          'MUI X Scheduler: `dataSource.persistEvents` is not supported anymore, so it is never called.',
          'The changes are saved by `dataSource.capabilities.editing.persist()`, and the events are read-only without it.',
          'Move the saving logic there.',
        ].join('\n'),
      );
    }
    const ignored = [
      onEventsChange && 'onEventsChange',
      onDependenciesChange && this.hasSourceDependencies() && 'onDependenciesChange',
    ].filter(Boolean);
    if (ignored.length > 0) {
      const names = ignored.map((name) => `\`${name}\``).join(', ');
      warnOnce(
        [
          `MUI X Scheduler: ${names} is not called when there is a \`dataSource\`.`,
          'The changes are only sent to its `capabilities.editing.persist()`.',
          'Handle them there, or remove the `dataSource`.',
        ].join('\n'),
      );
    }
  }

  /**
   * The range to load, or `null` when there is nothing to load yet.
   */
  protected getVisibleRange(): TimeRange | null {
    return null;
  }

  private loadVisibleRange() {
    const range = this.getVisibleRange();
    if (range !== null) {
      this.loadRange(range);
    }
  }

  private readProperty<Key extends keyof SchedulerEvent>(
    event: TEvent,
    property: Key,
  ): SchedulerEvent[Key] {
    const entry = getEventPropertyStructure(this.store.parameters.eventModelStructure, property);
    return entry ? (entry.getter(event) as SchedulerEvent[Key]) : (event as any)[property];
  }

  /**
   * Returns the event as is when its model cannot store the property.
   */
  private writeProperty<Key extends keyof SchedulerEvent>(
    event: TEvent,
    property: Key,
    value: SchedulerEvent[Key],
  ): TEvent {
    // The setters can mutate the model they receive.
    const copy: any = { ...event };
    const entry = getEventPropertyStructure(this.store.parameters.eventModelStructure, property);
    if (entry) {
      return entry.setter ? (entry.setter as any)(copy, value) : event;
    }
    if (value === undefined) {
      delete copy[property];
    } else {
      copy[property] = value;
    }
    return copy;
  }

  private getEventId = (event: TEvent): SchedulerEventId => this.readProperty(event, 'id');

  private isChanged = ({ before, after }: PendingUpdate<TEvent>, property: keyof SchedulerEvent) =>
    !isDeepEqual(this.readProperty(before, property), this.readProperty(after, property));

  /**
   * The user picked the start and the end together, even when only one of them changed, and an
   * exception adds a date to the ones of the series.
   */
  private mergeEvent: MergeModel<TEvent> = (model, base, update) => {
    let merged = model;
    if (TIME_PROPERTIES.some((property) => this.isChanged(update, property))) {
      for (const property of TIME_PROPERTIES) {
        merged = this.writeProperty(merged, property, this.readProperty(update.after, property));
      }
    }
    if (this.isChanged(update, 'exDates')) {
      merged = this.writeProperty(merged, 'exDates', this.mergeExDates(base, update));
    }
    return merged;
  };

  private mergeExDates(base: TEvent, update: Pick<PendingUpdate<TEvent>, 'before' | 'after'>) {
    const [baseDates, before, after] = [base, update.before, update.after].map(
      (event) => this.readProperty(event, 'exDates') ?? [],
    );
    const has = (dates: readonly unknown[], date: unknown) =>
      dates.some((other) => isDeepEqual(other, date));
    return [
      ...baseDates.filter((date) => has(after, date) || !has(before, date)),
      ...after.filter((date) => !has(before, date) && !has(baseDates, date)),
    ];
  }

  /**
   * Updates an event taken out of a series once the change of the series it was made on is settled,
   * so it does not keep a value the source rejected.
   */
  private rebaseExtractedEvent(event: TEvent, before: TEvent, after: TEvent): TEvent {
    const update = { id: this.getEventId(after), before, after };
    let rebased = rebaseCopy(event, before, after);
    const write = <Key extends keyof SchedulerEvent>(property: Key, value: SchedulerEvent[Key]) => {
      if (!isDeepEqual(this.readProperty(rebased, property), value)) {
        rebased = this.writeProperty(rebased, property, value);
      }
    };
    if (OCCURRENCE_TIME_PROPERTIES.some((property) => this.isChanged(update, property))) {
      const times = this.getRebasedTimes(event, before, after);
      for (const property of OCCURRENCE_TIME_PROPERTIES) {
        write(property, times ? times[property] : this.readProperty(event, property));
      }
    }
    if (this.isChanged(update, 'exDates')) {
      // Only a series split from the other one has exception dates.
      const isSeries = this.readProperty(event, 'rrule') != null;
      write(
        'exDates',
        isSeries ? this.mergeExDates(event, update) : this.readProperty(event, 'exDates'),
      );
    }
    return rebased;
  }

  /**
   * The times that the occurrence of `before` in `event` has in `after`, or `null` when the user
   * changed them or `after` has no occurrence on that day.
   */
  private getRebasedTimes(event: TEvent, before: TEvent, after: TEvent) {
    const { displayTimezone, recurringEventsPlugin } = this.store.state;
    const [extracted, seriesBefore, seriesAfter] = [event, before, after].map((model) =>
      getProcessedEventFromModel(
        model,
        this.store.parameters.eventModelStructure,
        displayTimezone,
        recurringEventsPlugin,
      ),
    );
    if (!recurringEventsPlugin || !extracted || !seriesBefore?.rrule || !seriesAfter?.rrule) {
      return null;
    }
    const start = getOccurrenceStart(extracted, displayTimezone);
    const end = getOccurrenceEnd({ event: extracted, occurrenceStart: start, displayTimezone });
    const occurrence = recurringEventsPlugin
      .getOccurrencesForVisibleDays(seriesBefore, start, start, displayTimezone)
      .find((other) => getOccurrenceStart(other, displayTimezone) === start);
    if (
      !occurrence ||
      Boolean(extracted.allDay) !== Boolean(seriesBefore.allDay) ||
      end !== getOccurrenceEnd({ event: seriesBefore, occurrenceStart: start, displayTimezone })
    ) {
      return null;
    }
    const day = getOccurrencePlainDate(occurrence);
    const rebasedOccurrence = recurringEventsPlugin
      .getOccurrencesForVisibleDays(
        seriesAfter,
        start - MS_PER_DAY,
        start + MS_PER_DAY,
        displayTimezone,
      )
      .find((other) => getOccurrencePlainDate(other).equals(day));
    if (!rebasedOccurrence) {
      return null;
    }
    const [created] = recurringEventsPlugin.updateRecurringEvent(
      seriesAfter,
      rebasedOccurrence,
      { id: seriesAfter.id },
      'only-this',
      displayTimezone,
    ).created!;
    return created as Pick<SchedulerEvent, (typeof OCCURRENCE_TIME_PROPERTIES)[number]>;
  }

  /**
   * Shows what the source already holds for the first render, if it holds all of the range.
   */
  public showInitialEvents(range: TimeRange) {
    try {
      const loaded = this.readInitialData(this.toQuery(range));
      if (loaded !== null) {
        this.showLoaded(loaded, getDateRangeKey(range));
      }
    } catch (error) {
      console.error(
        'MUI X Scheduler: `dataSource.getInitialEvents()` failed, so the range is loaded with `dataSource.getEvents()` instead.',
        error,
      );
    }
  }

  private readInitialData(query: SchedulerDataSourceQuery): LoadedData<TEvent> | null {
    const { source } = this.session ?? {};
    const result = source?.getInitialEvents?.({ query });
    if (!result) {
      return null;
    }
    if (!this.hasSourceDependencies()) {
      return { events: result.events };
    }
    const links = source!.capabilities!.dependencies!.getInitialDependencies?.({ query });
    return links ? { events: result.events, dependencies: links.dependencies } : null;
  }

  /**
   * Shows the data of a range. When it cannot be read, throws and keeps the previous one, for the
   * next updates not to fail too.
   */
  private showLoaded(loaded: LoadedData<TEvent>, key: string) {
    const session = this.session!;
    const previous = session.loaded;
    session.loaded = loaded;
    try {
      this.publish({ isLoading: false });
    } catch (error) {
      session.loaded = previous;
      throw error;
    }
    this.loadedKey = key;
  }

  private toQuery(range: TimeRange): SchedulerDataSourceQuery {
    return {
      range: { start: new Date(range.start), end: new Date(range.end) },
      displayTimezone: this.store.state.displayTimezone,
    };
  }

  /**
   * Coalesces multiple calls within the same tick into one microtask, which reads the visible
   * range.
   */
  protected scheduleFetch = () => {
    if (this.isFetchScheduled) {
      return;
    }
    this.isFetchScheduled = true;

    queueMicrotask(() => {
      this.isFetchScheduled = false;
      if (!this.disposables.disposed) {
        this.loadVisibleRange();
      }
    });
  };

  /**
   * Loads the events of a range, which spans whole days of the display timezone.
   */
  public loadRange = (range: TimeRange) => {
    if (this.disposables.disposed || !this.session) {
      return;
    }
    this.request?.controller.abort();
    const request: LoadRequest<TEvent> = {
      key: getDateRangeKey(range),
      controller: new AbortController(),
      isOutdated: false,
      saved: [],
    };
    this.request = request;
    // After setting the request: a source can call its listener when subscribing.
    this.subscribeToSource();
    request.isOutdated = false;

    let response: LoadedData<TEvent> | Promise<LoadedData<TEvent>>;
    try {
      response = this.loadFromSource(this.session.source, {
        query: this.toQuery(range),
        signal: request.controller.signal,
      });
    } catch (error) {
      this.failLoad(request, error);
      return;
    }
    if (isPromise(response)) {
      this.store.set('isLoading', this.loadedKey !== request.key);
      response.then(
        (loaded) => this.completeLoad(request, loaded),
        (error) => this.failLoad(request, error),
      );
    } else {
      this.completeLoad(request, response);
    }
  };

  /**
   * Loads the current range again. The events on screen stay until the new ones arrive.
   */
  public reload = () => {
    // Loaded again once they are settled, as their responses can be older than the change.
    const pendingWrites = this.session?.pendingWrites ?? [];
    pendingWrites.forEach((write) => this.writesBeforeReload.add(write));
    if (this.request) {
      // Not aborted: a source that changes often would never finish a request.
      this.request.isOutdated = true;
      return;
    }
    if (
      pendingWrites.some(
        ({ events, dependencies }) => events.created.length + dependencies.created.length > 0,
      )
    ) {
      // They could show twice: with the id of the server and with the temporary one.
      return;
    }
    this.loadVisibleRange();
  };

  /**
   * The writes after which the range is loaded again.
   */
  private writesBeforeReload = new Set<PendingWrite<TEvent>>();

  private completeLoad(request: LoadRequest<TEvent>, response: LoadedData<TEvent>) {
    if (this.request !== request) {
      return;
    }
    this.dismissLoadError();
    try {
      this.showLoaded(
        request.saved.reduce(
          (result, changes) => applyChanges(result, changes, this.getEventId),
          response,
        ),
        request.key,
      );
    } catch (error) {
      this.failLoad(request, error);
      return;
    }
    this.finishLoad(request);
  }

  private failLoad(request: LoadRequest<TEvent>, error: unknown) {
    if (this.request !== request) {
      return;
    }
    // One of the two requests can still be running.
    request.controller.abort();
    this.dismissLoadError();
    this.loadErrorKey = this.store.pushUserFacingError(
      { code: 'loadingError' },
      { error, retry: this.retryLoad },
    );
    this.store.set('isLoading', false);
    this.finishLoad(request);
  }

  private finishLoad(request: LoadRequest<TEvent>) {
    // Showing the result can have started another request.
    if (this.request === request) {
      this.request = null;
    }
    if (request.isOutdated) {
      this.reload();
    }
  }

  private loadFromSource(
    source: SchedulerDataSource<TEvent>,
    request: SchedulerDataSourceRequest,
  ): LoadedData<TEvent> | Promise<LoadedData<TEvent>> {
    const events = source.getEvents(request);
    if (!this.hasSourceDependencies()) {
      return isPromise(events)
        ? events.then((result) => ({ events: readEvents(result) }))
        : { events: readEvents(events) };
    }
    let dependencies: ReturnType<SchedulerDataSourceDependenciesCapability['getDependencies']>;
    try {
      dependencies = source.capabilities!.dependencies!.getDependencies(request);
    } catch (error) {
      // Its request is aborted, and nothing waits for it.
      Promise.resolve(events).catch(() => {});
      throw error;
    }
    const read = (
      eventsResult: SchedulerDataSourceEventsResult<TEvent>,
      dependenciesResult: SchedulerDataSourceDependenciesResult,
    ) => ({
      events: readEvents(eventsResult),
      dependencies: readDependencies(dependenciesResult),
    });
    // Shown together: moving an event without its dependencies would not move its successors.
    return isPromise(events) || isPromise(dependencies)
      ? Promise.all([events, dependencies]).then((results) => read(...results))
      : read(events, dependencies);
  }

  private retryLoad = () => {
    this.dismissLoadError();
    this.loadVisibleRange();
  };

  private dismissLoadError() {
    if (this.loadErrorKey !== null) {
      this.store.dismissError(this.loadErrorKey);
      this.loadErrorKey = null;
    }
  }

  /**
   * Whether the dependencies come from the source, instead of the `dependencies` prop.
   */
  private hasSourceDependencies = () =>
    this.canShowDependencies() && areDependenciesFromSource(this.store.parameters);

  /**
   * Whether the component supports the dependencies.
   */
  protected canShowDependencies(): boolean {
    return false;
  }

  /**
   * Saves the dependencies that changed, with the events changed in the same tick.
   */
  public handleDependenciesUpdated = (
    current: readonly SchedulerDependency[],
    next: readonly SchedulerDependency[],
  ) => {
    const currentById = new Map(current.map((dependency) => [dependency.id, dependency]));
    const nextIds = new Set(next.map(getDependencyId));
    const changes: PendingListChanges<SchedulerDependency> = {
      created: [],
      updated: [],
      deleted: [],
    };
    for (const dependency of next) {
      const before = currentById.get(dependency.id);
      if (before === undefined) {
        changes.created.push(dependency);
      } else if (before !== dependency) {
        changes.updated.push({ id: dependency.id, before, after: dependency });
      }
    }
    changes.deleted = current.filter(({ id }) => !nextIds.has(id));
    this.addToWrite('dependencies', changes);
  };

  private handleEventsUpdated = ({
    created,
    updated,
    updatedFrom,
    deleted,
  }: SchedulerEventParameters<TEvent, 'eventsUpdated'>) => {
    const models = schedulerEventSelectors.modelLookup(this.store.state);
    const changes = {
      created,
      updated: updated.flatMap((after, index) => {
        const before = updatedFrom[index];
        // Nothing to save, for example when a form is saved without an edit.
        return isDeepEqual(before, after) ? [] : [{ id: this.getEventId(after), before, after }];
      }),
      deleted: deleted.flatMap((id) => models.get(id) ?? []),
    };
    if (!isEmpty(changes)) {
      this.addToWrite('events', changes);
    }
  };

  /**
   * The write of the change that `holdSave` is running.
   */
  private heldWrite: PendingWrite<TEvent> | null = null;

  private isHolding = false;

  /**
   * Runs a change whose surface stays open until the source accepts it.
   */
  public holdSave = (change: () => void): SchedulerHeldSave | null => {
    this.isHolding = true;
    this.heldWrite = null;
    try {
      change();
    } finally {
      this.isHolding = false;
    }
    const write = this.heldWrite as PendingWrite<TEvent> | null;
    if (!write) {
      return null;
    }
    return {
      settled: write.settled,
      onSaved: (callback) => {
        write.onSaved = callback;
      },
      release: () => {
        write.isHeld = false;
        if (this.session?.pendingWrites.includes(write) && !this.disposables.disposed) {
          this.publish();
        }
      },
    };
  };

  /**
   * Shows a change at once, and sends it at the end of the tick.
   */
  private addToWrite<Key extends 'events' | 'dependencies'>(
    key: Key,
    changes: PendingWrite<TEvent>[Key],
  ) {
    const { session } = this;
    if (!session) {
      return;
    }
    if (!session.source.capabilities?.editing) {
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            'MUI X Scheduler: A change was ignored because the `dataSource` cannot save it.',
            'Without `capabilities.editing`, the component is read-only.',
            'Add `capabilities.editing.persist` to the `dataSource`.',
          ].join('\n'),
        );
      }
      return;
    }
    const changedItems = getChangedItems(key, changes as PendingListChanges<any>, (item) =>
      key === 'events' ? this.getEventId(item) : item.id,
    );
    // Saving the failed change again would undo this one.
    this.dismissSaveErrors((items) => changedItems.some((item) => items.has(item)));
    if (
      this.unsentWrite !== null &&
      this.unsentWrite.isHeld === this.isHolding &&
      isEmpty(this.unsentWrite[key])
    ) {
      const write = this.unsentWrite;
      const previous = write[key];
      write[key] = changes;
      this.publishChange(() => {
        write[key] = previous;
      });
      return;
    }

    this.queueWrite(session, { [key]: changes });
  }

  private dismissSaveErrors(isDismissed: (items: Set<string>) => boolean = () => true) {
    this.saveErrors.forEach((items, errorKey) => {
      if (isDismissed(items)) {
        this.store.dismissError(errorKey);
        this.saveErrors.delete(errorKey);
      }
    });
  }

  private addSaveError(errorKey: string, { events, dependencies }: PendingWrite<TEvent>) {
    const shownKeys = new Set(this.store.state.errors.map(({ key }) => key));
    this.saveErrors.forEach((_, key) => {
      if (!shownKeys.has(key)) {
        // Closed by the user.
        this.saveErrors.delete(key);
      }
    });
    this.saveErrors.set(
      errorKey,
      new Set([
        ...getChangedItems('events', events, this.getEventId),
        ...getChangedItems('dependencies', dependencies, getDependencyId),
      ]),
    );
  }

  /**
   * Shows a new change, or forgets it when it cannot be displayed. Otherwise nothing could be
   * displayed after it.
   */
  private publishChange(undo: () => void) {
    try {
      this.publish();
    } catch (error) {
      undo();
      throw error;
    }
  }

  private queueWrite(
    session: SourceSession<TEvent>,
    changes: Partial<Pick<PendingWrite<TEvent>, 'events' | 'dependencies'>>,
  ) {
    let resolveSettled: (outcome: SchedulerSaveOutcome) => void = () => {};
    const write: PendingWrite<TEvent> = {
      events: { created: [], updated: [], deleted: [] },
      dependencies: { created: [], updated: [], deleted: [] },
      isHeld: this.isHolding,
      unseenWrites: session.pendingWrites.filter(({ isHeld }) => isHeld),
      settled: new Promise((resolve) => {
        resolveSettled = resolve;
      }),
      ...changes,
    };
    this.unsentWrite = write;
    if (this.isHolding) {
      this.heldWrite = write;
    }
    session.pendingWrites.push(write);
    this.publishChange(() => {
      session.pendingWrites = session.pendingWrites.filter((entry) => entry !== write);
      this.unsentWrite = null;
      this.heldWrite = null;
    });
    queueMicrotask(() => {
      if (this.unsentWrite === write) {
        this.unsentWrite = null;
      }
      this.send(write, session, resolveSettled);
    });
  }

  private send = async (
    write: PendingWrite<TEvent>,
    session: SourceSession<TEvent>,
    resolveSettled: (outcome: SchedulerSaveOutcome) => void,
  ) => {
    const previousWrites = session.pendingWrites.slice(0, session.pendingWrites.indexOf(write));
    const requirements = this.getRequiredWrites(write, previousWrites);
    let settled: SettledChanges<TEvent> | null = null;
    let outcome: SchedulerSaveOutcome = { status: 'discarded' };
    let isUnsure = false;
    let isRefused = false;
    try {
      const blockedOutcome = requirements.length > 0 ? await waitForWrites(requirements) : null;
      if (blockedOutcome) {
        outcome = blockedOutcome;
      } else {
        // The server must receive the changes in the order the user made them.
        await Promise.all(previousWrites.map((previous) => previous.settled));
        const changes = resolveWrite(write, session.loaded, this.getEventId, this.mergeEvent);
        if (!isEmpty(changes.events) || !isEmpty(changes.dependencies)) {
          const result: SchedulerDataSourcePersistResult<TEvent> | void =
            await session.source.capabilities!.editing!.persist({ changes: copyChanges(changes) });
          const settledChanges = settleChanges(toModelChanges(changes), result, this.getEventId);
          try {
            this.assertReadable(settledChanges);
          } catch (error) {
            // A cache already stored what the source returned.
            (session.source as Partial<SchedulerCachedDataSource<TEvent>>).invalidate?.();
            throw error;
          }
          settled = settledChanges;
          if (result?.action === 'reject') {
            isRefused = true;
            outcome = { status: 'rejected', errors: result.errors };
          }
        }
      }
    } catch (error) {
      outcome = { status: 'failed' };
      isUnsure = true;
      if (this.disposables.disposed) {
        console.error(
          'MUI X Scheduler: A change could not be saved, and the component is unmounted so the user was not told.',
          error,
        );
      } else if (write.isHeld) {
        this.store.logUserFacingError('somethingWentWrongError', error);
      } else {
        this.pushFailedSave(write, session, error);
      }
    }
    if (settled) {
      outcome = { status: 'saved' };
    } else if (
      outcome.status !== 'discarded' &&
      !isUnsure &&
      !write.isHeld &&
      !this.disposables.disposed
    ) {
      const messages = outcome.status === 'rejected' ? getErrorMessages(outcome.errors) : [];
      this.addSaveError(
        this.store.pushUserFacingError(
          messages.length > 0
            ? { code: 'changeRejectedError', params: { messages } }
            : { code: 'somethingWentWrongError' },
        ),
        write,
      );
    }

    this.store.publishEvent('saveSettled', { isSaved: settled !== null });

    const isCurrent = session === this.session;
    session.pendingWrites = session.pendingWrites.filter((entry) => entry !== write);
    // A refused change can be made on events that are old.
    let needsReload = isUnsure || isRefused || settled?.hasTemporaryIds === true;
    try {
      if (settled) {
        const loadedIds = new Set(session.loaded.events.map(this.getEventId));
        // The dependencies of an event that was not in the range are not loaded.
        needsReload ||=
          this.hasSourceDependencies() &&
          settled.changes.events.updated.some((event) => !loadedIds.has(this.getEventId(event)));
        session.loaded = applyChanges(session.loaded, settled.changes, this.getEventId);
        this.replaceIds(settled, session);
        if (isCurrent) {
          this.request?.saved.push(this.withMovedDependencies(settled.changes));
        }
      }
      this.rebasePendingWrites(write, settled, session);
      if (isCurrent && !this.disposables.disposed) {
        if (settled) {
          this.publish({
            ...this.store.getReplacedEventIdsState(settled.eventIds),
            ...this.getReplacedDependencyIdsState(settled.dependencyIds),
          });
          if (write.isHeld) {
            write.onSaved?.();
          }
        } else {
          this.publish();
          this.disarmUndoneEvent(write);
        }
      }
    } finally {
      // Even when the update fails: a surface or another change can be waiting.
      resolveSettled(outcome);
    }
    if (!isCurrent) {
      // The new source can read from the same server, and have loaded before this save.
      this.reload();
      return;
    }
    const isLastAwaited =
      this.writesBeforeReload.delete(write) && this.writesBeforeReload.size === 0;
    if ((needsReload || isLastAwaited) && !this.disposables.disposed) {
      this.reload();
    }
  };

  private pushFailedSave(
    write: PendingWrite<TEvent>,
    session: SourceSession<TEvent>,
    error: unknown,
  ) {
    const newerWrites = session.pendingWrites.slice(session.pendingWrites.indexOf(write) + 1);
    if (
      // The server can have saved it with another id before failing.
      write.events.created.length + write.dependencies.created.length > 0 ||
      session !== this.session ||
      // Trying again would undo what the user did after.
      newerWrites.some((entry) => this.getRequiredWrites(entry, [write]).length > 0)
    ) {
      this.addSaveError(
        this.store.pushUserFacingError({ code: 'somethingWentWrongError' }, { error }),
        write,
      );
      return;
    }
    const errorKey = this.store.pushUserFacingError(
      { code: 'savingError' },
      { error, isDismissible: true, retry: () => this.retrySave(write, session, errorKey) },
    );
    this.addSaveError(errorKey, write);
  }

  private retrySave(
    { events, dependencies }: PendingWrite<TEvent>,
    session: SourceSession<TEvent>,
    errorKey: string,
  ) {
    this.store.dismissError(errorKey);
    this.saveErrors.delete(errorKey);
    this.queueWrite(session, { events, dependencies });
  }

  /**
   * Throws when an event returned by the source cannot be displayed, before it is applied.
   */
  private assertReadable(settled: SettledChanges<TEvent> | null) {
    const { displayTimezone, recurringEventsPlugin } = this.store.state;
    const { created = [], updated = [] } = settled?.changes.events ?? {};
    [...created, ...updated].forEach((event) => {
      const processedEvent = getProcessedEventFromModel(
        event,
        this.store.parameters.eventModelStructure,
        displayTimezone,
        recurringEventsPlugin,
      );
      if (!processedEvent) {
        throw /* minify-error-disabled */ new Error(
          'MUI X Scheduler: `dataSource.capabilities.editing.persist` returned an event that cannot be displayed. ' +
            'It would disappear from the screen, so the change is undone and the events are loaded again. ' +
            'Return the complete events in `events.created` and `events.updated`, or leave them out.',
        );
      }
    });
  }

  /**
   * Adds the loaded dependencies of the changed events, which can now be in the requested range.
   */
  private withMovedDependencies(changes: ModelChanges<TEvent>): ModelChanges<TEvent> {
    const { created, updated } = changes.events;
    const ids = new Set([...created, ...updated].map(this.getEventId));
    const linked = (this.session!.loaded.dependencies ?? []).filter(
      ({ source, target }) => ids.has(source) || ids.has(target),
    );
    return {
      ...changes,
      dependencies: {
        ...changes.dependencies,
        updated: [...linked, ...changes.dependencies.updated],
      },
    };
  }

  /**
   * An armed event holds the times of the change, which its toolbar would open the form with, and
   * an event that was not created cannot be edited anymore.
   */
  private disarmUndoneEvent({ events }: PendingWrite<TEvent>) {
    const { editingOccurrence } = this.store.state;
    if (!editingOccurrence) {
      return;
    }
    const { mode, occurrence } = editingOccurrence;
    if (
      (mode === 'armed' && events.updated.some(({ id }) => id === occurrence.id)) ||
      events.created.some((event) => this.getEventId(event) === occurrence.id)
    ) {
      this.store.stopEditing();
    }
  }

  /**
   * The state that holds dependency ids, with the ones of the server.
   */
  protected getReplacedDependencyIdsState(
    _ids: Map<SchedulerDependencyId, SchedulerDependencyId>,
  ): Partial<State> | null {
    return null;
  }

  /**
   * The pending writes that must be settled first: the ones changing the same event or dependency,
   * and the ones creating (`isCreator`) an event `write` refers to, whose id is still temporary.
   * `isSplit` is for the ones that also change the recurrence rule of the same series, and
   * `isScheduler` for the ones with a dependency that moved an event of `write`.
   */
  private getRequiredWrites(
    { events, dependencies, unseenWrites }: PendingWrite<TEvent>,
    pendingWrites: PendingWrite<TEvent>[],
  ): RequiredWrite[] {
    const changedEvents = new Set([
      ...events.updated.map(({ id }) => id),
      ...events.deleted.map(this.getEventId),
    ]);
    const getSplitIds = ({ updated }: PendingListChanges<TEvent>) =>
      updated.filter((update) => this.isChanged(update, 'rrule')).map(({ id }) => id);
    const splitEvents = new Set(getSplitIds(events));
    const changedDependencies = new Set([
      ...dependencies.updated.map(({ id }) => id),
      ...dependencies.deleted.map(getDependencyId),
    ]);
    const usedEvents = new Set<SchedulerEventId | null | undefined>([
      ...changedEvents,
      ...events.created.map(this.getExtractedFromId),
      ...[...dependencies.created, ...dependencies.updated.map(({ after }) => after)].flatMap(
        ({ source, target }) => [source, target],
      ),
    ]);
    return pendingWrites.flatMap((entry) => {
      const isCreator = entry.events.created.some((event) => {
        const id = this.getEventId(event);
        // Not readable when the id of the model has no setter.
        return id != null && usedEvents.has(id);
      });
      const isEditor =
        entry.events.updated.some(({ id }) => changedEvents.has(id)) ||
        [...entry.dependencies.created, ...entry.dependencies.updated].some(({ id }) =>
          changedDependencies.has(id),
        );
      const isSplit = getSplitIds(entry.events).some((id) => splitEvents.has(id));
      const isScheduler = [
        ...entry.dependencies.created,
        ...entry.dependencies.updated.map(({ after }) => after),
      ].some(({ source, target }) => changedEvents.has(source) && changedEvents.has(target));
      return isCreator || isEditor || isScheduler
        ? [
            {
              settled: entry.settled,
              isCreator,
              isSplit,
              isScheduler,
              isUnseen: unseenWrites.includes(entry),
            },
          ]
        : [];
    });
  }

  private rebasePendingWrites(
    settledWrite: PendingWrite<TEvent>,
    settled: SettledChanges<TEvent> | null,
    { pendingWrites }: SourceSession<TEvent>,
  ) {
    const { events, dependencies } = settledWrite;
    const toLookup = <T extends object>(
      changes: { created: T[]; updated: T[] } | undefined,
      getId: (item: T) => string | number,
    ) =>
      changes
        ? new Map([...changes.created, ...changes.updated].map((item) => [getId(item), item]))
        : null;
    const getUndone = <T extends object>({ updated }: PendingListChanges<T>) =>
      new Map(updated.map(({ id, before }) => [id, before]));
    const savedEvents = toLookup(settled?.changes.events, this.getEventId);
    const eventBases = new Map(savedEvents ?? getUndone(events));
    const dependencyBases = new Map(
      toLookup(settled?.changes.dependencies, getDependencyId) ?? getUndone(dependencies),
    );
    const settledUpdates = new Map(events.updated.map((update) => [update.id, update]));
    // Nothing is left to change in a dependency that was not created.
    const missingDependencies = new Set(settled ? [] : dependencies.created.map(getDependencyId));
    const rebaseCreated = ({ created, updated, deleted }: PendingListChanges<TEvent>) => {
      const changedIds = new Set([...updated.map(({ id }) => id), ...deleted.map(this.getEventId)]);
      return created.map((event) => {
        const seriesId = this.getExtractedFromId(event);
        // A copy does not change its original, and keeps what the user copied.
        const update = changedIds.has(seriesId!) ? settledUpdates.get(seriesId!) : undefined;
        return update
          ? this.rebaseExtractedEvent(
              event,
              update.after,
              savedEvents?.get(update.id) ?? update.before,
            )
          : event;
      });
    };
    for (const write of pendingWrites) {
      write.events = {
        ...write.events,
        created: write.unseenWrites.includes(settledWrite)
          ? write.events.created
          : rebaseCreated(write.events),
        updated: rebaseUpdates(write.events.updated, eventBases, this.mergeEvent),
      };
      write.dependencies = {
        ...write.dependencies,
        updated: rebaseUpdates(write.dependencies.updated, dependencyBases).filter(
          ({ id }) => !missingDependencies.has(id),
        ),
        deleted: write.dependencies.deleted.filter(({ id }) => !missingDependencies.has(id)),
      };
      // The next writes were made on top of this one, unless it was not on screen.
      if (!write.isHeld) {
        this.advanceBases(eventBases, write.events.updated);
        this.advanceBases(dependencyBases, write.dependencies.updated);
      }
    }
  }

  private advanceBases<T extends object>(
    bases: Map<string | number, T>,
    updates: PendingUpdate<T>[],
  ) {
    updates.forEach(({ id, after }) => {
      if (bases.has(id)) {
        bases.set(id, after);
      }
    });
  }

  private getExtractedFromId = (event: TEvent): SchedulerEventId | null | undefined =>
    this.readProperty(event, 'extractedFromId');

  /**
   * Uses the ids of the server in the changes still waiting.
   */
  private replaceIds(
    { changes, eventIds, dependencyIds }: SettledChanges<TEvent>,
    session: SourceSession<TEvent>,
  ) {
    if (eventIds.size === 0 && dependencyIds.size === 0) {
      return;
    }
    const renameEvent = (event: TEvent): TEvent => {
      const id = eventIds.get(this.getEventId(event));
      const extractedFromId = eventIds.get(this.getExtractedFromId(event)!);
      let renamed = event;
      if (id !== undefined) {
        renamed = this.writeProperty(renamed, 'id', id);
      }
      if (extractedFromId !== undefined) {
        renamed = this.writeProperty(renamed, 'extractedFromId', extractedFromId);
      }
      return renamed;
    };
    const renameDependency = (dependency: SchedulerDependency) => {
      const renamed = renameDependencyEvents(dependency, eventIds);
      const id = dependencyIds.get(dependency.id);
      return id === undefined ? renamed : { ...renamed, id };
    };
    const renameChanges = <T extends object>(
      { created, updated, deleted }: PendingListChanges<T>,
      ids: Map<string | number, string | number>,
      rename: (item: T) => T,
    ): PendingListChanges<T> => ({
      created: created.map(rename),
      updated: updated.map(({ id, before, after }) => ({
        id: ids.get(id) ?? id,
        before: rename(before),
        after: rename(after),
      })),
      deleted: deleted.map(rename),
    });
    const savedEvents = new Map(
      changes.events.created.map((event) => [this.getEventId(event), event]),
    );
    for (const write of session.pendingWrites) {
      write.events = {
        ...renameChanges(write.events, eventIds, renameEvent),
        // The saved event, as the id of the model can have no setter.
        deleted: write.events.deleted.map(
          (event) => savedEvents.get(eventIds.get(this.getEventId(event))!) ?? renameEvent(event),
        ),
      };
      write.dependencies = renameChanges(write.dependencies, dependencyIds, renameDependency);
      // A range loaded during the save can hold the server copy of the created event, so both can
      // be linked until they turn out to be the same one.
      write.dependencies.created = write.dependencies.created.filter(
        ({ source, target }) => source !== target,
      );
    }
  }

  /**
   * Shows the loaded data with the pending changes on top.
   */
  private publish(state: Partial<SchedulerState> | null = null) {
    let { loaded: result } = this.session!;
    const pendingEventIds = new Set<SchedulerEventId>();
    for (const write of this.session!.pendingWrites) {
      const changes = toModelChanges(resolveWrite(write, result, this.getEventId, this.mergeEvent));
      if (!write.isHeld) {
        result = applyChanges(result, changes, this.getEventId);
      }
      changes.events.created.forEach((event) => pendingEventIds.add(this.getEventId(event)));
      changes.events.updated.forEach((event) => pendingEventIds.add(this.getEventId(event)));
    }
    this.updateEventsState(result.events, {
      ...state,
      ...(this.hasSourceDependencies() ? this.getDependenciesState(result.dependencies) : null),
      pendingEventIds,
      isSaving: this.session!.pendingWrites.length > 0,
    });
  }

  private updateEventsState(
    events: readonly TEvent[] | undefined,
    state: Partial<SchedulerState> | null,
  ) {
    this.store.update({
      ...this.store.state,
      ...state,
      ...buildEventsState({
        events,
        eventModelStructure: this.store.parameters.eventModelStructure,
        displayTimezone: this.store.state.displayTimezone,
        previousState: this.store.state,
      }),
    });
  }

  /**
   * The state of the dependencies of the source, for the components that support them.
   */
  protected getDependenciesState(
    _dependencies: readonly SchedulerDependency[] | undefined,
  ): Partial<State> | null {
    return null;
  }
}

interface RequiredWrite {
  settled: Promise<SchedulerSaveOutcome>;
  isCreator: boolean;
  isSplit: boolean;
  isScheduler: boolean;
  isUnseen: boolean;
}

/**
 * Waits for the writes another one is made on. Returns its outcome when it can no longer be saved.
 */
function waitForWrites(requirements: RequiredWrite[]): Promise<SchedulerSaveOutcome | null> {
  return new Promise((resolve) => {
    const outcomes = requirements.map(
      async ({
        settled,
        isCreator,
        isSplit,
        isScheduler,
        isUnseen,
      }): Promise<SchedulerSaveOutcome | null> => {
        const isSaved = (await settled).status === 'saved';
        if (isCreator && !isSaved) {
          // Without waiting for the others, which would keep the missing event on screen.
          resolve({ status: 'discarded' });
        } else if (isSplit && isSaved === isUnseen) {
          // The series does not have the occurrences the user saw when splitting it.
          return { status: isUnseen ? 'failed' : 'discarded' };
        } else if (isScheduler && !isSaved) {
          // The successors would stay moved without the dependency.
          return { status: 'failed' };
        }
        return null;
      },
    );
    Promise.all(outcomes).then((results) => resolve(results.find((result) => result) ?? null));
  });
}

function getErrorMessages(errors: SchedulerChangeErrors | null | undefined): string[] {
  const { message, fields } = errors ?? {};
  return [message, ...Object.values(fields ?? {})].filter((text): text is string => Boolean(text));
}

function getChangedItems<T extends object>(
  type: 'events' | 'dependencies',
  { created, updated, deleted }: PendingListChanges<T>,
  getId: (item: T) => string | number,
): string[] {
  return [...created.map(getId), ...updated.map(({ id }) => id), ...deleted.map(getId)].map(
    (id) => `${type}:${id}`,
  );
}

function isEmpty({
  created,
  updated,
  deleted,
}: Record<'created' | 'updated' | 'deleted', readonly unknown[]>) {
  return created.length + updated.length + deleted.length === 0;
}
