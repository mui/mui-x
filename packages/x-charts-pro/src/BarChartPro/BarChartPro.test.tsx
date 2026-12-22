import * as React from 'react';
import { createRenderer, screen } from '@mui/internal-test-utils';
import { LicenseInfo } from '@mui/x-license';
import { clearLicenseStatusCache } from '@mui/x-license/internals';
import { describe, it, expect, beforeEach } from 'vitest';
import { chartsLayerContainerClasses } from '@mui/x-charts/ChartsLayerContainer';
import { BarChartPro } from './BarChartPro';

describe('<BarChartPro /> - License', () => {
  const { render } = createRenderer();

  beforeEach(() => {
    // Clear any previous license status cache to ensure a clean test environment
    // Needed, because we run test with "isolate: false"
    clearLicenseStatusCache();
    LicenseInfo.setLicenseKey('');
  });

  it('should render watermark when the license is missing', async () => {
    expect(() => render(<BarChartPro series={[]} width={100} height={100} />)).toErrorDev([
      'MUI X: Missing license key.',
    ]);

    expect(await screen.findAllByText('MUI X Missing license key')).not.to.equal(null);
  });

  it('should render the watermark inside the chart layer container after mount', () => {
    expect(() => render(<BarChartPro series={[]} width={100} height={100} />)).toErrorDev([
      'MUI X: Missing license key.',
    ]);

    const watermark = screen.getByText('MUI X Missing license key');
    expect(watermark.parentElement).to.have.class(chartsLayerContainerClasses.root);
  });

  it('should render each watermark inside its own chart', () => {
    expect(() =>
      render(
        <React.Fragment>
          <BarChartPro series={[]} width={100} height={100} />
          <BarChartPro series={[]} width={100} height={100} />
        </React.Fragment>,
      ),
    ).toErrorDev(['MUI X: Missing license key.']);

    const watermarks = screen.getAllByText('MUI X Missing license key');
    const containers = Array.from(
      document.querySelectorAll(`.${chartsLayerContainerClasses.root}`),
    );
    expect(containers).to.have.length(2);
    expect(watermarks.map((watermark) => watermark.parentElement)).to.deep.equal(containers);
  });
});
