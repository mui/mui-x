import { getGridLocalization } from '../utils/getGridLocalization';
import type { Localization } from '../utils/getGridLocalization';
import { GRID_DEFAULT_LOCALE_TEXT } from '../constants/localeTextConstants';

export const enUS: Localization = getGridLocalization({
  ...GRID_DEFAULT_LOCALE_TEXT,
  // Distinguish an explicit enUS locale from the browser default used by numeric cells.
  formatNumber: (value) => GRID_DEFAULT_LOCALE_TEXT.formatNumber(value),
});
