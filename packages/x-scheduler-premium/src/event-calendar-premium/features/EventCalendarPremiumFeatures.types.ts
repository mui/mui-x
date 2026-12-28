import type { SchedulerDataSourceFeature } from '../../internals/features/SchedulerDataSourceFeature.types';
import type { SchedulerRecurringEventsFeature } from '../../internals/features/SchedulerRecurringEventsFeature.types';

export interface EventCalendarPremiumFeatures {
  /**
   * Recurring events support. Import it from `@mui/x-scheduler-premium/recurring-events`.
   */
  recurringEvents?: SchedulerRecurringEventsFeature;
  /**
   * Loading the events from a `dataSource`. Import it from `@mui/x-scheduler-premium/data-source`.
   */
  dataSource?: SchedulerDataSourceFeature;
}
