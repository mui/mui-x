import type { Theme } from '@mui/material/styles';
import { badgeClasses } from '@mui/material/Badge';
import { formControlLabelClasses } from '@mui/material/FormControlLabel';
import { tablePaginationClasses } from '@mui/material/TablePagination';
import {
  addDefaultProps,
  addStyleOverride,
  getDensityScale,
  getDensitySizing,
  markDensityEnhanced,
  warnIfDensityEnhanced,
} from '@mui/x-internals/densityTheme';
import { gridClasses } from '../constants/gridClasses';
import type { GridClassKey } from '../constants/gridClasses';
import { getGridDensityGeometry } from './geometry';

// `MuiDataGrid` is typed by whichever tier's theme augmentation a program loads,
// and programs that compile this file without one (docs, tests) have no key.
export type GridDensityComponents = NonNullable<Theme['components']> & {
  MuiDataGrid?: { defaultProps?: object; styleOverrides?: Partial<Record<GridClassKey, unknown>> };
};

/** A theme whose `components` object the enhancer chain owns and can write into. */
export type DensityEnhancedTheme<T extends Theme> = T & {
  components: GridDensityComponents;
};

/**
 * Make the Data Grid density-aware on the scale the theme already carries.
 * Apply after `@mui/material`'s `unstable_enhanceDensity`; without it the
 * theme has no scale to read. Emits the community slots and props only — the
 * Pro and Premium enhancers wrap this one and add what they own.
 */
export function enhanceDensity<T extends Theme>(theme: T): DensityEnhancedTheme<T> {
  if (warnIfDensityEnhanced(theme, 'Data Grid')) {
    return theme as DensityEnhancedTheme<T>;
  }
  const scale = getDensityScale(theme);
  const components: GridDensityComponents = { ...theme.components };
  const height = scale.touchTarget + 2 * scale.spacing.xxSmall;
  // The checkbox column's width is a colDef number fed to the virtualizer;
  // `checkboxColDef` is spread over the built-in definition, so the width
  // rides it. Its 50px `minWidth` would clamp a narrower width, so both move.
  addDefaultProps(components, 'MuiDataGrid', {
    rowHeight: height,
    columnHeaderHeight: height,
    checkboxColDef: { width: height, minWidth: height },
  });

  // Keyed spacing: `@mui/material`'s enhancer wraps `theme.spacing` so a scale
  // key resolves to its step (var ref with px fallback on a vars theme, px otherwise).
  const { spacing } = theme;
  const { touchTarget } = getDensitySizing(theme);
  const wcagTargetSize = '24px';
  const { bar, smallButtonPull, searchField } = getGridDensityGeometry(theme);
  addStyleOverride(components, 'MuiDataGrid', 'root', {
    [`& .${gridClasses.cell}`]: {
      paddingInline: spacing('xSmall'),
      [`&.${gridClasses.cellEmpty}`]: { padding: 0 },
    },
    // Master zeroes the checkbox column's inset after the shared cell/header
    // rule; the emissions above land later still, so the zero is restated.
    [`& .${gridClasses.cellCheckbox}`]: { paddingInline: 0 },
    [`& .${gridClasses.columnHeader}`]: { paddingInline: spacing('xSmall') },
    [`& .${gridClasses.columnHeaderCheckbox}`]: { paddingInline: 0 },
    [`& .${gridClasses.columnHeaderTitleContainer}`]: {
      gap: spacing('xxSmall'),
      [`& .${badgeClasses.badge}`]: { top: `calc((1lh - ${spacing('xxSmall')} + 1px) / 2)` },
    },
    [`& .${gridClasses.menuIcon}`]: { marginRight: smallButtonPull },
    [`& .${gridClasses['columnHeader--alignRight']}`]: {
      [`& .${gridClasses.menuIcon}`]: { marginLeft: smallButtonPull, marginRight: 'auto' },
    },
    [`& .${gridClasses.actionsCell}`]: { gridGap: spacing('xSmall') },
  });
  addStyleOverride(components, 'MuiDataGrid', 'toolbar', {
    minHeight: `calc(${touchTarget} + 2 * ${spacing('xSmall')})`,
    padding: spacing('xSmall'),
    gap: spacing('xxSmall'),
  });
  // The quick filter trigger sizes itself `min-content`, which carried the
  // master box through the icon button's padding. Material's enhancer sizes
  // the box explicitly with no padding, so the trigger must restate it or it
  // collapses to the glyph (16px hit area, and `--trigger-width` follows).
  addStyleOverride(components, 'MuiDataGrid', 'toolbarQuickFilterTrigger', {
    width: touchTarget,
    height: touchTarget,
  });
  addStyleOverride(components, 'MuiDataGrid', 'toolbarDivider', {
    marginInline: spacing('xxSmall'),
  });
  addStyleOverride(components, 'MuiDataGrid', 'toolbarLabel', { marginInline: spacing('xxSmall') });

  // The row checkbox+label is the grid's internal FormControlLabel wrapper
  // (no slot key of its own), so its gap nests here.
  const labelGap = {
    [`& .${formControlLabelClasses.root}`]: { gap: spacing('xxSmall'), margin: 0 },
  };
  addStyleOverride(components, 'MuiDataGrid', 'columnsManagement', {
    padding: `${spacing('xxSmall')} ${spacing('small')}`,
    ...labelGap,
  });
  addStyleOverride(components, 'MuiDataGrid', 'toolbarQuickFilterControl', searchField);
  addStyleOverride(components, 'MuiDataGrid', 'columnsManagementHeader', {
    padding: `${spacing('small')} ${spacing('medium')}`,
    ...searchField,
  });
  addStyleOverride(components, 'MuiDataGrid', 'columnsManagementFooter', {
    padding: `${spacing('xSmall')} ${spacing('xSmall')} ${spacing('xSmall')} ${spacing('small')}`,
    ...labelGap,
  });
  addStyleOverride(components, 'MuiDataGrid', 'columnsManagementEmptyText', {
    paddingBlock: spacing('xSmall'),
  });

  addStyleOverride(components, 'MuiDataGrid', 'editInputCell', {
    '& input': { paddingInline: spacing('xSmall') },
  });
  const cornerButtonTarget = {
    '&::before': {
      content: '""',
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: `max(100%, ${wcagTargetSize})`,
      height: `max(100%, ${wcagTargetSize})`,
    },
  };
  addStyleOverride(components, 'MuiDataGrid', 'longTextCell', {
    [`&.${gridClasses.longTextCell} .${gridClasses.longTextCellExpandButton}`]: {
      right: `calc(1px - ${spacing('xSmall')})`,
      ...cornerButtonTarget,
    },
  });
  const popupBorder = '1px';
  const rowHeight = `${touchTarget} + 2 * ${spacing('xxSmall')}`;
  const firstLine = '1lh';
  const popupInset = {
    paddingInline: `calc(${spacing('xSmall')} - ${popupBorder})`,
    paddingBlock: `calc((${rowHeight} - ${popupBorder} - ${firstLine}) / 2)`,
  };
  addStyleOverride(components, 'MuiDataGrid', 'editLongTextCellValue', {
    paddingInline: spacing('xSmall'),
  });
  addStyleOverride(components, 'MuiDataGrid', 'editLongTextCellPopperContent', popupInset);
  addStyleOverride(components, 'MuiDataGrid', 'longTextCellPopperContent', {
    ...popupInset,
    marginLeft: `calc(10px - ${spacing('xSmall')})`,
    [`& .${gridClasses.longTextCellCollapseButton}`]: cornerButtonTarget,
  });

  // `panelContent` also resolves on the panel paper, which sits outside the wrapper.
  // The variables give the inset to the filter content only, and a plain theme
  // `panelContent` override still wins on both.
  addStyleOverride(components, 'MuiDataGrid', 'panelWrapper', {
    '--_panelContentPadding': `${spacing('large')} ${spacing('small')} ${spacing('medium')} ${spacing('xSmall')}`,
    '--_panelContentGap': spacing('large'),
  });
  addStyleOverride(components, 'MuiDataGrid', 'panelContent', {
    padding: 'var(--_panelContentPadding, 0)',
    gap: 'var(--_panelContentGap, normal)',
  });
  addStyleOverride(components, 'MuiDataGrid', 'panelFooter', { padding: spacing('xSmall') });
  addStyleOverride(components, 'MuiDataGrid', 'filterForm', { gap: spacing('small') });

  // The pagination's own toolbar is held 1px under the footer (the footer's
  // top border) by an internal grid rule, restated here at higher specificity.
  addStyleOverride(components, 'MuiDataGrid', 'footerContainer', {
    minHeight: bar,
    [`& .${tablePaginationClasses.root} .${tablePaginationClasses.toolbar}`]: {
      minHeight: `calc(${bar} - 1px)`,
    },
  });
  addStyleOverride(components, 'MuiDataGrid', 'rowCount', { marginInline: spacing('medium') });
  addStyleOverride(components, 'MuiDataGrid', 'selectedRowCount', {
    marginInline: spacing('medium'),
  });
  addStyleOverride(components, 'MuiDataGrid', 'overlay', { gap: spacing('xSmall') });
  return markDensityEnhanced(theme, { ...theme, components }, 'Data Grid');
}
