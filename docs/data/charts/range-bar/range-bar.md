---
title: React Range Bar chart
productId: x-charts
components: BarChartPremium, RangeBarPlot, ChartsDataProviderPremium, ChartsContainerPremium, FocusedRangeBar
---

# Charts - Range Bar [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

<p class="description">Use range bar charts to show the span between minimum and maximum values across categories.</p>

## Overview

A range bar chart displays the span between two values for each category.

Each bar extends from a lower to an upper value.
This chart type works well for visualizing data like temperature ranges, project timelines, or performance intervals.

## Basics

To create a range bar chart, render `BarChartPremium` with at least one series of type `'rangeBar'`.

Each data point in a range bar series consists of a `{ start: number, end: number }` object.

{{"component": "file://./demos/basic-range-bar/index.ts"}}

### Using a dataset

You can use the `dataset` prop combined with `datasetKeys` or `valueGetter` on the series to extract range values from dataset items.
See the [Dataset](/x/react-charts/dataset/) page for more details.

## Customization

### Grid

You can add a grid in the background of the chart with the `grid` prop.

See [Axis—Grid](/x/react-charts/axis-ticks/#grid) for details.

### Border radius

To achieve rounded corners, set the `borderRadius` prop on `BarChartPremium` to any positive value.

When composing a custom component, set the `borderRadius` prop on the `RangeBarPlot` component.

{{"component": "file://./demos/range-bar-border-radius/index.ts"}}

### Color

You can set series colors for individual series or use the color palette.

Use a `colorMap` to map values to colors.
The color set by `colorMap` has priority over other color settings.

:::warning
Unlike other chart types, the `colorMap` property does not work for the numerical axis of range bar charts (that is, the y-axis for vertical range bar charts and the x-axis for horizontal range bar charts).
:::

See [Styling—Value-based colors](/x/react-charts/styling/#value-based-colors) for more details on `colorMap`.

{{"component": "file://./demos/range-bar-color-scale/index.ts"}}

### CSS

You can customize the range bar chart elements using CSS selectors.

Like a bar chart, each series renders a `g` element that contains a `data-series` attribute.
You can use this attribute to target elements based on their series.

{{"component": "file://./demos/range-bar-gradient/index.ts"}}

## Labels

You can display labels on the range bars.

If you provide `'value'` to the `barLabel` property of a range bar series, the range of that bar is shown as `start – end`.
Alternatively, the `barLabel` property accepts a function that is called with the range bar item and context about the bar.

To customize the position of the label, set a series' `barLabelPlacement` property to one of the following values:

- `center`: the label is centered on the bar.
- `outside`: the label is placed after the end of the range, from the point of view of its start.
  For a vertical range bar whose end is greater than its start, the label is above its top edge.

{{"component": "file://./demos/range-bar-label/index.ts"}}

:::info
Labels are not rendered when using the [WebGL renderer](#performance).
:::

:::info
When using `outside` placement, if the label doesn't fit in the chart area, it will be clipped.
To avoid this, you can decrease or increase the axis min/max, respectively, to make enough space for the labels.

With the `outside` placement, a custom `barLabel` slot receives the `x`, `y`, `width` and `height` of the half of the bar that contains the end of the range, not of the whole bar.
This keeps the label on the edge of the bar while it animates.
:::

### Custom labels

To display, change, or hide labels based on conditional logic, provide a function to the `barLabel` property.
Labels are not displayed if the function returns `null`.

The example below displays the temperature amplitude of each month and hides labels when the bar height is lower than 90px.

{{"component": "file://./demos/range-bar-custom-labels/index.ts"}}

## Click event

The click event handlers work similarly to bar charts.
See [Bars—Click events](/x/react-charts/bars/#click-events) for details.

{{"component": "file://./demos/range-bar-click/index.ts"}}

:::info
For `onAxisClick`, the `seriesValues` type will be missing `RangeBarValueType`.
For `onItemClick`, the `itemIdentifier` type will be missing `RangeBarItemIdentifier`.

To correct both types, add the following import:

```ts
import type {} from '@mui/x-charts-premium/moduleAugmentation/rangeBarOnClick';
```

:::

## Animation

Animation works similarly to bar charts.
See [Bars—Animation](/x/react-charts/bars/#animation) for details.

{{"component": "file://./demos/range-bar-animation/index.ts"}}

## Performance

For larger datasets, `BarChartPremium` supports a WebGL renderer that draws all range bars from a single `<canvas>` element.
Set the `renderer` prop to `"webgl"` to enable it.

The same trade-offs as the bar chart [WebGL renderer](/x/react-charts/bars/#webgl-renderer) apply.

{{"component": "file://./demos/web-gl-range-bars/index.ts"}}

## Composition

Use `ChartDataProviderPremium` to provide `series`, `xAxis`, and `yAxis` props for composition.

In addition to the shared chart components available for [composition](/x/react-charts/composition/), you can render the `RangeBarPlot` component to display the range bars and their labels.

The example below shows how `BarChartPremium` is composed:

```jsx
<ChartsDataProviderPremium>
  <ChartsWrapper>
    <ChartsLegend />
    <ChartsSurface>
      <ChartsGrid />
      <g clipPath={`url(#${clipPathId})`}>
        <BarPlot />
        <RangeBarPlot />
        <ChartsOverlay />
        <ChartsAxisHighlight />
        <FocusedBar />
        <FocusedRangeBar />
      </g>
      <ChartsAxis />
      <ChartsClipPath id={clipPathId} />
    </ChartsSurface>
    <ChartsTooltip />
  </ChartsWrapper>
</ChartsDataProviderPremium>
```

The example below follows a similar pattern and creates a project schedule chart using range bars to represent task durations.

{{"component": "file://./demos/range-bar-project-schedule/index.ts"}}
