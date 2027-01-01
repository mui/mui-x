---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventCalendar, EventCalendarPremium
---

# Event Calendar - Editing

<p class="description">Configure event creation, editing interactions, and read-only behavior.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Event creation

Use the `eventCreation` prop to customize event creation behavior:

### Disable event creation

Pass `eventCreation={false}` to disable event creation:

```tsx
<EventCalendar eventCreation={false} />
```

### Custom default duration

Pass a custom value to `eventCreation.duration` to change the default duration of newly created events.
The duration is in minutes by default. Use `eventCreation.durationUnit` to set it in `'hour'`, `'day'`, or `'week'`:

```tsx
<EventCalendar eventCreation={{ duration: 2, durationUnit: 'hour' }} />
```

{{"component": "file://./demos/event-creation-duration/index.ts", "bg": "inline", "collapseToEmpty": true}}

### Create event on double-click

Set `eventCreation.interaction` to `"double-click"` to open the creation form when double-clicking a cell instead of clicking:

```tsx
<EventCalendar eventCreation={{ interaction: 'double-click' }} />
```

{{"component": "file://./demos/event-creation-interaction/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Event deletion

Deleting an event asks for confirmation first, through a dialog with a Cancel and a Delete event action. With [recurring events](/x/react-scheduler/recurring-events/), deleting a recurring event opens the recurring scope dialog instead, which already asks the user to confirm a scope before applying the change—no second prompt is shown on top of it.

Use the `eventDeletion` prop to customize or disable this behavior.

### Disable event deletion

Pass `eventDeletion={false}` to remove every delete action from the UI: the Delete button of the event toolbar, the Delete event button of the editing form, and the Delete item of the event context menu.
Users can still edit, drag, and resize events.

```tsx
<EventCalendar eventDeletion={false} />
```

{{"component": "file://./demos/event-deletion-disabled/index.ts", "bg": "inline", "collapseToEmpty": true}}

Unlike [`readOnly`](#read-only), which blocks every change to an event, `eventDeletion={false}` only removes the delete actions.
Your own code can still remove events, for example by updating the `events` prop.

### Skip the confirmation dialog

Pass `eventDeletion={{ confirmation: false }}` to delete events immediately, without asking for confirmation:

```tsx
<EventCalendar eventDeletion={{ confirmation: false }} />
```

{{"component": "file://./demos/event-deletion-confirmation/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Event dialog

Clicking an event or creating a new one opens the event dialog.

The dialog has two tabs:

- **General**: title, start/end date and time, all-day toggle, resource and color selectors, and description.
- **Recurrence**: frequency, interval, days of the week, and end condition.
  Only available with the Premium package (`@mui/x-scheduler-premium`), when the [`recurringEvents` feature](/x/react-scheduler/recurring-events/) is enabled.

Click any event in the demo below to open the dialog.
From there you can edit the event details or delete it.

{{"component": "file://./demos/event-dialog/index.ts", "bg": "inline", "collapseToEmpty": true}}

:::info
This demo uses `EventCalendarPremium` with the `recurringEvents` feature to showcase the Recurrence tab.
All other dialog features (editing title, dates, resources, colors, description, and deleting events) are available in the standard `EventCalendar` component.
:::

:::info
Events with `readOnly: true` (or belonging to a read-only resource) open the dialog in view-only mode.
:::

The General tab can be recomposed with built-in and custom sections through the `eventDialogGeneralTab` slot — see the [Event dialog component page](/x/react-scheduler/components/event-dialog/).

### Replace the dialog with your own UI

Use the `onEventEditingStart` callback to intercept editing right before the built-in dialog opens.
It fires for every entry point (pointer, keyboard, touch, and event creation).
`eventDetails.reason` is `"creation"` when the user is creating a new event, `"view"` when the occurrence is read-only (through the event, its resource, or the `readOnly` prop) and the dialog opens in view-only mode, and `"edit"` otherwise.
`eventDetails.occurrence` is typed by that reason, so narrowing on it gives you the persisted occurrence fields on `"edit"` and `"view"` and the draft on `"creation"`.
`eventDetails.anchor` is an element that stays in the DOM after a cancellation, ready to anchor your own popover to; `eventDetails.trigger` identifies the exact activated element, but some flows unmount it right after a canceled activation (the armed toolbar's Edit button, an item inside the "+N more" popover, a creation placeholder), so don't position against it.
Call `eventDetails.cancel()` to keep the built-in dialog closed and open your own editing UI instead:

```tsx
<EventCalendar
  onEventEditingStart={(occurrence, eventDetails) => {
    if (eventDetails.reason === 'view') {
      // Read-only activation: keep the built-in view-only dialog.
      // Cancel here only if you render your own read-only UI instead.
      return;
    }
    eventDetails.cancel();
    if (eventDetails.reason === 'creation') {
      // Creation drafts have a synthetic `id` — use the proposed dates instead.
      openYourCreationUI({
        start: eventDetails.occurrence.start,
        end: eventDetails.occurrence.end,
      });
    } else {
      openYourEditingUI(eventDetails.occurrence.id);
    }
  }}
/>
```

The proposed dates use the [occurrence date format](/x/react-scheduler/timezone/#reading-occurrence-dates).
To store an all-day occurrence in an event model, write its dates back as `YYYY-MM-DD` strings: `occurrence.start.toPlainDate().toString()`, and the same for `end`, which is already the day after the last day.
An all-day event dropped on the time grid becomes a timed event in the display timezone: its `timezone` becomes the display timezone, and its dates are written as wall-time strings in it, like `2025-07-04T14:00:00`.

In the demo below, both clicking an event and clicking an empty cell open a custom dialog instead of the built-in one:

{{"component": "file://./demos/custom-editing-ui/index.ts", "bg": "inline", "collapseToEmpty": true}}

:::warning
Canceling `onEventEditingStart` replaces the built-in dialog (and its mobile drawer variant): your UI owns the editing form, the recurring event scope selection ("this event", "this and following events", "all events"), and persisting the changes (for example by updating your controlled `events` state).

Everything else keeps the built-in behavior: drag and drop, resizing, the recurring scope dialog they trigger, and on touch devices the event toolbar with its edit, delete and resize affordances — there, the callback fires when the user taps the toolbar's Edit action, right before the dialog opens.
:::

## Read-only

Use the `readOnly` prop to disable all editing interactions (event creation, drag-and-drop, resizing, and popover editing):

```tsx
<EventCalendar readOnly />
```

{{"component": "file://./demos/read-only/index.ts", "bg": "inline", "collapseToEmpty": true}}

A read-only event with an `href` renders as a link instead of opening the event dialog.
See [Events—Link](/x/react-scheduler/event-calendar/events/#link) for details.

### Only set on some events

#### Per event

Use the `readOnly` property on the event model to mark an event as read-only:

```ts
const event = {
  // ...other properties
  readOnly: true,
};
```

#### Per resource

Use the `areEventsReadOnly` property on the resource model to mark all events of a resource as read-only:

```ts
const resource = {
  // ...other properties
  areEventsReadOnly: true,
};
```

#### Priority order

The priority order for read-only behavior is:

1. The `readOnly` property assigned to the event

```tsx
<EventCalendar events={[{ id: '1', title: 'Event 1', readOnly: true }]} />
```

2. The `areEventsReadOnly` property assigned to the event's resource

```tsx
<EventCalendar
  resources={[
    {
      id: '1',
      title: 'Resource 1',
      areEventsReadOnly: true,
    },
  ]}
/>
```

:::info
If a property isn't defined on the resource, the closest ancestor resource with that property defined takes precedence.
:::

3. The `readOnly` prop assigned to the Event Calendar

```tsx
<EventCalendar readOnly />
```

For example, with the following code, all work events are read-only except `"event-3"`:

```tsx
function App() {
  const resources = [
    { id: 'work', title: 'Work', areEventsReadOnly: true },
    { id: 'personal', title: 'Personal' },
  ];

  const events = [
    { id: 'event-1', resource: 'work' },
    { id: 'event-2', resource: 'personal' },
    { id: 'event-3', resource: 'work', readOnly: false },
  ];

  return <EventCalendar resources={resources} events={events} />;
}
```

## Copy and paste events

Right-click an event and choose **Copy**. Then right-click a time slot or a day and choose **Paste**.
To move the original event instead, choose **Cut**. You can still move an event when `eventCreation={false}`.

To create a separate event at the same time, choose **Duplicate** from the [event context menu](/x/react-scheduler/accessibility/#event-context-menu).

For recurring events, **Copy** and **Cut** apply to the whole series. **Duplicate** creates a separate event for the selected occurrence.

## Undo and redo 🚧

:::warning
This feature isn't available yet, but it is planned—you can 👍 upvote [this GitHub issue](https://github.com/mui/mui-x/issues/21583) to help us prioritize it.
Please don't hesitate to leave a comment there to describe your needs, especially if you have a use case we should address or you're facing specific pain points with your current solution.
:::

With this feature, users would be able to undo and redo changes made to events.
