import { createRenderer, waitFor } from '@mui/internal-test-utils/createRenderer';
import { isJSDOM } from 'test/utils/skipIf';
import { getCenter } from 'test/utils/charts/getCenter';
import { chartsTooltipClasses } from '@mui/x-charts/ChartsTooltip';
import { RadialLineChart } from '@mui/x-charts-premium/RadialLineChart';
import { describe, it, expect } from 'vitest';
import { radialLineClasses } from './radialLineClasses';

const cellSelector = `.${chartsTooltipClasses.cell}, .${chartsTooltipClasses.root} caption`;

function getTooltipContent() {
  return [...document.querySelectorAll<HTMLElement>(cellSelector)].map((cell) => cell.textContent);
}

describe.skipIf(isJSDOM)('<RadialLineChart /> - keyboard axis tooltip', () => {
  const { render } = createRenderer();

  it('shows the axis tooltip next to the focused point', async () => {
    const { container, user } = render(
      <div style={{ padding: 200 }}>
        <RadialLineChart
          height={300}
          width={300}
          series={[{ data: [10, 20, 30, 40], label: 'Series 1', showMark: true }]}
          rotationAxis={[{ scaleType: 'point', data: ['A', 'B', 'C', 'D'] }]}
        />
      </div>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    await waitFor(() => {
      expect(getTooltipContent()).to.deep.equal(['A', 'Series 1', '10']);
    });

    const focusedMark = getCenter(container.querySelector(`.${radialLineClasses.mark}`)!);
    await waitFor(() => {
      const tooltip = document
        .querySelector<HTMLElement>(`.${chartsTooltipClasses.root}`)!
        .getBoundingClientRect();
      expect(tooltip.left + tooltip.width / 2).to.be.closeTo(focusedMark.clientX, 1);
      expect(focusedMark.clientY - tooltip.bottom).to.be.within(4, 16);
    });
  });

  it('does not show an axis tooltip for a point past the end of the axis data', async () => {
    const { user } = render(
      <RadialLineChart
        height={300}
        width={300}
        series={[{ data: [10, 20, 30, 40, 50], label: 'Series 1' }]}
        rotationAxis={[{ scaleType: 'point', data: ['A', 'B', 'C', 'D'] }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');
    await waitFor(() => {
      expect(getTooltipContent()).to.deep.equal(['A', 'Series 1', '10']);
    });

    await user.keyboard('[ArrowRight][ArrowRight][ArrowRight][ArrowRight]');

    await waitFor(() => {
      expect(document.querySelector(`.${chartsTooltipClasses.root}`)).to.equal(null);
    });
  });
});
