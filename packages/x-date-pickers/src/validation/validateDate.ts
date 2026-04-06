import type { MakeRequired } from '@mui/x-internals/types';
import type { Validator } from './useValidation';
import type {
  BaseDateValidationProps,
  DayValidationProps,
  MonthValidationProps,
  YearValidationProps,
} from '../internals/models/validation';
import type { DateValidationError } from '../models';
import { singleItemValueManager } from '../internals/utils/valueManagers';
import type { PickerValue } from '../internals/models';

/**
 * Validation props used by the Date Picker, Date Field and Date Calendar components.
 */
export interface ExportedValidateDateProps
  extends DayValidationProps, MonthValidationProps, YearValidationProps, BaseDateValidationProps {}

/**
 * Validation props as received by the validateDate method.
 */
export interface ValidateDateProps extends MakeRequired<
  ExportedValidateDateProps,
  ValidateDatePropsToDefault
> {}

/**
 * Name of the props that should be defaulted before being passed to the validateDate method.
 */
export type ValidateDatePropsToDefault = keyof BaseDateValidationProps;

export const validateDate: Validator<PickerValue, DateValidationError, ValidateDateProps> = ({
  props,
  value,
  timezone,
  adapter,
  isPartiallyFilled,
}): DateValidationError => {
  if (isPartiallyFilled) {
    return 'partiallyFilledDate';
  }

  if (value === null) {
    return null;
  }

  const {
    shouldDisableDate,
    shouldDisableMonth,
    shouldDisableYear,
    disablePast,
    disableFuture,
    minDate,
    maxDate,
  } = props;

  const now = adapter.date(undefined, timezone);

  switch (true) {
    case !adapter.isValid(value):
      return 'invalidDate';

    case Boolean(shouldDisableDate && shouldDisableDate(value)):
      return 'shouldDisableDate';

    case Boolean(shouldDisableMonth && shouldDisableMonth(value)):
      return 'shouldDisableMonth';

    case Boolean(shouldDisableYear && shouldDisableYear(value)):
      return 'shouldDisableYear';

    case Boolean(disableFuture && adapter.isAfterDay(value, now)):
      return 'disableFuture';

    case Boolean(disablePast && adapter.isBeforeDay(value, now)):
      return 'disablePast';

    case Boolean(minDate && adapter.isBeforeDay(value, minDate)):
      return 'minDate';

    case Boolean(maxDate && adapter.isAfterDay(value, maxDate)):
      return 'maxDate';

    default:
      return null;
  }
};

validateDate.valueManager = singleItemValueManager;
