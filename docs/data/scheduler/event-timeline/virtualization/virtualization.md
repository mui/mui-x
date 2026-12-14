---
productId: x-scheduler
packageName: '@mui/x-scheduler-premium'
githubLabel: 'scope: scheduler'
---

# Event Timeline - Virtualization

<p class="description">Give the Event Timeline a container with a bounded size so it can render large numbers of resources and events.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

The Event Timeline virtualizes its rows and columns to handle large numbers of resources and events.
It renders the cells in view, and renders the others as the user scrolls.

## Container shape

Give the Event Timeline a parent container with a bounded width and a bounded height.
The Event Timeline fills its parent and has no size of its own, so it may not display correctly in a parent without dimensions.

Use a flex parent with a fixed height, a percentage height inside a sized ancestor, or an explicit `width` and `height` on the parent.
The [Data Grid layout](/x/react-data-grid/layout/) page shows these container shapes.
