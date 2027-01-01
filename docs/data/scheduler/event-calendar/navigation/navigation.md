---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventCalendar, EventCalendarPremium
---

# Event Calendar - Navigation

<p class="description">Control the visible date and navigate programmatically with imperative actions.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Default visible date

Use the `defaultVisibleDate` prop to initialize the visible date:

```tsx
const defaultVisibleDate = DateTime.fromISO('2025-11-01');

<EventCalendar defaultVisibleDate={defaultVisibleDate} />;
```

{{"component": "file://./demos/default-visible-date/index.ts", "bg": "inline", "collapseToEmpty": true}}

:::success
You can also control the visible date using the `visibleDate` and `onVisibleDateChange` props:

```tsx
const [visibleDate, setVisibleDate] = React.useState(() => DateTime.now());

return (
  <EventCalendar visibleDate={visibleDate} onVisibleDateChange={setVisibleDate} />
);
```

:::

## Imperative actions

Pass a ref to the `actionsRef` prop to call the actions of the Event Calendar:

```tsx
// Community package
import type { EventCalendarActions } from '@mui/x-scheduler/event-calendar';

const actionsRef = React.useRef<EventCalendarActions>(null);

return <EventCalendar actionsRef={actionsRef} events={EVENTS} />;

// Premium package
import type { EventCalendarPremiumActions } from '@mui/x-scheduler-premium/event-calendar-premium';

const actionsRef = React.useRef<EventCalendarPremiumActions>(null);

return <EventCalendarPremium actionsRef={actionsRef} events={EVENTS} />;
```

`actionsRef.current` is `null` until the component mounts.

### Set the visible date

Use the `setVisibleDate()` action to navigate to a given date:

```ts
actionsRef.current?.setVisibleDate(visibleDate);
```

{{"component": "file://./demos/action-set-visible-date/index.ts", "collapseToEmpty": true}}
