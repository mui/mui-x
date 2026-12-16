import * as React from 'react';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import type { EventCalendarActions } from '@mui/x-scheduler/event-calendar';
import {
  initialEvents,
  resources,
  defaultVisibleDate,
} from '../../../../datasets/personal-agenda';

export default function ActionSetVisibleDate() {
  // @focus-start @padding 1
  const [events, setEvents] = React.useState<SchedulerEvent[]>(initialEvents);
  const actionsRef = React.useRef<EventCalendarActions>(null);

  return (
    <Stack spacing={2} sx={{ width: '100%', alignItems: 'flex-start' }}>
      <Button
        variant="contained"
        onClick={() => actionsRef.current?.setVisibleDate(new Date())}
      >
        Navigate to today
      </Button>
      <div style={{ height: '600px', width: '100%' }}>
        <EventCalendar
          actionsRef={actionsRef}
          events={events}
          resources={resources}
          defaultVisibleDate={defaultVisibleDate}
          onEventsChange={setEvents}
          defaultPreferences={{ isSidePanelOpen: false }}
        />
      </div>
    </Stack>
  );
  // @focus-end
}
