import * as React from 'react';
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import type {
  EventCalendarView,
  SchedulerDataSource,
  SchedulerEvent,
  SchedulerEventId,
} from '@mui/x-scheduler-premium/models';

const deletedIds: SchedulerEventId[] = [];

const dataSource: SchedulerDataSource<SchedulerEvent> = {
  getEvents: async () => [],
  persistEvents: async ({ deleted }) => {
    deletedIds.push(...deleted);
    return { success: true };
  },
};

export function ControlledViewWithDataSource() {
  const [view, setView] = React.useState<EventCalendarView>('week');

  return (
    <EventCalendarPremium events={[]} dataSource={dataSource} view={view} onViewChange={setView} />
  );
}
