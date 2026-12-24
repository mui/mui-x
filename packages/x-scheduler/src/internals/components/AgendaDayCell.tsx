'use client';
import * as React from 'react';
import { useId } from '@base-ui/utils/useId';
import { useStore } from '@base-ui/utils/store';
import { styled } from '@mui/material/styles';
import type { SchedulerEventOccurrence } from '@mui/x-scheduler-internals/models';
import {
  getCalendarGridItemProps,
  useCalendarGridCellKeyboard,
} from '@mui/x-scheduler-internals/internals';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { useEventCalendarStoreContext } from '@mui/x-scheduler-internals/use-event-calendar-store-context';
import { useEventCalendarStyledContext } from '../../event-calendar/EventCalendarStyledContext';
import { getCellFocusBackground } from '../utils/tokens';
import { EventItem } from './event/event-item/EventItem';
import { EventSkeleton } from './event-skeleton';
import { EventContextMenuTrigger } from './event-context-menu';
import { GridCellLabel } from './GridCellLabel';

const EventsList = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewEventsList',
})(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  padding: theme.spacing(1),
  margin: 0,
  flexGrow: 1,
  '&:focus-visible': {
    outline: 'none',
    backgroundColor: getCellFocusBackground(theme),
  },
}));

/**
 * The cell of a day of the agenda, the one the keyboard moves to: like a cell of the month view,
 * Enter or F2 moves into its events.
 */
export function AgendaDayCell(props: AgendaDayCellProps) {
  const { date, occurrences, rowIndex } = props;

  const store = useEventCalendarStoreContext();
  const { classes } = useEventCalendarStyledContext();
  const isLoading = useStore(store, schedulerOtherSelectors.isLoading);

  const cellRef = React.useRef<HTMLDivElement>(null);
  const labelId = useId();

  const keyboardProps = useCalendarGridCellKeyboard({
    rowType: 'day-grid',
    rowIndex,
    columnIndex: 0,
    // The day header is a row header, not a cell the keyboard moves to.
    columnCount: 1,
    cellRef,
  });

  return (
    <EventsList
      ref={cellRef}
      className={classes.agendaViewEventsList}
      role="gridcell"
      aria-colindex={2}
      aria-labelledby={labelId}
      onFocus={scrollIntoViewOnFocus}
      {...keyboardProps}
    >
      <GridCellLabel id={labelId} day={date} eventCount={occurrences.length} />
      {isLoading && (
        <div className={classes.agendaViewEventListItem}>
          <EventSkeleton data-variant="agenda" />
        </div>
      )}
      {!isLoading &&
        occurrences.map((occurrence) => (
          <div key={occurrence.key} className={classes.agendaViewEventListItem}>
            <EventContextMenuTrigger occurrence={occurrence}>
              <EventItem
                {...getCalendarGridItemProps(occurrence.key)}
                occurrence={occurrence}
                date={date}
                variant="regular"
              />
            </EventContextMenuTrigger>
          </div>
        ))}
    </EventsList>
  );
}

interface AgendaDayCellProps {
  /**
   * The day of the cell.
   */
  date: BaseTemporal.PlainDate;
  /**
   * The events of the day, sorted.
   */
  occurrences: SchedulerEventOccurrence[];
  /**
   * The index of the day among the days of the agenda.
   */
  rowIndex: number;
}

// The grid moves focus between its cells without scrolling, so the agenda brings the cell into view.
function scrollIntoViewOnFocus(event: React.FocusEvent<HTMLDivElement>) {
  if (event.target === event.currentTarget) {
    event.currentTarget.scrollIntoView?.({ block: 'nearest' });
  }
}
