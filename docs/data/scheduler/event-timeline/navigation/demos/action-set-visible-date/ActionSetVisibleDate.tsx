import * as React from 'react';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import type { EventTimelinePremiumActions } from '@mui/x-scheduler-premium/event-timeline-premium';
import {
  initialEvents,
  resources,
  defaultVisibleDate,
} from '../../../../datasets/company-roadmap';

export default function ActionSetVisibleDate() {
  // @focus-start @padding 1
  const [events, setEvents] = React.useState<SchedulerEvent[]>(initialEvents);
  const actionsRef = React.useRef<EventTimelinePremiumActions>(null);

  return (
    <Stack spacing={2} sx={{ width: '100%', alignItems: 'flex-start' }}>
      <Button
        variant="contained"
        onClick={() => actionsRef.current?.setVisibleDate(new Date())}
      >
        Navigate to today
      </Button>
      <div style={{ height: '500px', width: '100%', overflow: 'auto' }}>
        <EventTimelinePremium
          actionsRef={actionsRef}
          events={events}
          resources={resources}
          defaultVisibleDate={defaultVisibleDate}
          onEventsChange={setEvents}
          defaultPreset="monthAndYear"
        />
      </div>
    </Stack>
  );
  // @focus-end
}
