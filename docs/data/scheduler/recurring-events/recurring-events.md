---
productId: x-scheduler
title: Scheduler - Recurring events
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
---

# Scheduler - Recurring events [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

<p class="description">Use RRULE strings to create repeating events with daily, weekly, monthly, or yearly patterns.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

Use the `rrule` property to define the repeating pattern of an event, as an [RFC 5545 RRULE](https://datatracker.ietf.org/doc/html/rfc5545#section-3.3.10) string:

```ts
const event = {
  // ...other properties
  rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=TH',
};
```

The `rrule` property also accepts an object.
This rule is the same as the string above:

```ts
const event = {
  // ...other properties
  rrule: { freq: 'WEEKLY', interval: 2, byDay: ['TH'] },
};
```

Use the RRULE properties described on this page: the Scheduler doesn't support the other properties of RFC 5545.

Pass the `recurringEvents` feature to the `features` prop of `EventCalendarPremium`, of its standalone views, or of `EventTimelinePremium` to render recurring events:

```tsx
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';

<EventCalendarPremium features={{ recurringEvents: recurringEventsFeature }} />;
```

Without the feature, an event with an `rrule` renders once, on its start date, and editing, moving, or deleting it changes the whole series.

:::info
The `features` prop is read once, when the component mounts.
To change it, remount the component, for example with a `key`.
:::

Use the `exDates` property to exclude occurrences, with dates in the same format as `start`.
Deleting or editing a single occurrence adds its date to `exDates`, and the edited occurrence becomes a separate event, with `extractedFromId` set to the `id` of the series.

The rule of a timed event is evaluated in the event's `timezone`, and the rule of an all-day event on its dates, the same in every timezone.
See [Recurring events and timezones](/x/react-scheduler/timezone/#recurring-events-and-timezones) for details.

{{"demo": "RecurringEventsDataset.js", "bg": "inline", "defaultCodeOpen": false}}

## Frequency and interval

The RRULE string is composed of semicolon-separated `KEY=VALUE` pairs.
The two fundamental properties are:

- `FREQ`: the base frequency of the rule: `DAILY`, `WEEKLY`, `MONTHLY`, or `YEARLY`.
- `INTERVAL` _(optional, defaults to `1`)_: at which intervals the recurrence repeats, as a positive integer.
  For example, within a `DAILY` rule, a value of `8` means every eight days.

### Daily frequency

No extra property is required:

```ts
// Every day
rrule: 'FREQ=DAILY';

// Every two days
rrule: 'FREQ=DAILY;INTERVAL=2';
```

### Weekly frequency

Use the `BYDAY` property with weekday codes, without ordinals, to set the days of the week of the occurrences:

```ts
// Every week on Monday
rrule: 'FREQ=WEEKLY;BYDAY=MO';

// Every two weeks on Monday, Wednesday and Friday
rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR';
```

### Monthly frequency

Use either the `BYMONTHDAY` or the `BYDAY` property, not both:

- Use the `BYMONTHDAY` property with a single day number, from 1 to 31, to set the day of the month of the occurrences:

  ```ts
  // Every month on the 15th
  rrule: 'FREQ=MONTHLY;BYMONTHDAY=15';

  // Every two months on the 15th
  rrule: 'FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=15';
  ```

  A month without that day, like February for day 30, has no occurrence.

- Use the `BYDAY` property with a single weekday code and its ordinal, like `2TU` for the second Tuesday or `-1FR` for the last Friday:

  ```ts
  // Second Tuesday of every month
  rrule: 'FREQ=MONTHLY;BYDAY=2TU';

  // Last Friday of every month
  rrule: 'FREQ=MONTHLY;BYDAY=-1FR';

  // First Monday of every two months
  rrule: 'FREQ=MONTHLY;INTERVAL=2;BYDAY=1MO';
  ```

### Yearly frequency

No extra property is required:

```ts
// Every year on the event's start date (same month and day)
rrule: 'FREQ=YEARLY';

// Every two years on the event's start date (same month and day)
rrule: 'FREQ=YEARLY;INTERVAL=2';
```

Set the month and the day with the start of the event: a yearly rule with `BYMONTH`, `BYMONTHDAY`, or `BYDAY` throws an error.

## End boundary

Use either the `COUNT` or the `UNTIL` property, not both, to end the series.
Without them, the event repeats forever.

- Use the `COUNT` property to stop after a number of occurrences:

  ```ts
  // Stop after 5 occurrences
  rrule: 'FREQ=DAILY;COUNT=5';
  ```

- Use the `UNTIL` property to stop on a date.
  Write it as a date, `YYYYMMDD`, on an all-day event, and as a UTC date-time, `YYYYMMDDTHHmmssZ`, on a timed event, without dashes or colons:

  ```ts
  // An all-day event until December 31, 2025, included
  rrule: 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20251231';

  // A timed event until December 31, 2025 at 09:00 UTC, included
  rrule: 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20251231T090000Z';
  ```

  The `UNTIL` date is included: on an all-day event, the series includes its whole day, and on a timed event, an occurrence starting at that instant.
  A value of the other type logs a warning in development.
