# Data Grid - Accessibility

<p class="description">Learn how the Data Grid implements accessibility features and guidelines, including keyboard navigation that follows international standards.</p>

## Guidelines

Common conformance guidelines for accessibility include:

- Globally accepted standard: [WCAG](https://www.w3.org/WAI/standards-guidelines/wcag/)
- US:
  - [ADA](https://www.ada.gov/) - US Department of Justice
  - [Section 508](https://www.section508.gov/) - US federal agencies
- Europe: [EAA](https://commission.europa.eu/strategy-and-policy/policies/justice-and-fundamental-rights/disability/european-accessibility-act-eaa_en) (European Accessibility Act)

[WCAG 2.2](https://www.w3.org/TR/WCAG22/) has three levels of conformance: A, AA, and AAA.
Level AA exceeds the basic criteria for accessibility and is a common target for most organizations, so this is what we aim to support.

The [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) provide valuable information on how to optimize the accessibility of a data grid.

## Row headers

Column headers describe the data in each column, while row headers identify the data in each row.
Screen readers use these associations to provide context as users navigate the grid.

Set `rowHeader: true` on a column that contains a meaningful label for each row, such as a person's name or a product name.
The cells in that column receive the [`rowheader` role](https://www.w3.org/TR/wai-aria-1.2/#rowheader):

```tsx
const columns: GridColDef[] = [
  { field: 'name', headerName: 'Product', rowHeader: true },
  { field: 'price', headerName: 'Price', type: 'number' },
];
```

{{"demo": "RowHeaderGrid.js", "bg": "inline"}}

Do not use an arbitrary index as a row header.
A grid can have multiple row header columns when more than one value is needed to identify a row.

The `rowHeader` property changes the cell's semantic role and how the column is virtualized.
It does not change the column's position, visibility, or styling.

Row header cells stay mounted when [column virtualization](/x/react-data-grid/virtualization/#column-virtualization) scrolls their column out of view, so screen readers can announce the row's identity from anywhere in the row.
While outside the rendered columns, these cells take up no space.

## Density

`DataGrid` exposes the `density` prop which supports the following values:

- `standard` (default)
- `compact`
- `comfortable`

### Set the density programmatically

You can set the density programmatically in one of the following ways:

1. Uncontrolled – initialize the density with the `initialState.density` prop.

   ```tsx
   <DataGrid
     initialState={{
       density: 'compact',
     }}
   />
   ```

2. Controlled – pass the `density` and `onDensityChange` props. For more advanced use cases, you can also subscribe to the `densityChange` grid event.

   ```tsx
   const [density, setDensity] = React.useState<GridDensity>('compact');

   return (
     <DataGrid
       density={density}
       onDensityChange={(newDensity) => setDensity(newDensity)}
     />
   );
   ```

The `density` prop applies the values determined by the `rowHeight` and `columnHeaderHeight` props, if supplied.
The user can override this setting with the optional toolbar density selector.

You can create a custom toolbar with a density selector that lets users change the density of the `DataGrid`, as shown in the demo below.

{{"demo": "DensitySelectorGrid.js", "bg": "inline"}}

See the [Toolbar component—Settings menu](/x/react-data-grid/components/toolbar/#settings-menu) for an example of how to create a settings menu that stores user preferences in local storage.

## Keyboard navigation

`DataGrid` listens for keyboard interactions from the user and emits events in response to key presses within cells.

### Tab sequence

According to [WAI-ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/patterns/grid/), only one of the focusable elements contained by a composite widget should be included in the page tab sequence.
For an element to be included in the tab sequence, it needs to have a `tabIndex` value of zero or greater.

When a user focuses on a `DataGrid` cell, the first inner element with `tabIndex={0}` receives the focus.
If there is no element with `tabIndex={0}`, the focus is set on the cell itself.

The two Data Grids below illustrate how the user experience is impacted by improper management of the page tab sequence, making it difficult to navigate through the data set:

{{"demo": "FocusManagement.js", "bg": "inline", "defaultCodeOpen": false}}

If you customize cell rendering with the [`renderCell()`](/x/react-data-grid/column-definition/#rendering-cells) method, you become responsible for removing focusable elements from the page tab sequence.
Use the `tabIndex` prop passed to the `renderCell()` params to determine if the rendered cell has focus and, as a result, whether the inner elements should be removed from the tab sequence:

```jsx
renderCell: (params) => (
  <div>
    <Link tabIndex={params.tabIndex} href="/#">
      more info
    </Link>
  </div>
);
```

### Tab navigation

While the default tab sequence behavior works well for most use cases, you may want to customize how the <kbd class="key">Tab</kbd> key navigates within the grid.
`DataGrid` provides the `tabNavigation` prop to control this behavior.

```tsx
<DataGrid rows={rows} columns={columns} tabNavigation="content" />
```

The `tabNavigation` prop supports the following values:

- **`"none"`** (default): This is the standard tab sequence behavior described above. It aligns with the [grid composite widget pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) which states that only one of the focusable elements contained by the grid should be included in the page tab sequence.
  In this case, `DataGrid` does not handle <kbd class="key">Tab</kbd> key presses, allowing the browser's default tab sequence to control focus movement.
  Pressing <kbd class="key">Tab</kbd> or <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Tab</kbd></kbd> moves the focus to the next or previous element in the page's tab sequence, respectively, which may be outside of the grid.

- **`"content"`**: <kbd class="key">Tab</kbd> navigation is enabled only for grid cells (content area).
  Pressing <kbd class="key">Tab</kbd> moves focus to the next cell in the same row, or to the first cell of the next row if the key is pressed at the end of a row.
  Pressing <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Tab</kbd></kbd> moves the focus to the previous cell in the same row, or to the last cell of the previous row if the key is pressed at the start of a row.
  When the focus is on a column header and <kbd class="key">Tab</kbd> is pressed, the focus moves to the first cell.
  Tab navigation is not enabled for headers, header filters, or column groups.

- **`"header"`**: <kbd class="key">Tab</kbd> navigation is enabled only for the header area (column groups, column headers, and header filters).
  Pressing <kbd class="key">Tab</kbd> moves focus to the next header element, and <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Tab</kbd></kbd> moves focus to the previous header element.
  When focus is on a cell and <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Tab</kbd></kbd> is pressed, focus moves to the last header filter or column header.
  Tab navigation is not enabled for grid cells.

- **`"all"`**: Combines both `"content"` and `"header"` behaviors.

The demo below demonstrates how each `tabNavigation` mode affects keyboard navigation:

:::info
The tab barriers above and below the grid in the demo are included to make it easier to track navigation outside of the grid without leaving the demo area.
Press the <kbd class="key">Tab</kbd> key multiple times to pass the barrier.
:::

{{"demo": "TabNavigation.js", "bg": "inline"}}

### Navigation

:::info
The key assignments in the table below apply to Windows and Linux users.

On macOS replace:

- <kbd class="key">Ctrl</kbd> with <kbd class="key">⌘ Command</kbd>
- <kbd class="key">Alt</kbd> with <kbd class="key">⌥ Option</kbd>

Some devices may lack certain keys, requiring the use of key combinations. In this case, replace:

- <kbd class="key">Page Up</kbd> with <kbd><kbd class="key">Fn</kbd>+<kbd class="key">Arrow Up</kbd></kbd>
- <kbd class="key">Page Down</kbd> with <kbd><kbd class="key">Fn</kbd>+<kbd class="key">Arrow Down</kbd></kbd>
- <kbd class="key">Home</kbd> with <kbd><kbd class="key">Fn</kbd>+<kbd class="key">Arrow Left</kbd></kbd>
- <kbd class="key">End</kbd> with <kbd><kbd class="key">Fn</kbd>+<kbd class="key">Arrow Right</kbd></kbd>

:::

|                                                               Keys | Description                                                                                                                           |
| -----------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------ |
|                                  <kbd class="key">Arrow Left</kbd> | Navigate between cell elements                                                                                                        |
|                                  <kbd class="key">Arrow Down</kbd> | Navigate between cell elements                                                                                                        |
|                                 <kbd class="key">Arrow Right</kbd> | Navigate between cell elements                                                                                                        |
|                                    <kbd class="key">Arrow Up</kbd> | Navigate between cell elements                                                                                                        |
|                                        <kbd class="key">Home</kbd> | Navigate to the first cell of the current row                                                                                         |
|                                         <kbd class="key">End</kbd> | Navigate to the last cell of the current row                                                                                          |
| <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Home</kbd></kbd> | Navigate to the first cell of the first row                                                                                           |
|  <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">End</kbd></kbd> | Navigate to the last cell of the last row                                                                                             |
|                                       <kbd class="key">Space</kbd> | Navigate to the next scrollable page, or select the focused cell when [cell selection](/x/react-data-grid/cell-selection/) is enabled |
|                                     <kbd class="key">Page Up</kbd> | Navigate to the previous scrollable page                                                                                              |
|                                   <kbd class="key">Page Down</kbd> | Navigate to the next scrollable page                                                                                                  |
|                                       <kbd class="key">Space</kbd> | Toggle row children expansion when grouping cell is focused                                                                           |

### Selection

#### Row selection

|                                                                             Keys | Description                                                          |
| -------------------------------------------------------------------------------: | :------------------------------------------------------------------- |
|             <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Space</kbd></kbd> | Select/Deselect the current row                                      |
|     <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Arrow Up/Down</kbd></kbd> | Extend the selection to the row above or below                       |
| <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Page Up/Page Down</kbd></kbd> | Extend the selection to the previous or next scrollable page         |
|          <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Home/End</kbd></kbd> | Extend the selection to the first or last row                        |
|                                      <kbd class="key">Shift</kbd>+ Click on cell | Select the range of rows between the first and the last clicked rows |
|                  <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">A</kbd></kbd> | Select all rows                                                      |
|                  <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">C</kbd></kbd> | Copy the currently selected rows                                     |
|                                       <kbd class="key">Ctrl</kbd>+ Click on cell | Enable multi-selection                                               |
|                                                       <kbd class="key">Esc</kbd> | Deselect all rows                                                    |
|                             <kbd class="key">Ctrl</kbd>+ Click on a selected row | Deselect the row                                                     |

A keyboard range starts from the focused row, and keeps the other selected rows.
Pressing the arrow keys back towards the row where the range started reduces the selection.
When the range starts from a row that was deselected with <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Space</kbd></kbd>, the rows of the range are deselected instead.
When the rows of the range move, for example with [keyboard reordering](#reordering), sorting, or filtering, the next <kbd class="key">Shift</kbd> shortcut starts a new range from the focused row.

<kbd class="key">Esc</kbd> deselects the same rows as the checkbox in the column header: the rows that this checkbox does not deselect, for example, the rows that are not selectable, stay selected.
While there is something to deselect, the key does not reach the parent components.
For example, when the Data Grid is inside a Dialog, the first press clears the selection and the next one closes the Dialog.

#### Cell selection [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

When [cell selection](/x/react-data-grid/cell-selection/) is enabled, <kbd class="key">Shift</kbd> with the navigation keys selects cells.
Add <kbd class="key">Ctrl</kbd> to act on whole rows instead: they select rows when row selection is enabled, or all the cells of the rows otherwise.
The left and right arrow keys always extend the selected cells.

|                                                                                                         Keys | Description                                                                                          |
| -----------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------- |
|                                                                                 <kbd class="key">Space</kbd> | Select the focused cell                                                                              |
|                                         <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Space</kbd></kbd> | Select/Deselect the current row, or select all the cells of the row when row selection is disabled   |
|                                    <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Arrow keys</kbd></kbd> | Extend the selection to the adjacent cell, or to the row above or below when whole rows are selected |
|                                      <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Home/End</kbd></kbd> | Extend the selection to the first or last cell of the row                                            |
|                             <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Page Up/Page Down</kbd></kbd> | Extend the selection to the previous or next scrollable page                                         |
|             <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Shift</kbd>+<kbd class="key">Space</kbd></kbd> | Select/Deselect the current row, or select all the cells of the row when row selection is disabled   |
|     <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Shift</kbd>+<kbd class="key">Arrow Up/Down</kbd></kbd> | Extend the selected rows to the row above or below                                                   |
| <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Shift</kbd>+<kbd class="key">Page Up/Page Down</kbd></kbd> | Extend the selected rows to the previous or next scrollable page                                     |
|          <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Shift</kbd>+<kbd class="key">Home/End</kbd></kbd> | Extend the selected rows to the first or last row                                                    |
|                                              <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">A</kbd></kbd> | Select all cells                                                                                     |
|                                              <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">C</kbd></kbd> | Copy the selected cells                                                                              |
|                                                                                   <kbd class="key">Esc</kbd> | Deselect all cells and rows                                                                          |

### Sorting

|                                                                 Keys | Description                                        |
| -------------------------------------------------------------------: | :------------------------------------------------- |
|                         <kbd class="key">Ctrl</kbd>+ Click on header | Enable multi-sorting                               |
|                        <kbd class="key">Shift</kbd>+ Click on header | Enable multi-sorting                               |
| <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Enter</kbd></kbd> | Enable multi-sorting when column header is focused |
|                                         <kbd class="key">Enter</kbd> | Sort column when column header is focused          |
|  <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Enter</kbd></kbd> | Open column menu when column header is focused     |

### Reordering [<span class="plan-pro"></span>](/x/introduction/licensing/#pro-plan 'Pro plan')

|                                                                                                                                                    Keys | Description                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------- |
|                                                                              <kbd><kbd class="key">Alt</kbd>+<kbd class="key">Arrow Up/Down</kbd></kbd> | Move the row of the focused cell, when [row reordering](/x/react-data-grid/row-ordering/) is enabled |
|                                                                           <kbd><kbd class="key">Alt</kbd>+<kbd class="key">Arrow Left/Right</kbd></kbd> | Move the column of the focused cell or column header                                                 |
|                    <kbd><kbd class="key">Alt</kbd>+<kbd class="key">Home</kbd></kbd> / <kbd><kbd class="key">Alt</kbd>+<kbd class="key">End</kbd></kbd> | Move the row of the focused cell to the first or last position of the page                           |
| <kbd><kbd class="key">Alt</kbd>+<kbd class="key">Home</kbd></kbd> / <kbd><kbd class="key">Alt</kbd>+<kbd class="key">End</kbd></kbd> on a column header | Move the column as far as allowed toward the start or the end                                        |

The Data Grid announces each move to screen readers through a live region, as well as the reason when a row or column can't move.
To make the keys discoverable, the column headers have a description of the keys, which screen readers read on focus. So does the first focused cell that can move each time the focus enters the Data Grid.
On macOS and iOS, the description names the <kbd class="key">⌥ Option</kbd> key.

### Group and pivot

|                                                                Keys | Description                      |
| ------------------------------------------------------------------: | :------------------------------- |
| <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Enter</kbd></kbd> | Toggle the detail panel of a row |

## API

- [DataGrid](/x/api/data-grid/data-grid/)
- [DataGridPro](/x/api/data-grid/data-grid-pro/)
- [DataGridPremium](/x/api/data-grid/data-grid-premium/)
