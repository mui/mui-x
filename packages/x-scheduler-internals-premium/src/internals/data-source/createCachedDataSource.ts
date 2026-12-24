import { warnOnce } from '@mui/x-internals/warning';
import type { SchedulerEventId } from '@mui/x-scheduler-internals/models';
import type {
  SchedulerDataSource,
  SchedulerDataSourceChanges,
  SchedulerDataSourceQuery,
  SchedulerDependency,
} from '../../models';
import { copyChanges, getDependencyId, settleChanges } from './changes';
import { readDependencies, readEvents } from './readResult';
import { createRangeCache } from './createRangeCache';
import { getMissingRange } from './ranges';
import type { TimeRange } from './ranges';

export interface CreateCachedDataSourceOptions<TEvent extends object> {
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
   * Data already loaded, for example on the server.
   */
  initialData?: Pick<SchedulerDataSourceQuery, 'range'> & {
    events: readonly TEvent[];
    dependencies?: readonly SchedulerDependency[];
    /**
     * When the data was loaded. The `ttl` counts from then.
     * @default Date.now()
     */
    loadedAt?: Date | number;
  };
}

export interface CachedSchedulerDataSource<TEvent extends object> extends Required<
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
export function createCachedDataSource<TEvent extends object>(
  source: SchedulerDataSource<TEvent>,
  options: CreateCachedDataSourceOptions<TEvent> = {},
): CachedSchedulerDataSource<TEvent> {
  const { ttl = 300_000, getEventId = (event) => (event as any).id, initialData } = options;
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

  const saves = new Set<{ ids: Set<SchedulerEventId>; isOutdated: boolean }>();
  const listeners = new Set<() => void>();
  let unsubscribeFromSource: (() => void) | null = null;
  let hasMissedChanges = false;

  // Kept for the first render, which must be the one of the server.
  let expiredInitialData: typeof initialData;

  const clear = () => {
    expiredInitialData = undefined;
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

  const applySavedChanges = ({
    events,
    dependencies: links,
  }: SchedulerDataSourceChanges<TEvent>) => {
    const movedIds = new Set([...events.created, ...events.updated].map(getEventId));
    if (movedIds.has(undefined as any)) {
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
    expiredInitialData = undefined;
    eventCache.applyChanges(events);
    dependencyCache?.applyChanges(links);
    // An event can move to any range, with its dependencies.
    dependencyCache?.spread(
      ({ source: from, target }) => movedIds.has(from) || movedIds.has(target),
    );
    emitChange();
  };

  const persist = async (changes: SchedulerDataSourceChanges<TEvent>) => {
    const entry = {
      ids: new Set([...changes.events.updated, ...changes.events.deleted].map(getEventId)),
      isOutdated: false,
    };
    for (const other of saves) {
      if (Array.from(entry.ids).some((id) => other.ids.has(id))) {
        entry.isOutdated = true;
        other.isOutdated = true;
      }
    }
    saves.add(entry);
    try {
      const result = await editing!.persist(copyChanges(changes));
      const settled = settleChanges(changes, result, getEventId);
      if (settled && (entry.isOutdated || settled.hasTemporaryIds)) {
        // Only the server knows the ids it gave, or which change is last when another one happened
        // during the save.
        invalidate();
      } else if (settled) {
        applySavedChanges(settled.changes);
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

  if (initialData) {
    const range = toTimeRange(initialData);
    const loadedAt = Number(initialData.loadedAt ?? Date.now());
    if (loadedAt + ttl <= Date.now()) {
      expiredInitialData = initialData;
    } else {
      eventCache.store(range, initialData.events, loadedAt);
      if (initialData.dependencies) {
        dependencyCache?.store(range, initialData.dependencies, loadedAt);
      }
    }
  }

  const readExpired = (query: SchedulerDataSourceQuery) =>
    expiredInitialData &&
    getMissingRange(toTimeRange(query), [toTimeRange(expiredInitialData)]) === null
      ? expiredInitialData
      : undefined;

  return {
    getEvents: ({ query, signal }) => {
      const range = toTimeRange(query);
      const events = eventCache.read(range);
      return events
        ? { events }
        : eventCache.load(range, query.displayTimezone, signal).then((loaded) => {
            expiredInitialData = undefined;
            return { events: loaded };
          });
    },
    getInitialEvents: ({ query }) => {
      const events = eventCache.read(toTimeRange(query)) ?? readExpired(query)?.events;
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
              : dependencyCache
                  .load(range, query.displayTimezone, signal)
                  .then((loaded) => ({ dependencies: loaded }));
          },
          getInitialDependencies: ({ query }) => {
            const loaded =
              dependencyCache.read(toTimeRange(query)) ?? readExpired(query)?.dependencies;
            return loaded
              ? { dependencies: loaded }
              : dependencies!.getInitialDependencies?.({ query });
          },
        },
      }),
      ...(editing && { editing: { persist } }),
    },
    subscribe: (_type, listener) => {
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
    invalidate,
  };
}
