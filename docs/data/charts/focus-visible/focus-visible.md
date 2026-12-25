---
title: Charts - Focus visible
---

# Charts - Focus visible

<p class="description">Customize the focus ring that shows when users navigate the charts with a keyboard.</p>

## Prerequisite

This feature requires Material UI 9.6 or later, and MUI X 9.21 or later.

:::warning
Material UI 9.4 and 9.5 also have the `focusVisible` theme option, but MUI X doesn't support it with those versions.
With them, some elements show no focus ring, or the wrong one.
Upgrade to Material UI 9.6 to use this feature.
:::

Enable it through the `focusVisible` property in a Material UI theme.
The charts use it automatically, so you don't need to set any prop on the chart:

```tsx
const theme = createTheme({ focusVisible: true });
```

See Material UI's [Focus visible](/material-ui/customization/focus-visible/) page for more details.

## Usage

When `focusVisible` is enabled, the chart shows the focus ring around its edge when it gets focus.
The first arrow key moves the focus ring to an item: a bar, a line or scatter mark, a pie slice, or a radar mark.

:::info
By default, the focus ring only shows when you use the keyboard.
With `focusItemOnClick`, a click on an item also shows the focus ring on that item.
:::

Click **Reset focus** in the toolbar below the demo, then press <kbd class="key">Tab</kbd> to see the focus indicator move through the demo.
Use the arrow keys to move between the items of a chart.

{{"demo": "FocusVisibleCharts.js"}}

### Pro and Premium charts

The heatmap, funnel, and sankey charts, and the range bars, map shapes, radial bars, and radial line marks of the Premium charts, show the focus ring the same way.
The Pro and Premium versions of the bar, line, scatter, pie, and radar charts use the same focus ring as the community charts.

{{"demo": "FocusVisibleProCharts.js"}}

## Style changes

When `focusVisible` is enabled, the charts change how the focused item shows focus:

- The focus ring replaces the outline in the primary text color that marks the focused item.
- The focus ring follows the shape of the item and sits outside it, at the distance set by `outlineOffset`.
- Pie slices, stacked bars, heatmap cells, funnel sections, and Sankey links touch each other, so the focus ring covers the edge of the items next to the focused one.

:::info
In a [composed chart](/x/react-charts/composition/), render `FocusedBar`, `FocusedRangeBar`, and `FocusedHeatmapCell` outside the plot clip group to see the full focus ring.
Inside the clip group, the plot edge cuts off the sides of the ring that reach past it.
:::

See [Accessibility](/x/react-charts/accessibility/#keyboard-support) for the keys that move the focus.

## Custom focus ring

The charts use the focus ring that you set in `theme.focusVisible`.
The color, width, and offset of the outline apply to the chart and to its items.
A `boxShadow` with one layer, such as `0 0 0 1px` and a color, fills the gap between the item and the focus ring.

The demo below uses a two-color focus ring: an outline, with a band in the paper color between the outline and the item.

{{"demo": "FocusVisibleRingCharts.js"}}

:::warning
The charts draw the focus ring of an item as an SVG shape, so only part of `theme.focusVisible` applies to it.
`outlineWidth` and `outlineOffset` must be numbers or `px` values, and only the `boxShadow` layers in the form `0 0 0 <length>px <color>` are drawn.
When `outlineColor` is `transparent` and no `boxShadow` layer can be drawn, the charts keep their default focus indicator.
A negative `outlineOffset` counts as `0`, so the focus ring touches the edge of the item.
`outlineStyle` and `insetOverrides` don't apply, because the focus ring of an item is always a solid line outside it.
:::
