import { createRenderer } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { DataGrid } from '@mui/x-data-grid';
import { ar, arSD } from '@mui/x-data-grid/locales';
import { describe, it, expect } from 'vitest';
import { isJSDOM } from 'test/utils/skipIf';

const arText = ar.components.MuiDataGrid.defaultProps.localeText;
const arSDText = arSD.components.MuiDataGrid.defaultProps.localeText;

describe('ar', () => {
  const { render } = createRenderer();

  it('should have the same translations as the deprecated arSD', () => {
    expect(Object.keys(arSDText)).to.deep.equal(Object.keys(arText));
    Object.entries(arText).forEach(([key, value]) => {
      expect(String(arSDText[key as keyof typeof arSDText])).to.equal(String(value));
    });
  });

  it('should format the numbers with Latin digits in ar and Arabic-Indic digits in arSD', () => {
    const params = { from: 1, to: 25, count: 1000, estimated: undefined };

    expect(arText.paginationDisplayedRows!(params)).to.equal('‎⁨25⁩-⁨1⁩‎ من 1,000');
    expect(arSDText.paginationDisplayedRows!(params)).to.equal('‎⁨٢٥⁩-⁨١⁩‎ من ١٬٠٠٠');
  });

  // The range start shows at the right: https://github.com/mui/mui-x/issues/20125
  [
    { name: 'ar', locale: ar, from: '1', to: '25' },
    { name: 'arSD', locale: arSD, from: '١', to: '٢٥' },
  ].forEach(({ name, locale, from, to }) => {
    it.skipIf(isJSDOM)(
      `should show the range start at the right of the range end in RTL with ${name}`,
      () => {
        render(
          <ThemeProvider theme={createTheme({ direction: 'rtl' }, locale)}>
            <div dir="rtl" style={{ width: 600, height: 400 }}>
              <DataGrid
                rows={Array.from({ length: 30 }, (_, id) => ({ id }))}
                columns={[{ field: 'id' }]}
                initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
                pageSizeOptions={[25]}
              />
            </div>
          </ThemeProvider>,
        );

        const textNode = document.querySelector('.MuiTablePagination-displayedRows')!
          .firstChild as Text;
        const toIndex = textNode.data.indexOf(to);
        const fromIndex = textNode.data.indexOf(from, toIndex + to.length);
        const getLeft = (start: number, length: number) => {
          const range = document.createRange();
          range.setStart(textNode, start);
          range.setEnd(textNode, start + length);
          return range.getBoundingClientRect().left;
        };

        expect(getLeft(fromIndex, from.length)).to.be.greaterThan(getLeft(toIndex, to.length));
      },
    );
  });
});
