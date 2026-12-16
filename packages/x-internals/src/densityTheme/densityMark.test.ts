import { describe, it, expect, beforeEach } from 'vitest';
import { clearWarningsCache } from '../warning';
import { markDensityEnhanced, warnIfDensityEnhanced } from './densityMark';

describe('densityMark', () => {
  beforeEach(() => {
    clearWarningsCache();
  });

  it('lets a theme through until a product marks it', () => {
    const theme = {};
    expect(warnIfDensityEnhanced(theme, 'Data Grid')).toBe(false);
    markDensityEnhanced(theme, theme, 'Data Grid');
    expect(() => {
      expect(warnIfDensityEnhanced(theme, 'Data Grid')).toBe(true);
    }).toErrorDev(
      'MUI X: The Data Grid `unstable_enhanceDensity` was called on a theme that is already enhanced for the Data Grid.',
    );
  });

  it('keeps the products apart', () => {
    const theme = {};
    markDensityEnhanced(theme, theme, 'Data Grid');
    expect(warnIfDensityEnhanced(theme, 'Tree View')).toBe(false);
  });

  it("keeps the input theme's marks when another product returns a new theme", () => {
    const grid = markDensityEnhanced({}, {}, 'Data Grid');
    const gridThenTree = markDensityEnhanced(grid, { ...grid }, 'Tree View');
    expect(() => {
      expect(warnIfDensityEnhanced(gridThenTree, 'Data Grid')).toBe(true);
    }).toErrorDev(
      'MUI X: The Data Grid `unstable_enhanceDensity` was called on a theme that is already enhanced for the Data Grid.',
    );
  });
});
