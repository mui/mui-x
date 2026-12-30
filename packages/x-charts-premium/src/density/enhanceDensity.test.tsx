import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import { unstable_enhanceDensity as enhanceProDensity } from '@mui/x-charts-pro/density';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { PaletteOption } from '../ChartsRenderer/components/PaletteOption';
import { enhanceDensity } from './enhanceDensity';

describe('enhanceDensity', () => {
  it('runs the Pro enhancer', () => {
    const input = enhanceMaterial(createTheme());
    const heatmapTooltip = (theme: { components: object }) =>
      (theme.components as Record<string, unknown>).MuiChartsHeatmapTooltip;
    expect(heatmapTooltip(enhanceDensity(input))).toEqual(heatmapTooltip(enhanceProDensity(input)));
  });

  describe.skipIf(isJSDOM)('rendered', () => {
    const { render } = createRenderer();

    it('sizes the palette option swatch to the glyph', () => {
      const { container } = render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme()))}>
          <PaletteOption palette={() => ['red', 'blue']}>Palette</PaletteOption>
        </ThemeProvider>,
      );
      const swatch = container.firstElementChild!.firstElementChild!;
      expect(getComputedStyle(swatch).width).to.equal('16px');
    });
  });
});
