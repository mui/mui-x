import * as React from 'react';
import type { Theme } from '@mui/material/styles';
import { styled } from '@mui/material/styles';
import { teal } from '@mui/material/colors';
import { Draggable } from '@base-ui/react/draggable';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import { StandaloneEvent } from '@mui/x-scheduler/standalone-event';
import type {
  SchedulerEventOccurrence,
  SchedulerOccurrencePlaceholderExternalDragData,
} from '@mui/x-scheduler/models';
import { schedulerCalendarEventMoveKinds } from '@mui/x-scheduler/internals';
import {
  initialEvents,
  defaultVisibleDate,
  resources,
} from '../../datasets/personal-agenda';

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

function getExternalEvent(
  data: { originalOccurrence: SchedulerEventOccurrence } | undefined,
): SchedulerOccurrencePlaceholderExternalDragData | null {
  if (!data) {
    return null;
  }

  // The event model, without its dates: the placeholder carries a duration instead.
  const occurrence = data.originalOccurrence;
  const { start, end, ...eventData } = occurrence.modelInBuiltInFormat;

  return {
    ...eventData,
    duration: Math.round(
      (occurrence.end.epochMilliseconds - occurrence.start.epochMilliseconds) /
        60_000,
    ),
  };
}

const initialExternalEvents: SchedulerOccurrencePlaceholderExternalDragData[] = [
  {
    id: 'external-1',
    title: 'External Event 1',
    duration: 30,
  },
  {
    id: 'external-2',
    title: 'External Event 2',
    duration: 60,
  },
  {
    id: 'external-3',
    title: 'External Event 3',
    duration: 90,
  },
  {
    id: 'external-4',
    title: 'External Event 4',
    duration: 60,
  },
  {
    id: 'external-5',
    title: 'External Event 5',
    duration: 45,
  },
];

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

  return (
    <Draggable.Provider>
      <Container className="mui-x-scheduler">
        <Draggable.Target
          accept={schedulerCalendarEventMoveKinds}
          onDraggableEnter={({ source }) => {
            setPlaceholder(getExternalEvent(source.dragData));
          }}
          onDraggableLeave={() => setPlaceholder(null)}
          onDraggableDrop={({ source }) => {
            const event = getExternalEvent(source.dragData);
            if (event === null) {
              return;
            }
            setExternalEvents((prev) => [...prev, event]);
            setEvents((prev) => prev.filter((item) => item.id !== event.id));
            setPlaceholder(null);
          }}
          render={<ExternalEventsContainer />}
        >
          {externalEvents.map((event) => (
            <StyledStandaloneEvent
              key={event.id}
              data={event}
              onEventDrop={() => handleEventDropInsideEventCalendar(event)}
            >
              {event.title} ({event.duration} mins)
            </StyledStandaloneEvent>
          ))}
          {placeholder != null && (
            <ExternalEventPlaceholder data-placeholder>
              {placeholder.title} ({placeholder.duration} mins)
            </ExternalEventPlaceholder>
          )}
        </Draggable.Target>
        <div style={{ flexGrow: 1, height: 600 }}>
          <EventCalendar
            events={events}
            resources={resources}
            defaultVisibleDate={defaultVisibleDate}
            onEventsChange={setEvents}
            canDragEventsFromTheOutside
            canDropEventsToTheOutside
            defaultPreferences={{ isSidePanelOpen: false }}
          />
        </div>
      </Container>
    </Draggable.Provider>
  );
}
