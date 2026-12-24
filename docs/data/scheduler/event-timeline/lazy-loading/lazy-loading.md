---
productId: x-scheduler
packageName: '@mui/x-scheduler-premium'
githubLabel: 'scope: scheduler'
components: EventTimelinePremium
---

# Event Timeline - Lazy loading events

<p class="description">Fetch events on demand as users navigate dates and presets.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

Instead of loading all events upfront, you can use the `dataSource` prop to fetch events on demand as the user navigates between dates and presets.
The `dataSource.getEvents()` method is called whenever the visible date range changes, so only the events needed for the current preset are fetched.

## Basic usage

Add `dataSourceFeature` to the `features` prop, and pass a `dataSource` object with a `getEvents()` method to load the events.
Add `capabilities.editing.persist()` to save the changes of the users: without it, the Event Timeline is read-only.
Create it outside of the component or memoize it: a new object is a new data source, so with an inline one the Event Timeline loads its events in a loop.

```tsx
import {
  createCachedDataSource,
  dataSourceFeature,
} from '@mui/x-scheduler-premium/data-source';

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

<EventTimelinePremium features={features} dataSource={dataSource} />;
```

`createCachedDataSource()` reuses the ranges that are already loaded.
If your app has its own cache, pass the object directly instead: see [Caching](#caching).

The `events` and `onEventsChange` props are ignored: the events come from the data source, which also saves the changes.
Load the resources yourself, and pass them to the `resources` prop.

{{"demo": "BasicDataSource.js", "bg": "inline", "defaultCodeOpen": false}}

:::info
The demos on this page use a fake server utility to simulate asynchronous data fetching.
In a real-world scenario, you would replace it with your own server-side data fetching logic.
:::

## Loading events

Return every event that overlaps `query.range`: the ones that end after `start` and start before `end`.
Return a recurring event once, with its `rrule`, when one of its occurrences can be in the range.
It can have started long before the range, so compare the whole series instead of its first occurrence:

```text
SELECT * FROM events
WHERE (rrule IS NULL AND start_date < :end AND end_date > :start)
  OR (rrule IS NOT NULL AND start_date < :end AND (series_end IS NULL OR series_end > :start))
```

In this example, `series_end` is the end of the last occurrence, computed when the event is saved, and `NULL` when the series never ends.
You can return a series without any occurrence in the range: nothing is displayed for it.

The `start` and `end` of the range are instants that bound the visible days of `displayTimezone`, `end` being excluded.
Compare them with the instants of your events, or read their days in `query.displayTimezone`, as the timezone of the server can put them on other days.
The `start` and `end` of an all-day event are `YYYY-MM-DD` dates, `end` being the day after its last day: compare them with the dates of the range in `query.displayTimezone`.

The `signal` is aborted when the user leaves the range before the response arrives.
While a new range loads, the Event Timeline displays skeletons instead of the events.
When the events are already loaded, return `{ events }` directly instead of a promise, and they show at once.

## Saving changes

`persist()` receives the `changes`: the whole events that are created, updated, and deleted.

```ts
{
  events: { created: [], updated: [], deleted: [] },
  dependencies: { created: [], updated: [], deleted: [] },
}
```

Moving, resizing, or deleting an event shows at once, and a change made in the event dialog shows once it is accepted.
Until it settles, the events have the `data-pending` attribute, and stripes when the save is not immediate.
They can still be edited: the changes are saved one after the other.

What it returns decides what happens next:

| Result                       | Effect                                                                         |
| :--------------------------- | :----------------------------------------------------------------------------- |
| Nothing                      | The change is saved as it was sent. A created event keeps its id.              |
| `{ action: 'accept', … }`    | The change is saved with the values of the server, for example its ids.        |
| `{ action: 'reject', … }`    | The change is undone, its errors are displayed, and the events load again.     |
| `{ action: 'discard' }`      | The change is undone without an error, and the events load again.              |
| The method throws or rejects | The change is undone, a generic error is displayed, and the events load again. |

A created event has a UUID as its id, and a copied event has the custom properties of the original.
If your server gives its own ids, return the complete created events in the order you received them:

```tsx
persist: async ({ changes }) => {
  const { created } = await saveChanges(changes);
  return { action: 'accept', events: { created } };
},
```

The `updated` list can also hold other events that the server changed.
The next changes wait for a save to settle, so make a request that takes too long fail, for example with `AbortSignal.timeout()`.
Reject or discard a change on an event that no longer exists: an accepted change is displayed as saved.

With a REST API, throw when a response is not successful, as `fetch()` only rejects when the network fails:

```tsx
const send = async (method: string, path: string, event?: SchedulerEvent) => {
  const response = await fetch(`/api/events${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: event && JSON.stringify(event),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`The request failed with the status ${response.status}.`);
  }
  return response.status === 204 ? undefined : response.json();
};

persist: async ({ changes: { events } }) => {
  await Promise.all([
    ...events.updated.map((event) => send('PATCH', `/${event.id}`, event)),
    ...events.deleted.map((event) => send('DELETE', `/${event.id}`)),
  ]);
  const created = await Promise.all(
    events.created.map((event) => send('POST', '', event)),
  );
  return { action: 'accept', events: { created } };
},
```

Editing a recurring event can update the series and create an event at once.
Save the changes in a single request and transaction if your server supports it, so they never end up half saved.

### Format of the dates

The dates that a user changes keep the format of the original: an instant such as `2025-07-04T14:00:00.000Z`, or a wall time such as `2025-07-04T14:00:00`, to read in the `timezone` of the event.
A new event has instants, or `YYYY-MM-DD` dates when it's an all-day event.
An event separated from a recurring one keeps the format and the `timezone` of the series, and has its id in `extractedFromId`.
When it replaces a single occurrence, the date of this occurrence is also added to the `exDates` of the series.

### Rejecting a change

Reject a change that the server refuses, for example because the room is already booked, with the reasons to show:

```tsx
persist: async ({ changes }) => {
  const { conflict, created } = await saveChanges(changes);
  if (conflict) {
    return {
      action: 'reject',
      errors: {
        message: 'The room is already booked.',
        fields: { start: 'Pick another time.' },
      },
    };
  }
  return { action: 'accept', events: { created } };
},
```

When saving, the event dialog stays open until the server answers.
When the change is rejected, it keeps what the user wrote, and shows the `fields` errors next to the fields of those event properties, or at the bottom when they have no field.
When the change was made by dragging an event, the event goes back, and the errors are displayed over the Event Timeline.

Move an event of the demo over another one of the same room, or change its time in the dialog.

{{"demo": "RejectChanges.js", "bg": "inline", "defaultCodeOpen": false}}

### Dependencies

Add `capabilities.dependencies` to load the dependencies from the data source, instead of passing the `dependencies` prop.
The Event Timeline also needs `dependenciesFeature` in its `features` prop, next to `dataSourceFeature`:

```tsx
capabilities: {
  dependencies: {
    getDependencies: async ({ query, signal }) => {
      const dependencies = await fetchDependencies(query.range, { signal });
      return { dependencies };
    },
  },
  editing: { persist },
},
```

The events and their dependencies show together, once both are loaded.
Return the dependencies with at least one of their events in the range.
The events moved by a dependency are saved in the same `persist()` call.
Only the loaded events are moved: if a dependency can point to an event out of the range, move it on the server, and return it in the `updated` list.
Check there too that a new dependency doesn't create a cycle through events that are not loaded.
Move an event of the demo to see the ones that depend on it saving together.

{{"demo": "DataSourceDependencies.js", "bg": "inline", "defaultCodeOpen": false}}

### Conflicts between users

Add a custom property to your events with their version, and compare it on the server with the saved one.
When it's different, another user changed the event: reject the change, and the Event Timeline loads the current events.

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
Without it, every navigation loads the whole range again.

If `eventModelStructure` reads the id from another property, pass the `getEventId` option.
Call `dataSource.invalidate()` to forget the loaded ranges and load the visible one again.
Pass the same object to several components to share the events between them.

If your app already has a cache, such as TanStack Query, use it in `getEvents()` instead of `createCachedDataSource()`:

```tsx
const STALE_TIME = 10_000;

const dataSource: SchedulerDataSource<SchedulerEvent> = {
  getEvents: ({ query, signal }) => {
    const queryKey = ['events', query];
    const state = queryClient.getQueryState<{ events: SchedulerEvent[] }>(queryKey);
    if (
      state?.data &&
      !state.isInvalidated &&
      Date.now() - state.dataUpdatedAt < STALE_TIME
    ) {
      return state.data;
    }
    return queryClient.fetchQuery({
      queryKey,
      queryFn: async () => ({
        events: await fetchEvents(query.range.start, query.range.end, { signal }),
      }),
      staleTime: STALE_TIME,
    });
  },
  subscribe: (type, listener) => {
    if (type !== 'change') {
      return () => {};
    }
    // Load again when the app invalidates the events.
    return queryClient.getQueryCache().subscribe((event) => {
      if (
        event.type === 'updated' &&
        event.action.type === 'invalidate' &&
        event.query.queryKey[0] === 'events'
      ) {
        listener();
      }
    });
  },
  capabilities: {
    editing: {
      persist: async ({ changes }) => {
        try {
          await saveChanges(changes);
        } finally {
          await queryClient.invalidateQueries({ queryKey: ['events'] });
        }
      },
    },
  },
};
```

Use the whole `query` in the key, so the cache stays correct if other parameters are added to it.
The ranges that are already loaded are returned without a promise, so they show without a loading state.
Once `persist()` settles, `getEvents()` must return the saved events, so invalidate the cache of your app before.
A range requested before the save can keep the previous events until its `staleTime`, so keep it short.

### Server-side rendering

Use the `initialData` option to display events that you loaded on the server, without a loading state.
The Event Timeline renders its events in the browser, once it knows its size.
When the data source has `capabilities.dependencies`, add the `dependencies` too.
The `range` of `initialData` must cover the visible one, otherwise the Event Timeline loads its events as usual.
The visible one depends on the view and the timezone, so load a wider range, for example one month on each side of the visible date:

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
    <EventTimelinePremium
      features={features}
      dataSource={dataSource}
      defaultVisibleDate={visibleDate}
    />
  );
}
```

These events are displayed first, and `getEvents()` is called after the first render to load them again.
They can be old, for example when a router restores the page from its cache.

With Next.js, load the events in `getEvents()` from a route handler instead of a server function.
The browser runs the server functions one after the other, so a load would wait for the changes being saved, and the `signal` could not abort it.

Without `createCachedDataSource()`, return those events from `getInitialEvents()`.
It's only called for the first render, and `getEvents()` still runs after it.

Pass the visible date from the server, and set the `displayTimezone` prop, so the server and the browser display the same days.
The dates without a UTC offset also need the `timezone` property of the event, otherwise each side reads them in its own timezone.

## Realtime updates

Add a `subscribe()` method to load the events again when they change outside of the Event Timeline:

```tsx
subscribe: (type, listener) => {
  if (type !== 'change') {
    return () => {};
  }
  const handleChange = () => listener();
  socket.on('events-changed', handleChange);
  return () => socket.off('events-changed', handleChange);
},
```

Ignore the types you don't know, as others can be added.

## Error handling

When `getEvents()` or `getDependencies()` rejects, the Event Timeline displays an error with a button to load the events again.
When `persist()` throws or rejects, the change is undone, and an error is displayed, in the event dialog if it is open.
The events are then loaded again, as the server can have saved a part of the change.
Outside of the event dialog, the error has a button to save the change again.
The server can have saved a created event before failing: it is sent again with the same temporary id, a UUID, so store this id to recognize an event that is already saved.
When the component is unmounted before `persist()` settles, the error is only logged to the console: show it from `persist()` if the user can leave the page.
You can translate them with the `loadingError`, `savingError`, `retryButtonLabel`, and `somethingWentWrongError` keys of the `localeText` prop.
The original error is logged to the console.
Use the toggle button to simulate a server error.

{{"demo": "ErrorHandling.js", "bg": "inline", "defaultCodeOpen": false}}
