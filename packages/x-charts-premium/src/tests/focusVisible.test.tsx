import { createRenderer } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { RadialBarChart, radialBarClasses } from '@mui/x-charts-premium/RadialBarChart';
import { RadialLineChart } from '@mui/x-charts-premium/RadialLineChart';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, expect, it } from 'vitest';
import { radialLineClasses } from '../RadialLineChart/radialLineClasses';

const RING = 'rgb(255, 0, 0)';

const theme = createTheme({
  focusVisible: { outlineColor: RING, outlineWidth: 2, outlineOffset: 1 },
});

const config = { width: 300, height: 300, skipAnimation: true, hideLegend: true };
const months = ['Jan', 'Feb', 'Mar', 'Apr'];

describe.skipIf(isJSDOM)('Premium charts - theme.focusVisible', () => {
  const { render } = createRenderer();

  it.each([
    {
      name: 'radial bar',
      chart: (
        <RadialBarChart
          {...config}
          series={[{ data: [3, 5, 7, 4] }]}
          rotationAxis={[{ scaleType: 'band', data: months }]}
          radiusAxis={[{ scaleType: 'linear', minRadius: 20 }]}
        />
      ),
      item: `.${radialBarClasses.element}`,
    },
    {
      name: 'radial line mark',
      chart: (
        <RadialLineChart
          {...config}
          series={[{ data: [3, 5, 7, 4], showMark: true }]}
          rotationAxis={[{ scaleType: 'point', data: months }]}
        />
      ),
      item: `.${radialLineClasses.highlight}`,
    },
    {
      name: 'radial line square point without marks',
      chart: (
        <RadialLineChart
          {...config}
          series={[{ data: [3, 5, 7, 4], shape: 'square', showMark: false }]}
          rotationAxis={[{ scaleType: 'point', data: months }]}
        />
      ),
      item: `.${radialLineClasses.highlight}`,
    },
  ])('draws the $name ring in the theme color around the item', async ({ chart, item }) => {
    const { container, user } = render(<ThemeProvider theme={theme}>{chart}</ThemeProvider>);

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const ring = [...container.querySelectorAll(`[stroke="${RING}"]`)].find(
      (element) => !element.closest('mask'),
    )!;
    const itemRect = container.querySelector(item)!.getBoundingClientRect();
    const ringRect = ring.getBoundingClientRect();
    expect(ringRect.left).to.be.closeTo(itemRect.left, 0.5);
    expect(ringRect.top).to.be.closeTo(itemRect.top, 0.5);
    expect(ringRect.width).to.be.closeTo(itemRect.width, 0.5);
    expect(ringRect.height).to.be.closeTo(itemRect.height, 0.5);
  });

  it('draws the ring around a radial bar whose value is zero', async () => {
    const { container, user } = render(
      <ThemeProvider theme={theme}>
        <RadialBarChart
          {...config}
          series={[{ data: [0, 5] }]}
          rotationAxis={[{ scaleType: 'band', data: ['Jan', 'Feb'] }]}
        />
      </ThemeProvider>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const ring = [...container.querySelectorAll(`[stroke="${RING}"]`)].find(
      (element) => !element.closest('mask'),
    )!;
    expect(ring.getBoundingClientRect().width).to.be.greaterThan(4);
  });
});
