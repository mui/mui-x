import * as React from 'react';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import { dataSourceFeature } from '@mui/x-scheduler-premium/data-source';
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import {
  resources,
  defaultVisibleDate,
  dataSource,
  failingDataSource,
} from './fakeServer';

const features = {
  dataSource: dataSourceFeature,
  recurringEvents: recurringEventsFeature,
};

export default function ErrorHandling() {
  const [failRequests, setFailRequests] = React.useState(false);

  return (
    <Stack spacing={2} sx={{ width: '100%' }}>
      <FormControlLabel
        control={
          <Switch
            checked={failRequests}
            onChange={(event) => setFailRequests(event.target.checked)}
          />
        }
        label="Fail requests"
      />
      <div style={{ height: '700px', width: '100%' }}>
        <EventCalendarPremium
          features={features}
          dataSource={failRequests ? failingDataSource : dataSource}
          resources={resources}
          defaultVisibleDate={defaultVisibleDate}
          defaultPreferences={{ isSidePanelOpen: false }}
        />
      </div>
    </Stack>
  );
}
