/**
 * Fake server for the BasicDataSource demo.
 *
 * Uses `Chance(42)` to generate a deterministic dataset of scheduler events
 * (both recurring and one-time) and exposes data sources that
 * filter them by date range — mimicking what a real backend would do.
 */
import { Chance } from 'chance';
import { format } from 'date-fns/format';
import { addDays } from 'date-fns/addDays';
import { addWeeks } from 'date-fns/addWeeks';
import { addMonths } from 'date-fns/addMonths';
import { addYears } from 'date-fns/addYears';
import { createCachedDataSource } from '@mui/x-scheduler-premium/data-source';
import type {
  SchedulerDataSource,
  SchedulerEvent,
  SchedulerResource,
} from '@mui/x-scheduler-premium/models';
import { resources as agendaResources, defaultVisibleDate } from '../../datasets/personal-agenda';

export { defaultVisibleDate };

// ---------------------------------------------------------------------------
// Seeded random helpers
// ---------------------------------------------------------------------------

const chance = new Chance(42);

function randomInt(min: number, max: number): number {
  return chance.integer({ min, max });
}

function pick<T>(arr: readonly T[]): T {
  return arr[randomInt(0, arr.length - 1)];
}

function randomBool(likelihood: number): boolean {
  return chance.bool({ likelihood });
}

/** Wall-time ISO string (no trailing Z). */
const str = (date: Date): string => format(date, "yyyy-MM-dd'T'HH:mm:ss");

/** Date-only string, the format of all-day events. */
const dateStr = (date: Date): string => format(date, 'yyyy-MM-dd');

/** Parses an event date as local time, including the date-only strings of all-day events. */
const toDate = (value: string): Date => new Date(value.length === 10 ? `${value}T00:00:00` : value);

// ---------------------------------------------------------------------------
// Resources
// ---------------------------------------------------------------------------

export const resources: SchedulerResource[] = agendaResources.map((r) => ({
  id: r.id,
  title: r.title,
  eventColor: r.eventColor,
}));

// ---------------------------------------------------------------------------
// Recurring events (hand-crafted templates with Chance-generated names)
// ---------------------------------------------------------------------------

const oneOnOneName = chance.name();
const birthdayName = chance.name();

const RECURRING_EVENTS: SchedulerEvent[] = [
  {
    id: 'rec-standup',
    title: 'Daily Standup',
    start: '2025-01-06T09:00:00',
    end: '2025-01-06T09:30:00',
    resource: 'work',
    rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
  },
  {
    id: 'rec-1on1',
    title: `1-on-1 with ${oneOnOneName}`,
    start: '2025-01-08T10:00:00',
    end: '2025-01-08T10:45:00',
    resource: 'work',
    rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=WE',
  },
  {
    id: 'rec-morning-run',
    title: 'Morning Run',
    start: '2025-01-06T07:00:00',
    end: '2025-01-06T07:45:00',
    resource: 'workout',
    rrule: 'FREQ=WEEKLY;BYDAY=MO,WE,FR',
  },
  {
    id: 'rec-book-club',
    title: 'Book Club',
    start: '2025-01-04T15:00:00',
    end: '2025-01-04T17:00:00',
    resource: 'personal',
    rrule: 'FREQ=MONTHLY;BYDAY=1SA;COUNT=12',
  },
  {
    id: 'rec-birthday',
    title: `${birthdayName}'s Birthday`,
    start: '2025-03-14',
    end: '2025-03-15',
    resource: 'birthdays',
    allDay: true,
    readOnly: true,
    rrule: 'FREQ=YEARLY',
  },
];

// ---------------------------------------------------------------------------
// One-time events (generated with Chance)
// ---------------------------------------------------------------------------

interface TitleTemplate {
  weight: number;
  gen: () => string;
  resource: string;
}

const TITLE_TEMPLATES: TitleTemplate[] = [
  { weight: 3, gen: () => 'Code Review', resource: 'work' },
  { weight: 2, gen: () => 'Design Review', resource: 'work' },
  { weight: 3, gen: () => 'Client Call', resource: 'work' },
  { weight: 2, gen: () => 'Planning Session', resource: 'work' },
  { weight: 1, gen: () => 'Architecture Discussion', resource: 'work' },
  { weight: 1, gen: () => 'Demo Day', resource: 'work' },
  { weight: 2, gen: () => `Coffee with ${chance.name()}`, resource: 'personal' },
  { weight: 2, gen: () => `Dinner with ${chance.name()}`, resource: 'personal' },
  { weight: 1, gen: () => 'Shopping', resource: 'personal' },
  { weight: 1, gen: () => 'Haircut', resource: 'personal' },
  { weight: 1, gen: () => 'Dentist Appointment', resource: 'medical' },
  { weight: 1, gen: () => 'Doctor Checkup', resource: 'medical' },
];

const WEIGHTED_TEMPLATES: TitleTemplate[] = TITLE_TEMPLATES.flatMap((t) =>
  Array.from({ length: t.weight }, () => t),
);

const DURATIONS_MINUTES = [30, 45, 60, 90, 120, 180] as const;

function generateOneTimeEvents(): SchedulerEvent[] {
  const rangeStart = new Date('2025-01-01T00:00:00');
  const rangeDays = 547; // ~18 months
  const count = 80;
  const events: SchedulerEvent[] = [];

  for (let i = 0; i < count; i += 1) {
    const dayOffset = randomInt(0, rangeDays - 1);
    const eventDate = addDays(rangeStart, dayOffset);

    const template = pick(WEIGHTED_TEMPLATES);
    const allDay = randomBool(12);
    const readOnly = randomBool(10);

    let startStr: string;
    let endStr: string;

    if (allDay) {
      const allDayStart = new Date(eventDate);
      allDayStart.setHours(0, 0, 0, 0);
      const spanDays = randomBool(30) ? randomInt(2, 4) : 1;
      const allDayEnd = addDays(allDayStart, spanDays);
      startStr = dateStr(allDayStart);
      endStr = dateStr(allDayEnd);
    } else {
      const hour = randomInt(8, 19);
      const minute = pick([0, 15, 30, 45] as const);
      eventDate.setHours(hour, minute, 0, 0);

      const durationMinutes = pick(DURATIONS_MINUTES);
      const endDate = new Date(eventDate.getTime() + durationMinutes * 60_000);

      startStr = str(eventDate);
      endStr = str(endDate);
    }

    events.push({
      id: `evt-${i}`,
      title: template.gen(),
      start: startStr,
      end: endStr,
      resource: template.resource,
      allDay,
      readOnly,
    });
  }

  return events;
}

// ---------------------------------------------------------------------------
// Complete dataset
// ---------------------------------------------------------------------------

let ALL_EVENTS: SchedulerEvent[] = [...RECURRING_EVENTS, ...generateOneTimeEvents()];

// ---------------------------------------------------------------------------
// Range filtering (fake server logic)
// ---------------------------------------------------------------------------

/**
 * Estimate the end date of the last occurrence of a bounded recurring event.
 * Returns `null` for unbounded recurrences or string-format rrules.
 *
 * The estimate is deliberately coarse — it is better to return an event that
 * turns out to be outside the visible range than to accidentally hide one.
 */
function estimateRecurrenceEnd(event: SchedulerEvent): Date | null {
  if (typeof event.rrule === 'string' || !event.rrule) {
    return null;
  }

  const { rrule } = event;
  const eventStart = toDate(event.start);
  const eventEnd = toDate(event.end);
  const eventDuration = eventEnd.getTime() - eventStart.getTime();

  if (rrule.until) {
    return new Date(toDate(rrule.until).getTime() + eventDuration);
  }

  if (rrule.count) {
    const interval = rrule.interval ?? 1;
    const totalIntervals = (rrule.count - 1) * interval;

    let lastOccurrenceStart: Date;
    switch (rrule.freq) {
      case 'DAILY':
        lastOccurrenceStart = addDays(eventStart, totalIntervals);
        break;
      case 'WEEKLY':
        lastOccurrenceStart = addWeeks(eventStart, totalIntervals);
        break;
      case 'MONTHLY':
        lastOccurrenceStart = addMonths(eventStart, totalIntervals);
        break;
      case 'YEARLY':
        lastOccurrenceStart = addYears(eventStart, totalIntervals);
        break;
      default:
        return null;
    }
    return new Date(lastOccurrenceStart.getTime() + eventDuration);
  }

  return null;
}

/**
 * Return all events whose occurrences may overlap `[rangeStart, rangeEnd)`.
 *
 * - Non-recurring: included if `eventEnd > rangeStart && eventStart < rangeEnd`.
 * - Recurring: included if the first occurrence starts before `rangeEnd` and
 *   the (estimated) last occurrence has not ended before `rangeStart`.
 */
function getEventsInRange(rangeStart: Date, rangeEnd: Date): SchedulerEvent[] {
  return ALL_EVENTS.filter((event) => {
    const eventStart = toDate(event.start);
    const eventEnd = toDate(event.end);

    if (!event.rrule) {
      return eventEnd > rangeStart && eventStart < rangeEnd;
    }

    // Recurring: first occurrence must start before the range ends
    if (eventStart >= rangeEnd) {
      return false;
    }

    // If bounded, check whether all occurrences have already ended
    const estimatedEnd = estimateRecurrenceEnd(event);
    if (estimatedEnd !== null && estimatedEnd < rangeStart) {
      return false;
    }

    return true;
  });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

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
