import * as React from 'react';
import { act, createRenderer } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import { BarChart, BarPlot, FocusedBar, barClasses } from '@mui/x-charts/BarChart';
import { ChartsContainer } from '@mui/x-charts/ChartsContainer';
import { LineChart, lineClasses } from '@mui/x-charts/LineChart';
import { ScatterChart, scatterClasses } from '@mui/x-charts/ScatterChart';
import { PieChart, pieClasses } from '@mui/x-charts/PieChart';
import { RadarChart, radarClasses } from '@mui/x-charts/RadarChart';
import { SparkLineChart } from '@mui/x-charts/SparkLineChart';
import { isJSDOM } from 'test/utils/skipIf';
import { afterEach, describe, expect, it } from 'vitest';
import type { userEvent as BrowserUserEvent } from 'vitest/browser';

const RING = 'rgb(255, 0, 0)';
const BAND = 'rgb(0, 255, 0)';

const ringTheme = createTheme({
  focusVisible: { outlineColor: RING, outlineWidth: 2, outlineOffset: 1 },
});

const wideRingTheme = createTheme({
  focusVisible: {
    outlineColor: RING,
    outlineWidth: 4,
    outlineOffset: 3,
    boxShadow: `0 0 0 3px ${BAND}`,
  },
});

const size = { width: 300, height: 200, margin: 10, skipAnimation: true };
const withoutOverlays = {
  slotProps: { tooltip: { trigger: 'none' as const } },
  axisHighlight: { x: 'none' as const, y: 'none' as const },
};

const getChartContainer = (container: HTMLElement) =>
  container.querySelector('[role="none"][tabindex]')!.parentElement!;

const getRing = (container: HTMLElement) =>
  [...container.querySelectorAll(`[stroke="${RING}"]`)].find((element) => !element.closest('mask'));

const centerOf = (element: Element) => {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, rect };
};

async function readPixel(element: Element, x: number, y: number) {
  const { page } = await import('vitest/browser');
  const base64 = await page.screenshot({ element, save: false });
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
  await image.decode();
  const rect = element.getBoundingClientRect();
  const scale = image.width / rect.width;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  const [red, green, blue] = context.getImageData(
    Math.floor((x - rect.left) * scale),
    Math.floor((y - rect.top) * scale),
    1,
    1,
  ).data;
  return `rgb(${red}, ${green}, ${blue})`;
}

describe.skipIf(isJSDOM)('Charts - theme.focusVisible', () => {
  const { render } = createRenderer();

  const renderWithTheme = (theme: Theme, chart: React.ReactElement) =>
    render(<ThemeProvider theme={theme}>{chart}</ThemeProvider>);

  const barChart = (
    <BarChart {...size} series={[{ data: [4, 7, 3] }]} xAxis={[{ data: ['A', 'B', 'C'] }]} />
  );

  it('draws the theme ring on the chart container until an item has focus', async () => {
    const { container, user } = renderWithTheme(ringTheme, barChart);
    const chartContainer = getChartContainer(container);

    await user.keyboard('{Tab}');
    expect(chartContainer).to.have.style('outline-style', 'solid');
    expect(chartContainer).to.have.style('outline-color', RING);
    expect(chartContainer).to.have.style('outline-width', '2px');

    await user.keyboard('[ArrowRight]');
    expect(chartContainer).to.have.style('outline-style', 'none');
  });

  describe('after a real mouse click', () => {
    const sendRealInput = async (send: (input: typeof BrowserUserEvent) => Promise<void>) => {
      const { userEvent } = await import('vitest/browser');
      await act(() => send(userEvent));
    };

    afterEach(() =>
      sendRealInput(async (input) => {
        await input.keyboard('{Tab}');
        await input.hover(document.documentElement, {
          position: { x: window.innerWidth - 1, y: window.innerHeight - 1 },
        });
      }),
    );

    it('does not draw the container ring', async () => {
      const { container } = renderWithTheme(ringTheme, barChart);
      const bar = container.querySelector(`.${barClasses.element}`)!;

      await sendRealInput((input) => input.click(bar));

      expect(getChartContainer(container)).to.have.style('outline-style', 'none');
    });
  });

  it.each([
    { name: 'bar', chart: barChart, item: `.${barClasses.element}` },
    {
      name: 'line',
      chart: <LineChart {...size} series={[{ data: [2, 5, 3] }]} xAxis={[{ data: [1, 2, 3] }]} />,
      item: `.${lineClasses.highlight}`,
    },
    {
      name: 'scatter',
      chart: (
        <ScatterChart
          {...size}
          series={[
            {
              data: [
                { x: 1, y: 2, id: 1 },
                { x: 2, y: 5, id: 2 },
              ],
            },
          ]}
        />
      ),
      item: `.${scatterClasses.marker}`,
    },
    {
      name: 'pie',
      chart: (
        <PieChart
          {...size}
          series={[{ data: [{ value: 10 }, { value: 20 }], innerRadius: 20, paddingAngle: 4 }]}
        />
      ),
      item: `.${pieClasses.arc}[data-index="0"]`,
    },
    {
      name: 'radar',
      chart: (
        <RadarChart
          {...size}
          series={[{ data: [120, 98, 86] }]}
          radar={{ metrics: ['A', 'B', 'C'], max: 150 }}
        />
      ),
      item: `.${radarClasses.seriesMark}`,
    },
    {
      name: 'bar sparkline',
      chart: <SparkLineChart {...size} plotType="bar" data={[3, 5, 2]} />,
      item: `.${barClasses.element}`,
    },
  ])(
    'draws the $name ring in the theme color around the item as drawn',
    async ({ chart, item }) => {
      const { container, user } = renderWithTheme(ringTheme, chart);

      await user.keyboard('{Tab}');
      await user.keyboard('[ArrowRight]');

      const ring = getRing(container)!;
      const itemRect = container.querySelector(item)!.getBoundingClientRect();
      const ringRect = ring.getBoundingClientRect();
      expect(ringRect.left).to.be.closeTo(itemRect.left, 0.5);
      expect(ringRect.top).to.be.closeTo(itemRect.top, 0.5);
      expect(ringRect.width).to.be.closeTo(itemRect.width, 0.5);
      expect(ringRect.height).to.be.closeTo(itemRect.height, 0.5);
    },
  );

  it('paints the band in the offset gap and the ring past it, outside the bar', async () => {
    const { container, user } = renderWithTheme(
      wideRingTheme,
      <BarChart
        {...size}
        {...withoutOverlays}
        series={[{ data: [4, 7, 3] }]}
        xAxis={[{ data: ['A', 'B', 'C'] }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const bar = container.querySelector(`.${barClasses.element}`)!;
    const svg = bar.closest('svg')!;
    const { x, y, rect } = centerOf(bar);
    expect(await readPixel(svg, x, y)).not.to.be.oneOf([RING, BAND]);
    expect(await readPixel(svg, rect.right + 1.5, y)).to.equal(BAND);
    expect(await readPixel(svg, rect.right + 5, y)).to.equal(RING);
  });

  it('paints every band layer of a two-layer ring with a transparent outline', async () => {
    const OUTER = 'rgb(0, 0, 255)';
    const { container, user } = renderWithTheme(
      createTheme({
        focusVisible: {
          outlineColor: 'transparent',
          boxShadow: `0 0 0 2px ${BAND}, 0 0 0 4px ${OUTER}`,
        },
      }),
      <BarChart
        {...size}
        {...withoutOverlays}
        series={[{ data: [4, 7, 3] }]}
        xAxis={[{ data: ['A', 'B', 'C'] }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const bar = container.querySelector(`.${barClasses.element}`)!;
    const svg = bar.closest('svg')!;
    const { y, rect } = centerOf(bar);
    expect(await readPixel(svg, rect.right + 1, y)).to.equal(BAND);
    expect(await readPixel(svg, rect.right + 3, y)).to.equal(OUTER);
  });

  it('keeps the default indicator when the transparent ring has no band it can draw', async () => {
    const { container, user } = renderWithTheme(
      createTheme({ focusVisible: { outlineColor: 'transparent', boxShadow: `0 0 4px ${RING}` } }),
      <BarChart
        {...size}
        {...withoutOverlays}
        series={[{ data: [4, 7, 3] }]}
        xAxis={[{ data: ['A', 'B', 'C'] }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    expect(container.querySelector('[stroke="transparent"]')).to.equal(null);
    expect(container.querySelector('[stroke="rgba(0, 0, 0, 0.87)"]')).not.to.equal(null);
  });

  it('draws the line mark ring above marks larger than the default', async () => {
    const { container, user } = renderWithTheme(
      ringTheme,
      <LineChart
        {...size}
        {...withoutOverlays}
        series={[
          { data: [2, 3, 7], showMark: true },
          { data: [3, 4, 10], showMark: true },
        ]}
        xAxis={[{ data: [1, 2, 3] }]}
        sx={{ [`& .${lineClasses.mark}`]: { r: 12 } }}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');
    await user.keyboard('[ArrowRight]');

    const ring = getRing(container)!;
    const svg = ring.closest('svg')!;
    const { y, rect } = centerOf(ring);
    expect(await readPixel(svg, rect.right + 2.75, y)).to.equal(RING);
  });

  it('keeps the ring outside a non-circle line mark', async () => {
    const { container, user } = renderWithTheme(
      wideRingTheme,
      <LineChart
        {...size}
        {...withoutOverlays}
        series={[{ data: [2, 5, 3], shape: 'square', showMark: true }]}
        xAxis={[{ data: [1, 2, 3] }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');
    await user.keyboard('[ArrowRight]');

    const mark = container.querySelectorAll(`.${lineClasses.mark}`)[1];
    const svg = mark.closest('svg')!;
    const { x, y } = centerOf(mark);
    expect(await readPixel(svg, x, y)).not.to.equal(RING);
    expect(await readPixel(svg, x + 10, y)).to.equal(RING);
  });

  it('draws the ring around a zero-value bar', async () => {
    const { container, user } = renderWithTheme(
      wideRingTheme,
      <BarChart
        {...size}
        {...withoutOverlays}
        series={[{ data: [0, 7] }]}
        xAxis={[{ data: ['A', 'B'] }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const zeroBar = container.querySelector<SVGRectElement>(`.${barClasses.element}`)!;
    const svg = zeroBar.closest('svg')!;
    const svgRect = svg.getBoundingClientRect();
    const x = svgRect.left + zeroBar.x.baseVal.value + zeroBar.width.baseVal.value / 2;
    expect(await readPixel(svg, x, svgRect.top + zeroBar.y.baseVal.value - 5)).to.equal(RING);
  });

  it('draws the ring outside the item when the theme sets a negative outlineOffset', async () => {
    const { container, user } = renderWithTheme(
      createTheme({ focusVisible: { outlineColor: RING, outlineWidth: 2, outlineOffset: -2 } }),
      <BarChart
        {...size}
        {...withoutOverlays}
        series={[{ data: [4, 7, 3] }]}
        xAxis={[{ data: ['A', 'B', 'C'] }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const bar = container.querySelector(`.${barClasses.element}`)!;
    const svg = bar.closest('svg')!;
    const { x, rect } = centerOf(bar);
    expect(await readPixel(svg, x, rect.top - 1)).to.equal(RING);
  });

  it('draws the ring past the plot edge around a bar that reaches it', async () => {
    const { container, user } = renderWithTheme(
      wideRingTheme,
      <BarChart
        {...size}
        {...withoutOverlays}
        series={[{ data: [10] }]}
        xAxis={[{ data: ['A'] }]}
        yAxis={[{ max: 10 }]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const bar = container.querySelector(`.${barClasses.element}`)!;
    const svg = bar.closest('svg')!;
    const { x, rect } = centerOf(bar);
    expect(await readPixel(svg, x, rect.top - 5)).to.equal(RING);
  });

  it('keeps the ring width when a composed chart sets a stroke width on the indicator', async () => {
    const { container, user } = renderWithTheme(
      ringTheme,
      <ChartsContainer
        {...size}
        series={[{ type: 'bar', data: [4, 7, 3] }]}
        xAxis={[{ scaleType: 'band', data: ['A', 'B', 'C'] }]}
      >
        <BarPlot />
        <FocusedBar strokeWidth={3} />
      </ChartsContainer>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    expect(getRing(container)).to.have.attribute('stroke-width', '6');
  });

  it('draws the ring around a scatter point whose size maps to zero', async () => {
    const { container, user } = renderWithTheme(
      ringTheme,
      <ScatterChart
        {...size}
        {...withoutOverlays}
        dataset={[
          { x: 1, y: 2, count: 0 },
          { x: 2, y: 5, count: 10 },
        ]}
        series={[{ sizeAxisId: 'count', datasetKeys: { x: 'x', y: 'y' } }]}
        zAxis={[
          {
            id: 'count',
            dataKey: 'count',
            sizeMap: { type: 'continuous', min: 0, max: 10, size: [0, 20] },
          },
        ]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    expect(getRing(container)!.getBoundingClientRect().width).to.be.greaterThan(0);
  });

  it('keeps the pie focus indicator selectable by its data index', async () => {
    const { container, user } = renderWithTheme(
      ringTheme,
      <PieChart {...size} series={[{ data: [{ value: 10 }, { value: 20 }] }]} />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');
    expect(container.querySelector(`.${pieClasses.focusIndicator}[data-index="0"]`)).not.to.equal(
      null,
    );

    await user.keyboard('[ArrowRight]');
    expect(container.querySelector(`.${pieClasses.focusIndicator}[data-index="1"]`)).not.to.equal(
      null,
    );
  });
});
