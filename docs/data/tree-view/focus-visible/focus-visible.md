---
title: Tree View - Focus visible
---

# Tree View - Focus visible

<p class="description">Customize the focus ring that shows when users navigate the Tree View with a keyboard.</p>

## Prerequisite

This feature requires Material UI 9.6 or later, and MUI X 9.20 or later.

:::warning
Material UI 9.4 and 9.5 also have the `focusVisible` theme option, but MUI X doesn't support it with those versions.
With them, some elements show no focus ring, or the wrong one.
Upgrade to Material UI 9.6 to use this feature.
:::

Enable it through the `focusVisible` property in a Material UI theme.
The Tree View uses it automatically, so you don't need to set any prop on the tree:

```tsx
const theme = createTheme({ focusVisible: true });
```

See Material UI's [Focus visible](/material-ui/customization/focus-visible/) page for more details.

## Usage

When `focusVisible` is enabled, items and the input used to rename an item when [label editing](/x/react-tree-view/rich-tree-view/editing/) is enabled show the focus ring.
Checkboxes don't take keyboard focus.
If you click a checkbox and then press a key, the ring shows on its item.

:::info
The focus ring only shows when you use the keyboard.
Clicking doesn't show it.
:::

:::info
The demos on this page turn off the ripple effect, so you only see the focus ring.
:::

Press <kbd class="key">Tab</kbd> to move into the demo below, then use the arrow keys to move between items.
Press <kbd class="key">Enter</kbd> on an item to rename it.

{{"demo": "FocusVisibleTreeView.js"}}

## Style changes

When `focusVisible` is enabled, the Tree View changes how items show focus:

- The focus ring replaces the gray background of the focused item when you move with the keyboard.
- A click keeps the gray background.
- Selected items keep their selected background.
- A disabled item that can take focus, with `disabledItemsFocusable`, shows the focus ring at full strength while its content stays dimmed.

## Custom focus ring

The Tree View uses the focus ring that you set in `theme.focusVisible`.
Items and the input used to rename an item use the [inner focus indicator](/material-ui/customization/focus-visible/#customizing-the-inner-focus-indicator), so `insetOverrides` applies to them.

The demo below uses a two-color focus ring: an outline, with a band in the paper color between the outline and the element.

{{"demo": "FocusVisibleRingTreeView.js"}}
