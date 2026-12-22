import type {
  EventCalendarPreferences,
  EventCalendarView,
  EventCalendarPreferencesMenuConfig,
  EventCalendarViewConfig,
  EventCalendarViewDefinition,
} from '../models';
import type {
  SchedulerState,
  SchedulerParameters,
  SchedulerChangeEventDetails,
  SchedulerActions,
} from '../internals/utils/SchedulerStore';

export interface EventCalendarActions extends SchedulerActions {}

export interface EventCalendarState extends SchedulerState {
  /**
   * The view displayed in the calendar.
   */
  view: EventCalendarView;
  /**
   * The views available in the calendar.
   */
  views: EventCalendarView[];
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
   * Whether each event must be assigned to a resource. When true, the resource cannot be cleared in the edit dialog and the form cannot be submitted without one.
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
  view?: EventCalendarView;
  /**
   * The view initially displayed in the calendar.
   * To render a controlled calendar, use the `view` prop.
   * @default "week"
   */
  defaultView?: EventCalendarView;
  /**
   * The views available in the calendar.
   * @default ["day", "week", "month", "agenda"]
   */
  views?: EventCalendarView[];
  /**
   * Event handler called when the view changes.
   */
  onViewChange?: (view: EventCalendarView, eventDetails: SchedulerChangeEventDetails) => void;
  /**
   * The default preferences for the calendar.
   * To use controlled preferences, use the `preferences` prop.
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
   * Config of the preferences menu.
   * Defines which options are visible in the menu.
   * If `false`, the menu will be entirely hidden.
   * @default { toggleWeekendVisibility: true, toggleWeekNumberVisibility: true, toggleAmpm: true, toggleEmptyDaysInAgenda: true, toggleWeekStartsOn: false }
   */
  preferencesMenuConfig?: Partial<EventCalendarPreferencesMenuConfig> | false;
  /**
   * Configuration applied to each view, keyed by the view name.
   * For the `day` and `week` views, `startTime` and `endTime` (whole hours between 0 and 24)
   * limit the hours displayed in the time grid, `initialScrollTime` is the hour the grid
   * scrolls to on mount, and `timeGridEvents` sets which timed events are rendered in the
   * time grid.
   * For the `agenda` view, `dayCount` is how many days are displayed (and how far the
   * navigation moves), or `'month'` to display the month of the visible date and navigate one month at a time.
   * @example { week: { startTime: 8, endTime: 20, initialScrollTime: 9 }, agenda: { dayCount: 'month' } }
   */
  viewConfig?: EventCalendarViewConfig;
}
