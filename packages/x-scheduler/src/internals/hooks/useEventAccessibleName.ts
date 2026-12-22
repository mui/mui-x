import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import type { SchedulerRenderableEventOccurrence } from '@mui/x-scheduler-internals/models';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import {
  schedulerEventSelectors,
  schedulerOtherSelectors,
  schedulerPreferenceSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import { getEventResourceIds } from '@mui/x-scheduler-internals/internals';
import type { SchedulerEventLocaleText } from '../../models/translations';
import { getEventAccessibleName } from '../utils/event-accessible-name';
import { useEventHref } from './useEventHref';

export interface UseEventAccessibleNameParameters {
  /**
   * The occurrence to name.
   */
  occurrence: SchedulerRenderableEventOccurrence;
  isRecurring: boolean;
  localeText: SchedulerEventLocaleText;
  /**
   * The resource to announce: a name, or `null` to announce none.
   * Defaults to all of the occurrence's resources.
   */
  resourceName?: string | null;
}

/**
 * Accessible name of an event occurrence.
 */
export function useEventAccessibleName(parameters: UseEventAccessibleNameParameters): string {
  const { occurrence, isRecurring, localeText, resourceName: resourceNameProp } = parameters;

  const store = useSchedulerStoreContext();
  const ampm = useStore(store, schedulerPreferenceSelectors.ampm);
  const locale = useStore(store, schedulerOtherSelectors.dateLocale);
  const href = useEventHref(occurrence);
  // A link is always read-only, so announcing it adds nothing.
  const isReadOnly =
    useStore(store, schedulerEventSelectors.isReadOnly, occurrence.id) && href == null;
  const resourceLookup = useStore(store, (state) =>
    resourceNameProp === undefined && occurrence.resource != null
      ? state.processedResourceLookup
      : null,
  );

  return React.useMemo(() => {
    const resourceNames: string[] = [];
    if (resourceLookup) {
      for (const id of getEventResourceIds(occurrence.resource)) {
        const title = resourceLookup.get(id)?.title;
        if (title) {
          resourceNames.push(title);
        }
      }
    } else if (resourceNameProp) {
      resourceNames.push(resourceNameProp);
    }

    return getEventAccessibleName({
      occurrence,
      locale,
      ampm,
      localeText,
      isRecurring,
      isReadOnly,
      resourceNames,
    });
  }, [
    occurrence,
    locale,
    ampm,
    localeText,
    isRecurring,
    isReadOnly,
    resourceLookup,
    resourceNameProp,
  ]);
}
