import type { MakeRequired } from '@mui/x-internals/types';
import type { Validator } from '@mui/x-date-pickers/validation';
import { validateDate } from '@mui/x-date-pickers/validation';
import type { BaseDateValidationProps, PickerRangeValue } from '@mui/x-date-pickers/internals';
import { isRangeValid } from '../internals/utils/date-utils';
import type { DayRangeValidationProps } from '../internals/models/dateRange';
import type { DateRangeValidationError } from '../models';
import { rangeValueManager } from '../internals/utils/valueManagers';

/**
 * Validation props used by the Date Range Picker, Date Range Field and Date Range Calendar components.
 */
export interface ExportedValidateDateRangeProps
  extends DayRangeValidationProps, BaseDateValidationProps {}

/**
 * Validation props as received by the validateDateRange method.
 */
export interface ValidateDateRangeProps extends MakeRequired<
  ExportedValidateDateRangeProps,
  ValidateDateRangePropsToDefault
> {}

/**
 * Name of the props that should be defaulted before being passed to the validateDateRange method.
 */
export type ValidateDateRangePropsToDefault = keyof BaseDateValidationProps;

export const validateDateRange: Validator<
  PickerRangeValue,
  DateRangeValidationError,
  ValidateDateRangeProps
> = ({ adapter, value, timezone, props, isPartiallyFilled }) => {
  const [start, end] = value;

  const { shouldDisableDate, ...otherProps } = props;

  const isPartiallyFilledArray: [boolean, boolean] = Array.isArray(isPartiallyFilled)
    ? isPartiallyFilled
    : [isPartiallyFilled ?? false, isPartiallyFilled ?? false];

  const dateValidations: DateRangeValidationError = [
    validateDate({
      adapter,
      value: start,
      timezone,
      props: {
        ...otherProps,
        shouldDisableDate: (day) => !!shouldDisableDate?.(day, 'start'),
      },
      isPartiallyFilled: isPartiallyFilledArray[0],
    }),
    validateDate({
      adapter,
      value: end,
      timezone,
      props: {
        ...otherProps,
        shouldDisableDate: (day) => !!shouldDisableDate?.(day, 'end'),
      },
      isPartiallyFilled: isPartiallyFilledArray[1],
    }),
  ];

  if (dateValidations[0] || dateValidations[1]) {
    return dateValidations;
  }

  // for partial input
  if (start === null || end === null) {
    return [null, null];
  }

  if (!isRangeValid(adapter, value)) {
    return ['invalidRange', 'invalidRange'];
  }

  return [null, null];
};

validateDateRange.valueManager = rangeValueManager;
