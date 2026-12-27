import type * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import type { GridFilterItem } from './gridFilterItem';
import type { GridApiCommon } from './api/gridApiCommon';
import type { GridApiCommunity } from './api/gridApiCommunity';
import type { FilterInputPropsOverrides } from './gridSlotsComponentsProps';

export type GridFilterInputSlotProps = {
  size?: 'small' | 'medium';
  label?: React.ReactNode;
  placeholder?: string;
};

export type GridFilterInputValueProps<
  T extends GridFilterInputSlotProps = GridFilterInputSlotProps,
  Api extends GridApiCommon = GridApiCommunity,
> = {
  item: GridFilterItem;
  applyValue: (value: GridFilterItem) => void;
  // Is any because if typed as GridApiRef a dep cycle occurs. Same happens if ApiContext is used.
  apiRef: RefObject<Api>;
  inputRef?: React.Ref<HTMLElement | null>;
  /**
   * A ref allowing to set imperative focus.
   * @deprecated The grid no longer passes this prop. Header filters focus the input through `inputRef`.
   */
  focusElementRef?: React.Ref<any>;
  headerFilterMenu?: React.ReactNode;
  clearButton?: React.ReactNode | null;
  /**
   * It is `true` if the filter either has a value or an operator with no value
   * required is selected (for example `isEmpty`)
   */
  isFilterActive?: boolean;
  onFocus?: React.FocusEventHandler;
  onBlur?: React.FocusEventHandler;

  tabIndex?: number;
  disabled?: boolean;
  className?: string;
  /**
   * If `true`, filter value changes are applied immediately without debouncing.
   * @default false
   */
  disableDebounce?: boolean;

  slotProps?: {
    root: T & Pick<FilterInputPropsOverrides, keyof FilterInputPropsOverrides>;
  };
};
