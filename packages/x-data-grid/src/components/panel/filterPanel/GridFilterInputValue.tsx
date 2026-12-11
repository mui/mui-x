'use client';
import * as React from 'react';
import PropTypes from 'prop-types';
import useId from '@mui/utils/useId';
import { useTimeout } from '../../../hooks/utils/useTimeout';
import type { TextFieldProps } from '../../../models/gridBaseSlots';
import type { GridFilterItem } from '../../../models/gridFilterItem';
import type { GridFilterInputValueProps } from '../../../models/gridFilterInputComponent';
import { useGridRootProps } from '../../../hooks/utils/useGridRootProps';

export type GridTypeFilterInputValueProps = GridFilterInputValueProps<TextFieldProps> & {
  type?: 'text' | 'number' | 'date' | 'datetime-local';
};

export type ItemPlusTag = GridFilterItem & { fromInput?: string };

function GridFilterInputValue(props: GridTypeFilterInputValueProps) {
  const {
    item,
    applyValue,
    type,
    apiRef,
    focusElementRef,
    tabIndex,
    disabled,
    disableDebounce = false,
    isFilterActive,
    slotProps,
    clearButton,
    headerFilterMenu,
    ...other
  } = props;
  const textFieldProps = slotProps?.root;

  const filterTimeout = useTimeout();
  const [filterValueState, setFilterValueState] = React.useState<string | undefined>(
    sanitizeFilterItemValue(item.value),
  );
  const [applying, setIsApplying] = React.useState(false);
  const id = useId();
  const rootProps = useGridRootProps();
  const debounceMs = disableDebounce ? 0 : rootProps.filterDebounceMs;
  // Set when this input applies an empty value, until the next `item` arrives
  const hasAppliedClearRef = React.useRef(false);

  const onFilterChange = React.useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const value = sanitizeFilterItemValue(event.target.value);

      setFilterValueState(value);

      const newItem = {
        ...item,
        value: type === 'number' && !Number.isNaN(Number(value)) ? Number(value) : value,
        fromInput: id!,
      };

      const applyNewItem = () => {
        if (newItem.value == null) {
          hasAppliedClearRef.current = true;
        }
        applyValue(newItem);
      };

      if (debounceMs === 0) {
        applyNewItem();
        return;
      }

      setIsApplying(true);
      filterTimeout.start(debounceMs, () => {
        applyNewItem();
        setIsApplying(false);
      });
    },
    [filterTimeout, debounceMs, item, type, id, applyValue],
  );

  React.useEffect(() => {
    const itemPlusTag = item as ItemPlusTag;
    const hasAppliedClear = hasAppliedClearRef.current;
    hasAppliedClearRef.current = false;
    // An empty value tagged by this input still resets it, for example when the item is spread
    // with `value: undefined`. But the input's own clear coming back must not erase what was
    // typed after it.
    if (itemPlusTag.fromInput !== id || (item.value == null && !hasAppliedClear)) {
      setFilterValueState(sanitizeFilterItemValue(item.value));
    }
  }, [id, item]);

  return (
    <React.Fragment>
      <rootProps.slots.baseTextField
        id={id}
        label={apiRef.current.getLocaleText('filterPanelInputLabel')}
        placeholder={apiRef.current.getLocaleText('filterPanelInputPlaceholder')}
        value={filterValueState ?? ''}
        onChange={onFilterChange}
        type={type || 'text'}
        disabled={disabled}
        slotProps={{
          ...textFieldProps?.slotProps,
          input: {
            endAdornment:
              applying && debounceMs > 0 ? (
                <rootProps.slots.loadIcon fontSize="small" color="action" />
              ) : null,
            ...textFieldProps?.slotProps?.input,
          },
          htmlInput: {
            tabIndex,
            ...textFieldProps?.slotProps?.htmlInput,
          },
        }}
        inputRef={focusElementRef}
        {...rootProps.slotProps?.baseTextField}
        {...other}
        {...textFieldProps}
      />
      {headerFilterMenu}
      {clearButton}
    </React.Fragment>
  );
}

function sanitizeFilterItemValue(value: unknown) {
  if (value == null || value === '') {
    return undefined;
  }

  return String(value);
}

GridFilterInputValue.propTypes /* remove-proptypes */ = {
  // ----------------------------- Warning --------------------------------
  // | These PropTypes are generated from the TypeScript type definitions |
  // | To update them edit the TypeScript types and run "pnpm proptypes"  |
  // ----------------------------------------------------------------------
  apiRef: PropTypes.shape({
    current: PropTypes.object.isRequired,
  }).isRequired,
  applyValue: PropTypes.func.isRequired,
  className: PropTypes.string,
  clearButton: PropTypes.node,
  disabled: PropTypes.bool,
  /**
   * If `true`, filter value changes are applied immediately without debouncing.
   * @default false
   */
  disableDebounce: PropTypes.bool,
  /**
   * A ref allowing to set imperative focus.
   * @deprecated The grid no longer passes this prop. Header filters focus the input through `inputRef`.
   */
  focusElementRef: PropTypes /* @typescript-to-proptypes-ignore */
    .oneOfType([PropTypes.func, PropTypes.object]),
  headerFilterMenu: PropTypes.node,
  inputRef: PropTypes.oneOfType([
    PropTypes.func,
    PropTypes.shape({
      current: (props, propName) => {
        if (props[propName] == null) {
          return null;
        }
        if (typeof props[propName] !== 'object' || props[propName].nodeType !== 1) {
          return new Error(`Expected prop '${propName}' to be of type Element`);
        }
        return null;
      },
    }),
  ]),
  /**
   * It is `true` if the filter either has a value or an operator with no value
   * required is selected (for example `isEmpty`)
   */
  isFilterActive: PropTypes.bool,
  item: PropTypes.shape({
    field: PropTypes.string.isRequired,
    id: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
    operator: PropTypes.string.isRequired,
    value: PropTypes.any,
  }).isRequired,
  onBlur: PropTypes.func,
  onFocus: PropTypes.func,
  slotProps: PropTypes.object,
  tabIndex: PropTypes.number,
  type: PropTypes.oneOf(['date', 'datetime-local', 'number', 'text']),
} as any;

export { GridFilterInputValue };
