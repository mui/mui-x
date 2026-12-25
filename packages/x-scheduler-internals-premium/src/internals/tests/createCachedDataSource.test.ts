import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCachedDataSource } from '../data-source/createCachedDataSource';
import { DEBOUNCE_MS } from '../data-source/createRangeCache';

const DAY = 86_400_000;
const day = (index: number) => new Date(index * DAY);
const range = (start: number, end: number) => ({ start: day(start), end: day(end) });
const query = (start: number, end: number) => ({
  range: range(start, end),
  displayTimezone: 'UTC',
});
const request = (start: number, end: number, signal = new AbortController().signal) => ({
  query: query(start, end),
  signal,
});
const buildEvent = (id: string, index: number, title = `old ${id}`) => ({
  id,
  title,
  start: day(index).getTime(),
  end: day(index).getTime() + 1000,
});
const EMPTY = { created: [], updated: [], deleted: [] };
const toUpdate = <T extends object>(model: T) => ({ model, previousModel: model });

function setup(options: object = {}) {
  const server = { events: [buildEvent('a', 1), buildEvent('b', 8)] };
  const listeners = new Set<() => void>();
  const source = {
    getEvents: vi.fn(async ({ query: { range: requested } }: any) => ({
      events: server.events.filter(
        (event) => event.start < requested.end.getTime() && event.end > requested.start.getTime(),
      ),
    })),
    capabilities: {
      editing: {
        persist: vi.fn(async (): Promise<any> => undefined),
      },
    },
    subscribe: (_type: 'change', listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return { server, source, listeners, cached: createCachedDataSource<any>(source, options) };
}
/**
 * Loads a range, waiting for the request when it follows another one.
 */
const load = async <T>(result: T) => {
  const [loaded] = await Promise.all([result, vi.advanceTimersByTimeAsync(DEBOUNCE_MS)]);
  return loaded;
};
const ids = (result: any) => result?.events.map((event: any) => event.id);

describe('createCachedDataSource', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: 0 });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('should not request a covered range again until the ttl', async () => {
    const { cached, source } = setup({ ttl: 1000 });
    await load(cached.getEvents(request(0, 7)));
    await load(cached.getEvents(request(1, 5)));
    expect(source.getEvents.mock.calls).to.have.length(1);
    await vi.advanceTimersByTimeAsync(1001);
    await load(cached.getEvents(request(1, 5)));
    expect(source.getEvents.mock.calls).to.have.length(2);
  });

  it('should only request the missing days and return the whole range', async () => {
    const { cached, source } = setup();
    await load(cached.getEvents(request(0, 7)));
    const result = await load(cached.getEvents(request(1, 10)));
    expect(source.getEvents.mock.calls[1][0].query.range).to.deep.equal(range(7, 10));
    expect(ids(result)).to.deep.equal(['a', 'b']);
  });

  it('should return synchronously what it holds, and nothing for a range it does not cover', async () => {
    const { cached } = setup();
    expect(cached.getInitialEvents!({ query: query(0, 7) })).to.equal(undefined);
    await load(cached.getEvents(request(0, 7)));
    expect(ids(cached.getInitialEvents!({ query: query(0, 7) }))).to.deep.equal(['a']);
    expect(cached.getInitialEvents!({ query: query(0, 9) })).to.equal(undefined);
  });

  it('should not return a promise for a covered range', async () => {
    const { cached } = setup();
    await load(cached.getEvents(request(0, 7)));
    expect(ids(cached.getEvents(request(1, 5)))).to.deep.equal(['a']);
  });

  it('should request the first range at once', async () => {
    const { cached, source } = setup();
    cached.getEvents(request(0, 7));
    expect(source.getEvents.mock.calls).to.have.length(1);
  });

  it('should skip the ranges in between when the user goes through several in a row', async () => {
    const { cached, source } = setup();
    await cached.getEvents(request(0, 7));
    const leave = async (start: number) => {
      const controller = new AbortController();
      const result = cached.getEvents(request(start, start + 7, controller.signal));
      await vi.advanceTimersByTimeAsync(100);
      const rejection = expect(result).rejects.to.have.property('name', 'AbortError');
      controller.abort();
      await rejection;
    };
    await leave(7);
    await leave(14);
    cached.getEvents(request(21, 28));
    await vi.advanceTimersByTimeAsync(100);
    expect(source.getEvents.mock.calls).to.have.length(1);
    await vi.advanceTimersByTimeAsync(50);
    expect(source.getEvents.mock.calls.map(([{ query: sent }]) => sent.range)).to.deep.equal([
      range(0, 7),
      range(21, 28),
    ]);
  });

  it('should keep an outside change when a save settles before the range is requested', async () => {
    const { server, cached } = setup();
    await cached.getEvents(request(0, 7));
    const loading = cached.getEvents(request(7, 14));
    await cached.capabilities.editing!.persist({
      changes: {
        events: { ...EMPTY, updated: [toUpdate(buildEvent('b', 8, 'saved b'))] },
        dependencies: EMPTY,
      },
    });
    server.events = [buildEvent('b', 8, 'outside b')];
    await vi.advanceTimersByTimeAsync(150);
    expect((await loading).events.map(({ title }) => title)).to.deep.equal(['outside b']);
  });

  it('should not mix up the events without an id', async () => {
    const { cached, server } = setup();
    server.events.push(
      { ...buildEvent('x', 2), id: undefined as any },
      { ...buildEvent('y', 3), id: undefined as any },
    );
    const first = await load(cached.getEvents(request(0, 7)));
    const second = await load(cached.getEvents(request(0, 7)));
    expect(ids(second)).to.deep.equal(ids(first));
  });

  it('should show the initial data on the first render only, and request it again', async () => {
    const { cached, source } = setup({
      initialData: { range: range(0, 7), events: [buildEvent('old', 1)] },
    });
    expect(ids(cached.getInitialEvents({ query: query(1, 5) }))).to.deep.equal(['old']);
    expect(ids(await load(cached.getEvents(request(0, 7))))).to.deep.equal(['a']);
    expect(source.getEvents.mock.calls).to.have.length(1);
    expect(ids(cached.getInitialEvents({ query: query(0, 7) }))).to.deep.equal(['a']);
    cached.invalidate();
    expect(cached.getInitialEvents({ query: query(0, 7) })).to.equal(undefined);
  });

  it('should send one request when two components ask for the same range', async () => {
    const { cached, source } = setup();
    const first = new AbortController();
    const [, result] = await Promise.all([
      Promise.resolve(cached.getEvents(request(0, 7, first.signal))).catch(() => null),
      cached.getEvents(request(0, 7)),
      Promise.resolve().then(() => first.abort()),
    ]);
    expect(source.getEvents.mock.calls).to.have.length(1);
    expect(source.getEvents.mock.calls[0][0].signal.aborted).to.equal(false);
    expect(ids(result)).to.deep.equal(['a']);
  });

  it('should abort the request once every component left', async () => {
    const { cached, source } = setup();
    source.getEvents.mockImplementation(() => new Promise(() => {}));
    const first = new AbortController();
    const second = new AbortController();
    Promise.resolve(cached.getEvents(request(0, 7, first.signal))).catch(() => {});
    Promise.resolve(cached.getEvents(request(0, 7, second.signal))).catch(() => {});
    first.abort();
    expect(source.getEvents.mock.calls[0][0].signal.aborted).to.equal(false);
    second.abort();
    expect(source.getEvents.mock.calls[0][0].signal.aborted).to.equal(true);
  });

  it('should notify and serve a saved change without a new request', async () => {
    const { cached, source } = setup();
    const listener = vi.fn();
    cached.subscribe!('change', listener);
    await load(cached.getEvents(request(0, 14)));
    await cached.capabilities!.editing!.persist({
      changes: {
        events: {
          ...EMPTY,
          updated: [toUpdate(buildEvent('a', 9, 'new a'))],
          deleted: [buildEvent('b', 9)],
        },
        dependencies: EMPTY,
      },
    });
    expect(listener.mock.calls).to.have.length(1);
    const result = await load(cached.getEvents(request(0, 14)));
    expect(source.getEvents.mock.calls).to.have.length(1);
    expect(result.events.map((event: any) => event.title)).to.deep.equal(['new a']);
  });

  it('should store the server ids and not the temporary ones', async () => {
    const { cached, source } = setup();
    source.capabilities.editing.persist.mockResolvedValue({
      action: 'accept',
      events: { created: [buildEvent('server-1', 2)] },
    });
    await load(cached.getEvents(request(0, 7)));
    await cached.capabilities!.editing!.persist({
      changes: {
        events: { ...EMPTY, created: [buildEvent('temporary', 2)] },
        dependencies: EMPTY,
      },
    });
    expect(ids(await load(cached.getEvents(request(0, 7))))).to.deep.equal(['a', 'server-1']);
  });

  [
    { action: 'discard', name: 'keep the loaded ranges when a save is discarded', changes: 0 },
    {
      action: 'reject',
      name: 'request again when a save is rejected, as the events can be old',
      changes: 1,
    },
  ].forEach(({ action, name, changes: expectedChanges }) => {
    it(`should ${name}`, async () => {
      const { cached, source } = setup();
      const listener = vi.fn();
      cached.subscribe!('change', listener);
      await load(cached.getEvents(request(0, 7)));
      source.capabilities.editing.persist.mockResolvedValueOnce({ action });
      await cached.capabilities!.editing!.persist({
        changes: {
          events: { ...EMPTY, updated: [toUpdate(buildEvent('a', 1, 'new a'))] },
          dependencies: EMPTY,
        },
      });
      await load(cached.getEvents(request(0, 7)));
      expect(listener.mock.calls).to.have.length(expectedChanges);
      expect(source.getEvents.mock.calls).to.have.length(1 + expectedChanges);
    });
  });

  it('should request again at once when it is invalidated during a request', async () => {
    const { cached, source } = setup();
    const signals: AbortSignal[] = [];
    let filter = 'old';
    source.getEvents.mockImplementation(({ signal }: any) => {
      signals.push(signal);
      const events = [buildEvent(filter, 1)];
      return new Promise((resolve) => {
        setTimeout(() => resolve({ events }), 1000);
      });
    });
    const result = Promise.resolve(cached.getEvents(request(0, 7)));
    await vi.advanceTimersByTimeAsync(500);
    filter = 'new';
    cached.invalidate();
    await vi.advanceTimersByTimeAsync(1500);
    expect((await result).events.map(({ id }: any) => id)).to.deep.equal(['new']);
    expect(signals.map(({ aborted }) => aborted)).to.deep.equal([true, false]);
  });

  it('should not abort the request a component sends because it is invalidated', async () => {
    const { cached, source } = setup();
    const loadRange = () => {
      Promise.resolve(cached.getEvents(request(0, 7))).catch(() => {});
    };
    cached.subscribe('change', loadRange);
    loadRange();
    await vi.advanceTimersByTimeAsync(1000);
    cached.invalidate();
    await vi.advanceTimersByTimeAsync(1000);
    const signals = source.getEvents.mock.calls.map(([{ signal }]: any) => signal.aborted);
    expect(signals).to.deep.equal([false, false]);
  });

  it('should abort the request sent after an invalidation when the component leaves the range', async () => {
    const { cached, source } = setup();
    source.getEvents.mockImplementation(() => new Promise(() => {}));
    const controller = new AbortController();
    const result = Promise.resolve(
      cached.getEvents({ ...request(0, 7), signal: controller.signal }),
    );
    const settled = result.catch((error: any) => error.name);
    await vi.advanceTimersByTimeAsync(500);
    cached.invalidate();
    await vi.advanceTimersByTimeAsync(500);
    controller.abort();
    expect(await settled).to.equal('AbortError');
    expect((source.getEvents.mock.calls as any).at(-1)[0].signal.aborted).to.equal(true);
  });

  it('should request again when a save fails, as the server can have saved a part of it', async () => {
    const { cached, source } = setup();
    const listener = vi.fn();
    cached.subscribe!('change', listener);
    await load(cached.getEvents(request(0, 7)));
    source.capabilities.editing.persist.mockRejectedValueOnce(new Error('timeout'));
    await Promise.resolve(
      cached.capabilities!.editing!.persist({
        changes: {
          events: { ...EMPTY, updated: [toUpdate(buildEvent('a', 1, 'new a'))] },
          dependencies: EMPTY,
        },
      }),
    ).catch(() => {});
    expect(listener.mock.calls).to.have.length(1);
    await load(cached.getEvents(request(0, 7)));
    expect(source.getEvents.mock.calls).to.have.length(2);
  });

  it('should request again when it missed changes while nobody was listening', async () => {
    const { cached, source } = setup();
    const unsubscribe = cached.subscribe!('change', () => {});
    await load(cached.getEvents(request(0, 7)));
    unsubscribe();
    cached.subscribe!('change', () => {});
    await load(cached.getEvents(request(0, 7)));
    expect(source.getEvents.mock.calls).to.have.length(2);
  });

  it('should only request the missing part, on either side or between two loaded ranges', async () => {
    const { cached, source } = setup();
    const days = () => {
      const { start, end } = source.getEvents.mock.calls.at(-1)![0].query.range;
      const origin = request(0, 1).query.range.start.getTime();
      return [start, end].map((date: Date) => (date.getTime() - origin) / 86_400_000);
    };
    await load(cached.getEvents(request(10, 15)));
    await load(cached.getEvents(request(5, 12)));
    expect(days()).to.deep.equal([5, 10]);
    await load(cached.getEvents(request(20, 25)));
    await load(cached.getEvents(request(12, 22)));
    expect(days()).to.deep.equal([15, 20]);
    await load(cached.getEvents(request(5, 25)));
    expect(source.getEvents.mock.calls).to.have.length(4);
  });

  it('should request whole days when the display timezone changes', async () => {
    const { cached, source } = setup();
    await load(cached.getEvents(request(1, 8)));
    const inTokyo = (index: number) => new Date(index * DAY - 9 * 3_600_000);
    await load(
      cached.getEvents({
        query: { range: { start: inTokyo(1), end: inTokyo(8) }, displayTimezone: 'Asia/Tokyo' },
        signal: new AbortController().signal,
      }),
    );
    expect(source.getEvents.mock.calls[1][0].query).to.deep.equal({
      range: { start: inTokyo(1), end: inTokyo(2) },
      displayTimezone: 'Asia/Tokyo',
    });
  });

  it('should keep the id of a created event that is not returned', async () => {
    const { cached, source } = setup();
    await load(cached.getEvents(request(0, 7)));
    await cached.capabilities!.editing!.persist({
      changes: {
        events: { ...EMPTY, created: [buildEvent('created', 2)] },
        dependencies: EMPTY,
      },
    });
    expect(ids(await load(cached.getEvents(request(0, 7))))).to.deep.equal(['a', 'created']);
    expect(source.getEvents.mock.calls).to.have.length(1);
  });

  it('should warn when the initial data does not cover the first range', () => {
    const source = { getEvents: async () => ({ events: [] }) };
    const cached = createCachedDataSource<any>(source, {
      initialData: { range: request(0, 7).query.range, events: [] },
    });
    let result: any;
    expect(() => {
      result = cached.getInitialEvents(request(0, 8));
    }).toWarnDev(
      '`initialData` of `createCachedDataSource()` does not cover the first visible range',
    );
    expect(result).to.equal(undefined);
  });

  it('should load the dependencies again when a saved event was not loaded', async () => {
    const getDependencies = vi.fn(async () => ({ dependencies: [] }));
    const cached = createCachedDataSource<any>({
      getEvents: async () => ({ events: [buildEvent('a', 1)] }),
      capabilities: {
        editing: { persist: async () => {} },
        dependencies: { getDependencies },
      },
    });
    const { dependencies, editing } = cached.capabilities as any;
    await load(cached.getEvents(request(0, 7)));
    await load(Promise.resolve(dependencies.getDependencies(request(0, 7))));
    const save = (id: string) =>
      editing.persist({
        changes: {
          events: { ...EMPTY, updated: [toUpdate(buildEvent(id, 2))] },
          dependencies: EMPTY,
        },
      });
    await save('a');
    await load(Promise.resolve(dependencies.getDependencies(request(0, 7))));
    expect(getDependencies.mock.calls).to.have.length(1);
    await save('unknown');
    await load(Promise.resolve(dependencies.getDependencies(request(0, 7))));
    expect(getDependencies.mock.calls).to.have.length(2);
  });

  it('should request again when the source changes during a save', async () => {
    const { cached, source } = setup();
    let settle: () => void = () => {};
    source.capabilities.editing.persist.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settle = () => resolve(undefined);
        }),
    );
    await load(cached.getEvents(request(0, 7)));
    const saving = cached.capabilities!.editing!.persist({
      changes: {
        events: { ...EMPTY, updated: [toUpdate(buildEvent('a', 1, 'new a'))] },
        dependencies: EMPTY,
      },
    });
    cached.invalidate();
    await load(cached.getEvents(request(0, 7)));
    settle();
    await saving;
    await load(cached.getEvents(request(0, 7)));
    expect(source.getEvents.mock.calls).to.have.length(3);
  });

  it('should forget the initial data once a change is saved', async () => {
    const { cached } = setup({
      initialData: { range: range(0, 7), events: [buildEvent('a', 1)] },
    });
    await cached.capabilities!.editing!.persist({
      changes: { events: { ...EMPTY, deleted: [buildEvent('a', 1)] }, dependencies: EMPTY },
    });
    expect(cached.getInitialEvents(request(0, 7))).to.equal(undefined);
  });

  it('should keep the saved dependencies', async () => {
    const dependency = { id: 'd1', source: 'a', target: 'b', type: 'FinishToStart' as const };
    const getDependencies = vi.fn(async () => ({ dependencies: [dependency] }));
    const cached = createCachedDataSource<any>({
      getEvents: async () => ({ events: [] }),
      capabilities: {
        editing: { persist: async () => {} },
        dependencies: { getDependencies },
      },
    });
    const { dependencies, editing } = cached.capabilities as any;
    await load(Promise.resolve(dependencies.getDependencies(request(0, 7))));
    await editing.persist({
      changes: {
        events: EMPTY,
        dependencies: { ...EMPTY, updated: [toUpdate({ ...dependency, lag: 1 })] },
      },
    });
    const { dependencies: links } = await dependencies.getDependencies(request(0, 7));
    expect(links[0].lag).to.equal(1);
    expect(getDependencies.mock.calls).to.have.length(1);
  });

  it('should ignore the types of changes it does not know', () => {
    const { cached } = setup();
    const listener = vi.fn();
    cached.subscribe!('other' as any, listener);
    cached.invalidate();
    expect(listener.mock.calls).to.have.length(0);
  });

  it('should request again when two saves of the same event overlap', async () => {
    const { cached, source } = setup();
    const listener = vi.fn();
    cached.subscribe!('change', listener);
    await load(cached.getEvents(request(0, 7)));
    const save = (title: string) =>
      cached.capabilities!.editing!.persist({
        changes: {
          events: { ...EMPTY, updated: [toUpdate(buildEvent('a', 1, title))] },
          dependencies: EMPTY,
        },
      });
    // The order of the responses is not the order the server saved them in.
    await Promise.all([save('one'), save('two')]);
    expect(listener).toHaveBeenCalled();
    await load(cached.getEvents(request(0, 7)));
    expect(source.getEvents.mock.calls).to.have.length(2);
  });

  it('should request again after a change outside of the components', async () => {
    const { cached, source, listeners } = setup();
    const listener = vi.fn();
    cached.subscribe!('change', listener);
    await load(cached.getEvents(request(0, 7)));
    listeners.forEach((notify) => notify());
    expect(listener.mock.calls).to.have.length(1);
    await load(cached.getEvents(request(0, 7)));
    expect(source.getEvents.mock.calls).to.have.length(2);
  });

  it('should not cache a response requested before the cache was invalidated', async () => {
    const { cached, source } = setup();
    const pending = cached.getEvents(request(0, 7));
    cached.invalidate();
    await load(pending);
    await load(cached.getEvents(request(0, 7)));
    expect(source.getEvents.mock.calls).to.have.length(2);
  });

  it('should not cache the old value of an event saved while its range was loading', async () => {
    let respond: () => void = () => {};
    const stale = [buildEvent('a', 1)];
    const slow = createCachedDataSource<any>({
      getEvents: () =>
        new Promise((resolve) => {
          respond = () => resolve({ events: stale });
        }),
      capabilities: {
        editing: {
          persist: async () => undefined,
        },
      },
    });
    const pending = slow.getEvents(request(0, 7));
    await slow.capabilities!.editing!.persist({
      changes: {
        events: { ...EMPTY, updated: [toUpdate(buildEvent('a', 1, 'new a'))] },
        dependencies: EMPTY,
      },
    });
    respond();
    expect((await pending).events[0].title).to.equal('new a');
    expect((await load(slow.getEvents(request(0, 7)))).events[0].title).to.equal('new a');
  });

  describe('capabilities', () => {
    it('should only have the ones of the source', () => {
      const getEvents = async () => ({ events: [] });
      expect(createCachedDataSource<any>({ getEvents }).capabilities).to.deep.equal({});
    });

    it('should cache the dependencies and serve the initial ones', async () => {
      const link = (id: string) => ({
        id,
        source: 'a',
        target: 'b',
        type: 'FinishToStart' as const,
      });
      const getDependencies = vi.fn(async () => ({ dependencies: [link('d2')] }));
      const cached = createCachedDataSource<any>(
        {
          getEvents: async () => ({ events: [] }),
          capabilities: { dependencies: { getDependencies } },
        },
        { initialData: { events: [], dependencies: [link('d1')], range: range(0, 7) } },
      );
      const { dependencies } = cached.capabilities!;
      const initial = dependencies!.getInitialDependencies!({ query: query(0, 7) });
      expect(initial!.dependencies.map(({ id }) => id)).to.deep.equal(['d1']);
      const loaded = await load(dependencies!.getDependencies(request(0, 14)));
      expect(loaded.dependencies.map(({ id }) => id)).to.deep.equal(['d2']);
      await load(dependencies!.getDependencies(request(0, 14)));
      expect(getDependencies.mock.calls).to.have.length(1);
    });
  });

  it('should keep the dependencies of an event moved to a cached range', async () => {
    const dependency = { id: 'd', source: 'a', target: 'c', type: 'FinishToStart' as const };
    const { source } = setup();
    const cached = createCachedDataSource<any>({
      ...source,
      capabilities: {
        ...source.capabilities,
        dependencies: {
          getDependencies: async (params: any) => ({
            dependencies: params.query.range.start.getTime() < day(7).getTime() ? [dependency] : [],
          }),
        },
      },
    });
    const { getDependencies } = cached.capabilities!.dependencies!;
    await load(cached.getEvents(request(0, 7)));
    await load(getDependencies(request(0, 7)));
    await load(cached.getEvents(request(7, 14)));
    await load(getDependencies(request(7, 14)));
    await cached.capabilities!.editing!.persist({
      changes: {
        events: { ...EMPTY, updated: [toUpdate(buildEvent('a', 9))] },
        dependencies: EMPTY,
      },
    });
    expect(await load(getDependencies(request(7, 14)))).to.deep.equal({
      dependencies: [dependency],
    });
  });

  it('should load again after a save when the events have no `id` and `getEventId` is missing', async () => {
    const { cached, source, server } = setup();
    server.events = [{ key: 'a', title: 'old', start: 1, end: 2 } as any];
    await load(cached.getEvents(request(0, 7)));
    server.events = [{ key: 'a', title: 'new', start: 1, end: 2 } as any];
    await expect(() =>
      cached.capabilities!.editing!.persist({
        changes: {
          events: { ...EMPTY, updated: server.events.map(toUpdate) },
          dependencies: EMPTY,
        },
      }),
    ).toWarnDev('MUI X Scheduler: `createCachedDataSource()` found an event without an id');
    expect((await load(cached.getEvents(request(0, 7)))).events).to.deep.equal(server.events);
    expect(source.getEvents.mock.calls).to.have.length(2);
  });

  it('should load again after a deletion when the events have no `id` and `getEventId` is missing', async () => {
    const { cached, source, server } = setup();
    const event = { key: 'a', title: 'old', start: 1, end: 2 } as any;
    server.events = [event];
    await load(cached.getEvents(request(0, 7)));
    server.events = [];
    await expect(() =>
      cached.capabilities!.editing!.persist({
        changes: { events: { ...EMPTY, deleted: [event] }, dependencies: EMPTY },
      }),
    ).toWarnDev('MUI X Scheduler: `createCachedDataSource()` found an event without an id');
    expect((await load(cached.getEvents(request(0, 7)))).events).to.deep.equal([]);
    expect(source.getEvents.mock.calls).to.have.length(2);
  });

  it('should return what the source already holds for a range that is not cached', () => {
    const { source } = setup();
    const cached = createCachedDataSource<any>({
      ...source,
      getInitialEvents: () => ({ events: [buildEvent('a', 1)] }),
    });
    expect(ids(cached.getInitialEvents!({ query: query(0, 7) }))).to.deep.equal(['a']);
  });

  it('should request a range again after it failed', async () => {
    const { cached, source } = setup();
    source.getEvents.mockRejectedValueOnce(new Error('offline'));
    await expect(cached.getEvents(request(0, 7))).rejects.toThrow('offline');
    expect(ids(await load(cached.getEvents(request(0, 7))))).to.deep.equal(['a']);
  });
});
