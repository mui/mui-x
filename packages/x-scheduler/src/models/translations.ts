import type { CalendarView } from '@mui/x-scheduler-internals/models';

export type SchedulerWeekday =
  'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export interface SchedulerWeekdayLabelParams {
  /**
   * Language-neutral token, independent of the date locale.
   */
  weekday: SchedulerWeekday;
  /**
   * Name formatted by the date locale.
   */
  weekdayName: string;
}

export interface SchedulerMonthlyWeekNumberLabelParams extends SchedulerWeekdayLabelParams {
  /**
   * The ordinal of the weekday within the month, 1 to 4 (2 for the second Monday).
   */
  ord: number;
}

/**
 * Errors shown to the user, in the error container or next to the field they apply to.
 */
export interface SchedulerErrorLocaleText {
  /**
   * Shown when the `dataSource` fails to save a change.
   */
  somethingWentWrongError: string;
  /**
   * Shown when the `dataSource` fails to load the events.
   */
  loadingError: string;
  /**
   * Shown when the `dataSource` fails to save a change that can be tried again.
   */
  savingError: string;
  /**
   * Announced to screen readers when the events take long to load.
   */
  loadingAnnouncement: string;
  /**
   * Announced to screen readers when a change that took long is saved.
   */
  savedAnnouncement: string;
  /**
   * Accessible name of the group with the errors.
   */
  errorContainerLabel: string;
  /**
   * Label of the button to load the events or save a change again.
   */
  retryButtonLabel: string;
  eventNotLoadedError: string;
  eventChangedWhileConfirmingError: string;
  /**
   * Shown when an event changes while it is dragged or resized.
   */
  eventChangedWhileDraggingError: string;
  datesNotWritableError: string;
  recurrenceNotWritableError: string;
  eventNotCreatableError: string;
  /**
   * Shown when a change would move a read-only event through its dependencies.
   */
  readOnlyEventMovedError: (title: string) => string;
  /**
   * Shown when a change would move, through its dependencies, an event whose dates
   * `eventModelStructure` can't write back.
   */
  unwritableEventMovedError: (title: string) => string;
  dependencyCascadeBlockedError: string;
  dependencyDatesNotWritableError: string;
  dependencyCycleError: string;
  dependencyDuplicateError: string;
  dependencyRecurringEventError: string;
  dependencyReadOnlyError: string;
  dependencyUnknownEventError: string;
}

// Strings shared by every event-editing surface: the dialog, the drawer, and the armed-event toolbar.
export interface EventEditingLocaleText extends SchedulerErrorLocaleText {
  // EventDialog
  colorPickerLabel: string;
  colorSectionLabel: string;
  dateTimeSectionLabel: string;
  resourceColorSectionLabel: string;
  allDayLabel: string;
  closeButtonAriaLabel: string;
  closeButtonLabel: string;
  // EventToolbar (armed-event actions), not the dialog.
  editEventButtonAriaLabel: string;
  // Duplicates `deleteEvent` today but stays separate so the toolbar's aria-label can diverge from the
  // dialog's button text without a translation regression.
  deleteEventButtonAriaLabel: string;
  eventActionsToolbarAriaLabel: string;
  deleteEvent: string;
  // DeleteConfirmationDialog
  deleteConfirmationTitle: string;
  deleteConfirmationMessage: string;
  // Also used by the RecurringScopeDialog's own Cancel action.
  cancel: string;
  // EventContextMenu (shown on right-click of an event, or on Shift+F10 or the Menu key while it is focused)
  editEvent: string;
  // Replaces `editEvent` on a read-only event: opens the same non-editable view, so the label
  // says so instead of promising an edit that can't happen.
  showEventDetails: string;
  duplicateEvent: string;
  copyEvent: string;
  cutEvent: string;
  eventContextMenuAriaLabel: string;
  // GridContextMenu (shown on right-click of the grid outside any event, or on Shift+F10 or the Menu key while a cell is focused)
  gridContextMenuAriaLabel: string;
  newEvent: string;
  pasteEvent: string;
  descriptionLabel: string;
  endDateLabel: string;
  endTimeLabel: string;
  eventTitleAriaLabel: string;
  newEventDialogLabel: (date: string) => string;
  generalTabLabel: string;
  labelNoResource: string;
  labelInvalidResource: string;
  recurrenceLabel: string;
  recurrenceNoRepeat: string;
  recurrenceCustomRepeat: string;
  recurrenceDailyPresetLabel: string;
  recurrenceDailyFrequencyLabel: string;
  recurrenceEndsLabel: string;
  recurrenceEndsAfterLabel: string;
  recurrenceEndsNeverLabel: string;
  recurrenceEndsUntilLabel: string;
  recurrenceEndsTimesLabel: string;
  recurrenceEveryLabel: string;
  recurrenceRepeatLabel: string;
  recurrenceTabLabel: string;
  /**
   * Helper text of the Recurrence tab naming the event's timezone, when it is not the display one.
   * `timezone` is already localized ("Pacific Time"), or an identifier such as "UTC".
   */
  recurrenceTimezoneLabel: (timezone: string) => string;
  /**
   * Suffix appended to the recurrence label of the read-only details, same `timezone` value.
   */
  recurrenceLabelTimezoneSuffix: (timezone: string) => string;
  recurrenceMainSelectCustomLabel: string;
  recurrenceWeeklyFrequencyLabel: string;
  /**
   * `weekdayName` is the full name ("Monday").
   */
  recurrenceWeeklyPresetLabel: (params: SchedulerWeekdayLabelParams) => string;
  recurrenceMonthlyDayOfMonthLabel: (dayNumber: number) => string;
  recurrenceMonthlyFrequencyLabel: string;
  /**
   * `weekdayName` is the full name ("Monday").
   */
  recurrenceMonthlyLastWeekAriaLabel: (params: SchedulerWeekdayLabelParams) => string;
  /**
   * `weekdayName` is the abbreviated name ("Mon").
   */
  recurrenceMonthlyLastWeekLabel: (params: SchedulerWeekdayLabelParams) => string;
  recurrenceMonthlyPresetLabel: (dayNumber: number) => string;
  /**
   * `weekdayName` is the full name ("Monday").
   */
  recurrenceMonthlyWeekNumberAriaLabel: (params: SchedulerMonthlyWeekNumberLabelParams) => string;
  /**
   * `weekdayName` is the abbreviated name ("Mon").
   */
  recurrenceMonthlyWeekNumberLabel: (params: SchedulerMonthlyWeekNumberLabelParams) => string;
  recurrenceWeeklyMonthlySpecificInputsLabel: string;
  recurrenceYearlyFrequencyLabel: string;
  recurrenceYearlyPresetLabel: (date: string) => string;
  noResourceAriaLabel: string;
  selectColorAriaLabel: (color: string) => string;
  resourceLabel: string;
  invalidDateError: string;
  invalidTimeError: string;
  requiredResourceError: string;
  saveChanges: string;
  savingChanges: string;
  startDateAfterEndDateError: string;
  startDateLabel: string;
  startTimeAfterEndTimeError: string;
  startTimeLabel: string;

  // RecurringScopeDialog
  all: string;
  confirm: string;
  onlyThis: string;
  radioGroupAriaLabel: string;
  thisAndFollowing: string;
  title: string;
}

/**
 * The parts `eventAriaLabel` composes into the accessible name of an event.
 */
export interface SchedulerEventAriaLabelParts {
  /**
   * The title of the event. Empty when the event has none, which the default composition skips.
   */
  title: string;
  /**
   * When the event happens within the day: a time range, or the all-day sentence.
   * Not set for a timed event that spans several days, since `date` then carries the times.
   * @example "7:30 AM to 8:30 AM"
   */
  when?: string;
  /**
   * The day the event happens on, or the range of days it spans.
   * @example "Monday, May 26th, 2025"
   */
  date: string;
  /**
   * The resources the event belongs to. Not set when it has none.
   */
  resource?: string;
  /**
   * Set when the event is a recurring one.
   */
  recurring?: string;
}

/**
 * Strings that build the accessible name of an event, shared by the Event Calendar and the
 * Event Timeline.
 */
export interface SchedulerEventLocaleText {
  /**
   * Time range of a timed event that starts and ends on the same day.
   * @example "7:30 AM to 8:30 AM"
   */
  eventAriaLabelTimeRange: (start: string, end: string) => string;
  /**
   * Range of an event that spans several days. Receives a date on both sides for an all-day
   * event, and a date followed by a time for a timed one.
   * @example "From Monday, May 26th, 2025 to Wednesday, May 28th, 2025"
   */
  eventAriaLabelDateRange: (start: string, end: string) => string;
  /**
   * Announced instead of the time range for an all-day event.
   */
  eventAriaLabelAllDay: string;
  /**
   * Appended to the name of a recurring event.
   */
  eventAriaLabelRecurring: string;
  /**
   * Appended to the name of an event that is saving, and announced when the save takes long.
   */
  eventAriaLabelSaving: string;
  /**
   * Formats one assigned resource title. For a list, the position lets the locale prefix only the first title.
   * @example "Resource: Sport"
   */
  resourceAriaLabel: (resourceName: string, position?: 'first' | 'following') => string;
  /**
   * Composes the parts into the event name. Locales can reorder them or change the separator.
   * @example "Running, 7:30 AM to 8:30 AM, Monday, May 26th, 2025, Resource: Sport, Recurring"
   */
  eventAriaLabel: (parts: SchedulerEventAriaLabelParts) => string;
}

export interface EventCalendarLocaleText extends EventEditingLocaleText, SchedulerEventLocaleText {
  // ResourcesTree
  resourcesLabel: string;

  // ViewSwitcher
  agenda: string;
  day: string;
  month: string;
  other: string;
  today: string;
  week: string;
  time: string;
  days: string;
  months: string;
  weeks: string;
  years: string;
  viewSwitcherAriaLabel: string;

  // DateNavigator
  closeSidePanel: string;
  openSidePanel: string;

  // SidePanelDrawer (small screens)
  openMenu: string;

  // PreferencesMenu
  amPm12h: string;
  hour24h: string;
  preferencesMenu: string;
  showEmptyDaysInAgenda: string;
  showWeekends: string;
  showWeekNumber: string;
  timeFormat: string;
  viewSpecificOptions: (view: CalendarView) => string;
  startWeekOn: string;
  weekdaySunday: string;
  weekdayMonday: string;
  weekdaySaturday: string;

  // Grid cells
  calendarGridAriaLabel: (range: string) => string;
  gridCellAriaLabel: (date: string, eventCount: number) => string;

  // WeekView
  allDay: string;
  dayGridLabel: string;
  timeGridLabel: string;
  gridHeaderRowLabel: string;

  // MonthView
  goToDay: (date: string) => string;
  hiddenEvents: (hiddenEventsCount: number) => string;
  nextTimeSpan: (view: CalendarView) => string;
  previousTimeSpan: (view: CalendarView) => string;
  weekAbbreviation: string;
  weekNumberAriaLabel: (weekNumber: number) => string;

  // AgendaView
  agendaViewEmptyStateLabel: string;

  // EventItem
  eventItemMultiDayLabel: (endDate: string) => string;
  eventItemEndTimeLabel: (endTime: string) => string;

  // MiniCalendar
  miniCalendarLabel: string;
  miniCalendarGoToPreviousMonth: string;
  miniCalendarGoToNextMonth: string;

  // Main calendar region
  calendarContentAriaLabel: string;
  visibleRangeAnnouncement: (view: string, range: string) => string;

  // Timeline title sub grid
  timelineResourceTitleHeader: string;
}

export interface SchedulerDependencyDescriptionParams {
  /**
   * The title of the event the occurrence waits on.
   */
  title: string;
  /**
   * The formatted lag, from `dependencyLag`, or `null` when the dependency has none.
   */
  lag: string | null;
}

export interface EventTimelineLocaleText extends EventEditingLocaleText, SchedulerEventLocaleText {
  // Timeline title sub grid
  timelineResourceTitleHeader: string;
  timelineResourceExpand: string;
  timelineResourceCollapse: string;

  // Dependency dialog
  dependencyEditTitle: string;
  dependencyDetailsTitle: string;
  dependencySourceLabel: string;
  dependencyTargetLabel: string;
  dependencyTypeLabel: string;
  dependencyLagLabel: string;
  dependencyLagUnitAriaLabel: string;
  dependencyNoLag: string;
  dependencyInvalidLagError: string;
  dependencyAllDayLagIgnored: string;
  /**
   * @param {string} lag The lag the all-day event waits, formatted by `dependencyLag`.
   */
  dependencyAllDayLagRounded: (lag: string) => string;
  dependencyUpdateCascadeBlockedError: string;
  dependencyUpdateDatesNotWritableError: string;
  dependencyUpdateNotFoundError: string;
  dependencyTypeFinishToStart: string;
  dependencyTypeStartToStart: string;
  dependencyTypeFinishToFinish: string;
  dependencyTypeStartToFinish: string;
  dependencyLagUnitMinutes: string;
  dependencyLagUnitHours: string;
  dependencyLagUnitDays: string;
  dependencyLagUnitWeeks: string;
  /**
   * Formats a lag, for example "2 hours".
   * @param {number} amount The number of units.
   * @param {'minute' | 'hour' | 'day' | 'week'} unit The unit, as a code: the locale handles its plural.
   */
  dependencyLag: (amount: number, unit: 'minute' | 'hour' | 'day' | 'week') => string;

  // Dependency context menu (shown on right-click of an arrow) and dialog actions
  dependencyActionsAriaLabel: string;
  editDependency: string;
  // Replaces `editDependency` on a read-only dependency.
  showDependencyDetails: string;
  deleteDependency: string;

  // Accessible description of an event that waits on dependencies, for example
  // "Cannot start until 2 hours after Design finishes."
  dependencyFinishToStartDescription: (params: SchedulerDependencyDescriptionParams) => string;
  dependencyStartToStartDescription: (params: SchedulerDependencyDescriptionParams) => string;
  dependencyFinishToFinishDescription: (params: SchedulerDependencyDescriptionParams) => string;
  dependencyStartToFinishDescription: (params: SchedulerDependencyDescriptionParams) => string;
}
