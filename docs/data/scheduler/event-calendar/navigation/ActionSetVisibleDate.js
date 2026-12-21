import * as React from 'react';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import {
  initialEvents,
  resources,
  defaultVisibleDate,
} from '../../datasets/personal-agenda';

export default function ActionSetVisibleDate() {
  const [events, setEvents] = React.useState(initialEvents);
  const actionsRef = React.useRef(null);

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
}
