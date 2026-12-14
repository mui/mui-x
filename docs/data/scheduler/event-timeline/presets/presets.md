---
productId: x-scheduler
packageName: '@mui/x-scheduler-premium'
githubLabel: 'scope: scheduler'
components: EventTimelinePremium
---

# Event Timeline - Presets

<p class="description">Choose a time-scale preset to display events at daily, weekly, monthly, or yearly granularity.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Day and hour preset

The `dayAndHour` preset displays a few days with hourly granularity—ideal for scheduling tasks within specific hours.

{{"demo": "DayAndHourPreset.js", "bg": "inline", "defaultCodeOpen": false}}

Use the `presetConfig` prop to limit the hours displayed for each day with `startTime` and `endTime`, in whole hours:

```tsx
<EventTimelinePremium presetConfig={{ dayAndHour: { startTime: 8, endTime: 20 } }} />
```

{{"demo": "DayAndHourStartEndTime.js", "bg": "inline", "defaultCodeOpen": false}}

The timeline displays the events that overlap these hours.

## Day and month preset

The `dayAndMonth` preset displays several weeks with daily granularity grouped by month—ideal for bookings and short-term planning.

{{"demo": "DayAndMonthPreset.js", "bg": "inline", "defaultCodeOpen": false}}

## Day and week preset

The `dayAndWeek` preset displays several months with weekly granularity—ideal for project planning and sprint tracking.

{{"demo": "DayAndWeekPreset.js", "bg": "inline", "defaultCodeOpen": false}}

## Month and year preset

The `monthAndYear` preset displays several years with monthly granularity—ideal for long-term roadmaps and strategic planning.

{{"demo": "MonthAndYearPreset.js", "bg": "inline", "defaultCodeOpen": false}}

## Year preset

The `year` preset displays decades with yearly granularity—ideal for high-level overviews of multi-year initiatives.

{{"demo": "YearPreset.js", "bg": "inline", "defaultCodeOpen": false}}

## Zoom in and out 🚧

:::warning
This feature isn't available yet, but it is planned—you can 👍 upvote [this GitHub issue](https://github.com/mui/mui-x/issues/21596) to help us prioritize it.
Please don't hesitate to leave a comment there to describe your needs, especially if you have a use case we should address or you're facing specific pain points with your current solution.
:::

With this feature, users would be able to zoom in and out of the timeline to adjust the visible time range.
