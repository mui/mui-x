import { createRenderer, waitFor } from '@mui/internal-test-utils/createRenderer';
import { screen } from '@mui/internal-test-utils';
import { isJSDOM } from 'test/utils/skipIf';
import { getCenter } from 'test/utils/charts/getCenter';
import { chartsTooltipClasses } from '@mui/x-charts/ChartsTooltip';
import { chartsRadialAxisHighlightClasses } from '@mui/x-charts/ChartsRadialAxisHighlight';
import { useRadiusScale } from '@mui/x-charts/hooks';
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
  it('places the tooltip below the focused point when the position is bottom', async () => {
    const { container, user } = render(
      <div style={{ padding: 200 }}>
        <RadialLineChart
          height={300}
          width={300}
          series={[{ data: [10, 20, 30, 40], label: 'Series 1', showMark: true }]}
          rotationAxis={[{ scaleType: 'point', data: ['A', 'B', 'C', 'D'] }]}
          slotProps={{ tooltip: { position: 'bottom' } }}
        />
      </div>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const focusedMark = getCenter(container.querySelector(`.${radialLineClasses.mark}`)!);
    await waitFor(() => {
      const tooltip = document
        .querySelector<HTMLElement>(`.${chartsTooltipClasses.root}`)!
        .getBoundingClientRect();
      expect(tooltip.left + tooltip.width / 2).to.be.closeTo(focusedMark.clientX, 1);
      expect(tooltip.top - focusedMark.clientY).to.be.within(12, 15);
    });
  });

  it('draws the rotation highlight on the axis of the focused series', async () => {
    const { container, user } = render(
      <RadialLineChart
        height={300}
        width={300}
        series={[{ data: [10, 20, 30], label: 'Series 1', showMark: true, rotationAxisId: 'b' }]}
        rotationAxis={[
          { id: 'a', scaleType: 'point', data: ['A', 'B', 'C', 'D', 'E'] },
          { id: 'b', scaleType: 'point', data: ['X', 'Y', 'Z'] },
        ]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight][ArrowRight]');

    await waitFor(() => {
      const [x1, y1, x2, y2] = container
        .querySelector(`.${chartsRadialAxisHighlightClasses.root}`)!
        .getAttribute('d')!
        .match(/-?[\d.]+/g)!
        .map(Number);
      const mark = container.querySelectorAll(`.${radialLineClasses.mark}`)[1];
      const markX = Number(mark.getAttribute('cx'));
      const markY = Number(mark.getAttribute('cy'));
      const distanceToLine =
        Math.abs((x2 - x1) * (y1 - markY) - (x1 - markX) * (y2 - y1)) /
        Math.hypot(x2 - x1, y2 - y1);
      expect(distanceToLine).to.be.lessThan(1);
    });
  });
});

describe('<RadialLineChart /> - focus indicator', () => {
  const { render } = createRenderer();

  it('outlines the focused point', async () => {
    const { container, user } = render(
      <RadialLineChart
        height={300}
        width={300}
        series={[{ data: [10, 20, 30, 40], showMark: true }]}
        rotationAxis={[{ scaleType: 'point', data: ['A', 'B', 'C', 'D'] }]}
      />,
    );
    const focusIndicatorSelector = 'rect[fill="none"][stroke-width="2"]';

    expect(container.querySelector(focusIndicatorSelector)).to.equal(null);

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const mark = container.querySelector(`.${radialLineClasses.mark}`)!;
    const focusIndicator = container.querySelector(focusIndicatorSelector)!;
    const width = Number(focusIndicator.getAttribute('width'));

    expect(Number(focusIndicator.getAttribute('x')) + width / 2).to.be.closeTo(
      Number(mark.getAttribute('cx')),
      0.01,
    );
    expect(Number(focusIndicator.getAttribute('y')) + width / 2).to.be.closeTo(
      Number(mark.getAttribute('cy')),
      0.01,
    );
  });
});

describe('<RadialLineChart /> - series of different lengths', () => {
  const { render } = createRenderer();

  function RadiusDomain() {
    return <text data-testid="radius-domain">{JSON.stringify(useRadiusScale()!.domain())}</text>;
  }

  const differentLengthConfig = {
    width: 400,
    height: 400,
    skipAnimation: true,
    rotationAxis: [{ scaleType: 'point' as const, data: ['A', 'B', 'C', 'D'] }],
    series: [{ data: [1000, 1010, 1020, 1030] }, { data: [1005, 1015] }],
  };

  it('should not add 0 to the radius axis domain', () => {
    render(
      <RadialLineChart {...differentLengthConfig} radiusAxis={[{ domainLimit: 'strict' }]}>
        <RadiusDomain />
      </RadialLineChart>,
    );

    expect(screen.getByTestId('radius-domain').textContent).to.equal('[1000,1030]');
  });

  it('should draw the lines on a log scale', () => {
    render(<RadialLineChart {...differentLengthConfig} radiusAxis={[{ scaleType: 'log' }]} />);

    const lines = Array.from(document.querySelectorAll(`.${radialLineClasses.line}`));

    expect(lines).to.have.length(2);
    lines.forEach((line) => {
      expect(line.getAttribute('d')).to.match(/^M/);
      expect(line.getAttribute('d')).not.to.contain('NaN');
    });
  });
});
