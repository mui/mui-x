import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, DEFAULT_TESTING_VISIBLE_DATE, EventBuilder } from 'test/utils/scheduler';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { disposeSymbol } from '@mui/x-internals/disposable';
import type { SchedulerEvent } from '@mui/x-scheduler-internals/models';
import {
  buildEvents,
  DEFAULT_PARAMS,
  flushFetch,
  flushEffect,
  noopPersist,
  noopUIEvent,
} from '../../internals/tests/disposeTestHelpers';
import { createCachedDataSource } from '../../internals/data-source';
import { EventCalendarPremiumStore } from '../EventCalendarPremiumStore';
import { dataSourceStoreFeature } from '../../internals/features/dataSourceStoreFeature';

const buildViewDefinition = (): any => ({
  siblingVisibleDateGetter: ({ visibleDate }: any) => visibleDate,
  visibleDaysSelector: (state: any): BaseTemporal.PlainDate[] =>
    Array.from({ length: 7 }, (_, i) =>
      schedulerOtherSelectors.visiblePlainDate(state).add({ days: i }),
    ),
});

describe('Dispose - EventCalendarPremiumStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should not write to the store when a pending getEvents resolves after dispose', async () => {
    let resolveFetch!: (value: { events: SchedulerEvent[] }) => void;
    const fetchPromise = new Promise<{ events: SchedulerEvent[] }>((resolve) => {
      resolveFetch = resolve;
    });
    const dataSource = {
      getEvents: vi.fn(() => fetchPromise),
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
    expect(store.state.eventIdList).to.have.length(0);

    store[disposeSymbol]();

    resolveFetch({ events: buildEvents() });
    await flushEffect();
    await flushEffect();

    expect(store.state.eventIdList).to.have.length(0);
  });

  it('should not fetch when it is disposed right after a navigation', async () => {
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
    store[disposeSymbol]();

    await flushFetch();
    await flushEffect();

    expect(dataSource.getEvents.mock.calls.length).to.equal(1);
  });

  it('should not call dataSource.persist when an eventsUpdated is published after dispose', async () => {
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: vi.fn(noopPersist),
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

    store[disposeSymbol]();

    const updated = EventBuilder.new()
      .id('1')
      .title('Updated')
      .span('2025-07-01T00:00:00.000Z', '2025-07-01T11:00:00.000Z')
      .build();
    store.publishEvent('eventsUpdated', {
      deleted: [],
      updated: [updated],
      created: [],
      updatedFrom: [{ ...updated, title: 'Original' }],
    });

    await flushEffect();

    expect(dataSource.capabilities.editing.persist.mock.calls.length).to.equal(0);
  });

  it('should not start a new fetch when state changes after dispose', async () => {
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

    store[disposeSymbol]();

    store.goToDate(addDays(DEFAULT_TESTING_VISIBLE_DATE, 30), noopUIEvent);

    await flushEffect();
    await flushFetch();

    expect(dataSource.getEvents.mock.calls.length).to.equal(1);
  });

  it('should be safe to dispose twice', async () => {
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

    store[disposeSymbol]();
    expect(() => store[disposeSymbol]()).not.to.throw();
  });

  it('should not crash when disposing after a cache-hit navigation', async () => {
    const source = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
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
    });
    store.setViewDefinition(buildViewDefinition());

    // First fetch hydrates the cache for the initial range.
    await flushEffect();
    await flushFetch();
    expect(source.getEvents.mock.calls.length).to.equal(1);

    // Navigate away and back: the second navigation hits the cache.
    store.goToDate(addDays(DEFAULT_TESTING_VISIBLE_DATE, 30), noopUIEvent);
    await flushEffect();
    await flushFetch();
    store.goToDate(DEFAULT_TESTING_VISIBLE_DATE, noopUIEvent);
    await flushEffect();
    await flushFetch();

    expect(() => store[disposeSymbol]()).not.to.throw();
    // No third fetch: the return navigation was served from the cache.
    expect(source.getEvents.mock.calls.length).to.equal(2);
  });

  it('should not push a user-facing error when persist rejects after dispose', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    let rejectPersist!: (reason: unknown) => void;
    const persistPromise = new Promise<void>((_, reject) => {
      rejectPersist = reject;
    });
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: buildEvents() })),
      capabilities: {
        editing: {
          persist: vi.fn(() => persistPromise),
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

    const updated = EventBuilder.new()
      .id('1')
      .title('Updated')
      .span('2025-07-01T00:00:00.000Z', '2025-07-01T11:00:00.000Z')
      .build();
    store.publishEvent('eventsUpdated', {
      deleted: [],
      updated: [updated],
      created: [],
      updatedFrom: [{ ...updated, title: 'Original' }],
    });

    // Let `persist` start before we dispose.
    await flushEffect();
    expect(dataSource.capabilities.editing.persist.mock.calls.length).to.equal(1);

    store[disposeSymbol]();

    rejectPersist(new Error('boom'));
    await flushEffect();
    await flushEffect();

    expect(store.state.errors).to.have.length(0);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('A change could not be saved, and the component is unmounted'),
      expect.any(Error),
    );

    consoleErrorSpy.mockRestore();
  });
});
