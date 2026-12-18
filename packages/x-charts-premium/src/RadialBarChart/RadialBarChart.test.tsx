import { createRenderer, waitFor } from '@mui/internal-test-utils/createRenderer';
import { isJSDOM } from 'test/utils/skipIf';
import { chartsTooltipClasses } from '@mui/x-charts/ChartsTooltip';
import { chartsRadialAxisHighlightClasses } from '@mui/x-charts/ChartsRadialAxisHighlight';
import { RadialBarChart, radialBarClasses } from '@mui/x-charts-premium/RadialBarChart';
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

describe('<RadialBarChart /> - focus indicator', () => {
  const { render } = createRenderer();

  it('outlines the focused bar', async () => {
    const { container, user } = render(
      <RadialBarChart height={300} width={300} series={[{ data: [10, 20, 30] }]} />,
    );
    const focusIndicatorSelector = 'path[fill="none"][stroke-width="2"]';

    expect(container.querySelector(focusIndicatorSelector)).to.equal(null);

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const bars = container.querySelectorAll(`.${radialBarClasses.element}`);
    expect(container.querySelector(focusIndicatorSelector)?.getAttribute('d')).to.equal(
      bars[0].getAttribute('d'),
    );

    await user.keyboard('[ArrowRight]');

    expect(container.querySelector(focusIndicatorSelector)?.getAttribute('d')).to.equal(
      bars[1].getAttribute('d'),
    );
  });

  it('outlines the focused bar of a stacked series', async () => {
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
    const focusIndicatorSelector = 'path[fill="none"][stroke-width="2"]';

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');
    await user.keyboard('[ArrowUp]');

    const bar = container.querySelector(`[data-series="B"] .${radialBarClasses.element}`)!;
    expect(container.querySelector(focusIndicatorSelector)?.getAttribute('d')).to.equal(
      bar.getAttribute('d'),
    );
  });
});
