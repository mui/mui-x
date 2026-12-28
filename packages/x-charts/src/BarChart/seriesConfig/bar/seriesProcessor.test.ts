import { describe, it, expect } from 'vitest';
import barProcessor from './seriesProcessor';
import type { SeriesProcessorParams } from '../../../internals/plugins/corePlugins/useChartSeriesConfig';

const seriesOrder = ['id1'];

describe('BarChart - seriesProcessor', () => {
  describe('data from dataset with dataKey', () => {
    const series: SeriesProcessorParams<'bar'>['series'] = {
      id1: {
        type: 'bar',
        id: 'id1',
        color: 'red',
        dataKey: 'k',
      },
    };

    it('should get data from the dataset', () => {
      const result = barProcessor({ seriesOrder, series }, [{ k: 1 }, { k: 2 }, { k: 3 }]);
      expect(result.series.id1.data).to.deep.equal([1, 2, 3]);
    });

    it('should support missing values', () => {
      const result = barProcessor({ seriesOrder, series }, [{ k: 1 }, { k: null }, { k: 2 }]);
      expect(result.series.id1.data).to.deep.equal([1, null, 2]);
    });
  });

  describe('data from valueGetter', () => {
    const series: SeriesProcessorParams<'bar'>['series'] = {
      id1: {
        type: 'bar',
        id: 'id1',
        color: 'red',
        valueGetter: (item) => parseFloat(item.k as string),
      },
    };

    it('should get data using valueGetter', () => {
      const result = barProcessor({ seriesOrder, series }, [
        { k: '10.5' },
        { k: '20.5' },
        { k: '30.5' },
      ]);
      expect(result.series.id1.data).to.deep.equal([10.5, 20.5, 30.5]);
    });

    it('should support returning null from valueGetter', () => {
      const seriesWithNull: SeriesProcessorParams<'bar'>['series'] = {
        id1: {
          type: 'bar',
          id: 'id1',
          color: 'red',
          valueGetter: (item) => (item.k === 'n/a' ? null : parseFloat(item.k as string)),
        },
      };
      const result = barProcessor({ seriesOrder, series: seriesWithNull }, [
        { k: '10' },
        { k: 'n/a' },
        { k: '30' },
      ]);
      expect(result.series.id1.data).to.deep.equal([10, null, 30]);
    });
  });

  describe('stacking with a dataset', () => {
    it('should use valueGetter over dataKey', () => {
      const series: SeriesProcessorParams<'bar'>['series'] = {
        id1: {
          type: 'bar',
          id: 'id1',
          color: 'red',
          dataKey: 'k',
          valueGetter: (item) => (item.k as number) * 10,
        },
      };
      const result = barProcessor({ seriesOrder, series }, [{ k: 1 }, { k: 2 }]);

      expect(result.series.id1.data).to.deep.equal([10, 20]);
      expect(result.series.id1.stackedData.map((point) => point[1])).to.deep.equal([10, 20]);
    });

    [
      { hidden: 'id1', expected: { id1: 0, id2: 5 } },
      { hidden: 'id2', expected: { id1: 5, id2: 0 } },
    ].forEach(({ hidden, expected }) => {
      it(`should only hide ${hidden} when two series of a stack have the same dataKey`, () => {
        const result = barProcessor(
          {
            seriesOrder: ['id1', 'id2'],
            series: {
              id1: { type: 'bar', id: 'id1', color: 'red', dataKey: 'k', stack: 's' },
              id2: { type: 'bar', id: 'id2', color: 'blue', dataKey: 'k', stack: 's' },
            },
          },
          [{ k: 5 }],
          (item) => 'seriesId' in item && item.seriesId !== hidden,
        );
        const getSize = (id: string) => {
          const [start, end] = result.series[id].visibleStackedData[0];
          return end - start;
        };

        expect({ id1: getSize('id1'), id2: getSize('id2') }).to.deep.equal(expected);
      });
    });
  });

  describe('dataset ownership', () => {
    const getTops = (stackedData: readonly (readonly [number, number])[]) =>
      stackedData.map((point) => point[1]);

    it('should support a frozen dataset', () => {
      const dataset = Object.freeze([Object.freeze({ k: 1 }), Object.freeze({ k: 2 })]);
      const { series } = barProcessor(
        {
          seriesOrder: ['getter', 'data'],
          series: {
            getter: {
              type: 'bar',
              id: 'getter',
              color: 'red',
              valueGetter: (item) => (item.k as number) * 10,
            },
            data: { type: 'bar', id: 'data', color: 'blue', data: [3, 4, 5] },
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
      const { series } = barProcessor(
        {
          seriesOrder: ['sales', 'raw'],
          series: {
            sales: {
              type: 'bar',
              id: 'sales',
              color: 'red',
              valueGetter: (item) => (item.sales as number) / 1000,
            },
            raw: { type: 'bar', id: 'raw', color: 'blue', dataKey: 'sales' },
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
