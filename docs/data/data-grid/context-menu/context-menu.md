---
title: Data Grid - Context menu
---

# Data Grid - Context menu

<p class="description">A recipe for a cell and row context menu, built in userland with the Base UI Context Menu.</p>

The Data Grid does not have a built-in context menu for its cells and rows yet.
This page provides a recipe that you can copy into your project: it builds the menu with the [Base UI Context Menu](https://base-ui.com/react/components/context-menu), styled with Material UI components to match the other menus of the Data Grid.

:::info
The recipe needs the `@base-ui/react` package in your project.
:::

## Cell context menu [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

Right-click a cell to open the menu, or press <kbd><kbd class="key">Shift</kbd>+<kbd class="key">F10</kbd></kbd> (or the <kbd class="key">Menu</kbd> key) on the focused cell.
The items depend on the cell. In the demo below, try:

- A range of cells: **Cut**, **Copy**, and **Paste** apply to the whole range, and a right-click outside of the range moves the selection to that cell.
- A cell of the **Amount** column, which contains a [formula](/x/react-data-grid/formulas/), or of the **Tax** and **With tax** [computed columns](/x/react-data-grid/computed-columns/).
- A group row, or a cell of the **Buyer** column, which has an item of its own.

{{"component": "file://./demos/context-menu-premium/index.ts", "bg": "inline", "collapseToEmpty": true}}

The recipe is written for the Data Grid Premium.
For a simple row menu that works with every plan, see the [row context menu demo](/x/react-data-grid/components/#row).

## Using the recipe

Copy these three files from the demo above:

- `useGridContextMenu.ts`: the hook that opens the menu for a cell and keeps the focus in sync with the Data Grid.
- `GridContextMenu.tsx`: the menu itself.
- `contextMenuItems.tsx`: the items of the demo.

Pass the items to the hook, then spread the returned props on the Data Grid and on the menu:

```tsx
const apiRef = useGridApiRef();
const contextMenu = useGridContextMenu(apiRef, items);

return (
  <React.Fragment>
    <DataGridPremium apiRef={apiRef} {...contextMenu.gridProps} />
    <GridContextMenu {...contextMenu.menuProps} />
  </React.Fragment>
);
```

`gridProps` contains the `slotProps`, `onCellKeyDown`, `getCellClassName`, and `sx` props.
If you already use one of them, merge the two values instead of spreading `gridProps`.

## Customization

The menu is a plain array of items.
To add an item, put a new object in the array. To remove one, leave it out. To change one, spread it and override its properties:

```tsx
const items: GridContextMenuEntry<GridApiPremium>[] = [
  copyCellItem,
  'divider',
  // A new item, only shown on the cells of one column
  {
    key: 'emailBuyer',
    label: ({ row }) => `Send an email to ${row.buyer}`,
    visible: ({ field }) => field === 'buyer',
    onClick: ({ row }) => sendEmail(row.buyer),
  },
  // An item of the recipe with another label
  { ...deleteRowsItem, label: 'Archive' },
];
```

The functions of an item receive the target of the menu, which is described by the `GridContextMenuContext` type of the hook.
Use `visible` to hide an item that makes no sense for the target, and `disabled` to gray out one that is not available at the moment.
Add `children` to turn an item into a submenu, and `'divider'` to separate two groups.

## Limitations

- The **Delete row**, **Cut**, and **Convert to value** items call `apiRef.current.updateRows()`, which does not call `processRowUpdate()` and is not a step of the [undo and redo](/x/react-data-grid/undo-redo/) history. If your rows are stored on a server, save them from the `onClick` handler of the item.
- The **Paste** item reads the clipboard with `navigator.clipboard.readText()` and passes the text to [`apiRef.current.pasteText()`](/x/react-data-grid/clipboard/#triggering-a-paste-without-the-keyboard-shortcut). The browser can refuse the read, and an iframe (such as an online editor) needs the `clipboard-read` permission. The item is disabled on a single cell while rows are selected, because a [paste with several values](/x/react-data-grid/clipboard/#clipboard-paste) targets the selected rows.
- The context menu of the browser is kept on links, inputs, cells in edit mode, selected text, and column headers.
- The menu does not open on touch devices. It should never be the only way to reach an action.

## Built-in context menu

A context menu that ships with the Data Grid is not available yet.
If you need one, upvote [issue #2873](https://github.com/mui/mui-x/issues/2873) and leave a comment with the items and the customization your project requires.
This feedback helps the team prioritize the feature and shape its API.
