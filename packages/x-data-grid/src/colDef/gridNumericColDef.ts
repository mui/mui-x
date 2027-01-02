import { GRID_DEFAULT_LOCALE_TEXT } from '../constants/localeTextConstants';
import { gridNumberComparator } from '../hooks/features/sorting/gridSortingUtils';
import { isNumber } from '../utils/utils';
import { getGridNumericOperators, getGridNumericQuickFilterFn } from './gridNumericOperators';
import { GRID_STRING_COL_DEF } from './gridStringColDef';
import type { GridColTypeDef } from '../models/colDef/gridColDef';

export const GRID_NUMERIC_COL_DEF: GridColTypeDef<number | string | null, string> = {
  ...GRID_STRING_COL_DEF,
  type: 'number',
  align: 'right',
  headerAlign: 'right',
  sortComparator: gridNumberComparator,
  valueParser: (value) => (value === '' ? null : Number(value)),
  valueFormatter: (value: number | string | null | undefined, row, column, apiRef) => {
    if (!isNumber(value)) {
      return value || '';
    }

    const formatNumber = Number.isFinite(value) && apiRef?.current?.getLocaleText?.('formatNumber');
    return formatNumber && formatNumber !== GRID_DEFAULT_LOCALE_TEXT.formatNumber
      ? formatNumber(value)
      : value.toLocaleString();
  },
  filterOperators: getGridNumericOperators(),
  getApplyQuickFilterFn: getGridNumericQuickFilterFn,
};
