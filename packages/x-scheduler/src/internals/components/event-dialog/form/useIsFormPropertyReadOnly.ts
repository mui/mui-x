'use client';
import { useStore } from '@base-ui/utils/store';
import type { SchedulerEvent } from '@mui/x-scheduler-internals/models';
import { schedulerEventSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { useEventDialogFormContext } from './EventDialogFormContext';

/**
 * Whether to disable the controls of a property. Unlike the `readOnly` of its field, it stays
 * `false` while saving: a control loses the focus when it is disabled, and the form ignores the
 * changes meanwhile.
 */
export function useIsFormPropertyReadOnly(property: keyof SchedulerEvent): boolean {
  const store = useSchedulerStoreContext();
  const { occurrence } = useEventDialogFormContext();
  return useStore(store, schedulerEventSelectors.isPropertyReadOnly, occurrence.id)(property);
}
