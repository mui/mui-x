import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDate, createStoreOccurrence, ResourceBuilder } from 'test/utils/scheduler';
import {
  schedulerEventSelectors,
  schedulerOtherSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import { EventCalendarPremiumStore } from '../../use-event-calendar-premium';
import { EventTimelinePremiumStore } from '../../use-event-timeline-premium';
import { dependenciesStoreFeature } from '../features/dependenciesStoreFeature';
import { schedulerRecurringEventsPlugin } from '../plugins';
import { createCachedDataSource } from '../data-source';
import { dataSourceStoreFeature } from '../features/dataSourceStoreFeature';

const VISIBLE_DATE = createDate('2025-07-03T00:00:00Z');
const FAR_DATE = createDate('2025-09-18T00:00:00Z');
const RESOURCES = [ResourceBuilder.new().id('r1').build()];

const buildEvent = (id: string, day: string, extra: object = {}): any => ({
  id,
  title: `old ${id}`,
  start: `${day}T09:00:00.000Z`,
  end: `${day}T10:00:00.000Z`,
  resource: 'r1',
  ...extra,
});

const viewDefinition: any = {
  siblingVisibleDateGetter: ({ visibleDate }: any) => visibleDate,
  visibleDaysSelector: (state: any) => {
    const first = schedulerOtherSelectors.visiblePlainDate(state);
    return Array.from({ length: 7 }, (_, index) => first.add({ days: index }));
  },
};

const flush = async (ms = 200) => {
  await vi.advanceTimersByTimeAsync(ms);
};

/**
 * A server whose saves and loads settle when the test says so.
 */
function createServer(initialEvents: any[], initialDependencies?: any[]) {
  const server = {
    events: initialEvents,
    dependencies: initialDependencies,
    saves: [] as { request: any; resolve: (value?: any) => void; reject: (error: any) => void }[],
    loads: [] as { request: any; resolve: () => void; reject: (error: any) => void }[],
    manualLoads: false,
    listeners: new Set<() => void>(),
    source: {} as any,
  };
  server.source = {
    getEvents: vi.fn((request: any) => {
      const { start, end } = request.query.range;
      const read = () => ({
        events: server.events.filter(
          (event) =>
            Date.parse(event.start) < end.getTime() && Date.parse(event.end) > start.getTime(),
        ),
      });
      if (!server.manualLoads) {
        return Promise.resolve(read());
      }
      const snapshot = read();
      return new Promise((resolve, reject) => {
        server.loads.push({ request, resolve: () => resolve(snapshot), reject });
      });
    }),
    capabilities: {
      ...(initialDependencies && {
        dependencies: {
          getDependencies: vi.fn(async () => ({ dependencies: server.dependencies })),
        },
      }),
      editing: {
        persist: vi.fn(
          ({ changes }: any) =>
            new Promise((resolve, reject) => {
              server.saves.push({ request: changes, resolve, reject });
            }),
        ),
      },
    },
    subscribe: (_type: 'change', listener: () => void) => {
      server.listeners.add(listener);
      return () => server.listeners.delete(listener);
    },
  };
  return server;
}

const titles = (store: any) =>
  Object.fromEntries(store.state.eventModelList.map((event: any) => [event.id, event.title]));
const starts = (store: any) =>
  Object.fromEntries(
    store.state.eventModelList.map((event: any) => [event.id, new Date(event.start).toISOString()]),
  );

async function createCalendar(server: ReturnType<typeof createServer>, params: object = {}) {
  const store: any = new EventCalendarPremiumStore<any, any>({
    resources: RESOURCES,
    defaultVisibleDate: VISIBLE_DATE,
    dataSource: server.source,
    storeFeatures: {
      dataSource: dataSourceStoreFeature,
      recurringEvents: schedulerRecurringEventsPlugin,
    },
    ...params,
  } as any);
  store.prepareInitialView(viewDefinition);
  store.setViewDefinition(viewDefinition);
  await flush();
  return store;
}

async function createTimeline(server: ReturnType<typeof createServer>, params: object = {}) {
  const parameters: any = {
    resources: RESOURCES,
    defaultVisibleDate: VISIBLE_DATE,
    defaultPreset: 'dayAndMonth',
    dataSource: server.source,
    storeFeatures: {
      dataSource: dataSourceStoreFeature,
      recurringEvents: schedulerRecurringEventsPlugin,
      dependencies: dependenciesStoreFeature,
    },
    ...params,
  };
  const store: any = new EventTimelinePremiumStore<any, any>(parameters);
  store.updateStateFromParameters(parameters);
  await flush();
  return store;
}

beforeEach(() => {
  vi.useFakeTimers({ now: VISIBLE_DATE });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

[
  { name: 'EventCalendarPremiumStore', create: createCalendar },
  { name: 'EventTimelinePremiumStore', create: createTimeline },
].forEach(({ name, create }) => {
  describe(`${name} - data source contract`, () => {
    const twoEvents = () => [buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-05')];

    it('should save the changes without calling `onEventsChange`, and warn about it', async () => {
      const onEventsChange = vi.fn();
      const server = createServer(twoEvents());
      let store: any;
      await expect(async () => {
        store = await create(server, { onEventsChange });
      }).toWarnDev('`onEventsChange` is not called when there is a `dataSource`');
      store.updateEvent({ id: 'a', title: 'new a' });
      store.deleteEvent('b');
      await flush();
      server.saves.forEach((save) => save.resolve());
      await flush();
      expect(titles(store)).to.deep.equal({ a: 'new a' });
      expect(onEventsChange.mock.calls).to.have.length(0);
    });

    it('should be read-only when the source cannot save', async () => {
      const server = createServer(twoEvents());
      delete server.source.capabilities.editing;
      const store = await create(server);
      expect(schedulerEventSelectors.isReadOnly(store.state, 'a')).to.equal(true);
    });

    it('should be read-only when the source cannot save, whatever the event and its resource say', async () => {
      const server = createServer([buildEvent('a', '2025-07-04', { readOnly: false })]);
      delete server.source.capabilities.editing;
      const store = await create(server, {
        resources: [{ ...RESOURCES[0], areEventsReadOnly: false }],
      });
      expect(schedulerEventSelectors.isReadOnly(store.state, 'a')).to.equal(true);
    });

    it('should drop a change when the source cannot save', async () => {
      const server = createServer(twoEvents());
      delete server.source.capabilities.editing;
      const store = await create(server);
      expect(() => store.updateEvent({ id: 'a', title: 'new a' })).toWarnDev(
        'MUI X Scheduler: A change was ignored because the `dataSource` cannot save it.',
      );
      await flush();
      expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
      expect(store.state.pendingEventIds.size).to.equal(0);
    });

    it('should warn when there is also an `events` prop', async () => {
      const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await create(createServer(twoEvents()), { events: twoEvents() });
      expect(consoleWarn.mock.calls.flat().join()).to.contain(
        '`events` is ignored when there is a `dataSource`',
      );
      consoleWarn.mockRestore();
    });

    it('should not paste an event that is not loaded anymore', async () => {
      const store = await create(createServer(twoEvents()));
      store.copyEvent('a');
      store.goToDate(FAR_DATE);
      await flush();
      let pastedId: any;
      expect(() => {
        pastedId = store.pasteEvent({ start: FAR_DATE });
      }).toWarnDev('The event with id="a" was not pasted');
      expect(pastedId).to.equal(null);
    });

    describe('rejected changes', () => {
      const save = (store: any, title = 'new a') =>
        store.saveFromSurface(() => store.updateEvent({ id: 'a', title }));

      it('should undo the change and show why, without logging an error', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        server.saves[0].resolve({
          action: 'reject',
          errors: { message: 'The room is taken.', fields: { start: 'Pick another time.' } },
        });
        await flush();
        expect(titles(store).a).to.equal('old a');
        expect(store.state.errors).to.have.length(1);
        expect(store.state.errors[0].params.messages).to.deep.equal([
          'The room is taken.',
          'Pick another time.',
        ]);
        expect(consoleError.mock.calls).to.have.length(0);
        consoleError.mockRestore();
      });

      it('should show the generic error and send the next changes when `errors` is `null`', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        store.updateEvent({ id: 'b', title: 'new b' });
        await flush();
        server.saves[0].resolve({ action: 'reject', errors: null });
        await flush();
        expect(store.state.errors.map(({ code }: any) => code)).to.deep.equal([
          'somethingWentWrongError',
        ]);
        expect(server.saves).to.have.length(2);
      });

      it('should show the generic error when the source gives none', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        server.saves[0].resolve({ action: 'reject' });
        await flush();
        expect(titles(store).a).to.equal('old a');
        expect(store.state.errors.map(({ code }: any) => code)).to.deep.equal([
          'somethingWentWrongError',
        ]);
      });

      it('should show a change saved from a surface once it is accepted', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        const { save: heldSave } = save(store);
        await flush();
        expect(titles(store).a).to.equal('old a');
        expect(schedulerEventSelectors.isPending(store.state, 'a')).to.equal(true);
        server.saves[0].resolve();
        expect(await heldSave.settled).to.deep.equal({ status: 'saved' });
        expect(titles(store).a).to.equal('new a');
      });

      it('should leave the errors to the surface that is saving', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        const { save: heldSave } = save(store);
        await flush();
        const errors = { message: 'The room is taken.' };
        server.saves[0].resolve({ action: 'reject', errors });
        expect(await heldSave.settled).to.deep.equal({ status: 'rejected', errors });
        expect(titles(store).a).to.equal('old a');
        expect(store.state.errors).to.have.length(0);
        expect(store.state.pendingEventIds.size).to.equal(0);
      });

      it('should show the change and its errors on the component once the surface is closed', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        const { save: heldSave } = save(store);
        await flush();
        heldSave.release();
        expect(titles(store).a).to.equal('new a');
        server.saves[0].resolve({ action: 'reject', errors: { message: 'The room is taken.' } });
        await flush();
        expect(titles(store).a).to.equal('old a');
        expect(store.state.errors).to.have.length(1);
      });

      it('should keep a change made on the event while a surface saves it', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        save(store);
        await flush();
        store.updateEvent({ id: 'a', description: 'other' });
        await flush();
        server.saves[0].resolve();
        await flush();
        expect(titles(store).a).to.equal('new a');
        expect(server.saves[1].request.events.updated[0].model).to.include({
          title: 'new a',
          description: 'other',
        });
      });
    });

    describe('loading', () => {
      it('should request a query with an exclusive end and a signal', async () => {
        const server = createServer(twoEvents());
        await create(server);

        const [request] = server.source.getEvents.mock.calls[0];
        expect(request.query.range.start.getTime() % 86_400_000).to.equal(0);
        expect(request.query.range.end.getTime() % 86_400_000).to.equal(0);
        expect(request.signal).to.be.instanceOf(AbortSignal);
      });

      it('should send the display timezone in the query', async () => {
        const server = createServer(twoEvents());
        const store = await create(server, { displayTimezone: 'America/New_York' });
        const getTimezone = () =>
          server.source.getEvents.mock.calls.at(-1)[0].query.displayTimezone;
        expect(getTimezone()).to.equal('America/New_York');
        store.updateStateFromParameters({ ...store.parameters, displayTimezone: 'Asia/Tokyo' });
        await flush();
        expect(getTimezone()).to.equal('Asia/Tokyo');
      });

      it('should show an error with a retry when the source returns an event that cannot be read', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        server.source.getEvents.mockImplementationOnce(async () => ({ events: [null] }));
        await expect(async () => {
          store.goToDate(FAR_DATE, {} as any);
          await flush();
        }).toErrorDev('The user was shown the `loadingError` error');
        expect(store.state.isLoading).to.equal(false);
        expect(store.state.errors.map(({ code }: any) => code)).to.deep.equal(['loadingError']);

        store.goToDate(VISIBLE_DATE, {} as any);
        await flush();
        expect(store.state.errors).to.have.length(0);
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
      });

      it('should explain what to return when `getEvents` returns a list', async () => {
        const server = createServer(twoEvents());
        server.source.getEvents.mockImplementation(async () => server.events);
        let store: any;
        await expect(async () => {
          store = await create(server);
        }).toErrorDev('`dataSource.getEvents()` should return an object with an `events` array');
        expect(store.state.errors.map(({ code }: any) => code)).to.deep.equal(['loadingError']);
      });

      it('should load the range when the initial events cannot be read', async () => {
        const server = createServer(twoEvents());
        server.source.getInitialEvents = () => ({ events: [null] });
        let store: any;
        await expect(async () => {
          store = await create(server);
        }).toErrorDev('`dataSource.getInitialEvents()` failed');
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
        expect(store.state.isLoading).to.equal(false);
      });

      it('should only read the initial events before the first load', async () => {
        const server = createServer([...twoEvents(), buildEvent('c', '2025-09-19')]);
        server.source.getInitialEvents = vi.fn(() => undefined);
        const store = await create(server);
        expect(server.source.getInitialEvents.mock.calls.length).to.be.greaterThan(0);
        server.source.getInitialEvents.mockClear();
        store.goToDate(FAR_DATE, {} as any);
        await flush();
        store.goToDate(VISIBLE_DATE, {} as any);
        await flush();
        expect(server.source.getInitialEvents.mock.calls).to.have.length(0);
      });

      it('should show the events without a loading state when `getEvents` does not return a promise', async () => {
        const server = createServer([...twoEvents(), buildEvent('c', '2025-09-19')]);
        const store = await create(server);
        const loadingStates: boolean[] = [];
        store.subscribe((state: any) => loadingStates.push(state.isLoading));
        server.source.getEvents.mockImplementation(() => ({ events: server.events }));
        store.goToDate(FAR_DATE, {} as any);
        await flush(0);
        expect(Object.keys(titles(store))).to.include('c');
        expect(loadingStates).not.to.include(true);
      });

      it('should show an error when `getEvents` throws without returning a promise', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer(twoEvents());
        server.source.getEvents.mockImplementation(() => {
          throw new Error('Offline');
        });
        const store = await create(server);
        expect(store.state.isLoading).to.equal(false);
        expect(store.state.errors.map(({ code }: any) => code)).to.deep.equal(['loadingError']);
      });

      it('should abort the request of a range the user left', async () => {
        const server = createServer(twoEvents());
        server.manualLoads = true;
        const store = await create(server);
        store.goToDate(FAR_DATE, {} as any);
        await flush();

        expect(server.loads).to.have.length(2);
        expect(server.loads[0].request.signal.aborted).to.equal(true);
        expect(server.loads[1].request.signal.aborted).to.equal(false);
      });

      it('should not show an error when an aborted request rejects', async () => {
        const server = createServer(twoEvents());
        server.manualLoads = true;
        const store = await create(server);
        store.goToDate(FAR_DATE, {} as any);
        await flush();
        server.loads[0].reject(new DOMException('Aborted', 'AbortError'));
        server.loads[1].resolve();
        await flush();

        expect(store.state.errors).to.have.length(0);
        expect(store.state.isLoading).to.equal(false);
      });

      it('should reload without skeletons when the source emits "change"', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        server.events = [{ ...server.events[0], title: 'changed outside' }];
        server.manualLoads = true;
        server.listeners.forEach((listener) => listener());
        await flush();

        expect(store.state.isLoading).to.equal(false);
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
        server.loads[0].resolve();
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'changed outside' });
      });

      it('should finish a load and then run a single reload when "change" keeps firing', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        server.manualLoads = true;
        server.source.getEvents.mockClear();
        for (let i = 0; i < 5; i += 1) {
          server.listeners.forEach((listener) => listener());
          // eslint-disable-next-line no-await-in-loop
          await flush(50);
        }
        expect(server.loads).to.have.length(1);
        expect(server.loads[0].request.signal.aborted).to.equal(false);
        server.loads[0].resolve();
        await flush();
        expect(server.loads).to.have.length(2);
        server.loads[1].resolve();
        await flush();
        expect(server.loads).to.have.length(2);
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
      });

      it('should load again when the source emits "change" during a load that fails', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        server.manualLoads = true;
        server.listeners.forEach((listener) => listener());
        await flush();
        server.listeners.forEach((listener) => listener());
        await expect(async () => {
          server.loads[0].reject(new Error('offline'));
          await flush();
        }).toErrorDev('offline');
        expect(server.loads).to.have.length(2);
        server.loads[1].resolve();
        await flush();
        expect(store.state.errors).to.have.length(0);
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
      });

      it('should undo the change of an event deleted elsewhere while it was saving', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        server.events = [buildEvent('b', '2025-07-05')];
        server.listeners.forEach((listener) => listener());
        await flush();
        server.saves[0].resolve({ action: 'reject', errors: { message: 'It was deleted.' } });
        await flush();
        expect(titles(store)).to.deep.equal({ b: 'old b' });
      });

      it('should listen to the source only once when navigating', async () => {
        const server = createServer(twoEvents());
        const subscribe = vi.spyOn(server.source, 'subscribe');
        const store = await create(server);
        store.goToDate(FAR_DATE);
        await flush();
        expect(server.source.getEvents.mock.calls).to.have.length(2);
        expect(subscribe.mock.calls).to.have.length(1);
      });

      it('should abort the request when disposed', async () => {
        const server = createServer(twoEvents());
        server.manualLoads = true;
        const store = await create(server);
        store.lazyLoading[Symbol.dispose ?? Symbol.for('Symbol.dispose')]?.();
        expect(server.loads[0].request.signal.aborted).to.equal(true);
      });

      it('should keep the previous events when the new ones cannot be read', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer(twoEvents());
        const store = await create(server);
        server.source.getEvents.mockResolvedValueOnce({ events: [null] } as any);
        server.listeners.forEach((listener) => listener());
        await flush();
        expect(store.state.errors[0].code).to.equal('loadingError');
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
        store.updateEvent({ id: 'a', title: 'new a' });
        expect(titles(store)).to.deep.equal({ a: 'new a', b: 'old b' });
        consoleError.mockRestore();
      });

      it('should stop listening once disposed', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        expect(server.listeners.size).to.equal(1);
        store[Symbol.dispose ?? Symbol.for('Symbol.dispose')]?.();
        store.lazyLoading[Symbol.dispose ?? Symbol.for('Symbol.dispose')]?.();
        expect(server.listeners.size).to.equal(0);
      });
    });

    describe('saving', () => {
      it('should show the change at once and mark the event as pending while it is saving', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();

        expect(titles(store).a).to.equal('new a');
        expect(schedulerEventSelectors.isPending(store.state, 'a')).to.equal(true);
        expect(schedulerEventSelectors.isPending(store.state, 'b')).to.equal(false);
        expect(schedulerEventSelectors.isReadOnly(store.state, 'a')).to.equal(false);

        server.saves[0].resolve();
        await flush();
        expect(titles(store).a).to.equal('new a');
        expect(schedulerEventSelectors.isPending(store.state, 'a')).to.equal(false);
      });

      it('should show the change synchronously', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        expect(titles(store)).to.deep.equal({ a: 'new a', b: 'old b' });
        store.deleteEvent('b');
        expect(titles(store)).to.deep.equal({ a: 'new a' });
      });

      it('should send the changes one at a time, in the order the user made them', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        store.updateEvent({ id: 'b', title: 'new b' });
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'new a', b: 'new b' });
        expect(server.saves).to.have.length(1);
        server.saves[0].resolve();
        await flush();
        expect(server.saves).to.have.length(2);
        server.saves[1].resolve();
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'new a', b: 'new b' });
      });

      it('should load the range again when a change is rejected, as the events can be old', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'mine' });
        await flush();
        server.events = [{ ...server.events[0], title: 'theirs' }];
        server.saves[0].resolve({ action: 'reject' });
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'theirs' });
      });

      it('should not load the range again when a change is discarded', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'mine' });
        await flush();
        server.source.getEvents.mockClear();
        server.saves[0].resolve({ action: 'discard' });
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
        expect(server.source.getEvents.mock.calls).to.have.length(0);
      });

      it('should send the previous model of an updated event', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'first' });
        await flush();
        store.updateEvent({ id: 'a', title: 'second' });
        await flush();
        const [first] = server.saves[0].request.events.updated;
        expect(first.previousModel).to.deep.equal(server.events[0]);
        server.saves[0].resolve({
          action: 'accept',
          events: { updated: [{ ...first.model, version: 2 }] },
        });
        await flush();
        const [second] = server.saves[1].request.events.updated;
        // What the server saved, for example to compare its version.
        expect(second.previousModel).to.include({ title: 'first', version: 2 });
        expect(second.model).to.include({ title: 'second', version: 2 });
      });

      it('should only undo the change that failed', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        store.updateEvent({ id: 'b', title: 'new b' });
        await flush();
        server.saves[0].reject(new Error('offline'));
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'new b' });
        expect(store.state.errors).to.have.length(1);
        server.events = server.events.map((event) =>
          event.id === 'b' ? { ...event, title: 'new b' } : event,
        );
        server.saves[1].resolve();
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'new b' });
        expect(store.state.errors).to.have.length(1);
        consoleError.mockRestore();
      });

      it('should undo a discarded change without any error', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        server.saves[0].resolve({ action: 'discard' });
        await flush();

        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
        expect(store.state.errors).to.have.length(0);
        expect(consoleError.mock.calls).to.have.length(0);
        consoleError.mockRestore();
      });

      it('should bring a deleted event back when the deletion is discarded', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.deleteEvent('a');
        await flush();
        expect(titles(store)).to.deep.equal({ b: 'old b' });
        server.saves[0].resolve({ action: 'discard' });
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
      });

      it('should use the values the server returns, including other events it moved', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        const [{ model: saved }] = server.saves[0].request.events.updated;
        server.saves[0].resolve({
          action: 'accept',
          events: {
            updated: [
              { ...saved, title: 'normalized a' },
              { ...server.events[1], title: 'moved by the server' },
            ],
          },
        });
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'normalized a', b: 'moved by the server' });
      });

      it('should keep the events of the new range when navigating during a save', async () => {
        const server = createServer([...twoEvents(), buildEvent('c', '2025-09-19')]);
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        store.goToDate(FAR_DATE, {} as any);
        await flush();
        expect(Object.keys(titles(store))).to.include('c');
        server.saves[0].resolve();
        await flush();
        expect(Object.keys(titles(store))).to.include('c');
      });

      it('should not bring back the old value when a load started before the save settles after it', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        server.manualLoads = true;
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        // Reads the server before the save is applied.
        store.lazyLoading.loadRange(store.lazyLoading.getVisibleRange());
        await flush();
        server.saves[0].resolve();
        await flush();
        server.loads[0].resolve();
        await flush();
        expect(titles(store).a).to.equal('new a');
      });

      it('should keep an outside change made during a load and a save, when navigating before both settle', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        server.manualLoads = true;
        server.listeners.forEach((listener) => listener());
        await flush();
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        const [{ model: saved }] = server.saves[0].request.events.updated;
        // Another user changes the event after the save, whose response is still on its way.
        server.events = [{ ...saved, title: 'outside a' }, server.events[1]];
        server.listeners.forEach((listener) => listener());
        store.goToDate(createDate('2025-07-04T00:00:00Z'), {});
        await flush();
        server.manualLoads = false;
        server.saves[0].resolve({ action: 'accept', events: { updated: [saved] } });
        await flush();
        server.loads.forEach(({ resolve }) => resolve());
        await flush();
        expect(titles(store).a).to.equal('outside a');
      });

      it('should not duplicate a created event when "change" fires before its save settles', async () => {
        const server = createServer([]);
        const store = await create(server);
        store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        const [created] = server.saves[0].request.events.created;
        const saved = {
          ...created,
          id: 'server-1',
          start: '2025-07-04T09:00:00.000Z',
          end: '2025-07-04T10:00:00.000Z',
        };
        // The realtime message of the save arrives before its response.
        server.events = [saved];
        server.listeners.forEach((listener) => listener());
        await flush();
        expect(store.state.eventModelList).to.have.length(1);
        server.saves[0].resolve({ action: 'accept', events: { created: [saved] } });
        await flush();
        expect(Object.keys(titles(store))).to.deep.equal(['server-1']);
        expect(server.source.getEvents.mock.calls).to.have.length(2);
      });

      it('should keep the edited value when a save fails after the source changed the event', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        server.events = [{ ...server.events[0], title: 'changed outside' }, server.events[1]];
        server.listeners.forEach((listener) => listener());
        await flush();
        expect(titles(store).a).to.equal('new a');
        server.saves[0].reject(new Error('conflict'));
        await flush();
        expect(titles(store).a).to.equal('changed outside');
        consoleError.mockRestore();
      });

      it('should not show anything when a save settles after the store is disposed', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        store.lazyLoading[Symbol.dispose ?? Symbol.for('Symbol.dispose')]?.();
        server.saves[0].resolve({ action: 'reject', errors: { message: 'Taken' } });
        await flush();
        expect(store.state.errors).to.have.length(0);
      });

      it('should log the error of a save that fails after the store is disposed', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        store.lazyLoading[Symbol.dispose ?? Symbol.for('Symbol.dispose')]?.();
        await expect(async () => {
          server.saves[0].reject(new Error('Network down'));
          await flush();
        }).toErrorDev(
          'MUI X Scheduler: A change could not be saved, and the component is unmounted',
        );
        expect(store.state.errors).to.have.length(0);
      });

      it('should go on working after a new event that the getters cannot read', async () => {
        const server = createServer(twoEvents());
        const store = await create(server, {
          eventModelStructure: {
            description: {
              getter: (model: any) => {
                if (model.title === 'broken') {
                  throw new Error('Cannot read the model');
                }
                return model.description;
              },
              setter: (model: any, description: any) => ({ ...model, description }),
            },
          },
        });
        const dates = { start: new Date('2025-07-04'), end: new Date('2025-07-05') };
        expect(() => store.createEvent({ title: 'broken', ...dates })).to.throw(
          'Cannot read the model',
        );
        await flush();
        expect(server.saves).to.have.length(0);

        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'new a', b: 'old b' });
        expect(server.saves).to.have.length(1);
        expect(store.state.isSaving).to.equal(true);
      });
    });

    describe('editing an event that is still saving', () => {
      it('should send the second change after the first one, on top of what the server returned', async () => {
        const server = createServer([buildEvent('a', '2025-07-04', { version: 1 })]);
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'first' });
        await flush();
        store.updateEvent({ id: 'a', description: 'second' });
        await flush();
        expect(store.state.eventModelList[0]).to.include({ title: 'first', description: 'second' });
        expect(server.saves).to.have.length(1);

        const [{ model: first }] = server.saves[0].request.events.updated;
        server.saves[0].resolve({
          action: 'accept',
          events: { updated: [{ ...first, title: 'FIRST', version: 2 }] },
        });
        await flush();
        expect(server.saves).to.have.length(2);
        expect(server.saves[1].request.events.updated[0].model).to.include({
          title: 'FIRST',
          description: 'second',
          version: 2,
        });
        expect(schedulerEventSelectors.isPending(store.state, 'a')).to.equal(true);
        server.saves[1].resolve();
        await flush();
        expect(schedulerEventSelectors.isPending(store.state, 'a')).to.equal(false);
      });

      [
        { outcome: 'accepted', result: undefined, days: ['05', '06', '05'] },
        { outcome: 'rejected', result: { action: 'reject' }, days: ['05', '06', '04'] },
      ].forEach(({ outcome, result, days }) => {
        it(`should save the last of three quick changes when it goes back to a previous value and the first one is ${outcome}`, async () => {
          const server = createServer(twoEvents());
          const store = await create(server);
          for (const day of days) {
            store.updateEvent({
              id: 'a',
              start: createDate(`2025-07-${day}T09:00:00Z`),
              end: createDate(`2025-07-${day}T10:00:00Z`),
            });
            // eslint-disable-next-line no-await-in-loop
            await flush();
          }
          server.saves[0].resolve(result);
          await flush();
          expect(starts(store).a).to.equal(`2025-07-${days[2]}T09:00:00.000Z`);
          server.saves[1].resolve();
          await flush();
          server.saves[2].resolve();
          await flush();
          expect(
            server.saves.map(({ request }) =>
              new Date(request.events.updated[0].model.start).toISOString().slice(8, 10),
            ),
          ).to.deep.equal(days);
          expect(starts(store).a).to.equal(`2025-07-${days[2]}T09:00:00.000Z`);
        });
      });

      it('should not send a change that changes nothing', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'old a' });
        store.deleteEvent('missing');
        await flush();
        expect(server.saves).to.have.length(0);
        expect(store.state.isSaving).to.equal(false);
        expect(store.state.pendingEventIds.size).to.equal(0);
      });

      it('should not send the undone values when the first change is discarded', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'refused' });
        await flush();
        store.updateEvent({ id: 'a', description: 'kept' });
        await flush();
        server.saves[0].resolve({ action: 'discard' });
        await flush();
        expect(server.saves[1].request.events.updated[0].model).to.include({
          title: 'old a',
          description: 'kept',
        });
        expect(store.state.eventModelList[0]).to.include({ title: 'old a', description: 'kept' });
      });

      it('should save a change that goes back to the previous value when the first one fails after the server saved it', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'typo' });
        await flush();
        store.updateEvent({ id: 'a', title: 'old a' });
        await flush();
        // The response is lost, but the server saved the change.
        server.events = [{ ...server.events[0], title: 'typo' }, server.events[1]];
        server.saves[0].reject(new Error('timeout'));
        await flush();
        const { model, previousModel } = server.saves[1].request.events.updated[0];
        expect([previousModel.title, model.title]).to.deep.equal(['typo', 'old a']);
        expect(titles(store).a).to.equal('old a');
      });

      it('should save a change that goes back to the previous value when the first one is rejected after another user changed the event', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        for (const day of ['05', '04']) {
          store.updateEvent({
            id: 'a',
            start: createDate(`2025-07-${day}T09:00:00Z`),
            end: createDate(`2025-07-${day}T10:00:00Z`),
          });
          // eslint-disable-next-line no-await-in-loop
          await flush();
        }
        server.events = [
          {
            ...server.events[0],
            start: '2025-07-06T09:00:00.000Z',
            end: '2025-07-06T10:00:00.000Z',
          },
          server.events[1],
        ];
        server.listeners.forEach((listener) => listener());
        await flush();
        server.saves[0].resolve({ action: 'reject' });
        await flush();
        const { model, previousModel } = server.saves[1].request.events.updated[0];
        expect(
          [previousModel, model].map((event) => new Date(event.start).toISOString().slice(8, 10)),
        ).to.deep.equal(['06', '04']);
        expect(starts(store).a).to.equal('2025-07-04T09:00:00.000Z');
      });

      it('should keep two changes of the same event made in the same tick', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new title' });
        store.updateEvent({ id: 'a', description: 'new description' });
        await flush();
        server.saves[0].resolve();
        await flush();
        server.saves[1].resolve();
        await flush();
        expect(store.state.eventModelList[0]).to.include({
          title: 'new title',
          description: 'new description',
        });
      });

      it('should edit and then delete an event the server did not create yet', async () => {
        const server = createServer([]);
        const store = await create(server);
        const temporaryId = store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        store.updateEvent({ id: temporaryId, title: 'edited' });
        await flush();
        store.deleteEvent(temporaryId);
        await flush();
        expect(store.state.eventModelList).to.have.length(0);
        const [created] = server.saves[0].request.events.created;
        server.saves[0].resolve({
          action: 'accept',
          events: { created: [{ ...created, id: 'server-1' }] },
        });
        await flush();
        expect(server.saves[1].request.events.updated[0].model).to.include({
          id: 'server-1',
          title: 'edited',
        });
        server.saves[1].resolve();
        await flush();
        expect(server.saves[2].request.events.deleted.map(({ id }: any) => id)).to.deep.equal([
          'server-1',
        ]);
        expect(store.state.eventModelList).to.have.length(0);
      });

      it('should drop the changes of an event the server refused to create', async () => {
        const server = createServer([]);
        const store = await create(server);
        const temporaryId = store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        store.updateEvent({ id: temporaryId, title: 'edited' });
        await flush();
        server.saves[0].resolve({ action: 'discard' });
        await flush();
        expect(server.saves).to.have.length(1);
        expect(store.state.eventModelList).to.have.length(0);
      });

      it('should show an outside change while a save is running, and load again once it settles', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'mine' });
        await flush();
        server.events = [
          { ...server.events[0], description: 'theirs' },
          { ...server.events[1], title: 'theirs' },
        ];
        server.listeners.forEach((listener) => listener());
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'mine', b: 'theirs' });
        expect(server.source.getEvents.mock.calls).to.have.length(2);
        server.events[0].title = 'mine';
        server.saves[0].resolve();
        await flush();
        expect(server.source.getEvents.mock.calls).to.have.length(3);
        expect(store.state.eventModelList[0]).to.include({ title: 'mine', description: 'theirs' });
      });
    });

    describe('changing an event on top of a change that is still saving', () => {
      const at = (hour: number, day = 4) =>
        createDate(
          `2025-07-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00Z`,
        );
      const times = ({ start, end }: any) =>
        [start, end].map((date) => new Date(date).getUTCHours());
      const editSeries = (store: any, day: number, scope: string, changes: object) => {
        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(store, 's', at(9, day)),
          changes: { id: 's', start: at(11, day), end: at(12, day), ...changes },
        });
        store.selectRecurringEventScope(scope);
      };
      const deleteOccurrence = (store: any, day: number) => {
        store.deleteRecurringEvent({ occurrence: createStoreOccurrence(store, 's', at(9, day)) });
        store.selectRecurringEventScope('only-this');
      };
      const exDays = (event: any) =>
        (event.exDates ?? []).map((date: string) => Number(String(date).slice(8, 10))).sort();
      const series = () => buildEvent('s', '2025-07-03', { rrule: 'FREQ=DAILY;COUNT=20' });

      it('should keep the range of a resize when the move before it is rejected', async () => {
        const server = createServer([buildEvent('a', '2025-07-04')]);
        const store = await create(server);
        store.updateEvent({ id: 'a', start: at(14), end: at(15) });
        await flush();
        store.updateEvent({ id: 'a', end: at(17) });
        await flush();
        server.saves[0].resolve({ action: 'discard' });
        await flush();
        expect(times(server.saves[1].request.events.updated[0].model)).to.deep.equal([14, 17]);
      });

      it('should keep the range of a resize made while a surface moves the event', async () => {
        const server = createServer([buildEvent('a', '2025-07-04')]);
        const store = await create(server);
        store.saveFromSurface(() => store.updateEvent({ id: 'a', start: at(14), end: at(15) }));
        await flush();
        store.updateEvent({ id: 'a', end: at(11) });
        await flush();
        server.saves[0].resolve();
        await flush();
        expect(times(server.saves[1].request.events.updated[0].model)).to.deep.equal([9, 11]);
      });

      it('should keep an occurrence whose deletion is rejected when another one is deleted', async () => {
        const server = createServer([series()]);
        const store = await create(server);
        deleteOccurrence(store, 4);
        await flush();
        deleteOccurrence(store, 6);
        await flush();
        server.saves[0].resolve({ action: 'discard' });
        await flush();
        expect(exDays(server.saves[1].request.events.updated[0].model)).to.deep.equal([6]);
      });

      it('should delete an occurrence while a surface detaches another one', async () => {
        const server = createServer([series()]);
        const store = await create(server);
        store.saveFromSurface(() => editSeries(store, 4, 'only-this', { title: 'detached' }));
        await flush();
        deleteOccurrence(store, 6);
        await flush();
        server.saves[0].resolve();
        await flush();
        expect(exDays(server.saves[1].request.events.updated[0].model)).to.deep.equal([4, 6]);
      });

      describe('taking occurrences out of a series', () => {
        const edit = (store: any, day: number, hour: number, scope: string, changes: object) => {
          store.updateRecurringEvent({
            occurrence: createStoreOccurrence(store, 's', at(hour, day)),
            changes: { id: 's', ...changes },
          });
          store.selectRecurringEventScope(scope);
        };
        const colored = () => ({ ...series(), color: 'red', room: 'one' });

        ['only-this', 'this-and-following'].forEach((scope) => {
          it(`should not keep the rejected values of the series with the scope "${scope}"`, async () => {
            const server = createServer([colored()]);
            const store = await create(server);
            edit(store, 4, 9, 'all', { title: 'refused', color: 'blue', room: 'two' });
            await flush();
            edit(store, 6, 9, scope, { title: 'refused', color: 'green' });
            await flush();
            expect(store.state.eventModelList[1].title).to.equal('refused');
            server.saves[0].resolve({ action: 'reject' });
            await flush();
            const [created] = server.saves[1].request.events.created;
            expect(created).to.include({ title: 'old s', color: 'green', room: 'one' });
            expect(store.state.eventModelList[1]).to.include({ title: 'old s', color: 'green' });
          });

          it(`should not keep the rejected times of the series with the scope "${scope}"`, async () => {
            const server = createServer([series()]);
            const store = await create(server);
            edit(store, 4, 9, 'all', { start: at(11), end: at(13) });
            await flush();
            edit(store, 6, 11, scope, { title: 'mine' });
            await flush();
            server.saves[0].resolve({ action: 'reject' });
            await flush();
            const [created] = server.saves[1].request.events.created;
            expect(created.title).to.equal('mine');
            expect(new Date(created.start)).to.deep.equal(at(9, 6));
            expect(new Date(created.end)).to.deep.equal(at(10, 6));
          });
        });

        it('should keep the times the user gave to the occurrence', async () => {
          const server = createServer([series()]);
          const store = await create(server);
          edit(store, 4, 9, 'all', { start: at(11), end: at(13) });
          await flush();
          edit(store, 6, 11, 'only-this', { end: at(15, 6) });
          await flush();
          server.saves[0].resolve({ action: 'reject' });
          await flush();
          expect(times(server.saves[1].request.events.created[0])).to.deep.equal([11, 15]);
        });

        it('should be timed again when making the series all-day is rejected', async () => {
          const server = createServer([series()]);
          const store = await create(server);
          edit(store, 4, 9, 'all', { allDay: true });
          await flush();
          edit(store, 6, 0, 'only-this', { title: 'mine' });
          await flush();
          expect(store.state.eventModelList[1].allDay).to.equal(true);
          server.saves[0].resolve({ action: 'reject' });
          await flush();
          const [created] = server.saves[1].request.events.created;
          expect(created.allDay ?? false).to.equal(false);
          expect(new Date(created.start)).to.deep.equal(at(9, 6));
          expect(new Date(created.end)).to.deep.equal(at(10, 6));
        });

        it('should keep a day of the new series whose deletion is rejected', async () => {
          const server = createServer([series()]);
          const store = await create(server);
          deleteOccurrence(store, 10);
          await flush();
          edit(store, 6, 9, 'this-and-following', { title: 'mine' });
          await flush();
          server.saves[0].resolve({ action: 'reject' });
          await flush();
          const [created] = server.saves[1].request.events.created;
          expect(created.title).to.equal('mine');
          expect(exDays(created)).to.deep.equal([]);
        });

        it('should not add exception dates to a single occurrence', async () => {
          const server = createServer([{ ...series(), exDates: ['2025-07-10T09:00:00.000Z'] }]);
          const store = await create(server);
          edit(store, 9, 9, 'all', { start: at(9, 10), end: at(10, 10) });
          await flush();
          edit(store, 6, 9, 'only-this', { title: 'mine' });
          await flush();
          server.saves[0].resolve({ action: 'reject' });
          await flush();
          const [created] = server.saves[1].request.events.created;
          expect(created.title).to.equal('mine');
          expect(created.exDates ?? []).to.deep.equal([]);
          expect(created.rrule).to.equal(undefined);
        });

        it('should take the values the server gives to the series', async () => {
          const server = createServer([colored()]);
          const store = await create(server);
          edit(store, 4, 9, 'all', { title: 'new' });
          await flush();
          edit(store, 6, 9, 'only-this', { color: 'green' });
          await flush();
          const [{ model: saved }] = server.saves[0].request.events.updated;
          server.saves[0].resolve({
            action: 'accept',
            events: { updated: [{ ...saved, title: 'NEW', color: 'pink' }] },
          });
          await flush();
          expect(server.saves[1].request.events.created[0]).to.include({
            title: 'NEW',
            color: 'green',
          });
        });

        it('should keep the values the user saw when a surface was changing the series', async () => {
          const server = createServer([series()]);
          const store = await create(server);
          store.saveFromSurface(() => edit(store, 4, 9, 'all', { title: 'new' }));
          await flush();
          edit(store, 6, 9, 'only-this', { color: 'green' });
          await flush();
          server.saves[0].resolve();
          await flush();
          expect(server.saves[1].request.events.created[0].title).to.equal('old s');
        });
      });

      it('should undo a split made on a split that is rejected', async () => {
        const server = createServer([series()]);
        const store = await create(server);
        editSeries(store, 8, 'this-and-following', { title: 'first' });
        await flush();
        editSeries(store, 5, 'this-and-following', { title: 'second' });
        await flush();
        server.saves[0].resolve({ action: 'discard' });
        await flush();
        expect(server.saves).to.have.length(1);
        expect(store.state.eventModelList).to.deep.equal(server.events);
      });

      it('should undo a split made while a surface splits the series, and show an error', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer([series()]);
        const store = await create(server);
        store.saveFromSurface(() => editSeries(store, 5, 'this-and-following', { title: 'first' }));
        await flush();
        editSeries(store, 6, 'this-and-following', { title: 'second' });
        await flush();
        const { created } = server.saves[0].request.events;
        server.saves[0].resolve({ action: 'accept', events: { created } });
        await flush();
        expect(server.saves).to.have.length(1);
        expect(store.state.eventModelList).to.have.length(2);
        expect(store.state.errors.map(({ code }: any) => code)).to.deep.equal([
          'somethingWentWrongError',
        ]);
        expect(consoleError.mock.calls).to.have.length(0);
      });
    });

    describe('replacing the data source', () => {
      it('should listen to the new source, load from it, and leave the old one', async () => {
        const first = createServer(twoEvents());
        const second = createServer([buildEvent('z', '2025-07-04')]);
        const store = await create(first);
        store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
        await flush();
        expect(first.listeners.size).to.equal(0);
        expect(second.listeners.size).to.equal(1);
        expect(titles(store)).to.deep.equal({ z: 'old z' });
      });

      it('should load the new source when the old one cannot be unsubscribed from', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const first = createServer(twoEvents());
        first.source.subscribe = () => () => {
          throw new Error('closed');
        };
        const store = await create(first);
        const second = createServer([buildEvent('z', '2025-07-04')]);
        store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
        await flush();
        expect(titles(store)).to.deep.equal({ z: 'old z' });
        consoleError.mockRestore();
      });

      it('should load the new source again when a save of the old one settles', async () => {
        const first = createServer(twoEvents());
        const second = createServer(twoEvents());
        const store = await create(first);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
        await flush();
        // Both read from the same server.
        second.events = [{ ...second.events[0], title: 'new a' }];
        first.saves[0].resolve();
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'new a' });
      });

      it('should load the new source without waiting for the saves of the old one', async () => {
        const first = createServer(twoEvents());
        const second = createServer(twoEvents());
        const store = await create(first);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        first.listeners.forEach((listener) => listener());
        store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
        await flush();
        store.updateEvent({ id: 'b', title: 'new b' });
        await flush();
        second.source.getEvents.mockClear();
        second.saves[0].resolve();
        await flush();
        expect(second.source.getEvents.mock.calls).to.have.length(0);
      });

      [null, false].forEach((dataSource) => {
        it(`should keep the event being edited when the parameters change and the source is \`${dataSource}\``, async () => {
          const events = [buildEvent('s', '2025-07-04', { rrule: { freq: 'DAILY' } })];
          const store = await create(createServer([]), { dataSource, events });
          store.startEditing(createStoreOccurrence(store, 's', createDate('2025-07-04T09:00:00Z')));
          store.updateStateFromParameters({ ...store.parameters, events: [...events] });
          expect(store.state.editingOccurrence).not.to.equal(null);
        });
      });

      it('should hide the error of the load when the source is removed', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer([]);
        server.source.getEvents.mockRejectedValue(new Error('offline'));
        const store = await create(server);
        expect(store.state.errors).to.have.length(1);
        store.updateStateFromParameters({ ...store.parameters, dataSource: undefined });
        expect(store.state.errors).to.have.length(0);
        consoleError.mockRestore();
      });

      it('should hide the error of the load when the source is replaced', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const first = createServer([]);
        first.source.getEvents.mockRejectedValue(new Error('offline'));
        const second = createServer(twoEvents());
        second.manualLoads = true;
        const store = await create(first);
        expect(store.state.errors).to.have.length(1);
        store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
        expect(store.state.errors).to.have.length(0);
        consoleError.mockRestore();
      });

      it('should close the delete confirmation of an event of the old source', async () => {
        const first = createServer(twoEvents());
        const second = createServer(twoEvents());
        const store = await create(first);
        store.requestEventDeletion({ eventId: 'a', onSubmit: () => {} });
        expect(store.state.pendingDeleteConfirmation).not.to.equal(null);
        store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
        await flush();
        expect(store.state.pendingDeleteConfirmation).to.equal(null);
        store.resolveEventDeletion(true);
        await flush();
        expect(second.saves).to.have.length(0);
      });

      it('should forget the temporary ids of the events created in the old source', async () => {
        const first = createServer([]);
        const second = createServer([buildEvent('s1', '2025-07-04')]);
        const store = await create(first);
        const temporaryId = store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
        });
        await flush();
        const { created } = first.saves[0].request.events;
        first.saves[0].resolve({
          action: 'accept',
          events: { created: [{ ...created[0], id: 's1' }] },
        });
        await flush();
        expect(schedulerEventSelectors.processedEvent(store.state, temporaryId)?.id).to.equal('s1');
        store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
        await flush();
        expect(schedulerEventSelectors.creationIds(store.state).size).to.equal(0);
        expect(schedulerEventSelectors.processedEvent(store.state, temporaryId)).to.equal(
          undefined,
        );
      });

      [
        { outcome: 'fails', settle: (save: any) => save.reject(new Error('offline')) },
        {
          outcome: 'is rejected',
          settle: (save: any) =>
            save.resolve({ action: 'reject', errors: { message: 'The room is taken.' } }),
        },
      ].forEach(({ outcome, settle }) => {
        it(`should display the error of a save of the old source that ${outcome}, without a retry`, async () => {
          vi.spyOn(console, 'error').mockImplementation(() => {});
          const first = createServer(twoEvents());
          const second = createServer([buildEvent('z', '2025-07-04')]);
          const store = await create(first);
          store.updateEvent({ id: 'a', title: 'new a' });
          await flush();
          store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
          await flush();
          settle(first.saves[0]);
          await flush();
          expect(store.state.errors).to.have.length(1);
          expect(store.state.errors[0].retry).to.equal(undefined);
          expect(titles(store)).to.deep.equal({ z: 'old z' });
        });
      });

      it('should not mix a save of the old source with the events of the new one', async () => {
        const first = createServer(twoEvents());
        const second = createServer([buildEvent('z', '2025-07-04')]);
        const store = await create(first);
        store.updateEvent({ id: 'a', title: 'first' });
        await flush();
        store.updateEvent({ id: 'a', description: 'second' });
        await flush();
        store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
        await flush();
        expect(titles(store)).to.deep.equal({ z: 'old z' });
        expect(store.state.pendingEventIds.size).to.equal(0);

        first.saves[0].resolve();
        await flush();
        // The change waiting for the first one still reaches the source it was made on.
        expect(first.saves[1].request.events.updated[0].model).to.include({
          title: 'first',
          description: 'second',
        });
        first.saves[1].resolve();
        await flush();
        expect(second.saves).to.have.length(0);
        expect(titles(store)).to.deep.equal({ z: 'old z' });
      });

      it('should show skeletons instead of the events of the old source', async () => {
        const first = createServer(twoEvents());
        const second = createServer([buildEvent('z', '2025-07-04')]);
        second.manualLoads = true;
        const store = await create(first);
        store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
        await flush();
        expect(store.state.isLoading).to.equal(true);
        expect(store.state.eventModelList).to.have.length(0);
      });
    });

    describe('server ids', () => {
      [
        { name: 'nothing', result: undefined },
        { name: 'no created events', result: { action: 'accept' } },
      ].forEach(({ name: resultName, result }) => {
        it(`should keep the id of a created event when persist returns ${resultName}`, async () => {
          const server = createServer([]);
          const store = await create(server);
          const id = store.createEvent({
            title: 'created',
            start: createDate('2025-07-04T09:00:00Z'),
            end: createDate('2025-07-04T10:00:00Z'),
            resource: 'r1',
          });
          store.updateEvent({ id, title: 'renamed' });
          await flush();
          server.saves[0].resolve(result);
          await flush();
          expect(server.saves[1].request.events.updated[0].model).to.include({
            id,
            title: 'renamed',
          });
          expect(titles(store)).to.deep.equal({ [id]: 'renamed' });
          expect(server.source.getEvents.mock.calls).to.have.length(1);
        });
      });

      it('should keep the id of a created event when persist returns `null` as the created events', async () => {
        const server = createServer([]);
        const store = await create(server);
        const id = store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        server.saves[0].resolve({ action: 'accept', events: { created: null } });
        await flush();
        expect(titles(store)).to.deep.equal({ [id]: 'created' });
        expect(store.state.errors).to.have.length(0);
      });

      it('should not link two created events when their id cannot be written', async () => {
        // An event without a readable id is not rendered.
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer([]);
        const store = await create(server, {
          eventModelStructure: { id: { getter: (event: any) => event.uuid } },
        });
        ['04', '05'].forEach((day) => {
          store.createEvent({
            title: `created ${day}`,
            start: createDate(`2025-07-${day}T09:00:00Z`),
            end: createDate(`2025-07-${day}T10:00:00Z`),
            resource: 'r1',
          });
        });
        await flush();
        const [created] = server.saves[0].request.events.created;
        server.saves[0].resolve({
          action: 'accept',
          events: { created: [{ ...created, uuid: 'server-1' }] },
        });
        await flush();
        expect(server.saves[1].request.events.created[0]).not.to.have.property('extractedFromId');
        consoleError.mockRestore();
      });

      it('should save a created event after another one is rejected when their id cannot be written', async () => {
        // An event without a readable id is not rendered.
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = createServer([]);
        const store = await create(server, {
          eventModelStructure: { id: { getter: (event: any) => event.uuid } },
        });
        ['04', '05'].forEach((day) => {
          store.createEvent({
            title: `created ${day}`,
            start: createDate(`2025-07-${day}T09:00:00Z`),
            end: createDate(`2025-07-${day}T10:00:00Z`),
            resource: 'r1',
          });
        });
        await flush();
        server.saves[0].resolve({ action: 'reject' });
        await flush();
        expect(server.saves).to.have.length(2);
        expect(server.saves[1].request.events.created[0].title).to.equal('created 05');
        consoleError.mockRestore();
      });

      it('should not load the range again when persist returns the created events', async () => {
        const server = createServer([]);
        const store = await create(server);
        store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        server.source.getEvents.mockClear();
        const { created } = server.saves[0].request.events;
        server.saves[0].resolve({ action: 'accept', events: { created } });
        await flush();
        expect(server.source.getEvents.mock.calls).to.have.length(0);
      });

      it('should delete an event with the id of the server when its id has no setter', async () => {
        const server = createServer([]);
        const store = await create(server, {
          eventModelStructure: { id: { getter: (event: any) => event.id } },
        });
        const temporaryId = store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        store.deleteEvent(temporaryId);
        await flush();
        const [created] = server.saves[0].request.events.created;
        server.saves[0].resolve({
          action: 'accept',
          events: { created: [{ ...created, id: 'server-1' }] },
        });
        await flush();
        expect(server.saves[1].request.events.deleted.map(({ id }: any) => id)).to.deep.equal([
          'server-1',
        ]);
      });

      it('should replace the temporary id of a created event', async () => {
        const server = createServer([]);
        const store = await create(server);
        const temporaryId = store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        const [created] = server.saves[0].request.events.created;
        expect(created.id).to.equal(temporaryId);
        server.saves[0].resolve({
          action: 'accept',
          events: { created: [{ ...created, id: 'server-1' }] },
        });
        await flush();
        expect(Object.keys(titles(store))).to.deep.equal(['server-1']);
        expect(schedulerEventSelectors.isPending(store.state, 'server-1')).to.equal(false);
      });

      it('should not mutate the models when a custom setter does', async () => {
        const server = createServer([]);
        const store = await create(server, {
          eventModelStructure: {
            id: {
              getter: (event: any) => event.id,
              setter: (event: any, value: any) => {
                event.id = value;
                return event;
              },
            },
          },
        });
        const temporaryId = store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        store.updateEvent({ id: temporaryId, title: 'edited' });
        await flush();
        const shown = store.state.eventModelList[0];
        const [created] = server.saves[0].request.events.created;
        server.saves[0].resolve({
          action: 'accept',
          events: { created: [{ ...created, id: 'server-1' }] },
        });
        await flush();
        expect(shown.id).to.equal(temporaryId);
        expect(server.saves[1].request.events.updated[0].model).to.include({
          id: 'server-1',
          title: 'edited',
        });
      });

      it('should accept the temporary id once the server replaced it', async () => {
        const server = createServer([]);
        const store = await create(server);
        const temporaryId = store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        const [created] = server.saves[0].request.events.created;
        server.saves[0].resolve({
          action: 'accept',
          events: { created: [{ ...created, id: 'server-1' }] },
        });
        await flush();
        // For example a drag that started before the response.
        store.updateEvent({ id: temporaryId, title: 'dropped' });
        await flush();
        expect(server.saves[1].request.events.updated[0].model).to.include({
          id: 'server-1',
          title: 'dropped',
        });
        expect(schedulerEventSelectors.isDeletable(store.state, temporaryId)).to.equal(true);
        server.saves[1].resolve();
        await flush();
        store.deleteEvent(temporaryId);
        await flush();
        expect(server.saves[2].request.events.deleted.map(({ id }: any) => id)).to.deep.equal([
          'server-1',
        ]);
        expect(store.state.eventModelList).to.have.length(0);
      });

      it('should point the copied event at its new id', async () => {
        const server = createServer([]);
        const store = await create(server);
        const temporaryId = store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        store.copyEvent(temporaryId);
        const [created] = server.saves[0].request.events.created;
        server.saves[0].resolve({
          action: 'accept',
          events: { created: [{ ...created, id: 'server-1' }] },
        });
        await flush();
        expect(store.state.copiedEvent.id).to.equal('server-1');
      });

      it('should wait for the server id before saving an event extracted from an unsaved one', async () => {
        const server = createServer([]);
        const store = await create(server);
        const temporaryId = store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        store.copyEvent(temporaryId);
        store.pasteEvent({ start: createDate('2025-07-06T09:00:00Z') });
        await flush();
        expect(store.state.eventModelList).to.have.length(2);
        const sentTooEarly = server.saves
          .slice(1)
          .some((save) =>
            save.request.events.created.some((event: any) => event.extractedFromId === temporaryId),
          );
        expect(sentTooEarly).to.equal(false);

        const [created] = server.saves[0].request.events.created;
        server.saves[0].resolve({
          action: 'accept',
          events: { created: [{ ...created, id: 'server-1' }] },
        });
        await flush();
        expect(server.saves).to.have.length(2);
        expect(server.saves[1].request.events.created[0].extractedFromId).to.equal('server-1');
      });
    });

    describe('recurring events', () => {
      it('should save and undo a series split as one change', async () => {
        const series = buildEvent('s', '2025-07-03', { rrule: 'FREQ=DAILY;COUNT=5' });
        const server = createServer([series]);
        const store = await create(server);
        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(store, 's', createDate('2025-07-05T09:00:00Z')),
          changes: {
            id: 's',
            title: 'split',
            start: createDate('2025-07-05T11:00:00Z'),
            end: createDate('2025-07-05T12:00:00Z'),
          },
        });
        store.selectRecurringEventScope('this-and-following');
        await flush();

        expect(server.saves).to.have.length(1);
        const { created, updated } = server.saves[0].request.events;
        expect(created).to.have.length(1);
        expect(updated).to.have.length(1);
        expect(store.state.eventModelList).to.have.length(2);

        server.saves[0].resolve({ action: 'discard' });
        await flush();
        expect(store.state.eventModelList).to.deep.equal([series]);
      });
    });

    describe('custom event structure', () => {
      const eventModelStructure: any = {
        id: {
          getter: (event: any) => event.key,
          setter: (event: any, value: any) => ({ ...event, key: value }),
        },
        title: {
          getter: (event: any) => event.name,
          setter: (event: any, value: any) => ({ ...event, name: value }),
        },
      };
      const buildCustomEvent = (key: string, day: string) => {
        const { id, title, ...other } = buildEvent(key, day);
        return { ...other, key: id, name: title };
      };
      const names = (store: any) =>
        Object.fromEntries(store.state.eventModelList.map((event: any) => [event.key, event.name]));

      [
        { source: 'the source', wrap: (source: any) => source },
        {
          source: 'a cached source',
          wrap: (source: any) =>
            createCachedDataSource<any>(source, { getEventId: (event) => event.key }),
        },
      ].forEach(({ source, wrap }) => {
        it(`should create and update events with the properties of the app through ${source}`, async () => {
          const server = createServer([
            buildCustomEvent('a', '2025-07-04'),
            buildCustomEvent('b', '2025-07-05'),
          ]);
          const store = await create(server, {
            eventModelStructure,
            dataSource: wrap(server.source),
          });
          expect(names(store)).to.deep.equal({ a: 'old a', b: 'old b' });

          store.updateEvent({ id: 'a', title: 'new a' });
          store.createEvent({
            title: 'created',
            start: createDate('2025-07-04T09:00:00Z'),
            end: createDate('2025-07-04T10:00:00Z'),
            resource: 'r1',
          });
          for (let index = 0; index < 2; index += 1) {
            // eslint-disable-next-line no-await-in-loop
            await flush();
            const { request, resolve } = server.saves[index];
            resolve({
              action: 'accept',
              events: {
                created: request.events.created.map((event: any) => ({ ...event, key: 'server' })),
              },
            });
          }
          await flush();
          const requests = server.saves.map(({ request }) => request.events);
          const updated = requests.flatMap((events) =>
            events.updated.map(({ model }: any) => model),
          );
          const created = requests.flatMap((events) => events.created);
          expect(updated).to.deep.equal([
            { ...buildCustomEvent('a', '2025-07-04'), name: 'new a' },
          ]);
          expect(created).to.have.length(1);
          expect(created[0].name).to.equal('created');
          expect(created[0]).not.to.have.property('title');
          expect(names(store)).to.deep.equal({ a: 'new a', b: 'old b', server: 'created' });
        });
      });
    });

    it('should save a batch of several creations, updates and deletions in one call', async () => {
      const server = createServer(['a', 'b', 'c', 'd'].map((id) => buildEvent(id, '2025-07-04')));
      const store = await create(server);
      const dates = {
        start: createDate('2025-07-05T09:00:00Z'),
        end: createDate('2025-07-05T10:00:00Z'),
        resource: 'r1',
      };
      store.updateEvents({
        deleted: ['a', 'b'],
        updated: [
          { id: 'c', title: 'new c' },
          { id: 'd', title: 'new d' },
        ],
        created: [
          { ...dates, title: 'one' },
          { ...dates, title: 'two' },
        ],
      });
      await flush();
      expect(server.saves).to.have.length(1);
      const { created, updated, deleted } = server.saves[0].request.events;
      expect(deleted.map((event: any) => event.title)).to.deep.equal(['old a', 'old b']);
      expect(updated.map(({ model }: any) => model.title)).to.deep.equal(['new c', 'new d']);
      expect(created.map((event: any) => event.title)).to.deep.equal(['one', 'two']);
      server.saves[0].resolve({
        action: 'accept',
        events: { created: created.map((event: any, i: number) => ({ ...event, id: `s${i}` })) },
      });
      await flush();
      expect(titles(store)).to.deep.equal({ c: 'new c', d: 'new d', s0: 'one', s1: 'two' });
    });

    it('should load the events again when a save fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const server = createServer(twoEvents());
      const store = await create(server);
      store.updateEvent({ id: 'a', title: 'new a' });
      await flush();
      // The server saved the change, but its response was lost.
      server.events = [{ ...server.events[0], title: 'new a' }, server.events[1]];
      server.saves[0].reject(new Error('timeout'));
      await flush();
      expect(titles(store)).to.deep.equal({ a: 'new a', b: 'old b' });
    });

    it('should delete the event with the values of the server', async () => {
      const server = createServer(twoEvents());
      const store = await create(server);
      store.updateEvent({ id: 'a', title: 'new a' });
      store.deleteEvent('a');
      await flush();
      const [{ model: first }] = server.saves[0].request.events.updated;
      server.saves[0].resolve({ action: 'accept', events: { updated: [{ ...first, etag: '2' }] } });
      await flush();
      expect(server.saves[1].request.events.deleted[0]).to.include({ id: 'a', etag: '2' });
    });

    it('should retry the visible range when the user navigated after the error', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const server = createServer(twoEvents());
      server.manualLoads = true;
      const store = await create(server);
      server.loads[0].reject(new Error('offline'));
      await flush();
      store.goToDate(FAR_DATE);
      await flush(20);
      store.state.errors[0].retry();
      await flush();
      const { start } = server.loads.at(-1)!.request.query.range;
      expect(start.getTime()).to.be.greaterThan(createDate('2025-08-15T00:00:00Z').getTime());
    });

    it('should replace the error of a load when the next one fails too', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const server = createServer(twoEvents());
      server.manualLoads = true;
      const store = await create(server);
      server.loads[0].reject(new Error('offline'));
      await flush();
      server.listeners.forEach((listener) => listener());
      await flush();
      server.loads[1].reject(new Error('offline'));
      await flush();
      expect(store.state.errors).to.have.length(1);
    });

    it('should load from a source that arrives after the first render', async () => {
      const server = createServer(twoEvents());
      const params = { resources: RESOURCES, defaultVisibleDate: VISIBLE_DATE };
      const store = await create(server, { dataSource: undefined });
      store.updateStateFromParameters({
        ...store.parameters,
        ...params,
        dataSource: server.source,
      });
      await flush();
      expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
    });

    it('should hide the error of a save once the user changes the same event', async () => {
      const server = createServer(twoEvents());
      const store = await create(server);
      store.updateEvent({ id: 'a', title: 'new a' });
      await flush();
      server.saves[0].resolve({ action: 'reject', errors: { message: 'Taken' } });
      await flush();
      expect(store.state.errors).to.have.length(1);
      store.updateEvent({ id: 'b', title: 'new b' });
      expect(store.state.errors).to.have.length(1);
      store.updateEvent({ id: 'a', title: 'newer a' });
      expect(store.state.errors).to.have.length(0);
    });

    describe('trying a failed save again', () => {
      const failSave = async (server: ReturnType<typeof createServer>, index = 0) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        server.saves[index].reject(new Error('offline'));
        await flush();
      };

      it('should send the change again', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        await failSave(server);
        expect(store.state.errors.map(({ code }: any) => code)).to.deep.equal(['savingError']);

        store.state.errors[0].retry();
        expect(store.state.errors).to.have.length(0);
        expect(titles(store).a).to.equal('new a');
        await flush();
        expect(server.saves).to.have.length(2);
        expect(server.saves[1].request).to.deep.equal(server.saves[0].request);
        server.saves[1].resolve();
        await flush();
        expect(titles(store).a).to.equal('new a');
        expect(store.state.errors).to.have.length(0);
      });

      it('should keep what changed on the server since the failure', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        server.events = [{ ...server.events[0], description: 'outside' }, server.events[1]];
        await failSave(server);
        store.state.errors[0].retry();
        await flush();
        expect(server.saves[1].request.events.updated[0].model).to.include({
          title: 'new a',
          description: 'outside',
        });
      });

      it('should not be possible for a creation, as the server can have saved it with another id', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.createEvent({
          title: 'created',
          start: createDate('2025-07-04T09:00:00Z'),
          end: createDate('2025-07-04T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        server.events = [...server.events, buildEvent('server-1', '2025-07-04')];
        await failSave(server);
        expect(store.state.errors.map(({ code, retry }: any) => [code, retry])).to.deep.equal([
          ['somethingWentWrongError', undefined],
        ]);
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b', 'server-1': 'old server-1' });
      });

      it('should keep the other failed saves', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        store.updateEvent({ id: 'b', title: 'new b' });
        await flush();
        await failSave(server, 0);
        await flush();
        await failSave(server, 1);
        store.state.errors[0].retry();
        await flush();
        expect(store.state.errors).to.have.length(1);
        store.state.errors[0].retry();
        server.saves[2].resolve();
        await flush();
        expect(titles(store)).to.deep.equal({ a: 'new a', b: 'new b' });
        expect(server.saves).to.have.length(4);
      });

      it('should not be possible when a newer change of the event is waiting', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'first' });
        await flush();
        store.updateEvent({ id: 'a', title: 'second' });
        await flush();
        await failSave(server);
        expect(store.state.errors).to.have.length(1);
        expect(store.state.errors[0].retry).to.equal(undefined);
      });

      it('should not send the change to another source', async () => {
        const server = createServer(twoEvents());
        const store = await create(server);
        store.updateEvent({ id: 'a', title: 'new a' });
        await flush();
        await failSave(server);
        store.updateStateFromParameters({
          ...store.parameters,
          dataSource: createServer(twoEvents()).source,
        });
        expect(store.state.errors).to.have.length(0);
      });
    });

    it('should ignore the source and warn without the data source feature', async () => {
      const server = createServer(twoEvents());
      let store: any;
      await expect(async () => {
        store = await create(server, {
          events: [buildEvent('prop', '2025-07-04')],
          storeFeatures: {},
        });
      }).toWarnDev('the data source feature is missing');
      expect(server.source.getEvents.mock.calls).to.have.length(0);
      expect(titles(store)).to.deep.equal({ prop: 'old prop' });
      expect(store.state.isLoading).to.equal(false);
    });

    it('should warn when the source changes on every render', async () => {
      const store = await create(createServer(twoEvents()));
      const changeSource = () =>
        store.updateStateFromParameters({
          ...store.parameters,
          dataSource: createServer(twoEvents()).source,
        });
      changeSource();
      changeSource();
      expect(changeSource).toWarnDev('`dataSource` changed on every one of the last renders');
    });

    it('should not warn when the source goes back and forth between two sources', async () => {
      const first = createServer(twoEvents());
      const second = createServer(twoEvents());
      const store = await create(first);
      const sources = [second.source, first.source, second.source, first.source];
      expect(() => {
        sources.forEach((dataSource) =>
          store.updateStateFromParameters({ ...store.parameters, dataSource }),
        );
      }).not.toWarnDev();
    });

    it('should warn when the source still has the `persistEvents` of the previous contract', async () => {
      const server = createServer(twoEvents());
      const dataSource = { getEvents: server.source.getEvents, persistEvents: vi.fn() };
      let store: any;
      await expect(async () => {
        store = await create(server, { dataSource });
      }).toWarnDev('`dataSource.persistEvents` is not supported anymore');
      expect(schedulerEventSelectors.isReadOnly(store.state, 'a')).to.equal(true);
    });

    it('should not warn when the source changes from time to time', async () => {
      const store = await create(createServer(twoEvents()));
      for (let index = 0; index < 4; index += 1) {
        store.updateStateFromParameters({
          ...store.parameters,
          dataSource: createServer(twoEvents()).source,
        });
        store.updateStateFromParameters({ ...store.parameters });
      }
    });

    it('should close what was being edited when the source is replaced', async () => {
      const server = createServer([buildEvent('a', '2025-07-04', { rrule: 'FREQ=DAILY;COUNT=3' })]);
      const store = await create(server);
      const [occurrence] = [createStoreOccurrence(store, 'a', createDate('2025-07-04T09:00:00Z'))];
      store.updateRecurringEvent({ occurrence, changes: { id: 'a', title: 'tenant 1' } });
      store.copyEvent('a');
      expect(store.state.pendingRecurringEventOperation).not.to.equal(null);
      const otherServer = createServer([
        buildEvent('a', '2025-07-04', { rrule: 'FREQ=DAILY;COUNT=3' }),
      ]);
      const parameters = { ...store.parameters, dataSource: otherServer.source };
      store.updateStateFromParameters(parameters);
      expect(store.state.pendingRecurringEventOperation).to.equal(null);
      expect(store.state.copiedEvent).to.equal(null);
      expect(store.state.editingOccurrence).to.equal(null);
    });

    it('should load the events when the source cannot listen to the changes', async () => {
      const server = createServer(twoEvents());
      server.source.subscribe = () => {
        throw new Error('No socket');
      };
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const store = await create(server);
      expect(store.state.isLoading).to.equal(false);
      expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
      expect(consoleError.mock.calls[0][0]).to.include('`dataSource.subscribe()` failed');
      consoleError.mockRestore();
    });

    it('should disarm the event whose resize is rejected', async () => {
      const server = createServer(twoEvents());
      const store = await create(server);
      const occurrence = { id: 'a', key: 'a' };
      store.set('editingOccurrence', { occurrence, mode: 'armed' });
      store.updateEvent({ id: 'a', end: createDate('2025-07-04T12:00:00Z') });
      await flush();
      expect(store.state.editingOccurrence).not.to.equal(null);
      server.saves[0].resolve({ action: 'reject', errors: { message: 'Taken' } });
      await flush();
      expect(store.state.editingOccurrence).to.equal(null);
    });

    (['armed', 'edit'] as const).forEach((mode) => {
      it(`should stop editing an event whose creation is rejected, in the "${mode}" mode`, async () => {
        const server = createServer([]);
        const store = await create(server);
        const id = store.createEvent({
          title: 'created',
          start: createDate('2025-07-05T09:00:00Z'),
          end: createDate('2025-07-05T10:00:00Z'),
          resource: 'r1',
        });
        await flush();
        store.set('editingOccurrence', { occurrence: { id, key: id }, mode });
        server.saves[0].resolve({ action: 'reject', errors: { message: 'Taken' } });
        await flush();
        expect(store.state.editingOccurrence).to.equal(null);
      });
    });

    it('should undo a change and load again when the source returns an event that cannot be read', async () => {
      const server = createServer(twoEvents());
      const store = await create(server);
      let save: any;
      await expect(async () => {
        ({ save } = store.saveFromSurface(() => store.updateEvent({ id: 'a', title: 'new a' })));
        await flush();
        const unreadable = {
          id: 'c',
          get title() {
            throw new Error('unreadable');
          },
        };
        server.source.getEvents.mockClear();
        server.saves[0].resolve({ action: 'accept', events: { updated: [unreadable] } });
        await flush();
      }).toErrorDev('The user was shown the `somethingWentWrongError` error');
      expect(await save.settled).to.deep.equal({ status: 'failed' });
      expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
      expect(store.state.pendingEventIds.size).to.equal(0);
      expect(server.source.getEvents.mock.calls).to.have.length(1);
    });

    it('should load again and explain what to return when the source returns an event without its dates', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const server = createServer(twoEvents());
      const store = await create(server);
      store.updateEvent({ id: 'a', title: 'new a' });
      await flush();
      server.events = [{ ...server.events[0], title: 'new a' }, server.events[1]];
      server.source.getEvents.mockClear();
      server.saves[0].resolve({ action: 'accept', events: { updated: [{ id: 'a', version: 2 }] } });
      await flush();
      expect(schedulerEventSelectors.processedEvent(store.state, 'a')!.title).to.equal('new a');
      expect(store.state.errors).to.have.length(1);
      expect(server.source.getEvents.mock.calls).to.have.length(1);
      expect(consoleError.mock.calls.flat().map(String).join()).to.contain(
        'returned an event that cannot be displayed',
      );
      consoleError.mockRestore();
    });

    it('should warn and load the events again when the server returns another number of created events', async () => {
      const server = createServer([]);
      const store = await create(server);
      store.createEvent({
        title: 'created',
        start: createDate('2025-07-05T09:00:00Z'),
        end: createDate('2025-07-05T10:00:00Z'),
        resource: 'r1',
      });
      await flush();
      server.events = [buildEvent('server-1', '2025-07-05')];
      await expect(async () => {
        server.saves[0].resolve({ action: 'accept', events: { created: [] } });
        await flush();
      }).toWarnDev(
        'MUI X Scheduler: `dataSource.capabilities.editing.persist` returned 0 items in `events.created` for the 1 it received.',
      );
      expect(titles(store)).to.deep.equal({ 'server-1': 'old server-1' });
    });

    it('should keep the processed events that a change does not touch', async () => {
      const server = createServer(twoEvents());
      const store = await create(server);
      const before = store.state.processedEventLookup.get('b');
      store.updateEvent({ id: 'a', title: 'new a' });
      await flush();
      expect(store.state.processedEventLookup.get('b')).to.equal(before);
    });

    it('should stop loading when there are no events', async () => {
      const store = await create(createServer([]));
      expect(store.state.eventModelList).to.deep.equal([]);
      expect(store.state.isLoading).to.equal(false);
    });

    it('should use the `events` prop when the data source is falsy', async () => {
      const server = createServer([]);
      const store = await create(server, { dataSource: undefined, events: twoEvents() });
      expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
      expect(server.source.getEvents.mock.calls).to.have.length(0);
    });

    describe('resources', () => {
      it('should keep the loaded events when the resources arrive later', async () => {
        const server = createServer(twoEvents());
        const store = await create(server, {
          resources: [],
          shouldEventRequireResource: false,
        });
        expect(store.state.processedResourceLookup.size).to.equal(0);
        store.updateStateFromParameters({ ...store.parameters, resources: RESOURCES });
        await flush();
        expect(store.state.processedResourceLookup.size).to.equal(1);
        expect(titles(store)).to.deep.equal({ a: 'old a', b: 'old b' });
      });
    });
  });
});

describe('EventTimelinePremiumStore - data source dependencies', () => {
  const link = (id: string, source: string, target: string) => ({
    id,
    source,
    target,
    type: 'FinishToStart',
  });
  const chain = () =>
    createServer(
      [buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-05')],
      [link('d1', 'a', 'b')],
    );
  const dependencyIds = (store: any) =>
    store.state.dependencyModelList.map((dependency: any) => dependency.id);

  it('should load the dependencies with the events', async () => {
    const server = chain();
    const store = await createTimeline(server);
    expect(store.state.areDependenciesEnabled).to.equal(true);
    expect(dependencyIds(store)).to.deep.equal(['d1']);
    const { getDependencies } = server.source.capabilities.dependencies;
    expect(getDependencies.mock.calls).to.have.length(1);
    expect(getDependencies.mock.calls[0][0].query).to.deep.equal(
      server.source.getEvents.mock.calls[0][0].query,
    );
  });

  it('should show the events and the dependencies together', async () => {
    const server = chain();
    let respond: (value: any) => void = () => {};
    server.source.capabilities.dependencies.getDependencies.mockReturnValue(
      new Promise((resolve) => {
        respond = resolve;
      }),
    );
    const store = await createTimeline(server);
    expect(store.state.isLoading).to.equal(true);
    expect(titles(store)).to.deep.equal({});
    respond({ dependencies: server.dependencies });
    await flush();
    expect(store.state.isLoading).to.equal(false);
    expect(Object.keys(titles(store))).to.deep.equal(['a', 'b']);
    expect(dependencyIds(store)).to.deep.equal(['d1']);
  });

  it('should fail the load when the dependencies fail, and load both again on retry', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const server = chain();
    server.source.capabilities.dependencies.getDependencies.mockRejectedValueOnce(
      new Error('offline'),
    );
    const store = await createTimeline(server);
    expect(store.state.errors.map((error: any) => error.code)).to.deep.equal(['loadingError']);
    expect(titles(store)).to.deep.equal({});
    store.state.errors[0].retry();
    await flush();
    expect(store.state.errors).to.deep.equal([]);
    expect(dependencyIds(store)).to.deep.equal(['d1']);
    consoleError.mockRestore();
  });

  it('should abort the request of the events when the dependencies fail', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const server = chain();
    server.manualLoads = true;
    server.source.capabilities.dependencies.getDependencies.mockRejectedValueOnce(
      new Error('offline'),
    );
    await createTimeline(server);
    expect(server.loads[0].request.signal.aborted).to.equal(true);
    consoleError.mockRestore();
  });

  it('should show the dependencies the server changes when saving', async () => {
    const server = chain();
    const store = await createTimeline(server);
    store.updateEvent({ id: 'a', title: 'new a' });
    await flush();
    server.saves[0].resolve({
      action: 'accept',
      dependencies: { updated: [{ ...link('d1', 'a', 'b'), lag: 2, lagUnit: 'day' }] },
    });
    await flush();
    expect(store.state.dependencyModelList[0]).to.include({ lag: 2, lagUnit: 'day' });
  });

  it('should not offer to create a dependency again when its save fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-06')], []);
    const store = await createTimeline(server);
    store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush();
    server.dependencies = [link('server-d', 'a', 'b')];
    server.saves[0].reject(new Error('timeout'));
    await flush();
    expect(store.state.errors).to.have.length(1);
    expect(store.state.errors[0].retry).to.equal(undefined);
    expect(dependencyIds(store)).to.deep.equal(['server-d']);
    consoleError.mockRestore();
  });

  it('should not allow new dependencies when the source does not support them', async () => {
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-05')]);
    const store = await createTimeline(server);
    expect(store.state.areDependenciesEnabled).to.equal(false);
    expect(() =>
      store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' }),
    ).toWarnDev('MUI X Scheduler: A dependency update was ignored');
    await flush();
    expect(server.saves).to.have.length(0);
  });

  it('should save the whole cascade in one call and undo it together', async () => {
    const server = chain();
    const store = await createTimeline(server);
    const before = starts(store);
    store.updateEvent({
      id: 'a',
      start: createDate('2025-07-06T09:00:00Z'),
      end: createDate('2025-07-06T10:00:00Z'),
    });
    await flush();
    expect(server.saves).to.have.length(1);
    expect(server.saves[0].request.events.updated.map(({ model }: any) => model.id)).to.deep.equal([
      'a',
      'b',
    ]);
    expect(schedulerEventSelectors.isPending(store.state, 'b')).to.equal(true);
    expect(starts(store).b).not.to.equal(before.b);
    server.saves[0].resolve({ action: 'discard' });
    await flush();
    expect(starts(store)).to.deep.equal(before);
  });

  it('should save a new dependency and the events it moves in one call', async () => {
    const server = createServer([buildEvent('a', '2025-07-06'), buildEvent('b', '2025-07-05')], []);
    const store = await createTimeline(server);
    const before = starts(store);
    const result = store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush();
    expect(result.status).to.equal('added');
    expect(server.saves).to.have.length(1);
    const { request } = server.saves[0];
    expect(request.dependencies.created).to.have.length(1);
    expect(request.events.updated.map(({ model }: any) => model.id)).to.deep.equal(['b']);
    expect(dependencyIds(store)).to.have.length(1);
    server.saves[0].resolve({ action: 'discard' });
    await flush();
    expect(dependencyIds(store)).to.have.length(0);
    expect(starts(store)).to.deep.equal(before);
  });

  it('should delete the dependencies of an event with it, and restore both on failure', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const server = chain();
    const store = await createTimeline(server);
    store.deleteEvent('a');
    await flush();
    expect(server.saves).to.have.length(1);
    expect(server.saves[0].request.events.deleted.map(({ id }: any) => id)).to.deep.equal(['a']);
    expect(server.saves[0].request.dependencies.deleted.map(({ id }: any) => id)).to.deep.equal([
      'd1',
    ]);
    expect(dependencyIds(store)).to.deep.equal([]);
    server.saves[0].reject(new Error('offline'));
    await flush();
    expect(Object.keys(titles(store))).to.deep.equal(['a', 'b']);
    expect(dependencyIds(store)).to.deep.equal(['d1']);
    consoleError.mockRestore();
  });

  it('should save a dependency on its own when no event moves', async () => {
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-05')], []);
    const store = await createTimeline(server);
    store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush();
    expect(server.saves).to.have.length(1);
    const [created] = server.saves[0].request.dependencies.created;
    server.saves[0].resolve({
      action: 'accept',
      dependencies: { created: [{ ...created, id: 'server-d' }] },
    });
    await flush();
    expect(dependencyIds(store)).to.deep.equal(['server-d']);
  });

  it('should wait for the server id of an event before saving a dependency on it', async () => {
    const server = createServer([buildEvent('a', '2025-07-04')], []);
    const store = await createTimeline(server);
    const temporaryId = store.createEvent({
      title: 'created',
      start: createDate('2025-07-07T09:00:00Z'),
      end: createDate('2025-07-07T10:00:00Z'),
      resource: 'r1',
    });
    await flush();
    store.addDependency({ source: 'a', target: temporaryId, type: 'FinishToStart' });
    await flush();
    expect(server.saves).to.have.length(1);
    expect(dependencyIds(store)).to.have.length(1);
    const [created] = server.saves[0].request.events.created;
    server.saves[0].resolve({
      action: 'accept',
      events: { created: [{ ...created, id: 'server-1' }] },
    });
    await flush();
    expect(server.saves).to.have.length(2);
    expect(server.saves[1].request.dependencies.created[0].target).to.equal('server-1');
    expect(store.state.dependencyModelList[0].target).to.equal('server-1');
  });

  it('should not save a dependency between an event and its own copy loaded before its save settles', async () => {
    const server = createServer([buildEvent('a', '2025-07-04')], []);
    const store = await createTimeline(server);
    const temporaryId = store.createEvent({
      title: 'created',
      start: createDate('2025-07-05T09:00:00Z'),
      end: createDate('2025-07-05T10:00:00Z'),
      resource: 'r1',
    });
    await flush();
    const saved = { ...server.saves[0].request.events.created[0], id: 'server-1' };
    server.events = [...server.events, saved];
    store.goToDate(createDate('2025-07-04T00:00:00Z'), {});
    await flush();
    store.addDependency({ source: 'server-1', target: temporaryId, type: 'StartToStart' });
    await flush();
    server.saves[0].resolve({ action: 'accept', events: { created: [saved] } });
    await flush();
    expect(server.saves).to.have.length(1);
    expect(store.state.dependencyModelList).to.deep.equal([]);
    expect(Object.keys(titles(store))).to.deep.equal(['a', 'server-1']);
  });

  it('should add a dependency from the temporary id of a saved event', async () => {
    const server = createServer([buildEvent('b', '2025-07-07')], []);
    const store = await createTimeline(server);
    const temporaryId = store.createEvent({
      title: 'created',
      start: createDate('2025-07-04T09:00:00Z'),
      end: createDate('2025-07-04T10:00:00Z'),
      resource: 'r1',
    });
    await flush();
    const [created] = server.saves[0].request.events.created;
    server.saves[0].resolve({
      action: 'accept',
      events: { created: [{ ...created, id: 'server-1' }] },
    });
    await flush();
    store.addDependency({ source: temporaryId, target: 'b', type: 'FinishToStart' });
    await flush();
    expect(server.saves[1].request.dependencies.created[0].source).to.equal('server-1');
  });

  it('should move a predecessor while its successor is still saving', async () => {
    const server = chain();
    const store = await createTimeline(server);
    store.updateEvent({ id: 'b', title: 'renamed' });
    await flush();
    const result = store.updateEvent({
      id: 'a',
      start: createDate('2025-07-06T09:00:00Z'),
      end: createDate('2025-07-06T10:00:00Z'),
    });
    await flush();
    expect(result.applied).to.equal(true);
    expect(server.saves).to.have.length(1);
    server.saves[0].resolve();
    await flush();
    const updated = server.saves[1].request.events.updated;
    expect(updated.map(({ model }: any) => model.id)).to.deep.equal(['a', 'b']);
    expect(updated[1].model.title).to.equal('renamed');
  });

  it('should edit and delete a dependency the server did not create yet', async () => {
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-07')], []);
    const store = await createTimeline(server);
    const { id } = store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush();
    expect(store.updateDependency(id, { lag: 1 }).status).to.equal('updated');
    await flush();
    const [created] = server.saves[0].request.dependencies.created;
    server.saves[0].resolve({
      action: 'accept',
      dependencies: { created: [{ ...created, id: 'server-d' }] },
    });
    await flush();
    expect(server.saves[1].request.dependencies.updated[0].model).to.include({
      id: 'server-d',
      lag: 1,
    });
    store.deleteDependency('server-d');
    await flush();
    server.saves[1].resolve();
    await flush();
    expect(server.saves[2].request.dependencies.deleted.map(({ id }: any) => id)).to.deep.equal([
      'server-d',
    ]);
    expect(dependencyIds(store)).to.have.length(0);
  });

  it('should save the last of three quick changes of a dependency when it goes back to a previous value', async () => {
    const link = { id: 'd', source: 'a', target: 'b', type: 'FinishToStart', lag: 0 };
    const server = createServer(
      [buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-08')],
      [link],
    );
    const store = await createTimeline(server);
    for (const lag of [1, 2, 1]) {
      store.updateDependency('d', { lag });
      // eslint-disable-next-line no-await-in-loop
      await flush();
    }
    for (let index = 0; index < 3; index += 1) {
      server.saves[index].resolve();
      // eslint-disable-next-line no-await-in-loop
      await flush();
    }
    expect(
      server.saves.map(({ request }) => request.dependencies.updated[0].model.lag),
    ).to.deep.equal([1, 2, 1]);
  });

  it('should drop a dependency waiting for two events when one is not created', async () => {
    const server = createServer([], []);
    const store = await createTimeline(server);
    const create = (day: string) =>
      store.createEvent({
        title: day,
        start: createDate(`${day}T09:00:00Z`),
        end: createDate(`${day}T10:00:00Z`),
        resource: 'r1',
      });
    const first = create('2025-07-06');
    await flush(1);
    const second = create('2025-07-04');
    await flush(1);
    // Moves the second event, so the change waits for both.
    store.addDependency({ source: first, target: second, type: 'FinishToStart' });
    await flush(1);
    server.events = [buildEvent(first, '2025-07-06')];
    server.saves[0].resolve();
    await flush();
    server.saves[1].resolve({ action: 'reject' });
    await flush();
    expect(store.state.eventIdList).to.deep.equal([first]);
    expect(store.state.dependencyModelList).to.deep.equal([]);
    expect(server.saves).to.have.length(2);
  });

  it('should drop a waiting dependency when the event it needs is not saved', async () => {
    const server = createServer([buildEvent('a', '2025-07-04')], []);
    const store = await createTimeline(server);
    const temporaryId = store.createEvent({
      title: 'created',
      start: createDate('2025-07-07T09:00:00Z'),
      end: createDate('2025-07-07T10:00:00Z'),
      resource: 'r1',
    });
    await flush();
    store.addDependency({ source: 'a', target: temporaryId, type: 'FinishToStart' });
    await flush();
    server.saves[0].resolve({ action: 'discard' });
    await flush();
    expect(server.saves).to.have.length(1);
    expect(dependencyIds(store)).to.have.length(0);
  });

  it('should delete an event whose waiting dependency is rejected', async () => {
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-06')], []);
    const store = await createTimeline(server);
    store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush();
    store.deleteEvent('b');
    await flush();
    expect(server.saves).to.have.length(1);
    server.saves[0].resolve({ action: 'reject', errors: { message: 'Not allowed' } });
    await flush();
    expect(server.saves).to.have.length(2);
    expect(server.saves[1].request.events.deleted.map(({ id }: any) => id)).to.deep.equal(['b']);
    expect(server.saves[1].request.dependencies.deleted).to.deep.equal([]);
    expect(Object.keys(titles(store))).to.deep.equal(['a']);
  });

  it('should keep the id of a created dependency when persist does not return it', async () => {
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-06')], []);
    const store = await createTimeline(server);
    const { id } = store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush();
    server.saves[0].resolve();
    await flush();
    expect(dependencyIds(store)).to.deep.equal([id]);
    expect(server.source.getEvents.mock.calls).to.have.length(1);
  });

  it('should undo a move whose successors were moved by a dependency that is rejected', async () => {
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-06')], []);
    const store = await createTimeline(server);
    const before = starts(store);
    store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush(1);
    store.updateEvent({
      id: 'a',
      start: createDate('2025-07-07T09:00:00Z'),
      end: createDate('2025-07-07T10:00:00Z'),
    });
    await flush(1);
    expect(starts(store).b).not.to.equal(before.b);
    server.saves[0].resolve({ action: 'reject', errors: { message: 'Not allowed' } });
    await flush();
    expect(server.saves).to.have.length(1);
    expect(starts(store)).to.deep.equal(before);
    expect(store.state.errors).to.have.length(2);
  });

  it('should follow a selected dependency to the id of the server', async () => {
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-06')], []);
    const store = await createTimeline(server);
    store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush();
    const [created] = server.saves[0].request.dependencies.created;
    store.setSelection({ type: 'dependency', id: created.id });
    server.saves[0].resolve({
      action: 'accept',
      dependencies: { created: [{ ...created, id: 'server-d' }] },
    });
    await flush();
    expect(store.state.selection).to.deep.equal({ type: 'dependency', id: 'server-d' });
  });

  it('should show the initial events only when their dependencies are loaded too', async () => {
    const dependency = { id: 'd1', source: 'a', target: 'b', type: 'FinishToStart' };
    const events = [buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-06')];
    const createLoaded = (getInitialDependencies?: () => object) => {
      const server = createServer(events, [dependency]);
      server.source.getInitialEvents = () => ({ events });
      server.source.capabilities.dependencies.getInitialDependencies = getInitialDependencies;
      return new EventTimelinePremiumStore<any, any>({
        resources: RESOURCES,
        defaultVisibleDate: VISIBLE_DATE,
        dataSource: server.source,
        storeFeatures: {
          dataSource: dataSourceStoreFeature,
          dependencies: dependenciesStoreFeature,
        },
      } as any) as any;
    };
    const loaded = createLoaded(() => ({ dependencies: [dependency] }));
    expect(loaded.state.isLoading).to.equal(false);
    expect(loaded.state.dependencyModelList).to.deep.equal([dependency]);
    expect(createLoaded().state.isLoading).to.equal(true);
  });

  it('should keep using the controlled `dependencies` prop when it is passed', async () => {
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-05')]);
    const onDependenciesChange = vi.fn();
    const store = await createTimeline(server, { dependencies: [], onDependenciesChange });
    store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush();
    expect(onDependenciesChange.mock.calls).to.have.length(1);
    expect(server.saves).to.have.length(0);
  });

  it('should not call `onDependenciesChange` when they come from the source, and warn about it', async () => {
    const events = [buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-05')];
    const server = createServer(events, []);
    const onDependenciesChange = vi.fn();
    let store: any;
    await expect(async () => {
      store = await createTimeline(server, { onDependenciesChange });
    }).toWarnDev('`onDependenciesChange` is not called when there is a `dataSource`');
    store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush();
    expect(onDependenciesChange.mock.calls).to.have.length(0);
    expect(server.saves).to.have.length(1);
  });

  describe('changing the source', () => {
    it('should stop using the source once it is removed', async () => {
      const server = createServer([buildEvent('a', '2025-07-04')]);
      const store = await createCalendar(server);
      const events = [buildEvent('b', '2025-07-04')];
      const onEventsChange = vi.fn();
      const { dataSource, ...parameters } = store.parameters;
      server.manualLoads = true;
      server.listeners.forEach((listener) => listener());
      await flush();
      store.updateStateFromParameters({ ...parameters, events, onEventsChange });
      expect(titles(store)).to.deep.equal({ b: 'old b' });
      expect(server.listeners.size).to.equal(0);
      expect(server.loads[0].request.signal.aborted).to.equal(true);

      store.updateEvent({ id: 'b', title: 'new b' });
      server.loads[0].resolve();
      await flush();
      expect(server.saves).to.have.length(0);
      expect(onEventsChange.mock.calls[0][0]).to.have.length(1);
      expect(titles(store)).to.deep.equal({ b: 'old b' });
      expect(store.state.isLoading).to.equal(false);
    });

    it('should show the events of the prop when the source is removed during a save', async () => {
      const server = createServer([buildEvent('a', '2025-07-04')]);
      const store = await createCalendar(server);
      const { dataSource, ...parameters } = store.parameters;
      store.updateEvent({ id: 'a', title: 'new a' });
      await flush();
      store.updateStateFromParameters({ ...parameters, events: [buildEvent('b', '2025-07-04')] });
      expect(store.state.pendingEventIds.size).to.equal(0);
      server.saves[0].resolve();
      await flush();
      expect(titles(store)).to.deep.equal({ b: 'old b' });
    });

    it('should forget the dependencies when the new source has none', async () => {
      const events = [buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-04')];
      const store = await createTimeline(
        createServer(events, [{ id: 'd', source: 'a', target: 'b', type: 'FinishToStart' }]),
      );
      const second = createServer(events);
      store.updateStateFromParameters({ ...store.parameters, dataSource: second.source });
      await flush();
      store.deleteEvent('a');
      await flush();
      expect(second.saves[0].request.events.deleted.map(({ id }: any) => id)).to.deep.equal(['a']);
      expect(second.saves[0].request.dependencies.deleted).to.deep.equal([]);
    });

    it('should support a source that calls its listener when subscribing', async () => {
      const server = createServer([buildEvent('a', '2025-07-04')]);
      server.source.subscribe = (_type: 'change', listener: () => void) => {
        listener();
        return () => {};
      };
      const store = await createCalendar(server);
      expect(titles(store)).to.deep.equal({ a: 'old a' });
      expect(server.source.getEvents.mock.calls).to.have.length(1);
    });
  });

  describe('unexpected results', () => {
    it('should undo a change when the result has no known action', async () => {
      const server = createServer([buildEvent('a', '2025-07-04')]);
      const store = await createCalendar(server);
      store.updateEvent({ id: 'a', title: 'new a' });
      await flush();
      await expect(async () => {
        server.saves[0].resolve({ success: false });
        await flush();
      }).toErrorDev('should be `accept`, `reject` or `discard`');
      expect(titles(store)).to.deep.equal({ a: 'old a' });
      expect(store.state.errors.map(({ code }: any) => code)).to.deep.equal(['savingError']);
    });

    it('should replace the temporary id when persist writes the one of the server on the event', async () => {
      const server = createServer([]);
      const store = await createCalendar(server);
      store.createEvent({
        title: 'created',
        start: createDate('2025-07-04T09:00:00Z'),
        end: createDate('2025-07-04T10:00:00Z'),
      });
      const [temporaryId] = store.state.eventIdList;
      store.updateEvent({ id: temporaryId, title: 'renamed' });
      await flush();
      const { created } = server.saves[0].request.events;
      created[0].id = 's1';
      server.saves[0].resolve({ action: 'accept', events: { created } });
      await flush();
      expect(server.saves[1].request.events.updated[0].model).to.deep.include({
        id: 's1',
        title: 'renamed',
      });
    });

    it('should show an edit on an event the source returned twice', async () => {
      const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('a', '2025-07-04')]);
      let store: any;
      await expect(async () => {
        store = await createCalendar(server);
      }).toWarnDev('MUI X Scheduler: Two or more events share the same id');
      store.updateEvent({ id: 'a', title: 'new a' });
      expect(titles(store)).to.deep.equal({ a: 'new a' });
    });
  });

  it('should load the events again when a cached source returns an event that cannot be displayed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-05')]);
    const store = await createCalendar(server, {
      dataSource: createCachedDataSource(server.source),
    });
    store.updateEvent({ id: 'a', title: 'new a' });
    await flush();
    server.events = [{ ...server.events[0], title: 'new a' }, server.events[1]];
    server.saves[0].resolve({ action: 'accept', events: { updated: [{ id: 'a', version: 2 }] } });
    await flush();
    expect(titles(store)).to.deep.equal({ a: 'new a', b: 'old b' });
  });

  it('should show a cached range without skeletons', async () => {
    const server = createServer([buildEvent('a', '2025-07-04')]);
    const store = await createCalendar(server, {
      dataSource: createCachedDataSource(server.source),
    });
    store.goToDate(FAR_DATE, {});
    await flush();
    store.goToDate(VISIBLE_DATE, {});
    await flush(1);
    expect(store.state.isLoading).to.equal(false);
    expect(titles(store)).to.deep.equal({ a: 'old a' });
  });

  it('should skip the ranges in between when navigating fast with a cached source', async () => {
    const server = createServer([]);
    const store = await createCalendar(server, {
      dataSource: createCachedDataSource(server.source),
    });
    for (const day of ['2025-08-01', '2025-08-11', '2025-08-21']) {
      store.goToDate(createDate(`${day}T00:00:00Z`), {});
      // eslint-disable-next-line no-await-in-loop
      await flush(20);
    }
    await flush();
    const { calls } = server.source.getEvents.mock;
    expect(calls.map(([{ query }]: any) => query.range.start.toISOString())).to.deep.equal([
      '2025-07-03T00:00:00.000Z',
      '2025-08-01T00:00:00.000Z',
      '2025-08-21T00:00:00.000Z',
    ]);
  });

  it('should send the changes still waiting when the component unmounts', async () => {
    const server = createServer([buildEvent('a', '2025-07-04')]);
    const store = await createCalendar(server);
    store.updateEvent({ id: 'a', title: 'first' });
    await flush();
    store.updateEvent({ id: 'a', title: 'second' });
    await flush();
    store[Symbol.dispose]();
    server.saves[0].resolve();
    await flush();
    expect(server.saves[1].request.events.updated[0].model.title).to.equal('second');
  });

  it('should load the events again when a created event is returned without an id', async () => {
    const server = createServer([]);
    const store = await createCalendar(server);
    store.createEvent({
      title: 'created',
      start: createDate('2025-07-04T09:00:00Z'),
      end: createDate('2025-07-04T10:00:00Z'),
    });
    await flush();
    server.events = [buildEvent('server-1', '2025-07-04')];
    await expect(async () => {
      server.saves[0].resolve({ action: 'accept', events: { created: [{ title: 'created' }] } });
      await flush();
    }).toWarnDev('persist` returned an item without an id');
    expect(titles(store)).to.deep.equal({ 'server-1': 'old server-1' });
  });

  it('should follow an edited dependency to the id of the server', async () => {
    const server = createServer([buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-06')], []);
    const store = await createTimeline(server);
    store.addDependency({ source: 'a', target: 'b', type: 'FinishToStart' });
    await flush();
    const [created] = server.saves[0].request.dependencies.created;
    store.set('dependencyEditor', { dependencyId: created.id });
    server.saves[0].resolve({
      action: 'accept',
      dependencies: { created: [{ ...created, id: 'server-d' }] },
    });
    await flush();
    expect(store.state.dependencyEditor).to.deep.equal({ dependencyId: 'server-d' });
  });

  [false, true].forEach((isCached) => {
    it(`should keep the dependencies of events moved to a range that is loading, ${isCached ? 'with' : 'without'} a cache`, async () => {
      const server = createServer(
        [buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-05')],
        [{ id: 'd1', source: 'a', target: 'b', type: 'FinishToStart' }],
      );
      const store = await createTimeline(server, {
        dataSource: isCached ? createCachedDataSource(server.source) : server.source,
      });
      store.updateEvent({
        id: 'a',
        start: createDate('2025-09-20T09:00:00Z'),
        end: createDate('2025-09-20T10:00:00Z'),
      });
      await flush(1);
      // The server answers from before the save.
      let answer: (result: any) => void = () => {};
      server.source.capabilities.dependencies.getDependencies.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            answer = resolve;
          }),
      );
      store.goToDate(FAR_DATE, {});
      await flush();
      server.saves[0].resolve();
      await flush();
      answer({ dependencies: [] });
      await flush();
      expect(store.state.dependencyModelList.map(({ id }: any) => id)).to.deep.equal(['d1']);
    });
  });

  [false, true].forEach((isCached) => {
    it(`should load the dependencies of events moved to a range that is already loaded, ${isCached ? 'with' : 'without'} a cache`, async () => {
      const server = createServer(
        [buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-05')],
        [{ id: 'd1', source: 'a', target: 'b', type: 'FinishToStart' }],
      );
      const store = await createTimeline(server, {
        dataSource: isCached ? createCachedDataSource(server.source) : server.source,
      });
      store.updateEvent({
        id: 'a',
        start: createDate('2025-09-20T09:00:00Z'),
        end: createDate('2025-09-20T10:00:00Z'),
      });
      await flush(1);
      // The server answers from before the save.
      server.source.capabilities.dependencies.getDependencies.mockResolvedValueOnce({
        dependencies: [],
      });
      store.goToDate(FAR_DATE, {});
      await flush();
      expect(store.state.dependencyModelList).to.deep.equal([]);
      server.saves[0].resolve();
      await flush();
      expect(store.state.dependencyModelList.map(({ id }: any) => id)).to.deep.equal(['d1']);
    });
  });

  it('should load the dependencies of the source when the prop is removed', async () => {
    const events = [buildEvent('a', '2025-07-04'), buildEvent('b', '2025-07-06')];
    const server = createServer(events, [
      { id: 'from-source', source: 'a', target: 'b', type: 'FinishToStart' },
    ]);
    const store = await createTimeline(server, {
      dependencies: [{ id: 'from-prop', source: 'a', target: 'b', type: 'FinishToStart' }],
    });
    const { dependencies, ...parameters } = store.parameters;
    store.updateStateFromParameters(parameters);
    expect(store.state.dependencyModelList).to.deep.equal([]);
    await flush();
    expect(store.state.dependencyModelList.map(({ id }: any) => id)).to.deep.equal(['from-source']);
  });
});
