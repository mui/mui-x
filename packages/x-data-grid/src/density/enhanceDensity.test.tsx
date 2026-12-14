import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import { DataGrid } from '@mui/x-data-grid';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { enhanceDensity } from './enhanceDensity';

const enhancedTheme = (components = {}, options = {}) =>
  enhanceMaterial(createTheme({ components, ...options }));

describe('enhanceDensity', () => {
  it('throws when the theme carries no density scale', () => {
    expect(() => enhanceDensity(createTheme())).toThrow(/unstable_densityScale/);
  });

  it('derives the grid heights from touchTarget + 2 * xxSmall as defaultProps', () => {
    const theme = enhanceDensity(enhancedTheme());
    expect(theme.components?.MuiDataGrid?.defaultProps).toEqual({
      rowHeight: 40,
      columnHeaderHeight: 40,
      checkboxColDef: { width: 40, minWidth: 40 },
    });
  });

  it('emits the cell inline inset as the xSmall step, var ref on a vars theme', () => {
    const plain = enhanceDensity(enhancedTheme()).components.MuiDataGrid?.styleOverrides
      ?.root as Record<string, unknown>;
    expect(plain['& .MuiDataGrid-cell']).toEqual({
      paddingInline: '8px',
      '&.MuiDataGrid-cellEmpty': { padding: 0 },
    });
    expect(plain['& .MuiDataGrid-cellCheckbox']).toEqual({ paddingInline: 0 });
    expect(plain['& .MuiDataGrid-columnHeaderCheckbox']).toEqual({ paddingInline: 0 });

    const vars = enhanceDensity(enhancedTheme({}, { cssVariables: true })).components.MuiDataGrid
      ?.styleOverrides?.root as Record<string, unknown>;
    expect(vars['& .MuiDataGrid-cell']).toEqual({
      paddingInline: 'var(--mui-spacing-xSmall, 8px)',
      '&.MuiDataGrid-cellEmpty': { padding: 0 },
    });
  });

  it('nests the root-resolved slots under root, checkbox zeros after the shared insets', () => {
    const { styleOverrides } = enhanceDensity(enhancedTheme()).components.MuiDataGrid!;
    const keys = Object.keys(styleOverrides?.root as Record<string, unknown>);
    expect(keys.indexOf('& .MuiDataGrid-cellCheckbox')).toBeGreaterThan(
      keys.indexOf('& .MuiDataGrid-cell'),
    );
    expect(keys.indexOf('& .MuiDataGrid-columnHeaderCheckbox')).toBeGreaterThan(
      keys.indexOf('& .MuiDataGrid-columnHeader'),
    );
    [
      'cell',
      'cellCheckbox',
      'columnHeaderCheckbox',
      'columnHeader',
      'columnHeaderTitleContainer',
      'menuIcon',
      'columnHeader--alignRight',
      'actionsCell',
    ].forEach((slot) => {
      expect(styleOverrides).not.toHaveProperty(slot);
    });
  });

  it('emits the toolbar bar off the touch target, var refs on a vars theme', () => {
    const plain = enhanceDensity(enhancedTheme());
    expect(plain.components.MuiDataGrid?.styleOverrides?.toolbar).toEqual({
      minHeight: 'calc(32px + 2 * 8px)',
      padding: '8px',
      gap: '4px',
    });

    const vars = enhanceDensity(enhancedTheme({}, { cssVariables: true }));
    expect(vars.components.MuiDataGrid?.styleOverrides?.toolbar).toEqual({
      minHeight: 'calc(var(--mui-touchTarget, 32px) + 2 * var(--mui-spacing-xSmall, 8px))',
      padding: 'var(--mui-spacing-xSmall, 8px)',
      gap: 'var(--mui-spacing-xxSmall, 4px)',
    });
  });

  it('restates the quick filter trigger box off the touch target', () => {
    const plain = enhanceDensity(enhancedTheme());
    expect(plain.components.MuiDataGrid?.styleOverrides?.toolbarQuickFilterTrigger).toEqual({
      width: '32px',
      height: '32px',
    });
    const vars = enhanceDensity(enhancedTheme({}, { cssVariables: true }));
    expect(vars.components.MuiDataGrid?.styleOverrides?.toolbarQuickFilterTrigger).toEqual({
      width: 'var(--mui-touchTarget, 32px)',
      height: 'var(--mui-touchTarget, 32px)',
    });
  });

  it('emits the columns management panel insets and the toolbar divider/label pulls', () => {
    const { styleOverrides } = enhanceDensity(enhancedTheme()).components.MuiDataGrid!;
    expect(styleOverrides?.toolbarDivider).toEqual({ marginInline: '4px' });
    expect(styleOverrides?.toolbarLabel).toEqual({ marginInline: '4px' });
    expect(styleOverrides?.columnsManagement).toEqual({
      padding: '4px 12px',
      '& .MuiFormControlLabel-root': { gap: '4px', margin: 0 },
    });
    const searchField = {
      '& .MuiInputAdornment-positionEnd .MuiIconButton-sizeSmall.MuiIconButton-edgeEnd': {
        marginRight: 'calc((16px - 32px + 4px) / 2)',
      },
    };
    expect(styleOverrides?.toolbarQuickFilterControl).toEqual(searchField);
    expect(styleOverrides?.columnsManagementHeader).toEqual({
      padding: '12px 16px',
      ...searchField,
    });
    expect(styleOverrides?.columnsManagementFooter).toEqual({
      padding: '8px 8px 8px 12px',
      '& .MuiFormControlLabel-root': { gap: '4px', margin: 0 },
    });
    expect(styleOverrides?.columnsManagementEmptyText).toEqual({ paddingBlock: '8px' });
  });

  it('emits the header insets, menu pull, badge anchor, and the cell inset rules', () => {
    const { styleOverrides } = enhanceDensity(enhancedTheme()).components.MuiDataGrid!;
    const root = styleOverrides?.root as Record<string, unknown>;
    const smallButtonPull = 'calc((16px - 32px + 4px) / 2)';
    expect(root['& .MuiDataGrid-columnHeader']).toEqual({ paddingInline: '8px' });
    expect(root['& .MuiDataGrid-columnHeaderTitleContainer']).toEqual({
      gap: '4px',
      '& .MuiBadge-badge': { top: 'calc((1lh - 4px + 1px) / 2)' },
    });
    expect(root['& .MuiDataGrid-menuIcon']).toEqual({ marginRight: smallButtonPull });
    expect(root['& .MuiDataGrid-columnHeader--alignRight']).toEqual({
      '& .MuiDataGrid-menuIcon': { marginLeft: smallButtonPull, marginRight: 'auto' },
    });
    expect(styleOverrides?.booleanCell).toBe(undefined);
    expect(root['& .MuiDataGrid-actionsCell']).toEqual({ gridGap: '8px' });
    expect(styleOverrides?.editInputCell).toEqual({ '& input': { paddingInline: '8px' } });
    const popupInset = {
      paddingInline: 'calc(8px - 1px)',
      paddingBlock: 'calc((32px + 2 * 4px - 1px - 1lh) / 2)',
    };
    const cornerButtonTarget = {
      '&::before': {
        content: '""',
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: 'max(100%, 24px)',
        height: 'max(100%, 24px)',
      },
    };
    expect(styleOverrides?.editLongTextCellValue).toEqual({ paddingInline: '8px' });
    expect(styleOverrides?.editLongTextCellPopperContent).toEqual(popupInset);
    expect(styleOverrides?.longTextCell).toEqual({
      '&.MuiDataGrid-longTextCell .MuiDataGrid-longTextCellExpandButton': {
        right: 'calc(1px - 8px)',
        ...cornerButtonTarget,
      },
    });
    expect(styleOverrides?.longTextCellPopperContent).toEqual({
      ...popupInset,
      marginLeft: 'calc(10px - 8px)',
      '& .MuiDataGrid-longTextCellCollapseButton': cornerButtonTarget,
    });
  });

  it('emits the filter panel insets', () => {
    const { styleOverrides } = enhanceDensity(enhancedTheme()).components.MuiDataGrid!;
    expect(styleOverrides?.panel).toEqual({
      '& .MuiDataGrid-panelContent': { padding: '24px 12px 16px 8px', gap: '24px' },
    });
    expect(styleOverrides?.panelFooter).toEqual({ padding: '8px' });
    expect(styleOverrides?.filterForm).toEqual({ gap: '12px' });
  });

  it('emits the footer bar paired with the pagination toolbar', () => {
    const { styleOverrides } = enhanceDensity(enhancedTheme()).components.MuiDataGrid!;
    expect(styleOverrides?.footerContainer).toEqual({
      minHeight: 'calc(32px + 16px)',
      '& .MuiTablePagination-root .MuiTablePagination-toolbar': {
        minHeight: 'calc(calc(32px + 16px) - 1px)',
      },
    });
    expect(styleOverrides?.rowCount).toEqual({ marginInline: '16px' });
    expect(styleOverrides?.overlay).toEqual({ gap: '8px' });
    expect(styleOverrides?.selectedRowCount).toEqual({ marginInline: '16px' });
  });

  it("lets the theme's own styleOverrides win", () => {
    const slotKey = enhanceDensity(
      enhancedTheme({ MuiDataGrid: { styleOverrides: { cell: { paddingInline: 4 } } } }),
    );
    expect(slotKey.components.MuiDataGrid?.styleOverrides?.cell).toEqual({ paddingInline: 4 });

    const userRoot = { '& .MuiDataGrid-cell': { paddingInline: 32 } };
    const nested = enhanceDensity(
      enhancedTheme({ MuiDataGrid: { styleOverrides: { root: userRoot } } }),
    );
    const root = nested.components.MuiDataGrid?.styleOverrides?.root as unknown[];
    expect(root).toHaveLength(2);
    expect(root[1]).toEqual(userRoot);
  });

  it("lets the theme's own defaultProps win", () => {
    const theme = enhanceDensity(
      enhancedTheme({ MuiDataGrid: { defaultProps: { rowHeight: 30, density: 'compact' } } }),
    );
    expect(theme.components?.MuiDataGrid?.defaultProps).toEqual({
      rowHeight: 30,
      columnHeaderHeight: 40,
      checkboxColDef: { width: 40, minWidth: 40 },
      density: 'compact',
    });
  });

  it('keeps the checkbox column keys a theme sets, adding only the ones it leaves out', () => {
    const theme = enhanceDensity(
      enhancedTheme({ MuiDataGrid: { defaultProps: { checkboxColDef: { width: 60 } } } }),
    );
    expect(theme.components?.MuiDataGrid?.defaultProps?.checkboxColDef).toEqual({
      width: 60,
      minWidth: 40,
    });
  });

  it('does not mutate the input theme', () => {
    const input = enhancedTheme();
    const before = JSON.stringify(input.components);
    const output = enhanceDensity(input);
    expect(output).not.toBe(input);
    expect(JSON.stringify(input.components)).toBe(before);
  });

  describe.skipIf(isJSDOM)('rendered', () => {
    const { render } = createRenderer();

    const cellPadding = (components = {}) => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme({ components })))}>
          <div style={{ width: 300, height: 300 }}>
            <DataGrid columns={[{ field: 'name' }]} rows={[{ id: 1, name: 'a' }]} />
          </div>
        </ThemeProvider>,
      );
      const cell = document.querySelector('.MuiDataGrid-cell[data-field="name"]')!;
      return getComputedStyle(cell).paddingLeft;
    };

    it('applies the cell inset from the scale', () => {
      expect(cellPadding()).to.equal('8px');
    });

    it("lets the theme's own slot override win", () => {
      expect(
        cellPadding({ MuiDataGrid: { styleOverrides: { cell: { paddingInline: 24 } } } }),
      ).to.equal('24px');
    });

    it('lets a theme override nested under root win', () => {
      expect(
        cellPadding({
          MuiDataGrid: {
            styleOverrides: { root: { '& .MuiDataGrid-cell': { paddingInline: 32 } } },
          },
        }),
      ).to.equal('32px');
    });
  });
});
