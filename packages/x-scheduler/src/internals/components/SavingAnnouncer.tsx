'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import visuallyHidden from '@mui/utils/visuallyHidden';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { schedulerEventSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { useSharedComponentsStyledContext } from './SharedComponentsStyledContext';

/**
 * How long a save must take to be announced, in milliseconds.
 */
const ANNOUNCEMENT_DELAY = 1000;

/**
 * Announces to screen readers that events are saving, when it takes long.
 */
export function SavingAnnouncer() {
  const store = useSchedulerStoreContext();
  const { localeText } = useSharedComponentsStyledContext();
  const isSaving = useStore(store, schedulerEventSelectors.hasPending);
  return <SavingStatus isSaving={isSaving} label={localeText.eventAriaLabelSaving} />;
}

/**
 * The live region of a save. A modal needs its own, as the rest of the page is hidden from screen
 * readers while it is open.
 */
export function SavingStatus({ isSaving, label }: { isSaving: boolean; label: string }) {
  const [isAnnounced, setIsAnnounced] = React.useState(false);
  React.useEffect(() => {
    if (!isSaving) {
      return undefined;
    }
    const timeout = setTimeout(() => setIsAnnounced(true), ANNOUNCEMENT_DELAY);
    return () => {
      clearTimeout(timeout);
      setIsAnnounced(false);
    };
  }, [isSaving]);

  return (
    <div role="status" style={visuallyHidden}>
      {isAnnounced ? label : ''}
    </div>
  );
}
