'use client';
import { dataSourceStoreFeature } from '@mui/x-scheduler-internals-premium/internals';
import type { SchedulerDataSourceFeature } from '../internals/features/SchedulerDataSourceFeature.types';

/**
 * Adds the `dataSource` prop to the Event Calendar and the Event Timeline.
 * Pass it to the `features` prop of `<EventCalendarPremium />`, of its standalone views,
 * or of `<EventTimelinePremium />`.
 */
export const dataSourceFeature: SchedulerDataSourceFeature = {
  store: dataSourceStoreFeature,
};
