import * as React from 'react';
import { createRenderer, waitFor } from '@mui/internal-test-utils';
import { BarChart, barClasses } from '@mui/x-charts/BarChart';
import type { BarChartProps } from '@mui/x-charts/BarChart';
import { isJSDOM } from 'test/utils/skipIf';
import { getCenter } from 'test/utils/charts/getCenter';
import { onTestFinished, describe, it, expect } from 'vitest';
import { useItemTooltip } from './useItemTooltip';
import { useBarSeries } from '../hooks';
import { ChartsTooltipContainer } from './ChartsTooltipContainer';
import { chartsTooltipClasses } from './chartsTooltipClasses';

const config: Partial<BarChartProps> = {
  dataset: [
    { x: 'A', v1: 4, v2: 2 },
    { x: 'B', v1: 1, v2: 1 },
  ],
  margin: 0,
  xAxis: [{ position: 'none' }],
  yAxis: [{ position: 'none' }],
  hideLegend: true,
  skipAnimation: true,
  width: 400,
  height: 400,
} as const;

// Plot as follow to simplify click position
//
// | X
// | X
// | X X
// | X X X X
// ---A---B-
//
// Horizontal layout
// A| X X X X
// A| X X
// B| X
// B| X
//   --------

const cellSelector = `.${chartsTooltipClasses.cell}, .${chartsTooltipClasses.root} caption`;

// can't do Pointer event with JSDom https://github.com/jsdom/jsdom/issues/2527
describe.skipIf(isJSDOM)('ChartsTooltip', () => {
  const { render } = createRenderer();
  const wrapper = ({ children }: { children?: React.ReactNode }) => (
    <div style={{ width: 400, height: 400 }}>{children}</div>
  );

  describe('axis trigger - keyboard navigation', () => {
    it('should show tooltip when navigating with keyboard', async () => {
      const { user } = render(
        <BarChart
          {...config}
          series={[
            { dataKey: 'v1', id: 's1', label: 'S1' },
            { dataKey: 'v2', id: 's2', label: 'S2' },
          ]}
          xAxis={[{ dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'axis' } }}
        />,
        { wrapper },
      );

      await user.keyboard('{Tab}');
      await user.keyboard('[ArrowRight]');

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const firstRow = ['S1', '4'];
        const secondRow = ['S2', '2'];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          // Header
          'A',
          ...firstRow,
          ...secondRow,
        ]);
      });

      await user.keyboard('[ArrowRight]');

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const firstRow = ['S1', '1'];
        const secondRow = ['S2', '1'];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          // Header
          'B',
          ...firstRow,
          ...secondRow,
        ]);
      });
    });
  });

  describe('axis trigger', () => {
    it('should show right values with vertical layout on axis', async () => {
      const { user, container } = render(
        <BarChart
          {...config}
          series={[
            { dataKey: 'v1', id: 's1', label: 'S1' },
            { dataKey: 'v2', id: 's2', label: 'S2' },
          ]}
          xAxis={[{ dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'axis' } }}
        />,
        { wrapper },
      );
      const svg = container.querySelector('svg')!;

      // Trigger the tooltip
      await user.pointer({
        target: svg,
        coords: {
          x: 198,
          y: 60,
        },
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const firstRow = ['S1', '4'];
        const secondRow = ['S2', '2'];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          // Header
          'A',
          ...firstRow,
          ...secondRow,
        ]);
      });

      // Trigger the tooltip
      await user.pointer({
        target: svg,
        coords: {
          x: 201,
          y: 60,
        },
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const firstRow = ['S1', '1'];
        const secondRow = ['S2', '1'];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          // Header
          'B',
          ...firstRow,
          ...secondRow,
        ]);
      });
    });

    it('should show right values with horizontal layout on axis', async () => {
      const { user, container } = render(
        <BarChart
          {...config}
          layout="horizontal"
          series={[
            { dataKey: 'v1', id: 's1', label: 'S1' },
            { dataKey: 'v2', id: 's2', label: 'S2' },
          ]}
          yAxis={[{ scaleType: 'band', dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'axis' } }}
        />,
        { wrapper },
      );
      const svg = container.querySelector('svg')!;

      // Trigger the tooltip
      await user.pointer({
        target: svg,
        coords: {
          x: 150,
          y: 60,
        },
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const firstRow = ['S1', '4'];
        const secondRow = ['S2', '2'];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          // Header
          'A',
          ...firstRow,
          ...secondRow,
        ]);
      });

      // Trigger the tooltip
      await user.pointer({
        target: svg,
        coords: {
          x: 150,
          y: 220,
        },
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const firstRow = ['S1', '1'];
        const secondRow = ['S2', '1'];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          // Header
          'B',
          ...firstRow,
          ...secondRow,
        ]);
      });
    });
  });

  describe('axis trigger with sort', () => {
    it('should sort series items in ascending order', async () => {
      const { user, container } = render(
        <BarChart
          {...config}
          series={[
            { dataKey: 'v1', id: 's1', label: 'S1' },
            { dataKey: 'v2', id: 's2', label: 'S2' },
          ]}
          xAxis={[{ dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'axis', sort: 'asc' } }}
        />,
        { wrapper },
      );
      const svg = container.querySelector('svg')!;

      // Trigger the tooltip on A where v1=4, v2=2
      await user.pointer({
        target: svg,
        coords: {
          x: 198,
          y: 60,
        },
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        // Ascending: S2 (2) before S1 (4)
        const firstRow = ['S2', '2'];
        const secondRow = ['S1', '4'];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          'A',
          ...firstRow,
          ...secondRow,
        ]);
      });
    });

    it('should sort series items in descending order', async () => {
      const { user, container } = render(
        <BarChart
          {...config}
          series={[
            { dataKey: 'v1', id: 's1', label: 'S1' },
            { dataKey: 'v2', id: 's2', label: 'S2' },
          ]}
          xAxis={[{ dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'axis', sort: 'desc' } }}
        />,
        { wrapper },
      );
      const svg = container.querySelector('svg')!;

      // Trigger the tooltip on A where v1=4, v2=2
      await user.pointer({
        target: svg,
        coords: {
          x: 198,
          y: 60,
        },
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        // Descending: S1 (4) before S2 (2)
        const firstRow = ['S1', '4'];
        const secondRow = ['S2', '2'];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          'A',
          ...firstRow,
          ...secondRow,
        ]);
      });
    });

    it('should put undefined values at the end with descending order', async () => {
      const { user, container } = render(
        <BarChart
          {...config}
          dataset={[
            { x: 'A', v1: 4, v2: null },
            { x: 'B', v1: 1, v2: 1 },
          ]}
          series={[
            { dataKey: 'v1', id: 's1', label: 'S1' },
            { dataKey: 'v2', id: 's2', label: 'S2' },
          ]}
          xAxis={[{ dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'axis', sort: 'desc' } }}
        />,
        { wrapper },
      );
      const svg = container.querySelector('svg')!;

      // Trigger the tooltip on A where v1=4, v2=null
      await user.pointer({
        target: svg,
        coords: {
          x: 198,
          y: 60,
        },
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        // Descending: S1 (4) before S2 (null)
        const firstRow = ['S1', '4'];
        const secondRow = ['S2', ''];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          'A',
          ...firstRow,
          ...secondRow,
        ]);
      });
    });

    it('should put undefined values at the end with ascending order', async () => {
      const { user, container } = render(
        <BarChart
          {...config}
          dataset={[
            { x: 'A', v1: 4, v2: null },
            { x: 'B', v1: 1, v2: 1 },
          ]}
          series={[
            { dataKey: 'v1', id: 's1', label: 'S1' },
            { dataKey: 'v2', id: 's2', label: 'S2' },
          ]}
          xAxis={[{ dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'axis', sort: 'asc' } }}
        />,
        { wrapper },
      );
      const svg = container.querySelector('svg')!;

      // Trigger the tooltip on A where v1=4, v2=null
      await user.pointer({
        target: svg,
        coords: {
          x: 198,
          y: 60,
        },
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        // Descending: S1 (4) before S2 (null)
        const firstRow = ['S1', '4'];
        const secondRow = ['S2', ''];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          'A',
          ...firstRow,
          ...secondRow,
        ]);
      });
    });
  });

  describe('item trigger', () => {
    it('should show right values with vertical layout on item', async () => {
      const { user } = render(
        <BarChart
          {...config}
          series={[
            { dataKey: 'v1', id: 's1', label: 'S1' },
            { dataKey: 'v2', id: 's2', label: 'S2' },
          ]}
          xAxis={[{ dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'item' } }}
        />,
        { wrapper },
      );
      const bars = document.querySelectorAll<HTMLElement>(`.${barClasses.element}`);

      // Trigger the tooltip
      await user.pointer({
        target: bars[0],
        coords: getCenter(bars[0]),
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal(['S1', '4']);
      });

      // Trigger the tooltip
      await user.pointer({
        target: bars[3],
        coords: getCenter(bars[3]),
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal(['S2', '1']);
      });
    });

    it('should show right values with horizontal layout on item', async () => {
      const { user } = render(
        <BarChart
          {...config}
          series={[
            { dataKey: 'v1', id: 's1', label: 'S1' },
            { dataKey: 'v2', id: 's2', label: 'S2' },
          ]}
          layout="horizontal"
          yAxis={[{ scaleType: 'band', dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'item' } }}
        />,
        { wrapper },
      );

      const bars = document.querySelectorAll<HTMLElement>(`.${barClasses.element}`);

      await user.pointer({
        target: bars[0],
        coords: getCenter(bars[0]),
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal(['S1', '4']);
      });

      await user.pointer({
        target: bars[3],
        coords: getCenter(bars[3]),
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal(['S2', '1']);
      });
    });
  });

  describe('custom tooltip', () => {
    it('should show custom tooltip', async () => {
      function CustomTooltip() {
        const tooltipData = useItemTooltip<'bar'>();
        const barSeries = useBarSeries(tooltipData?.identifier.seriesId ?? '');

        if (!tooltipData || !barSeries) {
          return null;
        }

        const sum = barSeries.data
          .slice(0, tooltipData.identifier.dataIndex + 1)
          .reduce((acc, v) => acc! + (v ?? 0), 0);

        return (
          <ChartsTooltipContainer trigger="item">
            <div>
              <div>
                <p>sum</p>
                <p>{sum}</p>
              </div>
              <div>
                <p>current</p>
                <p>{tooltipData?.formattedValue}</p>
              </div>
            </div>
          </ChartsTooltipContainer>
        );
      }

      const { user } = render(
        <BarChart
          {...config}
          dataset={undefined}
          series={[{ id: 's1', label: 'S1', data: [100, 200, 300, 400] }]}
          xAxis={[{ data: ['A', 'B', 'C', 'D'], position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'item' } }}
          slots={{ tooltip: CustomTooltip }}
        />,
        { wrapper },
      );
      const bars = document.querySelectorAll<HTMLElement>(`.${barClasses.element}`);

      // Trigger the tooltip for bar at dataIndex 1 (value 200)
      await user.pointer({
        target: bars[1],
        coords: getCenter(bars[1]),
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(`.${chartsTooltipClasses.root} p`);
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          'sum',
          '300',
          'current',
          '200',
        ]);
      });

      // Trigger the tooltip for bar at dataIndex 3 (value 400)
      await user.pointer({
        target: bars[3],
        coords: getCenter(bars[3]),
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(`.${chartsTooltipClasses.root} p`);
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          'sum',
          '1000',
          'current',
          '400',
        ]);
      });
    });
  });

  describe('visibility filtering', () => {
    it('should filter hidden series using hiddenItems prop', async () => {
      const { user, container, setProps } = render(
        <BarChart
          {...config}
          series={[
            { dataKey: 'v1', id: 'series-1', label: 'S1' },
            { dataKey: 'v2', id: 'series-2', label: 'S2' },
          ]}
          hiddenItems={[]}
          xAxis={[{ dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'axis' } }}
        />,
        { wrapper },
      );

      const svg = container.querySelector('svg')!;

      // Trigger the tooltip
      await user.pointer({
        target: svg,
        coords: {
          x: 198,
          y: 60,
        },
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const firstRow = ['S1', '4'];
        const secondRow = ['S2', '2'];
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          // Header
          'A',
          ...firstRow,
          ...secondRow,
        ]);
      });

      // Rerender with S2 hidden
      setProps({ hiddenItems: [{ type: 'bar', seriesId: 'series-2' }] });

      // Trigger tooltip again
      await user.pointer({
        target: svg,
        coords: {
          x: 201,
          y: 60,
        },
      });

      await waitFor(() => {
        const cells = document.querySelectorAll<HTMLElement>(cellSelector);
        const firstRow = ['S1', '1'];
        // S2 should NOT be in tooltip - only one row
        expect([...cells].map((cell) => cell.textContent)).to.deep.equal([
          // Header
          'B',
          ...firstRow,
        ]);
      });
    });
  });

  describe('container prop', () => {
    it('should render the tooltip inside the provided container', async () => {
      const customContainer = document.createElement('div');
      document.body.appendChild(customContainer);

      onTestFinished(() => {
        document.body.removeChild(customContainer);
      });

      const { user, container } = render(
        <BarChart
          {...config}
          series={[{ dataKey: 'v1', id: 's1', label: 'S1' }]}
          xAxis={[{ dataKey: 'x', position: 'none' }]}
          slotProps={{ tooltip: { trigger: 'axis', container: customContainer } }}
        />,
        { wrapper },
      );
      const svg = container.querySelector('svg')!;

      await user.pointer({ target: svg, coords: { x: 198, y: 60 } });

      await waitFor(() => {
        expect(customContainer.querySelector(`.${chartsTooltipClasses.root}`)).not.to.equal(null);
      });
    });
  });
});
