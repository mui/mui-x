import * as React from 'react';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import type { SchedulerEvent } from '@mui/x-scheduler-premium/models';
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import {
  resources,
  defaultVisibleDate,
  getEvents,
  persistEvents,
} from './fakeServer';

const features = { recurringEvents: recurringEventsFeature };

export default function ErrorHandling() {
  const failRequestsRef = React.useRef(false);

  // The Event Calendar keeps the data source it mounts with, so it reads the switch through a ref.
  const dataSource = React.useMemo(
    () => ({
      getEvents: (start: Date, end: Date): Promise<SchedulerEvent[]> => {
        if (failRequestsRef.current) {
          return new Promise((_resolve, reject) => {
            setTimeout(() => reject(new Error('Error fetching data')), 500);
          });
        }
        return getEvents(start, end);
      },
      persistEvents,
    }),
    [],
  );

  const handleFailRequestsChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    failRequestsRef.current = event.target.checked;
  };

  return (
    <Stack spacing={2} sx={{ width: '100%' }}>
      <FormControlLabel
        control={<Switch onChange={handleFailRequestsChange} />}
        label="Fail requests"
      />
      <div style={{ height: '700px', width: '100%' }}>
        <EventCalendarPremium
          features={features}
          dataSource={dataSource}
          resources={resources}
          defaultVisibleDate={defaultVisibleDate}
          defaultPreferences={{ isSidePanelOpen: false }}
        />
      </div>
    </Stack>
  );
}
