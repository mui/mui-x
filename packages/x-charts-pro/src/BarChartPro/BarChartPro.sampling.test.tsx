import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils';
import { barClasses } from '@mui/x-charts/BarChart';
import { describe, it, expect } from 'vitest';
import { BarChartPro } from './BarChartPro';

describe('<BarChartPro /> - Sampling', () => {
  const { render } = createRenderer();

  const countBars = (container: HTMLElement) =>
    container.querySelectorAll(`.${barClasses.element}`).length;

  const range = (length: number) => Array.from({ length }, (_, i) => i);

  // Regression: https://github.com/mui/mui-x/issues/23031 — sampling used to require zoom.
  it('samples a static (non-zoomable) axis at full range', () => {
    const dataLength = 256;
    const { container } = render(
      <BarChartPro
        series={[{ data: range(dataLength) }]}
        xAxis={[{ data: range(dataLength).map(String) }]}
        yAxis={[{ position: 'none' }]}
        width={200}
        height={200}
        margin={0}
        sampling="minmax"
        skipAnimation
      />,
    );

    const rendered = countBars(container);
    expect(rendered).to.be.greaterThan(0);
    expect(rendered).to.be.lessThan(dataLength / 2);
  });

  it('renders one bar per data point when bars are wide enough', () => {
    const { container } = render(
      <BarChartPro
        series={[{ data: range(8) }]}
        xAxis={[{ data: range(8).map(String), zoom: true }]}
        yAxis={[{ position: 'none' }]}
        width={2000}
        height={200}
        margin={0}
        sampling="minmax"
        skipAnimation
      />,
    );

    expect(countBars(container)).to.equal(8);
  });

  it('samples bars when they would be thinner than the minimum width', () => {
    const dataLength = 256;
    const { container } = render(
      <BarChartPro
        series={[{ data: range(dataLength) }]}
        xAxis={[{ data: range(dataLength).map(String), zoom: true }]}
        yAxis={[{ position: 'none' }]}
        width={200}
        height={200}
        margin={0}
        sampling="minmax"
        skipAnimation
      />,
    );

    const rendered = countBars(container);
    expect(rendered).to.be.greaterThan(0);
    expect(rendered).to.be.lessThan(dataLength / 2);
  });

  // Regression #22997: reversing a sampled axis should mirror the bars, not shift them off-screen.
  it('mirrors sampled bucket geometry on a reversed band axis', () => {
    const width = 200;

    const geometryOf = (container: HTMLElement) =>
      Array.from(container.querySelectorAll(`.${barClasses.element}`))
        .map((bar) => ({
          x: Number(bar.getAttribute('x')),
          width: Number(bar.getAttribute('width')),
        }))
        .sort((a, b) => a.x - b.x);

    const props = (reverse: boolean) =>
      ({
        series: [{ data: range(256) }],
        xAxis: [{ data: range(256).map(String), zoom: true, reverse }],
        yAxis: [{ position: 'none' }],
        width,
        height: 200,
        margin: 0,
        sampling: 'minmax',
        skipAnimation: true,
      }) as const;

    const { container, setProps } = render(<BarChartPro {...props(false)} />);
    const normal = geometryOf(container);

    setProps(props(true));
    const reversed = geometryOf(container);

    expect(normal.length).to.be.greaterThan(0); // sampling is active
    expect(reversed.length).to.equal(normal.length);

    reversed.forEach(({ x, width: w }, i) => {
      // Stays on-screen (the bug pushed buckets off the right edge).
      expect(x).to.be.greaterThanOrEqual(0);
      expect(x + w).to.be.lessThanOrEqual(width + 0.5);
      // Mirrors the non-reversed bar: [x, x+w] maps to [width - (x+w), width - x].
      const mirror = normal[normal.length - 1 - i];
      expect(width - (x + w)).to.be.closeTo(mirror.x, 1);
    });
  });

  it('keeps sampled buckets between the baseline and the values', () => {
    const { container } = render(
      <BarChartPro
        series={[{ data: range(256).map((i) => (i % 2 ? 10 : 2)), baseline: 5 }]}
        xAxis={[{ data: range(256).map(String), zoom: true, position: 'none' }]}
        yAxis={[{ min: 0, max: 10, position: 'none' }]}
        width={200}
        height={200}
        margin={0}
        sampling="minmax"
        skipAnimation
      />,
    );

    const bars = Array.from(container.querySelectorAll(`.${barClasses.element}`), (bar) => ({
      y: Number(bar.getAttribute('y')),
      height: Number(bar.getAttribute('height')),
    }));
    expect(bars.length).to.be.lessThan(128);
    bars.forEach((bar) => expect(bar).to.deep.equal({ y: 0, height: 160 }));
  });

  it('extends sampled stack buckets to a baseline on the other side', () => {
    const { container } = render(
      <BarChartPro
        series={[{ data: range(256).map((i) => (i % 2 ? -10 : -2)), stack: 'a', baseline: 5 }]}
        xAxis={[{ data: range(256).map(String), zoom: true, position: 'none' }]}
        yAxis={[{ min: -10, max: 10, position: 'none' }]}
        width={200}
        height={200}
        margin={0}
        sampling="minmax"
        skipAnimation
      />,
    );

    const bars = Array.from(container.querySelectorAll(`.${barClasses.element}`), (bar) => ({
      y: Number(bar.getAttribute('y')),
      height: Number(bar.getAttribute('height')),
    }));
    expect(bars.length).to.be.lessThan(128);
    // From the baseline 5 (y = 50) down to -10 (y = 200).
    bars.forEach((bar) => expect(bar).to.deep.equal({ y: 50, height: 150 }));
  });

  it.each(['min', 'max'] as const)(
    'samples a mixed-sign stack with %s like without baseline',
    (baseline) => {
      const geometry = (withBaseline: boolean) => {
        const { container } = render(
          <BarChartPro
            series={[
              {
                data: range(256).map((i) => [10, -2, 3, -8][i % 4]),
                stack: 'a',
                baseline: withBaseline ? baseline : undefined,
              },
            ]}
            xAxis={[{ data: range(256).map(String), zoom: true, position: 'none' }]}
            yAxis={[{ min: -10, max: 10, position: 'none' }]}
            width={200}
            height={200}
            margin={0}
            sampling="minmax"
            skipAnimation
          />,
        );
        return Array.from(container.querySelectorAll(`.${barClasses.element}`), (bar) =>
          ['x', 'y', 'width', 'height'].map((name) => bar.getAttribute(name)).join(','),
        );
      };

      const expected = geometry(false);
      expect(expected.length).to.be.lessThan(128);
      expect(geometry(true)).to.deep.equal(expected);
    },
  );

  it.each([
    { first: null, second: 8, expectedColor: 'blue' },
    { first: 0, second: -8, expectedColor: 'red' },
    { first: 2, second: -8, expectedColor: 'red' },
  ])(
    'uses the larger bar for labels and colors when merging $first and $second',
    ({ first, second, expectedColor }) => {
      const { container } = render(
        <BarChartPro
          series={[{ data: range(256).map((i) => (i % 2 ? second : first)), barLabel: 'value' }]}
          xAxis={[{ data: range(256).map(String), position: 'none' }]}
          yAxis={[
            {
              position: 'none',
              colorMap: { type: 'piecewise', thresholds: [-1, 1], colors: ['red', 'gray', 'blue'] },
            },
          ]}
          width={200}
          height={200}
          margin={0}
          sampling="minmax"
          skipAnimation
        />,
      );

      const bars = container.querySelectorAll(`.${barClasses.element}`);
      expect(bars.length).to.be.greaterThan(0);
      expect(bars.length).to.be.lessThan(128);
      bars.forEach((bar) => expect(bar.getAttribute('fill')).to.equal(expectedColor));
      const labels = container.querySelectorAll(`.${barClasses.label}`);
      expect(labels.length).to.equal(bars.length);
      labels.forEach((label) => expect(label.textContent).to.equal(String(second)));
    },
  );

  it('shares a clip path when stacked series pick different points in the same bucket', () => {
    const { container } = render(
      <BarChartPro
        series={[
          { data: range(256).map((i) => (i % 2 ? 1 : 8)), stack: 'a' },
          { data: range(256).map((i) => (i % 2 ? 10 : 1)), stack: 'a' },
        ]}
        xAxis={[{ data: range(256).map(String), position: 'none' }]}
        yAxis={[{ position: 'none' }]}
        width={200}
        height={200}
        margin={0}
        borderRadius={2}
        sampling="minmax"
        skipAnimation
      />,
    );

    const series = container.querySelectorAll(`.${barClasses.series}`);
    const clips = (group: Element) =>
      Array.from(group.querySelectorAll(`.${barClasses.element}`), (bar) =>
        bar.parentElement?.getAttribute('clip-path'),
      );

    const first = clips(series[0]);
    expect(first.length).to.be.greaterThan(0);
    expect(first.length).to.be.lessThan(128);
    expect(first[0]).to.be.a('string');
    expect(clips(series[1])).to.deep.equal(first);
  });

  it('renders every bar when sampling is disabled (default)', () => {
    const dataLength = 256;
    const { container } = render(
      <BarChartPro
        series={[{ data: range(dataLength) }]}
        xAxis={[{ data: range(dataLength).map(String), zoom: true }]}
        yAxis={[{ position: 'none' }]}
        width={200}
        height={200}
        margin={0}
        sampling="none"
        skipAnimation
      />,
    );

    expect(countBars(container)).to.equal(dataLength);
  });
});
