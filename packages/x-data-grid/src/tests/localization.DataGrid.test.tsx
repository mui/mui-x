import { createRenderer } from '@mui/internal-test-utils';
import { DataGrid, gridClasses } from '@mui/x-data-grid';
import type { DataGridProps } from '@mui/x-data-grid';
import * as locales from '@mui/x-data-grid/locales';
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

    it('should use Latin digits in all the locales except arSD', () => {
      const localeEntries = Object.entries(locales).filter(
        ([name]) => /^[a-z]{2}[A-Z]{2}$/.test(name) && name !== 'arSD',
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
