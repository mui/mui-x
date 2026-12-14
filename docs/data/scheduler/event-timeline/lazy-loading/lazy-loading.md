---
productId: x-scheduler
packageName: '@mui/x-scheduler-premium'
githubLabel: 'scope: scheduler'
components: EventTimelinePremium
---

# Event Timeline - Lazy loading events

<p class="description">Fetch events on demand as users navigate dates and presets.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

Use the `dataSource` prop to fetch events on demand as users navigate between dates and presets, instead of passing them all to the `events` prop.

## Basic usage

Pass a `dataSource` object with two methods to the Event Timeline:

- `getEvents(start, end)` returns a promise that resolves with the events between `start` and `end`. The Event Timeline calls it when the visible dates change.
- `persistEvents({ created, updated, deleted })` saves the events that users create, update, or delete, and returns a promise that resolves with `{ success: true }`.

```tsx
<EventTimelinePremium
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

The Event Timeline caches the fetched ranges: navigating back to a loaded range doesn't call `getEvents()` again, and extending a loaded range only requests the new days.

{{"demo": "BasicDataSource.js", "bg": "inline", "defaultCodeOpen": false}}

:::info
The demos on this page use a fake server utility to simulate asynchronous data fetching.
In a real-world scenario, you would replace it with your own server-side data fetching logic.
:::

## Error handling

When `getEvents()` rejects, the Event Timeline shows an alert with a generic message and logs the original error to the console.
The same happens when `persistEvents()` rejects or resolves with `{ success: false }`, and the Event Timeline keeps the events as they were.
Use the `somethingWentWrongError` key of the `localeText` prop to translate the message.

Turn on **Fail requests** in the demo below, then navigate to dates you haven't visited yet.

{{"demo": "ErrorHandling.js", "bg": "inline", "defaultCodeOpen": false}}
