import type { MakeRequired } from '@mui/x-internals/types';
import type { Validator } from '@mui/x-date-pickers/validation';
import { validateTime } from '@mui/x-date-pickers/validation';
import type {
  TimeValidationProps,
  BaseTimeValidationProps,
  PickerRangeValue,
} from '@mui/x-date-pickers/internals';
import { isRangeValid } from '../internals/utils/date-utils';
import type { TimeRangeValidationError } from '../models';
import { rangeValueManager } from '../internals/utils/valueManagers';

/**
 * Validation props used by the Time Range Picker and Time Range Field.
 */
export interface ExportedValidateTimeRangeProps
  extends BaseTimeValidationProps, TimeValidationProps {}

/**
 * Validation props as received by the validateTimeRange method.
 */
export interface ValidateTimeRangeProps extends MakeRequired<
  ExportedValidateTimeRangeProps,
  ValidateTimeRangePropsToDefault
> {}

/**
 * Name of the props that should be defaulted before being passed to the validateTimeRange method.
 */
export type ValidateTimeRangePropsToDefault = keyof BaseTimeValidationProps;

export const validateTimeRange: Validator<
  PickerRangeValue,
  TimeRangeValidationError,
  ValidateTimeRangeProps
> = ({ adapter, value, timezone, props, isPartiallyFilled }) => {
  const [start, end] = value;

  const isPartiallyFilledArray: [boolean, boolean] = Array.isArray(isPartiallyFilled)
    ? isPartiallyFilled
    : [isPartiallyFilled ?? false, isPartiallyFilled ?? false];

  const dateTimeValidations: TimeRangeValidationError = [
    validateTime({
      adapter,
      value: start,
      timezone,
      props,
      isPartiallyFilled: isPartiallyFilledArray[0],
    }),
    validateTime({
      adapter,
      value: end,
      timezone,
      props,
      isPartiallyFilled: isPartiallyFilledArray[1],
    }),
  ];

  if (dateTimeValidations[0] || dateTimeValidations[1]) {
    return dateTimeValidations;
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

validateTimeRange.valueManager = rangeValueManager;
