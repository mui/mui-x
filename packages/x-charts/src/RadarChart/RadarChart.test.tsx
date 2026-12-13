import { createRenderer, screen, waitFor } from '@mui/internal-test-utils/createRenderer';
import { describeConformance } from 'test/utils/charts/describeConformance';
import { RadarChart } from '@mui/x-charts/RadarChart';
import type { RadarChartProps } from '@mui/x-charts/RadarChart';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { vi, describe, it, expect } from 'vitest';
import { isJSDOM } from 'test/utils/skipIf';
import { getCenter } from 'test/utils/charts/getCenter';
import { chartsTooltipClasses } from '../ChartsTooltip';
import { chartsSvgLayerClasses } from '../ChartsSvgLayer';
import { radarClasses } from './radarClasses';

const radarConfig: RadarChartProps = {
  height: 100,
  width: 100,
  margin: 0,
  series: [{ data: [10, 15, 20, 25] }],
  radar: { metrics: ['A', 'B', 'C', 'D'] },
};

describe('<RadarChart />', () => {
  const { render } = createRenderer();
  describeConformance(<RadarChart {...radarConfig} />, () => ({
    classes: {} as any,
    inheritComponent: 'div',
    render,
    muiName: 'MuiRadarChart',
    testComponentPropWith: 'div',
    refInstanceof: window.HTMLDivElement,
  }));

  describe('legend', () => {
    const getGridTemplateAreas = (container: HTMLElement) =>
      window
        .getComputedStyle(container.firstElementChild!)
        .gridTemplateAreas.replace(/\s+/g, ' ')
        .trim();

    it('should place the legend at the bottom when slotProps.legend.position is bottom', () => {
      const { container } = render(
        <RadarChart
          {...radarConfig}
          slotProps={{ legend: { position: { vertical: 'bottom', horizontal: 'center' } } }}
        />,
      );

      expect(getGridTemplateAreas(container)).to.equal('"chart" "legend"');
    });

    it('should place the legend on the side when slotProps.legend.direction is vertical', () => {
      const { container } = render(
        <RadarChart
          {...radarConfig}
          slotProps={{ legend: { direction: 'vertical', position: { horizontal: 'start' } } }}
        />,
      );

      expect(getGridTemplateAreas(container)).to.equal('"legend chart"');
    });
  });

  it('should render "No Data" overlay when series prop is an empty array', () => {
    render(<RadarChart height={100} width={100} series={[]} radar={{ metrics: [] }} />);

    const noDataOverlay = screen.getByText('No data to display');
    expect(noDataOverlay).toBeVisible();
  });

  // svg.createSVGPoint not supported by JSDom https://github.com/jsdom/jsdom/issues/300
  it.skipIf(isJSDOM)('should call onHighlightChange', async () => {
    const onHighlightChange = vi.fn();
    const { user } = render(<RadarChart {...radarConfig} onHighlightChange={onHighlightChange} />);

    const path = document.querySelector<HTMLElement>(`svg .${radarClasses.seriesArea}`)!;
    await user.pointer({ target: path });

    expect(onHighlightChange.mock.calls.length).to.equal(1);
  });

  it.skipIf(isJSDOM)('should highlight axis on hover', async () => {
    const { user, container } = render(
      <div
        style={{
          margin: -8, // Removes the body default margins
          width: 100,
          height: 100,
        }}
      >
        <RadarChart {...radarConfig} />
      </div>,
    );

    const layerContainer = container.querySelector<HTMLElement>(
      `.${chartsSvgLayerClasses.root}`,
    )!.parentElement!;
    await user.pointer([{ target: layerContainer, coords: { clientX: 45, clientY: 45 } }]);

    expect(
      document.querySelector<HTMLElement>(`svg .${radarClasses.axisHighlightRoot}`)!,
    ).toBeVisible();
  });

  // svg.createSVGPoint not supported by JSDom https://github.com/jsdom/jsdom/issues/300
  it.skipIf(isJSDOM)(
    'should show tooltip on keyboard navigation and update on arrow keys',
    async () => {
      const cellSelector = `.${chartsTooltipClasses.cell}, .${chartsTooltipClasses.root} caption`;

      const { user } = render(
        <RadarChart
          {...radarConfig}
          radar={{ metrics: ['A', 'B', 'C'] }}
          series={[
            { data: [10, 15, 20], label: 'Series 1' },
            { data: [11, 16, 21], label: 'Series 2' },
          ]}
          slotProps={{ tooltip: { trigger: 'item' } }}
        />,
      );

      // Focus the chart
      await user.keyboard('{Tab}');

      // Navigate to the first item (dataIndex=0)
      await user.keyboard('[ArrowRight]');

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        expect(cells.length).to.be.greaterThan(0);
        const content = [...cells].map((cell) => cell.textContent);
        // Caption is the series label, then a row with metric label + value
        expect(content).to.deep.equal(['Series 1', 'A', '10']);
      });

      // Navigate to the second item (dataIndex=1)
      await user.keyboard('[ArrowRight]');

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const content = [...cells].map((cell) => cell.textContent);
        expect(content).to.deep.equal(['Series 1', 'B', '15']);
      });

      // Navigate to the third item (dataIndex=2)
      await user.keyboard('[ArrowRight]');

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const content = [...cells].map((cell) => cell.textContent);
        expect(content).to.deep.equal(['Series 1', 'C', '20']);
      });

      // Back to the first element (dataIndex=0)
      await user.keyboard('[ArrowRight]');

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const content = [...cells].map((cell) => cell.textContent);
        expect(content).to.deep.equal(['Series 1', 'A', '10']);
      });

      // Navigate back with ArrowLeft to the third item (dataIndex=2)
      await user.keyboard('[ArrowLeft]');

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const content = [...cells].map((cell) => cell.textContent);
        expect(content).to.deep.equal(['Series 1', 'C', '20']);
      });

      // switch series with ArrowUp
      await user.keyboard('[ArrowUp]');

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const content = [...cells].map((cell) => cell.textContent);
        expect(content).to.deep.equal(['Series 2', 'C', '21']);
      });
    },
  );

  it.skipIf(isJSDOM)('should show the axis tooltip on keyboard navigation', async () => {
    const expectTooltipNextToFocusIndicator = () => {
      const focusIndicator = getCenter(document.querySelector('[fill="none"][stroke-width="2"]')!);
      const tooltip = document
        .querySelector<HTMLElement>(`.${chartsTooltipClasses.root}`)!
        .getBoundingClientRect();
      expect(tooltip.left + tooltip.width / 2).to.be.closeTo(focusIndicator.clientX, 1);
      expect(focusIndicator.clientY - tooltip.bottom).to.be.within(8, 16);
    };
    const cellSelector = `.${chartsTooltipClasses.cell}, .${chartsTooltipClasses.root} caption`;

    const { user } = render(
      <div style={{ padding: 200 }}>
        <RadarChart
          {...radarConfig}
          width={300}
          height={300}
          radar={{ metrics: ['A', 'B', 'C'] }}
          series={[
            { data: [10, 15, 20], label: 'Series 1' },
            { data: [2, 3, 4], label: 'Series 2' },
          ]}
        />
      </div>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    await waitFor(() => {
      const content = [...document.querySelectorAll<HTMLElement>(cellSelector)].map(
        (cell) => cell.textContent,
      );
      expect(content).to.deep.equal(['A', 'Series 1', '10', 'Series 2', '2']);
    });

    await waitFor(expectTooltipNextToFocusIndicator);

    await user.keyboard('[ArrowRight]');

    await waitFor(() => {
      const content = [...document.querySelectorAll<HTMLElement>(cellSelector)].map(
        (cell) => cell.textContent,
      );
      expect(content).to.deep.equal(['B', 'Series 1', '15', 'Series 2', '3']);
    });
    await waitFor(expectTooltipNextToFocusIndicator);
  });

  it.skipIf(isJSDOM)('should move the axis highlight to the keyboard focus', async () => {
    const { user, container } = render(
      <RadarChart
        {...radarConfig}
        width={300}
        height={300}
        radar={{ metrics: ['A', 'B', 'C'] }}
        series={[{ data: [10, 15, 20], label: 'Series 1' }]}
      />,
    );

    const layerContainer = container.querySelector<HTMLElement>(
      `.${chartsSvgLayerClasses.root}`,
    )!.parentElement!;
    const chartBox = layerContainer.getBoundingClientRect();
    await user.pointer([
      {
        target: layerContainer,
        coords: {
          clientX: chartBox.left + chartBox.width * 0.25,
          clientY: chartBox.top + chartBox.height * 0.7,
        },
      },
    ]);

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowRight]');

    await waitFor(() => {
      const focusIndicator = getCenter(document.querySelector('[fill="none"][stroke-width="2"]')!);
      const highlightDot = getCenter(document.querySelector(`.${radarClasses.axisHighlightDot}`)!);
      expect(highlightDot.clientX).to.be.closeTo(focusIndicator.clientX, 1);
      expect(highlightDot.clientY).to.be.closeTo(focusIndicator.clientY, 1);
    });
  });

  // https://github.com/mui/mui-x/issues/23697
  it('should not warn when the theme typography has responsive styles', () => {
    const baseTheme = createTheme();
    const theme = createTheme(baseTheme, {
      typography: {
        caption: { [baseTheme.breakpoints.up('md')]: { fontSize: '0.875rem' } },
        body1: { [baseTheme.breakpoints.up('md')]: { fontSize: '1.125rem' } },
      },
    });

    expect(() =>
      render(
        <ThemeProvider theme={theme}>
          <RadarChart {...radarConfig} />
        </ThemeProvider>,
      ),
    ).not.toErrorDev();
  });
});
