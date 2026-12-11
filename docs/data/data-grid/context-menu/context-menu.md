---
title: Data Grid - Context menu
---

# Data Grid - Context menu

<p class="description">Show a menu with actions for the cell or the rows that were right-clicked.</p>

The Data Grid does not have a built-in context menu for its cells and rows yet.
This page provides a recipe that builds one with the [Base UI Context Menu](https://base-ui.com/react/components/context-menu), styled with Material UI components to match the other menus of the Data Grid.

:::info
The recipe needs the `@base-ui/react` package in your project.
:::

## Cell context menu

Right-click a cell to open the menu, or press <kbd><kbd class="key">Shift</kbd>+<kbd class="key">F10</kbd></kbd> (or the <kbd class="key">Menu</kbd> key) on the focused cell.
The actions apply to the cell that was right-clicked.
The row actions apply to all the selected rows when the row that was right-clicked is one of them.

{{"demo": "CellContextMenu.js", "bg": "inline", "defaultCodeOpen": false}}

The recipe has three parts that you can copy from the demo above:

- `useGridContextMenu.ts`: the hook that opens the menu for a cell and keeps the focus in sync with the Data Grid.
- `GridContextMenu.tsx`: the menu itself.
- `contextMenuItems.tsx`: the items used on this page.

Pass the items to the hook, then spread the returned props on the Data Grid and on the menu:

```tsx
const apiRef = useGridApiRef();
const contextMenu = useGridContextMenu(apiRef, items);

return (
  <React.Fragment>
    <DataGrid apiRef={apiRef} {...contextMenu.gridProps} />
    <GridContextMenu {...contextMenu.menuProps} />
  </React.Fragment>
);
```

:::warning
`gridProps` contains the `slotProps`, `onCellKeyDown`, `getCellClassName`, and `sx` props.
If you already use one of them, merge the two values instead of spreading `gridProps`.
:::

## Menu items

An item is an object that describes its label, when it's available, and what it does.
The `label`, `shortcut`, `visible`, `disabled`, and `onClick` properties can read the target of the menu from the context they receive:

```tsx
const items: GridContextMenuEntry[] = [
  {
    key: 'copyCell',
    label: 'Copy',
    icon: <ContentCopyIcon fontSize="small" />,
    shortcut: 'C',
    onClick: ({ cellParams }) => {
      navigator.clipboard.writeText(String(cellParams.formattedValue ?? ''));
    },
  },
  'divider',
  {
    key: 'editCell',
    label: 'Edit cell',
    disabled: ({ isEditable }) => !isEditable,
    onClick: ({ api, id, field }) => api.startCellEditMode({ id, field }),
  },
];
```

The context contains:

- `api`: the methods of the Data Grid (`apiRef.current`).
- `id`, `field`, `row`, `colDef`, and `cellParams`: the cell that was right-clicked.
- `selectedRowIds`: the selected rows, in the order of the Data Grid.
- `targetRowIds`: the rows the action applies to, which are the selected rows when the row that was right-clicked is one of them, and that row alone otherwise.
- `selectedCells`: the selected cells, which requires the [cell selection](/x/react-data-grid/cell-selection/) of the Data Grid Premium.
- `targetCells`: the cells the action applies to, which are the selected cells when the cell that was right-clicked is one of them, and that cell alone otherwise.
- `isEditable`: whether the cell can be edited.

Use `visible` to hide an item when its action makes no sense for the target, and `disabled` when the action exists but is not available at the moment.
A disabled item stays visible and can still be reached with the keyboard.
Add `children` to an item to turn it into a submenu, and `'divider'` between two items to separate groups.

:::warning
The **Delete row** item of the demo calls `apiRef.current.updateRows()`, which does not call `processRowUpdate()`.
If your rows are stored on a server, delete them there from the `onClick` handler of the item.
:::

## Cell selection and clipboard [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

With [cell selection](/x/react-data-grid/cell-selection/), the menu follows the same rules as a spreadsheet:

- A right-click on one of the selected cells keeps the selection, and the **Cut**, **Copy**, **Copy with headers**, and **Paste** items apply to all the selected cells.
- A right-click on any other cell moves the selection to that cell first.

In the demo below, select a range of cells, then right-click one of them.
The **Export** submenu also gets a **Download as Excel** item, and its label tells when only the selected rows are exported.

{{"demo": "CellSelectionContextMenu.js", "bg": "inline", "defaultCodeOpen": false}}

The **Copy** item writes the same text to the clipboard as <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">C</kbd></kbd>: the formatted values, separated by tabs, with one line per row.
If you use the `clipboardCopyCellDelimiter` or the `ignoreValueFormatterDuringExport` prop, apply the same change in the `getCellsAsText()` function of `contextMenuItems.tsx`.

:::warning
The **Cut** item copies the cells, then clears the ones that are editable with `apiRef.current.updateRows()`, which does not call `processRowUpdate()`.
If your rows are stored on a server, save them from the `onClick` handler of the item.
The Data Grid has no keyboard shortcut for this action, so the item shows no shortcut hint.
:::

### Paste

The **Paste** item reads the clipboard with `navigator.clipboard.readText()`, then passes the text to `apiRef.current.pasteText()`, which runs the same [paste](/x/react-data-grid/clipboard/#clipboard-paste) as <kbd><kbd class="key">Ctrl</kbd>+<kbd class="key">V</kbd></kbd>.
The item is disabled when none of the target cells is editable.

```tsx
onClick: ({ api, id, field }) => {
  navigator.clipboard.readText().then(
    (text) => {
      api.setCellFocus(id, field);
      api.pasteText(text);
    },
    () => setPasteBlocked(true),
  );
},
```

The browser decides if the page can read the clipboard: Chrome asks the user for the permission once, Firefox and Safari show a small **Paste** button to confirm each time.
When the read is refused, the demo tells the user to paste with the keyboard shortcut instead.

:::info
Inside an iframe, which includes the online editors this demo can be opened in, the clipboard can only be read when the iframe has the `clipboard-read` permission.
:::

## Formulas and computed columns [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

With [formulas](/x/react-data-grid/formulas/), the menu can offer actions on the formula of a cell and on the [computed column](/x/react-data-grid/computed-columns/) it belongs to.
The items of the demo below are defined in `formulaContextMenuItems.tsx`:

- On a cell that contains a formula, **Edit formula** opens the formula editor, **Copy formula** copies the text of the formula instead of its result, and **Convert to value** replaces the formula with its result. With a range of cells selected, **Convert to value** applies to all the formulas of the range.
- On a cell of a computed column, **Edit computed column** opens the editor of the column with the row that was right-clicked as the preview row, and **Remove computed column** removes it. A [locked column](/x/react-data-grid/computed-columns/#prevent-changes) only gets **View computed column**.
- **Add computed column** inserts a new column after the one that was right-clicked.

{{"demo": "FormulaContextMenu.js", "bg": "inline", "defaultCodeOpen": false}}

To know if a cell contains a formula, read its result with `gridCellFormulaResultSelector()`, which returns `null` for any other cell:

```tsx
visible: ({ api, id, field, colDef }) =>
  !colDef.computed &&
  gridCellFormulaResultSelector({ current: api }, { id, field }) !== null,
```

The cells of a computed column don't store a formula, so they are found with `colDef.computed` instead.
They are never editable, which disables the **Paste** item on them.

:::warning
**Convert to value** calls `apiRef.current.updateRows()`: editing a formula cell with its own result keeps the formula.
Like with the other items that use this method, `processRowUpdate()` is not called, and the change is not a step of the [undo and redo](/x/react-data-grid/undo-redo/) history: undoing reverts the step before it.
:::

To add **Undo** and **Redo** items, call `api.history.undo()` and `api.history.redo()`, and disable the items with `api.history.canUndo()` and `api.history.canRedo()`.

With [`formulaA1Notation`](/x/react-data-grid/formula-syntax/#a1-notation), **Copy formula** copies the formula the way the row stores it (`=REF(COLUMN("total"), ROW(1)) + 1`), not the A1 text shown in the editor (`=E1 + 1`).
Both texts give the same formula when they are pasted into a cell of the Data Grid.

## When the menu opens

The recipe keeps the context menu of the browser where it's more useful:

- on a link or an input inside a cell
- on a cell that is being edited
- when the text of the cell is selected
- on the column headers, the toolbar, and the footer
- when no item is visible for the target

On macOS, <kbd><kbd class="key">Shift</kbd>+<kbd class="key">F10</kbd></kbd> and the <kbd class="key">Menu</kbd> key do not open a context menu in the browser, but they do open this one.

When the menu closes, the focus returns to the cell it was opened for, so the user can keep navigating with the keyboard.
If the action of an item moved the focus, for example to the editor it opened, the focus stays there.

## Touch devices

The menu does not open on touch devices: a long press is already used to reorder rows and columns, and to fill cells.
A context menu should never be the only way to reach an action, so make sure the same actions are available elsewhere (for example, in the toolbar or in an [actions column](/x/react-data-grid/column-definition/#actions)).
