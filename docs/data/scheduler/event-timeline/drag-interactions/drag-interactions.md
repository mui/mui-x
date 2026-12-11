---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventTimelinePremium
---

# Event Timeline - Drag interactions

<p class="description">Let users move events to another time or resource and resize them by dragging, and drag events into and out of the Event Timeline.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

Users can drag an event to move it to another time slot or resource, and drag its start or end edge to resize it.
Both are enabled by default:

{{"demo": "BasicDragAndDrop.js", "bg": "inline", "defaultCodeOpen": false}}

An all-day event dropped on the timeline stays all-day, on whole days.

## Disable event dragging

Pass `areEventsDraggable={false}` to disable event dragging:

```tsx
<EventTimelinePremium areEventsDraggable={false} />
```

{{"demo": "DisableDragging.js", "bg": "inline", "defaultCodeOpen": false}}

## Disable event resizing

Pass `areEventsResizable={false}` to disable event resizing:

```tsx
<EventTimelinePremium areEventsResizable={false} />
```

{{"demo": "DisableResizing.js", "bg": "inline", "defaultCodeOpen": false}}

Set the `areEventsResizable` prop to `"start"` or `"end"` to enable resizing only for one side:

```tsx
<EventTimelinePremium areEventsResizable="end" />
```

To prevent date changes from the event dialog as well, leave `EventDialogDateTimeSection` out of the [`eventDialogGeneralTab` slot](/x/react-scheduler/components/event-dialog/#reordering-and-omitting-sections).
This removes the date, time, and all-day fields for every event, including new ones.

## Only disable on some events

### Per event

Use the `draggable` property on the event model to prevent an event from being dragged to a different time slot:

```ts
const event = {
  // ...other properties
  draggable: false,
};
```

Use the `resizable` property on the event model to prevent an event from being resized by dragging its start or end edge:

```ts
const event = {
  // ...other properties
  resizable: false,
};
```

### Per resource

Use the `areEventsDraggable` property on the resource model to prevent dragging a resource's events to a different time slot:

```ts
const resource = {
  // ...other properties
  areEventsDraggable: false,
};
```

Use the `areEventsResizable` property on the resource model to prevent resizing a resource's events by dragging their start or end edge:

```ts
const resource = {
  // ...other properties
  areEventsResizable: false,
};
```

### Priority order

The priority order for drag and resize behavior is:

1. The `draggable` and `resizable` properties assigned to the event
2. The `areEventsDraggable` and `areEventsResizable` properties assigned to the event's resource
3. The `areEventsDraggable` and `areEventsResizable` props assigned to the Event Timeline

:::success
If a property isn't defined on the resource, the closest ancestor resource with that property defined takes precedence.
:::

For example, with the following code, the `"work"` resource disables dragging for its events, and `"event-3"` enables it again:

```tsx
function App() {
  const resources = [
    { id: 'work', title: 'Work', areEventsDraggable: false },
    { id: 'personal', title: 'Personal' },
  ];

  const events = [
    { id: 'event-1', resource: 'work' },
    { id: 'event-2', resource: 'personal' },
    { id: 'event-3', resource: 'work', draggable: true },
  ];

  return <EventTimelinePremium resources={resources} events={events} />;
}
```

## External drag and drop

Use the `canDragEventsFromTheOutside` and `canDropEventsToTheOutside` props to let users drag events between the Event Timeline and the rest of your app:

- With `canDragEventsFromTheOutside`, users can drop a `StandaloneEvent` into the Event Timeline. The drop creates an event from the `data` prop of the `StandaloneEvent`.
- With `canDropEventsToTheOutside`, users can drag events out of the Event Timeline. Remove the event from `events` when your app receives the drop, as in the demo below.

{{"demo": "ExternalDragAndDrop.js", "bg": "inline", "defaultCodeOpen": false}}
