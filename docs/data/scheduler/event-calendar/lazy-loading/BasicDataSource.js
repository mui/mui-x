import * as React from 'react';
import { dataSourceFeature } from '@mui/x-scheduler-premium/data-source';
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { resources, defaultVisibleDate, dataSource } from './fakeServer';

const features = {
  dataSource: dataSourceFeature,
  recurringEvents: recurringEventsFeature,
};

export default function BasicDataSource() {
  return (
    <div style={{ height: '700px', width: '100%' }}>
      <EventCalendarPremium
        features={features}
        dataSource={dataSource}
        resources={resources}
        defaultVisibleDate={defaultVisibleDate}
        defaultPreferences={{ isSidePanelOpen: false }}
      />
    </div>
  );
}
