import { isIS } from '@mui/x-data-grid/locales';
import { describe, it, expect } from 'vitest';

const isISText = isIS.components.MuiDataGrid.defaultProps.localeText;

describe('isIS', () => {
  it('should use the singular for counts ending in 1, except 11', () => {
    expect(isISText.toolbarFiltersTooltipActive!(1)).to.equal('1 virk sía');
    expect(isISText.columnHeaderFiltersTooltipActive!(1)).to.equal('Ein virk sía');
    expect(isISText.footerRowSelected!(1, String)).to.equal('Ein röð valin');

    [21, 101, 1001].forEach((count) => {
      expect(isISText.toolbarFiltersTooltipActive!(count)).to.equal(`${count} virk sía`);
      expect(isISText.columnHeaderFiltersTooltipActive!(count)).to.equal(`${count} virk sía`);
      expect(isISText.footerRowSelected!(count, String)).to.equal(`${count} röð valin`);
    });
  });

  it('should use the plural for all the other counts', () => {
    [0, 2, 5, 11, 12, 20, 22, 100, 111, 1000].forEach((count) => {
      expect(isISText.toolbarFiltersTooltipActive!(count)).to.equal(`${count} virkar síur`);
      expect(isISText.columnHeaderFiltersTooltipActive!(count)).to.equal(`${count} virkar síur`);
      expect(isISText.footerRowSelected!(count, String)).to.equal(`${count} raðir valdar`);
    });
  });
});
