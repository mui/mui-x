import type { CircularProgressProps } from '@mui/material/CircularProgress';
import type { CSSInterpolation, Theme } from '@mui/material/styles';
import {
  addDefaultProps,
  addStyleOverride,
  getDensityScale,
  getDensitySizing,
  markDensityEnhanced,
  warnIfDensityEnhanced,
} from '@mui/x-internals/densityTheme';
import type { TreeItemLoaderClassKey } from '../TreeItemLoader/treeItemLoaderClasses';
import { treeItemLoaderClasses } from '../TreeItemLoader/treeItemLoaderClasses';
import type { TreeItemClassKey } from '../TreeItem/treeItemClasses';

// The tree view keys are typed by the theme augmentation a program loads, and
// programs that compile this file without one (docs, tests) have no keys. The
// loading row resolves theme overrides by name, but the package's theme
// augmentation does not list it, so its key is pinned here.
export type TreeViewDensityComponents = NonNullable<Theme['components']> & {
  MuiSimpleTreeView?: { defaultProps?: object };
  MuiRichTreeView?: { defaultProps?: object };
  MuiTreeItem?: {
    defaultProps?: object;
    styleOverrides?: Partial<Record<TreeItemClassKey, unknown>>;
  };
  MuiTreeItemLoader?: {
    styleOverrides?: Partial<Record<TreeItemLoaderClassKey, CSSInterpolation>>;
  };
};

type LoadingIconDefaults = NonNullable<Theme['components']> & {
  MuiTreeItem?: { defaultProps?: { slotProps?: { loadingIcon?: CircularProgressProps } } };
};

/** A theme whose `components` object the enhancer chain owns and can write into. */
export type DensityEnhancedTheme<T extends Theme> = T & {
  components: TreeViewDensityComponents;
};

/**
 * Make the tree views density-aware on the scale the theme already carries.
 * Apply after `@mui/material`'s `unstable_enhanceDensity`; without it the
 * theme has no scale to read. The Pro enhancer wraps this one and adds what
 * the Pro tree view owns.
 */
export function enhanceDensity<T extends Theme>(theme: T): DensityEnhancedTheme<T> {
  if (warnIfDensityEnhanced(theme, 'Tree View')) {
    return theme as DensityEnhancedTheme<T>;
  }
  const scale = getDensityScale(theme);
  const components: TreeViewDensityComponents = { ...theme.components };
  const { spacing } = theme;
  const { touchTarget, iconSize } = getDensitySizing(theme);

  // The indentation is a prop the tree writes into a CSS var and the Pro
  // reordering parses, so it ships as a px number through `defaultProps`.
  const indentation = { itemChildrenIndentation: scale.spacing.small };
  addDefaultProps(components, 'MuiSimpleTreeView', indentation);
  addDefaultProps(components, 'MuiRichTreeView', indentation);

  // A row height set through `itemHeight` (the tree writes it inline as
  // `--TreeView-itemHeight`, and the Pro virtualizer positions rows with it)
  // replaces the touch-target floor, so a custom item can use less of the row.
  const minTarget = '24px';
  const rowSpacing = {
    paddingBlock: 0,
    paddingRight: spacing('xSmall'),
    paddingLeft: `calc(${spacing('xSmall')} + var(--TreeView-itemChildrenIndentation) * var(--TreeView-itemDepth, 0))`,
    gap: `max(${spacing('xSmall')}, calc(${minTarget} - ${iconSize}))`,
  };
  addStyleOverride(components, 'MuiTreeItem', 'content', {
    '*:where(&)': { minHeight: touchTarget },
    '*:where([style*="--TreeView-itemHeight"] &)': { minHeight: 'auto' },
    ...rowSpacing,
  });
  const targetSize = `max(100%, ${minTarget})`;
  const centered = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
  addStyleOverride(components, 'MuiTreeItem', 'iconContainer', {
    width: iconSize,
    '& svg': { fontSize: iconSize },
    '&::before': {
      content: '""',
      position: 'absolute',
      width: targetSize,
      height: targetSize,
      ...centered,
    },
  });
  // The item checkbox is a material Checkbox that master sizes to its glyph
  // (no padding). Material's enhancer gives every Checkbox a `touchTarget`
  // box, which the row then squeezes, so the box follows the glyph again.
  addStyleOverride(components, 'MuiTreeItem', 'checkbox', {
    width: iconSize,
    height: iconSize,
    '& input': { width: targetSize, height: targetSize, ...centered },
  });
  const editInset = `calc(${spacing('xxSmall')} / 2)`;
  addStyleOverride(components, 'MuiTreeItem', 'label', {
    variants: [{ props: { editable: true }, style: { paddingLeft: editInset } }],
  });
  addStyleOverride(components, 'MuiTreeItem', 'labelInput', { paddingInline: editInset });
  addDefaultProps(components as LoadingIconDefaults, 'MuiTreeItem', {
    slotProps: { loadingIcon: { size: `calc(${iconSize} - ${spacing('xxSmall')})` } },
  });
  addStyleOverride(components, 'MuiTreeItemLoader', 'root', {
    '--TreeView-itemHeight': touchTarget,
    ...rowSpacing,
    [`& .${treeItemLoaderClasses.iconContainer}`]: { width: iconSize },
  });

  return markDensityEnhanced(theme, { ...theme, components }, 'Tree View');
}
