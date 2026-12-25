import * as React from 'react';
import type {
  SchedulerDataSource,
  SchedulerEvent,
  SchedulerResource,
} from '@mui/x-scheduler-premium/models';
import { dataSourceFeature } from '@mui/x-scheduler-premium/data-source';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';

const features = { dataSource: dataSourceFeature };

const resources: SchedulerResource[] = [
  { id: 'ada', title: 'Room Ada', eventColor: 'purple' },
  { id: 'grace', title: 'Room Grace', eventColor: 'teal' },
];

let events: SchedulerEvent[] = [
  {
    id: 'planning',
    title: 'Planning',
    start: '2025-07-01T09:00:00',
    end: '2025-07-01T11:00:00',
    resource: 'ada',
  },
  {
    id: 'interview',
    title: 'Interview',
    start: '2025-07-01T12:00:00',
    end: '2025-07-01T13:00:00',
    resource: 'ada',
  },
  {
    id: 'workshop',
    title: 'Workshop',
    start: '2025-07-01T10:00:00',
    end: '2025-07-01T12:00:00',
    resource: 'grace',
  },
];

const wait = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 1000);
  });

const isDoubleBooking = (a: SchedulerEvent, b: SchedulerEvent) =>
  a.id !== b.id &&
  a.resource != null &&
  a.resource === b.resource &&
  new Date(a.start) < new Date(b.end) &&
  new Date(a.end) > new Date(b.start);

const dataSource: SchedulerDataSource<SchedulerEvent> = {
  getEvents: async () => {
    await wait();
    return { events };
  },
  capabilities: {
    editing: {
      persist: async ({
        changes: {
          events: { created, updated, deleted },
        },
      }) => {
        await wait();
        const updatedEvents = updated.map(({ model }) => model);
        const nextEvents = events
          .filter((event) => !deleted.some(({ id }) => id === event.id))
          .map((event) => updatedEvents.find(({ id }) => id === event.id) ?? event)
          .concat(created);
        const isBooked = [...created, ...updatedEvents].some((change) =>
          nextEvents.some((event) => isDoubleBooking(change, event)),
        );
        if (isBooked) {
          return {
            action: 'reject',
            errors: {
              message: 'The room is already booked.',
              fields: { start: 'Pick another time.' },
            },
          };
        }
        events = nextEvents;
        return { action: 'accept', events: { created } };
      },
    },
  },
};

export default function RejectChanges() {
  return (
    <div style={{ height: '250px', width: '100%', overflow: 'auto' }}>
      <EventTimelinePremium
        features={features}
        dataSource={dataSource}
        resources={resources}
        defaultVisibleDate={new Date('2025-07-01T00:00:00')}
        resourceColumnLabel="Room"
        defaultPreset="dayAndHour"
      />
    </div>
  );
}
