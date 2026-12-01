---
title: Charts and Data Grid integration
---

# Charts - Data Grid integration [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

<p class="description">Learn how to integrate the MUI X Charts and Data Grid for better data visualization.</p>

MUI X Charts seamlessly integrate with the [Data Grid](/x/react-data-grid/) for data visualization with dynamic Chart updates based on the Data Grid state changes (whether through the Data Grid API or user interactions).

This integration is possible via the `<GridChartsIntegrationContextProvider />` and `<GridChartsRendererProxy />` components from the `@mui/x-data-grid-premium` package, and the `<ChartRenderer />` component from the `@mui/x-charts-premium` package.

Check [Data Grid - Charts integration](/x/react-data-grid/charts-integration/) for more information and examples.

The demo below shows how to implement all of the elements mentioned above:

{{"demo": "../../data-grid/charts-integration/GridChartsIntegrationBasic.js", "bg": "inline"}}

## Drill down into chart data

The reverse direction, from a chart to the records behind it, needs no dedicated component.
Use the chart [click events](/x/react-charts/bars/#click-events) to filter the rows passed to a Data Grid.

In the demo below, click a bar to list the orders of that region and month, or click anywhere else in a month to list all its orders.
The Data Grid toolbar lets users filter, sort, or export the selected records.

{{"demo": "ChartDrillDown.js"}}
