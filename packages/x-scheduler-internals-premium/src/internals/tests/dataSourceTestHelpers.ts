import type { SchedulerDataSource } from '../../models';

export type SchedulerGetEventsRequest = Parameters<SchedulerDataSource<any>['getEvents']>[0];
