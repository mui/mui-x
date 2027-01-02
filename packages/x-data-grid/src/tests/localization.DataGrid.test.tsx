import { createRenderer } from '@mui/internal-test-utils';
import { DataGrid, gridClasses } from '@mui/x-data-grid';
import type { DataGridProps, GridLocaleText } from '@mui/x-data-grid';
import * as locales from '@mui/x-data-grid/locales';
import { getCell } from 'test/utils/helperFn';
import { describe, it, expect } from 'vitest';

describe('<DataGrid /> - Localization', () => {
  const { render } = createRenderer();

  const rows = Array.from({ length: 30 }, (_, id) => ({ id, brand: `Brand ${id}` }));
  const columns = [{ field: 'brand' }];

  function TestCase(props: Partial<DataGridProps>) {
    return (
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          rows={rows}
          columns={columns}
          initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
          pageSizeOptions={[25]}
          checkboxSelection
          {...props}
        />
      </div>
    );
  }

  const getPaginationLabel = () =>
    document.querySelector('.MuiTablePagination-displayedRows')!.textContent;
  const getSelectedRowCount = () =>
    document.querySelector(`.${gridClasses.selectedRowCount}`)!.textContent;

  describe('numeric cells', () => {
    it('should use the browser locale until a grid locale is specified', () => {
      const { setProps } = render(
        <TestCase
          checkboxSelection={false}
          columns={[{ field: 'price', type: 'number' }]}
          rows={[{ id: 1, price: 16081.5 }]}
        />,
      );
      expect(getCell(0, 0).textContent).to.equal((16081.5).toLocaleString());

      setProps({ localeText: locales.deDE.components.MuiDataGrid.defaultProps.localeText });
      expect(getCell(0, 0).textContent).to.equal('16.081,5');

      setProps({ localeText: locales.enUS.components.MuiDataGrid.defaultProps.localeText });
      expect(getCell(0, 0).textContent).to.equal('16,081.5');
    });

    it('should apply `localeText.formatNumber` only to finite numbers', () => {
      render(
        <TestCase
          checkboxSelection={false}
          columns={[{ field: 'price', type: 'number' }]}
          rows={[
            { id: 1, price: 0 },
            { id: 2, price: '1234' },
            { id: 3, price: Infinity },
          ]}
          localeText={{ formatNumber: (value) => `#${value}` }}
        />,
      );

      expect(getCell(0, 0).textContent).to.equal('#0');
      expect(getCell(1, 0).textContent).to.equal('1234');
      expect(getCell(2, 0).textContent).to.equal(Infinity.toLocaleString());
    });
  });

  describe('footer numbers', () => {
    it('should format the selected row count with the formatter of the locale', () => {
      render(
        <TestCase
          localeText={locales.arSD.components.MuiDataGrid.defaultProps.localeText}
          rowSelectionModel={{ type: 'include', ids: new Set([0, 1]) }}
        />,
      );

      // ar-SD uses Arabic-Indic digits.
      expect(getPaginationLabel()).to.include('٣٠');
      expect(getSelectedRowCount()).to.include('٢');
    });

    it('should format the pagination and the selected row count with `localeText.formatNumber`', () => {
      render(
        <TestCase
          localeText={{ formatNumber: new Intl.NumberFormat('ar-EG').format }}
          rowSelectionModel={{ type: 'include', ids: new Set([0, 1]) }}
        />,
      );

      expect(getPaginationLabel()).to.equal('١–٢٥ of ٣٠');
      expect(getSelectedRowCount()).to.equal('٢ rows selected');
    });

    it('should format the numeric page size options with `localeText.formatNumber`', () => {
      render(
        <TestCase
          localeText={{ formatNumber: new Intl.NumberFormat('ar-EG').format }}
          pageSizeOptions={[25, { value: 50, label: 'Fifty' }]}
        />,
      );

      expect(document.querySelector('.MuiTablePagination-select')!.textContent).to.equal('٢٥');
    });

    it('should use the formatter that the footer texts receive in all the locales', () => {
      const defaultLocaleText = locales.enUS.components.MuiDataGrid.defaultProps.localeText;
      const localeEntries = Object.entries(locales).filter(([name]) =>
        /^[a-z]{2}([A-Z]{2})?$/.test(name),
      );
      expect(localeEntries.length).to.be.greaterThan(40);
      const formatNumber = (value: number) => `<${value}>`;
      localeEntries.forEach(([name, locale]) => {
        const localeText = {
          ...defaultLocaleText,
          ...(locale as typeof locales.enUS).components.MuiDataGrid.defaultProps.localeText,
        } as GridLocaleText;
        const paginationParams = { from: 1, to: 25, formatNumber };
        const texts = [
          localeText.footerRowSelected(2, formatNumber),
          localeText.footerRowSelected(5, formatNumber),
          localeText.footerTotalVisibleRows(10, 20, formatNumber),
          localeText.paginationDisplayedRows({
            ...paginationParams,
            count: 30,
            estimated: undefined,
          }),
          localeText.paginationDisplayedRows({ ...paginationParams, count: -1, estimated: 100 }),
          localeText.paginationDisplayedRows({
            ...paginationParams,
            count: -1,
            estimated: undefined,
          }),
        ].map(String);
        const expected = [
          ['<2>'],
          ['<5>'],
          ['<10>', '<20>'],
          ['<1>', '<25>', '<30>'],
          ['<100>'],
          ['<25>'],
        ];
        texts.forEach((text, index) => {
          expected[index].forEach((marker) => {
            expect(text, name).to.include(marker);
          });
          // Every number in the text must come from the formatter.
          expect(text.replace(/<\d+>/g, ''), name).not.to.match(/\p{Nd}/u);
        });
      });
    });

    it('should use Latin digits in all the locales except arSD', () => {
      const localeEntries = Object.entries(locales).filter(
        ([name]) => /^[a-z]{2}([A-Z]{2})?$/.test(name) && name !== 'arSD',
      );
      expect(localeEntries.length).to.be.greaterThan(40);
      localeEntries.forEach(([name, locale]) => {
        const { formatNumber } = (locale as typeof locales.enUS).components.MuiDataGrid.defaultProps
          .localeText;
        // `\D` also removes the digits that are not Latin.
        expect(formatNumber?.(1234567890).replace(/\D/g, ''), name).to.equal('1234567890');
      });
    });
  });
});
