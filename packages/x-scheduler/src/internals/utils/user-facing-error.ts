import type { SchedulerUserFacingErrorDescriptor } from '@mui/x-scheduler-internals/internals';
import type { SchedulerErrorLocaleText } from '../../models/translations';

/**
 * Translates an error pushed by the store into the message shown to the user.
 */
export function getUserFacingErrorMessage(
  localeText: SchedulerErrorLocaleText,
  error: SchedulerUserFacingErrorDescriptor,
): string {
  if (error.code === 'readOnlyEventMovedError' || error.code === 'unwritableEventMovedError') {
    return localeText[error.code](error.params.title);
  }
  if (error.code === 'changeRejectedError') {
    return error.params.messages.join(' ');
  }
  return localeText[error.code];
}
