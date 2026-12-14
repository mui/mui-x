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
<kbd class="key">Enter</kbd> and <kbd><kbd class="key">Shift</kbd>+<kbd class="key">Enter</kbd></kbd> move between the matches.
In the demo below, try:

- `rejected`: the matches are inside collapsed groups, which expand when you reach them.
- `1,2`: the search runs on the formatted values, so the thousands separator of the **Quantity** column is part of the text.
- `rejected` again: open the replace row with the arrow on the left of the bar, replace all with `Filled`, then click a cell and press <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">Z</kbd></kbd>. One undo step restores every cell, including the ones inside collapsed groups.

The ticks on the scrollbar show where the matches are in the whole dataset.

{{"demo": "FindAndReplace.js", "bg": "inline", "defaultCodeOpen": false}}

The recipe is written for the Data Grid Premium.
The search, the navigation, the highlight, and the replace only call methods that exist in every plan.
The undo of a replace needs the [undo and redo](/x/react-data-grid/undo-redo/) feature of the Premium plan.

## Using the recipe

Copy these two files from the demo above:

- `useGridFind.ts`: the hook that searches the rows, goes to a match, highlights the matches, and replaces them.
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
The `processRowUpdate` option is only needed when the Data Grid has this prop: a replace then calls the function once for each changed row.

## How it works

- **Search:** the hook reads the formatted value of every cell of the filtered rows, including the rows of the collapsed groups and of the other pages, and tests them against the query.
- **Navigation:** going to a match expands its groups, changes the page, then scrolls to the cell.
- **Highlight:** `getCellClassName()` marks the matching cells, and the [CSS Custom Highlight API](https://developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API) paints the matching text of the rendered cells. Custom cell renderers need no change.
- **Replace:** the new values take the same path as pasted ones (`isCellEditable()`, the parser and the setter of the column, `processRowUpdate()`), then one `updateRows()` call applies them. The history handlers make it one undo step, also when the changed rows are not on screen.

To exclude a column from the search, edit `isSearchableColumn()` in the hook.
The colors are at the top of `GridFindBar.tsx`, and the `markers={false}` prop of the container removes the ticks on the scrollbar.

## Limitations

- The recipe searches client-side rows only. With [server-side data](/x/react-data-grid/server-side-data/), only the loaded rows are searched: use the quick filter instead.
- The text of the cells is read on the main thread when the search starts (about 0.4 seconds for 2.4 million cells), and again after each change of the rows while the bar is open.
- The searched text of a cell is its formatted value. If a custom cell renderer shows another text, give the column a `valueFormatter()` that returns the same text.
- Replace changes the raw value of a cell, the one that its edit field shows. A cell is skipped when it is read-only, when its value is not a text or a number, or when the match only exists in the formatted value (the thousands separator of a quantity).
- Browsers without the CSS Custom Highlight API mark the matching cells but not the matching text.
- A match in a text that is cut by an ellipsis is counted, but it can be out of sight.

## Built-in find

A find feature that ships with the Data Grid is not available yet.
If you need one, upvote [issue #5082](https://github.com/mui/mui-x/issues/5082) and leave a comment that describes your use case.
