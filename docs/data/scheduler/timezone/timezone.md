---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
---

# Scheduler - Timezone

<p class="description">Display events correctly across different timezones.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Overview

The Event Calendar and the Event Timeline accept event dates (`start` and `end`) as strings, with two meanings depending on the format:

- **Instant strings** end with `"Z"` or an offset and represent a fixed moment, for example `"2024-01-10T13:00:00Z"` or `"2024-01-10T14:00:00+01:00"`.
- **Wall-time strings** have no `"Z"` suffix or offset and represent a local date and time in the event's `timezone`, for example `"2024-01-10T09:00:00"`.

All events are displayed in the timezone of the [`displayTimezone`](#display-timezone) prop, which is the timezone of the system by default.

## Event date values

### Instant strings (with `Z` or an offset)

An instant string is the same moment in every timezone:

```ts
const event = {
  id: '1',
  title: 'Team sync',
  start: '2024-01-10T13:00:00Z', // 13:00 UTC
  end: '2024-01-10T14:00:00Z',
};
```

This event is displayed at:

- `14:00` in `Europe/Paris` (UTC+1)
- `08:00` in `America/New_York` (UTC−5)

### Wall-time strings (without `Z` or an offset)

A wall-time string is read in the event's `timezone`, or in the timezone of the system when the event has none:

```ts
const event = {
  id: '1',
  title: 'Morning standup',
  start: '2024-01-10T09:00:00', // 09:00 local time in New York
  end: '2024-01-10T09:30:00',
  timezone: 'America/New_York',
};
```

This event always happens at 09:00 in New York, regardless of DST changes.
A local time that a DST transition skips or repeats follows the same rules as the [occurrences of recurring events](#recurring-events-and-timezones).

{{"demo": "TimezoneDatasetWallTime.js", "bg": "inline", "defaultCodeOpen": false}}

## The `timezone` property

The `timezone` property of an event sets:

1. **How its wall-time strings are read**: a start of `"2024-01-10T09:00:00"` with `timezone: "America/New_York"` means 09:00 in New York (14:00 UTC in winter, 13:00 UTC in summer).
2. **How its recurrence rule is evaluated**: a daily event at 09:00 in `Europe/Paris` stays at 09:00 local time, even across DST changes.

On an event with instant strings, the `timezone` property sets how the recurrence rule is evaluated: the start and the end are the same moments in every timezone.
An all-day event covers the same dates whatever its `timezone`.
An event without a `timezone` uses the timezone of the system (`"default"`).

## Display timezone

Use the `displayTimezone` prop to set the timezone the events are displayed in:

```tsx
<EventCalendar
  // ...other props
  displayTimezone="Europe/Paris"
/>
```

{{"demo": "TimezoneInstantBased.js", "bg": "inline", "defaultCodeOpen": false}}

Changing `displayTimezone` changes the displayed times: the events keep their data and happen at the same moments.
The visible date is read in `displayTimezone` too: the visible range starts on the day of `visibleDate` in that timezone, and the next and previous buttons pass `onVisibleDateChange` an instant on the new day in that timezone.
Read the day of that instant in `displayTimezone`: in the timezone of the browser, it can fall on another day.

## Reading occurrence dates

Callbacks such as `onEventEditingStart` and hooks such as `useEventDialogOccurrence()` provide occurrences whose `start` and `end` are `BaseTemporal.ZonedDateTime` values in `displayTimezone`:

- Their date and time fields, such as `year`, `month`, `day`, `hour`, and `minute`, are the wall-clock time in `displayTimezone`.
- `epochMilliseconds` is the instant, in milliseconds since the Unix epoch.
- `timeZoneId` is the display timezone, which is the timezone of the system for `"default"`, and `offset` is its offset from UTC at this instant. The `offset` tells apart the two instances of an hour repeated by a daylight saving transition.

For all-day occurrences, `end` is exclusive: an occurrence covering July 1 ends at the start of July 2 in the display timezone.
Its last day is the day before the date of `end`: `occurrence.end.toPlainDate().add({ days: -1 })`.
The event models use the same exclusive end, as `YYYY-MM-DD` dates: to write an all-day occurrence back to a model, use `occurrence.start.toPlainDate().toString()` and `occurrence.end.toPlainDate().toString()`.
All-day events cover the same dates in every timezone, whatever `displayTimezone` and their `timezone`.

Import `BaseTemporal` to read and compare these values:

```ts
import { BaseTemporal } from '@mui/x-scheduler/base-temporal';

const firstDay = BaseTemporal.PlainDate.from('2025-07-01');
occurrence.start.toPlainDate().equals(firstDay);
BaseTemporal.ZonedDateTime.compare(occurrence.start, occurrence.end);
```

With the Premium package, import it from `@mui/x-scheduler-premium/base-temporal`.
It provides a subset of Temporal for reading and comparing dates.
To format a date as the Scheduler displays it, format its instant in its timezone:

```ts
const label = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: occurrence.start.timeZoneId,
}).format(occurrence.start.epochMilliseconds);
```

Use `epochMilliseconds` for instants and durations:

```ts
const durationMinutes =
  (occurrence.end.epochMilliseconds - occurrence.start.epochMilliseconds) / 60_000;
```

The `timezone` and `rrule` of an occurrence are those of its event.
The `until` of the rule is a `BaseTemporal.PlainDate`, which includes its whole day, on an all-day event or when it's written as a date.
Otherwise, it's a `BaseTemporal.PlainDateTime` in the timezone of the event: the latest start of an occurrence.
When the occurrence belongs to an existing event, the exception dates of its series are strings on `occurrence.modelInBuiltInFormat.exDates`.

## Supported timezones

Both the `displayTimezone` prop and the `timezone` property of events accept the following values:

|            Timezone | Description                                                                                                                                                |
| ------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
|             `"UTC"` | The [Coordinated Universal Time](https://en.wikipedia.org/wiki/Coordinated_Universal_Time)                                                                 |
|         `"default"` | The timezone of the system                                                                                                                                 |
| IANA standard zones | Any [IANA](https://www.iana.org/time-zones) timezone, for example `"Europe/Paris"` or `"America/New_York"`. [Full list](https://timezonedb.com/time-zones) |

## Creating an event

Users enter the dates of a new event in `displayTimezone`.
The created event has no `timezone` property, so its recurrence rule is evaluated in the timezone of the system (`"default"`).

## Recurring events and timezones [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

The recurrence rule of a timed event is evaluated in the event's `timezone`.
For example, this daily event happens at 09:00 in `Europe/Paris`:

```ts
const event = {
  id: '1',
  title: 'Daily standup',
  start: '2024-03-01T08:00:00Z', // 09:00 in Paris (UTC+1 in winter)
  end: '2024-03-01T09:00:00Z',
  timezone: 'Europe/Paris',
  rrule: 'FREQ=DAILY',
};
```

When daylight saving time starts (March 31 in 2024), the event still happens at 09:00 in Paris.
The rule of an all-day event repeats on its dates, the same in every timezone.

When a DST transition skips the local time of an occurrence, the occurrence moves forward by the length of the gap: a daily event at 02:30 in `Europe/Paris` happens at 03:30 on the day clocks spring forward.
When a transition repeats the local time, the occurrence happens the first time the clock shows it.
Both rules follow the [RFC 5545](https://datatracker.ietf.org/doc/html/rfc5545#section-3.3.5) specification.

The event dialog reads and writes the recurrence rule in the event's `timezone` too: the weekday, the day of the month, and the **Until** day it offers are those of the event in its timezone, which can differ from the day the occurrence is displayed on.
When the event's `timezone` differs from `displayTimezone`, the dialog shows the name of the event's timezone next to the recurrence.

{{"demo": "TimezoneRecurringEvents.js", "bg": "inline", "defaultCodeOpen": false}}
