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

```tsx
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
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

<EventTimelinePremium features={features} dataSource={dataSource} />;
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
While a new range loads, the Event Timeline displays skeletons.
When the events are already loaded, return `{ events }` directly instead of a promise, and they show at once.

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
The `dependencies` are empty unless they come from the data source, see [Dependencies](#dependencies).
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
When the change was made outside of the dialog, the errors are displayed over the Event Timeline.

Move an event of the demo over another one of the same room, or change its time in the dialog.

{{"demo": "RejectChanges.js", "bg": "inline", "defaultCodeOpen": false}}

### Conflicts between users

Add a custom property to your events with their version, and compare the one of `previousModel` with the saved one on the server.
When it's different, another user changed the event: reject the change, and the Event Timeline loads the current events.
Otherwise, return the saved events in the `updated` list with their new version, so the next change is compared with it.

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
A dependency that the user adds, edits, or removes is in `changes.dependencies`, in the same three lists as the events.
Save it in `persist()`, and return the created ones in `dependencies.created` if your server gives its own ids.
The events moved by a dependency are saved in the same `persist()` call.
Only the loaded events are moved: if a dependency can point to an event out of the range, move it on the server, and return it in the `updated` list.
Check there too that a new dependency doesn't create a cycle through events that are not loaded.
With the `dependencies` prop instead, the dependencies are not part of the saved change: deleting an event calls `onDependenciesChange` at once, even if `persist()` then rejects the deletion.
Move an event of the demo to see the ones that depend on it saving together.

{{"demo": "DataSourceDependencies.js", "bg": "inline", "defaultCodeOpen": false}}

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
    <EventTimelinePremium
      features={features}
      dataSource={dataSource}
      defaultVisibleDate={visibleDate}
      displayTimezone="Europe/Paris"
    />
  );
}
```

The `range` must cover the visible one, otherwise the Event Timeline loads its events as usual.
It depends on the preset and the timezone.
It starts at the visible date, or at the start of its week, month, or year with the `dayAndWeek`, `monthAndYear`, and `year` presets, and lasts from 4 days with `dayAndHour` to 30 years with `year`.
Load a slightly wider one.
Add the `dependencies` too when the data source has `capabilities.dependencies`.
The Event Timeline renders its events in the browser, once it knows its size.
Then `getEvents()` is called after the first render to load them again.
Without `createCachedDataSource()`, return those events from `getInitialEvents()`.

Pass the visible date and the `displayTimezone` prop from the server, so the server and the browser display the same days.
With Next.js, load the events in `getEvents()` from a route handler: server functions run one after the other, so a load would wait for the changes being saved.

## Realtime updates

Add a `subscribe()` method to load the events again when they change outside of the Event Timeline.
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

When `getEvents()` or `getDependencies()` rejects, the Event Timeline displays an error with a button to load the events again.
When `persist()` throws or rejects, the error is displayed in the event dialog if it is open, or over the Event Timeline.
There, it has a button to save the change again, except for a created event.

The server can have saved a created event before failing.
When the user saves it again from the dialog, it has the same UUID: store it to recognize an event that is already saved.

The original error is logged to the console.
You can translate the messages with the `loadingError`, `savingError`, `retryButtonLabel`, and `somethingWentWrongError` keys of the `localeText` prop.

Use the toggle button to simulate a server error.

{{"demo": "ErrorHandling.js", "bg": "inline", "defaultCodeOpen": false}}
