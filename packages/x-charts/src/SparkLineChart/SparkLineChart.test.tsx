import * as React from 'react';
import { createRenderer, waitFor } from '@mui/internal-test-utils';
import { describeConformance } from 'test/utils/charts/describeConformance';
import { isJSDOM } from 'test/utils/skipIf';
import { getCenter } from 'test/utils/charts/getCenter';
import { SparkLineChart } from '@mui/x-charts/SparkLineChart';
import { useSeries } from '@mui/x-charts/hooks';
import { lineClasses } from '@mui/x-charts/LineChart';
import { barClasses } from '@mui/x-charts/BarChart';
import { chartsAxisHighlightClasses } from '@mui/x-charts/ChartsAxisHighlight';
import { chartsTooltipClasses } from '@mui/x-charts/ChartsTooltip';
import { vi, describe, it, expect } from 'vitest';
import { useStore } from '../internals/store/useStore';
import { selectorChartsInteractionPointer } from '../internals/plugins/featurePlugins/useChartInteraction';
import type { UseChartInteractionSignature } from '../internals/plugins/featurePlugins/useChartInteraction';
import { selectorChartSkipAnimation } from '../internals/plugins/corePlugins/useChartAnimation';
import type { UseChartAnimationSignature } from '../internals/plugins/corePlugins/useChartAnimation';
import { DEFAULT_X_AXIS_KEY } from '../constants';

const data = [1, 4, 2, 5, 3];

function PointerListener({ onChange }: { onChange: (pointer: unknown) => void }) {
  const store = useStore<[UseChartInteractionSignature]>();
  const pointer = store.use(selectorChartsInteractionPointer);

  React.useEffect(() => {
    onChange(pointer);
  }, [onChange, pointer]);

  return null;
}

function SkipAnimationListener({ onChange }: { onChange: (skipAnimation: boolean) => void }) {
  const store = useStore<[UseChartAnimationSignature]>();
  const skipAnimation = store.use(selectorChartSkipAnimation);

  React.useEffect(() => {
    onChange(skipAnimation);
  }, [onChange, skipAnimation]);

  return null;
}

describe('<SparkLineChart />', () => {
  const { render } = createRenderer();

  describeConformance(<SparkLineChart height={100} width={100} data={[100, 200]} />, () => ({
    classes: {} as any,
    inheritComponent: 'div',
    render,
    muiName: 'MuiSparkLineChart',
    testComponentPropWith: 'div',
    refInstanceof: window.HTMLDivElement,
  }));

  it.each(['line', 'bar'] as const)(
    'should keep the %s series stable when only the class name changes',
    (plotType) => {
      const onSeriesChange = vi.fn();

      function SeriesListener() {
        const series = useSeries();

        React.useEffect(() => {
          onSeriesChange();
        }, [series]);

        return null;
      }

      const { setProps } = render(
        <SparkLineChart plotType={plotType} data={data} width={100} height={100}>
          <SeriesListener />
        </SparkLineChart>,
      );
      onSeriesChange.mockClear();

      setProps({ className: 'updated' });

      expect(onSeriesChange).not.toHaveBeenCalled();

      setProps({ data: [2, 5, 3] });

      expect(onSeriesChange).toHaveBeenCalled();
    },
  );

  describe.skipIf(isJSDOM)('axis listener', () => {
    it('should not track the pointer when neither the tooltip nor the highlight is shown', async () => {
      const onPointerChange = vi.fn();
      const { user, container, setProps } = render(
        <SparkLineChart data={data} width={100} height={100}>
          <PointerListener onChange={onPointerChange} />
        </SparkLineChart>,
      );
      const svg = container.querySelector('svg')!;
      const center = getCenter(svg);

      await user.pointer({ target: svg, coords: center });

      expect(onPointerChange.mock.lastCall?.[0]).to.equal(null);

      setProps({ showTooltip: true });
      await user.pointer({ target: svg, coords: { ...center, clientX: center.clientX + 10 } });

      await waitFor(() => expect(onPointerChange.mock.lastCall?.[0]).not.to.equal(null));
    });

    it('should let disableAxisListener override the computed default', async () => {
      const onPointerChange = vi.fn();
      const { user, container, setProps } = render(
        <SparkLineChart data={data} width={100} height={100} disableAxisListener={false}>
          <PointerListener onChange={onPointerChange} />
        </SparkLineChart>,
      );
      const svg = container.querySelector('svg')!;
      const center = getCenter(svg);

      await user.pointer({ target: svg, coords: center });

      await waitFor(() => expect(onPointerChange.mock.lastCall?.[0]).not.to.equal(null));

      await user.pointer({ target: document.body, coords: { clientX: 0, clientY: 0 } });
      setProps({ disableAxisListener: true, showTooltip: true });
      await user.pointer({ target: svg, coords: { ...center, clientX: center.clientX + 10 } });

      expect(onPointerChange.mock.lastCall?.[0]).to.equal(null);
    });

    it('should show the axis tooltip with showTooltip', async () => {
      const { user, container } = render(
        <SparkLineChart data={data} width={100} height={100} showTooltip />,
      );
      const svg = container.querySelector('svg')!;

      await user.pointer({ target: svg, coords: getCenter(svg) });

      await waitFor(() =>
        expect(document.querySelector(`.${chartsTooltipClasses.valueCell}`)?.textContent).to.equal(
          '2',
        ),
      );
    });

    it('should show the axis tooltip with showTooltip when the axis highlight is disabled', async () => {
      const { user, container } = render(
        <SparkLineChart
          data={data}
          width={100}
          height={100}
          showTooltip
          axisHighlight={{ x: 'none', y: 'none' }}
        />,
      );
      const svg = container.querySelector('svg')!;

      await user.pointer({ target: svg, coords: getCenter(svg) });

      await waitFor(() =>
        expect(document.querySelector(`.${chartsTooltipClasses.valueCell}`)?.textContent).to.equal(
          '2',
        ),
      );
    });

    it('should let axisHighlight override the default bar highlight', async () => {
      const { user, container, setProps } = render(
        <SparkLineChart plotType="bar" data={data} width={100} height={100} showHighlight />,
      );
      const svg = container.querySelector('svg')!;
      const highlights = svg.getElementsByClassName(chartsAxisHighlightClasses.root);

      await user.pointer({ target: svg, coords: getCenter(svg) });
      await waitFor(() => expect(highlights).to.have.length(1));

      setProps({ axisHighlight: { x: 'none' } });

      expect(highlights).to.have.length(0);
    });

    it('should show the line highlight with showHighlight', async () => {
      const { user, container } = render(
        <SparkLineChart data={data} width={100} height={100} showHighlight />,
      );
      const svg = container.querySelector('svg')!;

      await user.pointer({ target: svg, coords: getCenter(svg) });

      await waitFor(() =>
        expect(container.querySelectorAll(`.${lineClasses.highlight}`)).to.have.length(1),
      );
    });
  });

  it('should show the focus indicator on the focused bar with plotType="bar"', async () => {
    const { user, container } = render(
      <SparkLineChart plotType="bar" data={data} width={100} height={100} />,
    );
    const focusIndicatorSelector = 'rect[fill="none"][stroke-width="2"]';

    expect(container.querySelector(focusIndicatorSelector)).to.equal(null);

    await user.keyboard('{Tab}');
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{ArrowRight}');

    const bar = container.querySelectorAll(`.${barClasses.element}`)[1];
    const focusIndicator = container.querySelector(focusIndicatorSelector)!;

    expect(Number(focusIndicator.getAttribute('x'))).to.be.closeTo(
      Number(bar.getAttribute('x')) - 3,
      0.01,
    );
    expect(Number(focusIndicator.getAttribute('width'))).to.be.closeTo(
      Number(bar.getAttribute('width')) + 6,
      0.01,
    );
  });

  it('should pass container props to the data provider', async () => {
    const onSkipAnimationChange = vi.fn();
    render(
      <SparkLineChart data={data} width={100} height={100} skipAnimation>
        <SkipAnimationListener onChange={onSkipAnimationChange} />
      </SparkLineChart>,
    );

    await waitFor(() => expect(onSkipAnimationChange.mock.lastCall?.[0]).to.equal(true));
  });

  describe.skipIf(isJSDOM)('onHighlightedAxisChange', () => {
    it('should forward onHighlightedAxisChange to the data provider', async () => {
      const onHighlightedAxisChange = vi.fn();
      const { user, container } = render(
        <SparkLineChart
          data={data}
          width={100}
          height={100}
          onHighlightedAxisChange={onHighlightedAxisChange}
        />,
      );
      const svg = container.querySelector('svg')!;

      await user.pointer({ target: svg, coords: getCenter(svg) });

      await waitFor(() => expect(onHighlightedAxisChange.mock.calls.length).to.be.greaterThan(0));

      expect(onHighlightedAxisChange.mock.calls[0][0]).to.deep.include({
        axisId: DEFAULT_X_AXIS_KEY,
        dataIndex: 2,
      });
    });
  });
});
