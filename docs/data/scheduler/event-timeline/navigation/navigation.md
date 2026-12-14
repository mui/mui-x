---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventTimelinePremium
---

# Event Timeline - Navigation

<p class="description">Control the visible date and navigate programmatically with the imperative API.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Default visible date

Use the `defaultVisibleDate` prop to initialize the visible date:

```tsx
const defaultVisibleDate = new Date('2025-11-01T00:00:00');

<EventTimelinePremium defaultVisibleDate={defaultVisibleDate} />;
```

{{"demo": "DefaultVisibleDate.js", "bg": "inline", "defaultCodeOpen": false}}

Use the `visibleDate` and `onVisibleDateChange` props to control the visible date:

```tsx
const [visibleDate, setVisibleDate] = React.useState(() => new Date());

return (
  <EventTimelinePremium
    visibleDate={visibleDate}
    onVisibleDateChange={setVisibleDate}
  />
);
```

The visible range contains the day of the visible date in [`displayTimezone`](/x/react-scheduler/timezone/).
Read its day in that timezone too, as the timezone of the browser can put it on another day.

## Imperative API

To use the `apiRef` object, initialize it with the `useEventTimelinePremiumApiRef()` hook:

```tsx
const apiRef = useEventTimelinePremiumApiRef();

return <EventTimelinePremium apiRef={apiRef} events={EVENTS} />;
```

When your component first renders, `apiRef.current` is `undefined`.
After the initial render, `apiRef` holds methods to interact imperatively with the Event Timeline.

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

### Navigate to the next and previous range

Use the `goToNextVisibleDate()` and `goToPreviousVisibleDate()` API methods to move the visible date forward and backward by the range of the current preset:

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
apiRef.current?.goToNextVisibleDate(event);

// Navigate to the previous date range
apiRef.current?.goToPreviousVisibleDate(event);
```

{{"demo": "ExternalNavigation.js", "bg": "inline", "defaultCodeOpen": false}}
