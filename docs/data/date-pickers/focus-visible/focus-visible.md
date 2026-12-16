---
title: Date and Time Pickers - Focus visible
---

# Date and Time Pickers - Focus visible

<p class="description">Customize the focus ring that shows when users navigate the Date and Time Pickers with a keyboard.</p>

## Prerequisite

This feature requires Material UI 9.6 or later, and MUI X 9.20 or later.

:::warning
Material UI 9.4 and 9.5 also have the `focusVisible` theme option, but MUI X doesn't support it with those versions.
With them, some elements show no focus ring, or the wrong one.
Upgrade to Material UI 9.6 to use this feature.
:::

Enable it through the `focusVisible` property in a Material UI theme.
The Pickers use it automatically, so you don't need to set any prop on the picker:

```tsx
const theme = createTheme({ focusVisible: true });
```

See Material UI's [Focus visible](/material-ui/customization/focus-visible/) page for more details.

## Usage

When `focusVisible` is enabled, these elements show the focus ring: day cells, month and year buttons, clocks and their items, the buttons in the calendar header, shortcuts, and the toolbar buttons and tabs of the range pickers.

The fields follow the Material UI inputs.
A standard or filled field shows the focus ring when its underline is turned off with `disableUnderline`.
An outlined field, or a field that keeps its underline, uses the border or the underline to show focus instead.

:::info
The demos on this page turn off the ripple effect, so you only see the focus ring.
:::

Click **Reset focus** in the toolbar below the demo, then press <kbd class="key">Tab</kbd> to see the focus indicator move through the demo.
Use the arrow keys to move between items.
To reach the year list, open the month dropdown in the calendar header.

{{"demo": "FocusVisiblePickers.js"}}

## Style changes

When `focusVisible` is enabled, the Pickers change how days, months, years, and clock items show focus:

- The focus ring replaces the background color that these elements show on focus.
  An element that has the focus without the ring, for example after a click, keeps that background color.
- A selected item with focus shows a band in the contrast color between its fill and the focus ring, so the ring stays visible next to the fill.
  When `theme.focusVisible` sets its own `boxShadow`, the selected item shows that `boxShadow` instead of the band, the same as the other items.
  If that `boxShadow` has the color of the selected fill, add a contrasting layer before it, for example `boxShadow: '0 0 0 2px #fff, 0 0 0 4px #1976d2'`.
- While today's date has focus, it draws its circle with `box-shadow` instead of `outline`, so you see both the circle and the focus ring.

:::warning
A style override that sets the `outline` of the `today` class also replaces the focus ring while today's date has focus.
To keep the focus ring, add `:not(.Mui-focusVisible)` to the selector of the override.
:::

## Custom focus ring

The Pickers use the focus ring that you set in `theme.focusVisible`.
Days, month and year buttons, clock items, and the buttons in the calendar header and the toolbar use the [inner focus indicator](/material-ui/customization/focus-visible/#customizing-the-inner-focus-indicator), so `insetOverrides` applies to them.

The demo below uses a two-color focus ring: an outline, with a band in the paper color between the outline and the element.

{{"demo": "FocusVisibleRingPickers.js"}}
