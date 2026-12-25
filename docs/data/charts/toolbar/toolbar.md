---
title: Charts - Toolbar
productId: x-charts
components: Toolbar, ToolbarButton, ChartsToolbarPro, ChartsToolbarZoomInTrigger, ChartsToolbarZoomOutTrigger, ChartsToolbarRangeButtonTrigger, ChartsToolbarPrintExportTrigger, ChartsToolbarImageExportTrigger
---

# Charts - Toolbar

<p class="description">Add a toolbar to charts for quick access to common features.</p>

You can enable a toolbar on charts to give users quick access to certain features.
The toolbar is available on scatter, bar, line, pie, and radar charts.

To enable the toolbar, set the `showToolbar` prop to `true` on the chart component.

:::info
The toolbar is only displayed if there are actions available.
For example, if the chart doesn't have zooming enabled, then the zoom buttons don't appear.
:::

{{"component": "file://./demos/charts-toolbar/index.ts"}}

## Custom toolbar elements

You can customize basic components, such as buttons and tooltips, by passing custom elements to the `slots` prop of the chart.
You can use this to replace the default buttons with components from your design system.

If you're composing a custom component, you can provide these basic components as slots to `ChartsDataProvider`.

{{"component": "file://./demos/charts-toolbar-custom-elements/index.ts"}}

### Toolbar icons

The toolbar renders its icons with the `baseIcon` slot.
Props in `slotProps.baseIcon` go to all of them.
To set the icon size once for every chart, use the `MuiChartsDataProvider` theme key (radial charts read `MuiChartsRadialDataProvider`):

```tsx
const theme = createTheme({
  components: {
    MuiChartsDataProvider: {
      defaultProps: {
        slotProps: { baseIcon: { fontSize: 'medium' } },
      },
    },
  },
});
```

Props for a single icon, such as `slotProps.zoomInIcon`, take precedence over `slotProps.baseIcon`.
To render the icons with your own component, pass it to `slots.baseIcon`.

## Custom element rendering

You can use the `render` prop to customize the rendering of the toolbar's elements.
Pass a React element to the `render` prop of the `ToolbarButton` component to replace the default button with your own component.

This is useful when you want to render a custom component but use the toolbar's [accessibility](#accessibility) features, such as keyboard navigation and ARIA attributes, without implementing them yourself.

```tsx
<ToolbarButton render={<MyButton />} />
```

Alternatively, you can pass a function to the `render` prop, which receives the props and state as arguments.

```tsx
<ToolbarButton render={(props, state) => <MyButton {...props} />} />
```

The section below provides an example of this.

### Fully custom toolbar

You can partially or entirely replace the toolbar with a custom implementation to further customize its functionality.
To do so, provide a custom component to the `toolbar` slot.

You can use components such as `Toolbar` and `ToolbarButton` to build your own toolbar using the default components as a base, or create your own custom toolbar from scratch.

{{"component": "file://./demos/charts-toolbar-custom-toolbar/index.ts"}}

:::info
If you're replacing the toolbar with a custom one, the container should have the CSS class `chartsToolbarClasses.root`.

The `ChartsWrapper` component uses this class to place the toolbar relative to the legend and the chart.
If you're composing a custom component without `ChartsWrapper`, you can ignore this information.
:::

## Range buttons

Range buttons allow users to quickly zoom to predefined ranges from the toolbar.
They work with both time-series and ordinal (band/point) axes.

Pass the `rangeButtons` prop to the toolbar to configure the available ranges.
Each button zooms the chart to show a specific portion of the data.

{{"component": "file://./demos/charts-toolbar-range-buttons/index.ts"}}

### Range button values

The `value` property of each range button supports the following formats:

#### Calendar interval

Use `{ unit, step }` to show a time period from the end of the data. The `step` defaults to `1`.
Supported units: `'year'`, `'month'`, `'week'`, `'day'`, `'hour'`, `'minute'`, `'second'`, `'millisecond'`, and `'microsecond'`.

```tsx
{ label: '1M', value: { unit: 'month' } }
{ label: '3M', value: { unit: 'month', step: 3 } }
{ label: '1Y', value: { unit: 'year' } }
```

#### Absolute date range

Use `[startDate, endDate]` to zoom to a fixed date range.

```tsx
{ label: '2024 H1', value: [new Date(2024, 0, 1), new Date(2024, 6, 1)] }
```

#### Function

Use a function to compute custom zoom percentages (0–100).
The function receives a params object with the axis context:

- `scaleType` — The axis scale type (`'time'`, `'band'`, `'linear'`).
- `data` — The axis data values (available for ordinal axes).
- `domain` — The full domain bounds (`{ min, max }`). Timestamps for time axes, indices for ordinal.

```tsx
{ label: 'First half', value: () => ({ start: 0, end: 50 }) }
{ label: 'Last 5 items', value: ({ data }) => {
  const count = data.length;
  return { start: ((count - 5) / (count - 1)) * 100, end: 100 };
}}
```

#### Reset

Use `null` to reset zoom to show all data.

```tsx
{ label: 'All', value: null }
```

The following demo shows all value types together:

{{"component": "file://./demos/charts-toolbar-range-button-values/index.ts"}}

### Ordinal axes

Range buttons also work with ordinal (band/point) axes.
When the axis data contains date-like values, calendar intervals and absolute date ranges are matched against the data points automatically.
Function values receive index-based domain bounds instead of timestamps.

{{"component": "file://./demos/charts-toolbar-ordinal-range-buttons/index.ts"}}

### Initial selection

When `initialZoom` (or a controlled `zoomData`) matches a range button's computed range, that button is selected on first render without requiring user interaction.

{{"component": "file://./demos/charts-toolbar-range-buttons-initial-selection/index.ts"}}

### Custom toolbar with range buttons

You can use `ChartsToolbarRangeButtonTrigger` directly in a custom toolbar to have full control over layout and behavior.

{{"component": "file://./demos/charts-toolbar-custom-range-buttons/index.ts"}}

## Accessibility

`Toolbar` follows the [WAI-ARIA authoring practices](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/).

### ARIA

- The `Toolbar` component renders an element with the `toolbar` role
- The `Toolbar` component renders an element with `aria-orientation` set to `horizontal`
- You must apply a text label or an `aria-label` attribute to `ToolbarButton`

### Keyboard

The `Toolbar` component supports keyboard navigation.
It implements the roving tabindex pattern.

|                                                               Keys | Description                              |
| -----------------------------------------------------------------: | :--------------------------------------- |
|                                         <kbd class="key">Tab</kbd> | Moves focus into and out of the toolbar. |
| <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Tab</kbd></kbd> | Moves focus into and out of the toolbar. |
|                                        <kbd class="key">Left</kbd> | Moves focus to the previous button.      |
|                                       <kbd class="key">Right</kbd> | Moves focus to the next button.          |
|                                        <kbd class="key">Home</kbd> | Moves focus to the first button.         |
|                                         <kbd class="key">End</kbd> | Moves focus to the last button.          |
