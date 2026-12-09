import type { SchedulerDataSource } from '@mui/x-scheduler-internals/internals';

/**
 * Parameters to enable lazy loading through a data source.
 */
export interface SchedulerLazyLoadingParameters<TEvent extends object> {
  /**
   * The data source the events are loaded from and saved to, instead of the `events` prop.
   * - `getEvents`: receives `start` and `end`, the first instant of the first day and the last instant of the last day to load, in the display timezone. Returns a promise that resolves with the events between them.
   * - `persistEvents`: receives `{ created, updated, deleted }`, the events users created, updated, or deleted. Saves them and returns a promise that resolves with `{ success: true }`.
   *
   * When a call rejects, or `persistEvents` resolves with `{ success: false }`, the events stay as they were, and the component shows an error message and logs the cause to the console.
   */
  dataSource?: SchedulerDataSource<TEvent>;
}
