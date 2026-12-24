import type { SchedulerDataSourceStoreFeature } from '@mui/x-scheduler-internals-premium/internals';

/**
 * The value of `dataSourceFeature`.
 * Its members are internal and can change: pass `dataSourceFeature` as is.
 */
export interface SchedulerDataSourceFeature {
  /**
   * Loads the events from the `dataSource`, and saves the changes in it.
   */
  store: SchedulerDataSourceStoreFeature;
}
