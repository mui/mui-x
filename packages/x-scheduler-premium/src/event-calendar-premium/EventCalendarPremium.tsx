'use client';
import * as React from 'react';
import PropTypes from 'prop-types';
import { useThemeProps } from '@mui/material/styles';
import { useLicenseVerifier, Watermark } from '@mui/x-license/internals';
import { useId } from '@base-ui/utils/useId';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { useInitializeApiRef } from '@mui/x-scheduler-internals/internals';
import {
  useEventCalendarPremium,
  useExtractEventCalendarPremiumParameters,
} from '@mui/x-scheduler-internals-premium/use-event-calendar-premium';
import {
  EventEditingStyledContext,
  EventDialogProvider,
  EventCalendarRoot,
  SharedComponentsStyledContext,
  SchedulerSlotsProvider,
  SchedulerDirectionProvider,
  EVENT_CALENDAR_DEFAULT_LOCALE_TEXT,
  EventCalendarStyledContext,
  useEventCalendarUtilityClasses,
} from '@mui/x-scheduler/internals';
import { useFrozenEventCalendarPremiumFeatures } from './features/useFrozenEventCalendarPremiumFeatures';
import type { EventCalendarPremiumProps } from './EventCalendarPremium.types';

const packageInfo = {
  releaseDate: '__RELEASE_INFO__',
  version: process.env.MUI_VERSION!,
  name: 'x-scheduler-premium' as const,
};
const watermark = <Watermark packageInfo={packageInfo} />;

/**
 * Premium version of EventCalendar with support for lazy loading and recurring events.
 */
const EventCalendarPremium = React.forwardRef(function EventCalendarPremium<
  TEvent extends object,
  TResource extends object,
>(
  inProps: EventCalendarPremiumProps<TEvent, TResource>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  // Use the same theme name to share theme customizations with base EventCalendar
  // eslint-disable-next-line mui/material-ui-name-matches-component-name
  const props = useThemeProps({ props: inProps, name: 'MuiEventCalendar' });
  useLicenseVerifier(packageInfo);

  const {
    parameters,
    forwardedProps: { className, classes: classesProp, features: featuresProp, ...forwardedProps },
  } = useExtractEventCalendarPremiumParameters<TEvent, TResource, typeof props>(props);
  const { features, storeFeatures } = useFrozenEventCalendarPremiumFeatures(
    featuresProp,
    'EventCalendarPremium',
  );
  const storeParameters = React.useMemo(
    () => ({ ...parameters, storeFeatures }),
    [parameters, storeFeatures],
  );

  // Use premium store with lazy loading
  const store = useEventCalendarPremium(storeParameters);
  const classes = useEventCalendarUtilityClasses(classesProp);

  const { localeText, apiRef, slots, slotProps, ...other } = forwardedProps;
  useInitializeApiRef(store, apiRef);

  const schedulerId = useId();

  const mergedLocaleText = React.useMemo(
    () => ({ ...EVENT_CALENDAR_DEFAULT_LOCALE_TEXT, ...localeText }),
    [localeText],
  );

  const calendarStyledContextValue = React.useMemo(
    () => ({ schedulerId, classes, localeText: mergedLocaleText }),
    [schedulerId, classes, mergedLocaleText],
  );

  const editingStyledContextValue = React.useMemo(
    () => ({ schedulerId, classes, localeText: mergedLocaleText }),
    [schedulerId, classes, mergedLocaleText],
  );

  const sharedComponentsStyledContextValue = React.useMemo(
    () => ({ classes, localeText: mergedLocaleText }),
    [classes, mergedLocaleText],
  );

  return (
    <SchedulerStoreContext.Provider value={store as any}>
      <EventCalendarStyledContext.Provider value={calendarStyledContextValue}>
        <EventEditingStyledContext.Provider value={editingStyledContextValue}>
          <SharedComponentsStyledContext.Provider value={sharedComponentsStyledContextValue}>
            <SchedulerSlotsProvider slots={slots} slotProps={slotProps}>
              <SchedulerDirectionProvider>
                <EventDialogProvider
                  optionalRenderers={features.recurringEvents?.optionalRenderers}
                >
                  <EventCalendarRoot className={className} {...other} ref={forwardedRef}>
                    {watermark}
                  </EventCalendarRoot>
                </EventDialogProvider>
              </SchedulerDirectionProvider>
            </SchedulerSlotsProvider>
          </SharedComponentsStyledContext.Provider>
        </EventEditingStyledContext.Provider>
      </EventCalendarStyledContext.Provider>
    </SchedulerStoreContext.Provider>
  );
}) as EventCalendarPremiumComponent;

EventCalendarPremium.propTypes /* remove-proptypes */ = {
  // ----------------------------- Warning --------------------------------
  // | These PropTypes are generated from the TypeScript type definitions |
  // | To update them edit the TypeScript types and run "pnpm proptypes"  |
  // ----------------------------------------------------------------------
  /**
   * The ref object that allows Event Calendar manipulation.
   * Can be instantiated with `useEventCalendarPremiumApiRef()`.
   */
  apiRef: PropTypes.shape({
    current: PropTypes.shape({
      setVisibleDate: PropTypes.func,
    }),
  }),
  /**
   * Whether the events can be dragged to change their start and end dates without changing their duration.
   * Can be overridden per resource using the `areEventsDraggable` property on the resource model, which also applies to its child resources.
   * Can be overridden per event using the `draggable` property on the event model.
   * @default true
   */
  areEventsDraggable: PropTypes.bool,
  /**
   * Whether the start or end of the events can be dragged to change their duration without changing their other date.
   * - `true`: both the start and the end can be resized.
   * - `false`: the events can't be resized.
   * - `'start'`: only the start can be resized.
   * - `'end'`: only the end can be resized.
   *
   * Can be overridden per resource using the `areEventsResizable` property on the resource model, which also applies to its child resources.
   * Can be overridden per event using the `resizable` property on the event model.
   * @default true
   */
  areEventsResizable: PropTypes.oneOfType([PropTypes.oneOf(['end', 'start']), PropTypes.bool]),
  /**
   * Whether events can be dragged from outside of the component and dropped into it.
   * Use `StandaloneEvent` to render the elements users drag.
   * Dropping one creates an event, so event creation must be enabled.
   * @default false
   */
  canDragEventsFromTheOutside: PropTypes.bool,
  /**
   * Whether events can be dragged from inside of the component and dropped outside of it.
   * When `true`, the event is hidden from the component while the pointer is outside of it.
   * Dropping it outside leaves it in `events`: remove it when your app receives the drop.
   * When `false`, the event stays at its last valid position while the pointer is outside of the component.
   * @default false
   */
  canDropEventsToTheOutside: PropTypes.bool,
  /**
   * Override or extend the styles applied to the component.
   */
  classes: PropTypes.object,
  /**
   * The collapsed resources. A resource is expanded unless included here with a `true` value.
   */
  collapsedResources: PropTypes.object,
  /**
   * The data source the events are loaded from and saved to, instead of the `events` prop.
   * - `getEvents`: receives `start` and `end`, the first instant of the first day and the last instant of the last day to load, in the display timezone. Returns a promise that resolves with the events between them.
   * - `persistEvents`: receives `{ created, updated, deleted }`, the events users created, updated, or deleted. Saves them and returns a promise that resolves with `{ success: true }`.
   *
   * When a call rejects, or `persistEvents` resolves with `{ success: false }`, the events stay as they were, and the component shows an error message and logs the cause to the console.
   */
  dataSource: PropTypes.shape({
    getEvents: PropTypes.func.isRequired,
    persistEvents: PropTypes.func.isRequired,
  }),
  /**
   * The locale of the dates, as a BCP 47 language tag such as `"fr-FR"`, like the locales of
   * `Intl.DateTimeFormat`.
   * This affects day names, month names, the first day of the week, the days of the weekend,
   * the week numbers in the Event Calendar, the 12-hour or 24-hour clock, and the other
   * locale-dependent formatting.
   * @default "en-US"
   */
  dateLocale: PropTypes.string,
  /**
   * The resources initially collapsed.
   * To render a controlled scheduler, use the `collapsedResources` prop.
   * @default {} - all resources are expanded
   */
  defaultCollapsedResources: PropTypes.object,
  /**
   * The preferences initially applied to the calendar.
   * To render a controlled calendar, use the `preferences` prop.
   * @default { showWeekends: true, showWeekNumber: false, isSidePanelOpen: true, showEmptyDaysInAgenda: true }
   */
  defaultPreferences: PropTypes.shape({
    ampm: PropTypes.bool,
    isSidePanelOpen: PropTypes.bool,
    showEmptyDaysInAgenda: PropTypes.bool,
    showWeekends: PropTypes.bool,
    showWeekNumber: PropTypes.bool,
    weekStartsOn: PropTypes.oneOf([1, 2, 3, 4, 5, 6, 7]),
  }),
  /**
   * The view initially displayed in the calendar.
   * To render a controlled calendar, use the `view` prop.
   * @default "week"
   */
  defaultView: PropTypes.oneOf(['agenda', 'day', 'month', 'week']),
  /**
   * The date initially used to determine the visible date range.
   * To render a controlled component, use the `visibleDate` prop.
   * @default today
   */
  defaultVisibleDate: PropTypes.instanceOf(Date),
  /**
   * The IDs of the resources initially visible.
   * To render a controlled scheduler, use the `visibleResources` prop.
   * @default {} - all resources are visible
   */
  defaultVisibleResources: PropTypes.object,
  /**
   * The timezone used to display events in the scheduler.
   *
   * Accepts any valid IANA timezone name
   * (for example "America/New_York", "Europe/Paris", "Asia/Tokyo"),
   * "default" (the timezone of the system), or "UTC".
   *
   * Events keep their original data timezone. The visible range starts on the day of the visible
   * date in this timezone, and the next and previous navigation move the visible date on its days.
   * @default "default"
   */
  displayTimezone: PropTypes.string,
  /**
   * The color palette used for all events.
   * Can be overridden per resource using the `eventColor` property on the resource model.
   * Can be overridden per event using the `color` property on the event model.
   * @default "teal"
   */
  eventColor: PropTypes.oneOf([
    'amber',
    'blue',
    'green',
    'grey',
    'indigo',
    'lime',
    'orange',
    'pink',
    'purple',
    'red',
    'teal',
  ]),
  /**
   * Configures how users create events.
   * - `false`: event creation is disabled.
   * - `true`: event creation is enabled with the default options.
   * - An object: event creation is enabled with the given options, and the default value of the others:
   *   - `interaction`: the interaction on an empty slot that creates an event, `'click'` (default) or `'double-click'`.
   *   - `duration`: the duration of the new events in the time grid and in the Event Timeline, in minutes (default `30`). An event created in the Month view or in the day grid lasts one day.
   *   - `canHaveMultipleResources`: whether new events, and the events without a `resource`, can be assigned several resources. When not set, the first event of `events` with a `resource` decides: an array means `true`, a single ID means `false`. When no event has a `resource`, it's `true`.
   * @default true
   */
  eventCreation: PropTypes.oneOfType([
    PropTypes.shape({
      canHaveMultipleResources: PropTypes.bool,
      duration: PropTypes.number,
      interaction: PropTypes.oneOf(['click', 'double-click']),
    }),
    PropTypes.bool,
  ]),
  /**
   * Configures how users delete events.
   * - `false`: event deletion is disabled.
   * - `true`: event deletion is enabled with the default options.
   * - An object: event deletion is enabled with the given options:
   *   - `confirmation`: whether a confirmation dialog opens before an event is deleted (default `true`). Deleting a recurring event asks which occurrences to delete instead.
   * @default true
   */
  eventDeletion: PropTypes.oneOfType([
    PropTypes.shape({
      confirmation: PropTypes.bool,
    }),
    PropTypes.bool,
  ]),
  /**
   * The structure of the event model.
   * It defines how to read and write the properties of the event model.
   * A property with a `getter` but no `setter` is read-only in the event dialog.
   * When `start` or `end` has no `setter`, users can't create or drag events, or resize them from that side.
   * If not provided, the event model is assumed to match the `SchedulerEvent` interface.
   */
  eventModelStructure: PropTypes.object,
  /**
   * The events currently available in the calendar.
   *
   * Event models are compared by reference to avoid reprocessing unchanged events.
   * Replace an event model with a new object when updating it instead of mutating it in place.
   * @default []
   */
  events: PropTypes.arrayOf(PropTypes.object),
  /**
   * The optional features of the Event Calendar: `recurringEvents` from `@mui/x-scheduler-premium/recurring-events`.
   * They are read once, when the component mounts: to change them, remount the component, for example with a new `key`.
   * @example { recurringEvents: recurringEventsFeature }
   */
  features: PropTypes.object,
  /**
   * Set the locale text of the Event Calendar.
   * You can find all the translation keys supported in [the source](https://github.com/mui/mui-x/blob/HEAD/packages/x-scheduler/src/models/translations.ts)
   * in the GitHub repository.
   */
  localeText: PropTypes.object,
  /**
   * Event handler called when the collapsed resources change.
   */
  onCollapsedResourcesChange: PropTypes.func,
  /**
   * Event handler called right before the event dialog opens, for an existing event or a new one.
   * On touch devices, it's called when the user taps the edit button of the event toolbar.
   * `eventDetails.reason` is `'creation'` when the user is creating an event, `'view'` when the
   * event is read-only (through its `readOnly` property, its resource, or the `readOnly` prop) and
   * the dialog opens in view-only mode, and `'edit'` otherwise.
   * Call `eventDetails.cancel()` to keep the dialog closed and handle the interaction in your own UI.
   */
  onEventEditingStart: PropTypes.func,
  /**
   * Event handler called when the events change.
   */
  onEventsChange: PropTypes.func,
  /**
   * Event handler called when the preferences change.
   */
  onPreferencesChange: PropTypes.func,
  /**
   * Event handler called when the view changes.
   */
  onViewChange: PropTypes.func,
  /**
   * Event handler called when the visible date changes.
   */
  onVisibleDateChange: PropTypes.func,
  /**
   * Event handler called when the visible resources change.
   */
  onVisibleResourcesChange: PropTypes.func,
  /**
   * Preferences currently displayed in the calendar.
   */
  preferences: PropTypes.shape({
    ampm: PropTypes.bool,
    isSidePanelOpen: PropTypes.bool,
    showEmptyDaysInAgenda: PropTypes.bool,
    showWeekends: PropTypes.bool,
    showWeekNumber: PropTypes.bool,
    weekStartsOn: PropTypes.oneOf([1, 2, 3, 4, 5, 6, 7]),
  }),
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
  preferencesMenuConfig: PropTypes.oneOfType([
    PropTypes.oneOf([false]),
    PropTypes.shape({
      toggleAmpm: PropTypes.bool,
      toggleEmptyDaysInAgenda: PropTypes.bool,
      toggleWeekendVisibility: PropTypes.bool,
      toggleWeekNumberVisibility: PropTypes.bool,
      toggleWeekStartsOn: PropTypes.bool,
    }),
  ]),
  /**
   * Whether the events are read-only: users can't create, edit, move, resize, or delete them.
   * Can be overridden per resource using the `areEventsReadOnly` property on the resource model, which also applies to its child resources.
   * Can be overridden per event using the `readOnly` property on the event model.
   * When `true`, creating and deleting events stay disabled, even where an override is `false`.
   * @default false
   */
  readOnly: PropTypes.bool,
  /**
   * The structure of the resource model.
   * It defines how to read the properties of the resource model.
   * If not provided, the resource model is assumed to match the `SchedulerResource` interface.
   */
  resourceModelStructure: PropTypes.object,
  /**
   * The resources the events can be assigned to.
   */
  resources: PropTypes.arrayOf(PropTypes.object),
  /**
   * Whether each event must be assigned to a resource.
   * When `true` and the `resources` prop isn't empty, users can't clear the resource in the event dialog or save the event without one.
   * @default false
   */
  shouldEventRequireResource: PropTypes.bool,
  /**
   * Whether the component should display the current time indicator.
   * @default true
   */
  showCurrentTimeIndicator: PropTypes.bool,
  /**
   * The props used for each component slot.
   * @default {}
   */
  slotProps: PropTypes.object,
  /**
   * Overridable component slots.
   * @default {}
   */
  slots: PropTypes.object,
  /**
   * The system prop that allows defining system overrides as well as additional CSS styles.
   */
  sx: PropTypes.oneOfType([
    PropTypes.arrayOf(PropTypes.oneOfType([PropTypes.func, PropTypes.object, PropTypes.bool])),
    PropTypes.func,
    PropTypes.object,
  ]),
  /**
   * The view currently displayed in the calendar.
   */
  view: PropTypes.oneOf(['agenda', 'day', 'month', 'week']),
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
  viewConfig: PropTypes.shape({
    agenda: PropTypes.shape({
      dayCount: PropTypes.oneOfType([PropTypes.oneOf(['month']), PropTypes.number]),
    }),
    day: PropTypes.shape({
      endTime: PropTypes.number,
      initialScrollTime: PropTypes.number,
      startTime: PropTypes.number,
      timeGridEvents: PropTypes.oneOf(['same-day-only', 'shorter-than-one-day']),
    }),
    week: PropTypes.shape({
      endTime: PropTypes.number,
      initialScrollTime: PropTypes.number,
      startTime: PropTypes.number,
      timeGridEvents: PropTypes.oneOf(['same-day-only', 'shorter-than-one-day']),
    }),
  }),
  /**
   * The views available in the calendar.
   * The `view` and `defaultView` props must be one of them, so set `defaultView` when `views` leaves out `'week'`.
   * @default ["day", "week", "month", "agenda"]
   */
  views: PropTypes.arrayOf(PropTypes.oneOf(['agenda', 'day', 'month', 'week']).isRequired),
  /**
   * The date currently used to determine the visible date range.
   */
  visibleDate: PropTypes.instanceOf(Date),
  /**
   * The IDs of the resources currently visible.
   * A resource is visible if it is not included in this object or if it is included with `true` value.
   */
  visibleResources: PropTypes.object,
} as any;

export { EventCalendarPremium };

interface EventCalendarPremiumComponent {
  <TEvent extends object, TResource extends object>(
    props: EventCalendarPremiumProps<TEvent, TResource> & {
      ref?: React.ForwardedRef<HTMLDivElement>;
    },
  ): React.JSX.Element;
  propTypes?: any;
}
