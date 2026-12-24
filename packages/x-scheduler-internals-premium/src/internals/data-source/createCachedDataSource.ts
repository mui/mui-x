import { warnOnce } from '@mui/x-internals/warning';
import type { SchedulerEventId } from '@mui/x-scheduler-internals/models';
import type {
  SchedulerDataSource,
  SchedulerDataSourcePersistRequest,
  SchedulerDataSourceQuery,
  SchedulerDependency,
} from '../../models';
import { copyChanges, getDependencyId, settleChanges } from './changes';
import type { ModelChanges } from './changes';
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
   * Data already loaded, for example on the server. It is displayed first, and loaded again.
   */
  initialData?: Pick<SchedulerDataSourceQuery, 'range'> & {
    events: readonly TEvent[];
    dependencies?: readonly SchedulerDependency[];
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
export function createCachedDataSource<TEvent extends { id: SchedulerEventId }>(
  source: SchedulerDataSource<TEvent>,
  options?: CreateCachedDataSourceOptions<TEvent>,
): CachedSchedulerDataSource<TEvent>;
export function createCachedDataSource<TEvent extends object>(
  source: SchedulerDataSource<TEvent>,
  options: CreateCachedDataSourceOptions<TEvent> &
    Required<Pick<CreateCachedDataSourceOptions<TEvent>, 'getEventId'>>,
): CachedSchedulerDataSource<TEvent>;
export function createCachedDataSource<TEvent extends object>(
  source: SchedulerDataSource<TEvent>,
  options: CreateCachedDataSourceOptions<TEvent> = {},
): CachedSchedulerDataSource<TEvent> {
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

  const applySavedChanges = ({ events, dependencies: links }: ModelChanges<TEvent>) => {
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
    const changes = request.changes as ModelChanges<TEvent>;
    // Another component saves at the same time, and only the server knows which change is last.
    const entry = { isOutdated: saves.size > 0 };
    saves.forEach((other) => {
      other.isOutdated = true;
    });
    saves.add(entry);
    try {
      const result = await editing!.persist({ changes: copyChanges(changes) });
      const settled = settleChanges(changes, result, getEventId);
      if (settled && !entry.isOutdated && !settled.hasTemporaryIds) {
        applySavedChanges(settled.changes);
      } else {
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

  const readInitialData = (query: SchedulerDataSourceQuery) =>
    initialData && getMissingRange(toTimeRange(query), [toTimeRange(initialData)]) === null
      ? initialData
      : undefined;

  return {
    getEvents: ({ query, signal }) => {
      const range = toTimeRange(query);
      const events = eventCache.read(range);
      return events
        ? { events }
        : eventCache.load(range, query.displayTimezone, signal).then((loaded) => {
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
              : dependencyCache
                  .load(range, query.displayTimezone, signal)
                  .then((loaded) => ({ dependencies: loaded }));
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
    subscribe: (type, listener) => {
      if (type !== 'change') {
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
    invalidate,
  };
}
