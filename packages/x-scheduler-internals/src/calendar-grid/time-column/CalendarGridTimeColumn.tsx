'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useRenderElement } from '@base-ui/react/internals/useRenderElement';
import type { BaseUIComponentProps } from '@base-ui/react/internals/types';
import { useCompositeListItem } from '@base-ui/react/internals/composite';
import { useEventCalendarStoreContext } from '../../use-event-calendar-store-context';
import type { SchedulerEvent, SchedulerEventCreationConfig } from '../../models';
import { schedulerNowSelectors, schedulerOtherSelectors } from '../../scheduler-selectors';
import { EVENT_CREATION_PRECISION_MINUTE } from '../../constants';
import {
  floorToWallClockMinutes,
  toEpochMs,
} from '../../internals/utils/plain-date-utils/timeZone';
import { addDuration, getDurationDays } from '../../internals/utils/duration-utils';
import { FULL_DAY_MINUTES, getPlainDateTimelineAxis } from '../../internals/utils/timeline-axis';
import type { BaseTemporal } from '../../internals/utils/base-temporal';
import { getDayNumber } from '../../internals/utils/plain-date-utils/plainDate';
import { useEventCreation } from '../../internals/utils/useEventCreation';
import type { GetCreationPlaceholderParams } from '../../internals/utils/useEventCreation';
import { useKeyboardEventCreation } from '../../internals/utils/useKeyboardEventCreation';
import { useEventCreationContextMenu } from '../../internals/utils/useEventCreationContextMenu';
import { useCalendarGridCellKeyboard } from '../../internals/utils/useCalendarGridCellKeyboard';
import { getCalendarGridHeaderCellId } from '../../internals/utils/accessibility-utils';
import { useCalendarGridRootContext } from '../root/CalendarGridRootContext';
import { CalendarGridTimeColumnContext } from './CalendarGridTimeColumnContext';
import { useTimeDropTarget } from './useTimeDropTarget';

export const CalendarGridTimeColumn = React.forwardRef(function CalendarGridTimeColumn(
  componentProps: CalendarGridTimeColumn.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    // Rendering props
    className,
    render,
    style,
    // Internal props
    value,
    dayStartMinute = 0,
    dayEndMinute = FULL_DAY_MINUTES,
    addPropertiesToDroppedEvent,
    includeColumnHeaderInLabel = true,
    // Props forwarded to the DOM element
    ...elementProps
  } = componentProps;

  const store = useEventCalendarStoreContext();
  const { id: rootId } = useCalendarGridRootContext();
  const isCurrentDay = useStore(store, schedulerNowSelectors.nowDayNumber) === getDayNumber(value);
  const displayTimezone = useStore(store, schedulerOtherSelectors.displayTimezone);
  const { ref: listItemRef, index } = useCompositeListItem();

  const cellRef = React.useRef<HTMLDivElement>(null);

  const axis = React.useMemo(
    () => getPlainDateTimelineAxis(value, { dayStartMinute, dayEndMinute }, displayTimezone),
    [value, displayTimezone, dayStartMinute, dayEndMinute],
  );
  const { start, end } = axis;

  const {
    getCursorPositionInElementMs,
    getTimestampAtPointer,
    ref: dropTargetRef,
  } = useTimeDropTarget({ axis, addPropertiesToDroppedEvent });

  // A duration in days or weeks creates an all-day event of whole days, like a day cell.
  const getAllDayPlaceholderFields = (
    creationConfig: SchedulerEventCreationConfig,
    timezone: string,
  ) => {
    const days = getDurationDays(creationConfig.duration, creationConfig.durationUnit);
    if (days === null) {
      return null;
    }
    return {
      surfaceType: 'day-grid' as const,
      start: toEpochMs(value, timezone),
      end: toEpochMs(value.add({ days }), timezone),
      resourceId: null,
    };
  };

  const getPointerPlaceholderFields = ({
    event,
    creationConfig,
    timezone,
  }: GetCreationPlaceholderParams) => {
    const allDayFields = getAllDayPlaceholderFields(creationConfig, timezone);
    if (allDayFields !== null) {
      return allDayFields;
    }
    const offsetMs = getCursorPositionInElementMs({
      input: { clientY: event.clientY },
      elementRef: dropTargetRef,
    });
    const startTimestamp = floorToWallClockMinutes(
      start + offsetMs,
      EVENT_CREATION_PRECISION_MINUTE,
      timezone,
    );
    return {
      surfaceType: 'time-grid' as const,
      start: startTimestamp,
      end: addDuration(
        startTimestamp,
        creationConfig.duration,
        creationConfig.durationUnit,
        timezone,
      ),
      resourceId: null,
    };
  };

  const eventCreationProps = useEventCreation(getPointerPlaceholderFields);

  const triggerKeyboardCreation = useKeyboardEventCreation(({ creationConfig, timezone }) => {
    const allDayFields = getAllDayPlaceholderFields(creationConfig, timezone);
    if (allDayFields !== null) {
      return allDayFields;
    }
    const noon = toEpochMs(value.toPlainDateTime({ hour: 12 }), timezone);
    // Keep the default creation anchor inside the visible window when the view limits its hour range.
    const anchor = noon < start || noon >= end ? start : noon;
    return {
      surfaceType: 'time-grid' as const,
      start: anchor,
      end: addDuration(anchor, creationConfig.duration, creationConfig.durationUnit, timezone),
      resourceId: null,
    };
  });

  const contextMenuProps = useEventCreationContextMenu(
    getPointerPlaceholderFields,
    triggerKeyboardCreation,
  );

  const keyboardProps = useCalendarGridCellKeyboard({
    rowType: 'time-grid',
    rowIndex: 0,
    columnIndex: index,
    cellRef,
    createEvent: triggerKeyboardCreation,
  });

  const state: CalendarGridTimeColumn.State = React.useMemo(
    () => ({
      current: isCurrentDay,
    }),
    [isCurrentDay],
  );

  const contextValue: CalendarGridTimeColumnContext = React.useMemo(
    () => ({
      plainDate: value,
      axis,
      getCursorPositionInElementMs,
      getTimestampAtPointer,
    }),
    [value, axis, getCursorPositionInElementMs, getTimestampAtPointer],
  );

  // Associate this column with its column header.
  // Any additional aria-labelledby passed by the styled layer is appended.
  const { 'aria-labelledby': elementAriaLabelledBy, ...restElementProps } = elementProps;
  const columnHeaderId = includeColumnHeaderInLabel
    ? getCalendarGridHeaderCellId(rootId, index)
    : undefined;
  const ariaLabelledBy = [columnHeaderId, elementAriaLabelledBy].filter(Boolean).join(' ');

  const element = useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, dropTargetRef, listItemRef, cellRef],
    props: [
      { role: 'gridcell', 'aria-labelledby': ariaLabelledBy, 'aria-colindex': index + 1 },
      keyboardProps,
      eventCreationProps,
      contextMenuProps,
      restElementProps,
    ],
  });

  return (
    <CalendarGridTimeColumnContext.Provider value={contextValue}>
      {element}
    </CalendarGridTimeColumnContext.Provider>
  );
});

export namespace CalendarGridTimeColumn {
  export interface State {
    /**
     * Whether the column represents the current day.
     */
    current: boolean;
  }

  export interface Props extends BaseUIComponentProps<'div', State> {
    /**
     * Whether to include the column header in the column's accessible name.
     * @default true
     */
    includeColumnHeaderInLabel?: boolean;
    /**
     * The date of the column, in the display timezone.
     * Keep its identity stable: the column rebuilds its axis and its context when it changes.
     */
    value: BaseTemporal.PlainDate;
    /**
     * First displayed minute of the day, as an offset from midnight.
     * Derived from the view's whole-hour window so it stays aligned with the
     * grid rows even on DST-transition days.
     * @default 0
     */
    dayStartMinute?: number;
    /**
     * End of the displayed window of the day, as an exclusive offset from midnight (1440 for the full day).
     * Derived from the view's whole-hour window so it stays aligned with the
     * grid rows even on DST-transition days.
     * @default 1440
     */
    dayEndMinute?: number;
    /**
     * Add properties to the event dropped in the column before storing it in the store.
     */
    addPropertiesToDroppedEvent?: () => Partial<SchedulerEvent>;
  }
}
