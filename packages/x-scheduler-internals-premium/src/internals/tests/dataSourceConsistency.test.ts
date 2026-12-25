import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDate, createStoreOccurrence, ResourceBuilder } from 'test/utils/scheduler';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { EventCalendarPremiumStore } from '../../use-event-calendar-premium';
import { EventTimelinePremiumStore } from '../../use-event-timeline-premium';
import { createCachedDataSource } from '../data-source';
import { dependenciesStoreFeature } from '../features/dependenciesStoreFeature';
import { schedulerRecurringEventsPlugin } from '../plugins';
import { dataSourceStoreFeature } from '../features/dataSourceStoreFeature';

const DAY = 86_400_000;
const FIRST_DAY = Date.UTC(2025, 6, 1);
const RESOURCES = [ResourceBuilder.new().id('r1').build()];
const RUNS = Number(process.env.RUNS ?? 40);
// The runs take longer in a browser than the default timeout.
const TIMEOUT = 60_000;

// Deterministic, so a failing seed can be replayed.
function createRandom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  // Close seeds start with close values.
  next();
  next();
  return {
    next,
    int: (max: number) => Math.floor(next() * max),
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
  };
}

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const overlaps = (event: any, { range }: any) =>
  event.rrule !== undefined ||
  (Date.parse(event.start) < range.end.getTime() && Date.parse(event.end) > range.start.getTime());

function createServer(random: ReturnType<typeof createRandom>) {
  let nextId = 1;
  const events = new Map<string, any>();
  const dependencies = new Map<string, any>();
  const listeners = new Set<() => void>();
  const unknownIds: unknown[] = [];
  const invalidEvents: unknown[] = [];
  const addEvent = (day: number, title: string, extra: object = {}) => {
    const id = `s${nextId}`;
    nextId += 1;
    const start = FIRST_DAY + day * DAY + 9 * 3_600_000;
    events.set(id, {
      id,
      title,
      start: new Date(start).toISOString(),
      end: new Date(start + 3_600_000).toISOString(),
      resource: 'r1',
      version: 1,
      ...extra,
    });
  };
  for (let day = 0; day < 40; day += 4) {
    addEvent(day, `event ${day}`);
  }
  addEvent(0, 'series', { rrule: 'FREQ=DAILY;COUNT=30' });
  addEvent(2, 'weekly series', { rrule: 'FREQ=WEEKLY;COUNT=10' });
  const emit = () => listeners.forEach((listener) => listener());

  return {
    events,
    dependencies,
    unknownIds,
    invalidEvents,
    emit,
    changeOutside() {
      const id = random.pick([...events.keys()]);
      if (id !== undefined && random.next() < 0.7) {
        const event = events.get(id);
        events.set(id, {
          ...event,
          note: `outside ${random.int(1000)}`,
          version: event.version + 1,
        });
      } else {
        addEvent(random.int(40), 'added outside');
      }
      emit();
    },
    source: {
      getEvents: async ({ query, signal }: any) => {
        await wait(random.int(400));
        const result = {
          events: [...events.values()].filter((event) => overlaps(event, query)),
        };
        await wait(random.int(400));
        signal.throwIfAborted();
        return result;
      },
      capabilities: {
        dependencies: {
          getDependencies: async ({ query, signal }: any) => {
            await wait(random.int(400));
            const isInRange = (id: string) => events.has(id) && overlaps(events.get(id), query);
            const result = {
              dependencies: [...dependencies.values()].filter(
                ({ source, target }) => isInRange(source) || isInRange(target),
              ),
            };
            await wait(random.int(400));
            signal.throwIfAborted();
            return result;
          },
        },
        editing: {
          persist: async ({ changes: request }: any): Promise<any> => {
            const changes = {
              events: {
                ...request.events,
                updated: request.events.updated.map(({ model }: any) => model),
              },
              dependencies: request.dependencies,
            };
            await wait(random.int(600));
            const outcome = random.next();
            if (outcome < 0.1) {
              throw new Error('offline');
            }
            if (outcome < 0.2) {
              await wait(random.int(300));
              return { action: 'discard' };
            }
            if (outcome < 0.3) {
              return { action: 'reject', errors: { message: 'Taken' } };
            }
            invalidEvents.push(
              ...[...changes.events.created, ...changes.events.updated].filter(
                (event: any) => Date.parse(event.end) <= Date.parse(event.start),
              ),
            );
            const missing = changes.events.updated.filter((event: any) => !events.has(event.id));
            if (missing.length > 0) {
              unknownIds.push(...missing.map((event: any) => event.id));
              throw new Error('not found');
            }
            const created = changes.events.created.map((event: any) => {
              const id = `s${nextId}`;
              nextId += 1;
              const saved = { ...event, id, version: 1 };
              events.set(id, saved);
              return saved;
            });
            const updated = changes.events.updated.map((event: any) => {
              const current = events.get(event.id);
              const saved = { ...event, note: current.note, version: current.version + 1 };
              events.set(event.id, saved);
              return saved;
            });
            changes.events.deleted.forEach(({ id }: any) => events.delete(id));
            const createdDependencies = changes.dependencies.created.map((dependency: any) => {
              for (const id of [dependency.source, dependency.target]) {
                if (!String(id).startsWith('s')) {
                  unknownIds.push(id);
                }
              }
              const id = `d${nextId}`;
              nextId += 1;
              const saved = { ...dependency, id };
              dependencies.set(id, saved);
              return saved;
            });
            changes.dependencies.deleted.forEach(({ id }: any) => dependencies.delete(id));
            // Like a realtime message, which can arrive before the response.
            if (random.next() < 0.5) {
              emit();
            }
            await wait(random.int(600));
            if (outcome < 0.36) {
              // The change is saved, but the component cannot know it.
              throw new Error('timeout');
            }
            return {
              action: 'accept',
              events: { created, updated },
              dependencies: { created: createdDependencies },
            };
          },
        },
      },
      subscribe: (_type: 'change', listener: () => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
  };
}

const viewDefinition: any = {
  siblingVisibleDateGetter: ({ visibleDate }: any) => visibleDate,
  visibleDaysSelector: (state: any) => {
    const first = schedulerOtherSelectors.visiblePlainDate(state);
    return Array.from({ length: 7 }, (_, index) => first.add({ days: index }));
  },
};

function createCalendar(dataSource: any) {
  const store: any = new EventCalendarPremiumStore<any, any>({
    resources: RESOURCES,
    defaultVisibleDate: new Date(FIRST_DAY),
    dataSource,
    storeFeatures: {
      dataSource: dataSourceStoreFeature,
      recurringEvents: schedulerRecurringEventsPlugin,
    },
  } as any);
  store.setViewDefinition(viewDefinition);
  return store;
}

function createTimeline(dataSource: any) {
  const parameters: any = {
    resources: RESOURCES,
    defaultVisibleDate: new Date(FIRST_DAY),
    defaultPreset: 'dayAndMonth',
    dataSource,
    storeFeatures: {
      dataSource: dataSourceStoreFeature,
      dependencies: dependenciesStoreFeature,
      recurringEvents: schedulerRecurringEventsPlugin,
    },
  };
  const store: any = new EventTimelinePremiumStore<any, any>(parameters);
  store.updateStateFromParameters(parameters);
  return store;
}

// Like the event dialog, which waits for the save and can be closed before it settles.
function actFromSurface(store: any, random: ReturnType<typeof createRandom>, step: number) {
  const { save } = store.saveFromSurface(() => act(store, random, step));
  if (save && random.next() < 0.5) {
    setTimeout(save.release, random.int(900));
  }
}

function actOnSeries(
  store: any,
  series: any,
  random: ReturnType<typeof createRandom>,
  step: number,
) {
  const interval = store.state.processedEventLookup.get(series.id).rrule.freq === 'WEEKLY' ? 7 : 1;
  const start = new Date(series.start).getTime() + random.int(10) * interval * DAY;
  let occurrence: any;
  try {
    occurrence = createStoreOccurrence(store, series.id, new Date(start));
  } catch {
    // An earlier step removed this occurrence.
    return;
  }
  if (random.next() < 0.4) {
    store.deleteRecurringEvent({ occurrence });
  } else {
    store.updateRecurringEvent({
      occurrence,
      changes: {
        id: series.id,
        title: `series ${step}`,
        start: new Date(start + 2 * 3_600_000),
        end: new Date(start + 4 * 3_600_000),
      },
    });
  }
  store.selectRecurringEventScope(random.pick(['only-this', 'this-and-following', 'all']));
}

function act(store: any, random: ReturnType<typeof createRandom>, step: number) {
  const ids = store.state.eventIdList;
  const id = ids.length > 0 ? random.pick(ids) : undefined;
  const action = random.next();
  if (action < 0.15) {
    store.goToDate(new Date(FIRST_DAY + random.int(5) * 7 * DAY), {});
  } else if (action < 0.35 || id === undefined) {
    const start = FIRST_DAY + random.int(40) * DAY + 14 * 3_600_000;
    store.createEvent({
      title: `created ${step}`,
      start: new Date(start),
      end: new Date(start + 3_600_000),
      resource: 'r1',
    });
  } else if (store.state.processedEventLookup.get(id).rrule) {
    actOnSeries(store, store.state.eventModelLookup.get(id), random, step);
  } else if (action < 0.55) {
    store.updateEvent({ id, title: `renamed ${step}` });
  } else if (action < 0.65) {
    const { start } = store.state.eventModelLookup.get(id);
    store.updateEvent({
      id,
      end: new Date(new Date(start).getTime() + (1 + random.int(6)) * 3_600_000),
    });
  } else if (action < 0.75) {
    const start = FIRST_DAY + random.int(40) * DAY + 11 * 3_600_000;
    store.updateEvent({ id, start: new Date(start), end: new Date(start + 3_600_000) });
  } else if (action < 0.85) {
    store.deleteEvent(id);
  } else if (store.addDependency) {
    store.addDependency({ source: id, target: random.pick(ids), type: 'FinishToStart' });
  }
}

const byId = (a: any, b: any) => String(a.id).localeCompare(String(b.id));

function getVisible(items: Iterable<any>, range: { start: number; end: number }) {
  return [...items]
    .filter(
      (event) =>
        event.rrule ||
        (Date.parse(event.start) <= range.end && Date.parse(event.end) > range.start),
    )
    .map(({ id, title, start, end, note, rrule, exDates }) => ({
      id,
      title,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      note,
      rrule,
      exDates: exDates ?? [],
    }))
    .sort(byId);
}

describe('Data source consistency', { timeout: TIMEOUT }, () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: createDate('2025-07-01T00:00:00Z') });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // A new dependency can make a cycle with one that is not loaded.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  [
    { name: 'a calendar', isCached: false, create: (source: any) => [createCalendar(source)] },
    { name: 'a timeline', isCached: false, create: (source: any) => [createTimeline(source)] },
    {
      name: 'a calendar and a timeline sharing a cache',
      isCached: true,
      create: (source: any) => [createCalendar(source), createTimeline(source)],
    },
  ].forEach(({ name, isCached, create }) => {
    it(`should show what the server holds once ${name} settles, whatever the order`, async () => {
      const firstSeed = Number(process.env.FIRST_SEED ?? 1);
      for (let seed = firstSeed; seed < firstSeed + RUNS; seed += 1) {
        vi.setSystemTime(createDate('2025-07-01T00:00:00Z'));
        const random = createRandom(seed);
        const server = createServer(random);
        const stores = create(isCached ? createCachedDataSource(server.source) : server.source);
        /* eslint-disable no-await-in-loop */
        await vi.advanceTimersByTimeAsync(random.int(1500));
        for (let step = 0; step < 14; step += 1) {
          const failedSave = random
            .pick(stores)
            .state.errors.find(({ code }: any) => code === 'savingError');
          if (failedSave && random.next() < 0.5) {
            failedSave.retry();
          } else if (random.next() < 0.15) {
            server.changeOutside();
          } else {
            const run = random.next() < 0.4 ? actFromSurface : act;
            run(random.pick(stores), random, step);
          }
          await vi.advanceTimersByTimeAsync(random.pick([0, 0, 50, 300, 1200]));
        }
        await vi.advanceTimersByTimeAsync(60_000);
        /* eslint-enable no-await-in-loop */

        for (const store of stores) {
          const range = store.lazyLoading.getVisibleRange();
          const context = `${name}, seed ${seed}, ${store.instanceName}`;
          expect(store.state.isLoading, context).to.equal(false);
          expect(store.state.pendingEventIds.size, context).to.equal(0);
          expect(getVisible(store.state.eventModelList, range), context).to.deep.equal(
            getVisible(server.events.values(), range),
          );
          const visibleIds = getVisible(server.events.values(), range).map(({ id }) => id);
          const getLinked = (dependencies: Iterable<any>) =>
            [...dependencies]
              .filter(
                ({ source, target }) => visibleIds.includes(source) || visibleIds.includes(target),
              )
              .sort(byId);
          // Only the timeline has dependencies.
          expect(getLinked(store.state.dependencyModelList ?? []), context).to.deep.equal(
            store.addDependency ? getLinked(server.dependencies.values()) : [],
          );
          store[Symbol.dispose]();
        }
        expect(server.invalidEvents, `seed ${seed}`).to.deep.equal([]);
        const temporaryIds = server.unknownIds.filter((id) => !String(id).startsWith('s'));
        expect(temporaryIds, `seed ${seed}`).to.deep.equal([]);
      }
    });
  });

  // The previous simulation compares the screen with the server, which can agree on a lost change.
  [
    { name: 'a calendar', create: createCalendar, links: [] },
    {
      name: 'a timeline',
      create: createTimeline,
      links: [
        { id: 'd1', source: 'e0', target: 'e1', type: 'FinishToStart' },
        { id: 'd2', source: 'e1', target: 'e2', type: 'FinishToStart' },
      ],
    },
  ].forEach(({ name, create, links }) => {
    it(`should save the same events as ${name} without a data source, however slow the server is`, async () => {
      const firstSeed = Number(process.env.FIRST_SEED ?? 1);
      const toTime = (day: number) => FIRST_DAY + day * DAY + 9 * 3_600_000;
      for (let seed = firstSeed; seed < firstSeed + RUNS; seed += 1) {
        vi.setSystemTime(createDate('2025-07-01T00:00:00Z'));
        const random = createRandom(seed);
        const initialEvents = [0, 1, 2].map((index) => ({
          id: `e${index}`,
          title: `e${index}`,
          start: new Date(toTime(index)).toISOString(),
          end: new Date(toTime(index) + 3_600_000).toISOString(),
          resource: 'r1',
        }));

        const saved = {
          events: new Map<string, any>(initialEvents.map((event) => [event.id, event])),
          dependencies: new Map<string, any>(links.map((link) => [link.id, link])),
        };
        const store = create({
          getEvents: async () => ({ events: [...saved.events.values()] }),
          capabilities: {
            dependencies: {
              getDependencies: async () => ({ dependencies: [...saved.dependencies.values()] }),
            },
            editing: {
              persist: async ({ changes }: any) => {
                await wait(random.int(900));
                const created = changes.events.created.map((event: any) => ({
                  ...event,
                  id: `server ${event.title}`,
                }));
                created.forEach((event: any) => saved.events.set(event.id, event));
                changes.events.updated.forEach(({ model }: any) =>
                  saved.events.set(model.id, model),
                );
                changes.events.deleted.forEach(({ id }: any) => saved.events.delete(id));
                changes.dependencies.updated.forEach(({ model }: any) =>
                  saved.dependencies.set(model.id, model),
                );
                changes.dependencies.deleted.forEach(({ id }: any) =>
                  saved.dependencies.delete(id),
                );
                return { action: 'accept', events: { created } };
              },
            },
          },
        });

        const reference = create(undefined);
        const setReference = (parameters: object) =>
          reference.updateStateFromParameters({ ...reference.parameters, ...parameters });
        setReference({
          events: initialEvents,
          dependencies: links,
          onEventsChange: (events: any) => setReference({ events }),
          onDependenciesChange: (dependencies: any) => setReference({ dependencies }),
        });

        /* eslint-disable no-await-in-loop */
        await vi.advanceTimersByTimeAsync(100);
        const titles = initialEvents.map(({ title }) => title);
        for (let step = 0; step < 12; step += 1) {
          const action = random.next();
          const title = random.pick(titles);
          // Few values, for a change to go back to a previous one.
          const start = toTime(random.int(3));
          const lag = random.int(3);
          const linkId = random.pick(['d1', 'd2']);
          if (action < 0.15) {
            titles.push(`created ${step}`);
          }
          for (const current of [store, reference]) {
            const id = current.state.eventModelList.find((event: any) => event.title === title)?.id;
            if (action < 0.15) {
              current.createEvent({
                title: `created ${step}`,
                start: new Date(start),
                end: new Date(start + 3_600_000),
                resource: 'r1',
              });
            } else if (action < 0.3 && links.length > 0) {
              if (current.state.dependencyModelList.some((link: any) => link.id === linkId)) {
                current.updateDependency(linkId, { lag });
              }
            } else if (id !== undefined && action < 0.35) {
              current.deleteEvent(id);
            } else if (id !== undefined && action < 0.55) {
              current.updateEvent({ id, description: `note ${lag}` });
            } else if (id !== undefined) {
              current.updateEvent({
                id,
                start: new Date(start),
                end: new Date(start + 3_600_000),
              });
            }
          }
          await vi.advanceTimersByTimeAsync(random.pick([0, 0, 50, 300, 1200]));
        }
        await vi.advanceTimersByTimeAsync(60_000);
        /* eslint-enable no-await-in-loop */

        const read = (events: Iterable<any>) =>
          [...events]
            .map((event) => ({
              title: event.title,
              description: event.description,
              start: new Date(event.start).toISOString(),
              end: new Date(event.end).toISOString(),
            }))
            .sort((a, b) => a.title.localeCompare(b.title));
        const context = `${name}, seed ${seed}`;
        const expected = read(reference.state.eventModelList);
        expect(read(saved.events.values()), context).to.deep.equal(expected);
        expect(read(store.state.eventModelList), context).to.deep.equal(expected);
        const readLags = (dependencies: Iterable<any> = []) =>
          [...dependencies].map(({ id, lag }) => [id, lag]).sort();
        expect(readLags(saved.dependencies.values()), context).to.deep.equal(
          readLags(reference.state.dependencyModelList),
        );
        store[Symbol.dispose]();
        reference[Symbol.dispose]();
      }
    });
  });
});
