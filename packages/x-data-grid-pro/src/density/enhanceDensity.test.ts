import { describe, it, expect } from 'vitest';
import { createTheme, unstable_enhanceDensity as enhanceMaterial } from '@mui/material/styles';
import { clearWarningsCache } from '@mui/x-internals/warning';
import { enhanceDensity } from './enhanceDensity';

const enhancedTheme = () => enhanceMaterial(createTheme());

describe('enhanceDensity (pro)', () => {
  it('adds a header filter height that leaves room for the filter labels', () => {
    const headerFilterHeight = (theme: ReturnType<typeof enhancedTheme>) =>
      enhanceDensity(theme).components.MuiDataGrid?.defaultProps?.headerFilterHeight;
    expect(headerFilterHeight(enhancedTheme())).toBe(56);
    expect(
      headerFilterHeight(
        enhanceMaterial(createTheme(), { touchTarget: 44, spacing: { xSmall: 12 } }),
      ),
    ).toBe(68);
  });

  it('returns the theme unchanged and logs an error when it is applied twice', () => {
    clearWarningsCache();
    const once = enhanceDensity(enhancedTheme());
    const grid = once.components.MuiDataGrid;
    const before = JSON.stringify(grid);
    expect(() => {
      expect(enhanceDensity(once)).toBe(once);
    }).toErrorDev(
      'MUI X: The Data Grid `unstable_enhanceDensity` was called on a theme that is already enhanced',
    );
    expect(once.components.MuiDataGrid).toBe(grid);
    expect(JSON.stringify(once.components.MuiDataGrid)).toBe(before);
  });

  it("relies only on private variables that material's enhancer reads", () => {
    const material = JSON.stringify(enhancedTheme().components);
    ['--_height', '--_tagHeight'].forEach((name) => {
      expect(material).toContain(`var(${name}`);
    });
  });
});
