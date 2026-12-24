import type { SchedulerRecurringEventsPluginInterface } from '@mui/x-scheduler-internals/internals';
import type { SchedulerDataSourceStoreFeature } from './dataSourceStoreFeature';

/**
 * Optional features the calendar store receives at construction.
 * They are read once, later values are ignored.
 * @internal
 */
export interface EventCalendarPremiumStoreFeatures {
  /**
   * Expands the events with an `rrule` into occurrences.
   * Without it, the events render once.
   */
  recurringEvents?: SchedulerRecurringEventsPluginInterface;
  /**
   * Loads the events from the `dataSource`, and saves the changes in it.
   * Without it, the `dataSource` parameter is ignored.
   */
  dataSource?: SchedulerDataSourceStoreFeature;
}
