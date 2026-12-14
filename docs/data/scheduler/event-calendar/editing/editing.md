---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventCalendar, EventCalendarPremium
---

# Event Calendar - Editing

<p class="description">Let users create, edit, and delete events in the Event Calendar, replace the event dialog with your own UI, and make events read-only.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Event creation

Clicking an empty cell creates an event and opens it in the [event dialog](#event-dialog).
Use the `eventCreation` prop to change or disable event creation.

### Disable event creation

Pass `eventCreation={false}` to disable event creation:

```tsx
<EventCalendar eventCreation={false} />
```

### Custom default duration

Use `eventCreation.duration` to set the duration of new events, in minutes:

```tsx
<EventCalendar eventCreation={{ duration: 60 }} />
```

{{"demo": "EventCreationDuration.js", "bg": "inline", "defaultCodeOpen": false}}

### Create event on double-click

Set `eventCreation.interaction` to `'double-click'` to create events on double-click instead of click:

```tsx
<EventCalendar eventCreation={{ interaction: 'double-click' }} />
```

{{"demo": "EventCreationInteraction.js", "bg": "inline", "defaultCodeOpen": false}}

## Event deletion

Users delete an event from the event dialog, the event context menu, or the event toolbar on touch devices.
A confirmation dialog opens first.
Deleting a [recurring event](/x/react-scheduler/recurring-events/) asks which occurrences to delete instead.

Use the `eventDeletion` prop to skip the confirmation or disable event deletion.

### Disable event deletion

Pass `eventDeletion={false}` to remove the **Delete event** actions from the event dialog, the event context menu, and the event toolbar.
Users can still edit, drag, and resize events.

```tsx
<EventCalendar eventDeletion={false} />
```

{{"demo": "EventDeletionDisabled.js", "bg": "inline", "defaultCodeOpen": false}}

To prevent every change to an event, make it [read-only](#read-only) instead.

### Skip the confirmation dialog

Pass `eventDeletion={{ confirmation: false }}` to delete events without asking for confirmation:

```tsx
<EventCalendar eventDeletion={{ confirmation: false }} />
```

{{"demo": "EventDeletionConfirmation.js", "bg": "inline", "defaultCodeOpen": false}}

## Event dialog

Clicking an event or creating one opens the event dialog.
The dialog edits the title of the event, and its other properties in two tabs:

- **General**: the start and end dates and times, the all-day switch, the resource, the color, and the description.
- **Recurrence**: the recurrence rule. Shown on `EventCalendarPremium` when the [`recurringEvents` feature](/x/react-scheduler/recurring-events/) is enabled.

Click an event in the demo below to edit or delete it.
This demo uses `EventCalendarPremium` with the `recurringEvents` feature.

{{"demo": "EventDialog.js", "bg": "inline", "defaultCodeOpen": false}}

A [read-only](#read-only) event opens the dialog in view-only mode.

Use the `eventDialogGeneralTab` slot to replace the content of the General tab.
See [Event dialog](/x/react-scheduler/components/event-dialog/) for details.

### Replace the dialog with your own UI

Use the `onEventEditingStart` prop to open your own editing UI instead of the event dialog.
The Event Calendar calls it each time the dialog is about to open for an existing event or a new one.
On touch devices, it's called when the user taps the edit button of the event toolbar.
Call `eventDetails.cancel()` to keep the event dialog closed:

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
      // The draft has a placeholder `id`: pass its dates instead.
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

`eventDetails.reason` says why the dialog opens:

- `'creation'`: the user is creating an event. `eventDetails.occurrence` is the draft of the new event, with a placeholder `id`.
- `'view'`: the event is [read-only](#read-only), and the dialog opens in view-only mode.
- `'edit'`: the user is editing an event.

To position your UI next to the event, anchor it to `eventDetails.anchor` rather than `eventDetails.trigger`, which can leave the DOM once you cancel.

The dates of `eventDetails.occurrence` use the [occurrence date format](/x/react-scheduler/timezone/#reading-occurrence-dates).
To save an all-day event, write its dates as `YYYY-MM-DD` strings: `occurrence.start.toPlainDate().toString()`, and the same for `end`, which is already the day after the last day.

Click an event or an empty cell in the demo below to open a custom dialog instead of the event dialog:

{{"demo": "CustomEditingUI.js", "bg": "inline", "defaultCodeOpen": false}}

Dragging and resizing events keep their built-in behavior.

:::warning
Save the changes from your UI, for example by updating the `events` state.
For a [recurring event](/x/react-scheduler/recurring-events/), also ask which occurrences the change applies to.
:::

## Read-only

Use the `readOnly` prop to prevent users from creating, editing, moving, resizing, and deleting events:

```tsx
<EventCalendar readOnly />
```

{{"demo": "ReadOnly.js", "bg": "inline", "defaultCodeOpen": false}}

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

:::success
If a property isn't defined on the resource, the closest ancestor resource with that property defined takes precedence.
:::

3. The `readOnly` prop assigned to the Event Calendar

```tsx
<EventCalendar readOnly />
```

For example, with the following code, all "work" events are read-only except `"event-3"`:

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

## Copy and paste events 🚧

:::warning
This feature isn't available yet, but it is planned—you can 👍 upvote [this GitHub issue](https://github.com/mui/mui-x/issues/19986) to help us prioritize it.
Please don't hesitate to leave a comment there to describe your needs, especially if you have a use case we should address or you're facing specific pain points with your current solution.
:::

With this feature, users would be able to copy and paste events within the calendar.

## Undo and redo 🚧

:::warning
This feature isn't available yet, but it is planned—you can 👍 upvote [this GitHub issue](https://github.com/mui/mui-x/issues/21583) to help us prioritize it.
Please don't hesitate to leave a comment there to describe your needs, especially if you have a use case we should address or you're facing specific pain points with your current solution.
:::

With this feature, users would be able to undo and redo changes made to events.
