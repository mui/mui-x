import * as React from 'react';
import FlagRounded from '@mui/icons-material/FlagRounded';
import BuildRounded from '@mui/icons-material/BuildRounded';
import type { SchedulerEvent, SchedulerResource } from '@mui/x-scheduler/models';
import type { EventTimelineGetEventAriaLabelParameters } from '@mui/x-scheduler-premium/event-timeline-premium';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import type { TimelineEventContentProps } from '@mui/x-scheduler-premium/models';
import { defaultVisibleDate } from '../../../../datasets/company-roadmap';

interface DemoEvent extends SchedulerEvent {
  kind: 'milestone' | 'task';
  code: string;
}

const resources: SchedulerResource[] = [
  { id: 'web-app', title: 'Web App', eventColor: 'purple' },
  { id: 'api-team', title: 'API Team', eventColor: 'green' },
];

const initialEvents: DemoEvent[] = [
  {
    id: 'web-1',
    start: '2025-07-01',
    end: '2025-07-12',
    title: 'Dashboard redesign',
    resource: 'web-app',
    allDay: true,
    kind: 'task',
    code: 'WEB-101',
  },
  {
    id: 'web-2',
    start: '2025-07-11',
    end: '2025-07-13',
    title: 'Beta release',
    resource: 'web-app',
    allDay: true,
    kind: 'milestone',
    code: 'WEB-102',
  },
  {
    id: 'api-1',
    start: '2025-07-03',
    end: '2025-07-16',
    title: 'Rate limiting',
    resource: 'api-team',
    allDay: true,
    kind: 'task',
    code: 'API-207',
  },
];

const eventLookup = new Map(initialEvents.map((event) => [event.id, event]));

function EventContent({ occurrence }: TimelineEventContentProps) {
  const event = eventLookup.get(occurrence.id);
  const Icon = event?.kind === 'milestone' ? FlagRounded : BuildRounded;

  return (
    <React.Fragment>
      <Icon fontSize="inherit" aria-hidden style={{ verticalAlign: 'middle' }} />{' '}
      {occurrence.title}
      {event && <span style={{ opacity: 0.7 }}> · {event.code}</span>}
    </React.Fragment>
  );
}

function getEventAriaLabel({
  occurrence,
  defaultAriaLabel,
}: EventTimelineGetEventAriaLabelParameters) {
  const event = eventLookup.get(occurrence.id);
  return event ? `${defaultAriaLabel}, ${event.code}` : defaultAriaLabel;
}

export default function EventContentSlot() {
  const [events, setEvents] = React.useState<DemoEvent[]>(initialEvents);

  return (
    <div style={{ height: '300px', width: '100%', overflow: 'auto' }}>
      {/* @focus-start */}
      <EventTimelinePremium
        events={events}
        resources={resources}
        defaultVisibleDate={defaultVisibleDate}
        onEventsChange={setEvents}
        defaultPreset="dayAndMonth"
        slots={{ timelineEventContent: EventContent }}
        getEventAriaLabel={getEventAriaLabel}
      />
      {/* @focus-end */}
    </div>
  );
}
