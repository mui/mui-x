import type { EventCalendarPremiumStore } from '../../use-event-calendar-premium/EventCalendarPremiumStore';
import { EventCalendarPremiumLazyLoadingPlugin } from '../../use-event-calendar-premium/plugins/EventCalendarPremiumLazyLoadingPlugin';
import type { EventTimelinePremiumStore } from '../../use-event-timeline-premium/EventTimelinePremiumStore';
import { EventTimelinePremiumLazyLoadingPlugin } from '../../use-event-timeline-premium/plugins/EventTimelinePremiumLazyLoadingPlugin';

/**
 * Loads the events from the `dataSource`, and saves the changes in it.
 * @internal
 */
export interface SchedulerDataSourceStoreFeature {
  createCalendarPlugin<TEvent extends object>(
    store: EventCalendarPremiumStore<TEvent, any>,
  ): EventCalendarPremiumLazyLoadingPlugin<TEvent>;
  createTimelinePlugin<TEvent extends object>(
    store: EventTimelinePremiumStore<TEvent, any>,
  ): EventTimelinePremiumLazyLoadingPlugin<TEvent>;
}

/**
 * Enables the `dataSource` in the calendar and timeline stores.
 * @internal
 */
export const dataSourceStoreFeature: SchedulerDataSourceStoreFeature = {
  createCalendarPlugin: (store) => new EventCalendarPremiumLazyLoadingPlugin(store),
  createTimelinePlugin: (store) => new EventTimelinePremiumLazyLoadingPlugin(store),
};
