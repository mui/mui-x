'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import type { GridCellCoordinates } from '@mui/x-scheduler-internals/models';
import type { CalendarGrid } from '@mui/x-scheduler-internals/calendar-grid';
import { useEventCalendarStoreContext } from '@mui/x-scheduler-internals/use-event-calendar-store-context';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { isFocusLostWith } from '../utils/focus-utils';

interface PendingFocus {
  /**
   * The cell the navigation started from.
   */
  origin: HTMLElement;
  target: { dayOfMonth: number } | { coordinates: GridCellCoordinates };
}

/**
 * The cell of a day of the displayed month. When that day is hidden (a weekend) or the month is
 * shorter, the next visible day of the month, or the last one.
 */
function getCellOfDayOfMonth(
  rows: BaseTemporal.PlainDate[][],
  month: BaseTemporal.PlainDate,
  dayOfMonth: number,
): GridCellCoordinates | null {
  let cell: GridCellCoordinates | null = null;
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    for (let columnIndex = 0; columnIndex < rows[rowIndex].length; columnIndex += 1) {
      const day = rows[rowIndex][columnIndex];
      if (day.year === month.year && day.month === month.month) {
        cell = { rowType: 'day-grid', rowIndex, columnIndex };
        if (day.day >= dayOfMonth) {
          return cell;
        }
      }
    }
  }
  return cell;
}

/**
 * The same cell, or the last one of the grid when the new dates have fewer days, as an agenda that
 * hides its days without events can.
 */
function getClampedCell(
  rows: BaseTemporal.PlainDate[][],
  coordinates: GridCellCoordinates,
): GridCellCoordinates | null {
  if (coordinates.rowType !== 'day-grid') {
    return coordinates;
  }
  const rowIndex = Math.min(coordinates.rowIndex, rows.length - 1);
  const columnIndex = Math.min(coordinates.columnIndex, (rows[rowIndex]?.length ?? 0) - 1);
  if (rowIndex < 0 || columnIndex < 0) {
    return null;
  }
  return { ...coordinates, rowIndex, columnIndex };
}

/**
 * Page Up and Page Down on a cell of the calendar grid: moves to the previous or the next visible
 * dates and keeps the focus on the same cell, or on the same day of the month in a grid of weeks.
 * @param rows The days of each row of the grid.
 * @param moveByMonth Whether the grid moves by a month, in which case focus follows the day of the month.
 */
export function useCalendarGridPageNavigation(
  rows: BaseTemporal.PlainDate[][],
  moveByMonth: boolean = false,
) {
  const store = useEventCalendarStoreContext();
  const actionsRef = React.useRef<CalendarGrid.Root.Actions>(null);
  const pendingFocusRef = React.useRef<PendingFocus | null>(null);

  const onPageNavigation = useStableCallback(
    (direction: 1 | -1, coordinates: GridCellCoordinates, event: React.KeyboardEvent) => {
      const day =
        moveByMonth && coordinates.rowType === 'day-grid'
          ? rows[coordinates.rowIndex]?.[coordinates.columnIndex]
          : undefined;
      const origin = event.currentTarget as HTMLElement;
      const pendingFocus: PendingFocus = {
        origin,
        target: day ? { dayOfMonth: day.day } : { coordinates },
      };
      pendingFocusRef.current = pendingFocus;
      // Dropped when focus leaves the cell while it is still rendered: the days may never change.
      // Checked in a microtask, as the cell can still be in the document when it blurs on unmount.
      origin.addEventListener(
        'blur',
        () => {
          queueMicrotask(() => {
            if (origin.isConnected && pendingFocusRef.current === pendingFocus) {
              pendingFocusRef.current = null;
            }
          });
        },
        { once: true },
      );

      if (direction === 1) {
        store.goToNextVisibleDate(event);
      } else {
        store.goToPreviousVisibleDate(event);
      }
    },
  );

  // The days can change later (controlled visible date) or never (canceled change).
  useIsoLayoutEffect(() => {
    const pendingFocus = pendingFocusRef.current;
    pendingFocusRef.current = null;
    // The focus moved somewhere else in the meantime.
    if (pendingFocus == null || !isFocusLostWith(pendingFocus.origin)) {
      return;
    }
    const { target } = pendingFocus;
    if ('coordinates' in target) {
      const cell = getClampedCell(rows, target.coordinates);
      if (cell != null) {
        actionsRef.current?.focusCell(cell);
      }
      return;
    }

    const cell = getCellOfDayOfMonth(
      rows,
      schedulerOtherSelectors.visiblePlainDate(store.state),
      target.dayOfMonth,
    );
    if (cell != null) {
      actionsRef.current?.focusCell(cell);
    }
  }, [rows, store]);

  return { actionsRef, onPageNavigation };
}
