import * as React from 'react';

import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import {
  initialEventsWithResources,
  defaultVisibleDate,
  resources,
} from '../../../../datasets/calendar-palette-demo';

export default function ColorPalettes() {
  const [events, setEvents] = React.useState<SchedulerEvent[]>(
    initialEventsWithResources,
  );

  return (
    <div style={{ height: '600px', width: '100%' }}>
      {/* @focus-start */}
      <EventCalendar
        events={events}
        resources={resources}
        defaultVisibleDate={defaultVisibleDate}
        onEventsChange={setEvents}
        defaultPreferences={{ showWeekends: false }}
      />
      {/* @focus-end */}
    </div>
  );
}
