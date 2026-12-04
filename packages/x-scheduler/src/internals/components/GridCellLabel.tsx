'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { formatWeekdayMonthAndDayOfMonth } from '@mui/x-scheduler-internals/internals';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { useEventCalendarStoreContext } from '@mui/x-scheduler-internals/use-event-calendar-store-context';
import { useEventCalendarStyledContext } from '../../event-calendar/EventCalendarStyledContext';

/**
 * The hidden element that names a cell of the calendar grid after its day and its number of events.
 * The cell references it with `aria-labelledby`.
 */
export function GridCellLabel(props: GridCellLabelProps) {
  const { id, day, eventCount } = props;

  const store = useEventCalendarStoreContext();
  const { localeText } = useEventCalendarStyledContext();
  const isLoading = useStore(store, schedulerOtherSelectors.isLoading);
  const locale = useStore(store, schedulerOtherSelectors.dateLocale);
  const dateLabel = formatWeekdayMonthAndDayOfMonth(locale, day);

  return (
    <span
      id={id}
      // The events are unknown while loading.
      aria-label={isLoading ? dateLabel : localeText.gridCellAriaLabel(dateLabel, eventCount)}
      hidden
    />
  );
}

interface GridCellLabelProps {
  id: string | undefined;
  day: BaseTemporal.PlainDate;
  eventCount: number;
}
