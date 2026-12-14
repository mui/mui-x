import * as React from 'react';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import {
  initialEvents,
  resources,
  defaultVisibleDate,
} from '../../datasets/software-company';

export default function DefaultCollapsedResources() {
  const [events, setEvents] = React.useState(initialEvents);

  return (
    <div style={{ height: '500px', width: '100%', overflow: 'auto' }}>
      <EventTimelinePremium
        events={events}
        onEventsChange={setEvents}
        defaultVisibleDate={defaultVisibleDate}
        resources={resources}
        defaultPreset="dayAndWeek"
        defaultCollapsedResources={{ engineering: true }}
        // Keeps the resource column from widening when nested rows are expanded.
        // Set the width on the cell content, not the cell, to keep it aligned with the header.
        sx={{ '& .MuiEventTimeline-titleCellContent': { minWidth: 240 } }}
      />
    </div>
  );
}
