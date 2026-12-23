import { createRenderer, waitFor } from '@mui/internal-test-utils/createRenderer';
import { isJSDOM } from 'test/utils/skipIf';
import { chartsTooltipClasses } from '@mui/x-charts/ChartsTooltip';
import { chartsRadialAxisHighlightClasses } from '@mui/x-charts/ChartsRadialAxisHighlight';
import {
  RadialBarChart,
  RadialBarPlot,
  FocusedRadialBar,
  radialBarClasses,
} from '@mui/x-charts-premium/RadialBarChart';
import { ChartsRadialDataProviderPremium } from '@mui/x-charts-premium/ChartsRadialDataProviderPremium';
import { ChartsSurface } from '@mui/x-charts-premium/ChartsSurface';
import { describe, it, expect } from 'vitest';

function getTooltipRect() {
  return document
    .querySelector<HTMLElement>(`.${chartsTooltipClasses.root}`)!
    .getBoundingClientRect();
}

describe.skipIf(isJSDOM)('<RadialBarChart /> - keyboard axis tooltip', () => {
  const { render } = createRenderer();

  it('shows the axis tooltip above the focused bar', async () => {
    const { container, user } = render(
      <div style={{ padding: 200 }}>
        <RadialBarChart height={300} width={300} series={[{ data: [10, 20, 30] }]} />
      </div>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const focusedBar = container
      .querySelector<SVGElement>(`.${radialBarClasses.element}`)!
      .getBoundingClientRect();
    await waitFor(() => {
      const tooltip = getTooltipRect();
      expect(tooltip.left + tooltip.width / 2).to.be.closeTo(
        focusedBar.left + focusedBar.width / 2,
        1,
      );
      expect(focusedBar.top - tooltip.bottom).to.be.closeTo(8, 1);
    });
  });

  it('places the tooltip right of the focused bar when the position is right', async () => {
    const { container, user } = render(
      <div style={{ padding: 200 }}>
        <RadialBarChart
          height={300}
          width={300}
          series={[{ data: [10, 20, 30] }]}
          slotProps={{ tooltip: { position: 'right' } }}
        />
      </div>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const focusedBar = container
      .querySelector<SVGElement>(`.${radialBarClasses.element}`)!
      .getBoundingClientRect();
    await waitFor(() => {
      const tooltip = getTooltipRect();
      expect(tooltip.top + tooltip.height / 2).to.be.closeTo(
        focusedBar.top + focusedBar.height / 2,
        1,
      );
      expect(tooltip.left - focusedBar.right).to.be.within(8, 11);
    });
  });

  it('moves the radius band highlight with the keyboard focus', async () => {
    const { container, user } = render(
      <RadialBarChart
        height={300}
        width={300}
        series={[{ data: [10, 20, 30], layout: 'horizontal' }]}
        rotationAxis={[{ scaleType: 'linear' }]}
        radiusAxis={[{ scaleType: 'band', data: ['A', 'B', 'C'] }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const focusedBar = container
      .querySelector<SVGElement>(`.${radialBarClasses.element}`)!
      .getBoundingClientRect();
    await waitFor(() => {
      const band = container
        .querySelector(`.${chartsRadialAxisHighlightClasses.root}`)!
        .getBoundingClientRect();
      expect(focusedBar.top - band.top).to.be.within(0, 20);
    });
  });
});

const focusIndicatorSelector = 'path[fill="none"][stroke-width="2"]';

function surrounds(outer: Element | null, inner: Element) {
  const o = outer!.getBoundingClientRect();
  const i = inner.getBoundingClientRect();
  return o.left < i.left && o.top < i.top && o.right > i.right && o.bottom > i.bottom;
}

/** Smallest distance between the two outlines, in px. */
function getGap(a: SVGPathElement, b: SVGPathElement) {
  const sample = (path: SVGPathElement) => {
    const length = path.getTotalLength();
    return Array.from({ length: 401 }, (_, i) => path.getPointAtLength((length * i) / 400));
  };
  const bPoints = sample(b);
  return Math.min(
    ...sample(a).map((p) => Math.min(...bPoints.map((q) => Math.hypot(p.x - q.x, p.y - q.y)))),
  );
}

describe('<RadialBarChart /> - focus indicator', () => {
  const { render } = createRenderer();

  it('renders only while a bar is focused', async () => {
    const { container, user } = render(
      <RadialBarChart height={300} width={300} series={[{ data: [10, 20, 30] }]} />,
    );

    expect(container.querySelector(focusIndicatorSelector)).to.equal(null);

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    expect(container.querySelector(focusIndicatorSelector)).not.to.equal(null);
  });

  it.skipIf(isJSDOM)('outlines the focused bar', async () => {
    const { container, user } = render(
      <RadialBarChart height={300} width={300} series={[{ data: [10, 20, 30] }]} />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const bars = container.querySelectorAll(`.${radialBarClasses.element}`);
    expect(surrounds(container.querySelector(focusIndicatorSelector), bars[0])).to.equal(true);

    await user.keyboard('[ArrowRight]');

    expect(surrounds(container.querySelector(focusIndicatorSelector), bars[1])).to.equal(true);
  });

  it.skipIf(isJSDOM)('outlines the focused bar of a stacked series', async () => {
    const { container, user } = render(
      <RadialBarChart
        height={300}
        width={300}
        series={[
          { id: 'A', data: [10, 20, 30], stack: 'total' },
          { id: 'B', data: [5, 15, 25], stack: 'total' },
        ]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');
    await user.keyboard('[ArrowUp]');

    const bar = container.querySelector(`[data-series="B"] .${radialBarClasses.element}`)!;
    expect(surrounds(container.querySelector(focusIndicatorSelector), bar)).to.equal(true);
  });

  it.skipIf(isJSDOM)('outlines a focused bar with a 0 value', async () => {
    const { container, user } = render(
      <RadialBarChart height={300} width={300} series={[{ data: [10, 0, 30] }]} />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');
    await user.keyboard('[ArrowRight]');

    const indicator = container.querySelector(focusIndicatorSelector)!.getBoundingClientRect();
    expect(indicator.width).to.be.above(0);
    expect(indicator.height).to.be.above(0);
  });

  it.skipIf(isJSDOM)('outlines a focused bar with a 0 value in the horizontal layout', async () => {
    const { container, user } = render(
      <RadialBarChart
        height={300}
        width={300}
        series={[{ data: [0, 50, 80], layout: 'horizontal' }]}
        radiusAxis={[{ scaleType: 'band', data: ['A', 'B', 'C'] }]}
        rotationAxis={[{ scaleType: 'linear', min: 0, max: 100 }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const indicator = container.querySelector(focusIndicatorSelector)!.getBoundingClientRect();
    expect(indicator.width).to.be.above(4);
    expect(indicator.height).to.be.above(4);
  });

  it.skipIf(isJSDOM)('distinguishes 0-value bars of different series', async () => {
    const { container, user } = render(
      <RadialBarChart
        height={300}
        width={300}
        series={[{ data: [11, 0, 20] }, { data: [8, 0, 13] }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');
    await user.keyboard('[ArrowRight]');
    const first = container.querySelector(focusIndicatorSelector)!.getBoundingClientRect();

    await user.keyboard('[ArrowUp]');
    const second = container.querySelector(focusIndicatorSelector)!.getBoundingClientRect();

    expect(Math.hypot(first.x - second.x, first.y - second.y)).to.be.above(1);
  });

  it('does not crash when focusing a bar below the radius axis minimum', async () => {
    const { container, user } = render(
      <RadialBarChart
        height={300}
        width={300}
        series={[{ data: [80, 40, 90] }]}
        radiusAxis={[{ min: 50, max: 100 }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');
    await user.keyboard('[ArrowRight]');
    expect(container.querySelector(focusIndicatorSelector)).to.equal(null);

    await user.keyboard('[ArrowRight]');
    expect(container.querySelector(focusIndicatorSelector)).not.to.equal(null);
  });

  [49, 51, 75].forEach((value) => {
    it.skipIf(isJSDOM)(
      `keeps an even gap around a bar covering ${value}% of the circle`,
      async () => {
        const { container, user } = render(
          <RadialBarChart
            height={300}
            width={300}
            skipAnimation
            series={[{ data: [value, 90], layout: 'horizontal' }]}
            radiusAxis={[{ scaleType: 'band', data: ['A', 'B'], minRadius: 10 }]}
            rotationAxis={[{ scaleType: 'linear', min: 0, max: 100 }]}
          />,
        );

        await user.keyboard('{Tab}');
        await user.keyboard('[ArrowRight]');

        const indicator = container.querySelector<SVGPathElement>(focusIndicatorSelector)!;
        const bar = container.querySelector<SVGPathElement>(`.${radialBarClasses.element}`)!;
        expect(getGap(indicator, bar)).to.be.closeTo(3, 0.1);
      },
    );
  });

  it('clips the indicator to the drawing area like the bars', async () => {
    const { container, user } = render(
      <RadialBarChart
        height={300}
        width={300}
        series={[{ data: [300, 40, 90] }]}
        radiusAxis={[{ min: 0, max: 100 }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    expect(container.querySelector(focusIndicatorSelector)!.closest('[clip-path]')).not.to.equal(
      null,
    );
  });

  it('outlines the focused bar when composed with ChartsRadialDataProviderPremium', async () => {
    const { container, user } = render(
      <ChartsRadialDataProviderPremium
        height={300}
        width={300}
        series={[{ type: 'radialBar', data: [10, 20, 30] }]}
        rotationAxis={[{ scaleType: 'band', data: [0, 1, 2] }]}
      >
        <ChartsSurface>
          <RadialBarPlot />
          <FocusedRadialBar />
        </ChartsSurface>
      </ChartsRadialDataProviderPremium>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    expect(container.querySelector(focusIndicatorSelector)).not.to.equal(null);
  });
});
