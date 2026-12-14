---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventCalendar, EventCalendarPremium
---

# Event Calendar - Preferences

<p class="description">Customize calendar preferences including time format, weekend visibility, and side panel state.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Initialize the preferences

Use the `defaultPreferences` prop to initialize the preferences:

```tsx
const defaultPreferences = {
  ampm: false,
  showWeekends: false,
  isSidePanelOpen: false,
};

<EventCalendar defaultPreferences={defaultPreferences} />;
```

Available properties:

- `ampm`: Whether the component displays time in 12-hour format with AM/PM. Defaults to the hour cycle of the [date locale](/x/react-scheduler/event-calendar/localization/#date-locale).
- `showWeekends`: Whether the calendar shows weekends. The days of the weekend are those of the [date locale](/x/react-scheduler/event-calendar/localization/#date-locale).
- `showWeekNumber`: Whether the calendar shows the week number.
- `weekStartsOn`: The first day of the week, as an ISO weekday, from `1` (Monday) to `7` (Sunday). Defaults to the first day of the week of the [date locale](/x/react-scheduler/event-calendar/localization/#date-locale).
- `isSidePanelOpen`: Whether the side panel is open.
- `showEmptyDaysInAgenda`: Whether the agenda view shows days with no events. When `false`, the agenda lists the next days that have events, up to 180 days ahead or to the end of the month in the [`'month'` mode](/x/react-scheduler/event-calendar/views/#agenda-view), and shows `localeText.agendaViewEmptyStateLabel` when there are none.

{{"demo": "DefaultPreferences.js", "bg": "inline", "defaultCodeOpen": false}}

Use the `preferences` and `onPreferencesChange` props to control the preferences:

```tsx
const [preferences, setPreferences] = React.useState<
  Partial<EventCalendarPreferences>
>({});

return (
  <EventCalendar preferences={preferences} onPreferencesChange={setPreferences} />
);
```

## Preferences menu

The settings button of the header toolbar opens the preferences menu, where users can change some of these preferences.
Use the `preferencesMenuConfig` prop to choose which items the menu shows:

- `toggleAmpm`: the item that switches between the 12-hour and 24-hour time formats.
- `toggleWeekStartsOn`: the item that changes the first day of the week. It's hidden by default: set it to `true` to show it.
- `toggleWeekendVisibility`: the item that shows or hides the weekends.
- `toggleWeekNumberVisibility`: the item that shows or hides the week number.
- `toggleEmptyDaysInAgenda`: the item that shows or hides the days with no events. It appears in the agenda view.

```tsx
<EventCalendar
  preferencesMenuConfig={{
    toggleWeekendVisibility: false,
    toggleWeekStartsOn: true,
  }}
/>
```

{{"demo": "PreferencesMenu.js", "bg": "inline", "defaultCodeOpen": false}}

Pass `preferencesMenuConfig={false}` to hide the preferences menu.
