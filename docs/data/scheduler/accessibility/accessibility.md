---
productId: x-scheduler
githubLabel: 'scope: scheduler'
waiAria: https://www.w3.org/WAI/ARIA/apg/patterns/grid/
packageName: '@mui/x-scheduler'
---

# Scheduler - Accessibility

<p class="description">Learn how the Scheduler implements accessibility features and guidelines, including keyboard navigation, screen readers, and localization of accessible labels.</p>

## Guidelines

Common conformance guidelines for accessibility include:

- Globally accepted standard: [WCAG](https://www.w3.org/WAI/standards-guidelines/wcag/)
- US:
  - [ADA](https://www.ada.gov/) - US Department of Justice
  - [Section 508](https://www.section508.gov/) - US federal agencies
- Europe: [EAA](https://commission.europa.eu/strategy-and-policy/policies/justice-and-fundamental-rights/disability/european-accessibility-act-eaa_en) (European Accessibility Act)

[WCAG 2.2](https://www.w3.org/TR/WCAG22/) has three levels of conformance: A, AA, and AAA.
Level AA exceeds the basic criteria for accessibility and is a common target for most organizations, so this is what we aim to support.

The [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) provide valuable information on how to optimize the accessibility of a scheduler component.

## Screen reader compatibility

Screen readers announce text from the `localeText` prop: translate it along with the visible text (see [Localization of accessible labels](#localization-of-accessible-labels)).

In the Event Calendar, screen readers announce the new view and dates when they change, for example "Day view, Monday, July 7, 2025" after opening a day from the Month view.
Screen reader users can also jump to the calendar content and to the side panel, which are landmarks.

### Week and Day views

Screen readers announce the grid with the days it displays, for example "July 6 – 12, 2025, events calendar", and today's column as the current date.
Each cell announces its day and its number of events, for example "Wednesday, July 2, has 2 events".
The cells of the all-day row also announce the name of the row, from `localeText.dayGridLabel`.

### Month view

Screen readers announce the grid with the visible month, for example "July 2025, events calendar", and today's cell as the current date.
Each cell announces its day and its number of events, including the days outside the displayed month.
When the Day view is available, the day number button announces its action and its date, for example "Go to July 2".
To translate the action, set `localeText.goToDay`.
When the week numbers are shown (the `showWeekNumber` preference), screen readers announce the week number with each day of the week.

### Events

Screen readers announce each event with its title, when it happens, its day, its resource, and whether it recurs, for example "Running, 7:30 AM to 8:30 AM, Monday, May 26, 2025, Resource: Sport, Recurring".
To change the parts or their order, override the `eventAriaLabel` key of the `localeText` prop (see [Localization of accessible labels](#localization-of-accessible-labels)).
A read-only event with an `href` is announced as a link, with the same name (see [Events—Link](/x/react-scheduler/event-calendar/events/#link)).

On the Event Timeline, the announced resource is the one of the event's row.
Use the `getEventAriaLabel` prop to replace the name, for example to announce details rendered through the `timelineEventContent` slot.
Screen readers also announce the dependencies an event waits on, for example "Cannot start until Design finishes."

## Keyboard interactions

:::info
The key assignments in the table below apply to Windows and Linux users.

On macOS replace <kbd class="key">Ctrl</kbd> with <kbd class="key">⌘ Command</kbd>.

Some devices may lack certain keys, requiring the use of key combinations. In this case, replace:

- <kbd class="key">Home</kbd> with <kbd><kbd class="key">Fn</kbd>+<kbd class="key">Arrow Left</kbd></kbd>
- <kbd class="key">End</kbd> with <kbd><kbd class="key">Fn</kbd>+<kbd class="key">Arrow Right</kbd></kbd>

:::

### Calendar grid

The Week, Day, and Month views follow the [grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/): the grid is a single tab stop, and the arrow keys move between its cells.
In the Week and Day views, the grid has three rows: the day headers, the all-day events, and the timed events.
In the Month view, it has the weekday headers and one row per week.

In right-to-left layouts, <kbd class="key">Arrow Left</kbd> and <kbd class="key">Arrow Right</kbd> are swapped, so the focus follows the visual direction.

|                                                               Keys | Description                                                                                                                                                              |
| -----------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|                                  <kbd class="key">Arrow Left</kbd> | Moves focus to the previous column in the same row                                                                                                                       |
|                                 <kbd class="key">Arrow Right</kbd> | Moves focus to the next column in the same row                                                                                                                           |
|                                    <kbd class="key">Arrow Up</kbd> | Moves focus to the same column in the row above                                                                                                                          |
|                                  <kbd class="key">Arrow Down</kbd> | Moves focus to the same column in the row below                                                                                                                          |
|                                        <kbd class="key">Home</kbd> | Moves focus to the first cell of the row                                                                                                                                 |
|                                         <kbd class="key">End</kbd> | Moves focus to the last cell of the row                                                                                                                                  |
| <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Home</kbd></kbd> | Moves focus to the first cell of the grid                                                                                                                                |
|  <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">End</kbd></kbd> | Moves focus to the last cell of the grid                                                                                                                                 |
|                                   <kbd class="key">Page Down</kbd> | Moves to the next month, week, or day, depending on the view. Focus stays on the same day of the month in the Month view, and on the same cell in the Week and Day views |
|                                     <kbd class="key">Page Up</kbd> | Moves to the previous month, week, or day, depending on the view                                                                                                         |
|          <kbd class="key">Enter</kbd> or <kbd class="key">F2</kbd> | Moves focus to the first item of the cell. On a day header, <kbd class="key">Enter</kbd> opens that day's view                                                           |
|                                           <kbd class="key">C</kbd> | Creates an event in the focused cell                                                                                                                                     |

#### Tab sequence

<kbd class="key">Tab</kbd> moves into the grid, on the last focused cell or on the current day, and the next <kbd class="key">Tab</kbd> moves out of it.

#### Inside a cell

Once in a cell, the focus moves through its items: the events, plus the day number button and the **N more** button in the Month view.

|                                                                                             Keys | Description                                       |
| -----------------------------------------------------------------------------------------------: | :------------------------------------------------ |
|                          <kbd class="key">Arrow Down</kbd> or <kbd class="key">Arrow Right</kbd> | Moves focus to the next item, wrapping around     |
|                             <kbd class="key">Arrow Up</kbd> or <kbd class="key">Arrow Left</kbd> | Moves focus to the previous item, wrapping around |
| <kbd class="key">Tab</kbd> or <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Tab</kbd></kbd> | Same as the arrow keys                            |
|                                       <kbd class="key">Escape</kbd> or <kbd class="key">F2</kbd> | Moves focus back to the cell                      |

On touch devices, activating an event shows a toolbar with its actions instead of opening it.
<kbd class="key">Tab</kbd> then moves between the event and the toolbar, the arrow keys, <kbd class="key">Home</kbd> and <kbd class="key">End</kbd> move between its buttons, and <kbd class="key">Escape</kbd> closes it.

### Resources sidebar

The resources list of the side panel has the keyboard interactions of the Tree View.
See [Tree View—Accessibility](/x/react-tree-view/accessibility/) for the keys.
<kbd class="key">Space</kbd> shows or hides the focused resource.

### Event Timeline

Each row of the Event Timeline has a title cell and an events cell.

|                                                         Keys | Description                                                            |
| -----------------------------------------------------------: | :--------------------------------------------------------------------- |
|                              <kbd class="key">Arrow Up</kbd> | Moves focus to the same cell in the row above                          |
|                            <kbd class="key">Arrow Down</kbd> | Moves focus to the same cell in the row below                          |
|                            <kbd class="key">Arrow Left</kbd> | Moves focus from the events cell to the title cell                     |
|                           <kbd class="key">Arrow Right</kbd> | Moves focus from the title cell to the events cell                     |
| <kbd class="key">Enter</kbd> or <kbd class="key">Space</kbd> | On the title cell of a resource with children, expands or collapses it |

In right-to-left layouts, <kbd class="key">Arrow Left</kbd> and <kbd class="key">Arrow Right</kbd> are swapped.
Links, buttons, and inputs rendered by the `timelineResourceTitle` slot keep their own keys: they don't toggle the collapse, and the arrow keys don't move focus to another cell.

### Menus and popovers

|                                                                                              Keys | Description                                                              |
| ------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------- |
|                                                                     <kbd class="key">Escape</kbd> | Closes the open menu, popover, or dialog                                 |
|                                      <kbd class="key">Enter</kbd> or <kbd class="key">Space</kbd> | Opens the focused event                                                  |
| <kbd><kbd class="key">Shift</kbd>+<kbd class="key">F10</kbd></kbd> or <kbd class="key">Menu</kbd> | Opens the [event context menu](#event-context-menu) of the focused event |

## Event dialog

Screen readers announce the event dialog with the title of its event.

The delete confirmation dialog is modal.
Closing it with **Cancel**, <kbd class="key">Escape</kbd>, or a click outside keeps the event and returns the focus to the control that opened it.
Once the deletion is confirmed, the focus moves to the cell or the row that held the event.
In the Agenda view, it moves to the next event, or to the previous one when none follows.

## More Events popover

In the Month view, the **N more** button of a day opens a popover with all the events of that day.

- Screen readers announce each event of the popover with the same name as in the grid (see [Events](#events)).
- Opening the popover moves the focus to its first event. The arrow keys move between the events, wrapping around, and the events respond to the [same keys](#menus-and-popovers) as in the grid.
- When the focused event is removed, for example deleted from its context menu, the focus moves to the next event, or to the previous one when it was the last.
- Editing an event closes the popover, and the focus returns to the **N more** button. When the day's events all fit in the cell, the popover closes and the focus moves to the day cell.

## Event context menu

Right-clicking an event, or pressing <kbd><kbd class="key">Shift</kbd>+<kbd class="key">F10</kbd></kbd> or the <kbd class="key">Menu</kbd> key while it's focused, opens a context menu with **Edit** and **Delete** actions:

- **Edit** opens the event dialog, the same as clicking the event.
- **Delete** asks for confirmation before removing the event, unless `eventDeletion={{ confirmation: false }}` is set. For a recurring event, it asks which occurrences to delete instead.
- After **Delete** removes the event, the focus moves as described for the [event dialog](#event-dialog). In the More Events popover, it moves to the next event instead (see [More Events popover](#more-events-popover)).

On a read-only event, **Show details** replaces **Edit** and opens the same read-only view as a click, and **Delete** isn't shown.
On touch devices, the event toolbar replaces the menu: activating an event shows it, with the same actions.

## Grid context menu

Right-clicking the grid outside any event opens a context menu with a **New event** action.
It's available in the Day, Week, and Month views of the Event Calendar, and in the Event Timeline.

- **New event** starts creating an event at the right-clicked time in the Day and Week views, on the right-clicked day in the Month view and the all-day row, and in the right-clicked resource row in the Event Timeline.
- When event creation is disabled (`eventCreation={false}` or `readOnly`), the browser's context menu opens instead.
- Like the event context menu, it doesn't open on touch devices.

To create an event from the keyboard in the Event Calendar, press <kbd class="key">C</kbd> on a cell (see [Calendar grid](#calendar-grid)).

## Localization of accessible labels

When you translate the Scheduler, include the following keys, which hold text that only screen readers announce:

```ts
const localeText = {
  // Calendar content
  calendarContentAriaLabel: 'Calendar content',
  visibleRangeAnnouncement: (view, range) => `${view} view, ${range}`,

  // Grid
  calendarGridAriaLabel: (range) => `${range}, events calendar`,
  gridCellAriaLabel: (date, eventCount) =>
    `${date}, has ${eventCount === 0 ? 'no' : eventCount} ${eventCount === 1 ? 'event' : 'events'}`,
  dayGridLabel: 'All-day and multi-day events',
  goToDay: (date) => `Go to ${date}`,
  weekNumberAriaLabel: (weekNumber) => `Week ${weekNumber}`,

  // Event dialog
  closeButtonAriaLabel: 'Close',
  eventTitleAriaLabel: 'Event title',
  colorPickerLabel: 'Event color',
  selectColorAriaLabel: (color) => `Select ${color} as event color`,
  radioGroupAriaLabel: 'Editing recurring events scope',

  // Context menus
  eventContextMenuAriaLabel: 'Event actions',
  gridContextMenuAriaLabel: 'Grid actions',

  // Events
  eventAriaLabelTimeRange: (start, end) => `${start} to ${end}`,
  eventAriaLabelDateRange: (start, end) => `From ${start} to ${end}`,
  eventAriaLabelAllDay: 'All day',
  eventAriaLabelRecurring: 'Recurring',
  resourceAriaLabel: (resourceName) => `Resource: ${resourceName}`,
  // Composes the name. `date` is always set; `when` is the time range or "All day", and is
  // left out for a timed event that spans several days, since `date` then carries the times.
  eventAriaLabel: ({ title, when, date, resource, recurring }) =>
    [title, when, date, resource, recurring].filter(Boolean).join(', '),

  // Mini calendar
  miniCalendarLabel: 'Calendar',
  miniCalendarGoToPreviousMonth: 'Show previous month in calendar',
  miniCalendarGoToNextMonth: 'Show next month in calendar',

  // Header toolbar
  previousTimeSpan: (timeSpan) => `Previous ${timeSpan}`,
  nextTimeSpan: (timeSpan) => `Next ${timeSpan}`,
  openSidePanel: 'Open side panel',
  closeSidePanel: 'Close side panel',
  viewSwitcherAriaLabel: 'Views',

  // Event Timeline
  timelineResourceExpand: 'Expand resource',
  timelineResourceCollapse: 'Collapse resource',
  // Also `dependencyStartToStartDescription`, `dependencyFinishToFinishDescription`,
  // and `dependencyStartToFinishDescription`, for the other dependency types.
  dependencyFinishToStartDescription: ({ title, lag }) =>
    `Cannot start until ${lag === null ? '' : `${lag} after `}${title} finishes.`,
};
```

See [Event Calendar—Localization](/x/react-scheduler/event-calendar/localization/) and [Event Timeline—Localization](/x/react-scheduler/event-timeline/localization/) to pass them to the component.

## Known limitations

### Mini calendar

To change the visible date from the keyboard, use the buttons of the header toolbar, or <kbd class="key">Page Up</kbd> and <kbd class="key">Page Down</kbd> in the grid.
The arrow keys don't move between the dates of the mini calendar.

### Event Timeline dependencies

Create, select, and edit dependencies with a pointer.
Once a dependency is selected, <kbd class="key">Delete</kbd> or <kbd class="key">Backspace</kbd> deletes it, and <kbd class="key">Escape</kbd> deselects it.

## API

- [EventCalendar](/x/api/scheduler/event-calendar/)
- [EventCalendarPremium](/x/api/scheduler/event-calendar-premium/)
- [EventTimelinePremium](/x/api/scheduler/event-timeline-premium/)
