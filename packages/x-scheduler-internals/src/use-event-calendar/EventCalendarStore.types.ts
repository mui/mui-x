import type {
  EventCalendarPreferences,
  CalendarView,
  EventCalendarPreferencesMenuConfig,
  EventCalendarViewConfig,
  EventCalendarViewDefinition,
} from '../models';
import type {
  SchedulerState,
  SchedulerParameters,
  SchedulerChangeEventDetails,
} from '../internals/utils/SchedulerStore';

export interface EventCalendarState extends SchedulerState {
  /**
   * The view displayed in the calendar.
   */
  view: CalendarView;
  /**
   * The views available in the calendar.
   */
  views: CalendarView[];
  /**
   * Preferences for the calendar.
   */
  preferences: Partial<EventCalendarPreferences>;
  /**
   * Config of the preferences menu.
   * Defines which options are visible in the menu.
   */
  preferencesMenuConfig: EventCalendarPreferencesMenuConfig | false;
  /**
   * User configuration applied to each view, keyed by the view name.
   */
  viewConfig: EventCalendarViewConfig;
  /**
   * Definition of the current view.
   * Should not be used in selectors, only in event handlers.
   */
  viewDefinition: EventCalendarViewDefinition | null;
}

/**
 * Subset of `SchedulerParameters` properties whose documented defaults differ in the
 * EventCalendar surfaces (EventCalendar, EventCalendarPremium, and the standalone views).
 * Surfaces in the EventCalendar family `Omit` these keys from `EventCalendarParameters`
 * and intersect with this interface so the documented defaults reach the API docs and
 * PropTypes generators.
 */
export interface EventCalendarSchedulerParametersOverrides {
  /**
   * Whether each event must be assigned to a resource.
   * When `true` and the `resources` prop isn't empty, users can't clear the resource in the event dialog or save the event without one.
   * @default false
   */
  shouldEventRequireResource?: boolean;
}

/**
 * Parameter keys for collapsing resources. Only `EventTimelinePremium` (resource
 * rows) and `EventCalendar` (resource tree) act on them, so the single-view
 * components omit them.
 */
export type CollapsibleResourcesParameterKeys =
  'collapsedResources' | 'defaultCollapsedResources' | 'onCollapsedResourcesChange';

export interface EventCalendarParameters<
  TEvent extends object,
  TResource extends object,
> extends SchedulerParameters<TEvent, TResource> {
  /**
   * The view currently displayed in the calendar.
   */
  view?: CalendarView;
  /**
   * The view initially displayed in the calendar.
   * To render a controlled calendar, use the `view` prop.
   * @default "week"
   */
  defaultView?: CalendarView;
  /**
   * The views available in the calendar.
   * The `view` and `defaultView` props must be one of them, so set `defaultView` when `views` leaves out `'week'`.
   * @default ["day", "week", "month", "agenda"]
   */
  views?: CalendarView[];
  /**
   * Event handler called when the view changes.
   */
  onViewChange?: (view: CalendarView, eventDetails: SchedulerChangeEventDetails) => void;
  /**
   * The preferences initially applied to the calendar.
   * To render a controlled calendar, use the `preferences` prop.
   * @default { showWeekends: true, showWeekNumber: false, isSidePanelOpen: true, showEmptyDaysInAgenda: true }
   */
  defaultPreferences?: Partial<EventCalendarPreferences>;
  /**
   * Preferences currently displayed in the calendar.
   */
  preferences?: Partial<EventCalendarPreferences>;
  /**
   * Event handler called when the preferences change.
   */
  onPreferencesChange?: (
    preferences: Partial<EventCalendarPreferences>,
    eventDetails: SchedulerChangeEventDetails,
  ) => void;
  /**
   * Configures the preferences menu.
   * - `false`: the menu is hidden.
   * - An object: each key shows (`true`) or hides (`false`) a menu item, and the omitted keys keep their default value:
   *   - `toggleWeekendVisibility`: show or hide the weekends.
   *   - `toggleWeekNumberVisibility`: show or hide the week numbers.
   *   - `toggleAmpm`: choose between the 12-hour and the 24-hour clock.
   *   - `toggleEmptyDaysInAgenda`: show or hide the empty days, in the Agenda view.
   *   - `toggleWeekStartsOn`: choose the first day of the week.
   * @default { toggleWeekendVisibility: true, toggleWeekNumberVisibility: true, toggleAmpm: true, toggleEmptyDaysInAgenda: true, toggleWeekStartsOn: false }
   */
  preferencesMenuConfig?: Partial<EventCalendarPreferencesMenuConfig> | false;
  /**
   * Configuration applied to each view, keyed by the view name.
   * For the `day` and `week` views, `startTime` and `endTime` (whole hours between 0 and 24)
   * limit the hours displayed in the time grid, `initialScrollTime` is the hour the grid
   * scrolls to when the view opens (`7` by default, or `startTime` when 7 AM isn't displayed),
   * and `timeGridEvents` sets which timed events are rendered in the time grid.
   * For the `agenda` view, `dayCount` is how many days are displayed (and how far the
   * navigation moves), or `'month'` to display the month of the visible date and navigate one month at a time.
   * @example { week: { startTime: 8, endTime: 20, initialScrollTime: 9 }, agenda: { dayCount: 'month' } }
   */
  viewConfig?: EventCalendarViewConfig;
}
