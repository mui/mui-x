import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import type { DensityScaleOverrides } from '@mui/material/styles';
import { BarChart } from '@mui/x-charts/BarChart';
import Stack from '@mui/material/Stack';
import { ChartsDataProvider } from '@mui/x-charts/ChartsDataProvider';
import { ChartsSurface } from '@mui/x-charts/ChartsSurface';
import { LinePlot } from '@mui/x-charts/LineChart';
import { Toolbar, ToolbarButton } from '@mui/x-charts/Toolbar';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { enhanceDensity } from './enhanceDensity';
import type { ChartsDensityComponents } from './types';

const enhancedTheme = (components = {}, scale?: DensityScaleOverrides) =>
  enhanceMaterial(createTheme({ components }), scale);

describe('enhanceDensity', () => {
  it('throws when the theme carries no density scale', () => {
    expect(() => enhanceDensity(createTheme())).toThrow(/unstable_densityScale/);
  });

  it('sets the gradient legend thickness from the glyph size', () => {
    const theme = enhanceDensity(enhancedTheme({}, { iconSize: 24 }));
    expect(
      (theme.components as ChartsDensityComponents).MuiChartsLabelGradient?.defaultProps,
    ).toEqual({ thickness: 20 });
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

    const toolbarHeights = () => {
      const toolbar = document.querySelector('.MuiChartsToolbar-root') as HTMLElement;
      const { paddingTop, paddingBottom } = getComputedStyle(toolbar);
      return {
        content: toolbar.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom),
        button: document.querySelector('.MuiChartsToolbar-root button')!.getBoundingClientRect()
          .height,
      };
    };

    const legendGap = (components = {}, scale?: DensityScaleOverrides) => {
      render(
        <ThemeProvider theme={enhanceDensity(enhancedTheme(components, scale))}>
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
      expect(legendGap({}, { spacing: { medium: 20 } })).to.equal('20px');
    });

    it("lets the theme's own override win", () => {
      expect(legendGap({ MuiChartsLegend: { styleOverrides: { root: { gap: 40 } } } })).to.equal(
        '40px',
      );
    });

    it('sizes the toolbar from its buttons', () => {
      function SmallButtonToolbar() {
        return (
          <Toolbar>
            <ToolbarButton size="small">A</ToolbarButton>
          </Toolbar>
        );
      }
      render(
        <ThemeProvider
          theme={enhanceDensity(
            enhancedTheme({}, { touchTarget: 44, spacing: { xxSmall: 8 }, iconSize: 24 }),
          )}
        >
          <BarChart
            width={300}
            height={200}
            showToolbar
            slots={{ toolbar: SmallButtonToolbar }}
            xAxis={[{ scaleType: 'band', data: ['a', 'b'] }]}
            series={[{ data: [1, 2] }]}
          />
        </ThemeProvider>,
      );
      const { content, button } = toolbarHeights();
      expect(content).to.equal(button);
    });

    it.each(['visible', 'auto'] as const)(
      'keeps the toolbar as tall as its buttons in a fixed-height column with %s overflow',
      (overflowX) => {
        render(
          <ThemeProvider theme={enhanceDensity(enhancedTheme())}>
            <ChartsDataProvider
              width={300}
              height={150}
              series={[{ type: 'line', data: [1, 2] }]}
              xAxis={[{ data: [1, 2] }]}
            >
              <Stack sx={{ height: 200, overflow: 'hidden' }}>
                <Toolbar style={{ overflowX }}>
                  <ToolbarButton>A</ToolbarButton>
                </Toolbar>
                <ChartsSurface>
                  <LinePlot />
                </ChartsSurface>
              </Stack>
            </ChartsDataProvider>
          </ThemeProvider>,
        );
        const { content, button } = toolbarHeights();
        expect(content).to.equal(button);
      },
    );
  });
});
