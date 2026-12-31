import * as React from 'react';
import { BarChartPro } from '@mui/x-charts-pro/BarChartPro';
import { createRenderer } from '@mui/internal-test-utils';
import { LineChartPro } from '@mui/x-charts-pro/LineChartPro';
import { ScatterChartPro } from '@mui/x-charts-pro/ScatterChartPro';
import { describe, it, expect } from 'vitest';

describe('ChartsAxisZoomSliderPreview', () => {
  const { render } = createRenderer();

  it('handles two axes with zoom slider preview in a bar chart', () => {
    const { container } = render(
      <BarChartPro
        xAxis={[
          { data: ['A', 'B', 'C'], zoom: { slider: { enabled: true, preview: true } } },
          {
            scaleType: 'band',
            id: 'x2',
            position: 'bottom',
            data: ['A', 'B', 'C'],
            zoom: { slider: { enabled: true, preview: true } },
          },
        ]}
        series={[{ data: [1, 2, 3] }, { xAxisId: 'x2', data: [1, 2, 3] }]}
        height={400}
      />,
    );

    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('handles two axes with zoom slider preview in an area chart', () => {
    const { container } = render(
      <LineChartPro
        xAxis={[
          { data: [1, 2, 4], zoom: { slider: { enabled: true, preview: true } } },
          {
            id: 'x2',
            position: 'bottom',
            data: [1, 2, 4],
            zoom: { slider: { enabled: true, preview: true } },
          },
        ]}
        series={[
          { data: [1, 2, 4], area: true },
          { xAxisId: 'x2', data: [1, 2, 4], area: true },
        ]}
        height={400}
      />,
    );

    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('handles two axes with zoom slider preview in a scatter chart', () => {
    const { container } = render(
      <ScatterChartPro
        xAxis={[
          { zoom: { slider: { enabled: true, preview: true } } },
          { id: 'x2', position: 'bottom', zoom: { slider: { enabled: true, preview: true } } },
        ]}
        series={[
          {
            data: [
              { x: 1, y: 1 },
              { x: 2, y: 2 },
              { x: 3, y: 3 },
            ],
          },
          {
            xAxisId: 'x2',
            data: [
              { x: 1, y: 2 },
              { x: 2, y: 3 },
              { x: 3, y: 4 },
            ],
          },
        ]}
        height={400}
      />,
    );

    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('should reference valid mask and clipPath ids when the axis id contains spaces', () => {
    const { container } = render(
      <BarChartPro
        xAxis={[
          {
            id: 'Sales axis',
            scaleType: 'band',
            data: ['A', 'B', 'C'],
            zoom: { slider: { enabled: true, preview: true } },
          },
        ]}
        series={[{ xAxisId: 'Sales axis', data: [1, 2, 3] }]}
        height={400}
      />,
    );

    const maskedElements = Array.from(container.querySelectorAll('[mask^="url(#"]'));
    expect(maskedElements.length).toBeGreaterThan(0);
    for (const el of maskedElements) {
      const maskId = el.getAttribute('mask')!.slice('url(#'.length, -1);
      expect(maskId).not.toMatch(/\s/);
      expect(container.querySelector(`mask[id="${maskId}"]`)).not.toBeNull();
    }

    const clippedElements = Array.from(container.querySelectorAll('[clip-path^="url(#"]'));
    expect(clippedElements.length).toBeGreaterThan(0);
    for (const el of clippedElements) {
      const clipId = el.getAttribute('clip-path')!.slice('url(#'.length, -1);
      expect(clipId).not.toMatch(/\s/);
      expect(container.querySelector(`clipPath[id="${clipId}"]`)).not.toBeNull();
    }
  });

  it('should generate unique mask and clipPath ids across multiple charts with the same axis id', () => {
    const { container } = render(
      <React.Fragment>
        <BarChartPro
          xAxis={[
            {
              scaleType: 'band',
              data: ['A', 'B', 'C'],
              zoom: { slider: { enabled: true, preview: true } },
            },
          ]}
          series={[{ data: [1, 2, 3] }]}
          height={400}
        />
        <BarChartPro
          xAxis={[
            {
              scaleType: 'band',
              data: ['A', 'B', 'C'],
              zoom: { slider: { enabled: true, preview: true } },
            },
          ]}
          series={[{ data: [1, 2, 3] }]}
          height={400}
        />
      </React.Fragment>,
    );

    const maskIds = Array.from(container.querySelectorAll('mask[id]')).map((el) =>
      el.getAttribute('id'),
    );
    expect(maskIds.length).toBeGreaterThanOrEqual(2);
    expect(new Set(maskIds).size).toBe(maskIds.length);

    const clipPathIds = Array.from(container.querySelectorAll('clipPath[id]')).map((el) =>
      el.getAttribute('id'),
    );
    expect(clipPathIds.length).toBeGreaterThanOrEqual(2);
    expect(new Set(clipPathIds).size).toBe(clipPathIds.length);
  });
});
