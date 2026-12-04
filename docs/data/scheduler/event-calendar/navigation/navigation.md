---
productId: x-scheduler
title: React Scheduler component
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventCalendar, EventCalendarPremium
---

# Event Calendar - Navigation

<p class="description">Control the visible date and navigate programmatically with the imperative API.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Default visible date

Use the `defaultVisibleDate` prop to initialize the visible date:

```tsx
const defaultVisibleDate = DateTime.fromISO('2025-11-01');

<EventCalendar defaultVisibleDate={defaultVisibleDate} />;
```

{{"demo": "DefaultVisibleDate.js", "bg": "inline", "defaultCodeOpen": false}}

:::success
You can also control the visible date using the `visibleDate` and `onVisibleDateChange` props:

```tsx
const [visibleDate, setVisibleDate] = React.useState(() => DateTime.now());

return (
  <EventCalendar visibleDate={visibleDate} onVisibleDateChange={setVisibleDate} />
);
```

:::

## Imperative API

To use the `apiRef` object, initialize it with the `useEventCalendarApiRef()` or `useEventCalendarPremiumApiRef()` hook:

```tsx
// Community package
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import { useEventCalendarApiRef } from '@mui/x-scheduler/use-event-calendar-api-ref';

const apiRef = useEventCalendarApiRef();

return <EventCalendar apiRef={apiRef} events={EVENTS} />;
```

```tsx
// Premium package
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import { useEventCalendarPremiumApiRef } from '@mui/x-scheduler-premium/use-event-calendar-premium-api-ref';

const apiRef = useEventCalendarPremiumApiRef();

return <EventCalendarPremium apiRef={apiRef} events={EVENTS} />;
```

When your component first renders, `apiRef.current` is `undefined`.
After the initial render, `apiRef` holds methods to interact imperatively with the Event Calendar.

### Set the visible date

Use the `setVisibleDate()` API method to navigate to a given date:

```ts
apiRef.current.setVisibleDate({
  // The DOM event that triggered the change (will be passed to onVisibleDateChange if provided).
  event,
  // The date to navigate to.
  visibleDate,
});
```

{{"demo": "ApiMethodSetVisibleDate.js", "defaultCodeOpen": false}}
