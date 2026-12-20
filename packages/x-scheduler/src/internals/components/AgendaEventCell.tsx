'use client';
import * as React from 'react';
import type { SchedulerEventOccurrence } from '@mui/x-scheduler-internals/models';
import { useCalendarGridCellKeyboard } from '@mui/x-scheduler-internals/internals';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import { EventItem } from './event/event-item/EventItem';
import { EventContextMenuTrigger } from './event-context-menu';

const NOOP = () => {};

/**
 * An event of the agenda, the only content of its cell: the event itself is the cell the keyboard
 * moves to, with a roving tab stop.
 */
export function AgendaEventCell(props: AgendaEventCellProps) {
  const { occurrence, date, eventIndex } = props;
  const cellRef = React.useRef<HTMLDivElement>(null);

  const { tabIndex, onKeyDown } = useCalendarGridCellKeyboard({
    rowType: 'agenda',
    rowIndex: eventIndex,
    columnIndex: 0,
    columnCount: 1,
    cellRef,
    // Enter and Space open the event.
    onEnter: NOOP,
  });

  return (
    <EventContextMenuTrigger occurrence={occurrence}>
      <EventItem
        ref={cellRef}
        occurrence={occurrence}
        date={date}
        variant="regular"
        tabIndex={tabIndex}
        onKeyDown={onKeyDown}
        onFocus={scrollIntoViewOnFocus}
      />
    </EventContextMenuTrigger>
  );
}

interface AgendaEventCellProps {
  occurrence: SchedulerEventOccurrence;
  /**
   * The day the event is displayed in.
   */
  date: BaseTemporal.PlainDate;
  /**
   * The index of the event among all the events of the agenda.
   */
  eventIndex: number;
}

// The grid moves focus without scrolling, so the agenda brings the focused event into view itself.
function scrollIntoViewOnFocus(event: React.FocusEvent<HTMLElement>) {
  event.currentTarget.scrollIntoView?.({ block: 'nearest' });
}
