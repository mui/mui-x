'use client';
import type * as React from 'react';
import {
  schedulerDayEventMoveKind,
  schedulerDayEventResizeKind,
  schedulerTimeEventMoveKind,
  schedulerExternalEventKind,
} from '../../internals/utils/schedulerDrag';
import type { SchedulerEvent } from '../../models';
import type { BaseTemporal } from '../../internals/utils/base-temporal';
import { getDayNumber } from '../../internals/utils/plain-date-utils/plainDate';
import { getLastInstant } from '../../internals/utils/event-utils';
import {
  addDaysOnWallClock,
  getEndOfDayMs,
  moveTimestampToPlainDate,
  toEpochMs,
  toLocalDayNumber,
} from '../../internals/utils/plain-date-utils/timeZone';
import { SchedulerDropTarget } from '../../internals/utils/SchedulerDropTarget';

const acceptedKinds = [
  schedulerDayEventMoveKind,
  schedulerDayEventResizeKind,
  schedulerTimeEventMoveKind,
  schedulerExternalEventKind,
];

export function DayCellDropTarget(props: DayCellDropTarget.Props) {
  const { value, addPropertiesToDroppedEvent, render } = props;

  // Feature hooks
  const getEventDropDates: SchedulerDropTarget.GetEventDropDates = ({ source, timezone }) => {
    // The first instant of the day of the cell in the display timezone.
    const dayStart = toEpochMs(value, timezone);

    // Move an external event into the Day Grid
    if (schedulerExternalEventKind.matches(source)) {
      return { start: dayStart };
    }

    // Days are compared as plain dates, and each date moves on the wall clock of the display
    // timezone.
    // Move a Day Grid Event within the Day Grid
    if (schedulerDayEventMoveKind.matches(source)) {
      const data = source.dragData;
      if (!data) {
        return undefined;
      }
      // The day under the grab point.
      const dayCount = getDayNumber(value) - getDayNumber(data.draggedDay);
      return {
        start: addDaysOnWallClock(data.start, dayCount, timezone),
        end: addDaysOnWallClock(data.end, dayCount, timezone),
      };
    }

    // Move a Time Grid Event into the Day Grid: it covers the day of the cell.
    if (schedulerTimeEventMoveKind.matches(source)) {
      if (!source.dragData) {
        return undefined;
      }
      return { start: dayStart, end: toEpochMs(value.add({ days: 1 }), timezone) };
    }

    // Resize a Day Grid Event
    if (schedulerDayEventResizeKind.matches(source)) {
      const data = source.dragData;
      if (!data) {
        return undefined;
      }
      const { allDay } = data.originalOccurrence;
      if (data.side === 'start') {
        const order =
          getDayNumber(value) - toLocalDayNumber(getLastInstant(data.end, allDay), timezone);
        if (order > 0) {
          return undefined;
        }

        // An all-day occurrence starts on the day; a timed one keeps its time of day, unless
        // it moves to the day of the end.
        let newStart = dayStart;
        if (!allDay && order !== 0) {
          newStart = moveTimestampToPlainDate(data.start, value, timezone);
        }
        return { start: newStart, end: data.end };
      }

      if (data.side === 'end') {
        const order = getDayNumber(value) - toLocalDayNumber(data.start, timezone);
        if (order < 0) {
          return undefined;
        }

        // An all-day occurrence ends at the start of the day after; a timed one keeps its time
        // of day, unless it moves to the day of the start.
        let newEnd: number;
        if (allDay) {
          newEnd = toEpochMs(value.add({ days: 1 }), timezone);
        } else if (order === 0) {
          newEnd = getEndOfDayMs(dayStart, timezone);
        } else {
          newEnd = moveTimestampToPlainDate(data.end, value, timezone);
        }
        return { start: data.start, end: newEnd };
      }
    }

    return undefined;
  };

  return (
    <SchedulerDropTarget
      surfaceType="day-grid"
      getEventDropDates={getEventDropDates}
      accept={acceptedKinds}
      addPropertiesToDroppedEvent={addPropertiesToDroppedEvent}
      render={render}
    />
  );
}

export namespace DayCellDropTarget {
  export interface Props extends Parameters {
    render: React.ReactElement;
  }

  export interface Parameters {
    /**
     * The day of the cell, read in the display timezone.
     */
    value: BaseTemporal.PlainDate;
    /**
     * Add properties to the event dropped in the cell before storing it in the store.
     */
    addPropertiesToDroppedEvent?: () => Partial<SchedulerEvent>;
  }
}
