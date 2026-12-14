---
productId: x-scheduler
title: React Scheduler - Event dialog component
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventCalendar, EventCalendarPremium, EventTimelinePremium, StandaloneAgendaView, StandaloneAgendaViewPremium, StandaloneDayView, StandaloneDayViewPremium, StandaloneWeekView, StandaloneWeekViewPremium, StandaloneMonthView, StandaloneMonthViewPremium
---

# Scheduler - Event dialog

<p class="description">Compose the General tab of the event dialog with built-in and custom sections.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

:::info
Import the components and hooks on this page from `@mui/x-scheduler/event-dialog`, also when you use the premium components.
In an app that only depends on `@mui/x-scheduler-premium`, add `@mui/x-scheduler` to your dependencies.
:::

The event dialog opens when the user clicks an event or creates one.
Use the `eventDialogGeneralTab` slot to replace the content of its General tab: reorder the built-in sections, leave some out, and add sections of your own.
The slot replaces the whole tab, so render every built-in section you want to keep.
It renders in the editing form: a [read-only event](/x/react-scheduler/event-calendar/editing/#read-only) opens a summary instead.

## Basic usage

The demo below adds a **Priority** section between the built-in sections.
`useEventDialogFormField()` binds it to the `priority` property of the event, which is saved once the user changes it.

{{"demo": "CustomGeneralTab.js", "bg": "inline", "defaultCodeOpen": false}}

:::warning
Define the slot component at module scope, not inline in a render.
A component defined inside a render is a new component each time that render runs, so every section remounts and the fields lose focus.
:::

## Anatomy

```tsx
import * as React from 'react';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import {
  EventDialogDateTimeSection,
  EventDialogResourceAndColorSection,
  EventDialogDescriptionSection,
} from '@mui/x-scheduler/event-dialog';

function CustomGeneralTab() {
  return (
    <React.Fragment>
      <EventDialogDateTimeSection />
      <EventDialogResourceAndColorSection />
      <EventDialogDescriptionSection />
    </React.Fragment>
  );
}

<EventCalendar slots={{ eventDialogGeneralTab: CustomGeneralTab }} />;
```

Return a fragment from the slot component, as above: a wrapper element removes the spacing between the sections.
The built-in sections take no props.

### Event dialog general tab content

`<EventDialogGeneralTabContent />` is the default content of the tab: the date and time section, the resource and color section, and the description section, separated by dividers.
Render it from your slot component to add content after the built-in sections.

### Event dialog date time section

`<EventDialogDateTimeSection />` edits the start and end dates and times, and the all-day switch.

### Event dialog resource and color section

`<EventDialogResourceAndColorSection />` edits the resource and the color of the event.
See [Multiple resources per event](/x/react-scheduler/event-calendar/resources/#multiple-resources-per-event) for when its resource picker accepts several resources.

### Event dialog description section

`<EventDialogDescriptionSection />` edits the event description.

### Event dialog section fieldset and section header title

Wrap the fields of a custom section in `<EventDialogSectionFieldset />`, with an `<EventDialogSectionHeaderTitle />` as its first child, to give it the spacing, typography, and theme classes of the built-in sections.

## Custom fields

Use `useEventDialogFormField(key, parameters)` in a custom section to bind a field to the event property named `key`.
It returns:

- `value` and `setValue`: read and write the field. A value written with `setValue` is saved to the event. Write `undefined` to remove the property from the event.
- `error` and `errors`: the first validation message of the field, and all of them. See [Validation](#validation).
- `readOnly`: whether the property is read-only, because its `eventModelStructure` entry has a getter but no setter. Pass it to your input.

Pass `parameters.defaultValue` to seed the field when the event doesn't have the property.
A default the user doesn't change isn't saved.

Keep the values of your fields in the form through this hook, not in component state: the form keeps them when the slot remounts.

To replace a built-in section, bind your fields to the built-in keys, with the value formats of the `EventDialogBuiltInFormValues` type: the dates are `yyyy-MM-dd` strings, the times `HH:mm` strings, `resourceIds` is always an array, and `color: null` inherits the color of the resource or the default event color.

Give custom fields a key that isn't a `SchedulerEvent` property, such as `id`, `rrule`, or `readOnly`: the form doesn't save these.
Rename the properties of your event model named after a built-in key, such as `startDate`: the form can't read or write them.
A development warning points out both.

## Reading the edited occurrence

`useEventDialogOccurrence()` returns the occurrence the dialog is editing, for example to show data of the event that isn't part of the form.
Call it from a component rendered in the slot.

## Validation

Pass `parameters.validate` to `useEventDialogFormField()` to block the save while a field is invalid.
It runs when the user saves, and returns the error message, an array of messages, or `null` when the value is valid.
It can be async.
Render `error` next to your input, so users can fix the field.

The demo below adds a **Meeting link** section: an empty link is valid, but a link that doesn't start with `http://` or `https://` blocks the save.

{{"demo": "CustomValidation.js", "bg": "inline", "defaultCodeOpen": false}}

## Reordering and omitting sections

Render the built-in sections in any order and leave out the ones you don't need:

{{"demo": "ReorderAndOmitSections.js", "bg": "inline", "defaultCodeOpen": false}}

### Omitting the resource section with a required resource

When [`shouldEventRequireResource`](/x/react-scheduler/event-calendar/resources/#require-a-resource) is enabled, saving an event without a resource stays blocked, even without the resource section.
If your section replaces the resource picker, bind it to the `resourceIds` key, pass a `validate` function, and render its `error`, so users can fix the field.

The date range works the same way: an invalid or inverted range blocks the save even without the date and time section.
If your section replaces it, pass a `validate` function for the `startDate`, `startTime`, `endDate`, and `endTime` keys, and render their errors.

## Typing custom slot props

Pass extra props to the slot through `slotProps.eventDialogGeneralTab` and type them by augmenting the `EventDialogGeneralTabPropsOverrides` interface:

```tsx
declare module '@mui/x-scheduler/models' {
  interface EventDialogGeneralTabPropsOverrides {
    highlightColor?: string;
  }
}

<EventCalendar
  slots={{ eventDialogGeneralTab: CustomGeneralTab }}
  slotProps={{ eventDialogGeneralTab: { highlightColor: 'red' } }}
/>;
```
