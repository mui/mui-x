import * as React from 'react';
import type { PickerValidDate, TimeView } from '../../models';
import type { BaseTimeValidationProps, TimeValidationProps } from '../models/validation';
import type { TimeViewWithMeridiem } from '../models';
import type { Meridiem } from '../utils/time-utils';
import { convertValueToMeridiem, createIsAfterIgnoreDatePart } from '../utils/time-utils';
import { usePickerAdapter } from '../../hooks/usePickerAdapter';

/**
 * Returns a function checking if a value of one of the views of a clock is disabled.
 */
export function useIsTimeDisabled(
  props: BaseTimeValidationProps & TimeValidationProps,
  valueOrReferenceDate: PickerValidDate,
  now: PickerValidDate,
  views: readonly TimeViewWithMeridiem[],
  meridiemMode: Meridiem | null,
  ampm: boolean,
) {
  const {
    disableFuture,
    disableIgnoringDatePartForTimeValidation = false,
    disablePast,
    maxTime,
    minTime,
    minutesStep = 1,
    shouldDisableTime,
  } = props;
  const adapter = usePickerAdapter();

  return React.useCallback(
    (rawValue: number, view: TimeView) => {
      const isAfter = createIsAfterIgnoreDatePart(
        disableIgnoringDatePartForTimeValidation,
        adapter,
      );
      let date: PickerValidDate;
      // First and last time covered by the value.
      let start: PickerValidDate;
      let end: PickerValidDate;

      switch (view) {
        case 'hours': {
          const hours = convertValueToMeridiem(rawValue, meridiemMode, ampm);
          date = adapter.setHours(valueOrReferenceDate, hours);

          if (adapter.getHours(date) !== hours) {
            return true;
          }

          start = adapter.setSeconds(adapter.setMinutes(date, 0), 0);
          end = adapter.setSeconds(adapter.setMinutes(date, 59), 59);
          break;
        }

        case 'minutes':
          date = adapter.setMinutes(valueOrReferenceDate, rawValue);
          start = adapter.setSeconds(date, 0);
          end = adapter.setSeconds(date, 59);
          break;

        case 'seconds':
          date = adapter.setSeconds(valueOrReferenceDate, rawValue);
          start = date;
          end = date;
          break;

        default:
          throw /* minify-error-disabled */ new Error('not supported');
      }

      return Boolean(
        (minTime && isAfter(minTime, end)) ||
        (maxTime && isAfter(start, maxTime)) ||
        (disableFuture && isAfter(start, now)) ||
        (disablePast &&
          isAfter(now, view === 'minutes' && !views.includes('seconds') ? start : end)) ||
        // Also rejects `NaN` from an invalid date.
        rawValue % (view === 'minutes' ? minutesStep : 1) !== 0 ||
        shouldDisableTime?.(date, view),
      );
    },
    [
      adapter,
      ampm,
      disableFuture,
      disableIgnoringDatePartForTimeValidation,
      disablePast,
      maxTime,
      meridiemMode,
      minTime,
      minutesStep,
      now,
      shouldDisableTime,
      valueOrReferenceDate,
      views,
    ],
  );
}
