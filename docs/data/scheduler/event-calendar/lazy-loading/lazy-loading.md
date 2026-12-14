---
productId: x-scheduler
title: Event Calendar - Lazy loading events
packageName: '@mui/x-scheduler-premium'
githubLabel: 'scope: scheduler'
components: EventCalendarPremium
---

# Event Calendar - Lazy loading events [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

<p class="description">Fetch events on demand as users navigate dates and views.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

Use the `dataSource` prop to fetch events on demand as users navigate between dates and views, instead of passing them all to the `events` prop.

## Basic usage

Pass a `dataSource` object with two methods to the Event Calendar:

- `getEvents(start, end)` returns a promise that resolves with the events between `start` and `end`. The Event Calendar calls it when the visible dates change.
- `persistEvents({ created, updated, deleted })` saves the events that users create, update, or delete, and returns a promise that resolves with `{ success: true }`.

```tsx
<EventCalendarPremium
  dataSource={{
    getEvents: async (start, end) => fetchEventsFromServer(start, end),
    persistEvents: async ({ created, updated, deleted }) => {
      // Persist changes to the server
      return { success: true };
    },
  }}
/>
```

`start` and `end` are instants that bound the visible days in the timezone of the `displayTimezone` prop.
Compare them with the instants of your events, or read their days in that timezone: in the timezone of the browser, they can fall on other days.
The `start` and `end` of an all-day event are `YYYY-MM-DD` dates, and `end` is the day after its last day: compare them with the days of the range in that timezone.
Return the recurring events that have occurrences in the range, even when their first occurrence is before `start`.

The Event Calendar caches the fetched ranges: navigating back to a loaded range doesn't call `getEvents()` again, and extending a loaded range only requests the new days.
In the Agenda view, when the `showEmptyDaysInAgenda` preference is `false`, the Event Calendar requests the 180 days from the visible date to find the next days with events.
When `viewConfig.agenda.dayCount` is `'month'`, it requests the visible month instead.

{{"demo": "BasicDataSource.js", "bg": "inline", "defaultCodeOpen": false}}

:::info
The demos on this page use a fake server utility to simulate asynchronous data fetching.
In a real-world scenario, you would replace it with your own server-side data fetching logic.
:::

## Error handling

When `getEvents()` rejects, the Event Calendar shows an alert with a generic message and logs the original error to the console.
The same happens when `persistEvents()` rejects or resolves with `{ success: false }`, and the Event Calendar keeps the events as they were.
Use the `somethingWentWrongError` key of the `localeText` prop to translate the message.

Turn on **Fail requests** in the demo below, then navigate to dates you haven't visited yet.

{{"demo": "ErrorHandling.js", "bg": "inline", "defaultCodeOpen": false}}
