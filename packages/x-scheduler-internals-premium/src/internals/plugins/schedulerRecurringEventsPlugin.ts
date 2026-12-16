import type { SchedulerRecurringEventsPluginInterface } from '@mui/x-scheduler-internals/internals';
import { parseRRule, serializeRRule, isSameRRule } from '../utils/recurring-events/rRuleString';
import { getRecurringEventOccurrencesForVisibleDays } from '../utils/recurring-events/getRecurringEventOccurrencesForVisibleDays';
import { updateRecurringEvent } from '../utils/recurring-events/updateRecurringEvent';
import { deleteRecurringEvent } from '../utils/recurring-events/deleteRecurringEvent';
import { computePresets, getDefaultPresetKey } from '../utils/recurring-events/presets';

export const schedulerRecurringEventsPlugin = {
  parseRRule,
  serializeRRule,
  getOccurrencesForVisibleDays: getRecurringEventOccurrencesForVisibleDays,
  updateRecurringEvent,
  deleteRecurringEvent,
  computePresets,
  getDefaultPresetKey,
  isSameRRule,
} as const satisfies SchedulerRecurringEventsPluginInterface;
