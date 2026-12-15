import * as React from 'react';
import type { SchedulerEvent, SchedulerResource } from '@mui/x-scheduler/models';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';

const resources: SchedulerResource[] = [
  { id: 'team-a', title: 'Team A', eventColor: 'blue' },
  { id: 'team-b', title: 'Team B', eventColor: 'pink' },
];

const defaultVisibleDate = new Date('2025-07-07T00:00:00');

const initialEvents: SchedulerEvent[] = [
  {
    id: '1',
    title: 'Team A workshop',
    start: '2025-07-07T09:00:00',
    end: '2025-07-07T12:00:00',
    // Renders once, in the Team A row.
    resource: 'team-a',
  },
  {
    id: '2',
    title: 'Cross-team sync',
    start: '2025-07-07T13:00:00',
    end: '2025-07-07T16:00:00',
    // Renders in both rows: blue in the Team A row, pink in the Team B row.
    resource: ['team-a', 'team-b'],
  },
];

export default function MultipleResourcesPerEvent() {
  const [events, setEvents] = React.useState(initialEvents);

  return (
    <div style={{ height: '500px', width: '100%', overflow: 'auto' }}>
      {/* @focus-start */}
      <EventTimelinePremium
        events={events}
        onEventsChange={setEvents}
        defaultVisibleDate={defaultVisibleDate}
        resources={resources}
        defaultPreset="dayAndHour"
        // A newly created event also gets the multi-select picker.
        eventCreation={{ canHaveMultipleResources: true }}
      />
      {/* @focus-end */}
    </div>
  );
}
