'use client';
import type { SchedulerEventCreationConfig } from '../../models';
import { useSchedulerStoreContext } from '../../use-scheduler-store-context';
import { schedulerOtherSelectors } from '../../scheduler-selectors';
import type { CreationPlaceholderFields } from './useEventCreation';

interface GetKeyboardCreationPlaceholderParams {
  creationConfig: SchedulerEventCreationConfig;
  /**
   * The display timezone, in which the dates of the placeholder are read.
   */
  timezone: string;
}

/**
 * Hook that returns a function to trigger event creation via keyboard (C key).
 * Returns `undefined` when event creation is disabled.
 *
 * This is the keyboard counterpart of `useEventCreation` (which handles mouse clicks).
 * Both call `store.setOccurrencePlaceholder` with the same `type: 'creation'` placeholder.
 */
export function useKeyboardEventCreation(
  creationConfig: SchedulerEventCreationConfig | false,
  getCreationPlaceholder: (
    params: GetKeyboardCreationPlaceholderParams,
  ) => CreationPlaceholderFields,
): ((event?: Event) => void) | undefined {
  const store = useSchedulerStoreContext();

  if (creationConfig === false) {
    return undefined;
  }

  return (event?: Event) => {
    store.setOccurrencePlaceholder(
      {
        type: 'creation',
        ...getCreationPlaceholder({
          creationConfig,
          timezone: schedulerOtherSelectors.displayTimezone(store.state),
        }),
      },
      event,
    );
  };
}
