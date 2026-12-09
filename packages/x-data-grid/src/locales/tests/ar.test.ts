import { describe, it, expect } from 'vitest';
import { ar, arSD } from '@mui/x-data-grid/locales';

const arText = ar.components.MuiDataGrid.defaultProps.localeText;
const arSDText = arSD.components.MuiDataGrid.defaultProps.localeText;

describe('ar', () => {
  it('should have the same translations as the deprecated arSD', () => {
    expect(Object.keys(arSDText)).to.deep.equal(Object.keys(arText));
    Object.entries(arText).forEach(([key, value]) => {
      expect(String(arSDText[key as keyof typeof arSDText])).to.equal(String(value));
    });
  });

  it('should format the numbers with Latin digits in ar and Arabic-Indic digits in arSD', () => {
    const params = { from: 1, to: 25, count: 1000, estimated: undefined };

    expect(arText.paginationDisplayedRows!(params)).to.equal('‎25-1‎ من 1,000');
    expect(arSDText.paginationDisplayedRows!(params)).to.equal('‎٢٥-١‎ من ١٬٠٠٠');
  });
});
