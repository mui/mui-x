import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils/createRenderer';
import { BarChart } from '@mui/x-charts/BarChart';
import type { BarChartProps } from '@mui/x-charts/BarChart';
import { useYAxis } from '@mui/x-charts/hooks';
import { describe, it, expect } from 'vitest';

describe('<BarChart /> - value domain', () => {
  const { render } = createRenderer();

  function getYAxisDomain(props: Partial<BarChartProps> & Pick<BarChartProps, 'series'>) {
    const yAxisDomainRef: { current: any[] } = { current: [] };

    function DomainSpy() {
      const yAxis = useYAxis();
      React.useEffect(() => {
        yAxisDomainRef.current = yAxis.scale.domain();
      });
      return null;
    }

    render(
      <BarChart
        xAxis={[{ data: ['A', 'B'] }]}
        width={500}
        height={300}
        {...props}
        series={props.series}
      >
        <DomainSpy />
      </BarChart>,
    );

    return yAxisDomainRef;
  }

  it('should include 0 in the domain by default', () => {
    const yAxisDomainRef = getYAxisDomain({ series: [{ data: [100, 200] }] });

    expect(yAxisDomainRef.current).to.deep.equal([0, 200]);
  });

  describe('min/max constraints', () => {
    it('should respect the `min` constraint', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [100, 200] }],
        yAxis: [{ min: -100 }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([-100, 200]);
    });

    it('should respect the `max` constraint', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [100, 200] }],
        yAxis: [{ max: 300 }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([0, 300]);
    });

    it('should respect both `min` and `max` constraints', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [100, 200] }],
        yAxis: [{ min: -100, max: 300 }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([-100, 300]);
    });

    it('should allow `max` in the data extrema', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [100, 200] }],
        yAxis: [{ max: 150 }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([0, 150]);
    });

    it('should allow `min` in the data extrema', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [100, 200] }],
        yAxis: [{ min: 50 }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([50, 200]);
    });
  });

  describe('baseline', () => {
    it('should include a number `baseline` instead of 0', () => {
      const yAxisDomainRef = getYAxisDomain({ series: [{ data: [100, 200], baseline: 50 }] });

      expect(yAxisDomainRef.current).to.deep.equal([50, 200]);
    });

    it("should not include 0 with `baseline: 'min'`", () => {
      const yAxisDomainRef = getYAxisDomain({ series: [{ data: [120, 200], baseline: 'min' }] });

      expect(yAxisDomainRef.current).to.deep.equal([120, 200]);
    });

    it("should compute a valid log domain with `baseline: 'min'`", () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [0.0123, 1500, null], baseline: 'min' }],
        xAxis: [{ data: ['A', 'B', 'C'] }],
        yAxis: [{ scaleType: 'log' }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([0.01, 10000]);
    });

    it('should ignore values missing from a shorter series', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [
          { data: [100, 200, 300], baseline: 50 },
          { data: [100, 200], baseline: 50 },
        ],
        xAxis: [{ data: ['A', 'B', 'C'] }],
        yAxis: [{ domainLimit: 'strict' }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([50, 300]);
    });

    it("should keep zero values in the domain with `baseline: 'min'`", () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [0, 5, 10], baseline: 'min' }],
        xAxis: [{ data: ['A', 'B', 'C'] }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([0, 10]);
    });

    it('should leave zero values out of a log domain', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [0, 12, 1500], baseline: 'min' }],
        xAxis: [{ data: ['A', 'B', 'C'] }],
        yAxis: [{ scaleType: 'log' }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([10, 10000]);
    });

    it('should include a number baseline instead of 0 for a cut stack', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [
          { data: [5, 1.8], stack: 'a', baseline: 2 },
          { data: [2, 3], stack: 'a' },
        ],
      });

      expect(yAxisDomainRef.current).to.deep.equal([2, 7]);
    });

    it('should include the baseline of a stack on the other side of 0', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [
          { data: [-5, -1.8], stack: 'a', baseline: 2 },
          { data: [-2, -3], stack: 'a' },
        ],
        yAxis: [{ domainLimit: 'strict' }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([-7, 2]);
    });

    it('should keep 0 in the domain when the baseline hides every bar', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [
          { data: [0, 0, 0], stack: 'a', baseline: 5 },
          { data: [1, 2, 3], stack: 'a' },
        ],
        xAxis: [{ data: ['A', 'B', 'C'] }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([0, 5]);
    });

    it('should share the baseline across the series of a stack', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [
          { data: [null, 12], stack: 'a', baseline: 'min' },
          { data: [100, 100], stack: 'a' },
        ],
        yAxis: [{ scaleType: 'log' }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([10, 1000]);
    });
  });

  describe('domainLimit', () => {
    it("should round the domain to nice values with `domainLimit: 'nice'`", () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [33, 187] }],
        yAxis: [{ domainLimit: 'nice' }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([0, 200]);
    });

    it("should keep the exact data extrema with `domainLimit: 'strict'`", () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [33, 187] }],
        yAxis: [{ domainLimit: 'strict' }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([0, 187]);
    });

    it('should use the custom bounds returned by a `domainLimit` function', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [100, 200] }],
        yAxis: [{ domainLimit: (min, max) => ({ min: Number(min) - 10, max: Number(max) + 10 }) }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([-10, 210]);
    });

    it('should let `min`/`max` take precedence over `domainLimit`', () => {
      const yAxisDomainRef = getYAxisDomain({
        series: [{ data: [33, 187] }],
        yAxis: [{ domainLimit: 'nice', min: 0, max: 187 }],
      });

      expect(yAxisDomainRef.current).to.deep.equal([0, 187]);
    });
  });
});
