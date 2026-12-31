import * as React from 'react';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import type { EventCalendarView, SchedulerEvent, SchedulerEventId } from '@mui/x-scheduler/models';

export function ControlledView() {
  const [view, setView] = React.useState<EventCalendarView>('week');

  return <EventCalendar events={[]} view={view} onViewChange={setView} />;
}

export function getEventIds(events: SchedulerEvent[]): SchedulerEventId[] {
  return events.map((event) => event.id);
}
