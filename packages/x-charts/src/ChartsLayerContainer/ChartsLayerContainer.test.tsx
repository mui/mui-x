import * as React from 'react';
import { createRenderer, screen } from '@mui/internal-test-utils';
import { ChartsLayerContainer } from '@mui/x-charts/ChartsLayerContainer';
import { ChartsSurface, chartsSurfaceClasses } from '@mui/x-charts/ChartsSurface';
import { describe, it, expect } from 'vitest';
import { ChartsProvider } from '../context/ChartsProvider';
import { chartsLayerContainerClasses } from './chartsLayerContainerClasses';

describe('<ChartsLayerContainer />', () => {
  const { render } = createRenderer();

  it('should warn when ChartsSurface is used inside ChartsLayerContainer', () => {
    expect(() =>
      render(
        <ChartsProvider pluginParams={{ width: 100, height: 100, series: [] }}>
          <ChartsLayerContainer>
            <ChartsSurface />
          </ChartsLayerContainer>
        </ChartsProvider>,
      ),
    ).toErrorDev(
      'MUI X Charts: ChartsSurface should not be used inside ChartsLayerContainer. Render a ChartsSvgLayer instead.',
    );
  });

  it('should set aria-label from title prop', () => {
    render(
      <ChartsProvider pluginParams={{ width: 100, height: 100, series: [] }}>
        <ChartsLayerContainer title="My Chart Title" />
      </ChartsProvider>,
    );

    expect(screen.getByLabelText('My Chart Title')).to.not.equal(null);
  });

  it('should set aria-describedby from desc prop', () => {
    render(
      <ChartsProvider pluginParams={{ width: 100, height: 100, series: [] }}>
        <ChartsLayerContainer title="Chart" desc="A detailed chart description" />
      </ChartsProvider>,
    );

    const container = screen.getByLabelText('Chart');
    const descId = container.getAttribute('aria-describedby');
    expect(descId).to.not.equal(null);

    const descElement = document.getElementById(descId!);
    expect(descElement).to.not.equal(null);
    expect(descElement!.textContent).to.equal('A detailed chart description');
  });

  it('should apply its own root class', () => {
    render(
      <ChartsProvider pluginParams={{ width: 100, height: 100, series: [] }}>
        <ChartsLayerContainer title="Chart" />
      </ChartsProvider>,
    );

    const container = screen.getByLabelText('Chart');
    expect(container.classList.contains(chartsLayerContainerClasses.root)).to.equal(true);
    expect(container.classList.contains(chartsSurfaceClasses.root)).to.equal(false);
  });
});
