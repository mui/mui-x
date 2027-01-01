---
title: Data Grid - Find and replace
---

# Data Grid - Find and replace

<p class="description">A recipe for a find bar with highlighted matches and replace, built in userland on the public API of the Data Grid.</p>

The find of the browser only sees the rows and columns that are rendered, because the Data Grid is virtualized.
The [quick filter](/x/react-data-grid/filtering/quick-filter/) searches every row, but it hides the ones that do not match.
This page provides a recipe that you can copy into your project: it searches every row and keeps them all in context.

## Find and replace [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

Click a cell and press <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">F</kbd></kbd> (<kbd><kbd class="key">⌘ Command</kbd>+<kbd class="key">F</kbd></kbd> on macOS), or use the **Find** button.
In the demo below, try:

- `rejected`: the matches are inside collapsed groups, which expand when <kbd class="key">Enter</kbd> takes you to them.
- `1,2`: the search runs on the formatted values, so it finds the thousands separator of the **Quantity** column.
- `rejected` again: open the replace row with the arrow of the bar, replace all with `Filled`, then click a cell and press <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Z</kbd></kbd>. One undo step restores every cell.

The ticks on the scrollbar show where the matches are in the whole dataset.

{{"component": "file://./demos/find-and-replace/index.ts", "bg": "inline", "collapseToEmpty": true}}

The recipe is written for the Data Grid Premium.
On the other plans, change the imports and remove the history handlers: the undo of a replace needs the [undo and redo](/x/react-data-grid/undo-redo/) feature.

## Using the recipe

Copy these two files from the demo above:

- `useGridFind.ts`: the hook that searches, goes to a match, highlights, and replaces.
- `GridFindBar.tsx`: the container that catches the keyboard shortcut, the find bar, and the scrollbar markers.

Pass the return value of the hook to the container, and its `getCellClassName()` function and history handlers to the Data Grid:

```tsx
const apiRef = useGridApiRef();
const find = useGridFind(apiRef, { processRowUpdate });

return (
  <GridFindContainer find={find} style={{ height: 500 }}>
    <DataGridPremium
      apiRef={apiRef}
      getCellClassName={find.getCellClassName}
      historyEventHandlers={find.historyEventHandlers}
      processRowUpdate={processRowUpdate}
    />
  </GridFindContainer>
);
```

If you already use the `getCellClassName` prop, call both functions and join the two results.
Pass the `processRowUpdate` option when the Data Grid has this prop: a replace then calls it once for each changed row.

## How it works

- **Search:** the formatted value of every cell of the filtered rows is tested. Collapsed groups and other pages are included.
- **Navigation:** going to a match expands its groups, changes the page, then scrolls to the cell.
- **Highlight:** `getCellClassName()` marks the matching cells, and the [CSS Custom Highlight API](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API) paints the matching text, so custom cell renderers need no change.

To exclude a column from the search, edit `isSearchableColumn()` in the hook.
The colors are at the top of `GridFindBar.tsx`, and `markers={false}` on the container removes the ticks.

## Limitations

- Only client-side rows are searched. With [server-side data](/x/react-data-grid/server-side-data/), that means the loaded rows: use the quick filter there.
- Pinned rows (the aggregation footer of the whole grid is one) and detail panels are not searched.
- The text of the cells is read on the main thread when a search starts (about 0.4 seconds for 2.4 million cells), and again after each row update.
- The searched text is the formatted value. If a cell renderer shows another text, give the column a matching `valueFormatter()`.
- Replace works on the raw value, the one in the edit field. It skips a cell that is read-only, in a row being edited, not a text or a number, or that only matches in its formatted value.
- Firefox before version 140 and Safari before version 17.2 mark the matching cells, but not the matching text.
- A match is counted but out of sight when its text is cut by an ellipsis, its cell is covered by a row or column span, or the replace row of the bar covers the first row.
- With a [dynamic row height](/x/react-data-grid/row-height/#dynamic-row-height), the row positions are estimates: the view can stop next to a match (press <kbd class="key">Enter</kbd> again).

## Built-in find

A find feature that ships with the Data Grid is not available yet.
If you need one, upvote [issue #5082](https://github.com/mui/mui-x/issues/5082) and leave a comment that describes your use case.
