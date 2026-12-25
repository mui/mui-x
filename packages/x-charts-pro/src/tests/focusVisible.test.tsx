import { createRenderer } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { BarChartPro } from '@mui/x-charts-pro/BarChartPro';
import { barClasses } from '@mui/x-charts/BarChart';
import { Heatmap, heatmapClasses } from '@mui/x-charts-pro/Heatmap';
import { SankeyChart, sankeyClasses } from '@mui/x-charts-pro/SankeyChart';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, expect, it } from 'vitest';

const RING = 'rgb(255, 0, 0)';

const theme = createTheme({
  focusVisible: { outlineColor: RING, outlineWidth: 2, outlineOffset: 1 },
});

const config = { width: 300, height: 200, margin: 10, skipAnimation: true };

const getRing = (container: HTMLElement) =>
  [...container.querySelectorAll(`[stroke="${RING}"]`)].find((element) => !element.closest('mask'));

function ZoomedBars(props: { initialZoom: { axisId: string; start: number; end: number }[] }) {
  return (
    <ThemeProvider theme={theme}>
      <BarChartPro
        {...config}
        series={[{ data: [10, 4, 7, 6, 8] }]}
        xAxis={[{ id: 'x', data: ['A', 'B', 'C', 'D', 'E'], zoom: true, position: 'none' }]}
        yAxis={[{ id: 'y', zoom: true, position: 'none' }]}
        initialZoom={props.initialZoom}
      />
    </ThemeProvider>
  );
}

describe.skipIf(isJSDOM)('Pro charts - theme.focusVisible', () => {
  const { render } = createRenderer();

  it.each([
    {
      name: 'heatmap cell',
      chart: (
        <Heatmap
          {...config}
          hideLegend
          xAxis={[{ data: ['A', 'B'] }]}
          yAxis={[{ data: ['C', 'D'] }]}
          series={[
            {
              data: [
                [0, 0, 1],
                [0, 1, 2],
                [1, 0, 3],
                [1, 1, 4],
              ],
            },
          ]}
        />
      ),
      item: `.${heatmapClasses.cell}`,
    },
    {
      name: 'sankey node',
      chart: (
        <SankeyChart
          {...config}
          series={{
            data: {
              nodes: [{ id: 'A' }, { id: 'B' }],
              links: [{ source: 'A', target: 'B', value: 1 }],
            },
          }}
        />
      ),
      item: `.${sankeyClasses.node}`,
    },
  ])('draws the $name ring in the theme color around the item', async ({ chart, item }) => {
    const { container, user } = render(<ThemeProvider theme={theme}>{chart}</ThemeProvider>);

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const ring = getRing(container)!;
    const itemRect = container.querySelector(item)!.getBoundingClientRect();
    const ringRect = ring.getBoundingClientRect();
    expect(ringRect.left).to.be.closeTo(itemRect.left, 0.5);
    expect(ringRect.top).to.be.closeTo(itemRect.top, 0.5);
    expect(ringRect.width).to.be.closeTo(itemRect.width, 0.5);
    expect(ringRect.height).to.be.closeTo(itemRect.height, 0.5);
  });

  it('closes the ring around the visible part of a bar that the zoom cuts', async () => {
    const { container, user } = render(
      <ZoomedBars
        initialZoom={[
          { axisId: 'x', start: 4, end: 60 },
          { axisId: 'y', start: 0, end: 60 },
        ]}
      />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    const svgRect = container.querySelector('svg')!.getBoundingClientRect();
    const barRect = container.querySelector(`.${barClasses.element}`)!.getBoundingClientRect();
    const ringRect = getRing(container)!.getBoundingClientRect();
    expect(ringRect.left).to.be.closeTo(svgRect.left + config.margin, 0.5);
    expect(ringRect.top).to.be.closeTo(svgRect.top + config.margin, 0.5);
    expect(ringRect.right).to.be.closeTo(barRect.right, 0.5);
    expect(ringRect.bottom).to.be.closeTo(barRect.bottom, 0.5);
  });

  it('draws no ring when the zoom moves the focused bar out of view', async () => {
    const { container, user } = render(
      <ZoomedBars initialZoom={[{ axisId: 'x', start: 19, end: 60 }]} />,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    expect(getRing(container)).to.equal(undefined);
  });
});
