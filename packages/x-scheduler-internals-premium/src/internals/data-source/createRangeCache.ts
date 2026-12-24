import { getEndOfDayMs, getStartOfDayMs } from '@mui/x-scheduler-internals/internals';
import { applyListChanges } from './changes';
import { getMissingRange } from './ranges';
import type { TimeRange } from './ranges';

type Id = string | number;

/**
 * How long to wait before a request sent right after another one.
 */
export const DEBOUNCE_MS = 150;

interface ListChanges<T extends object> {
  created: readonly T[];
  updated: readonly T[];
  deleted: readonly T[];
}

interface Segment extends TimeRange {
  expiry: number;
  keys: Set<unknown>;
}

interface Fetch<T extends object> {
  promise: Promise<readonly T[]>;
  controller: AbortController;
  consumers: number;
  /**
   * The changes saved since the request was sent, which its response can miss.
   */
  saved: ListChanges<T>[];
}

interface CreateRangeCacheParameters<T extends object> {
  ttl: number;
  getId: (item: T) => Id;
  fetchRange: (range: TimeRange, timezone: string, signal: AbortSignal) => Promise<readonly T[]>;
}

function wait(duration: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(resolve, duration);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timeout);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

/**
 * Keeps the items of the loaded ranges, and only requests the days that are missing.
 */
export function createRangeCache<T extends object>(parameters: CreateRangeCacheParameters<T>) {
  const { ttl, getId, fetchRange } = parameters;

  let segments: Segment[] = [];
  const items = new Map<unknown, T>();
  const fetches = new Map<string, Fetch<T>>();
  let lastRequest = -Infinity;

  // An item without an id is kept apart, for the component to warn about it.
  const getKey = (item: T) => getId(item) ?? item;

  const removeSegments = (isRemoved: (segment: Segment) => boolean) => {
    const kept = segments.filter((segment) => !isRemoved(segment));
    if (kept.length === segments.length) {
      return;
    }
    segments = kept;
    for (const key of items.keys()) {
      if (!segments.some((segment) => segment.keys.has(key))) {
        items.delete(key);
      }
    }
  };

  const removeExpiredSegments = () => {
    const now = Date.now();
    removeSegments((segment) => segment.expiry <= now);
  };

  const store = (range: TimeRange, result: readonly T[]) => {
    removeExpiredSegments();
    removeSegments((segment) => segment.start >= range.start && segment.end <= range.end);
    segments.push({
      start: range.start,
      end: range.end,
      expiry: Date.now() + ttl,
      keys: new Set(result.map(getKey)),
    });
    result.forEach((item) => items.set(getKey(item), item));
  };

  const read = (range: TimeRange): readonly T[] | undefined => {
    removeExpiredSegments();
    if (getMissingRange(range, segments) !== null) {
      return undefined;
    }
    const keys = new Set<unknown>();
    for (const segment of segments) {
      if (segment.start < range.end && segment.end > range.start) {
        segment.keys.forEach((key) => keys.add(key));
      }
    }
    return Array.from(keys).flatMap((key) => items.get(key) ?? []);
  };

  const request = (range: TimeRange, timezone: string, signal: AbortSignal) => {
    const fetchKey = `${range.start}:${range.end}:${timezone}`;
    let entry = fetches.get(fetchKey);
    if (entry === undefined) {
      const controller = new AbortController();
      // Going through several ranges in a row skips the ones in between.
      const isRepeated = Date.now() - lastRequest < DEBOUNCE_MS;
      lastRequest = Date.now();
      const saved: ListChanges<T>[] = [];
      const send = () => fetchRange(range, timezone, controller.signal);
      const response = isRepeated
        ? wait(DEBOUNCE_MS, controller.signal).then(() => {
            // The changes from before the request was sent are in its response.
            saved.length = 0;
            return send();
          })
        : send();
      const created: Fetch<T> = {
        controller,
        consumers: 0,
        saved,
        promise: response
          .then((loaded) => {
            const result = saved.reduce(
              (current, changes) => applyListChanges(current, changes, getId),
              loaded,
            );
            // Not when the request was aborted, or sent before `clear()`.
            if (fetches.get(fetchKey) === created) {
              store(range, result);
            }
            return result;
          })
          .finally(() => {
            if (fetches.get(fetchKey) === created) {
              fetches.delete(fetchKey);
            }
          }),
      };
      entry = created;
      fetches.set(fetchKey, created);
    }

    const fetch = entry;
    fetch.consumers += 1;
    return new Promise<readonly T[]>((resolve, reject) => {
      const handleAbort = () => {
        fetch.consumers -= 1;
        if (fetch.consumers === 0) {
          if (fetches.get(fetchKey) === fetch) {
            fetches.delete(fetchKey);
          }
          fetch.controller.abort();
        }
        reject(signal.reason);
      };
      signal.addEventListener('abort', handleAbort, { once: true });
      fetch.promise
        .then(resolve, reject)
        .finally(() => signal.removeEventListener('abort', handleAbort));
    });
  };

  return {
    has: (id: Id) => items.has(id),
    read,
    load: async (
      range: TimeRange,
      timezone: string,
      signal: AbortSignal,
    ): Promise<readonly T[]> => {
      const uncovered = getMissingRange(range, segments) ?? range;
      // The ranges loaded in another timezone end in the middle of a day.
      const missing = {
        start: Math.max(range.start, getStartOfDayMs(uncovered.start, timezone)),
        end: Math.min(range.end, getEndOfDayMs(uncovered.end - 1, timezone) + 1),
      };
      const result = await request(missing, timezone, signal);
      if (missing.start === range.start && missing.end === range.end) {
        return result;
      }
      // The part that was cached can expire or be cleared during the request.
      return read(range) ?? request(range, timezone, signal);
    },
    applyChanges: (changes: ListChanges<T>) => {
      for (const id of changes.deleted.map(getId)) {
        items.delete(id);
      }
      // A saved item can move to any range, and the component filters by date, so every segment
      // holds it until it expires.
      for (const item of [...changes.created, ...changes.updated]) {
        const id = getId(item);
        items.set(id, item);
        segments.forEach((segment) => segment.keys.add(id));
      }
      fetches.forEach((fetch) => fetch.saved.push(changes));
    },
    /**
     * Makes every segment hold the matching items, including the ones being requested.
     */
    spread: (isMatching: (item: T) => boolean) => {
      const updated: T[] = [];
      for (const [key, item] of items) {
        if (isMatching(item)) {
          updated.push(item);
          segments.forEach((segment) => segment.keys.add(key));
        }
      }
      fetches.forEach((fetch) => fetch.saved.push({ created: [], updated, deleted: [] }));
    },
    clear: () => {
      segments = [];
      items.clear();
      fetches.clear();
    },
  };
}
