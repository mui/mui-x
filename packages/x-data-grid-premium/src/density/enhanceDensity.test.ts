import { describe, it, expect } from 'vitest';
import { createTheme, unstable_enhanceDensity as enhanceMaterial } from '@mui/material/styles';
import { unstable_enhanceDensity as enhanceProDensity } from '@mui/x-data-grid-pro/density';
import { clearWarningsCache } from '@mui/x-internals/warning';
import { enhanceDensity } from './enhanceDensity';

describe('enhanceDensity (premium)', () => {
  it('applies the pro and community enhancers underneath', () => {
    const defaultProps = enhanceDensity(enhanceMaterial(createTheme())).components.MuiDataGrid
      ?.defaultProps;
    expect(defaultProps?.headerFilterHeight).toBe(56);
    expect(defaultProps?.rowHeight).toBe(40);
  });

  it('indents one grouping depth by the medium step on a px spacing unit', () => {
    const premiumRoot = (options = {}) =>
      (
        enhanceDensity(enhanceMaterial(createTheme(options))).components.MuiDataGrid!
          .styleOverrides!.root as Record<string, unknown>[]
      )[0];
    expect(premiumRoot()).toEqual({ '--DataGrid-cellOffsetMultiplier': 2 });
    expect(premiumRoot({ spacing: 4 })).toEqual({ '--DataGrid-cellOffsetMultiplier': 4 });
    expect(premiumRoot({ cssVariables: true })).toEqual({ '--DataGrid-cellOffsetMultiplier': 2 });
  });

  it("keeps the base grouping indent when the spacing unit isn't px", () => {
    const root = enhanceDensity(
      enhanceMaterial(createTheme({ spacing: (factor: number) => `${0.25 * factor}rem` })),
    ).components.MuiDataGrid!.styleOverrides!.root as unknown[];
    root.flat().forEach((entry) => {
      expect(entry).not.toHaveProperty('--DataGrid-cellOffsetMultiplier');
    });
  });

  it('returns the theme unchanged when a lower tier is applied on top', () => {
    clearWarningsCache();
    const premium = enhanceDensity(enhanceMaterial(createTheme()));
    const grid = premium.components.MuiDataGrid;
    const before = JSON.stringify(grid);
    expect(() => {
      expect(enhanceProDensity(premium)).toBe(premium);
    }).toErrorDev(
      'MUI X: The Data Grid `unstable_enhanceDensity` was called on a theme that is already enhanced',
    );
    expect(premium.components.MuiDataGrid).toBe(grid);
    expect(JSON.stringify(premium.components.MuiDataGrid)).toBe(before);
  });
});
