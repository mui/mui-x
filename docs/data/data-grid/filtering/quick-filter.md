# Data Grid - Quick filter

<p class="description">One filter field to quickly filter grid.</p>

Quick filter lets users filter rows by multiple columns with a single text input.

By default, the quick filter considers the input as a list of values separated by space and keeps only rows that contain all the values.

The quick filter is displayed by default when `showToolbar` is passed to the `<DataGrid/>` component. See the [Quick Filter component](/x/react-data-grid/components/quick-filter/) for examples on how to add the quick filter to a custom toolbar.

{{"component": "file://./demos/quick-filtering-grid/index.ts", "bg": "inline", "collapseToEmpty": true}}

To search the rows without hiding the ones that do not match, see the [find and replace recipe](/x/react-data-grid/find/).

## Initialize the quick filter values

The quick filter values can be initialized by setting the `filter.filterModel.quickFilterValues` property of the `initialState` prop.

```tsx
<DataGrid
  initialState={{
    filter: {
      filterModel: {
        items: [],
        quickFilterValues: ['Disney', 'Star'],
      },
    },
  }}
/>
```

{{"component": "file://./demos/quick-filtering-initialize/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Including hidden columns

By default, the quick filter excludes hidden columns.

To include hidden columns in the quick filter, set `filterModel.quickFilterExcludeHiddenColumns` to `false`:

```tsx
<DataGrid
  initialState={{
    filter: {
      filterModel: {
        items: [],
        quickFilterExcludeHiddenColumns: false,
      },
    },
  }}
/>
```

In the demo below, the `company` column is hidden. You'll only see 5 results because rows where the `company` value is `'Warner Bros.'` are excluded.
However, when you disable the `Exclude hidden columns` switch, the rows containing `'Warner'` in the `company` field will be displayed again, even though the column remains hidden.

{{"component": "file://./demos/quick-filtering-exclude-hidden-columns/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Custom filtering logic

The logic used for quick filter can be switched to filter rows that contain _at least_ one of the values specified instead of testing if it contains all of them.
To do so, set `quickFilterLogicOperator` to `GridLogicOperator.Or` as follows:

```js
initialState={{
  filter: {
    filterModel: {
      items: [],
      quickFilterLogicOperator: GridLogicOperator.Or,
    },
  },
}}
```

With the default settings, quick filter will only consider columns with types `'string'`,`'number'`, and `'singleSelect'`.

- For `'string'` and `'singleSelect'` columns, the cell's formatted value must **contain** the value
- For `'number'` columns, the cell's formatted value must **equal** the value

To modify or add the quick filter operators, add the property `getApplyQuickFilterFn` to the column definition.
This function is quite similar to `getApplyFilterFn()`.
This function takes as an input a value of the quick filter and returns another function that takes the cell value as an input and returns `true` if it satisfies the operator condition.

In the example below, a custom filter is created for the `date` column to check if it contains the correct year.

```ts
const getApplyQuickFilterFn: GetApplyQuickFilterFn<any, unknown> = (value) => {
  if (!value || value.length !== 4 || !/\d{4}/.test(value)) {
    // If the value is not a 4 digit string, it cannot be a year so applying this filter is useless
    return null;
  }
  return (cellValue) => {
    if (cellValue instanceof Date) {
      return cellValue.getFullYear() === Number(value);
    }
    return false;
  };
};
```

To remove the quick filtering on a given column set `getApplyQuickFilterFn: () => null`.

In the demo below, the column "Name" is not searchable with the quick filter, and 4 digits figures will be compared to the year of column "Created on."

{{"component": "file://./demos/quick-filtering-custom-logic/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Parsing values

The values used by the quick filter are obtained by splitting the input string with space.
If you want to implement a more advanced logic, the quick filter accepts a custom parser.
This function takes the quick filter input string and returns an array of values.

If you control the `quickFilterValues` either by controlling `filterModel` or with the initial state, the content of the input must be updated to reflect the new values.
By default, values are joint with spaces. You can customize this behavior by providing a custom formatter.
This formatter can be seen as the inverse of the `parser`.

For example, the following parser lets you search words containing a space by using the `','` to split values.

```jsx
// Default toolbar:
<DataGrid
  showToolbar
  slotProps={{
    toolbar: {
      quickFilterProps: {
        quickFilterParser: (searchInput) => searchInput.split(',').map((value) => value.trim()),
        quickFilterFormatter: (quickFilterValues) => quickFilterValues.join(', '),
        debounceMs: 200, // time before applying the new quick filter value
      },
    },
  }}
/>

// Custom quick filter:
<QuickFilter
  parser={(searchInput) => searchInput.split(',').map((value) => value.trim())}
  formatter={(quickFilterValues) => quickFilterValues.join(', ')}
  debounceMs={200} // time before applying the new quick filter value
>
  {/* ... */}
</QuickFilter>
```

In the following demo, the quick filter value `"Saint Martin, Saint Lucia"` will return rows with country is Saint Martin or Saint Lucia.

{{"component": "file://./demos/quick-filtering-customized-grid/index.ts", "bg": "inline", "collapseToEmpty": true}}

## Ignore diacritics (accents)

When filtering, diacritics—accented letters such as _é_ or _à_—are considered distinct from their standard counterparts (_e_ and _a_).
This can lead to a poor experience when users expect them to be treated as equivalent.

If your dataset includes diacritics that need to be ignored, you can pass the `ignoreDiacritics` prop to the Data Grid:

```tsx
<DataGrid ignoreDiacritics />
```

In the demo below, you can use the **Ignore diacritics** toggle to see how the filtering behavior changes:

{{"component": "file://./demos/quick-filtering-diacritics/index.ts", "bg": "inline", "collapseToEmpty": true}}

:::info
The `ignoreDiacritics` prop affects all columns and filter types, including [standard filters](/x/react-data-grid/filtering/), [quick filters](/x/react-data-grid/filtering/quick-filter/), and [header filters](/x/react-data-grid/filtering/header-filters/).
:::

## Disable quick filter

The quick filter can be removed from the toolbar by setting `slotProps.toolbar.showQuickFilter` to `false`:

```tsx
<DataGrid slotProps={{ toolbar: { showQuickFilter: false } }} />
```

## API

- [GridToolbarQuickFilter](/x/api/data-grid/grid-toolbar-quick-filter/)
- [DataGrid](/x/api/data-grid/data-grid/)
- [DataGridPro](/x/api/data-grid/data-grid-pro/)
- [DataGridPremium](/x/api/data-grid/data-grid-premium/)
