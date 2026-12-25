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

Instead of loading all events upfront, you can use the `dataSource` prop to fetch events on demand as the user navigates between dates and views.
The `dataSource.getEvents()` method runs whenever the visible date range changes, fetching only the events needed for the current view.

## Basic usage

Add `dataSourceFeature` to the `features` prop, and pass a `dataSource` object with a `getEvents()` method to load the events.
Add `capabilities.editing.persist()` to save the changes of the users: without it, the Event Calendar is read-only.

```tsx
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import {
  createCachedDataSource,
  dataSourceFeature,
} from '@mui/x-scheduler-premium/data-source';
import type { SchedulerEvent } from '@mui/x-scheduler-premium/models';

const features = { dataSource: dataSourceFeature };

const dataSource = createCachedDataSource<SchedulerEvent>({
  getEvents: async ({ query, signal }) => {
    const events = await fetchEvents(query.range.start, query.range.end, { signal });
    return { events };
  },
  capabilities: {
    editing: {
      persist: async ({ changes }) => {
        const { created } = await saveChanges(changes);
        return { action: 'accept', events: { created } };
      },
    },
  },
});

<EventCalendarPremium features={features} dataSource={dataSource} />;
```

Create the data source outside of the component or memoize it: an inline one loads the events again each time the parent renders.
The `events` and `onEventsChange` props are ignored.
Load the resources yourself, and pass them to the `resources` prop.

{{"demo": "BasicDataSource.js", "bg": "inline", "defaultCodeOpen": false}}

:::info
The demos on this page use a fake server utility to simulate asynchronous data fetching.
In a real-world scenario, you would replace it with your own server-side data fetching logic.
:::

## Loading events

Return every event that overlaps `query.range`: the ones that end after `start` and start before `end`.
Return a recurring event once, with its `rrule`.
It can have started long before the range, so compare the whole series instead of its first occurrence:

```text
SELECT * FROM events
WHERE (rrule IS NULL AND start_date < :end AND end_date > :start)
  OR (rrule IS NOT NULL AND start_date < :end AND (series_end IS NULL OR series_end > :start))
```

In this example, `series_end` is the end of the last occurrence, computed when the event is saved, and `NULL` when the series never ends.

The range covers the visible days of `query.displayTimezone`, and its `end` is excluded.
Compare the dates of all-day events, such as `2025-07-04`, with the days of the range in that timezone.

The `signal` is aborted when the user leaves the range before the response arrives.
While a new range loads, the Event Calendar displays skeletons.
When the events are already loaded, return `{ events }` directly instead of a promise, and they show at once.

When `showEmptyDaysInAgenda` is `false`, the agenda view requests the 180 days starting from the visible date, to find the next days with events.

## Saving changes

`persist()` receives the `changes` of the user:

```ts
{
  events: {
    created: [event],
    updated: [{ model: event, previousModel: event }],
    deleted: [event],
  },
  dependencies: { created: [], updated: [], deleted: [] },
}
```

The `previousModel` is the last version of the event that was loaded or saved.
The `dependencies` are always empty in the Event Calendar.
Moving, resizing, or deleting an event shows at once, and a change made in the event dialog shows once it is accepted.
The changes are saved one after the other, so make a request that takes too long fail, for example with `AbortSignal.timeout()`.

What `persist()` returns decides what happens next:

| Result                       | Effect                                                                                       |
| :--------------------------- | :------------------------------------------------------------------------------------------- |
| Nothing                      | The change is saved as it was sent.                                                          |
| `{ action: 'accept', … }`    | The change is saved. The returned `created` and `updated` events replace the ones on screen. |
| `{ action: 'reject', … }`    | The change is undone, its errors are displayed, and the events load again.                   |
| `{ action: 'discard' }`      | The change is undone without an error.                                                       |
| The method throws or rejects | The change is undone, a generic error is displayed, and the events load again.               |

A created event has a UUID as its id.
If your server gives its own ids, return the complete created events in the order you received them, like in the first example.
The `updated` list can also hold other events that the server changed.

With a REST API, throw when a response is not successful, as `fetch()` only rejects when the network fails:

```tsx
const send = async (method: string, path: string, event?: object) => {
  const response = await fetch(`/api/events${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: event && JSON.stringify(event),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`The request failed with the status ${response.status}.`);
  }
  return response;
};

persist: async ({ changes: { events } }) => {
  await Promise.all([
    ...events.updated.map(({ model }) => send('PATCH', `/${model.id}`, model)),
    ...events.deleted.map(({ id }) => send('DELETE', `/${id}`)),
  ]);
  const created = await Promise.all(
    events.created.map(async (event) => (await send('POST', '', event)).json()),
  );
  return { action: 'accept', events: { created } };
},
```

Editing a recurring event can update the series and create an event at once.
Save the changes in a single request and transaction if your server supports it, so they never end up half saved.

### Rejecting a change

Reject a change that the server refuses, for example because the room is already booked, with the reasons to show:

```tsx
return {
  action: 'reject',
  errors: {
    message: 'The room is already booked.',
    fields: { start: 'Pick another time.' },
  },
};
```

The event dialog stays open until the server answers.
When the change is rejected, it keeps what the user wrote, and shows the `fields` errors next to the fields of those event properties, or at the bottom when they have no field.
When the change was made outside of the dialog, the errors are displayed over the Event Calendar.

Move an event of the demo over another one of the same room, or change its time in the dialog.

{{"demo": "RejectChanges.js", "bg": "inline", "defaultCodeOpen": false}}

### Conflicts between users

Add a custom property to your events with their version, and compare the one of `previousModel` with the saved one on the server.
When it's different, another user changed the event: reject the change, and the Event Calendar loads the current events.
Otherwise, return the saved events in the `updated` list with their new version, so the next change is compared with it.

## Filtering events

Read the filter in `getEvents()`, and call `dataSource.invalidate()` when it changes:

```tsx
const filterRef = React.useRef('all');
const [dataSource] = React.useState(() =>
  createCachedDataSource<SchedulerEvent>({
    getEvents: async ({ query, signal }) => ({
      events: await fetchEvents(query.range, filterRef.current, { signal }),
    }),
  }),
);

const handleFilterChange = (filter: string) => {
  filterRef.current = filter;
  dataSource.invalidate();
};
```

## Caching

`createCachedDataSource()` keeps the ranges it loaded for five minutes, or for the `ttl` option in milliseconds.
It only requests the days that are missing, and when the user goes through several ranges in a row, it skips the ones in between.
Pass the same object to several components to share the events between them.
If `eventModelStructure` reads the id from another property, pass the `getEventId` option.

Pass the object directly, without `createCachedDataSource()`, to load the whole range on every navigation, for example when your requests are already cached.

When another part of your app changes the events, call `dataSource.invalidate()` to load them again.
For example, with TanStack Query:

```tsx
const mutation = useMutation({
  mutationFn: saveEvent,
  onSuccess: () => dataSource.invalidate(),
});
```

### Server-side rendering

Use the `initialData` option to display events that you loaded on the server, without a loading state:

```tsx
'use client';

function Schedule({ events, range, visibleDate }) {
  const [dataSource] = React.useState(() =>
    createCachedDataSource(
      { getEvents, capabilities: { editing: { persist } } },
      { initialData: { events, range } },
    ),
  );

  return (
    <EventCalendarPremium
      features={features}
      dataSource={dataSource}
      defaultVisibleDate={visibleDate}
      displayTimezone="Europe/Paris"
    />
  );
}
```

The `range` must cover the visible one, otherwise the Event Calendar loads its events as usual.
It depends on the view and the timezone, so load a wider one, for example the month of the visible date with the one before and the one after, or 180 days after the visible date for an agenda view without its empty days.
Then `getEvents()` is called after the first render to load them again.
Without `createCachedDataSource()`, return those events from `getInitialEvents()`.

Pass the visible date and the `displayTimezone` prop from the server, so the server and the browser display the same days.
With Next.js, load the events in `getEvents()` from a route handler: server functions run one after the other, so a load would wait for the changes being saved.

## Realtime updates

Add a `subscribe()` method to load the events again when they change outside of the Event Calendar.
Ignore the events you don't know, as others can be added:

```tsx
subscribe: (event, listener) => {
  if (event !== 'change') {
    return () => {};
  }
  const handleChange = () => listener();
  socket.on('events-changed', handleChange);
  return () => socket.off('events-changed', handleChange);
},
```

## Error handling

When `getEvents()` rejects, the Event Calendar displays an error with a button to load the events again.
When `persist()` throws or rejects, the error is displayed in the event dialog if it is open, or over the Event Calendar.
There, it has a button to save the change again, except for a created event.

The server can have saved a created event before failing.
When the user saves it again from the dialog, it has the same UUID: store it to recognize an event that is already saved.

The original error is logged to the console.
You can translate the messages with the `loadingError`, `savingError`, `retryButtonLabel`, and `somethingWentWrongError` keys of the `localeText` prop.

Use the toggle button to simulate a server error.

{{"demo": "ErrorHandling.js", "bg": "inline", "defaultCodeOpen": false}}
