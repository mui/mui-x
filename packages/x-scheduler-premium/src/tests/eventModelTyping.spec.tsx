import * as React from 'react';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import type { TimelineEventContentProps } from '@mui/x-scheduler-premium/models';
import type { SchedulerEvent } from '@mui/x-scheduler/models';

interface Phase extends SchedulerEvent {
  done: boolean;
}

const phases: Phase[] = [];

function PhaseContent({ occurrence, eventModel }: TimelineEventContentProps<Phase>) {
  // @ts-expect-error the event is `null` in a placeholder that matches no event
  const isDone: boolean = eventModel.done;
  // @ts-expect-error unknown field
  const owner = eventModel?.owner;

  return (
    <span data-done={eventModel?.done} data-other={isDone && owner}>
      {occurrence.title}
    </span>
  );
}

export function EventModelUsage() {
  return (
    <EventTimelinePremium
      events={phases}
      resources={[]}
      slots={{ timelineEventContent: PhaseContent }}
      getEventAriaLabel={({ eventModel, defaultAriaLabel }) => {
        // @ts-expect-error unknown field
        const owner = eventModel.owner;
        return eventModel.done ? `${defaultAriaLabel}, done` : `${defaultAriaLabel}${owner}`;
      }}
    />
  );
}
