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

describe.skipIf(isJSDOM)('enhanceDensity rendered', () => {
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
