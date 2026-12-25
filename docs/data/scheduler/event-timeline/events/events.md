---
productId: x-scheduler
packageName: '@mui/x-scheduler-premium'
githubLabel: 'scope: scheduler'
components: EventTimelinePremium
---

# Event Timeline - Events

<p class="description">Configure event properties including color, timezone, recurrence, and custom data mapping.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Event properties

### Resource

Use the `resource` property to link an event to its resource:

```ts
const event = {
  // ...other properties
  resource: 'work',
};
```

#### Dynamic resource

Use the [`eventModelStructure`](#store-data-in-custom-properties) property to switch the resource between several fields:

{{"demo": "DynamicResourceProperty.js", "bg": "inline", "defaultCodeOpen": false}}

### All day

Use the `allDay` property to define an event as all-day.
An all-day event has no time and no timezone: it covers whole days, the same ones wherever it is displayed.
Its `start` and `end` are `YYYY-MM-DD` dates, and `end` is exclusive: the day after the last day.
On a timed event, a `YYYY-MM-DD` string is midnight of that day in the event's timezone: an event with these dates but without `allDay: true` is a 24-hour timed event.

```ts
const event = {
  // ...other properties
  start: '2025-07-04',
  end: '2025-07-05', // July 4th only
  allDay: true,
};
```

{{"demo": "AllDay.js", "bg": "inline", "defaultCodeOpen": false}}

The occurrences the Scheduler provides end at the start of the day after the last day too: see [Reading occurrence dates](/x/react-scheduler/timezone/#reading-occurrence-dates).
The `exDates` and the `until` of the rule of a recurring all-day event are dates as well.
The `timezone` property of an all-day event doesn't move its dates: it's only used to read a date-time `until` as its date. When the event becomes timed, its `timezone` becomes the display timezone.
A timed event made all-day without new dates keeps the dates of its timezone: its recurrence rule and exception dates stay valid, and a date-time `until` becomes the last date it covers.

The Scheduler does not render an all-day event that does not follow this format, and logs an error in the console during development:

- a `start` or `end` that is not a `YYYY-MM-DD` date, a date-time like `2025-07-04T00:00:00` included;
- an `end` on or before the `start`, which covers no day.

An exception date of an all-day series that is not a `YYYY-MM-DD` date is ignored, with an error in the console as well.

### Timezone

Use the `timezone` property to specify the timezone for an event's dates:

```ts
const event = {
  // ...other properties
  timezone: 'America/New_York',
};
```

See [Timezone](/x/react-scheduler/timezone/) for details.

### Color

Use the `color` property to define an event's color:

```ts
const event = {
  // ...other properties
  color: 'lime',
};
```

The available color palettes are shown below:

{{"demo": "ColorPalettes.js", "bg": "inline", "defaultCodeOpen": false}}

:::info
Event colors can also be defined on the resources or at the component level.
The effective color resolves in the following order:

1. The `color` property assigned to the event

```tsx
<EventTimelinePremium events={[{ id: '1', title: 'Event 1', color: 'pink' }]} />
```

2. The `eventColor` property assigned to the event's resource

```tsx
<EventTimelinePremium
  resources={[{ id: '1', title: 'Resource 1', eventColor: 'pink' }]}
/>
```

3. The `eventColor` prop assigned to the Event Timeline

```tsx
<EventTimelinePremium eventColor="pink" />
```

4. The default color palette, `"teal"`

:::

### Class name

Use the `className` property to apply custom CSS styles to an event:

```ts
const event = {
  // ...other properties
  className: 'highlighted-event',
};
```

{{"demo": "ClassNameProperty.js", "bg": "inline", "defaultCodeOpen": false}}

When defined, it applies to the event root DOM element across all views.

### Link

Use the `href` property to render an event as a link, for example to the page of the order it represents:

```ts
const event = {
  // ...other properties
  href: '/orders/1042',
  readOnly: true,
};
```

The event must be [read-only](/x/react-scheduler/event-timeline/editing/#read-only), otherwise the `href` is ignored.
A link event doesn't open the event dialog or the context menu, and has a `data-link` attribute to style it.

To build the URL from other fields of your model, use the `eventModelStructure` prop:

```ts
const eventModelStructure = {
  href: { getter: (event) => `/orders/${event.orderId}` },
};
```

### Drag interactions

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
  resizable: "start" // only the start edge is draggable.
  resizable: "end" // only the end edge is draggable.
};
```

See [Drag interactions](/x/react-scheduler/event-timeline/drag-interactions/) for details.

### Read-only

Use the `readOnly` property to prevent an event from being modified:

```ts
const event = {
  // ...other properties
  readOnly: true,
};
```

See [Editing—Read-only](/x/react-scheduler/event-timeline/editing/#read-only) for details.

### Recurring events

Use the `rrule` property to define an event's recurring rule:

```ts
const event = {
  // ...other properties
  rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TH',
};
```

The Event Timeline expands recurring events only when the `recurringEvents` feature is enabled through the `features` prop:

```tsx
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';

<EventTimelinePremium features={{ recurringEvents: recurringEventsFeature }} />;
```

See [Recurring events](/x/react-scheduler/recurring-events/) for details.

## Store data in custom properties

Use the `eventModelStructure` prop to define how to read and write event properties when your data doesn't match the expected model:

```tsx
const eventModelStructure = {
  title: {
    getter: (event) => event.name,
    setter: (event, newValue) => {
      event.name = newValue;
      return event;
    },
  },
};

function Timeline() {
  return (
    <EventTimelinePremium
      events={[{ name: 'Event 1' /** ... */ }]}
      eventModelStructure={eventModelStructure}
    />
  );
}
```

{{"demo": "TitleProperty.js", "bg": "inline", "defaultCodeOpen": false}}

A property with a `getter` but no `setter` is read-only, even if the getter reads the built-in property.
The Event Timeline assigns a generated `id` to new events. If you store the ID under another name, provide an `id` setter.

The `start` and `end` setters receive a string.
See [Timezone—Creating an event](/x/react-scheduler/timezone/#creating-an-event) for its format on a new event, and [Timezone—Editing an event](/x/react-scheduler/timezone/#editing-an-event) on an edited one.

When `start` or `end` is read-only, users can't drag or create events, and they can resize only the other edge.
The Event Timeline also rejects edits to **Only this event** or **This and following events** that require a new event.
With [dependencies](/x/react-scheduler/event-timeline/dependencies/), the Event Timeline rejects the entire change if it would move a read-only date.

When `resource` is read-only, users can move and resize events within their row, but they can't move events to another row, create events in a row, or drop external events into it.

When `allDay` is read-only, use a preset with hours to create events.
For external drops on a preset without hours, set `allDay: false` on the external event.

To edit or delete individual occurrences, provide a setter for `exDates` if you define a getter for it.
For **This and following events**, provide a setter for `rrule` if you define a getter for it.

## Custom event content

Use the `timelineEventContent` slot to replace the text rendered inside an event block.
The slot receives the `occurrence`, the `resource` of the row it is rendered in and the `variant` of the block.
It also receives `eventModel`, the event as it was provided in the `events` prop or by the `dataSource`, to read the custom fields that the `occurrence` doesn't carry.
It is placed inside the block, so the block keeps its geometry, its drag and resize handles, and its role: a button, or a link for a read-only event with an `href`.

{{"demo": "EventContentSlot.js", "bg": "inline", "defaultCodeOpen": false}}

The slot also renders in the placeholder that previews a drag, a resize or a creation, with `variant` set to `"placeholder"` and an `occurrence` carrying the pending dates.
The placeholder of a creation or of a drag from the outside matches no event yet, so its `eventModel` is `null`.

The slot doesn't change the accessible name of the event, which is built from its title, dates, resource, and recurrence.
To announce the details the slot adds, pass `getEventAriaLabel`: it receives the `occurrence`, its `eventModel`, the row `resource` and the `defaultAriaLabel`, and returns the name to use.
The demo above appends the ticket code to the default name.
The block is a button or a link, so keep the content presentational (text, icons, a tooltip) rather than adding links or buttons of its own.

### Typing custom slot props

Pass extra props to the slot through `slotProps.timelineEventContent` and type them by augmenting the `TimelineEventContentPropsOverrides` interface:

```tsx
declare module '@mui/x-scheduler-premium/models' {
  interface TimelineEventContentPropsOverrides {
    showCode?: boolean;
  }
}

<EventTimelinePremium
  slots={{ timelineEventContent: EventContent }}
  slotProps={{ timelineEventContent: { showCode: true } }}
/>;
```

## Event constraints 🚧

:::warning
This feature isn't available yet, but it is planned—you can 👍 upvote [this GitHub issue](https://github.com/mui/mui-x/issues/21582) to help us prioritize it.
Please don't hesitate to leave a comment there to describe your needs, especially if you have a use case we should address or you're facing specific pain points with your current solution.
:::

With this feature, users would be able to define constraints on events, such as restricting them to specific time ranges or resources.
