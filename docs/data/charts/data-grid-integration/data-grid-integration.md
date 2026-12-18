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

The demo below shows the pull requests merged into MUI X in the second half of 2025, excluding dependency updates, releases, and translations.
Click a bar to list the pull requests of that product and month, click anywhere else in a month to list all of them, or click a pie slice to narrow down the current month by product.
The Data Grid toolbar lets users search, filter, or export the matching pull requests.
This pattern only needs the MIT packages `@mui/x-charts` and `@mui/x-data-grid`.

It also works in reverse: selecting a row sets the controlled [`highlightedItem`](/x/react-charts/highlighting/#controlled-item-highlight) of both charts to the bar and slice that contain the pull request.

{{"demo": "ChartDrillDown.js"}}
