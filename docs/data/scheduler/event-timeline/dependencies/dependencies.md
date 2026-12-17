---
productId: x-scheduler
packageName: '@mui/x-scheduler-premium'
githubLabel: 'scope: scheduler'
components: EventTimelinePremium
---

# Event Timeline - Dependencies

<p class="description">Link events so that one can't start or finish before another, and let the Event Timeline reschedule the linked events when their predecessors move.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

A dependency links two events: the predecessor (`source`) and the successor (`target`).
The Event Timeline draws each dependency as an arrow.
A dependency is broken when the successor starts or finishes earlier than its type allows.
Moving or resizing an event, creating a dependency, or making one stricter moves the successor later to respect it, as described in [Auto-scheduling](#auto-scheduling).

{{"demo": "DependenciesOverview.js", "bg": "inline", "defaultCodeOpen": false}}

## Enable dependencies

Pass the `dependencies` feature to the `features` prop, and control the dependencies with the `dependencies` and `onDependenciesChange` props:

```tsx
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { dependenciesFeature } from '@mui/x-scheduler-premium/dependencies';

const features = { dependencies: dependenciesFeature };

function App() {
  const [dependencies, setDependencies] = React.useState(initialDependencies);

  return (
    <EventTimelinePremium
      features={features}
      dependencies={dependencies}
      onDependenciesChange={setDependencies}
      // ...other props
    />
  );
}
```

The dependencies are only enabled when both the feature and a `dependencies` value, even an empty array, are provided.
Without one of them, the arrows don't render and users can't create dependencies.
A `dependencies` value without the feature logs a warning in development.

The `dependencies` prop is controlled: without `onDependenciesChange`, the changes users make are ignored.

:::info
The features are read once, when the Event Timeline mounts.
To change them, remount the Event Timeline, for example with a `key`.
:::

## Dependency model

```ts
import type { SchedulerDependency } from '@mui/x-scheduler-premium/models';

const dependency: SchedulerDependency = {
  id: '1',
  source: '12', // The id of the predecessor event
  target: '13', // The id of the successor event
  type: 'FinishToStart',
  lag: 2, // Optional, defaults to 0
  lagUnit: 'day', // Optional, defaults to 'day'
};
```

The `type` is required and sets which edge of each event the dependency constrains:

| Type                  | The successor can't…                    |
| :-------------------- | :-------------------------------------- |
| `FinishToStart` (FS)  | start before the predecessor finishes.  |
| `StartToStart` (SS)   | start before the predecessor starts.    |
| `FinishToFinish` (FF) | finish before the predecessor finishes. |
| `StartToFinish` (SF)  | finish before the predecessor starts.   |

The `lag` and `lagUnit` add a wait to the dependency, as described in [Lag](#lag).

:::info
**Standards compliance**: The four types are the ones of the precedence diagramming method (PDM) used by project scheduling tools, with the same abbreviations.
:::

## Auto-scheduling

When an event moves or is resized, the Event Timeline moves its successors later as needed to respect their dependencies, and carries the change through the whole chain.
The moved successors keep their duration, and every moved event is reported in the same `onEventsChange` call.

{{"demo": "AutoScheduling.js", "bg": "inline", "defaultCodeOpen": false}}

In the demo above, drag **Design** later: the free days between the events absorb the move first, and each event only moves once its predecessor reaches it.
**Launch** is read-only, so a move of **Design** by more than 4 days is rejected.

Auto-scheduling never moves an event earlier than where it's placed, and never pulls successors back:

- Moving a predecessor earlier leaves its successors where they are.
- Moving a successor earlier than its dependencies allow places it at the earliest allowed date instead.
- A dependency that is already broken in your data stays broken until a change acts on it: the successor's start moves, the predecessor moves later, or the dependency becomes stricter.
- An [all-day](/x/react-scheduler/event-timeline/events/#all-day) successor moves by whole days and stays all-day.
- A timed successor keeps its elapsed duration, so its end can shift by one hour across a daylight saving time change. Use all-day events for whole-day plans.
- Between an all-day event and a timed event, the dates of the all-day event are read in the [timezone](/x/react-scheduler/timezone/) of the timed event, or in the display timezone when the timed event has no `timezone` or has `timezone: 'default'`.

:::info
[Read-only events](/x/react-scheduler/event-timeline/editing/#only-set-on-some-events) never move.
A change that would need to move one, whether it moves an event or creates or edits a dependency, isn't applied, and a message explains why.
Make an event read-only to keep it from being moved by its predecessors.
The same applies to an event whose `start` or `end` has no [setter](/x/react-scheduler/event-timeline/events/#store-data-in-custom-properties).
:::

## Lag

The `lag` is a minimum wait between the edges that the dependency links.
For example, a `FinishToStart` dependency with a `lag` of 2 means that the successor can't start until 2 days after the predecessor finishes.

The `lag` must be a whole number of 0 or more, in the unit set by `lagUnit`: `'minute'`, `'hour'`, `'day'` (default), or `'week'`.
An invalid `lag` or `lagUnit` is ignored: the dependency applies with no lag, and a warning is logged in development.

{{"demo": "DependencyLag.js", "bg": "inline", "defaultCodeOpen": false}}

Days and weeks keep the time of day, even across a daylight saving time change.
The lag is applied in the successor's [timezone](/x/react-scheduler/timezone/), or in the timezone the dates of an all-day predecessor are read in.

Minutes and hours count elapsed time.
An all-day successor can only wait whole days, so a lag in minutes or hours is rounded down to whole days, and a lag shorter than a day adds no wait.

## Interacting with dependencies

Users create, edit, and delete dependencies directly on the Event Timeline:

- **Create**: hover an event to show a circle at its start and end edges, and drag one of the circles to another event.
  Dropping on the event links its start, and dropping on one of its circles links that edge.
  The two edges set the [type](#dependency-model): from the end of an event to the start of another is a `FinishToStart` dependency.
  Press <kbd class="key">Escape</kbd> to cancel.
- **Select**: click an arrow to select it. A delete button replaces its arrowhead.
  Press <kbd class="key">Escape</kbd> or click anywhere else to deselect it.
- **Delete**: click the delete button of the selected arrow, or press <kbd class="key">Delete</kbd> or <kbd class="key">Backspace</kbd>.
- **Edit**: double-click an arrow to open the **Edit dependency** dialog, which changes its type and its [lag](#lag), or deletes it.
- **Context menu**: right-click an arrow to open a menu with the **Edit dependency** and **Delete** actions.
  The menu isn't available on touch devices.

{{"demo": "DependencyEditing.js", "bg": "inline", "defaultCodeOpen": false}}

When the Event Timeline is [read-only](/x/react-scheduler/event-timeline/editing/#read-only), the selected arrow has no delete button, the menu has a **Show details** action instead, and double-clicking an arrow opens a read-only **Dependency details** dialog.

The texts of the dialog and the menu come from the [locale text](/x/react-scheduler/event-timeline/localization/#locale-text).

:::warning
These actions can't be done with the keyboard yet: the arrows can't be focused, so an arrow must be selected with a pointer before <kbd class="key">Delete</kbd> applies to it.
See the [known limitations of the accessibility page](/x/react-scheduler/accessibility/#no-keyboard-interactions-for-event-timeline-dependencies).
:::

## Changes made by users

Every change users make is reported through `onDependenciesChange`.
The new dependencies get an id generated by the Event Timeline.

If a new dependency is broken, or an edit makes it stricter than the current dates allow, the successor moves to respect it, as described in [Auto-scheduling](#auto-scheduling).
The moved events are reported in a separate `onEventsChange` call.

Deleting an event also deletes its dependencies, in the same `onDependenciesChange` call.

When the Event Timeline is [read-only](/x/react-scheduler/event-timeline/editing/#read-only), users can't create, edit, or delete dependencies.

## Rejected dependencies

The Event Timeline doesn't create a dependency that:

- closes a cycle between events
- has the same type, predecessor, and successor as an existing dependency: the existing one is selected instead
- involves a [recurring event](/x/react-scheduler/recurring-events/)
- would need to move a read-only event
- would need to change a date your `eventModelStructure` can't write back (a `getter` without a `setter`)

A message explains why the dependency wasn't created.
Its text, like every dependency text, comes from the [locale text](/x/react-scheduler/event-timeline/localization/#locale-text).

{{"demo": "DependencyRejections.js", "bg": "inline", "defaultCodeOpen": false}}

In the demo above, try linking **Testing** to **Wireframes**, linking the end of **Wireframes** to the start of **Mockups** a second time, or linking **Mockups** to **Review**, which is read-only.

## Known limitations

- Dependencies on recurring events are ignored: they don't render and don't move events.
- A negative lag (a lead) isn't supported.
- Dependencies can't be created, selected, or edited with the keyboard.
- With [lazy loading](/x/react-scheduler/event-timeline/lazy-loading/), a dependency only applies once both of its events are loaded: until then it has no arrow and doesn't move either event.
