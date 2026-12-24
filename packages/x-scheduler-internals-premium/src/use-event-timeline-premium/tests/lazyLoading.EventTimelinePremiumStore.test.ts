import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addHours,
  createDate,
  DEFAULT_TESTING_VISIBLE_DATE,
  ResourceBuilder,
} from 'test/utils/scheduler';
import { DEBOUNCE_MS } from '../../internals/data-source/createRangeCache';
import { createCachedDataSource } from '../../internals/data-source';
import type { SchedulerGetEventsRequest } from '../../internals/tests/dataSourceTestHelpers';
import { EventTimelinePremiumStore } from '../EventTimelinePremiumStore';
import { dataSourceStoreFeature } from '../../internals/features/dataSourceStoreFeature';

interface TestEvent {
  id: string;
  start: string;
  end: string;
  title: string;
}

const noopPersist = async () => {};

// Navigation APIs (`goToNextVisibleDate` takes `React.UIEvent`, `setPreset` takes a
// DOM `Event`) require an event object, but the store doesn't read anything load-bearing
// off it. This stub lets tests drive both signatures without building a synthetic event.
const noopUIEvent: any = {};

const buildEvents = (): TestEvent[] => [
  {
    id: '1',
    start: '2025-07-01T00:00:00.000Z',
    end: '2025-07-01T11:00:00.000Z',
    title: 'Event 1',
  },
];

const flushEffect = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

const flushFetch = () => vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

/**
 * The bounds of the `callIndex`-th call of `getEvents()`, as ISO strings.
 */
const getFetchedRange = (getEvents: { mock: { calls: unknown[][] } }, callIndex = 0) => {
  const [{ query }] = getEvents.mock.calls[callIndex] as [SchedulerGetEventsRequest];
  return [query.range.start.toISOString(), query.range.end.toISOString()];
};

const DEFAULT_PARAMS = {
  events: [] as TestEvent[],
  defaultVisibleDate: DEFAULT_TESTING_VISIBLE_DATE,
  resources: [ResourceBuilder.new().build()],
};

describe('Lazy loading - EventTimelinePremiumStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should fetch the visible range on the first mount notification', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const params = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    };
    const store = new EventTimelinePremiumStore(params);
    store.updateStateFromParameters(params);

    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(1);
    expect(store.state.eventIdList).to.have.length(1);
  });

  it('should fetch the whole days of the preset in the display timezone', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const params = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
      defaultPreset: 'dayAndHour' as const,
      // July 1st at midnight in UTC is June 30th at 20:00 in New York, where the 4 days of the
      // preset start.
      defaultVisibleDate: createDate('2025-07-01T00:00:00', 'UTC'),
      displayTimezone: 'America/New_York',
    };
    const store = new EventTimelinePremiumStore(params);
    store.updateStateFromParameters(params);

    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(1);
    // From June 30th to July 3rd in New York.
    expect(getFetchedRange(dataSource.getEvents)).to.deep.equal([
      '2025-06-30T04:00:00.000Z',
      '2025-07-04T04:00:00.000Z',
    ]);
  });

  it('should NOT fetch before updateStateFromParameters is called', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const params = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    };
    const store = new EventTimelinePremiumStore(params);

    // Mutate the visible date so the range key would change if the selector were live.
    // With `hasInitialized=false`, the selector must keep returning `null` and the effect
    // must not run. Regression test: if a future change toggles `hasInitialized` early,
    // this navigation would trigger an extra fetch.
    store.goToNextVisibleDate(noopUIEvent);

    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(0);
  });

  it('should fetch a new range when visibleDate moves outside of the cached range', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const params = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    };
    const store = new EventTimelinePremiumStore(params);
    store.updateStateFromParameters(params);

    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(1);

    store.goToNextVisibleDate(noopUIEvent);
    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(2);
  });

  it('should drop a late-arriving stale fetch whose range overlaps the latest one', async () => {
    // A=July (stale, returns deleted events), B=July+August (latest, server says July is empty).
    // A must not resurrect July events into B's authoritative answer.
    let resolveA: (result: { events: TestEvent[] }) => void = () => {};
    let resolveB: (result: { events: TestEvent[] }) => void = () => {};
    const staleJuly: TestEvent[] = [
      {
        id: 'j1',
        start: '2025-07-01T00:00:00.000Z',
        end: '2025-07-01T11:00:00.000Z',
        title: 'Stale July',
      },
    ];
    const augustOnly: TestEvent[] = [
      {
        id: 'a1',
        start: '2025-08-01T00:00:00.000Z',
        end: '2025-08-01T11:00:00.000Z',
        title: 'Authoritative August',
      },
    ];
    let callIndex = 0;
    const dataSource = {
      getEvents: vi.fn(
        () =>
          new Promise<{ events: TestEvent[] }>((resolve) => {
            callIndex += 1;
            if (callIndex === 1) {
              resolveA = resolve;
            } else {
              resolveB = resolve;
            }
          }),
      ),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const params = {
      ...DEFAULT_PARAMS,
      defaultPreset: 'dayAndWeek' as const,
    };
    const store = new EventTimelinePremiumStore({
      ...params,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });
    store.updateStateFromParameters({
      ...params,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });
    await flushEffect();
    await flushFetch();

    // Expand the range so B's request covers A's plus more (overlap).
    store.setPreset('monthAndYear', noopUIEvent);
    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(2);

    resolveB({ events: augustOnly });
    await flushEffect();
    expect(store.state.eventIdList).to.deep.equal(['a1']);

    // A's late arrival carries July events that B's authoritative response excluded.
    // The plugin must drop A entirely — no resurrection into state nor cache.
    resolveA({ events: staleJuly });
    await flushEffect();
    expect(store.state.eventIdList).to.deep.equal(['a1']);
  });

  it('should NOT fetch again when visibleDate changes but the range stays the same', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const params = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    };
    const store = new EventTimelinePremiumStore(params);
    store.updateStateFromParameters(params);

    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(1);

    // `dayAndHour` snaps the range to startOfDay(visibleDate), so moving a few hours within the same day keeps it identical.
    const sameDayLater = addHours(DEFAULT_TESTING_VISIBLE_DATE, 5);
    store.goToDate(sameDayLater, noopUIEvent);

    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(1);
  });

  it('should fetch a new range when the preset changes', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const params = {
      ...DEFAULT_PARAMS,
      defaultPreset: 'dayAndHour' as const,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    };
    const store = new EventTimelinePremiumStore(params);
    store.updateStateFromParameters(params);

    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(1);

    store.setPreset('monthAndYear', noopUIEvent);

    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(2);
  });

  it('should coalesce multiple range-changing updates within the same tick into a single fetch', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const params = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    };
    const store = new EventTimelinePremiumStore(params);
    store.updateStateFromParameters(params);

    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(1);

    // Two synchronous navigations within the same tick. Without coalescing, the
    // effect captures a different range on each fire and schedules two microtasks,
    // producing a wasted fetch for the intermediate range.
    store.goToNextVisibleDate(noopUIEvent);
    store.goToNextVisibleDate(noopUIEvent);

    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(2);

    // Third navigation AFTER the microtask drained. Catches regressions where
    // `isFetchScheduled` isn't reset and the lazy loader freezes after the first batch.
    store.goToNextVisibleDate(noopUIEvent);
    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(3);
  });

  it('should reuse cached events when navigating back to a previously fetched range', async () => {
    const source = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const dataSource = createCachedDataSource(source);
    const params = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    };
    const store = new EventTimelinePremiumStore(params);
    store.updateStateFromParameters(params);

    await flushEffect();
    await flushFetch();
    expect(source.getEvents.mock.calls.length).to.equal(1);

    store.goToNextVisibleDate(noopUIEvent);
    await flushEffect();
    await flushFetch();
    expect(source.getEvents.mock.calls.length).to.equal(2);

    store.goToPreviousVisibleDate(noopUIEvent);
    await flushEffect();
    await flushFetch();

    expect(source.getEvents.mock.calls.length).to.equal(2);
  });

  it('should clear state.errors after a successful fetch', async () => {
    let callCount = 0;
    const dataSource = {
      getEvents: vi.fn(() => {
        callCount += 1;
        if (callCount === 1) {
          return Promise.reject(new Error('Transient'));
        }
        return Promise.resolve({ events: buildEvents() });
      }),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const params = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    };
    const store = new EventTimelinePremiumStore(params);
    store.updateStateFromParameters(params);

    await expect(async () => {
      await flushEffect();
      await flushFetch();
    }).toErrorDev([
      'MUI X Scheduler: The user was shown the `loadingError` error, caused by: Error: Transient',
    ]);
    expect(store.state.errors).to.have.length(1);

    store.goToNextVisibleDate(noopUIEvent);
    await flushEffect();
    await flushFetch();

    expect(store.state.errors).to.have.length(0);
  });
});
