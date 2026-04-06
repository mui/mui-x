import type { MakeRequired } from '@mui/x-internals/types';
import { createIsAfterIgnoreDatePart } from '../internals/utils/time-utils';
import type { Validator } from './useValidation';
import type { BaseTimeValidationProps, TimeValidationProps } from '../internals/models/validation';
import type { TimeValidationError } from '../models';
import { singleItemValueManager } from '../internals/utils/valueManagers';
import type { PickerValue } from '../internals/models';

/**
 * Validation props used by the Time Picker, Time Field and Clock components.
 */
export interface ExportedValidateTimeProps extends BaseTimeValidationProps, TimeValidationProps {}

/**
 * Validation props as received by the validateTime method.
 */
export interface ValidateTimeProps extends MakeRequired<
  ExportedValidateTimeProps,
  ValidateTimePropsToDefault
> {}

/**
 * Name of the props that should be defaulted before being passed to the validateTime method.
 */
export type ValidateTimePropsToDefault = keyof BaseTimeValidationProps;

export const validateTime: Validator<PickerValue, TimeValidationError, ValidateTimeProps> = ({
  adapter,
  value,
  timezone,
  props,
  isPartiallyFilled,
}): TimeValidationError => {
  if (isPartiallyFilled) {
    return 'partiallyFilledDate';
  }

  if (value === null) {
    return null;
  }

  const {
    minTime,
    maxTime,
    minutesStep,
    shouldDisableTime,
    disableIgnoringDatePartForTimeValidation = false,
    disablePast,
    disableFuture,
  } = props;

  const now = adapter.date(undefined, timezone);
  const isAfter = createIsAfterIgnoreDatePart(disableIgnoringDatePartForTimeValidation, adapter);

  switch (true) {
    case !adapter.isValid(value):
      return 'invalidDate';

    case Boolean(minTime && isAfter(minTime, value)):
      return 'minTime';

    case Boolean(maxTime && isAfter(value, maxTime)):
      return 'maxTime';

    case Boolean(disableFuture && adapter.isAfter(value, now)):
      return 'disableFuture';

    case Boolean(disablePast && adapter.isBefore(value, now)):
      return 'disablePast';

    case Boolean(shouldDisableTime && shouldDisableTime(value, 'hours')):
      return 'shouldDisableTime-hours';

    case Boolean(shouldDisableTime && shouldDisableTime(value, 'minutes')):
      return 'shouldDisableTime-minutes';

    case Boolean(shouldDisableTime && shouldDisableTime(value, 'seconds')):
      return 'shouldDisableTime-seconds';

    case Boolean(minutesStep && adapter.getMinutes(value) % minutesStep !== 0):
      return 'minutesStep';

    default:
      return null;
  }
};

validateTime.valueManager = singleItemValueManager;
