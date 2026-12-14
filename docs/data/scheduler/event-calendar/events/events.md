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

Use the [`eventModelStructure`](#store-data-in-custom-properties) prop to switch the resource between several fields:

{{"demo": "DynamicResourceProperty.js", "bg": "inline", "defaultCodeOpen": false}}

### All day

Use the `allDay` property to define an event as all-day.
An all-day event has no time and no timezone: it covers whole days, the same ones wherever it is displayed.
Its `start` and `end` are `YYYY-MM-DD` dates, and `end` is exclusive: the day after the last day.

```ts
const event = {
  // ...other properties
  start: '2025-07-04',
  end: '2025-07-05', // July 4th only
  allDay: true,
};
```

{{"demo": "AllDay.js", "bg": "inline", "defaultCodeOpen": false}}

Without `allDay: true`, the same dates make a 24-hour timed event, from midnight in the event's timezone.
Write the `exDates` of a recurring all-day event as `YYYY-MM-DD` dates, and the `until` of its rule as a date.
The occurrences the Scheduler provides end at the start of the day after the last day too: see [Reading occurrence dates](/x/react-scheduler/timezone/#reading-occurrence-dates).

The Scheduler throws an error when the `start`, `end`, or `exDates` of an all-day event aren't `YYYY-MM-DD` dates, even a date-time at midnight like `2025-07-04T00:00:00`.
It also throws when the `end` isn't after the `start`.

In the Day and Week views, all-day events are rendered in the day grid above the time grid.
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

{{"demo": "ColorPalettes.js", "bg": "inline", "defaultCodeOpen": false}}

An event takes its color from, in order of priority:

1. The `color` property of the event.
2. The `eventColor` property of its resource, or of the closest parent resource that has one. An event with several resources uses the first one in its `resource` array.
3. The `eventColor` prop of the Event Calendar, `'teal'` by default.

### Class name

Use the `className` property to apply custom CSS styles to an event:

```ts
const event = {
  // ...other properties
  className: 'highlighted-event',
};
```

{{"demo": "ClassNameProperty.js", "bg": "inline", "defaultCodeOpen": false}}

The class is applied to the root element of each event.

### Link

Use the `href` property to render an event as a link, for example to the page of the order it represents:

```ts
const event = {
  // ...other properties
  href: '/orders/1042',
  readOnly: true,
};
```

Make the event [read-only](/x/react-scheduler/event-calendar/editing/#read-only) too: an editable event ignores its `href`.
Clicking a link event follows its `href`, and right-clicking it opens the browser's context menu.
Use the `data-link` attribute to style link events.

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
};
```

Set it to `"start"` or `"end"` to enable resizing only for one side:

```ts
const event = {
  // ...other properties
  resizable: 'end',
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

Pass the `recurringEvents` feature to the `features` prop of `EventCalendarPremium` to expand recurring events:

```tsx
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';

<EventCalendarPremium features={{ recurringEvents: recurringEventsFeature }} />;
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

Declare a `setter` for each property you want users to edit.
A property with a `getter` but no `setter` is read-only.
Without a `setter` for `start` or `end`, users can't drag or create events, can only resize the other edge, and can't save an occurrence of a recurring event with the **Only this event** or **This and following events** scope.

## Event constraints 🚧

:::warning
This feature isn't available yet, but it is planned—you can 👍 upvote [this GitHub issue](https://github.com/mui/mui-x/issues/21582) to help us prioritize it.
Please don't hesitate to leave a comment there to describe your needs, especially if you have a use case we should address or you're facing specific pain points with your current solution.
:::

With this feature, users would be able to define constraints on events, such as restricting them to specific time ranges or resources.
