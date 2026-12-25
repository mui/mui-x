import { createRenderer } from '@mui/internal-test-utils';
import { vi, describe, it, expect } from 'vitest';
import { BarChart, barClasses } from '@mui/x-charts/BarChart';
import { isJSDOM } from 'test/utils/skipIf';
import { getCenter } from 'test/utils/charts/getCenter';
import { chartsSvgLayerClasses } from '../ChartsSvgLayer';

const config = {
  dataset: [
    { x: 'A', v1: 4, v2: 2 },
    { x: 'B', v1: 1, v2: 1 },
  ],
  margin: { top: 0, left: 0, bottom: 0, right: 0 },
  xAxis: [{ position: 'none' }],
  yAxis: [{ position: 'none' }],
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

describe('BarChart - click event', () => {
  const { render } = createRenderer();

  describe('onAxisClick', () => {
    // can't do Pointer event with JSDom https://github.com/jsdom/jsdom/issues/2527
    it.skipIf(isJSDOM)('should provide the right context as second argument', async () => {
      const onAxisClick = vi.fn();
      const { user, container } = render(
        <div
          style={{
            width: 400,
            height: 400,
          }}
        >
          <BarChart
            {...config}
            series={[
              { dataKey: 'v1', id: 's1' },
              { dataKey: 'v2', id: 's2' },
            ]}
            xAxis={[{ dataKey: 'x' }]}
            onAxisClick={onAxisClick}
          />
        </div>,
      );
      const layerContainer = container.querySelector<HTMLElement>(
        `.${chartsSvgLayerClasses.root}`,
      )!.parentElement!;

      await user.pointer([
        {
          keys: '[MouseLeft]',
          target: layerContainer,
          coords: { clientX: 198, clientY: 60 },
        },
      ]);

      expect(onAxisClick.mock.lastCall?.[1]).to.deep.equal({
        dataIndex: 0,
        axisValue: 'A',
        seriesValues: { s1: 4, s2: 2 },
      });

      await user.pointer([
        {
          keys: '[MouseLeft]',
          target: layerContainer,
          coords: { clientX: 201, clientY: 60 },
        },
      ]);

      expect(onAxisClick.mock.lastCall?.[1]).to.deep.equal({
        dataIndex: 1,
        axisValue: 'B',
        seriesValues: { s1: 1, s2: 1 },
      });
    });

    // Regression test for https://github.com/mui/mui-x/issues/20364
    // A click with a small pointer drift should still be handled and not discarded as a pan.
    it.skipIf(isJSDOM)(
      'should fire when the pointer drifts slightly between press and release',
      async () => {
        const onAxisClick = vi.fn();
        const { user, container } = render(
          <div
            style={{
              width: 400,
              height: 400,
            }}
          >
            <BarChart
              {...config}
              series={[
                { dataKey: 'v1', id: 's1' },
                { dataKey: 'v2', id: 's2' },
              ]}
              xAxis={[{ dataKey: 'x' }]}
              onAxisClick={onAxisClick}
            />
          </div>,
        );
        const layerContainer = container.querySelector<HTMLElement>(
          `.${chartsSvgLayerClasses.root}`,
        )!.parentElement!;

        // Press, drift a few pixels (within the tap's maxDistance), then release.
        await user.pointer([
          { keys: '[MouseLeft>]', target: layerContainer, coords: { clientX: 150, clientY: 60 } },
          { target: layerContainer, coords: { clientX: 154, clientY: 62 } },
          { keys: '[/MouseLeft]', target: layerContainer, coords: { clientX: 154, clientY: 62 } },
        ]);

        expect(onAxisClick).toHaveBeenCalledTimes(1);
        expect(onAxisClick.mock.lastCall?.[1]).to.deep.equal({
          dataIndex: 0,
          axisValue: 'A',
          seriesValues: { s1: 4, s2: 2 },
        });
      },
    );

    // can't do Pointer event with JSDom https://github.com/jsdom/jsdom/issues/2527
    it.skipIf(isJSDOM)(
      'should provide the right context as second argument with layout="horizontal"',
      async () => {
        const onAxisClick = vi.fn();
        const { user, container } = render(
          <div
            style={{
              width: 400,
              height: 400,
            }}
          >
            <BarChart
              {...config}
              layout="horizontal"
              series={[
                { dataKey: 'v1', id: 's1' },
                { dataKey: 'v2', id: 's2' },
              ]}
              yAxis={[{ scaleType: 'band', dataKey: 'x' }]}
              onAxisClick={onAxisClick}
            />
          </div>,
        );
        const layerContainer = container.querySelector<HTMLElement>(
          `.${chartsSvgLayerClasses.root}`,
        )!.parentElement!;

        await user.pointer([
          {
            keys: '[MouseLeft]',
            target: layerContainer,
            coords: { clientX: 60, clientY: 198 },
          },
        ]);

        expect(onAxisClick.mock.lastCall?.[1]).to.deep.equal({
          dataIndex: 0,
          axisValue: 'A',
          seriesValues: { s1: 4, s2: 2 },
        });

        await user.pointer([
          {
            keys: '[MouseLeft]',
            target: layerContainer,
            coords: { clientX: 60, clientY: 201 },
          },
        ]);

        expect(onAxisClick.mock.lastCall?.[1]).to.deep.equal({
          dataIndex: 1,
          axisValue: 'B',
          seriesValues: { s1: 1, s2: 1 },
        });
      },
    );
  });

  describe('onItemClick', () => {
    it('should add cursor="pointer" to bar elements when onItemClick is provided', () => {
      render(
        <BarChart
          {...config}
          series={[
            { dataKey: 'v1', id: 's1' },
            { dataKey: 'v2', id: 's2' },
          ]}
          xAxis={[{ dataKey: 'x' }]}
          onItemClick={() => {}}
        />,
      );
      const rectangles = document.querySelectorAll<HTMLElement>(`rect.${barClasses.element}`);

      expect(
        Array.from(rectangles).map((rectangle) => rectangle.getAttribute('cursor')),
      ).to.deep.equal(['pointer', 'pointer', 'pointer', 'pointer']);
    });

    // can't do Pointer event with JSDom https://github.com/jsdom/jsdom/issues/2527
    it.skipIf(isJSDOM)('should provide the right context as second argument', async () => {
      const onItemClick = vi.fn();
      const { user } = render(
        <div
          style={{
            width: 400,
            height: 400,
          }}
        >
          <BarChart
            {...config}
            series={[
              { dataKey: 'v1', id: 's1' },
              { dataKey: 'v2', id: 's2' },
            ]}
            xAxis={[{ dataKey: 'x' }]}
            onItemClick={onItemClick}
          />
        </div>,
      );

      const rectangles = document.querySelectorAll<HTMLElement>(`rect.${barClasses.element}`);

      await user.pointer([
        { keys: '[MouseLeft]', target: rectangles[0], coords: getCenter(rectangles[0]) },
      ]);
      expect(onItemClick.mock.lastCall?.[1]).to.deep.equal({
        type: 'bar',
        seriesId: 's1',
        dataIndex: 0,
      });

      await user.pointer([
        { keys: '[MouseLeft]', target: rectangles[1], coords: getCenter(rectangles[1]) },
      ]);
      expect(onItemClick.mock.lastCall?.[1]).to.deep.equal({
        type: 'bar',
        seriesId: 's1',
        dataIndex: 1,
      });

      await user.pointer([
        { keys: '[MouseLeft]', target: rectangles[2], coords: getCenter(rectangles[2]) },
      ]);
      expect(onItemClick.mock.lastCall?.[1]).to.deep.equal({
        type: 'bar',
        seriesId: 's2',
        dataIndex: 0,
      });
    });

    [
      { layout: 'vertical' as const, reverse: false },
      { layout: 'vertical' as const, reverse: true },
      { layout: 'horizontal' as const, reverse: false },
      { layout: 'horizontal' as const, reverse: true },
    ].forEach(({ layout, reverse }) => {
      // can't do Pointer event with JSDom https://github.com/jsdom/jsdom/issues/2527
      it.skipIf(isJSDOM)(
        `should resolve the clicked bar (layout: ${layout}, reverse: ${reverse})`,
        async () => {
          const onItemClick = vi.fn();
          const bandAxis = [{ position: 'none' as const, data: ['A', 'B', 'C', 'D'], reverse }];
          const valueAxis = [{ position: 'none' as const }];
          const { user } = render(
            <BarChart
              {...config}
              dataset={undefined}
              layout={layout}
              series={[{ id: 's1', data: [1, 2, 3, 4] }]}
              xAxis={layout === 'vertical' ? bandAxis : valueAxis}
              yAxis={layout === 'vertical' ? valueAxis : bandAxis}
              onItemClick={onItemClick}
            />,
          );

          const rectangles = document.querySelectorAll<HTMLElement>(`rect.${barClasses.element}`);

          await user.pointer([
            { keys: '[MouseLeft]', target: rectangles[3], coords: getCenter(rectangles[3]) },
          ]);
          expect(onItemClick.mock.lastCall?.[1]).to.deep.equal({
            type: 'bar',
            seriesId: 's1',
            dataIndex: 3,
          });
        },
      );
    });
  });
});
