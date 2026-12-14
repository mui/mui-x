import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import { BarChart } from '@mui/x-charts/BarChart';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { enhanceDensity } from './enhanceDensity';
import type { ChartsDensityComponents } from './types';

const enhancedTheme = (components = {}, options = {}) =>
  enhanceMaterial(createTheme({ components, ...options }));

describe('enhanceDensity', () => {
  it('throws when the theme carries no density scale', () => {
    expect(() => enhanceDensity(createTheme())).toThrow(/unstable_densityScale/);
  });

  it('maps the legend spacing to the same-size steps, var refs on a vars theme', () => {
    const theme = enhanceDensity(enhancedTheme({}, { cssVariables: true }));
    expect(theme.components.MuiChartsLegend?.styleOverrides?.root).toEqual({
      marginBlock: 'var(--mui-spacing-xSmall, 8px)',
      marginInline: 'var(--mui-spacing-xSmall, 8px)',
      gap: 'var(--mui-spacing-medium, 16px)',
      '& .MuiChartsLegend-series': { gap: 'var(--mui-spacing-xSmall, 8px)' },
    });
  });

  it('steps the legend marks off the glyph size', () => {
    const theme = enhanceDensity(enhancedTheme());
    const mark = (theme.components as ChartsDensityComponents).MuiChartsLabelMark?.styleOverrides
      ?.root as any;
    expect(mark.width).toBe('calc(16px - 2px)');
    expect(mark['&.MuiChartsLabelMark-line']).toEqual({ width: '16px', height: 'calc(16px / 2)' });
    expect(
      (theme.components as ChartsDensityComponents).MuiChartsLabelGradient?.defaultProps,
    ).toEqual({ thickness: 12 });
  });

  it('sizes the toolbar bar off the touch target', () => {
    const theme = enhanceDensity(enhancedTheme());
    expect(
      (theme.components as ChartsDensityComponents).MuiChartsToolbar?.styleOverrides?.root,
    ).toEqual({
      gap: 'calc(4px / 2)',
      padding: '4px',
      marginBottom: '12px',
      minHeight: 'calc(32px + 2 * 4px)',
    });
  });

  it('does not mutate the input theme', () => {
    const input = enhancedTheme();
    const before = JSON.stringify(input.components);
    const output = enhanceDensity(input);
    expect(output).not.toBe(input);
    expect(JSON.stringify(input.components)).toBe(before);
  });
  it('pads the tooltip, the color legends and the axis highlight value by the scale', () => {
    const components = enhanceDensity(enhancedTheme()).components as Record<
      string,
      { styleOverrides?: Record<string, unknown> }
    >;
    expect(components.MuiChartsTooltip.styleOverrides).toEqual({
      table: {
        '& .MuiChartsTooltip-markContainer': { width: 'calc(16px + 4px + 12px)' },
        '& caption': { padding: '4px 12px', '& span': { marginRight: '12px' } },
      },
      row: {
        'tr:first-of-type& td': { paddingTop: '4px' },
        'tr:last-of-type& td': { paddingBottom: '4px' },
      },
      cell: {
        '&.MuiChartsTooltip-cell': { paddingInline: '8px' },
        '&.MuiChartsTooltip-valueCell': { paddingInline: '12px' },
        'td:first-of-type&, th:first-of-type&': { paddingLeft: '12px' },
        'td:last-of-type&, th:last-of-type&': { paddingRight: '12px' },
      },
    });
    const legendBox = { marginBlock: '8px', marginInline: '8px' };
    expect(components.MuiContinuousColorLegend.styleOverrides?.root).toEqual({
      ...legendBox,
      gap: '4px',
    });
    expect(components.MuiPiecewiseColorLegend.styleOverrides?.root).toEqual({
      ...legendBox,
      gap: '4px',
      '.MuiPiecewiseColorLegend-item': { gap: '4px' },
      '&.MuiPiecewiseColorLegend-horizontal': {
        '&.MuiPiecewiseColorLegend-inlineStart, &.MuiPiecewiseColorLegend-inlineEnd': {
          gap: '12px',
        },
      },
    });
    expect(components.MuiChartsAxisHighlightValue.styleOverrides?.root).toEqual({
      padding: '4px 8px',
    });
  });

  describe.skipIf(isJSDOM)('rendered', () => {
    const { render } = createRenderer();

    const legendGap = (components = {}) => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme({ components })))}>
          <BarChart
            width={300}
            height={200}
            xAxis={[{ scaleType: 'band', data: ['a', 'b'] }]}
            series={[
              { data: [1, 2], label: 'One' },
              { data: [2, 1], label: 'Two' },
            ]}
          />
        </ThemeProvider>,
      );
      return getComputedStyle(document.querySelector('.MuiChartsLegend-root')!).columnGap;
    };

    it('applies the legend gap from the scale', () => {
      expect(legendGap()).to.equal('16px');
    });

    it("lets the theme's own override win", () => {
      expect(legendGap({ MuiChartsLegend: { styleOverrides: { root: { gap: 40 } } } })).to.equal(
        '40px',
      );
    });
  });
});
