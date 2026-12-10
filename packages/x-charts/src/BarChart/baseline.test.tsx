import { createRenderer } from '@mui/internal-test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { clearWarningsCache } from '@mui/x-internals/warning';
import { BarChart, barClasses } from '@mui/x-charts/BarChart';
import type { BarChartProps, BarProps } from '@mui/x-charts/BarChart';
import { isJSDOM } from 'test/utils/skipIf';
import { getCenter } from 'test/utils/charts/getCenter';
import { getBarExtent } from '../internals/createGetBarDimensions';

const config = {
  margin: 0,
  xAxis: [{ data: ['A', 'B'], position: 'none' }],
  yAxis: [{ min: 0, max: 10, position: 'none' }],
  width: 100,
  height: 100,
  skipAnimation: true,
  hideLegend: true,
} as const;

const OFFSET_WARNING =
  'MUI X Charts: The `baseline` of the bar series in the stack "a" is ignored because the stack does not use the \'diverging\' stack offset.';

/** Bounds of a clip path made of `M`, `h`, `v` and `a` commands with relative endpoints. */
function getClipPathBounds(d: string) {
  let x = 0;
  let y = 0;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [, command, rawArgs] of d.matchAll(/([MhvaZ])([^MhvaZ]*)/g)) {
    const args = rawArgs
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (command === 'M') {
      [x, y] = args;
    } else if (command === 'h') {
      x += args[0];
    } else if (command === 'v') {
      y += args[0];
    } else if (command === 'a') {
      x += args[5];
      y += args[6];
    }
    xs.push(x);
    ys.push(y);
  }
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

describe('BarChart - baseline', () => {
  const { render } = createRenderer();

  beforeEach(() => {
    clearWarningsCache();
  });

  function getBars(props: Partial<BarChartProps> & Pick<BarChartProps, 'series'>) {
    const { container } = render(<BarChart {...config} {...props} />);

    return Array.from(container.querySelectorAll(`.${barClasses.element}`), (bar) => ({
      x: Number(bar.getAttribute('x')),
      y: Number(bar.getAttribute('y')),
      width: Number(bar.getAttribute('width')),
      height: Number(bar.getAttribute('height')),
    }));
  }

  function getBarsAndClipBounds(props: Partial<BarChartProps> & Pick<BarChartProps, 'series'>) {
    const { container } = render(<BarChart {...config} borderRadius={4} {...props} />);
    const bars = Array.from(container.querySelectorAll(`.${barClasses.element}`), (bar) => ({
      left: Number(bar.getAttribute('x')),
      top: Number(bar.getAttribute('y')),
      right: Number(bar.getAttribute('x')) + Number(bar.getAttribute('width')),
      bottom: Number(bar.getAttribute('y')) + Number(bar.getAttribute('height')),
    }));
    const clips = Array.from(container.querySelectorAll('clipPath path'), (path) =>
      getClipPathBounds(path.getAttribute('d') ?? ''),
    );
    return { bars, clips };
  }

  it('should treat values missing from a shorter series as null', () => {
    expect(getBarExtent([0, 0], undefined, 50, undefined, false)).to.deep.equal([50, 50]);
  });

  it('should start bars from 0 by default', () => {
    const [bar] = getBars({ series: [{ data: [4, 6] }] });

    expect(bar).to.include({ y: 60, height: 40 });
  });

  it('should start bars from a number baseline', () => {
    const [above, below] = getBars({ series: [{ data: [4, 1], baseline: 2 }] });

    expect(above).to.include({ y: 60, height: 20 });
    expect(below).to.include({ y: 80, height: 10 });
  });

  it('should start bars from the axis min with `baseline: "min"`', () => {
    const [bar] = getBars({
      series: [{ data: [4, 6], baseline: 'min' }],
      yAxis: [{ min: 2, max: 10, position: 'none' }],
    });

    expect(bar).to.include({ y: 75, height: 25 });
  });

  it('should start bars from the axis max with `baseline: "max"`', () => {
    const [bar] = getBars({ series: [{ data: [4, 6], baseline: 'max' }] });

    expect(bar).to.include({ y: 0, height: 60 });
  });

  it('should render valid bars on a log scale with `baseline: "min"`', () => {
    const bars = getBars({
      series: [{ data: [10, 100], baseline: 'min' }],
      yAxis: [{ scaleType: 'log', min: 1, max: 100, position: 'none' }],
    });

    expect(bars).to.have.length(2);
    expect(bars[0]).to.include({ y: 50, height: 50 });
    expect(bars[1]).to.include({ y: 0, height: 100 });
  });

  it('should start only the bottom of a stack from the baseline', () => {
    const [bottom, , top] = getBars({
      series: [
        { data: [2, 2], stack: 'a', baseline: 1 },
        { data: [3, 3], stack: 'a', baseline: 1 },
      ],
    });

    expect(bottom).to.include({ y: 80, height: 10 });
    expect(top).to.include({ y: 50, height: 30 });
  });

  it('should support the horizontal layout', () => {
    const [bar] = getBars({
      series: [{ data: [4, 6], baseline: 2, layout: 'horizontal' }],
      xAxis: [{ min: 0, max: 10, position: 'none' }],
      yAxis: [{ data: ['A', 'B'], position: 'none' }],
    });

    expect(bar).to.include({ x: 20, width: 20 });
  });

  it('should draw a zero value from the baseline to 0', () => {
    const [, zero] = getBars({ series: [{ data: [1, 0], baseline: 2 }] });

    expect(zero).to.include({ y: 80, height: 20 });
  });

  it('should keep 0 in the domain with `baseline: "min"` on a linear axis', () => {
    const [, five] = getBars({
      series: [{ data: [0, 5, 10], baseline: 'min' }],
      xAxis: [{ data: ['A', 'B', 'C'], position: 'none' }],
      yAxis: [{ position: 'none' }],
    });

    expect(five).to.include({ y: 50, height: 50 });
  });

  it('should warn when bars start from 0 on a log scale', () => {
    expect(() =>
      getBars({
        series: [{ data: [10, 100] }],
        yAxis: [{ scaleType: 'log', position: 'none' }],
      }),
    ).toWarnDev(
      'uses a log scale, but the bar series of id "auto-generated-id-0" starts its bars from 0.',
    );
  });

  it('should skip zero values on a log scale with `baseline: "min"`', () => {
    const bars = getBars({
      series: [{ data: [0, 10, 100], baseline: 'min' }],
      xAxis: [{ data: ['A', 'B', 'C'], position: 'none' }],
      yAxis: [{ scaleType: 'log', min: 1, max: 100, position: 'none' }],
    });

    expect(bars).to.have.length(2);
    expect(bars[0]).to.include({ y: 50, height: 50 });
  });

  it('should grow `minBarSize` away from the baseline', () => {
    const [bar] = getBars({
      series: [{ data: [3.9], baseline: 4, layout: 'horizontal', minBarSize: 10 }],
      xAxis: [{ min: 0, max: 10, position: 'none' }],
      yAxis: [{ data: ['A'], position: 'none' }],
    });

    expect(bar).to.include({ x: 30, width: 10 });
  });

  it('should round the corners away from the baseline', () => {
    const { container } = render(
      <BarChart {...config} series={[{ data: [1, 6], baseline: 4 }]} borderRadius={4} />,
    );

    const paths = Array.from(container.querySelectorAll('clipPath path'), (path) =>
      path.getAttribute('d'),
    );
    expect(paths).to.deep.equal([
      'M5,60 v26 a4,4 0 0 0 4,4 h32 a4,4 0 0 0 4,-4 v-26 Z',
      'M55,60 v-16 a4,4 0 0 1 4,-4 h32 a4,4 0 0 1 4,4 v16 Z',
    ]);
  });

  describe('stacking', () => {
    // On a 0..10 axis of 100px, y = 100 - 10 * value.
    const cutStack = (baseline?: number) => [
      { id: 's1', data: [5, 1.8], stack: 'a', baseline },
      { id: 's2', data: [2, 3], stack: 'a' },
    ];

    it('should cut a positive stack at the baseline', () => {
      const bars = getBars({ series: cutStack(2) });

      // A: s1 2..5, s2 5..7. B: s1 (0..1.8) is hidden, s2 is cut to 2..4.8.
      expect(bars).to.have.length(3);
      expect(bars[0]).to.include({ y: 50, height: 30 });
      expect(bars[1]).to.include({ y: 30, height: 20 });
      expect(bars[2]).to.include({ y: 52, height: 28 });
    });

    it('should cut a negative stack at a negative baseline', () => {
      const bars = getBars({
        series: [
          { data: [-5, -1.8], stack: 'a', baseline: -2 },
          { data: [-2, -3], stack: 'a' },
        ],
        yAxis: [{ min: -10, max: 0, position: 'none' }],
      });

      expect(bars).to.have.length(3);
      expect(bars[0]).to.include({ y: 20, height: 30 });
      expect(bars[1]).to.include({ y: 50, height: 20 });
      expect(bars[2]).to.include({ y: 20, height: 28 });
    });

    it('should cut a horizontal stack at the baseline', () => {
      const bars = getBars({
        series: cutStack(2).map((item) => ({ ...item, layout: 'horizontal' as const })),
        xAxis: [{ min: 0, max: 10, position: 'none' }],
        yAxis: [{ data: ['A', 'B'], position: 'none' }],
      });

      expect(bars).to.have.length(3);
      expect(bars[0]).to.include({ x: 20, width: 30 });
      expect(bars[1]).to.include({ x: 50, width: 20 });
      expect(bars[2]).to.include({ x: 20, width: 28 });
    });

    it('should hide the bars and labels between 0 and the baseline', () => {
      const { container } = render(
        <BarChart
          {...config}
          series={cutStack(2).map((item) => ({ ...item, barLabel: 'value' as const }))}
        />,
      );

      expect(container.querySelectorAll(`.${barClasses.element}`)).to.have.length(3);
      expect(
        Array.from(
          container.querySelectorAll(`.${barClasses.label}`),
          (label) => label.textContent,
        ),
      ).to.deep.equal(['5', '2', '3']);
    });

    it('should place labels on the visible part of a cut bar', () => {
      const { container } = render(
        <BarChart
          {...config}
          series={[
            { data: [5], stack: 'a', baseline: 2, barLabel: 'value', barLabelPlacement: 'center' },
            { data: [3], stack: 'a', barLabel: 'value', barLabelPlacement: 'outside' },
          ]}
          xAxis={[{ data: ['A'], position: 'none' }]}
        />,
      );

      const labels = Array.from(container.querySelectorAll(`.${barClasses.label}`), (label) => ({
        y: Number(label.getAttribute('y')),
        dominantBaseline: label.getAttribute('dominant-baseline'),
      }));
      // Centered in 2..5 (y 50..80), and above the top of 5..8 (y 20).
      expect(labels).to.deep.equal([
        { y: 65, dominantBaseline: 'central' },
        { y: 16, dominantBaseline: 'auto' },
      ]);
    });

    it.each([
      { name: 'a positive', baseline: 1, side: 'negative' },
      { name: 'a negative', baseline: -1, side: 'positive' },
    ] as const)(
      'should leave the other side of a mixed-sign stack untouched with $name baseline',
      ({ baseline, side }) => {
        const series = (withBaseline: boolean) => [
          { data: [4, -2], stack: 'a', baseline: withBaseline ? baseline : undefined },
          { data: [-3, 3], stack: 'a' },
          { data: [2, -6], stack: 'a' },
        ];
        const props = { yAxis: [{ min: -10, max: 10, position: 'none' as const }] };
        // On a -10..10 axis of 100px, 0 is at y = 50 and y = 50 - 5 * value.
        const onSide = (bar: ReturnType<typeof getBars>[number]) =>
          side === 'negative' ? bar.y >= 50 : bar.y + bar.height <= 50;

        const expected = getBars({ ...props, series: series(false) });
        const bars = getBars({ ...props, series: series(true) });

        expect(bars.filter(onSide)).to.deep.equal(expected.filter(onSide));
        const cutSide = bars.filter((bar) => !onSide(bar));
        expect(cutSide.length).to.be.greaterThan(0);
        // The cut side starts at the baseline (y = 45 for 1, y = 55 for -1) and never crosses it.
        const starts = cutSide.map((bar) => (baseline > 0 ? bar.y + bar.height : bar.y));
        expect(starts).to.include(50 - 5 * baseline);
        starts.forEach((start) => {
          expect(baseline > 0 ? start <= 45 : start >= 55).to.equal(true);
        });
      },
    );

    it.each([
      {
        name: "'min' on a linear mixed-sign stack",
        baseline: 'min',
        data: [
          [4, -2, 3],
          [-3, 3, -1],
          [2, -6, -2],
        ],
      },
      {
        name: "'max' on a positive stack",
        baseline: 'max',
        data: [
          [2, 4],
          [3, 1],
        ],
      },
    ] as const)('should render like no baseline with $name', ({ baseline, data }) => {
      const series = (withBaseline: boolean) =>
        data.map((values) => ({
          data: values,
          stack: 'a',
          baseline: withBaseline ? baseline : undefined,
        }));
      const props = {
        xAxis: [{ data: ['A', 'B', 'C'], position: 'none' as const }],
        yAxis: [{ position: 'none' as const }],
      };

      expect(getBars({ ...props, series: series(true) })).to.deep.equal(
        getBars({ ...props, series: series(false) }),
      );
    });

    it('should start a log-scale stack from the axis min and cut values below it', () => {
      const bars = getBars({
        series: [
          { data: [10, 0.5], stack: 'a', baseline: 'min' },
          { data: [90, 99.5], stack: 'a' },
        ],
        yAxis: [{ scaleType: 'log', min: 1, max: 100, position: 'none' }],
      });

      // A: 1..10 and 10..100. B: 0..0.5 is below the axis min, so hidden; 0.5..100 is cut to 1..100.
      expect(bars).to.have.length(3);
      expect(bars[0]).to.include({ y: 50, height: 50 });
      expect(bars[1]).to.include({ y: 0, height: 50 });
      expect(bars[2]).to.include({ y: 0, height: 100 });
    });

    it('should keep the clip path on the visible part of cut stacks', () => {
      [
        { series: cutStack(2) },
        {
          series: [
            { data: [5], stack: 'a', baseline: 2 },
            { data: [-3], stack: 'a' },
          ],
          yAxis: [{ min: -10, max: 10, position: 'none' as const }],
        },
        {
          series: [
            { data: [-5], stack: 'a', baseline: -2 },
            { data: [-3], stack: 'a' },
          ],
          yAxis: [{ min: -10, max: 0, position: 'none' as const }],
        },
        {
          series: cutStack(2).map((item) => ({ ...item, layout: 'horizontal' as const })),
          xAxis: [{ min: 0, max: 10, position: 'none' as const }],
          yAxis: [{ data: ['A', 'B'], position: 'none' as const }],
        },
      ].forEach((props) => {
        const { bars, clips } = getBarsAndClipBounds({
          ...props,
          xAxis: props.xAxis ?? [{ data: ['A', 'B'], position: 'none' as const }],
        });
        clips.forEach((clip) => {
          const covered = bars.filter(
            (bar) =>
              bar.left >= clip.left &&
              bar.right <= clip.right &&
              bar.top >= clip.top &&
              bar.bottom <= clip.bottom,
          );
          expect(covered.length).to.be.greaterThan(0);
        });
        expect(clips.length).to.be.greaterThan(0);
        bars.forEach((bar) => {
          expect(
            clips.some(
              (clip) =>
                clip.left <= bar.left &&
                clip.right >= bar.right &&
                clip.top <= bar.top &&
                clip.bottom >= bar.bottom,
            ),
          ).to.equal(true);
        });
      });
    });

    it.each([
      { stackOffset: 'silhouette', data: [[2], [2]] },
      { stackOffset: 'wiggle', data: [[2], [2]] },
      { stackOffset: 'none', data: [[3], [-3], [2]] },
    ] as const)(
      'should ignore the baseline with the $stackOffset stack offset',
      ({ stackOffset, data }) => {
        const series = (baseline?: number) =>
          data.map((values) => ({ data: values, stack: 'a', stackOffset, baseline }));
        const props = {
          xAxis: [{ data: ['A'], position: 'none' as const }],
          yAxis: [{ min: -10, max: 10, position: 'none' as const }],
        };

        const expected = getBars({ ...props, series: series() });
        let bars: ReturnType<typeof getBars> = [];
        expect(() => {
          bars = getBars({ ...props, series: series(1) });
        }).toWarnDev(OFFSET_WARNING);

        expect(bars).to.deep.equal(expected);
      },
    );

    it('should share the baseline across the series of a stack', () => {
      const bars = getBars({
        series: [
          { data: [null, 10], stack: 'a', baseline: 'min' },
          { data: [100, 100], stack: 'a' },
        ],
        yAxis: [{ scaleType: 'log', min: 1, max: 1000, position: 'none' }],
      });

      expect(bars.map((bar) => bar.y + bar.height)).to.deep.equal([100, 100, 67]);
    });

    it('should warn when the series of a stack have different baselines', () => {
      expect(() =>
        getBars({
          series: [
            { data: [2, 2], stack: 'a', baseline: 1 },
            { data: [3, 3], stack: 'a', baseline: 2 },
          ],
        }),
      ).toWarnDev(
        'MUI X Charts: The bar series of the stack "a" have different `baseline` values.',
      );
    });

    // can't do Pointer event with JSDom https://github.com/jsdom/jsdom/issues/2527
    it.skipIf(isJSDOM)('should not hit-test hidden bars', async () => {
      const onItemClick = vi.fn();
      const { user, container } = render(
        <BarChart {...config} series={cutStack(2)} onItemClick={onItemClick} />,
      );

      const svg = container.querySelector('svg');
      const visibleB = container.querySelectorAll(`.${barClasses.element}`)[2];
      const svgBox = svg?.getBoundingClientRect() ?? new DOMRect();
      const barBox = visibleB.getBoundingClientRect();
      // Where s1 at B (0..1.8) would be, at value 1.
      await user.pointer([
        {
          keys: '[MouseLeft]',
          target: svg ?? container,
          coords: { clientX: barBox.left + barBox.width / 2, clientY: svgBox.top + 90 },
        },
      ]);
      expect(onItemClick.mock.calls).to.have.length(0);

      await user.pointer([{ keys: '[MouseLeft]', target: visibleB, coords: getCenter(visibleB) }]);
      expect(onItemClick.mock.lastCall?.[1]).to.deep.equal({
        type: 'bar',
        seriesId: 's2',
        dataIndex: 1,
      });
    });
  });

  describe('origin', () => {
    const mixedStack = (baseline?: number | 'min' | 'max') => [
      { data: [4, -2], stack: 'a', baseline, barLabel: 'value' as const },
      { data: [-3, 3], stack: 'a', barLabel: 'value' as const },
      { data: [2, -6], stack: 'a', barLabel: 'value' as const },
    ];
    const positiveStack = (baseline?: number | 'min' | 'max') => [
      { data: [2, 4], stack: 'a', baseline, barLabel: 'value' as const },
      { data: [3, 1], stack: 'a', barLabel: 'value' as const },
    ];

    function getLabels(props: Partial<BarChartProps> & Pick<BarChartProps, 'series'>) {
      const { container } = render(<BarChart {...config} {...props} />);
      return Array.from(container.querySelectorAll(`.${barClasses.label}`), (label) => ({
        text: label.textContent,
        x: label.getAttribute('x'),
        y: label.getAttribute('y'),
        dominantBaseline: label.getAttribute('dominant-baseline'),
        textAnchor: label.getAttribute('text-anchor'),
      }));
    }

    it.each([
      {
        name: "'min' on a mixed-sign stack",
        layout: 'vertical',
        baseline: 'min',
        series: mixedStack,
      },
      {
        name: "'min' on a horizontal mixed-sign stack",
        layout: 'horizontal',
        baseline: 'min',
        series: mixedStack,
      },
      {
        name: "'max' on a positive stack",
        layout: 'vertical',
        baseline: 'max',
        series: positiveStack,
      },
    ] as const)('should place outside labels as without baseline with $name', (testCase) => {
      const axes =
        testCase.layout === 'vertical'
          ? { yAxis: [{ position: 'none' as const }] }
          : {
              xAxis: [{ position: 'none' as const }],
              yAxis: [{ data: ['A', 'B'], position: 'none' as const }],
            };
      const series = (withBaseline: boolean) =>
        testCase.series(withBaseline ? testCase.baseline : undefined).map((item) => ({
          ...item,
          layout: testCase.layout,
          barLabelPlacement: 'outside' as const,
        }));

      const expected = getLabels({ ...axes, series: series(false) });
      const labels = getLabels({ ...axes, series: series(true) });

      expect(labels).to.have.length(expected.length);
      expect(labels).to.deep.equal(expected);
    });

    it('should place outside labels of the uncut side as without baseline', () => {
      const props = {
        yAxis: [{ min: -10, max: 10, position: 'none' as const }],
      };
      const outside = (baseline?: number) =>
        mixedStack(baseline).map((item) => ({ ...item, barLabelPlacement: 'outside' as const }));
      const negative = (labels: ReturnType<typeof getLabels>) =>
        labels.filter((label) => Number(label.text) < 0);

      expect(negative(getLabels({ ...props, series: outside(1) }))).to.deep.equal(
        negative(getLabels({ ...props, series: outside() })),
      );
    });

    it('should animate bars from the baseline on the cut side and from 0 on the other', () => {
      const origins: { value: number | null; yOrigin: number }[] = [];
      function OriginSpy(props: BarProps) {
        origins.push({ value: props.y, yOrigin: props.yOrigin });
        return null;
      }
      render(
        <BarChart
          {...config}
          yAxis={[{ min: -10, max: 10, position: 'none' }]}
          series={mixedStack(1)}
          slots={{ bar: OriginSpy }}
        />,
      );

      // y = 50 - 5 * value: 0 is at 50, the baseline 1 at 45.
      expect(origins.length).to.be.greaterThan(0);
      origins.forEach(({ value, yOrigin }) => {
        expect(yOrigin).to.equal((value ?? 0) < 50 ? 45 : 50);
      });
    });

    // JSDOM has no `matchMedia`, so charts skip animations there.
    it.skipIf(isJSDOM)('should reveal svg-batch bars from their own origin', () => {
      const { container } = render(
        <BarChart
          {...config}
          skipAnimation={false}
          renderer="svg-batch"
          yAxis={[{ min: -10, max: 10, position: 'none' }]}
          series={[{ data: [5, -3], stack: 'a', baseline: 2 }]}
        />,
      );

      const groups = Array.from(
        container.querySelectorAll('g[data-series][clip-path]'),
        (group) => {
          const clipId = (group.getAttribute('clip-path') ?? '').slice('url(#'.length, -1);
          const reveal = container.querySelectorAll(`[id="${clipId}"] rect[data-orientation]`);
          return {
            origin: Number(reveal[1]?.getAttribute('y')),
            bars: group.querySelectorAll('path').length,
          };
        },
      );

      // The positive bar starts at the baseline 2 (y = 40), the negative one at 0 (y = 50).
      expect(groups.sort((a, b) => a.origin - b.origin)).to.deep.equal([
        { origin: 40, bars: 1 },
        { origin: 50, bars: 1 },
      ]);
    });

    it('should start a log-scale stack and its labels from the axis min', () => {
      const labels = getLabels({
        series: [
          {
            data: [10],
            stack: 'a',
            baseline: 'min',
            barLabel: 'value',
            barLabelPlacement: 'outside',
          },
          { data: [90], stack: 'a', barLabel: 'value', barLabelPlacement: 'outside' },
        ],
        xAxis: [{ data: ['A'], position: 'none' }],
        yAxis: [{ scaleType: 'log', min: 1, max: 100, position: 'none' }],
      });

      expect(labels.map((label) => label.dominantBaseline)).to.deep.equal(['auto', 'auto']);
    });
  });

  // can't do Pointer event with JSDom https://github.com/jsdom/jsdom/issues/2527
  it.skipIf(isJSDOM)('should hit-test the bar between the baseline and the value', async () => {
    const onItemClick = vi.fn();
    const { user, container } = render(
      <BarChart
        {...config}
        series={[{ id: 's1', data: [1, 6], baseline: 4 }]}
        onItemClick={onItemClick}
      />,
    );

    const bar = container.querySelectorAll(`.${barClasses.element}`)[0];
    await user.pointer([{ keys: '[MouseLeft]', target: bar, coords: getCenter(bar) }]);

    expect(onItemClick.mock.lastCall?.[1]).to.deep.equal({
      type: 'bar',
      seriesId: 's1',
      dataIndex: 0,
    });
  });
});
