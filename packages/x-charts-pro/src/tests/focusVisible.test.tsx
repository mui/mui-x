import { createRenderer } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { Heatmap, heatmapClasses } from '@mui/x-charts-pro/Heatmap';
import { SankeyChart, sankeyClasses } from '@mui/x-charts-pro/SankeyChart';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, expect, it } from 'vitest';

const RING = 'rgb(255, 0, 0)';

const theme = createTheme({
  focusVisible: { outlineColor: RING, outlineWidth: 2, outlineOffset: 1 },
});

const config = { width: 300, height: 200, margin: 10, skipAnimation: true };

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
});
