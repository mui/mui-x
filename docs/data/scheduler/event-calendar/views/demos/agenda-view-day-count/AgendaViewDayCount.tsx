import * as React from 'react';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { StandaloneAgendaView } from '@mui/x-scheduler/agenda-view';
import {
  initialEvents,
  defaultVisibleDate,
  resources,
} from '../../../../datasets/personal-agenda';

export default function AgendaViewDayCount() {
  const [events, setEvents] = React.useState<SchedulerEvent[]>(initialEvents);

  return (
    <div style={{ height: '500px', width: '100%' }}>
      {/* @focus-start */}
      <StandaloneAgendaView
        events={events}
        resources={resources}
        defaultVisibleDate={defaultVisibleDate}
        onEventsChange={setEvents}
        viewConfig={{ agenda: { dayCount: 'month' } }}
      />
      {/* @focus-end */}
    </div>
  );
}
