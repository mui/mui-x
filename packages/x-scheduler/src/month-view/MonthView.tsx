'use client';
import * as React from 'react';
import { styled } from '@mui/material/styles';
import { createSelectorMemoized, useStore } from '@base-ui/utils/store';
import { useResizeObserver } from '@mui/x-internals/useResizeObserver';
import type { EventCalendarViewDefinition, GridRowType } from '@mui/x-scheduler-internals/models';
import { getDayListFromPlainDates } from '@mui/x-scheduler-internals/get-day-list';
import {
  formatMonthAndYear,
  formatWeekdayShort,
  getDayNumber,
  getPlainDateWeekStart,
  getStartOfMonthDayNumber,
  plainDateFromDayNumber,
} from '@mui/x-scheduler-internals/internals';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import { useEventCalendarView } from '@mui/x-scheduler-internals/use-event-calendar-view';
import { useEventCalendarStoreContext } from '@mui/x-scheduler-internals/use-event-calendar-store-context';
import type { EventCalendarState as State } from '@mui/x-scheduler-internals/use-event-calendar';
import { eventCalendarPreferenceSelectors } from '@mui/x-scheduler-internals/event-calendar-selectors';
import { CalendarGrid } from '@mui/x-scheduler-internals/calendar-grid';
import { useEventOccurrencesGroupedByDay } from '@mui/x-scheduler-internals/use-event-occurrences-grouped-by-day';
import {
  schedulerNowSelectors,
  schedulerOtherSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import clsx from 'clsx';
import type { MonthViewProps } from './MonthView.types';
import MonthViewWeekRow from './month-view-row/MonthViewWeekRow';
import { MoreEventsPopoverProvider } from '../internals/components/more-events-popover';
import { useEventCalendarStyledContext } from '../event-calendar/EventCalendarStyledContext';
import { getDefaultFocusedCell, getSiblingMonthStart } from '../internals/utils/date-utils';
import { useCalendarGridPageNavigation } from '../internals/hooks/useCalendarGridPageNavigation';

const FIXED_CELL_WIDTH = 28;

const MonthViewRoot = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'MonthView',
})(({ theme }) => ({
  boxSizing: 'border-box',
  width: '100%',
  height: '100%',
  borderRadius: theme.shape.borderRadius,
  border: `1px solid ${(theme.vars || theme).palette.divider}`,
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
  maxHeight: '100%',
  overflowY: 'auto',
}));

const MonthViewGrid = styled(CalendarGrid.Root, {
  name: 'MuiEventCalendar',
  slot: 'MonthViewGrid',
})({
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  minHeight: 0,
});

interface MonthViewRowGridProps {
  showWeekNumber?: boolean;
}

const MonthViewHeader = styled(CalendarGrid.HeaderRow, {
  name: 'MuiEventCalendar',
  slot: 'MonthViewHeader',
})<{ ownerState: MonthViewRowGridProps }>(({ theme, ownerState }) => ({
  display: 'grid',
  gridTemplateColumns: ownerState.showWeekNumber
    ? `${FIXED_CELL_WIDTH}px repeat(auto-fit, minmax(0, 1fr))`
    : 'repeat(auto-fit, minmax(0, 1fr))',
  borderBlockEnd: `1px solid ${(theme.vars || theme).palette.divider}`,
}));

const MonthViewHeaderCell = styled(CalendarGrid.HeaderCell, {
  name: 'MuiEventCalendar',
  slot: 'MonthViewHeaderCell',
})(({ theme }) => ({
  padding: theme.spacing(1),
  textAlign: 'center',
  fontSize: theme.typography.body2.fontSize,
  lineHeight: '18px',
  '&:not(:first-of-type)': {
    borderInlineStart: `1px solid ${(theme.vars || theme).palette.divider}`,
  },
  '&:focus-visible': {
    outline: 'none',
    borderRadius: theme.shape.borderRadius,
    boxShadow: `inset 0 0 0 2px ${(theme.vars || theme).palette.primary.main}`,
  },
}));

const MonthViewWeekHeaderCell = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'MonthViewWeekHeaderCell',
})(({ theme }) => ({
  padding: theme.spacing(1, 0),
  textAlign: 'center',
  fontSize: theme.typography.caption.fontSize,
  lineHeight: '18px',
  color: (theme.vars || theme).palette.text.secondary,
  fontStyle: 'italic',
}));

const MonthViewBody = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'MonthViewBody',
})({
  flex: 1,
  display: 'grid',
  gridAutoRows: 'minmax(0, 1fr)',
  position: 'relative',
  flexGrow: 1,
  overflow: 'hidden',
});

const MONTH_VIEW_ROW_TYPES: GridRowType[] = ['header', 'day-grid'];

const CELL_PADDING = 5; // theme.spacing(0.5) * 2
const DAY_NUMBER_HEADER_HEIGHT = 22; // event height (18px) + gap (4px)
const EVENT_HEIGHT = 18;
const EVENT_GAP = 4; // theme.spacing(0.5) = 4px

const MONTH_VIEW_DEFINITION: EventCalendarViewDefinition = {
  siblingVisibleDateGetter: ({ state, delta }) => getSiblingMonthStart(state, delta),
  visibleDaysSelector: createSelectorMemoized(
    // The day number of the first day of the month, so a move inside the month keeps the days.
    (state: State) => {
      const visiblePlainDate = schedulerOtherSelectors.visiblePlainDate(state);
      return getStartOfMonthDayNumber(getDayNumber(visiblePlainDate));
    },
    schedulerOtherSelectors.displayTimezone,
    eventCalendarPreferenceSelectors.hiddenWeekdays,
    eventCalendarPreferenceSelectors.weekStartsOn,
    (firstDayNumber, timezone, hiddenWeekdays, weekStartsOn) => {
      const firstOfMonth = plainDateFromDayNumber(firstDayNumber);
      const lastOfMonth = firstOfMonth.with({ day: firstOfMonth.daysInMonth });
      return getDayListFromPlainDates({
        firstPlainDate: getPlainDateWeekStart(firstOfMonth, weekStartsOn),
        lastPlainDate: getPlainDateWeekStart(lastOfMonth, weekStartsOn).add({ days: 6 }),
        timezone,
        excludedWeekdays: hiddenWeekdays,
      });
    },
  ),
};

/**
 * A Month View to use inside the Event Calendar.
 */
export const MonthView = React.memo(
  React.forwardRef(function MonthView(
    props: MonthViewProps,
    forwardedRef: React.ForwardedRef<HTMLDivElement>,
  ) {
    // Context hooks
    const { classes, localeText } = useEventCalendarStyledContext();
    const store = useEventCalendarStoreContext();

    // Ref hooks
    const cellRef = React.useRef<HTMLDivElement>(null);

    // Selector hooks
    const showWeekNumber = useStore(store, eventCalendarPreferenceSelectors.showWeekNumber);
    const hiddenWeekdays = useStore(store, eventCalendarPreferenceSelectors.hiddenWeekdays);
    const locale = useStore(store, schedulerOtherSelectors.dateLocale);
    const nowDayNumber = useStore(store, schedulerNowSelectors.nowDayNumber);
    const visiblePlainDate = useStore(store, schedulerOtherSelectors.visiblePlainDate);

    // State hooks
    const [maxEvents, setMaxEvents] = React.useState<number>(2);

    // Feature hooks
    const { days } = useEventCalendarView(MONTH_VIEW_DEFINITION);

    const weeks = React.useMemo(() => {
      const chunkSize = 7 - hiddenWeekdays.length;
      const result: BaseTemporal.PlainDate[][] = [];
      for (let i = 0; i < days.length; i += chunkSize) {
        result.push(days.slice(i, i + chunkSize));
      }
      return result;
    }, [days, hiddenWeekdays]);

    const monthViewRowsPerType = React.useMemo(
      () => ({ 'day-grid': weeks.length }) as const,
      [weeks.length],
    );

    // Today, else the first visible day of the visible month (the 1st can be a hidden weekday).
    const startOfMonthDayNumber = getDayNumber(visiblePlainDate.with({ day: 1 }));
    const defaultFocusedCell = React.useMemo(() => {
      const firstDayOfMonth = weeks
        .flat()
        .find((day) => getDayNumber(day) >= startOfMonthDayNumber);
      return getDefaultFocusedCell(weeks, 'day-grid', [
        nowDayNumber,
        ...(firstDayOfMonth ? [getDayNumber(firstDayOfMonth)] : []),
      ]);
    }, [weeks, nowDayNumber, startOfMonthDayNumber]);

    // The tab stop is kept until other days are displayed.
    const lastWeek = weeks[weeks.length - 1];
    const tabStopResetKey = `${getDayNumber(weeks[0][0])}-${getDayNumber(lastWeek[lastWeek.length - 1])}`;

    const pageNavigation = useCalendarGridPageNavigation(weeks, true);

    const occurrencesMap = useEventOccurrencesGroupedByDay({ days });

    useResizeObserver(
      cellRef,
      () => {
        const cellHeight = cellRef.current!.clientHeight;
        const eventContainerHeight = cellHeight - CELL_PADDING - DAY_NUMBER_HEADER_HEIGHT;
        const maxEventsCount = Math.floor(eventContainerHeight / (EVENT_HEIGHT + EVENT_GAP));
        setMaxEvents(Math.max(1, maxEventsCount));
      },
      true,
    );

    return (
      <MonthViewRoot
        {...props}
        ref={forwardedRef}
        className={clsx(props.className, classes.monthView)}
      >
        <MoreEventsPopoverProvider>
          <MonthViewGrid
            className={classes.monthViewGrid}
            aria-label={localeText.calendarGridAriaLabel(
              formatMonthAndYear(locale, visiblePlainDate),
            )}
            rowTypes={MONTH_VIEW_ROW_TYPES}
            rowsPerType={monthViewRowsPerType}
            defaultFocusedCell={defaultFocusedCell}
            tabStopResetKey={tabStopResetKey}
            actionsRef={pageNavigation.actionsRef}
            onPageNavigation={pageNavigation.onPageNavigation}
            aria-rowcount={1 + weeks.length}
            aria-colcount={weeks[0].length}
          >
            <MonthViewHeader
              className={classes.monthViewHeader}
              aria-label={localeText.gridHeaderRowLabel}
              ownerState={{ showWeekNumber }}
              aria-rowindex={1}
            >
              {showWeekNumber && (
                <MonthViewWeekHeaderCell
                  className={classes.monthViewWeekHeaderCell}
                  aria-hidden="true"
                >
                  {localeText.weekAbbreviation}
                </MonthViewWeekHeaderCell>
              )}
              {weeks[0].map((weekDay, dayIdx) => (
                <MonthViewHeaderCell
                  className={classes.monthViewHeaderCell}
                  key={weekDay.toString()}
                  date={weekDay}
                  aria-colindex={dayIdx + 1}
                  skipDataCurrent
                >
                  {formatWeekdayShort(locale, weekDay)}
                </MonthViewHeaderCell>
              ))}
            </MonthViewHeader>
            <MonthViewBody className={classes.monthViewBody}>
              {weeks.map((week, weekIdx) => (
                <MonthViewWeekRow
                  key={weekIdx}
                  rowIndex={weekIdx}
                  maxEvents={maxEvents}
                  days={week}
                  occurrencesMap={occurrencesMap}
                  firstDayRef={weekIdx === 0 ? cellRef : undefined}
                />
              ))}
            </MonthViewBody>
          </MonthViewGrid>
        </MoreEventsPopoverProvider>
      </MonthViewRoot>
    );
  }),
);
