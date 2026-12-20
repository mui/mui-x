'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { styled } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import type {
  EventCalendarViewDefinition,
  GridCellCoordinates,
  GridRowType,
  SchedulerEventOccurrence,
} from '@mui/x-scheduler-internals/models';
import { useEventCalendarView } from '@mui/x-scheduler-internals/use-event-calendar-view';
import { sortEventOccurrences } from '@mui/x-scheduler-internals/sort-event-occurrences';
import {
  eventCalendarAgendaSelectors,
  eventCalendarPreferenceSelectors,
  eventCalendarViewSelectors,
} from '@mui/x-scheduler-internals/event-calendar-selectors';
import { useEventOccurrencesGroupedByDay } from '@mui/x-scheduler-internals/use-event-occurrences-grouped-by-day';
import { useEventCalendarStoreContext } from '@mui/x-scheduler-internals/use-event-calendar-store-context';
import { CalendarGrid } from '@mui/x-scheduler-internals/calendar-grid';
import {
  addToDate,
  formatDayOfMonth,
  formatMonthAndYear,
  formatWeekday,
  formatWeekdayMonthAndDayOfMonth,
  formatWeekNumber,
  getDayNumber,
  getPlainDateKey,
  getStartOfWeekDayNumber,
  getWeekNumber,
} from '@mui/x-scheduler-internals/internals';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import {
  schedulerNowSelectors,
  schedulerOtherSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import clsx from 'clsx';
import type { AgendaViewProps } from './AgendaView.types';
import { AgendaEventCell } from '../internals/components/AgendaEventCell';
import { EventSkeleton } from '../internals/components/event-skeleton';
import { useEventCalendarStyledContext } from '../event-calendar/EventCalendarStyledContext';
import { formatVisibleDays, getSiblingMonthStart } from '../internals/utils/date-utils';

const getAgendaViewRootStyles = ({ theme }: { theme: Theme }) => ({
  boxSizing: 'border-box' as const,
  width: '100%',
  maxHeight: '100%',
  border: `1px solid ${(theme.vars || theme).palette.divider}`,
  borderRadius: theme.shape.borderRadius,
  overflowY: 'auto' as const,
  position: 'relative' as const,
});

// Rendered instead of the grid when there is no day to display, so its status is not in a grid.
const AgendaViewRoot = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'AgendaView',
})(getAgendaViewRootStyles);

const AgendaViewGrid = styled(CalendarGrid.Root, {
  name: 'MuiEventCalendar',
  slot: 'AgendaView',
})(getAgendaViewRootStyles);

// The rows of a day are `display: contents`, so their cells are placed in this grid:
// the day header in the first column, spanning every row, and one event per row in the second.
// The last row takes the space left when the day header is taller than the events.
const AgendaViewRow = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewRow',
})(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: '190px 1fr',
  gridTemplateRows: 'repeat(var(--row-count, 1), auto) 1fr',
  '&:not(:last-child)': {
    borderBottom: `1px solid ${(theme.vars || theme).palette.divider}`,
  },
}));

const DayHeaderCell = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewDayHeaderCell',
})(({ theme }) => ({
  gridColumn: 1,
  gridRow: '1 / -1',
  display: 'flex',
  alignItems: 'flex-start',
  borderInlineEnd: `1px solid ${(theme.vars || theme).palette.divider}`,
  padding: theme.spacing(2),
  gap: theme.spacing(0.5),
  '&[data-current]': {
    backgroundColor: theme.alpha((theme.vars || theme).palette.primary.light, 0.05),
    color: (theme.vars || theme).palette.primary.main,
  },
}));

const DayNumberCell = styled('span', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewDayNumberCell',
})(({ theme }) => ({
  fontSize: 'var(--EventCalendar-fontSize-agendaDayNumber, 1.5rem)',
  fontWeight: theme.typography.fontWeightMedium,
  lineHeight: 1,
  minWidth: '4ch',
  textAlign: 'center',
  color: (theme.vars || theme).palette.text.primary,
  '&[data-current]': {
    color: (theme.vars || theme).palette.primary.main,
  },
}));

const WeekDayCell = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewWeekDayCell',
})(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1),
}));

const AgendaWeekDayNameLabel = styled('span', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewWeekDayNameLabel',
})(({ theme }) => ({
  fontSize: theme.typography.body2.fontSize,
  lineHeight: 1,
  display: '-webkit-box',
  WebkitLineClamp: 'var(--number-of-lines)',
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  wordBreak: 'break-word',
  overflowWrap: 'break-word',
}));

const AgendaYearAndMonthLabel = styled('span', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewYearAndMonthLabel',
})(({ theme }) => ({
  fontSize: theme.typography.caption.fontSize,
  lineHeight: 1,
  color: (theme.vars || theme).palette.text.secondary,
  display: '-webkit-box',
  WebkitLineClamp: 'var(--number-of-lines)',
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  wordBreak: 'break-word',
  overflowWrap: 'break-word',
  '[data-current] &': {
    color: 'inherit',
  },
}));

const EventsList = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewEventsList',
})(({ theme }) => ({
  display: 'contents',
  [`& > [role="row"]`]: {
    display: 'contents',
  },
  [`& > [role="row"] > [role="gridcell"]`]: {
    gridColumn: 2,
    alignSelf: 'start',
    paddingInline: theme.spacing(1),
  },
  [`& > [role="row"]:first-of-type > [role="gridcell"]`]: {
    paddingTop: theme.spacing(1),
  },
  [`& > [role="row"]:last-of-type > [role="gridcell"]`]: {
    paddingBottom: theme.spacing(1),
  },
}));

const AgendaViewWeekNumberLabel = styled('span', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewWeekNumberLabel',
})(({ theme }) => ({
  fontSize: '0.875rem',
  fontWeight: theme.typography.fontWeightRegular,
  lineHeight: 1,
  color: (theme.vars || theme).palette.text.primary,
}));

const AgendaViewWeekNumberRow = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewWeekNumberRow',
})(({ theme }) => ({
  padding: theme.spacing(0.5, 2),
  backgroundColor: (theme.vars || theme).palette.grey[200],
  borderBottom: `1px solid ${(theme.vars || theme).palette.divider}`,
  ...theme.applyStyles('dark', {
    backgroundColor: (theme.vars || theme).palette.grey[900],
  }),
}));

const AgendaViewEmptyState = styled('p', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewEmptyState',
})(({ theme }) => ({
  margin: 0,
  padding: theme.spacing(4, 2),
  textAlign: 'center',
  fontSize: theme.typography.body2.fontSize,
  color: (theme.vars || theme).palette.text.secondary,
}));

interface AgendaDay {
  date: BaseTemporal.PlainDate;
  occurrences: SchedulerEventOccurrence[];
  weekNumber: number;
  isFirstDayOfWeek: boolean;
  /**
   * The index, among all the events of the agenda, of the first event of the day.
   * The keyboard moves through the events with it.
   */
  firstEventIndex: number;
  /**
   * The `aria-rowindex` of the first row of the day, the week number row excluded.
   */
  firstRowIndex: number;
}

const AGENDA_ROW_TYPES: GridRowType[] = ['agenda'];

const AGENDA_VIEW_DEFINITION: EventCalendarViewDefinition = {
  siblingVisibleDateGetter: ({ state, delta }) => {
    const dayCount = eventCalendarViewSelectors.agendaDayCount(state);
    if (dayCount === 'month') {
      return getSiblingMonthStart(state, delta);
    }
    return addToDate(state.visibleDate, { days: dayCount * delta }, state.displayTimezone);
  },
  visibleDaysSelector: eventCalendarAgendaSelectors.visibleDays,
  fetchRangeSelector: eventCalendarAgendaSelectors.fetchRange,
};

/**
 * An Agenda View to use inside the Event Calendar.
 */
export const AgendaView = React.memo(
  React.forwardRef(function AgendaView(
    props: AgendaViewProps,
    forwardedRef: React.ForwardedRef<HTMLDivElement>,
  ) {
    // Context hooks
    const { schedulerId, classes, localeText } = useEventCalendarStyledContext();
    const store = useEventCalendarStoreContext();

    // Selector hooks
    const nowDayNumber = useStore(store, schedulerNowSelectors.nowDayNumber);
    const showWeekNumber = useStore(store, eventCalendarPreferenceSelectors.showWeekNumber);
    const weekInfo = useStore(store, eventCalendarPreferenceSelectors.weekInfo);
    const locale = useStore(store, schedulerOtherSelectors.dateLocale);

    // Feature hooks
    const { days: visibleDays } = useEventCalendarView(AGENDA_VIEW_DEFINITION);

    // Selector hooks
    const isLoading = useStore(store, schedulerOtherSelectors.isLoading);
    const baseVisibleDays = useStore(store, eventCalendarAgendaSelectors.baseVisibleDays);

    // While loading with no day to show, render the base days so the skeletons have rows.
    const days = isLoading && visibleDays.length === 0 ? baseVisibleDays : visibleDays;
    const occurrencesMap = useEventOccurrencesGroupedByDay({ days });

    const { agendaDays, eventCount, rowCount } = React.useMemo(() => {
      // The week number heads the first day of each week, so it's only computed when shown.
      const result: AgendaDay[] = [];
      let previousWeekStartDayNumber: number | null = null;
      let eventIndex = 0;
      let rowIndex = 1;
      for (const date of days) {
        const occurrences = sortEventOccurrences(occurrencesMap.get(getPlainDateKey(date)) || []);
        let weekNumber = 0;
        let isFirstDayOfWeek = false;
        if (showWeekNumber) {
          const weekStartDayNumber = getStartOfWeekDayNumber(getDayNumber(date), weekInfo.firstDay);
          isFirstDayOfWeek = weekStartDayNumber !== previousWeekStartDayNumber;
          if (isFirstDayOfWeek) {
            weekNumber = getWeekNumber(date, weekInfo);
          }
          previousWeekStartDayNumber = weekStartDayNumber;
        }
        if (isFirstDayOfWeek) {
          rowIndex += 1;
        }
        result.push({
          date,
          occurrences,
          weekNumber,
          isFirstDayOfWeek,
          firstEventIndex: eventIndex,
          firstRowIndex: rowIndex,
        });
        // A day without events, or while loading, still has a row for its header.
        const visibleOccurrenceCount = isLoading ? 0 : occurrences.length;
        eventIndex += visibleOccurrenceCount;
        rowIndex += Math.max(visibleOccurrenceCount, 1);
      }
      return { agendaDays: result, eventCount: eventIndex, rowCount: rowIndex - 1 };
    }, [days, occurrencesMap, showWeekNumber, weekInfo, isLoading]);

    const rowsPerType = React.useMemo(() => ({ agenda: eventCount }), [eventCount]);

    const actionsRef = React.useRef<CalendarGrid.Root.Actions>(null);
    // Page Up and Page Down move to the first event of the previous or the next day with events.
    const handlePageNavigation = (direction: 1 | -1, coordinates: GridCellCoordinates) => {
      if (isLoading) {
        return;
      }
      const daysWithEvents = agendaDays.filter((day) => day.occurrences.length > 0);
      // The day of the focused event: the last one starting at or before it.
      let dayIndex = -1;
      while (
        dayIndex + 1 < daysWithEvents.length &&
        daysWithEvents[dayIndex + 1].firstEventIndex <= coordinates.rowIndex
      ) {
        dayIndex += 1;
      }
      const targetDay = daysWithEvents[dayIndex + direction];
      if (dayIndex === -1 || targetDay == null) {
        return;
      }
      actionsRef.current?.focusCell({
        rowType: 'agenda',
        rowIndex: targetDay.firstEventIndex,
        columnIndex: 0,
      });
    };

    if (!isLoading && days.length === 0) {
      return (
        <AgendaViewRoot
          {...props}
          ref={forwardedRef}
          className={clsx(props.className, classes.agendaView)}
        >
          <AgendaViewEmptyState className={classes.agendaViewEmptyState} role="status">
            {localeText.agendaViewEmptyStateLabel}
          </AgendaViewEmptyState>
        </AgendaViewRoot>
      );
    }

    return (
      <AgendaViewGrid
        {...props}
        ref={forwardedRef}
        className={clsx(props.className, classes.agendaView)}
        aria-label={localeText.calendarGridAriaLabel(formatVisibleDays(locale, days))}
        aria-rowcount={rowCount}
        aria-colcount={2}
        rowTypes={AGENDA_ROW_TYPES}
        rowsPerType={rowsPerType}
        tabStopResetKey={`${getDayNumber(days[0])}-${getDayNumber(days[days.length - 1])}`}
        actionsRef={actionsRef}
        onPageNavigation={handlePageNavigation}
      >
        {agendaDays.map(
          ({ date, occurrences, isFirstDayOfWeek, weekNumber, firstEventIndex, firstRowIndex }) => {
            const dateKey = getPlainDateKey(date);
            const isToday = getDayNumber(date) === nowDayNumber;
            const headerId = `${schedulerId}-DayHeaderCell-${dateKey}`;
            const visibleOccurrences = isLoading ? [] : occurrences;

            const dayHeader = (
              <DayHeaderCell
                className={classes.agendaViewDayHeaderCell}
                id={headerId}
                role="rowheader"
                aria-label={formatWeekdayMonthAndDayOfMonth(locale, date)}
                data-current={isToday ? '' : undefined}
                aria-current={isToday ? 'date' : undefined}
              >
                <DayNumberCell
                  className={classes.agendaViewDayNumberCell}
                  data-current={isToday ? '' : undefined}
                >
                  {formatDayOfMonth(locale, date)}
                </DayNumberCell>
                <WeekDayCell className={classes.agendaViewWeekDayCell}>
                  <AgendaWeekDayNameLabel
                    className={classes.agendaViewWeekDayNameLabel}
                    style={{ '--number-of-lines': 1 } as React.CSSProperties}
                  >
                    {formatWeekday(locale, date)}
                  </AgendaWeekDayNameLabel>
                  <AgendaYearAndMonthLabel
                    className={classes.agendaViewYearAndMonthLabel}
                    style={{ '--number-of-lines': 1 } as React.CSSProperties}
                  >
                    {formatMonthAndYear(locale, date)}
                  </AgendaYearAndMonthLabel>
                </WeekDayCell>
              </DayHeaderCell>
            );

            return (
              <React.Fragment key={dateKey}>
                {showWeekNumber && isFirstDayOfWeek && (
                  <AgendaViewWeekNumberRow
                    className={classes.agendaViewWeekNumberRow}
                    role="row"
                    aria-rowindex={firstRowIndex - 1}
                  >
                    <div role="gridcell" aria-colspan={2}>
                      <AgendaViewWeekNumberLabel
                        className={classes.agendaViewWeekNumberLabel}
                        aria-label={localeText.weekNumberAriaLabel(weekNumber)}
                      >
                        {`${localeText.week} ${formatWeekNumber(locale, weekNumber)}`}
                      </AgendaViewWeekNumberLabel>
                    </div>
                  </AgendaViewWeekNumberRow>
                )}
                <AgendaViewRow
                  className={classes.agendaViewRow}
                  id={`${schedulerId}-AgendaViewRow-${dateKey}`}
                  role="rowgroup"
                  aria-labelledby={headerId}
                  style={
                    {
                      '--row-count': Math.max(visibleOccurrences.length, 1),
                    } as React.CSSProperties
                  }
                >
                  <EventsList className={classes.agendaViewEventsList}>
                    {visibleOccurrences.length === 0 ? (
                      <div
                        className={classes.agendaViewEventListItem}
                        role="row"
                        aria-rowindex={firstRowIndex}
                      >
                        {dayHeader}
                        <div role="gridcell">
                          {isLoading && <EventSkeleton data-variant="agenda" />}
                        </div>
                      </div>
                    ) : (
                      visibleOccurrences.map((occurrence, index) => (
                        <div
                          key={occurrence.key}
                          className={classes.agendaViewEventListItem}
                          role="row"
                          aria-rowindex={firstRowIndex + index}
                        >
                          {index === 0 && dayHeader}
                          <div role="gridcell">
                            <AgendaEventCell
                              occurrence={occurrence}
                              date={date}
                              eventIndex={firstEventIndex + index}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </EventsList>
                </AgendaViewRow>
              </React.Fragment>
            );
          },
        )}
      </AgendaViewGrid>
    );
  }),
);
