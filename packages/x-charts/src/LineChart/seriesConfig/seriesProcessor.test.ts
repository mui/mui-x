import { describe, it, expect } from 'vitest';
import lineProcessor from './seriesProcessor';
import type { SeriesProcessorParams } from '../../internals/plugins/corePlugins/useChartSeriesConfig';

const seriesOrder = ['id1'];
const seriesDataset: SeriesProcessorParams<'line'>['series'] = {
  id1: {
    // useless info
    type: 'line',
    id: 'id1',
    color: 'red',
    // useful info
    dataKey: 'k',
  },
};

const seriesWithValueGetter: SeriesProcessorParams<'line'>['series'] = {
  id1: {
    type: 'line',
    id: 'id1',
    color: 'red',
    valueGetter: (item) => parseFloat(item.k as string),
  },
};

const dataSet = [{ k: 1 }, { k: 2 }, { k: 3 }];

describe('LineChart - formatter', () => {
  describe('data from dataset', () => {
    it('should get data from the dataset', () => {
      const { series } = lineProcessor({ seriesOrder, series: seriesDataset }, dataSet);
      expect(series.id1.data).to.deep.equal([1, 2, 3]);
    });

    it('should support missing values', () => {
      const { series } = lineProcessor({ seriesOrder, series: seriesDataset }, [
        { k: 1 },
        { k: null },
        { k: 2 },
      ]);
      expect(series.id1.data).to.deep.equal([1, null, 2]);
    });
  });

  describe('data from valueGetter', () => {
    it('should get data using valueGetter', () => {
      const { series } = lineProcessor({ seriesOrder, series: seriesWithValueGetter }, [
        { k: '1.5' },
        { k: '2.5' },
        { k: '3.5' },
      ]);
      expect(series.id1.data).to.deep.equal([1.5, 2.5, 3.5]);
    });

    it('should support returning null from valueGetter', () => {
      const seriesWithNullGetter: SeriesProcessorParams<'line'>['series'] = {
        id1: {
          type: 'line',
          id: 'id1',
          color: 'red',
          valueGetter: (item) => (item.k === 'missing' ? null : parseFloat(item.k as string)),
        },
      };
      const { series } = lineProcessor({ seriesOrder, series: seriesWithNullGetter }, [
        { k: '1' },
        { k: 'missing' },
        { k: '3' },
      ]);
      expect(series.id1.data).to.deep.equal([1, null, 3]);
    });
  });

  describe('dataset ownership', () => {
    const getTops = (stackedData: readonly (readonly [number, number])[]) =>
      stackedData.map((point) => point[1]);

    it('should support a frozen dataset', () => {
      const dataset = Object.freeze([Object.freeze({ k: 1 }), Object.freeze({ k: 2 })]);
      const { series } = lineProcessor(
        {
          seriesOrder: ['getter', 'data'],
          series: {
            getter: {
              type: 'line',
              id: 'getter',
              color: 'red',
              valueGetter: (item) => (item.k as number) * 10,
            },
            data: { type: 'line', id: 'data', color: 'blue', data: [3, 4, 5] },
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
      const { series } = lineProcessor(
        {
          seriesOrder: ['sales', 'raw'],
          series: {
            sales: {
              type: 'line',
              id: 'sales',
              color: 'red',
              valueGetter: (item) => (item.sales as number) / 1000,
            },
            raw: { type: 'line', id: 'raw', color: 'blue', dataKey: 'sales' },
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
