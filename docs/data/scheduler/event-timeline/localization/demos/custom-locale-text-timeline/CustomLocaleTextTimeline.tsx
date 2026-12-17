import * as React from 'react';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import {
  initialEvents,
  defaultVisibleDate,
  resources,
} from '../../../../datasets/company-roadmap';

export default function CustomLocaleTextTimeline() {
  const [events, setEvents] = React.useState<SchedulerEvent[]>(initialEvents);

  return (
    <div style={{ height: '500px', width: '100%', overflow: 'auto' }}>
      {/* @focus-start */}
      <EventTimelinePremium
        events={events}
        resources={resources}
        defaultVisibleDate={defaultVisibleDate}
        onEventsChange={setEvents}
        localeText={{
          timelineResourceTitleHeader: 'Team member',
        }}
        defaultPreset="monthAndYear"
      />
      {/* @focus-end */}
    </div>
  );
}
