import { GridFilterInputSingleSelect } from '../components/panel/filterPanel/GridFilterInputSingleSelect';
import type { GridFilterOperator } from '../models/gridFilterOperator';
import type { GridColDef, GridSingleSelectColDef } from '../models/colDef/gridColDef';
import { GridFilterInputMultipleSingleSelect } from '../components/panel/filterPanel/GridFilterInputMultipleSingleSelect';
import { isObject } from '../utils/utils';

const parseObjectValue = (value: unknown, column: GridColDef) => {
  if (value == null || !isObject<{ value: unknown }>(value)) {
    return value;
  }
  const { getOptionValue } = column as GridSingleSelectColDef;
  return getOptionValue ? getOptionValue(value) : value.value;
};

export const getGridSingleSelectOperators = (): GridFilterOperator[] => [
  {
    value: 'is',
    getApplyFilterFn: (filterItem, column) => {
      if (filterItem.value == null || filterItem.value === '') {
        return null;
      }
      const filterItemValue = parseObjectValue(filterItem.value, column);
      return (value): boolean => parseObjectValue(value, column) === filterItemValue;
    },
    InputComponent: GridFilterInputSingleSelect,
  },
  {
    value: 'not',
    getApplyFilterFn: (filterItem, column) => {
      if (filterItem.value == null || filterItem.value === '') {
        return null;
      }
      const filterItemValue = parseObjectValue(filterItem.value, column);
      return (value): boolean => parseObjectValue(value, column) !== filterItemValue;
    },
    InputComponent: GridFilterInputSingleSelect,
  },
  {
    value: 'isAnyOf',
    getApplyFilterFn: (filterItem, column) => {
      if (!Array.isArray(filterItem.value) || filterItem.value.length === 0) {
        return null;
      }
      const filterItemValues = filterItem.value.map((filterValue) =>
        parseObjectValue(filterValue, column),
      );
      return (value): boolean => filterItemValues.includes(parseObjectValue(value, column));
    },
    InputComponent: GridFilterInputMultipleSingleSelect,
  },
];
