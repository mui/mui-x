import type { EventCalendarState } from '@mui/x-scheduler-internals/use-event-calendar';
import { getPlainDateRangeMs } from '@mui/x-scheduler-internals/internals';
import type {
  EventCalendarFetchRange,
  EventCalendarViewDefinition,
} from '@mui/x-scheduler-internals/models';
import {
  SchedulerLazyLoadingPlugin,
  getDateRangeKey,
} from '../../internals/plugins/SchedulerLazyLoadingPlugin';
import type { DateRange } from '../../internals/plugins/SchedulerLazyLoadingPlugin';
import type {
  EventCalendarPremiumState,
  EventCalendarPremiumParameters,
} from '../EventCalendarPremiumStore.types';
import type { EventCalendarPremiumStore } from '../EventCalendarPremiumStore';

export class EventCalendarPremiumLazyLoadingPlugin<
  TEvent extends object,
> extends SchedulerLazyLoadingPlugin<
  TEvent,
  EventCalendarPremiumState,
  EventCalendarPremiumParameters<TEvent, any>
> {
  constructor(store: EventCalendarPremiumStore<TEvent, any>) {
    super(store);

    this.disposables.defer(
      store.registerStoreEffect(
        (state) => {
          const range = getRangeToFetch(state);
          if (range === null) {
            return null;
          }

          return getDateRangeKey(range);
        },

        (previousKey, nextKey) => {
          // `null` means no view is registered or it has no range to fetch.
          if (previousKey === nextKey || nextKey === null || !store.parameters.dataSource) {
            return;
          }

          this.scheduleFetch(() => getRangeToFetch(store.state), previousKey === null);
        },
      ),
    );
  }

  protected getVisibleRange() {
    return getRangeToFetch(this.store.state);
  }

  private isInitialViewPrepared = false;

  /**
   * Shows what the source already holds for the first view. Only once: later views render while
   * other components listen to the store.
   */
  public prepareInitialView(definition: EventCalendarViewDefinition) {
    if (this.isInitialViewPrepared) {
      return;
    }
    this.isInitialViewPrepared = true;
    if (this.store.parameters.dataSource?.getInitialEvents) {
      const range = getRangeToFetch({ ...this.store.state, viewDefinition: definition });
      if (range !== null) {
        this.showInitialEvents(range);
      }
    }
  }
}

/**
 * Returns the range to fetch for the registered view, spanning whole days of the display timezone,
 * or `null` when there is nothing to fetch.
 */
function getRangeToFetch(state: EventCalendarPremiumState): DateRange | null {
  const { viewDefinition, displayTimezone } = state;
  if (!viewDefinition) {
    return null;
  }

  const calendarState = state as EventCalendarState;
  let range: EventCalendarFetchRange;
  if (viewDefinition.fetchRangeSelector) {
    range = viewDefinition.fetchRangeSelector(calendarState);
  } else {
    const days = viewDefinition.visibleDaysSelector(calendarState);
    if (days.length === 0) {
      return null;
    }
    range = { start: days[0], end: days[days.length - 1] };
  }
  return getPlainDateRangeMs(range.start, range.end, displayTimezone);
}
