---
productId: x-scheduler
githubLabel: 'scope: scheduler'
waiAria: https://www.w3.org/WAI/ARIA/apg/patterns/grid/
packageName: '@mui/x-scheduler'
---

# Scheduler - Accessibility

<p class="description">Learn how the Scheduler implements accessibility features and guidelines, including ARIA semantics, keyboard navigation, and localization of accessible labels.</p>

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

## ARIA structure and semantics

The Scheduler uses WAI-ARIA grid and tree roles to expose its structure to assistive technologies.

### Week and Day views

The day-time grid is exposed as a `role="grid"` named after the days it displays (for example, "July 6 – 12, 2025, events calendar"), with three logical rows:

|     Row | `aria-rowindex` | Content                                                                                                                                                                                                                                              |
| ------: | :-------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  Header | `1`             | Day column headers — `role="columnheader"` with an `aria-label` containing the full weekday name and date (for example, `"Monday 26"`)                                                                                                               |
| All-day | `2`             | All-day event cells — `role="gridcell"` named after the row label and the day, with its number of events. The row label (the `dayGridLabel` locale text) is visually hidden, `aria-hidden="true"`, and referenced via `aria-labelledby` on each cell |
|   Timed | `3`             | Per-column time cells                                                                                                                                                                                                                                |

The grid also exposes `aria-colcount` for the number of visible days and `aria-colindex` on every cell.
Today's column header carries `aria-current="date"`.

The time axis (hour labels and grid lines) is `aria-hidden="true"` as it is decorative.

### Month view

The month grid uses the same `role="grid"` pattern with `aria-rowcount`, `aria-colcount`, `aria-rowindex`, and `aria-colindex`.
It is named after the visible month, for example "July 2025, events calendar".
Each weekday header cell carries a `role="columnheader"`.
Each date cell's accessible name includes its weekday, month, and day in the order used by the active locale, including dates outside the displayed month.
When the Day view is available, the day number button is labeled with its action and date, for example "Go to July 2". To translate the action, set `localeText.goToDay`.
Today's cell carries `aria-current="date"`.

When `showWeekNumber` is enabled, the week-number labels are `aria-hidden="true"` but each day cell in that row references the week-number element via `aria-labelledby`, so screen readers can announce it.

### Mini calendar (side panel)

The mini calendar is exposed as a `role="grid"` with an `aria-label` (localized — default: `"Calendar"`).

The grid body is wrapped in a `role="rowgroup"` element. Each day cell consists of a `role="gridcell"` container (with `aria-colindex`) wrapping a button element.

The button element carries:

- `aria-label` — the full formatted date string
- `aria-current="date"` — on today's date
- `aria-selected` — on the currently active (selected) date
- A roving `tabIndex` — `0` on the active cell, `-1` on all others

Weekday column headers carry a `role="columnheader"` with an `aria-label` containing the full weekday name (for example, `"Sunday"`).

### Events

Each event element has `role="button"` and an `aria-label` that announces its title, when it happens, its day, its assigned resources, and whether it recurs, for example `"Running, 7:30 AM to 8:30 AM, Monday, May 26, 2025, Resource: Sport, Recurring"`.
The parts come from [locale text](#localization-of-aria-labels) keys, composed by `eventAriaLabel`.
A read-only event with an `href` is a native link instead, with the same `aria-label` (see [Events—Link](/x/react-scheduler/event-calendar/events/#link)).
On the Event Timeline, the announced resource is the one of the row the event is rendered in, and `getEventAriaLabel` can replace the name, for example to include details rendered through the `timelineEventContent` slot.

The previews rendered while creating, dragging or resizing an event, and the placeholders of multi-day events, are hidden from assistive technologies.
The resource color indicator inside an event is decorative (`aria-hidden="true"`).

Recurring event icons are `aria-hidden="true"` as they are decorative.

On the Event Timeline, dependency arrows are hidden from assistive technologies.
Instead, each successor describes the dependencies it waits on, for example "Cannot start until Design finishes.", through `aria-describedby`.

### Agenda view

The agenda is a layout grid, as described by the [grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/), with two columns: the days and their events.
It's a `role="grid"` named after the days it displays (for example, "July 3 – 14, 2025, events calendar"), with `aria-rowcount`, `aria-colcount`, and `aria-rowindex` on every row.

- Each day is a `role="rowgroup"` named after its date through `aria-labelledby`. The name of each event also contains its day (see [Events](#events)).
- Each event is a row of its own, with the event in a `role="gridcell"`.
- The day header is the `role="rowheader"` of the day's first row. Its `aria-label` contains the weekday, the month, and the day of the month (for example, `"Monday, May 26"`). Today's day header carries `aria-current="date"`.
- A day without events, shown when `showEmptyDaysInAgenda` is enabled, has a single row with its day header and an empty cell.
- When `showWeekNumber` is enabled, each week number is a row of its own before the first day of its week.

### Main calendar region

The main calendar view area is rendered as a `<section>` element with a localized `aria-label` (default: `"Calendar content"`), providing a named landmark region that assistive technology users can navigate to directly.

### Side panel

The inline side panel (mini calendar, divider, and resources tree) is rendered as an `<aside>` element, exposing the `complementary` landmark role. The header toolbar's toggle button references it via `aria-controls` and reflects its open state with `aria-expanded`.

While the panel is collapsed, it carries `aria-hidden="true"` so its content — including the mini calendar's focusable active day — is removed from the accessibility tree. The attribute is applied once the collapse animation has finished, and cleared when the panel reopens.

## Keyboard interactions

:::info
The key assignments in the table below apply to Windows and Linux users.

On macOS replace <kbd class="key">Ctrl</kbd> with <kbd class="key">⌘ Command</kbd>.

Some devices may lack certain keys, requiring the use of key combinations. In this case, replace:

- <kbd class="key">Home</kbd> with <kbd><kbd class="key">Fn</kbd>+<kbd class="key">Arrow Left</kbd></kbd>
- <kbd class="key">End</kbd> with <kbd><kbd class="key">Fn</kbd>+<kbd class="key">Arrow Right</kbd></kbd>
  :::

### Calendar grid

The Week, Day, and Month views implement the [grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/): the grid is a single tab stop, and the arrow keys move between its cells.

**Week and Day views** expose three logical rows: the header row (day names), the all-day row, and the timed-events row. Arrow keys move across all three rows.

**Month view** exposes the header row and one day-grid row per week. Arrow keys move between the header and each week row, and between individual weeks.

In right-to-left layouts, <kbd class="key">Arrow Left</kbd> and <kbd class="key">Arrow Right</kbd> are swapped, so the focus follows the visual direction.

|                                                               Keys | Description                                                                                                                                                                                                                |
| -----------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|                                  <kbd class="key">Arrow Left</kbd> | Moves focus to the previous column in the same row                                                                                                                                                                         |
|                                 <kbd class="key">Arrow Right</kbd> | Moves focus to the next column in the same row                                                                                                                                                                             |
|                                    <kbd class="key">Arrow Up</kbd> | Moves focus to the same column in the row above. In Week/Day view: from all-day row to header, or from time-grid row to all-day. In Month view: from a week row to the one above, or from the first week row to the header |
|                                  <kbd class="key">Arrow Down</kbd> | Moves focus to the same column in the row below                                                                                                                                                                            |
|                                        <kbd class="key">Home</kbd> | Moves focus to the first cell of the row                                                                                                                                                                                   |
|                                         <kbd class="key">End</kbd> | Moves focus to the last cell of the row                                                                                                                                                                                    |
| <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Home</kbd></kbd> | Moves focus to the first cell of the grid                                                                                                                                                                                  |
|  <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">End</kbd></kbd> | Moves focus to the last cell of the grid                                                                                                                                                                                   |
|                                   <kbd class="key">Page Down</kbd> | Moves to the next month, week, or day, depending on the view. Focus stays on the same day of the month in the Month view, and on the same cell in the Week and Day views                                                   |
|                                     <kbd class="key">Page Up</kbd> | Moves to the previous month, week, or day, depending on the view                                                                                                                                                           |
|          <kbd class="key">Enter</kbd> or <kbd class="key">F2</kbd> | On a day-grid or time-grid cell: moves focus to the first item of the cell. On a header cell, <kbd class="key">Enter</kbd> opens that day's view                                                                           |
|                                           <kbd class="key">C</kbd> | Creates an event in the focused cell                                                                                                                                                                                       |

Each day cell's accessible name includes its date and its number of events, for example "Wednesday, July 2, has 2 events".

#### Tab sequence

<kbd class="key">Tab</kbd> moves into the grid, on the last focused cell or on the current day, and the next <kbd class="key">Tab</kbd> moves out of it.

#### Inside a cell

Once you move into a cell, focus goes through its items: the events, and in the Month view the day number button first and the "+N more" button last.

|                                                                                 Keys | Description                                       |
| -----------------------------------------------------------------------------------: | :------------------------------------------------ |
|              <kbd class="key">Arrow Down</kbd> or <kbd class="key">Arrow Right</kbd> | Moves focus to the next item, wrapping around     |
|                 <kbd class="key">Arrow Up</kbd> or <kbd class="key">Arrow Left</kbd> | Moves focus to the previous item, wrapping around |
| <kbd class="key">Tab</kbd> / <kbd class="key">Shift</kbd>+<kbd class="key">Tab</kbd> | Same as the arrow keys                            |
|                           <kbd class="key">Escape</kbd> or <kbd class="key">F2</kbd> | Moves focus back to the cell                      |

On touch devices, activating an event shows a toolbar with its actions instead of opening it.
<kbd class="key">Tab</kbd> then moves between the event and the toolbar, the arrow keys, <kbd class="key">Home</kbd> and <kbd class="key">End</kbd> move between its buttons, and <kbd class="key">Escape</kbd> closes it.

### Agenda view

The Agenda view implements the same [grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) as the calendar grid, with a cell per event: the agenda is a single tab stop, and the arrow keys move between its events.

|                                                                                   Keys | Description                                                                           |
| -------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------ |
|                                                      <kbd class="key">Arrow Down</kbd> | Moves focus to the next event, in the same day or in the next day with events         |
|                                                        <kbd class="key">Arrow Up</kbd> | Moves focus to the previous event, in the same day or in the previous day with events |
|                                                            <kbd class="key">Home</kbd> | Moves focus to the first event of the agenda                                          |
|                                                             <kbd class="key">End</kbd> | Moves focus to the last event of the agenda                                           |
|                                                       <kbd class="key">Page Down</kbd> | Moves focus to the first event of the next day with events                            |
|                                                         <kbd class="key">Page Up</kbd> | Moves focus to the first event of the previous day with events                        |
|                           <kbd class="key">Enter</kbd> or <kbd class="key">Space</kbd> | Opens the focused event                                                               |
| <kbd class="key">Shift</kbd>+<kbd class="key">F10</kbd> or <kbd class="key">Menu</kbd> | Opens the [event context menu](#event-context-menu) for the focused event             |

Unlike in the other views, <kbd class="key">Page Down</kbd> and <kbd class="key">Page Up</kbd> don't change the displayed dates: use the **Previous** and **Next** buttons of the header toolbar.
Focus stays on the first or the last event when there is no event to move to.

<kbd class="key">Tab</kbd> moves into the agenda, on the last focused event or on the first one, and the next <kbd class="key">Tab</kbd> moves out of it.
When the displayed dates change, the first event becomes the tab stop again.

### Resources sidebar

The Resources sidebar uses the [MUI X Rich Tree View](/x/react-tree-view/) internally and inherits its full keyboard behavior. See the [Tree View accessibility page](/x/react-tree-view/accessibility/) for the complete keyboard interaction reference.

<kbd class="key">Space</kbd> additionally toggles the visibility (checked state) of the focused resource.

### Menus and popovers

|                                                                                   Keys | Description                                                                                                                                                                  |
| -------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|                                                          <kbd class="key">Escape</kbd> | Closes the View Switcher menu, Preferences menu, More Events popover, event context menu, grid context menu, or delete confirmation dialog                                   |
|                           <kbd class="key">Enter</kbd> or <kbd class="key">Space</kbd> | Activates (opens) a focused event                                                                                                                                            |
| <kbd class="key">Shift</kbd>+<kbd class="key">F10</kbd> or <kbd class="key">Menu</kbd> | Opens the [event context menu](#event-context-menu) for a focused event, or the [grid context menu](#grid-context-menu) for a focused cell (mouse/trackpad only — see below) |

## Live region announcements

The Event Calendar has a visually hidden `role="status"` region.
When the view or the visible dates change (for example, clicking **Next week** or opening a day from the Month view), screen readers announce the new view and dates, like "Day view, Monday, July 7, 2025", without requiring focus to move.

## Event dialog

The Event Dialog is a non-modal dialog (`aria-modal="false"`) that floats next to the event that opened it.
The dialog is labeled by its event title via `aria-labelledby`.

### Read-only dialog

- The Close button carries a localized `aria-label` (default: `"Close"`).

### Editable dialog

- The event title input is labeled with a localized `aria-label` (default: `"Event title"`).
- The color picker group has an `aria-label` (default: `"Event color"`), and each individual color option button is labeled (for example, `"Select green as event color"`).
- When the dialog shows the General and Recurrence tabs, the General tab panel uses `role="tabpanel"` with `aria-labelledby` pointing to its tab; without tabs the panel claims no tab semantics. The panel and its attributes stay owned by the dialog when the tab content is replaced through the [`eventDialogGeneralTab` slot](/x/react-scheduler/components/event-dialog/).
- The Recurrence tab panel uses `role="tabpanel"` with `aria-labelledby` pointing to its tab.
- The recurring scope confirmation dialog radio group has an `aria-label` (default: `"Editing recurring events scope"`).
- The delete confirmation dialog, unlike the Event Dialog itself, is modal. It is labeled by its title via `aria-labelledby` and described by its message via `aria-describedby`. On Cancel, Escape, or a backdrop click, nothing is deleted and focus returns to the control that opened it (the toolbar's Delete button, the dialog's own Delete event button, or the event itself from the context menu). Once a deletion is confirmed, focus moves to the grid cell that owned the event, or — in the agenda view, which has no such cell — to the next event, or the previous one if none follows.

## More Events popover

When a month cell has more events than can be displayed, a **"X more"** button opens a popover listing all events for that day.

- The popover header shows the formatted date (for example, `"Mon, May 26"`).
- Each event inside the popover has the same `aria-label` as in the grid (see [Events](#events)).
- Opening the popover moves focus to its first event, and the arrow keys move between the events, wrapping around. Event items have `role="button"` with `tabIndex="0"`, and respond to the [same keys](#menus-and-popovers) as in the grid.
- Editing an event from the popover closes the popover with it. When focus would otherwise be lost, it returns to the **"X more"** button that opened it, or to the day cell if editing left the day with too few events for that button to be displayed. Focus that already moved outside the popover is preserved.
- The popover's list follows the day's events, and stays open while the day still has more events than the cell can display. When the focused event, or the one whose context menu is open, is removed (for example, deleted from that menu), focus moves to the next event in the list, or to the previous one if it was the last. Once every event fits in the cell, the **"X more"** button is no longer displayed, so the popover closes and focus moves to the day cell.

## View switcher

The view switcher button exposes `aria-haspopup="true"`, `aria-expanded`, and `aria-controls`.
Inside the menu, each view uses `role="menuitemradio"` with `aria-checked`, so the current view is announced as checked.
When the calendar is narrow, the side panel drawer lists the views with the same semantics.

## Preferences menu

The Preferences menu button exposes `aria-haspopup="true"`, `aria-expanded`, and `aria-controls`.
Inside the menu:

- Toggle items (for example, **Show weekends**, **Show week number**) use `role="menuitemcheckbox"` with `aria-checked`.
- Time format options use `role="menuitemradio"` with `aria-checked`.

## Event context menu

Right-clicking an event, or pressing <kbd class="key">Shift</kbd>+<kbd class="key">F10</kbd> or the <kbd class="key">Menu</kbd> key while it is focused, opens a context menu with **Edit** and **Delete** actions.

- The menu exposes `role="menu"` (via MUI's `Menu`) with a localized `aria-label` (default: `"Event actions"`).
- **Edit** opens the event dialog directly, the same as clicking the event on a mouse/trackpad.
- **Delete** opens a confirmation dialog before removing the event, unless `eventDeletion={{ confirmation: false }}` is set. For a recurring event it opens the recurring scope confirmation dialog instead, the same as the Delete action in the event dialog and the armed-event toolbar.
- After **Delete** removes the event, focus moves as described for the [delete confirmation dialog](#editable-dialog). In the More Events popover, it moves to the next event instead (see [More Events popover](#more-events-popover)).
- If the event is removed while the menu is open, for example by an update of the `events` prop, the menu closes and focus moves the same way as after **Delete**.
- For a read-only event, **Edit** is replaced by **Show details** — it opens the same read-only view a click would, and **Delete** is omitted, matching every other surface's mutation gate (the dialog swaps to its read-only content, and the armed toolbar never appears for one).

The menu is suppressed on a coarse pointer (touch): activating an event there arms its toolbar instead of opening the dialog directly — which already exposes Edit and Delete — so right-click falls through to that same behavior rather than opening a redundant menu. This check is on pointer type alone; it doesn't depend on which view or layout is rendering the event.

## Grid context menu

Right-clicking the grid outside any event, or pressing <kbd class="key">Shift</kbd>+<kbd class="key">F10</kbd> or the <kbd class="key">Menu</kbd> key on a focused cell (or a focused row of events in the Event Timeline), opens a context menu with a **New event** action.
It's available in the day, week, and month views of the Event Calendar, and in the Event Timeline.

- The menu exposes `role="menu"` (via MUI's `Menu`) with a localized `aria-label` (default: `"Grid actions"`).
- **New event** starts the same creation flow as clicking (or double-clicking) the grid: the event starts at the right-clicked time in the day and week views, on the right-clicked day in the month view and the all-day row, and in the right-clicked resource row in the Event Timeline.
- When event creation is disabled (`eventCreation={false}` or `readOnly`), the menu has no action, so it doesn't open and the browser's native context menu is shown instead.
- Right-clicking an event still opens the [event context menu](#event-context-menu).
- Like the event context menu, the menu is suppressed on a coarse pointer (touch).
- From the keyboard, **New event** creates the same event as <kbd class="key">C</kbd> on the focused cell. In the Event Timeline, the event starts at the start of the visible range, in the focused row.

## Localization of ARIA labels

All user-facing accessible labels are provided through the `localeText` prop and can be customized.
The following keys are specifically relevant to accessibility:

```ts
{
  // Main calendar region
  calendarContentAriaLabel: 'Calendar content',

  // Event dialog
  closeButtonAriaLabel: 'Close',
  eventTitleAriaLabel: 'Event title',
  colorPickerLabel: 'Event color',
  selectColorAriaLabel: (color) => `Select ${color} as event color`,
  radioGroupAriaLabel: 'Editing recurring events scope',
  deleteConfirmationTitle: 'Delete this event?',
  deleteConfirmationMessage: 'This action is irreversible. Are you sure you want to proceed?',

  // Event context menu
  eventContextMenuAriaLabel: 'Event actions',
  showEventDetails: 'Show details',

  // Grid context menu
  gridContextMenuAriaLabel: 'Grid actions',
  newEvent: 'New event',

  // Events
  eventAriaLabelTimeRange: (start, end) => `${start} to ${end}`,
  eventAriaLabelDateRange: (start, end) => `From ${start} to ${end}`,
  eventAriaLabelAllDay: 'All day',
  eventAriaLabelRecurring: 'Recurring',
  resourceAriaLabel: (resourceName, position) => {
    if (position === 'following') {
      return resourceName;
    }

    return `${position === 'first' ? 'Resources' : 'Resource'}: ${resourceName}`;
  },
  // Composes the name. `date` is always set; `when` is the time range or "All day", and is
  // left out for a timed event that spans several days, since `date` then carries the times.
  eventAriaLabel: ({ title, when, date, resource, recurring }) =>
    [title, when, date, resource, recurring].filter(Boolean).join(', '),

  // Month view
  hiddenEvents: (count) => `${count} more..`,
  weekNumberAriaLabel: (weekNumber) => `Week ${weekNumber}`,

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
}
```

See the [Event Calendar localization page](/x/react-scheduler/event-calendar/localization/) and the [Event Timeline localization page](/x/react-scheduler/event-timeline/localization/) for the full list of available keys and instructions on how to apply them.

## Known limitations

### No arrow key navigation in the mini calendar

The mini calendar in the side panel exposes `role="grid"` and a roving `tabIndex` on the active date, but arrow key navigation between day cells is not implemented. Clicking a date or using the previous/next month buttons are the only supported interaction methods.

### No keyboard interactions for Event Timeline dependencies

Dependencies can't be created, selected, or edited with the keyboard.

## API

- [EventCalendar](/x/api/scheduler/event-calendar/)
- [EventCalendarPremium](/x/api/scheduler/event-calendar-premium/)
- [EventTimelinePremium](/x/api/scheduler/event-timeline-premium/)
