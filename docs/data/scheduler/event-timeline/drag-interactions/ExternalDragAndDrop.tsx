import * as React from 'react';
import type { Theme } from '@mui/material/styles';
import { styled } from '@mui/material/styles';
import { teal } from '@mui/material/colors';
import { dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { StandaloneEvent } from '@mui/x-scheduler/standalone-event';
import type { SchedulerOccurrencePlaceholderExternalDragData } from '@mui/x-scheduler/models';
// TODO: Estimate if we can avoid all imports from the internals package.
import { buildIsValidDropTarget } from '@mui/x-scheduler-internals/build-is-valid-drop-target';
import {
  defaultVisibleDate,
  initialEvents,
  resources,
} from '../../datasets/company-roadmap';

const Container = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
  width: '100%',
});

const ExternalEventsContainer = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: 12,
  minHeight: 34,
});

const externalEventStyles = (theme: Theme) => ({
  padding: '4px 8px',
  borderRadius: 4,
  border: `1px solid ${teal[700]}`,
  backgroundColor: teal[100],
  ...theme.applyStyles('dark', {
    border: `1px solid ${teal[300]}`,
    backgroundColor: '#044036',
  }),
  '&[data-placeholder]': {
    opacity: 0.5,
  },
  '&[data-dragging]': {
    opacity: 0.5,
  },
});

const StyledStandaloneEvent = styled(StandaloneEvent)(({ theme }) =>
  externalEventStyles(theme),
);

const ExternalEventPlaceholder = styled('div')(({ theme }) =>
  externalEventStyles(theme),
);

const isValidDropTarget = buildIsValidDropTarget(['TimelineGridEvent']);

const initialExternalEvents: SchedulerOccurrencePlaceholderExternalDragData[] = [
  {
    id: 'external-1',
    title: 'External Event 1',
    duration: 3,
    durationUnit: 'day',
  },
  {
    id: 'external-2',
    title: 'External Event 2',
    duration: 7,
    durationUnit: 'day',
  },
  {
    id: 'external-3',
    title: 'External Event 3',
    duration: 14,
    durationUnit: 'day',
  },
  {
    id: 'external-4',
    title: 'External Event 4',
    duration: 7,
    durationUnit: 'day',
  },
  {
    id: 'external-5',
    title: 'External Event 5',
    duration: 5,
    durationUnit: 'day',
  },
];

// An all-day event keeps its number of days, a timed event its number of minutes.
function getOccurrenceDuration(
  occurrence: any,
): Pick<
  SchedulerOccurrencePlaceholderExternalDragData,
  'duration' | 'durationUnit'
> {
  const minutes = Math.round(
    (occurrence.end.epochMilliseconds - occurrence.start.epochMilliseconds) / 60_000,
  );

  return occurrence.allDay
    ? { duration: Math.round(minutes / (24 * 60)), durationUnit: 'day' }
    : { duration: minutes, durationUnit: 'minute' };
}

function formatDuration(event: SchedulerOccurrencePlaceholderExternalDragData) {
  if (event.durationUnit === 'day') {
    return `${event.duration} ${event.duration === 1 ? 'day' : 'days'}`;
  }
  return `${event.duration} mins`;
}

export default function ExternalDragAndDrop() {
  const [events, setEvents] = React.useState(initialEvents);
  const [placeholder, setPlaceholder] =
    React.useState<SchedulerOccurrencePlaceholderExternalDragData | null>(null);
  const [externalEvents, setExternalEvents] = React.useState(initialExternalEvents);

  const handleEventDropInsideEventCalendar = (
    removedEvent: SchedulerOccurrencePlaceholderExternalDragData,
  ) => {
    setExternalEvents((prev) =>
      prev.filter((event) => event.id !== removedEvent.id),
    );
  };

  const externalEventsContainerRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!externalEventsContainerRef.current) {
      return undefined;
    }

    return dropTargetForElements({
      element: externalEventsContainerRef.current,
      canDrop: (arg) => isValidDropTarget(arg.source.data),
      onDragEnter: (args) => {
        const data = args.source.data as any;
        if (!isValidDropTarget(data)) {
          return;
        }

        // The event model, without its dates: the placeholder carries a duration instead.
        const occurrence = data.originalOccurrence;
        const { start, end, ...eventData } = occurrence.modelInBuiltInFormat;

        setPlaceholder({ ...eventData, ...getOccurrenceDuration(occurrence) });
      },
      onDragLeave: () => {
        setPlaceholder(null);
      },
      onDrop: () => {
        if (placeholder == null) {
          return;
        }

        setExternalEvents((prev) => [...prev, placeholder]);
        setEvents((prev) => prev.filter((event) => event.id !== placeholder.id));
        setPlaceholder(null);
      },
    });
  });

  return (
    <Container className="mui-x-scheduler">
      <ExternalEventsContainer ref={externalEventsContainerRef}>
        {externalEvents.map((event) => (
          <StyledStandaloneEvent
            key={event.id}
            data={event}
            onEventDrop={() => handleEventDropInsideEventCalendar(event)}
          >
            {event.title} ({formatDuration(event)})
          </StyledStandaloneEvent>
        ))}
        {placeholder != null && (
          <ExternalEventPlaceholder data-placeholder>
            {placeholder.title} ({formatDuration(placeholder)})
          </ExternalEventPlaceholder>
        )}
      </ExternalEventsContainer>
      <div style={{ height: '500px', width: '100%', overflow: 'auto' }}>
        <EventTimelinePremium
          events={events}
          resources={resources}
          defaultVisibleDate={defaultVisibleDate}
          onEventsChange={setEvents}
          canDragEventsFromTheOutside
          canDropEventsToTheOutside
          defaultPreset="monthAndYear"
        />
      </div>
    </Container>
  );
}
