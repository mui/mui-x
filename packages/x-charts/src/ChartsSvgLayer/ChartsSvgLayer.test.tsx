import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { ChartsSurface } from '@mui/x-charts/ChartsSurface';
import { ChartsLayerContainer } from '@mui/x-charts/ChartsLayerContainer';
import { ChartsSvgLayer } from '@mui/x-charts/ChartsSvgLayer';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { ChartsProvider } from '../context/ChartsProvider';

// JSDOM doesn't implement SVGElement
describe.skipIf(isJSDOM)('<ChartsSurface />', () => {
  const { render } = createRenderer();

  it('should pass ref when it is added directly to component', () => {
    const ref = React.createRef<HTMLDivElement>();

    render(
      <ChartsProvider pluginParams={{ width: 100, height: 100, series: [] }}>
        <ChartsSurface ref={ref}>
          <rect width={100} height={100} />
        </ChartsSurface>
      </ChartsProvider>,
    );

    expect(ref.current instanceof HTMLDivElement, 'ref is a HTMLDivElement').to.equal(true);
    expect(
      ref.current?.lastElementChild?.lastElementChild instanceof SVGRectElement,
      'ref last child is a SVGRectElement',
    ).to.equal(true);
  });
});

describe('<ChartsSvgLayer />', () => {
  const { render } = createRenderer();

  it('should pass the props as ownerState to the style overrides', () => {
    const theme = createTheme({
      components: {
        MuiChartsSvgLayer: {
          styleOverrides: {
            root: ({ ownerState }) => ({
              opacity: ownerState.className === 'custom-layer' ? 0.5 : 1,
            }),
          },
        },
      },
    });

    const { container } = render(
      <ThemeProvider theme={theme}>
        <ChartsProvider pluginParams={{ width: 100, height: 100, series: [] }}>
          <ChartsLayerContainer>
            <ChartsSvgLayer className="custom-layer" />
          </ChartsLayerContainer>
        </ChartsProvider>
      </ThemeProvider>,
    );

    expect(container.querySelector('svg.custom-layer')).toHaveComputedStyle({ opacity: '0.5' });
  });
});
