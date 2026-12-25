---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventCalendar, EventCalendarPremium
---

# Event Calendar - Events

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

In the day and week views, all-day events are rendered in the day grid above the time grid.
See the `timeGridEvents` option of the [Week view](/x/react-scheduler/event-calendar/views/#week-view) to choose where timed events that cross midnight are rendered.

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
<EventCalendar events={[{ id: '1', title: 'Event 1', color: 'pink' }]} />
```

2. The `eventColor` property assigned to the event's resource

```tsx
<EventCalendar resources={[{ id: '1', title: 'Resource 1', eventColor: 'pink' }]} />
```

3. The `eventColor` prop assigned to the Event Calendar

```tsx
<EventCalendar eventColor="pink" />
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

When defined, it applies to the event root DOM element in all views (Week, Month, Day, and Agenda views).

### Link

Use the `href` property to render an event as a link, for example to the page of the order it represents:

```ts
const event = {
  // ...other properties
  href: '/orders/1042',
  readOnly: true,
};
```

The event must be [read-only](/x/react-scheduler/event-calendar/editing/#read-only), otherwise the `href` is ignored.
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

See [Drag interactions](/x/react-scheduler/event-calendar/drag-interactions/) for details.

### Read-only

Use the `readOnly` property to prevent an event from being modified:

```ts
const event = {
  // ...other properties
  readOnly: true,
};
```

See [Editing—Read-only](/x/react-scheduler/event-calendar/editing/#read-only) for details.

### Recurring events [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

Use the `rrule` property to define an event's recurring rule:

```ts
const event = {
  // ...other properties
  rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TH',
};
```

The Event Calendar expands recurring events only when the `recurringEvents` feature is enabled through the `features` prop.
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

function Calendar() {
  return (
    <EventCalendar
      events={[{ name: 'Event 1' /** ... */ }]}
      eventModelStructure={eventModelStructure}
    />
  );
}
```

{{"demo": "TitleProperty.js", "bg": "inline", "defaultCodeOpen": false}}

A property with a `getter` but no `setter` is read-only, even if the getter reads the built-in property.
The Event Calendar assigns a generated `id` to new events. If you store the ID under another name, provide an `id` setter.

The `start` and `end` setters receive a string.
See [Timezone—Creating an event](/x/react-scheduler/timezone/#creating-an-event) for its format on a new event, and [Timezone—Editing an event](/x/react-scheduler/timezone/#editing-an-event) on an edited one.

When `start` or `end` is read-only, users can't drag or create events, and they can resize only the other edge.
The Event Calendar also rejects edits to **Only this event** or **This and following events** that require a new event.

When `allDay` is read-only, users can move and resize events within the same grid, including timed multi-day events in the day grid.
They can't change an event between timed and all-day or create an event by selecting a day in the day grid or Month view.

To edit or delete individual occurrences, provide a setter for `exDates` if you define a getter for it.
For **This and following events**, provide a setter for `rrule` if you define a getter for it.

## Event constraints 🚧

:::warning
This feature isn't available yet, but it is planned—you can 👍 upvote [this GitHub issue](https://github.com/mui/mui-x/issues/21582) to help us prioritize it.
Please don't hesitate to leave a comment there to describe your needs, especially if you have a use case we should address or you're facing specific pain points with your current solution.
:::

With this feature, users would be able to define constraints on events, such as restricting them to specific time ranges or resources.
