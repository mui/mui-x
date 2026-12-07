'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import visuallyHidden from '@mui/utils/visuallyHidden';
import { formatMonthAndYear } from '@mui/x-scheduler-internals/internals';
import type { EventCalendarState } from '@mui/x-scheduler-internals/use-event-calendar';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import {
  eventCalendarAgendaSelectors,
  eventCalendarViewSelectors,
} from '@mui/x-scheduler-internals/event-calendar-selectors';
import { useEventCalendarStoreContext } from '@mui/x-scheduler-internals/use-event-calendar-store-context';
import { formatVisibleDays } from '../utils/date-utils';
import { useEventCalendarStyledContext } from '../../event-calendar/EventCalendarStyledContext';

// The agenda can hide its days without events, which would announce every change of the events.
const visibleDaysSelector = (state: EventCalendarState) =>
  eventCalendarViewSelectors.view(state) === 'agenda'
    ? eventCalendarAgendaSelectors.baseVisibleDays(state)
    : state.viewDefinition?.visibleDaysSelector(state);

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
  } else if (days != null && days.length > 0) {
    range = formatVisibleDays(locale, days);
  }
  const text = range == null ? null : localeText.visibleRangeAnnouncement(localeText[view], range);

  // Empty until the first change: the initial view is not announced.
  const [announcement, setAnnouncement] = React.useState('');
  const previousTextRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (text == null) {
      return undefined;
    }
    const previousText = previousTextRef.current;
    previousTextRef.current = text;
    if (previousText == null || previousText === text) {
      return undefined;
    }
    // Deferred: a menu closing in the same render still hides the page from screen readers.
    const timeout = setTimeout(() => setAnnouncement(text));
    return () => clearTimeout(timeout);
  }, [text]);

  return (
    <div role="status" style={visuallyHidden}>
      {announcement}
    </div>
  );
}
