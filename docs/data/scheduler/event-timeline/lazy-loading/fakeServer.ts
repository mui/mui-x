import { createCachedDataSource } from '@mui/x-scheduler-premium/data-source';
import type { SchedulerDataSource, SchedulerEvent } from '@mui/x-scheduler-premium/models';
import { initialEvents, resources, defaultVisibleDate } from '../../datasets/broadway';

export { resources, defaultVisibleDate };

let ALL_EVENTS: SchedulerEvent[] = [...initialEvents];

/** Parses an event date as local time, including the date-only strings of all-day events. */
const toDate = (value: string): Date => new Date(value.length === 10 ? `${value}T00:00:00` : value);

function getEventsInRange(rangeStart: Date, rangeEnd: Date): SchedulerEvent[] {
  return ALL_EVENTS.filter((event) => {
    const eventStart = toDate(event.start);
    const eventEnd = toDate(event.end);
    return eventEnd > rangeStart && eventStart < rangeEnd;
  });
}

const wait = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 500);
  });

let nextId = 1;

const server: SchedulerDataSource<SchedulerEvent> = {
  getEvents: async ({ query, signal }) => {
    await wait();
    signal.throwIfAborted();
    return { events: getEventsInRange(query.range.start, query.range.end) };
  },
  capabilities: {
    editing: {
      persist: async ({
        changes: {
          events: { created, updated, deleted },
        },
      }) => {
        await wait();
        ALL_EVENTS = ALL_EVENTS.filter((event) => !deleted.some(({ id }) => id === event.id)).map(
          (event) => updated.find(({ model }) => model.id === event.id)?.model ?? event,
        );
        const saved = created.map((event) => {
          const id = `server-${nextId}`;
          nextId += 1;
          return { ...event, id };
        });
        ALL_EVENTS.push(...saved);
        return { action: 'accept', events: { created: saved } };
      },
    },
  },
};

export const dataSource = createCachedDataSource(server);

export const failingDataSource: SchedulerDataSource<SchedulerEvent> = {
  getEvents: async () => {
    await wait();
    throw new Error('Error fetching data');
  },
  capabilities: {
    editing: {
      persist: async () => {
        await wait();
        throw new Error('Error saving data');
      },
    },
  },
};
