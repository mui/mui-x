'use client';
import * as React from 'react';
import { useId } from '@base-ui/utils/useId';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { styled } from '@mui/material/styles';
import { useCalendarGridCellKeyboard } from '@mui/x-scheduler-internals/internals';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import { useEventCalendarStyledContext } from '../../event-calendar/EventCalendarStyledContext';
import { getCellFocusBackground } from '../utils/tokens';
import {
  getAgendaDayFallbacks,
  isFocusOnDocument,
  resolveAgendaDayFallback,
} from '../utils/focus-utils';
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
 * The keyboard behavior of a cell of the agenda, the only cell of its row: see
 * `useCalendarGridCellKeyboard`. When the cell unmounts while focused (its day goes away with its
 * last event, or the days without events stop being shown), focus moves to the nearest day.
 */
function useAgendaCellKeyboard(rowIndex: number) {
  const cellRef = React.useRef<HTMLDivElement>(null);

  const keyboardProps = useCalendarGridCellKeyboard({
    rowType: 'day-grid',
    rowIndex,
    columnIndex: 0,
    // The day header is a row header, not a cell the keyboard moves to.
    columnCount: 1,
    cellRef,
  });

  // A layout cleanup runs before React detaches the cell, so the other days are still in place.
  useIsoLayoutEffect(() => {
    const cell = cellRef.current;
    if (cell == null) {
      return undefined;
    }
    return () => {
      const ownerDocument = cell.ownerDocument;
      if (!contains(cell, activeElement(ownerDocument))) {
        return;
      }
      const fallbacks = getAgendaDayFallbacks(cell);
      queueMicrotask(() => {
        // Focus moved somewhere else in the meantime, for example to the days of another page.
        if (isFocusOnDocument(ownerDocument)) {
          resolveAgendaDayFallback(fallbacks)?.focus({ preventScroll: true });
        }
      });
    };
  }, []);

  return { cellRef, keyboardProps };
}

/**
 * The cell of a day of the agenda, the one the keyboard moves to: like a cell of the month view,
 * Enter or F2 moves into its events.
 * The events are rendered by the parent, which does not read the grid, so moving between the days
 * does not render them again.
 */
export function AgendaDayCell(props: AgendaDayCellProps) {
  const { date, eventCount, rowIndex, children } = props;

  const { classes } = useEventCalendarStyledContext();
  const labelId = useId();
  const { cellRef, keyboardProps } = useAgendaCellKeyboard(rowIndex);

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
      <GridCellLabel id={labelId} day={date} eventCount={eventCount} />
      {children}
    </EventsList>
  );
}

interface AgendaDayCellProps {
  /**
   * The day of the cell.
   */
  date: BaseTemporal.PlainDate;
  /**
   * The number of events of the day, for the name of the cell.
   */
  eventCount: number;
  /**
   * The index of the day among the days of the agenda.
   */
  rowIndex: number;
  /**
   * The events of the day.
   */
  children: React.ReactNode;
}

/**
 * The only cell of the agenda when it has no day to display, so the agenda keeps a tab stop, and
 * Page Up and Page Down keep moving to the other days.
 */
export function AgendaEmptyCell(props: { children?: React.ReactNode }) {
  const { cellRef, keyboardProps } = useAgendaCellKeyboard(0);

  return (
    <div ref={cellRef} role="gridcell" aria-colindex={1} aria-colspan={2} {...keyboardProps}>
      {props.children}
    </div>
  );
}

// The grid moves focus between its cells without scrolling, so the agenda brings the cell into view.
function scrollIntoViewOnFocus(event: React.FocusEvent<HTMLDivElement>) {
  if (event.target === event.currentTarget) {
    event.currentTarget.scrollIntoView?.({ block: 'nearest' });
  }
}
