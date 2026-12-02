'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import visuallyHidden from '@mui/utils/visuallyHidden';
import {
  formatFullDate,
  formatMonthAndYear,
  formatMonthDayOfMonthAndYearRange,
} from '@mui/x-scheduler-internals/internals';
import type { EventCalendarState } from '@mui/x-scheduler-internals/use-event-calendar';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { eventCalendarViewSelectors } from '@mui/x-scheduler-internals/event-calendar-selectors';
import { useEventCalendarStoreContext } from '@mui/x-scheduler-internals/use-event-calendar-store-context';
import { useEventCalendarStyledContext } from '../../event-calendar/EventCalendarStyledContext';

const visibleDaysSelector = (state: EventCalendarState) =>
  state.viewDefinition?.visibleDaysSelector(state);

/**
 * Announces the view and the dates it displays to screen readers when they change.
 */
export function VisibleRangeAnnouncer() {
  const store = useEventCalendarStoreContext();
  const { localeText } = useEventCalendarStyledContext();

  const view = useStore(store, eventCalendarViewSelectors.view);
  const visiblePlainDate = useStore(store, schedulerOtherSelectors.visiblePlainDate);
  const locale = useStore(store, schedulerOtherSelectors.dateLocale);
  const days = useStore(store, visibleDaysSelector);

  let range: string | null = null;
  if (view === 'month') {
    // The grid also displays days of the months around it.
    range = formatMonthAndYear(locale, visiblePlainDate);
  } else if (days != null && days.length === 1) {
    range = formatFullDate(locale, days[0]);
  } else if (days != null && days.length > 1) {
    range = formatMonthDayOfMonthAndYearRange(locale, days[0], days[days.length - 1]);
  }
  const text = range == null ? null : localeText.visibleRangeAnnouncement(localeText[view], range);

  // Empty until the first change: the initial view is not announced.
  const [announcement, setAnnouncement] = React.useState('');
  const previousTextRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (text == null) {
      return;
    }
    if (previousTextRef.current != null && previousTextRef.current !== text) {
      setAnnouncement(text);
    }
    previousTextRef.current = text;
  }, [text]);

  return (
    <div role="status" style={visuallyHidden}>
      {announcement}
    </div>
  );
}
