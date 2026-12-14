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

Pass an empty array to `dependencies` when there are none yet, so users can create them.
The `dependencies` prop is controlled: update it in `onDependenciesChange` to keep the changes users make.

:::info
The features are read once, when the Event Timeline mounts.
To change them, remount the Event Timeline, for example with a `key`.
:::

With [lazy loading](/x/react-scheduler/event-timeline/lazy-loading/), a dependency shows its arrow and moves events once both of its events are loaded.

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

Link non-recurring events: the Event Timeline ignores dependencies on [recurring events](/x/react-scheduler/recurring-events/).

## Auto-scheduling

When an event moves or is resized, the Event Timeline moves its successors later as needed to respect their dependencies, and carries the change through the whole chain.
The moved successors keep their duration, and every moved event is reported in the same `onEventsChange` call.

In the demo below, drag **Design** later: the free days between the events absorb the move first, and each event moves once its predecessor reaches it.
**Launch** is read-only, so a move of **Design** by more than 4 days is rejected.

{{"demo": "AutoScheduling.js", "bg": "inline", "defaultCodeOpen": false}}

Auto-scheduling never moves an event earlier than where it's placed, and never pulls successors back:

- Moving a predecessor earlier leaves its successors where they are.
- Moving a successor earlier than its dependencies allow places it at the earliest allowed date instead.
- A dependency that is already broken in your data stays broken until a change acts on it: the successor's start moves, the predecessor moves later, or the dependency becomes stricter.
- An [all-day](/x/react-scheduler/event-timeline/events/#all-day) successor moves by whole days and stays all-day.
- Between an all-day event and a timed event, the dates of the all-day event are read in the [timezone](/x/react-scheduler/timezone/) of the timed event, or in the display timezone when the timed event has no `timezone` or has `timezone: 'default'`.

Make an event [read-only](/x/react-scheduler/event-timeline/editing/#only-set-on-some-events) to keep its predecessors from moving it.
A change that would need to move a read-only event isn't applied, whether it moves an event or creates or edits a dependency, and a message explains why.
The same applies to an event whose `start` or `end` has no [setter](/x/react-scheduler/event-timeline/events/#store-data-in-custom-properties).

## Lag

The `lag` is a minimum wait between the edges that the dependency links.
For example, a `FinishToStart` dependency with a `lag` of 2 means that the successor can't start until 2 days after the predecessor finishes.

The `lag` must be a whole number of 0 or more, in the unit set by `lagUnit`: `'minute'`, `'hour'`, `'day'` (default), or `'week'`.

{{"demo": "DependencyLag.js", "bg": "inline", "defaultCodeOpen": false}}

Days and weeks keep the time of day in the successor's [timezone](/x/react-scheduler/timezone/), even across a daylight saving time change.
Minutes and hours count elapsed time.

Use days or weeks for the lag of an all-day successor: a lag in minutes or hours is rounded down to whole days.

## Create, edit, and delete dependencies

Users create a dependency by dragging from the edge of an event to another event, and edit or delete it from its arrow.
Creating, selecting, and editing dependencies requires a pointer.

Every change is reported through `onDependenciesChange`.
The new dependencies get an id generated by the Event Timeline.

{{"demo": "DependencyEditing.js", "bg": "inline", "defaultCodeOpen": false}}

If a new dependency is broken, or an edit makes it stricter than the current dates allow, the successor moves to respect it, as described in [Auto-scheduling](#auto-scheduling).
The moved events are reported in a separate `onEventsChange` call.

Deleting an event also deletes its dependencies, reported in one `onDependenciesChange` call.

The [`readOnly`](/x/react-scheduler/event-timeline/editing/#read-only) prop also locks the dependencies: users can't create, edit, or delete them.

## Rejected dependencies

The Event Timeline rejects a new dependency that:

- closes a cycle between events
- has the same type, predecessor, and successor as an existing dependency: the existing one is selected instead
- involves a [recurring event](/x/react-scheduler/recurring-events/)
- would need to move a read-only event
- would need to change a date your `eventModelStructure` can't write back (a `getter` without a `setter`)

A message explains why the dependency wasn't created.
Its text, like every dependency text, comes from the [locale text](/x/react-scheduler/event-timeline/localization/#locale-text).

In the demo below, try linking **Testing** to **Wireframes**, linking the end of **Wireframes** to the start of **Mockups** a second time, or linking **Mockups** to **Review**, which is read-only.

{{"demo": "DependencyRejections.js", "bg": "inline", "defaultCodeOpen": false}}
