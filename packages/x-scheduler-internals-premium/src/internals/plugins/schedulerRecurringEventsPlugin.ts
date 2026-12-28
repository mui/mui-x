import type { SchedulerRecurringEventsPluginInterface } from '@mui/x-scheduler-internals/internals';
import {
  parseRRule,
  getRRuleInModelShape,
  isSameRRule,
} from '../utils/recurring-events/rRuleString';
import { getRecurringEventOccurrencesForVisibleDays } from '../utils/recurring-events/getRecurringEventOccurrencesForVisibleDays';
import { getPastedRecurrence } from '../utils/recurring-events/getPastedRecurrence';
import { updateRecurringEvent } from '../utils/recurring-events/updateRecurringEvent';
import { deleteRecurringEvent } from '../utils/recurring-events/deleteRecurringEvent';
import { computePresets, getDefaultPresetKey } from '../utils/recurring-events/presets';

export const schedulerRecurringEventsPlugin = {
  parseRRule,
  getRRuleInModelShape,
  getOccurrencesForVisibleDays: getRecurringEventOccurrencesForVisibleDays,
  updateRecurringEvent,
  getPastedRecurrence,
  deleteRecurringEvent,
  computePresets,
  getDefaultPresetKey,
  isSameRRule,
} as const satisfies SchedulerRecurringEventsPluginInterface;
