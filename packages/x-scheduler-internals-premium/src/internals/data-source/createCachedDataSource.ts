import { warnOnce } from '@mui/x-internals/warning';
import type { SchedulerEventId } from '@mui/x-scheduler-internals/models';
import type {
  SchedulerDataSource,
  SchedulerDataSourcePersistRequest,
  SchedulerDataSourceQuery,
  SchedulerDependency,
} from '../../models';
import { copyChanges, getDependencyId, settleChanges, toModelChanges } from './changes';
import type { ModelChanges, ResolvedChanges } from './changes';
import { readDependencies, readEvents } from './readResult';
import { createRangeCache } from './createRangeCache';
import { getMissingRange } from './ranges';
import type { TimeRange } from './ranges';

export interface SchedulerCachedDataSourceOptions<TEvent extends object> {
  /**
   * How long a loaded range is reused, in milliseconds.
   * @default 300_000 (5 minutes)
   */
  ttl?: number;
  /**
   * Returns the id of an event. Needed when `eventModelStructure` reads it from another property.
   * @default (event) => event.id
   */
  getEventId?: (event: TEvent) => SchedulerEventId;
  /**
   * Data already loaded, for example on the server. It is displayed first, and loaded again.
   */
  initialData?: Pick<SchedulerDataSourceQuery, 'range'> & {
    events: readonly TEvent[];
    dependencies?: readonly SchedulerDependency[];
  };
}

export interface SchedulerCachedDataSource<TEvent extends object> extends Required<
  SchedulerDataSource<TEvent>
> {
  /**
   * Forgets the loaded ranges and makes the components load theirs again.
   */
  invalidate: () => void;
}

const toTimeRange = ({ range }: Pick<SchedulerDataSourceQuery, 'range'>): TimeRange => ({
  start: range.start.getTime(),
  end: range.end.getTime(),
});

const toQuery = (range: TimeRange, displayTimezone: string): SchedulerDataSourceQuery => ({
  range: { start: new Date(range.start), end: new Date(range.end) },
  displayTimezone,
});

/**
 * Adds a cache of the loaded ranges to a data source. Pass the same instance to several
 * components to share it between them.
 */
export function createCachedDataSource<TEvent extends { id: SchedulerEventId }>(
  source: SchedulerDataSource<TEvent>,
  options?: SchedulerCachedDataSourceOptions<TEvent>,
): SchedulerCachedDataSource<TEvent>;
export function createCachedDataSource<TEvent extends object>(
  source: SchedulerDataSource<TEvent>,
  options: SchedulerCachedDataSourceOptions<TEvent> &
    Required<Pick<SchedulerCachedDataSourceOptions<TEvent>, 'getEventId'>>,
): SchedulerCachedDataSource<TEvent>;
export function createCachedDataSource<TEvent extends object>(
  source: SchedulerDataSource<TEvent>,
  options: SchedulerCachedDataSourceOptions<TEvent> = {},
): SchedulerCachedDataSource<TEvent> {
  const { ttl = 300_000, getEventId = (event) => (event as any).id } = options;
  const { editing, dependencies } = source.capabilities ?? {};

  const eventCache = createRangeCache<TEvent>({
    ttl,
    getId: getEventId,
    fetchRange: async (range, timezone, signal) =>
      readEvents(await source.getEvents({ query: toQuery(range, timezone), signal })),
  });
  const dependencyCache = dependencies
    ? createRangeCache<SchedulerDependency>({
        ttl,
        getId: getDependencyId,
        fetchRange: async (range, timezone, signal) =>
          readDependencies(
            await dependencies.getDependencies({ query: toQuery(range, timezone), signal }),
          ),
      })
    : null;

  const saves = new Set<{ isOutdated: boolean }>();
  const listeners = new Set<() => void>();
  let unsubscribeFromSource: (() => void) | null = null;
  let hasMissedChanges = false;

  // Not in the cache: it can be old, for example when the router restores the page.
  let { initialData } = options;

  const clear = () => {
    initialData = undefined;
    eventCache.clear();
    dependencyCache?.clear();
  };

  const emitChange = () => Array.from(listeners).forEach((listener) => listener());

  const invalidate = () => {
    // Their responses can be older than the change.
    saves.forEach((save) => {
      save.isOutdated = true;
    });
    clear();
    emitChange();
  };

  // The loads the components wait for.
  const runningLoads = new Set<() => void>();

  /**
   * Runs a load again when `invalidate()` is called before it settles, for example because a
   * filter changed. The other changes don't restart it: with a source that changes often, it would
   * never settle.
   */
  const loadLatest = async <T>(
    load: (signal: AbortSignal) => Promise<T>,
    signal: AbortSignal,
  ): Promise<T> => {
    let isRestarted = false;
    const controller = new AbortController();
    const handleAbort = () => controller.abort(signal.reason);
    const restart = () => {
      isRestarted = true;
      controller.abort();
    };
    signal.addEventListener('abort', handleAbort, { once: true });
    runningLoads.add(restart);
    try {
      const result = await load(controller.signal);
      if (!isRestarted) {
        return result;
      }
    } catch (error) {
      if (!isRestarted || signal.aborted) {
        throw error;
      }
    } finally {
      runningLoads.delete(restart);
      signal.removeEventListener('abort', handleAbort);
    }
    return loadLatest(load, signal);
  };

  const applySavedChanges = ({ events, dependencies: links }: ModelChanges<TEvent>) => {
    const movedIds = new Set([...events.created, ...events.updated].map(getEventId));
    const changedIds = [...movedIds, ...events.deleted.map(getEventId)];
    if (changedIds.includes(undefined as any)) {
      if (process.env.NODE_ENV !== 'production') {
        warnOnce(
          [
            'MUI X Scheduler: `createCachedDataSource()` found an event without an id.',
            'The saved changes cannot be applied to the loaded ranges, so they are loaded again after each save.',
            'Pass the `getEventId` option when the events store their id in another property.',
          ].join('\n'),
        );
      }
      invalidate();
      return;
    }
    initialData = undefined;
    if (!events.updated.every((event) => eventCache.has(getEventId(event)))) {
      // The dependencies of an event that is not loaded are not known.
      dependencyCache?.clear();
    }
    eventCache.applyChanges(events);
    dependencyCache?.applyChanges(links);
    // An event can move to any range, with its dependencies.
    dependencyCache?.spread(
      ({ source: from, target }) => movedIds.has(from) || movedIds.has(target),
    );
    emitChange();
  };

  const persist = async (request: SchedulerDataSourcePersistRequest<TEvent>) => {
    const changes = request.changes as ResolvedChanges<TEvent>;
    // Another component saves at the same time, and only the server knows which change is last.
    const entry = { isOutdated: saves.size > 0 };
    saves.forEach((other) => {
      other.isOutdated = true;
    });
    saves.add(entry);
    try {
      const result = await editing!.persist({ changes: copyChanges(changes) });
      const settled = settleChanges(toModelChanges(changes), result, getEventId);
      if (settled && !entry.isOutdated && !settled.hasTemporaryIds) {
        applySavedChanges(settled.changes);
      } else if (result?.action !== 'discard') {
        // The server can refuse a change because the loaded events are old.
        invalidate();
      }
      return result;
    } catch (error) {
      // The server can have saved a part of the change.
      invalidate();
      throw error;
    } finally {
      saves.delete(entry);
    }
  };

  const readInitialData = (query: SchedulerDataSourceQuery) => {
    if (!initialData) {
      return undefined;
    }
    if (getMissingRange(toTimeRange(query), [toTimeRange(initialData)]) === null) {
      return initialData;
    }
    if (process.env.NODE_ENV !== 'production') {
      warnOnce(
        [
          'MUI X Scheduler: The `initialData` of `createCachedDataSource()` does not cover the first visible range.',
          `It goes from ${initialData.range.start.toISOString()} to ${initialData.range.end.toISOString()}, and the visible range from ${query.range.start.toISOString()} to ${query.range.end.toISOString()}, so it is not displayed.`,
          'Load a wider range, as the visible one depends on the time zone and on the view.',
        ].join('\n'),
      );
    }
    return undefined;
  };

  return {
    getEvents: ({ query, signal }) => {
      const range = toTimeRange(query);
      const events = eventCache.read(range);
      return events
        ? { events }
        : loadLatest(
            (loadSignal) => eventCache.load(range, query.displayTimezone, loadSignal),
            signal,
          ).then((loaded) => {
            initialData = undefined;
            return { events: loaded };
          });
    },
    getInitialEvents: ({ query }) => {
      const events = eventCache.read(toTimeRange(query)) ?? readInitialData(query)?.events;
      return events ? { events } : source.getInitialEvents?.({ query });
    },
    capabilities: {
      ...(dependencyCache && {
        dependencies: {
          getDependencies: ({ query, signal }) => {
            const range = toTimeRange(query);
            const links = dependencyCache.read(range);
            return links
              ? { dependencies: links }
              : loadLatest(
                  (loadSignal) => dependencyCache.load(range, query.displayTimezone, loadSignal),
                  signal,
                ).then((loaded) => ({ dependencies: loaded }));
          },
          getInitialDependencies: ({ query }) => {
            const loaded =
              dependencyCache.read(toTimeRange(query)) ?? readInitialData(query)?.dependencies;
            return loaded
              ? { dependencies: loaded }
              : dependencies!.getInitialDependencies?.({ query });
          },
        },
      }),
      ...(editing && { editing: { persist } }),
    },
    subscribe: (event, listener) => {
      if (event !== 'change') {
        return () => {};
      }
      if (listeners.size === 0 && source.subscribe) {
        if (hasMissedChanges) {
          clear();
        }
        unsubscribeFromSource = source.subscribe('change', invalidate);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && unsubscribeFromSource) {
          unsubscribeFromSource();
          unsubscribeFromSource = null;
          hasMissedChanges = true;
        }
      };
    },
    invalidate: () => {
      // Not the loads that the components start now.
      const staleLoads = Array.from(runningLoads);
      invalidate();
      staleLoads.forEach((restart) => restart());
    },
  };
}
