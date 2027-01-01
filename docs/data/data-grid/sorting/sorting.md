# Data Grid - Sorting

<p class="description">Easily sort your rows based on one or several criteria.</p>

Sorting is enabled by default to the Data Grid users and works out of the box without any explicit configuration.
Users can set a sorting rule simply by clicking on a column header.
Following clicks change the column's sorting direction. You can see the applied direction on the header's arrow indicator.

{{"component": "file://./demos/basic-example-data-grid/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Single and multi-sorting

:::warning
The Data Grid can only sort the rows according to one criterion at a time.

To use multi-sorting, you need to upgrade to [Pro plan](/x/introduction/licensing/#pro-plan) or above.
:::

## Multi-sorting [<span class="plan-pro"></span>](/x/introduction/licensing/#pro-plan 'Pro plan')

The following demo lets you sort the rows according to several criteria at the same time.

By default, users need to hold down the <kbd class="key">Ctrl</kbd> or <kbd class="key">Shift</kbd> (use <kbd class="key">⌘ Command</kbd> on macOS) key while clicking the column header.

{{"component": "file://./demos/basic-example-data-grid-pro/index.ts", "bg": "inline", "collapseToEmpty": true}}

You can also enable multi-sorting without modifier keys by setting the `multipleColumnsSortingMode` prop to `"always"`.
This lets users click on multiple column headers to add them as sorting criteria without needing to hold down modifier keys.

{{"component": "file://./demos/multi-sorting-without-modifier/index.ts", "bg": "inline"}}

## Pass sorting rules to the Data Grid

### Structure of the model

The sort model is a list of sorting items.
Each item represents a sorting rule and is composed of several elements:

- `sortingItem.field`: the field on which the rule applies.
- `sortingItem.sort`: the direction of the sorting (`'asc'`, `'desc'`, `null` or `undefined`). If `null` or `undefined`, the rule doesn't apply.

### Initialize the sort model

Sorting is enabled by default to the user.
But if you want to set an initial sorting order, simply provide the model to the `initialState` prop.

```jsx
<DataGrid
  initialState={{
    sorting: {
      sortModel: [{ field: 'rating', sort: 'desc' }],
    },
  }}
/>
```

{{"component": "file://./demos/initial-sort/index.ts", "bg": "inline", "collapseToEmpty": true}}

### Controlled sort model

Use the `sortModel` prop to control the state of the sorting rules.

You can use the `onSortModelChange` prop to listen to changes in the sorting rules and update the prop accordingly.

{{"component": "file://./demos/controlled-sort/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Disable the sorting

### For all columns

Sorting is enabled by default, but you can easily disable this feature by setting the `disableColumnSorting` prop.

```jsx
<DataGrid disableColumnSorting />
```

{{"component": "file://./demos/disable-sorting-grid-all-columns/index.ts", "bg": "inline", "collapseToEmpty": true}}

### For some columns

By default, all columns are sortable.
To disable sorting on a column, set the `sortable` property of `GridColDef` to `false`.
In the following demo, the user cannot sort the _rating_ column from the UI.

```tsx
<DataGrid columns={[...columns, { field: 'rating', sortable: false }]} />
```

{{"component": "file://./demos/disable-sorting-grid/index.ts", "bg": "inline", "collapseToEmpty": true}}

### Sorting non-sortable columns programmatically

The columns with `colDef.sortable` set to `false` are not sortable from the grid UI but could still be sorted programmatically. To add a sort rule to such a column, you could initialize the `sortModel`, use the `sortModel` prop, or use the API methods `sortColumn()` or `setSortModel()`.

In the following demo, the `firstName` column is not sortable by the default grid UI, but it is sorted programmatically by a custom built UI.

{{"component": "file://./demos/read-only-sorting-grid/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Value used for sorting

For client-side sorting, the Data Grid compares `row[field]` or the result of [`valueGetter()`](/x/react-data-grid/column-definition/#value-getter) when defined.
Neither [`renderCell()`](/x/react-data-grid/column-definition/#rendering-cells) nor [`valueFormatter()`](/x/react-data-grid/column-definition/#value-formatter) changes the sort value.

To sort by a nested vendor name, return it from `valueGetter()`.

```tsx
const columns: GridColDef[] = [
  {
    field: 'vendor',
    headerName: 'Vendor',
    valueGetter: (value, row) => row.order?.vendor?.name,
  },
];
```

If the cell value is an object, or its type doesn't match the column's `type`, provide a [custom comparator](#custom-comparator) so the column sorts correctly.

## Custom comparator

A comparator determines how two cell values should be sorted.

Each column type comes with a default comparator method.
You can re-use them by importing the following functions:

- `gridStringOrNumberComparator` (used by the `string` and `singleSelect` columns)
- `gridNumberComparator` (used by the `number` and `boolean` columns)
- `gridDateComparator` (used by the `date` and `date-time` columns)

These comparators all sort `null` and `undefined` values before the other values.
To handle these values the same way in your own comparator, call `gridNilComparator` first.
It returns the result of the comparison when at least one of the values is `null` or `undefined`, and `null` when you need to compare the values yourself:

```tsx
const lengthComparator: GridComparatorFn<string | null> = (v1, v2) =>
  gridNilComparator(v1, v2) ?? v1!.length - v2!.length;
```

To extend or modify this behavior in a specific column, you can pass in a custom comparator, and override the `sortComparator` property of the `GridColDef` interface.

### Create a comparator from scratch

In the following demo, the "Created on" column sorting is based on the day of the month of the `createdOn` field.
It is a fully custom sorting comparator.

{{"component": "file://./demos/fully-custom-sort-comparator/index.ts", "bg": "inline", "collapseToEmpty": true}}

### Combine built-in comparators

In the following demo, the "Name" column combines the `name` and `isAdmin` fields.
The sorting is based on `isAdmin` and then on `name`, if necessary. It re-uses the built-in sorting comparator.

{{"component": "file://./demos/extended-sort-comparator/index.ts", "bg": "inline", "collapseToEmpty": true}}

### Asymmetric comparator

The Data Grid considers the `sortComparator` function symmetric, automatically reversing the return value for descending sorting by multiplying it by `-1`.

While this is sufficient for most use cases, it is possible to define an asymmetric comparator using the `getSortComparator()` function – it receives the sorting direction as an argument and returns a comparator function.

In the demo below, the `getSortComparator()` function is used in the "Quantity" column to keep the `null` values at the bottom when sorting is applied (regardless of the sorting direction):

{{"component": "file://./demos/get-sort-comparator/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Custom sort order

By default, the sort order cycles between these three different modes:

```jsx
const sortingOrder = ['asc', 'desc', null];
```

In practice, when you click a column that is not sorted, it will sort ascending (`asc`).
The next click will make it sort descending (`desc`). Another click will remove the sort (`null`), reverting to the order that the data was provided in.

### For all columns

The default sort order can be overridden for all columns with the `sortingOrder` prop.
In the following demo, columns are only sortable in descending or ascending order.

{{"component": "file://./demos/order-sorting-grid/index.ts", "bg": "inline", "collapseToEmpty": true}}

### Per column

Sort order can be configured (and overridden) on a per-column basis by setting the `sortingOrder` property of the `GridColDef` interface:

```tsx
const columns: GridColDef = [
  { field: 'rating', sortingOrder: ['desc', 'asc', null] },
];
```

{{"component": "file://./demos/order-sorting-per-column-grid/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Server-side sorting

Sorting can be run server-side by setting the `sortingMode` prop to `server`, and implementing the `onSortModelChange` handler.

{{"component": "file://./demos/server-sorting-grid/index.ts", "bg": "inline"}}

:::success
You can combine server-side sorting with [server-side filtering](/x/react-data-grid/filtering/server-side/) and [server-side pagination](/x/react-data-grid/pagination/#server-side-pagination) to avoid fetching more data than needed, since it's already processed outside of the Data Grid.
:::

## apiRef

:::warning
Only use this API as the last option. Give preference to the props to control the Data Grid.
:::

{{"component": "file://./demos/sorting-api-no-snap/index.ts", "bg": "inline", "hideToolbar": true}}

## Selectors

{{"component": "modules/components/SelectorsDocs.js", "category": "Sorting"}}

More information about the selectors and how to use them on the [dedicated page](/x/react-data-grid/state/#access-the-state)

## API

- [DataGrid](/x/api/data-grid/data-grid/)
- [DataGridPro](/x/api/data-grid/data-grid-pro/)
- [DataGridPremium](/x/api/data-grid/data-grid-premium/)
