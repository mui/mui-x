'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { styled } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import type {
  EventCalendarViewDefinition,
  GridRowType,
  SchedulerEventOccurrence,
} from '@mui/x-scheduler-internals/models';
import { CalendarGrid } from '@mui/x-scheduler-internals/calendar-grid';
import { useEventCalendarView } from '@mui/x-scheduler-internals/use-event-calendar-view';
import { sortEventOccurrences } from '@mui/x-scheduler-internals/sort-event-occurrences';
import {
  eventCalendarAgendaSelectors,
  eventCalendarPreferenceSelectors,
  eventCalendarViewSelectors,
} from '@mui/x-scheduler-internals/event-calendar-selectors';
import { useEventOccurrencesGroupedByDay } from '@mui/x-scheduler-internals/use-event-occurrences-grouped-by-day';
import { useEventCalendarStoreContext } from '@mui/x-scheduler-internals/use-event-calendar-store-context';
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
  getCalendarGridItemProps,
} from '@mui/x-scheduler-internals/internals';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import {
  schedulerNowSelectors,
  schedulerOtherSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import clsx from 'clsx';
import type { AgendaViewProps } from './AgendaView.types';
import { AgendaDayCell, AgendaEmptyCell } from '../internals/components/AgendaDayCell';
import { EventItem } from '../internals/components/event/event-item/EventItem';
import { EventSkeleton } from '../internals/components/event-skeleton';
import { EventContextMenuTrigger } from '../internals/components/event-context-menu';
import { useEventCalendarStyledContext } from '../event-calendar/EventCalendarStyledContext';
import {
  formatVisibleDays,
  getDefaultFocusedCell,
  getSiblingMonthStart,
} from '../internals/utils/date-utils';
import { useCalendarGridPageNavigation } from '../internals/hooks/useCalendarGridPageNavigation';

const getAgendaViewRootStyles = ({ theme }: { theme: Theme }) => ({
  boxSizing: 'border-box' as const,
  width: '100%',
  maxHeight: '100%',
  border: `1px solid ${(theme.vars || theme).palette.divider}`,
  borderRadius: theme.shape.borderRadius,
  overflowY: 'auto' as const,
  position: 'relative' as const,
});

const AgendaViewGrid = styled(CalendarGrid.Root, {
  name: 'MuiEventCalendar',
  slot: 'AgendaView',
})(getAgendaViewRootStyles);

const AgendaViewRow = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewRow',
})(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: '190px 1fr',
  '&:not(:last-child)': {
    borderBottom: `1px solid ${(theme.vars || theme).palette.divider}`,
  },
}));

const DayHeaderCell = styled('div', {
  name: 'MuiEventCalendar',
  slot: 'AgendaViewDayHeaderCell',
})(({ theme }) => ({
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
}

const AGENDA_ROW_TYPES: GridRowType[] = ['day-grid'];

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
    const { classes, localeText } = useEventCalendarStyledContext();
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

    const daysWithOccurrences = React.useMemo(() => {
      // The week number heads the first day of each week, so it's only computed when shown.
      const result: AgendaDay[] = [];
      let previousWeekStartDayNumber: number | null = null;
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
        result.push({ date, occurrences, weekNumber, isFirstDayOfWeek });
      }
      return result;
    }, [days, occurrencesMap, showWeekNumber, weekInfo]);

    const visiblePlainDate = useStore(store, schedulerOtherSelectors.visiblePlainDate);
    const hasDays = days.length > 0;

    // One row per day, each with a single cell the keyboard moves to. Without days, a single row
    // keeps a cell to focus, so Page Up and Page Down still move to the other days.
    const rows = React.useMemo(
      () => (hasDays ? days.map((day) => [day]) : [[visiblePlainDate]]),
      [hasDays, days, visiblePlainDate],
    );
    const rowsPerType = React.useMemo(() => ({ 'day-grid': rows.length }), [rows.length]);
    // Today, else the first day.
    const defaultFocusedCell = React.useMemo(
      () => getDefaultFocusedCell(rows, 'day-grid', [nowDayNumber]),
      [rows, nowDayNumber],
    );
    const pageNavigation = useCalendarGridPageNavigation(rows);

    let ariaRowIndex = 0;
    // Without days, the grid is still named after the dates it would display.
    let labelDays = days;
    if (!hasDays) {
      labelDays = baseVisibleDays.length > 0 ? baseVisibleDays : [visiblePlainDate];
    }

    return (
      <AgendaViewGrid
        // Before the props, so a custom name replaces it.
        aria-label={localeText.calendarGridAriaLabel(formatVisibleDays(locale, labelDays))}
        {...props}
        ref={forwardedRef}
        className={clsx(props.className, classes.agendaView)}
        rowTypes={AGENDA_ROW_TYPES}
        rowsPerType={rowsPerType}
        defaultFocusedCell={defaultFocusedCell}
        tabStopResetKey={
          hasDays ? `${getDayNumber(days[0])}-${getDayNumber(days[days.length - 1])}` : 'empty'
        }
        actionsRef={pageNavigation.actionsRef}
        onPageNavigation={pageNavigation.onPageNavigation}
        aria-rowcount={
          rows.length + daysWithOccurrences.filter((day) => day.isFirstDayOfWeek).length
        }
        aria-colcount={2}
      >
        {!hasDays && (
          <div role="row" aria-rowindex={1}>
            <AgendaEmptyCell>
              {/* While loading, the days can be empty too (hidden weekends): nothing to say yet. */}
              {!isLoading && (
                <AgendaViewEmptyState className={classes.agendaViewEmptyState} role="status">
                  {localeText.agendaViewEmptyStateLabel}
                </AgendaViewEmptyState>
              )}
            </AgendaEmptyCell>
          </div>
        )}
        {daysWithOccurrences.map(
          ({ date, occurrences, isFirstDayOfWeek, weekNumber }, dayIndex) => {
            const dateKey = getPlainDateKey(date);
            const isToday = getDayNumber(date) === nowDayNumber;
            const hasWeekNumberRow = showWeekNumber && isFirstDayOfWeek;
            if (hasWeekNumberRow) {
              ariaRowIndex += 1;
            }
            ariaRowIndex += 1;
            return (
              <React.Fragment key={dateKey}>
                {hasWeekNumberRow && (
                  <AgendaViewWeekNumberRow
                    className={classes.agendaViewWeekNumberRow}
                    role="row"
                    aria-rowindex={ariaRowIndex - 1}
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
                  role="row"
                  aria-rowindex={ariaRowIndex}
                >
                  <DayHeaderCell
                    className={classes.agendaViewDayHeaderCell}
                    role="rowheader"
                    aria-colindex={1}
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
                  <AgendaDayCell date={date} eventCount={occurrences.length} rowIndex={dayIndex}>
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
                  </AgendaDayCell>
                </AgendaViewRow>
              </React.Fragment>
            );
          },
        )}
      </AgendaViewGrid>
    );
  }),
);
