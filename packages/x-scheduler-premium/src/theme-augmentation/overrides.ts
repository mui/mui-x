import type { EventTimelinePremiumClassKey } from '../event-timeline-premium/eventTimelinePremiumClasses';

export interface SchedulerPremiumComponentNameToClassKey {
  MuiEventTimeline: EventTimelinePremiumClassKey;
}

declare module '@mui/material/styles' {
  interface ComponentNameToClassKey extends SchedulerPremiumComponentNameToClassKey {}
}

// disable automatic export
export {};
