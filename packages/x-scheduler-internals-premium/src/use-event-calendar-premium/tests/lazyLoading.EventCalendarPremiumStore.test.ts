import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addDays,
  createDate,
  DEFAULT_TESTING_VISIBLE_DATE,
  isSameDay,
  setSystemTimezone,
  startOfDay,
} from 'test/utils/scheduler';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { isJSDOM } from 'test/utils/skipIf';
import { eventCalendarAgendaSelectors } from '@mui/x-scheduler-internals/event-calendar-selectors';
import { DEBOUNCE_MS } from '../../internals/data-source/createRangeCache';
import { createCachedDataSource } from '../../internals/data-source';
import type { SchedulerGetEventsRequest } from '../../internals/tests/dataSourceTestHelpers';
import { EventCalendarPremiumStore } from '../EventCalendarPremiumStore';
import { dataSourceStoreFeature } from '../../internals/features/dataSourceStoreFeature';

interface TestEvent {
  id: string;
  start: string;
  end: string;
  title: string;
  allDay?: boolean;
}

const noopPersist = async () => {};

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

const CACHE_TTL_MS = 300_000;

const isEventInRange = (event: TestEvent, { start, end }: { start: Date; end: Date }) =>
  Date.parse(event.start) < end.getTime() && Date.parse(event.end) >= start.getTime();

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
};

// Build a minimal `visibleDaysSelector` returning a `dayCount`-day window starting at the
// store's current `visibleDate` in the display timezone.
const buildViewDefinition = (dayCount = 7): any => ({
  siblingVisibleDateGetter: ({ visibleDate }: any) => visibleDate,
  visibleDaysSelector: (state: any): BaseTemporal.PlainDate[] =>
    Array.from({ length: dayCount }, (_, i) =>
      schedulerOtherSelectors.visiblePlainDate(state).add({ days: i }),
    ),
});

describe('Lazy loading - EventCalendarPremiumStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should fire the initial fetch when a view becomes available', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });

    // View mounts and registers its config. Mirrors `<View>`'s setViewDefinition call.
    store.setViewDefinition(buildViewDefinition());

    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(1);
    expect(store.state.eventIdList).to.have.length(1);
  });

  it('should skip a fetched event with an invalid date and keep the others', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const dataSource = {
      getEvents: vi.fn(async () => ({
        events: [
          ...buildEvents(),
          { id: '2', start: 'not-a-date', end: '2025-07-01T11:00:00.000Z', title: 'Event 2' },
        ],
      })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });
    store.setViewDefinition(buildViewDefinition());

    await flushEffect();
    await flushFetch();

    expect(store.state.eventIdList).to.deep.equal(['1']);
    expect(store.state.errors).to.deep.equal([]);
    expect(consoleError.mock.calls.length).to.equal(1);
    expect(consoleError.mock.calls[0][0]).to.include(
      'MUI X Scheduler: The start "not-a-date" of the event "2" is not a valid date.',
    );
    consoleError.mockRestore();
  });

  it.skipIf(!isJSDOM)(
    'should fetch the days of the view in the display timezone, whatever the timezone of the system',
    async () => {
      setSystemTimezone('Australia/Lord_Howe');
      const dataSource = {
        getEvents: vi.fn(async () => ({ events: buildEvents() })),
        capabilities: {
          editing: {
            persist: noopPersist,
          },
        },
      };
      // Santiago leaves summer time at the end of April 4th, 2026, when 24:00 becomes 23:00.
      const store = new EventCalendarPremiumStore({
        ...DEFAULT_PARAMS,
        dataSource,
        storeFeatures: { dataSource: dataSourceStoreFeature },
        displayTimezone: 'America/Santiago',
        // Midnight on April 5th, 2026 in Santiago.
        defaultVisibleDate: createDate('2026-04-05T04:00:00Z'),
      });
      store.setViewDefinition(buildViewDefinition(1));

      await flushEffect();
      await flushFetch();

      expect(dataSource.getEvents.mock.calls.length).to.equal(1);
      expect(getFetchedRange(dataSource.getEvents)).to.deep.equal([
        '2026-04-05T04:00:00.000Z',
        '2026-04-06T04:00:00.000Z',
      ]);
    },
  );

  it('should fetch the hour a DST transition repeats at the end of the last day of the view', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
      displayTimezone: 'America/Santiago',
      // Midnight on April 4th, 2026 in Santiago, whose last hour occurs twice.
      defaultVisibleDate: createDate('2026-04-04T03:00:00Z'),
    });
    store.setViewDefinition(buildViewDefinition(1));

    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(1);
    // The range ends after the repeated hour.
    expect(getFetchedRange(dataSource.getEvents)).to.deep.equal([
      '2026-04-04T03:00:00.000Z',
      '2026-04-05T04:00:00.000Z',
    ]);
  });

  it.each(['Asia/Tokyo', 'America/Los_Angeles'])(
    'should load an all-day event on its dates displayed in %s',
    async (displayTimezone) => {
      const dataSource = {
        getEvents: vi.fn(async (): Promise<{ events: TestEvent[] }> => ({
          events: [
            { id: '1', title: 'Holiday', start: '2025-07-01', end: '2025-07-02', allDay: true },
          ],
        })),
        capabilities: {
          editing: {
            persist: noopPersist,
          },
        },
      };
      const store = new EventCalendarPremiumStore({
        ...DEFAULT_PARAMS,
        dataSource,
        storeFeatures: { dataSource: dataSourceStoreFeature },
        displayTimezone,
        defaultVisibleDate: createDate('2025-07-01T00:00:00', displayTimezone),
      });
      store.setViewDefinition(buildViewDefinition(1));

      await flushEffect();
      await flushFetch();

      // The whole July 1st of the display timezone.
      expect(getFetchedRange(dataSource.getEvents)).to.deep.equal([
        createDate('2025-07-01T00:00:00', displayTimezone).toISOString(),
        createDate('2025-07-02T00:00:00', displayTimezone).toISOString(),
      ]);
      expect(
        store.state.processedEventLookup.get('1')!.start.toPlainDateTime().toString(),
      ).to.equal('2025-07-01T00:00:00');
    },
  );

  it('should NOT fetch before a view registers (visibleDays empty)', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });

    // No setViewDefinition call. visibleDaysSelector returns [] → effect must bail.
    store.goToDate(addDays(DEFAULT_TESTING_VISIBLE_DATE, 30), noopUIEvent);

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
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });
    store.setViewDefinition(buildViewDefinition());

    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(1);

    store.goToDate(addDays(DEFAULT_TESTING_VISIBLE_DATE, 30), noopUIEvent);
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
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });
    store.setViewDefinition(buildViewDefinition());

    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(1);

    // Two synchronous navigations within the same tick. Without coalescing, the
    // effect schedules two microtasks producing a wasted fetch for the
    // intermediate range.
    store.goToDate(addDays(DEFAULT_TESTING_VISIBLE_DATE, 30), noopUIEvent);
    store.goToDate(addDays(DEFAULT_TESTING_VISIBLE_DATE, 60), noopUIEvent);

    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(2);

    // Third navigation AFTER the microtask drained. Catches regressions where
    // `isFetchScheduled` isn't reset and the lazy loader freezes after the first batch.
    store.goToDate(addDays(DEFAULT_TESTING_VISIBLE_DATE, 90), noopUIEvent);
    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(3);
  });

  it('should not overwrite the visible range with a late-arriving fetch from a stale range', async () => {
    let resolveA: (result: { events: TestEvent[] }) => void = () => {};
    let resolveB: (result: { events: TestEvent[] }) => void = () => {};
    const eventsA: TestEvent[] = [
      {
        id: 'a',
        start: '2025-07-01T00:00:00.000Z',
        end: '2025-07-01T11:00:00.000Z',
        title: 'Event A',
      },
    ];
    const eventsB: TestEvent[] = [
      {
        id: 'b',
        start: '2025-09-01T00:00:00.000Z',
        end: '2025-09-01T11:00:00.000Z',
        title: 'Event B',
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
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });
    store.setViewDefinition(buildViewDefinition());
    await flushEffect();
    await flushFetch();

    // Navigate to B before A resolves.
    store.goToDate(createDate('2025-09-15T00:00:00Z'), noopUIEvent);
    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(2);

    resolveB({ events: eventsB });
    await flushEffect();
    expect(store.state.eventIdList).to.include('b');

    // A resolves late → must NOT drop B's data, nor add its own.
    resolveA({ events: eventsA });
    await flushEffect();
    expect(store.state.eventIdList).to.deep.equal(['b']);
  });

  it('should keep loading when a stale fetch resolves while the latest one is pending', async () => {
    let resolveA: (result: { events: TestEvent[] }) => void = () => {};
    let resolveB: (result: { events: TestEvent[] }) => void = () => {};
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
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });
    store.setViewDefinition(buildViewDefinition());
    await flushEffect();
    await flushFetch();

    // Navigate to B before A resolves.
    store.goToDate(createDate('2025-09-15T00:00:00Z'), noopUIEvent);
    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(2);
    expect(store.state.isLoading).to.equal(true);

    resolveA({ events: [] });
    await flushEffect();
    expect(store.state.isLoading).to.equal(true);

    resolveB({ events: [] });
    await flushEffect();
    expect(store.state.isLoading).to.equal(false);
  });

  it('should keep loading when a stale fetch rejects while the latest one is pending', async () => {
    let rejectA: (error: Error) => void = () => {};
    let resolveB: (result: { events: TestEvent[] }) => void = () => {};
    let callIndex = 0;
    const dataSource = {
      getEvents: vi.fn(
        () =>
          new Promise<{ events: TestEvent[] }>((resolve, reject) => {
            callIndex += 1;
            if (callIndex === 1) {
              rejectA = reject;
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
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });
    store.setViewDefinition(buildViewDefinition());
    await flushEffect();
    await flushFetch();

    // Navigate to B before A rejects.
    store.goToDate(createDate('2025-09-15T00:00:00Z'), noopUIEvent);
    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(2);

    rejectA(new Error('Network error'));
    await flushEffect();
    expect(store.state.isLoading).to.equal(true);
    expect(store.state.errors).to.have.length(0);

    resolveB({ events: [] });
    await flushEffect();
    expect(store.state.isLoading).to.equal(false);
  });

  it('should stop loading when the display timezone changes while a fetch is pending', async () => {
    let resolveA: (result: { events: TestEvent[] }) => void = () => {};
    let resolveB: (result: { events: TestEvent[] }) => void = () => {};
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
    const parameters = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
      defaultVisibleDate: createDate('2025-07-01T12:00:00Z'),
      displayTimezone: 'UTC',
    };
    const store = new EventCalendarPremiumStore(parameters);
    store.setViewDefinition(buildViewDefinition());
    await flushEffect();
    await flushFetch();

    // Same calendar days, but different timestamps.
    store.updateStateFromParameters({ ...parameters, displayTimezone: 'America/New_York' });
    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls.length).to.equal(2);

    resolveA({ events: [] });
    await flushEffect();
    resolveB({ events: buildEvents() });
    await flushEffect();
    expect(store.state.isLoading).to.equal(false);
    expect(store.state.eventIdList).to.have.length(1);
  });

  it('should fetch whole days when the display timezone changes', async () => {
    const source = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const dataSource = createCachedDataSource(source);
    const parameters = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
      defaultVisibleDate: createDate('2025-07-02T00:00:00Z'),
      displayTimezone: 'UTC',
    };
    const store = new EventCalendarPremiumStore(parameters);
    store.setViewDefinition(buildViewDefinition(1));
    await flushEffect();
    await flushFetch();

    // The view shows July 1st in New York. The cache holds its last 4 hours, on July 2nd in UTC, but
    // a source that compares days needs the whole one.
    store.updateStateFromParameters({ ...parameters, displayTimezone: 'America/New_York' });
    await flushEffect();
    await flushFetch();

    expect(source.getEvents.mock.calls.length).to.equal(2);
    expect(getFetchedRange(source.getEvents, 1)).to.deep.equal([
      '2025-07-01T04:00:00.000Z',
      '2025-07-02T04:00:00.000Z',
    ]);
  });

  it('should refetch the cached part of the range when it expires while a trimmed fetch is pending', async () => {
    const event: TestEvent = {
      id: 'cached',
      start: '2025-07-05T10:00:00.000Z',
      end: '2025-07-05T11:00:00.000Z',
      title: 'Cached event',
    };
    let resolvePending: () => void = () => {};
    let callIndex = 0;
    const source = {
      getEvents: vi.fn(({ query }: SchedulerGetEventsRequest) => {
        callIndex += 1;
        const events = isEventInRange(event, query.range) ? [event] : [];
        if (callIndex !== 2) {
          return Promise.resolve({ events });
        }
        return new Promise<{ events: TestEvent[] }>((resolve) => {
          resolvePending = () => resolve({ events });
        });
      }),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const dataSource = createCachedDataSource(source);
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
      defaultVisibleDate: createDate('2025-07-01T00:00:00Z'),
    });
    store.setViewDefinition(buildViewDefinition(10));
    await flushEffect();
    await flushFetch();
    expect(store.state.eventIdList).to.include('cached');

    // Navigate just before the cache expires: only the days after July 10 are requested.
    await vi.advanceTimersByTimeAsync(CACHE_TTL_MS - 1_000);
    store.goToDate(createDate('2025-07-05T00:00:00Z'), noopUIEvent);
    await flushEffect();
    await flushFetch();
    expect(source.getEvents.mock.calls).to.have.length(2);

    // The cached July 5 to 10 expires before the request settles.
    await vi.advanceTimersByTimeAsync(2_000);
    resolvePending();
    await flushEffect();
    await flushFetch();

    expect(source.getEvents.mock.calls).to.have.length(3);
    expect(store.state.isLoading).to.equal(false);
    expect(store.state.eventIdList).to.include('cached');
  });

  it('should not mark hours that were not fetched as cached when trimming in another timezone', async () => {
    // 21:00 on July 9 in New York.
    const event: TestEvent = {
      id: 'late',
      start: '2025-07-10T01:00:00.000Z',
      end: '2025-07-10T02:00:00.000Z',
      title: 'Late event',
    };
    const source = {
      getEvents: vi.fn(async ({ query }: SchedulerGetEventsRequest) => ({
        events: isEventInRange(event, query.range) ? [event] : [],
      })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const dataSource = createCachedDataSource(source);
    const parameters = {
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
      defaultVisibleDate: createDate('2025-07-10T12:00:00Z'),
      displayTimezone: 'UTC',
    };
    const store = new EventCalendarPremiumStore(parameters);
    store.setViewDefinition(buildViewDefinition(10));
    await flushEffect();
    await flushFetch();

    // July 5 to 14 in New York: the cached UTC days trim the request partway through July 9.
    await vi.advanceTimersByTimeAsync(60_000);
    store.updateStateFromParameters({ ...parameters, displayTimezone: 'America/New_York' });
    store.goToDate(createDate('2025-07-05T12:00:00Z'), noopUIEvent);
    await flushEffect();
    await flushFetch();

    // The UTC days expire, the New York ones are still cached.
    await vi.advanceTimersByTimeAsync(CACHE_TTL_MS - 30_000);
    store.goToDate(createDate('2025-07-09T12:00:00Z'), noopUIEvent);
    await flushEffect();
    await flushFetch();

    expect(store.state.isLoading).to.equal(false);
    expect(store.state.eventIdList).to.include('late');
  });

  it('should not fetch again when the visible date moves within the same day', async () => {
    const dataSource = {
      getEvents: vi.fn(async (_request: SchedulerGetEventsRequest) => ({ events: [] })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    // The day view keeps the time of `visibleDate` in its days
    const morning = createDate('2025-07-03T10:00:00Z');
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
      defaultVisibleDate: morning,
    });

    store.setViewDefinition(buildViewDefinition(1));
    await flushEffect();
    await flushFetch();
    expect(dataSource.getEvents.mock.calls).to.have.length(1);
    const { start } = dataSource.getEvents.mock.calls[0][0].query.range;
    expect(start).toEqualDateTime(startOfDay(morning));

    store.goToDate(startOfDay(morning), noopUIEvent);
    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls).to.have.length(1);
  });

  it('should request the range until the end of the last visible day', async () => {
    const dataSource = {
      getEvents: vi.fn(async (_request: SchedulerGetEventsRequest) => ({ events: [] })),
      capabilities: {
        editing: {
          persist: noopPersist,
        },
      },
    };
    const store = new EventCalendarPremiumStore({
      ...DEFAULT_PARAMS,
      dataSource,
      storeFeatures: { dataSource: dataSourceStoreFeature },
    });
    store.setViewDefinition(buildViewDefinition(7));

    await flushEffect();
    await flushFetch();

    const { start, end } = dataSource.getEvents.mock.calls[0][0].query.range;
    expect(start).toEqualDateTime(startOfDay(DEFAULT_TESTING_VISIBLE_DATE));
    expect(end).toEqualDateTime(startOfDay(addDays(DEFAULT_TESTING_VISIBLE_DATE, 7)));
  });

  describe('view without visible days', () => {
    // The agenda view can have no visible day, so it provides its own range
    const agendaViewDefinition: any = {
      siblingVisibleDateGetter: ({ visibleDate }: any) => visibleDate,
      visibleDaysSelector: eventCalendarAgendaSelectors.visibleDays,
      fetchRangeSelector: eventCalendarAgendaSelectors.fetchRange,
    };

    it('should not fetch when a view without a range selector has no visible day', async () => {
      const dataSource = {
        getEvents: vi.fn(async () => ({ events: buildEvents() })),
        capabilities: {
          editing: {
            persist: noopPersist,
          },
        },
      };
      const store = new EventCalendarPremiumStore({
        ...DEFAULT_PARAMS,
        dataSource,
        storeFeatures: { dataSource: dataSourceStoreFeature },
      });

      store.setViewDefinition(buildViewDefinition(0));

      await flushEffect();
      await flushFetch();

      expect(dataSource.getEvents.mock.calls).to.have.length(0);
    });

    it('should fetch the whole horizon when the agenda hides the empty days', async () => {
      const dataSource = {
        getEvents: vi.fn(async (_request: SchedulerGetEventsRequest) => ({ events: [] })),
        capabilities: {
          editing: {
            persist: noopPersist,
          },
        },
      };
      const store = new EventCalendarPremiumStore({
        ...DEFAULT_PARAMS,
        dataSource,
        storeFeatures: { dataSource: dataSourceStoreFeature },
        defaultPreferences: { showEmptyDaysInAgenda: false },
      });

      store.setViewDefinition(agendaViewDefinition);

      await flushEffect();
      await flushFetch();

      expect(dataSource.getEvents.mock.calls).to.have.length(1);
      const { start, end } = dataSource.getEvents.mock.calls[0][0].query.range;
      expect(isSameDay(start, DEFAULT_TESTING_VISIBLE_DATE)).to.equal(true);
      expect(end).toEqualDateTime(startOfDay(addDays(DEFAULT_TESTING_VISIBLE_DATE, 180)));
    });

    it('should only fetch the uncovered part of the horizon after navigating', async () => {
      const source = {
        getEvents: vi.fn(async (_request: SchedulerGetEventsRequest) => ({
          events: [] as TestEvent[],
        })),
        capabilities: {
          editing: {
            persist: noopPersist,
          },
        },
      };
      const dataSource = createCachedDataSource(source);
      const store = new EventCalendarPremiumStore({
        ...DEFAULT_PARAMS,
        dataSource,
        storeFeatures: { dataSource: dataSourceStoreFeature },
        defaultPreferences: { showEmptyDaysInAgenda: false },
      });

      store.setViewDefinition(agendaViewDefinition);
      await flushEffect();
      await flushFetch();

      store.goToDate(addDays(DEFAULT_TESTING_VISIBLE_DATE, 12), noopUIEvent);
      await flushEffect();
      await flushFetch();

      expect(source.getEvents.mock.calls).to.have.length(2);
      const { start, end } = source.getEvents.mock.calls[1][0].query.range;
      expect(start).toEqualDateTime(startOfDay(addDays(DEFAULT_TESTING_VISIBLE_DATE, 180)));
      expect(end).toEqualDateTime(startOfDay(addDays(DEFAULT_TESTING_VISIBLE_DATE, 192)));

      // Navigating back to the cached horizon fetches nothing
      store.goToDate(DEFAULT_TESTING_VISIBLE_DATE, noopUIEvent);
      await flushEffect();
      await flushFetch();

      expect(source.getEvents.mock.calls).to.have.length(2);
      expect(store.state.isLoading).to.equal(false);
    });

    it('should keep the same range across the loading flip when the agenda hides empty days and weekends', async () => {
      const dataSource = {
        getEvents: vi.fn(async (_request: SchedulerGetEventsRequest) => ({ events: [] })),
        capabilities: {
          editing: {
            persist: noopPersist,
          },
        },
      };
      const store = new EventCalendarPremiumStore({
        ...DEFAULT_PARAMS,
        dataSource,
        storeFeatures: { dataSource: dataSourceStoreFeature },
        defaultVisibleDate: createDate('2025-07-01T00:00:00Z'), // Tuesday
        defaultPreferences: { showEmptyDaysInAgenda: false, showWeekends: false },
      });

      store.setViewDefinition(agendaViewDefinition);

      await flushEffect();
      await flushFetch();
      await flushEffect();
      await flushFetch();

      expect(dataSource.getEvents.mock.calls).to.have.length(1);
      expect(store.state.isLoading).to.equal(false);
      expect(eventCalendarAgendaSelectors.visibleDays(store.state as any)).to.have.length(0);
    });
  });
});
