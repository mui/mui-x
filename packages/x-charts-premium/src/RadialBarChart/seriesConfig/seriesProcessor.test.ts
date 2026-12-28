import { describe, it, expect } from 'vitest';
import radialBarProcessor from './seriesProcessor';

describe('RadialBarChart - seriesProcessor', () => {
  describe('dataset ownership', () => {
    const getTops = (stackedData: readonly (readonly [number, number])[]) =>
      stackedData.map((point) => point[1]);

    it('should support a frozen dataset', () => {
      const dataset = Object.freeze([Object.freeze({ k: 1 }), Object.freeze({ k: 2 })]);
      const { series } = radialBarProcessor(
        {
          seriesOrder: ['getter', 'data'],
          series: {
            getter: {
              type: 'radialBar',
              id: 'getter',
              color: 'red',
              valueGetter: (item) => (item.k as number) * 10,
            },
            data: { type: 'radialBar', id: 'data', color: 'blue', data: [3, 4, 5] },
          },
        },
        dataset,
      );

      expect(getTops(series.getter.stackedData)).to.deep.equal([10, 20, 0]);
      expect(getTops(series.data.stackedData)).to.deep.equal([3, 4, 5]);
      expect(dataset).to.deep.equal([{ k: 1 }, { k: 2 }]);
    });

    it('should support a series id equal to a dataset key', () => {
      const dataset = [{ sales: 1000 }, { sales: 3000 }];
      const { series } = radialBarProcessor(
        {
          seriesOrder: ['sales', 'raw'],
          series: {
            sales: {
              type: 'radialBar',
              id: 'sales',
              color: 'red',
              valueGetter: (item) => (item.sales as number) / 1000,
            },
            raw: { type: 'radialBar', id: 'raw', color: 'blue', dataKey: 'sales' },
          },
        },
        dataset,
      );

      expect(series.sales.data).to.deep.equal([1, 3]);
      expect(getTops(series.sales.stackedData)).to.deep.equal([1, 3]);
      expect(series.raw.data).to.deep.equal([1000, 3000]);
      expect(getTops(series.raw.stackedData)).to.deep.equal([1000, 3000]);
      expect(dataset).to.deep.equal([{ sales: 1000 }, { sales: 3000 }]);
    });
  });
});
