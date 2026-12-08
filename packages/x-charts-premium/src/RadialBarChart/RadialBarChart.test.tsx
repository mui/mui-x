import { createRenderer, waitFor } from '@mui/internal-test-utils/createRenderer';
import { isJSDOM } from 'test/utils/skipIf';
import { chartsTooltipClasses } from '@mui/x-charts/ChartsTooltip';
import { RadialBarChart, radialBarClasses } from '@mui/x-charts-premium/RadialBarChart';
import { describe, it, expect } from 'vitest';

describe.skipIf(isJSDOM)('<RadialBarChart /> - keyboard axis tooltip', () => {
  const { render } = createRenderer();

  it('shows the axis tooltip next to the focused bar', async () => {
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
      const tooltip = document
        .querySelector<HTMLElement>(`.${chartsTooltipClasses.root}`)!
        .getBoundingClientRect();
      expect(tooltip.left + tooltip.width / 2).to.be.within(focusedBar.left, focusedBar.right);
      expect(tooltip.bottom).to.be.within(focusedBar.top - 16, focusedBar.bottom);
    });
  });
});
