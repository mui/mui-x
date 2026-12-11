---
productId: x-scheduler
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
const defaultVisibleDate = new Date('2025-11-01T00:00:00');

<EventCalendar defaultVisibleDate={defaultVisibleDate} />;
```

{{"demo": "DefaultVisibleDate.js", "bg": "inline", "defaultCodeOpen": false}}

Use the `visibleDate` and `onVisibleDateChange` props to control the visible date:

```tsx
const [visibleDate, setVisibleDate] = React.useState(() => new Date());

return (
  <EventCalendar visibleDate={visibleDate} onVisibleDateChange={setVisibleDate} />
);
```

The visible range contains the day of the visible date in [`displayTimezone`](/x/react-scheduler/timezone/).
Read its day in that timezone too, as the timezone of the browser can put it on another day.

## Imperative API

To use the `apiRef` object, initialize it with the `useEventCalendarApiRef()` or `useEventCalendarPremiumApiRef()` hook:

```tsx
// Community package
const apiRef = useEventCalendarApiRef();

return <EventCalendar apiRef={apiRef} events={EVENTS} />;

// Premium package
const apiRef = useEventCalendarPremiumApiRef();

return <EventCalendarPremium apiRef={apiRef} events={EVENTS} />;
```

When your component first renders, `apiRef.current` is `undefined`.
After the initial render, `apiRef` holds methods to interact imperatively with the Event Calendar.

### Set the visible date

Use the `setVisibleDate()` API method to navigate to a given date:

```ts
apiRef.current?.setVisibleDate({
  // Optional. The DOM event that triggered the change, passed to onVisibleDateChange.
  event,
  // The date to navigate to.
  visibleDate,
});
```

{{"demo": "ApiMethodSetVisibleDate.js", "defaultCodeOpen": false}}
