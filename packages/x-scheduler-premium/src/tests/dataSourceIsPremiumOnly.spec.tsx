import * as React from 'react';
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import { StandaloneAgendaViewPremium } from '@mui/x-scheduler-premium/agenda-view-premium';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { dataSourceFeature } from '@mui/x-scheduler-premium/data-source';

const dataSource = {
  getEvents: async () => ({ events: [] }),
  capabilities: {
    editing: {
      persist: async () => {},
    },
  },
};

// Counterpart to `packages/x-scheduler/src/tests/dataSourceIsPremiumOnly.spec.tsx`: the prop is
// removed from the community surface, so these assert it stays available on the Premium one.
export function PremiumCalendarAcceptsDataSource() {
  return (
    <EventCalendarPremium
      events={[]}
      features={{ dataSource: dataSourceFeature }}
      dataSource={dataSource}
    />
  );
}

export function PremiumStandaloneViewAcceptsDataSource() {
  return (
    <StandaloneAgendaViewPremium
      events={[]}
      features={{ dataSource: dataSourceFeature }}
      dataSource={dataSource}
    />
  );
}

export function PremiumTimelineAcceptsDataSource() {
  return (
    <EventTimelinePremium
      events={[]}
      features={{ dataSource: dataSourceFeature }}
      dataSource={dataSource}
    />
  );
}
