---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventTimelinePremium
---

# Event Timeline - Navigation

<p class="description">Control the visible date and navigate programmatically with imperative actions.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Default visible date

Use the `defaultVisibleDate` prop to initialize the visible date:

```tsx
const defaultVisibleDate = DateTime.fromISO('2025-11-01');

<EventTimelinePremium defaultVisibleDate={defaultVisibleDate} />;
```

{{"component": "file://./demos/default-visible-date/index.ts", "bg": "inline", "collapseToEmpty": true}}

:::success
You can also control the visible date using the `visibleDate` and `onVisibleDateChange` props:

```tsx
const [visibleDate, setVisibleDate] = React.useState(() => DateTime.now());

return (
  <EventTimelinePremium
    visibleDate={visibleDate}
    onVisibleDateChange={setVisibleDate}
  />
);
```

:::

## Imperative actions

Pass a ref to the `actionsRef` prop to call the actions of the Event Timeline:

```tsx
import type { EventTimelinePremiumActions } from '@mui/x-scheduler-premium/event-timeline-premium';

const actionsRef = React.useRef<EventTimelinePremiumActions>(null);

return <EventTimelinePremium actionsRef={actionsRef} events={EVENTS} />;
```

`actionsRef.current` is `null` until the component mounts.

### Set the visible date

Use the `setVisibleDate()` action to navigate to a given date:

```ts
actionsRef.current?.setVisibleDate(visibleDate);
```

{{"component": "file://./demos/action-set-visible-date/index.ts", "collapseToEmpty": true}}

### Navigate to the next and previous range

Use the `goToNextVisibleDate()` and `goToPreviousVisibleDate()` actions to navigate forward and backward in time.
The step size is automatically determined by the current preset:

<!-- TODO: Remove this table once users can pass custom step ranges (#21359). -->

| Preset         | Step                |
| :------------- | :------------------ |
| `dayAndHour`   | 4 days              |
| `dayAndMonth`  | 56 days (8 weeks)   |
| `dayAndWeek`   | 16 weeks            |
| `monthAndYear` | 36 months (3 years) |
| `year`         | 30 years            |

```ts
// Navigate to the next date range
actionsRef.current?.goToNextVisibleDate();

// Navigate to the previous date range
actionsRef.current?.goToPreviousVisibleDate();
```

The steps move the visible date on the days of `displayTimezone`, and `onVisibleDateChange` receives an instant on the new day in that timezone.
Read its day in `displayTimezone`, as the timezone of the browser can put it on another day.

{{"component": "file://./demos/external-navigation/index.ts", "bg": "inline", "collapseToEmpty": true}}
