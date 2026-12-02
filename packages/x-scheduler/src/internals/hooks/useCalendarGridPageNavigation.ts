'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import { getDayNumber } from '@mui/x-scheduler-internals/internals';
import type { GridCellCoordinates } from '@mui/x-scheduler-internals/models';
import type { CalendarGrid } from '@mui/x-scheduler-internals/calendar-grid';
import { useEventCalendarStoreContext } from '@mui/x-scheduler-internals/use-event-calendar-store-context';

type PendingFocus = { dayNumber: number } | { coordinates: GridCellCoordinates };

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
      const pendingFocus: PendingFocus = day
        ? { dayNumber: getDayNumber(day.add({ months: direction })) }
        : { coordinates };
      pendingFocusRef.current = pendingFocus;

      if (direction === 1) {
        store.goToNextVisibleDate(event);
      } else {
        store.goToPreviousVisibleDate(event);
      }

      // The change can be canceled, in which case the days never change.
      setTimeout(() => {
        if (pendingFocusRef.current === pendingFocus) {
          pendingFocusRef.current = null;
        }
      });
    },
  );

  useIsoLayoutEffect(() => {
    const pendingFocus = pendingFocusRef.current;
    pendingFocusRef.current = null;
    if (pendingFocus == null) {
      return;
    }
    if ('coordinates' in pendingFocus) {
      actionsRef.current?.focusCell(pendingFocus.coordinates);
      return;
    }
    // The day can be hidden (a weekend), in which case focus moves to the next visible one.
    let target: GridCellCoordinates | null = null;
    for (let rowIndex = 0; rowIndex < rows.length && target == null; rowIndex += 1) {
      const columnIndex = rows[rowIndex].findIndex(
        (day) => getDayNumber(day) >= pendingFocus.dayNumber,
      );
      if (columnIndex !== -1) {
        target = { rowType: 'day-grid', rowIndex, columnIndex };
      }
    }
    if (target != null) {
      actionsRef.current?.focusCell(target);
    }
  }, [rows]);

  return { actionsRef, onPageNavigation };
}
