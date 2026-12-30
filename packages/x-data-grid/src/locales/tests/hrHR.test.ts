import { hrHR } from '@mui/x-data-grid/locales';
import { describe, it, expect } from 'vitest';

const hrHRText = hrHR.components.MuiDataGrid.defaultProps.localeText;

describe('hrHR', () => {
  it('should use the singular for counts ending in 1, except 11', () => {
    [1, 21, 101, 1001].forEach((count) => {
      expect(hrHRText.toolbarFiltersTooltipActive!(count)).to.equal(`${count} aktivan filter`);
      expect(hrHRText.columnHeaderFiltersTooltipActive!(count)).to.equal(`${count} aktivan filter`);
      expect(hrHRText.footerRowSelected!(count, String)).to.equal(`Odabran je ${count} redak`);
    });
  });

  it('should use the paucal form for counts ending in 2, 3 or 4, except 12, 13 and 14', () => {
    [2, 3, 4, 22, 23, 24, 102, 1004].forEach((count) => {
      expect(hrHRText.toolbarFiltersTooltipActive!(count)).to.equal(`${count} aktivna filtera`);
      expect(hrHRText.columnHeaderFiltersTooltipActive!(count)).to.equal(
        `${count} aktivna filtera`,
      );
      expect(hrHRText.footerRowSelected!(count, String)).to.equal(`Odabrana su ${count} retka`);
    });
  });

  it('should use the genitive plural for all the other counts', () => {
    [0, 5, 11, 12, 13, 14, 15, 20, 25, 100, 111, 112, 1000].forEach((count) => {
      expect(hrHRText.toolbarFiltersTooltipActive!(count)).to.equal(`${count} aktivnih filtera`);
      expect(hrHRText.columnHeaderFiltersTooltipActive!(count)).to.equal(
        `${count} aktivnih filtera`,
      );
      expect(hrHRText.footerRowSelected!(count, String)).to.equal(`Odabrano je ${count} redaka`);
    });
  });
});
