---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventCalendar, EventCalendarPremium, StandaloneAgendaView, StandaloneAgendaViewPremium, StandaloneDayView, StandaloneDayViewPremium, StandaloneWeekView, StandaloneWeekViewPremium, StandaloneMonthView, StandaloneMonthViewPremium
---

# Event Calendar - Views

<p class="description">Configure available views including week, day, month, and agenda, and control the default view.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## All views

The demos in this section render each view with its standalone component, such as `StandaloneWeekView`.

### Week view

The `week` view lets users manage events for an entire week.

{{"demo": "BasicWeekView.js", "bg": "inline", "defaultCodeOpen": false}}

Use the `viewConfig` prop to limit the hours displayed in the time grid with `startTime` and `endTime`, in whole hours:

{{"demo": "WeekViewStartEndTime.js", "bg": "inline", "defaultCodeOpen": false}}

The time grid displays the events that overlap these hours.

By default, the time grid scrolls to 7 AM when the view opens.
Use `initialScrollTime` to scroll to another displayed hour.
Navigating to another week keeps the scroll position.

{{"demo": "WeekViewInitialScrollTime.js", "bg": "inline", "defaultCodeOpen": false}}

Use `timeGridEvents` to choose which timed events are rendered in the time grid.
The other events, including all-day events, are rendered in the day grid above it:

- `'shorter-than-one-day'` (default): timed events shorter than one day, split across the days they cover.
- `'same-day-only'`: timed events that start and end on the same day.

{{"demo": "WeekViewTimeGridEvents.js", "bg": "inline", "defaultCodeOpen": false}}

### Day view

The `day` view lets users manage events for a single day.

{{"demo": "BasicDayView.js", "bg": "inline", "defaultCodeOpen": false}}

The `viewConfig` prop also limits the hours displayed in the day view with `startTime` and `endTime`:

{{"demo": "DayViewStartEndTime.js", "bg": "inline", "defaultCodeOpen": false}}

The `initialScrollTime` option also sets the hour the day view scrolls to:

{{"demo": "DayViewInitialScrollTime.js", "bg": "inline", "defaultCodeOpen": false}}

The `timeGridEvents` option also sets which timed events are rendered in the time grid of the day view:

{{"demo": "DayViewTimeGridEvents.js", "bg": "inline", "defaultCodeOpen": false}}

### Month view

The `month` view lets users manage events for an entire month.

{{"demo": "BasicMonthView.js", "bg": "inline", "defaultCodeOpen": false}}

### Agenda view

The `agenda` view lets users manage events in a list layout.

{{"demo": "BasicAgendaView.js", "bg": "inline", "defaultCodeOpen": false}}

By default, the agenda displays 12 days, and its navigation moves 12 days at a time.
Use the `viewConfig` prop to change it with `dayCount`, either to another number of days or to `'month'` to display the month of the visible date and navigate one month at a time:

{{"demo": "AgendaViewDayCount.js", "bg": "inline", "defaultCodeOpen": false}}

When the [empty days are hidden](/x/react-scheduler/event-calendar/preferences/#initialize-the-preferences), the `'month'` mode lists the days of the month that have events, and stops at the end of the month.

### Year view 🚧

:::warning
This feature isn't available yet, but it is planned—you can 👍 upvote [this GitHub issue](https://github.com/mui/mui-x/issues/21539) to help us prioritize it.
Please don't hesitate to leave a comment there to describe your needs, especially if you have a use case we should address or you're facing specific pain points with your current solution.
:::

With this feature, users would be able to view and manage events across an entire year.

### Resource views [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan') 🚧

:::warning
This feature isn't available yet, but it is planned—you can 👍 upvote [this GitHub issue](https://github.com/mui/mui-x/issues/21599) to help us prioritize it.
Please don't hesitate to leave a comment there to describe your needs, especially if you have a use case we should address or you're facing specific pain points with your current solution.
:::

With this feature, users would be able to view events grouped by resource in a dedicated view.

## Limit available views

Use the `views` prop to define which views can be accessed in the Event Calendar:

```tsx
<EventCalendar views={['week', 'month']} />
```

{{"demo": "RemoveViews.js", "bg": "inline", "defaultCodeOpen": false}}

When `views` leaves out `'week'`, set the [default view](#default-view) to one of the views you pass.

## Default view

Use the `defaultView` prop to initialize the view:

```tsx
<EventCalendar defaultView="agenda" />
```

{{"demo": "DefaultView.js", "bg": "inline", "defaultCodeOpen": false}}

Use the `view` and `onViewChange` props to control the view:

```tsx
const [view, setView] = React.useState<'day' | 'week' | 'month' | 'agenda'>('week');

return <EventCalendar view={view} onViewChange={setView} />;
```
