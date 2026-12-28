import type * as React from 'react';
import { createRenderer, screen } from '@mui/internal-test-utils';
import { LicenseInfo } from '@mui/x-license';
import { clearLicenseStatusCache } from '@mui/x-license/internals';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  ChartsLayerContainer,
  chartsLayerContainerClasses,
} from '@mui/x-charts/ChartsLayerContainer';
import type { ExtendedFeatureCollection } from '@mui/x-charts-vendor/d3-geo';
import { ChartsDataProviderPremium } from '../ChartsDataProviderPremium';
import { Unstable_ChartsGeoDataProviderPremium as ChartsGeoDataProviderPremium } from '../ChartsGeoDataProviderPremium';
import { ChartsRadialDataProviderPremium } from '../ChartsRadialDataProviderPremium';

const geoData = { type: 'FeatureCollection', features: [] } as ExtendedFeatureCollection;

describe('watermark - premium providers', () => {
  const { render } = createRenderer();

  beforeEach(() => {
    // Clear any previous license status cache to ensure a clean test environment
    // Needed, because we run test with "isolate: false"
    clearLicenseStatusCache();
    LicenseInfo.setLicenseKey('');
  });

  [
    {
      name: 'ChartsDataProviderPremium',
      element: (
        <ChartsDataProviderPremium series={[]} width={100} height={100}>
          <ChartsLayerContainer />
        </ChartsDataProviderPremium>
      ),
    },
    {
      name: 'ChartsRadialDataProviderPremium',
      element: (
        <ChartsRadialDataProviderPremium series={[]} width={100} height={100}>
          <ChartsLayerContainer />
        </ChartsRadialDataProviderPremium>
      ),
    },
    {
      name: 'ChartsGeoDataProviderPremium',
      element: (
        <ChartsGeoDataProviderPremium
          geoData={geoData}
          projection="naturalEarth1"
          series={[]}
          width={100}
          height={100}
        >
          <ChartsLayerContainer />
        </ChartsGeoDataProviderPremium>
      ),
    },
  ].forEach(({ name, element }) => {
    it(`should render the watermark inside the layer container of ${name} after mount`, () => {
      expect(() => render(element)).toErrorDev(['MUI X: Missing license key.']);

      const watermark = screen.getByText('MUI X Missing license key');
      expect(watermark.parentElement).to.have.class(chartsLayerContainerClasses.root);
    });
  });

  it('should move the watermark into a layer container that mounts after the provider', () => {
    let setProps: (props: { children: React.ReactNode }) => void;
    expect(() => {
      ({ setProps } = render(<ChartsDataProviderPremium series={[]} width={100} height={100} />));
    }).toErrorDev(['MUI X: Missing license key.']);

    setProps!({ children: <ChartsLayerContainer /> });

    const watermark = screen.getByText('MUI X Missing license key');
    expect(watermark.parentElement).to.have.class(chartsLayerContainerClasses.root);
  });
});
