import { describe, it, expect } from 'vitest';
import { createTheme, unstable_enhanceDensity as enhanceMaterial } from '@mui/material/styles';
import { enhanceDensity } from './enhanceDensity';

const enhancedTheme = (components = {}, options = {}) =>
  enhanceMaterial(createTheme({ components, ...options }));

describe('enhanceDensity (pro)', () => {
  it('adds a header filter height that leaves room for the filter labels', () => {
    const input = enhancedTheme();
    const theme = enhanceDensity(input);
    expect(theme).not.toBe(input);
    expect(theme.components?.MuiDataGrid?.defaultProps).toEqual({
      rowHeight: 40,
      columnHeaderHeight: 40,
      checkboxColDef: { width: 40, minWidth: 40 },
      headerFilterHeight: 56,
    });
    const low = enhanceDensity(
      enhanceMaterial(createTheme(), { touchTarget: 44, spacing: { xSmall: 12 } }),
    );
    expect(low.components?.MuiDataGrid?.defaultProps?.headerFilterHeight).toBe(68);
  });

  it("lets the theme's own headerFilterHeight win", () => {
    const theme = enhanceDensity(
      enhancedTheme({ MuiDataGrid: { defaultProps: { headerFilterHeight: 36 } } }),
    );
    expect(theme.components?.MuiDataGrid?.defaultProps?.headerFilterHeight).toBe(36);
  });

  it('emits the Pro slots: header filter, reorder, grouping toggles, multi-select', () => {
    const { styleOverrides } = enhanceDensity(enhancedTheme()).components.MuiDataGrid!;
    const [proRoot] = styleOverrides?.root as unknown[];
    expect(proRoot).toEqual({
      '--DataGrid-cellOffsetMultiplier': 2,
      '& .MuiDataGrid-columnHeader.MuiDataGrid-columnHeader--filter': {
        paddingBlock: '4px',
        paddingRight: 'calc(8px + (16px - calc(32px - 4px)) / 2)',
        minHeight: 0,
        '& > .MuiIconButton-root': {
          minWidth: 0,
          minHeight: 0,
          marginBlock: 0,
          height: 'min(100%, calc(32px - 4px))',
          aspectRatio: 1,
        },
      },
      '& .MuiDataGrid-cell[aria-rowspan]:not([aria-rowspan="1"]) .MuiDataGrid-multiSelectCell': {
        paddingTop: '8px',
      },
      '& .MuiDataGrid-editMultiSelectCell': { paddingInline: '8px' },
      '& .MuiDataGrid-treeDataGroupingCellToggle, & .MuiDataGrid-groupingCriteriaCellToggle': {
        flexBasis: 'calc(32px - 4px)',
        marginRight: '16px',
      },
    });
    expect((styleOverrides as Record<string, unknown>).multiSelectChips).toEqual({ gap: '4px' });
    expect(styleOverrides?.columnHeaderFilterInput).toEqual({
      marginRight: '4px',
      marginBottom: '-4px',
    });
    expect(styleOverrides?.columnHeaderFilterOperatorLabel).toEqual({ marginRight: '4px' });
    expect(styleOverrides?.rowReorderCellContainer).toEqual({ paddingInline: 0 });
    expect(styleOverrides?.multiSelectCellPopperContent).toEqual({
      padding: '8px',
      gap: '4px',
      marginLeft: 'calc(10px - 8px)',
    });
    expect(styleOverrides?.editMultiSelectCellPopperContent).toEqual({
      '& .MuiInputBase-root.MuiInputBase-sizeSmall': { paddingBlock: '4px' },
      '& .MuiAutocomplete-root .MuiAutocomplete-tag': { '--_height': 'calc(32px - 4px)' },
      '& .MuiAutocomplete-root .MuiAutocomplete-inputRoot.MuiInputBase-sizeSmall': {
        '--_tagHeight': 'calc(32px - 4px)',
      },
    });
  });

  it('keeps the community slots underneath', () => {
    const { styleOverrides } = enhanceDensity(enhancedTheme()).components.MuiDataGrid!;
    const [, communityRoot] = styleOverrides?.root as Record<string, unknown>[];
    expect(communityRoot['& .MuiDataGrid-cell']).toEqual({
      paddingInline: '8px',
      '&.MuiDataGrid-cellEmpty': { padding: 0 },
    });
  });

  it('indents one grouping depth by the medium step on a px spacing unit', () => {
    const root = (spacing?: number) =>
      enhanceDensity(enhancedTheme({}, spacing ? { spacing } : {})).components.MuiDataGrid!
        .styleOverrides!.root as Record<string, unknown>[];
    expect(root()[0]['--DataGrid-cellOffsetMultiplier']).toBe(2);
    expect(root(4)[0]['--DataGrid-cellOffsetMultiplier']).toBe(4);
    const vars = enhanceDensity(enhancedTheme({}, { cssVariables: true })).components.MuiDataGrid!
      .styleOverrides!.root as Record<string, unknown>[];
    expect(vars[0]['--DataGrid-cellOffsetMultiplier']).toBe(2);
  });

  it("keeps master's grouping indent when the spacing unit isn't px", () => {
    const rem = enhanceDensity(enhancedTheme({}, { spacing: (f: number) => `${0.25 * f}rem` }))
      .components.MuiDataGrid!.styleOverrides!.root as Record<string, unknown>[];
    expect(rem[0]).not.toHaveProperty('--DataGrid-cellOffsetMultiplier');
  });
  it("writes only private variables that material's enhancer reads", () => {
    const material = JSON.stringify(enhancedTheme().components);
    ['--_height', '--_tagHeight'].forEach((name) => {
      expect(material).toContain(`var(${name}`);
    });
  });
});
