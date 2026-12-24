'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import visuallyHidden from '@mui/utils/visuallyHidden';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import {
  schedulerEventSelectors,
  schedulerOtherSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import { useSharedComponentsStyledContext } from './SharedComponentsStyledContext';

/**
 * How long a load or a save must take to be announced, in milliseconds.
 */
const ANNOUNCEMENT_DELAY = 1000;

/**
 * Announces to screen readers the loads and the saves that take long.
 */
export function DataSourceAnnouncer() {
  const store = useSchedulerStoreContext();
  const { localeText } = useSharedComponentsStyledContext();
  const isLoading = useStore(store, schedulerOtherSelectors.isLoading);
  const isSaving = useStore(store, schedulerEventSelectors.hasPending);

  // An undone change shows its own error, or none when it is discarded.
  const isEverythingSavedRef = React.useRef(true);
  React.useEffect(
    () =>
      store.subscribeEvent('saveSettled', ({ isSaved }) => {
        isEverythingSavedRef.current &&= isSaved;
      }),
    [store],
  );
  const getSavedLabel = React.useCallback(() => {
    const isEverythingSaved = isEverythingSavedRef.current;
    isEverythingSavedRef.current = true;
    return isEverythingSaved ? localeText.savedAnnouncement : '';
  }, [localeText]);

  return (
    <React.Fragment>
      <DelayedStatus isActive={isLoading} label={localeText.loadingAnnouncement} />
      <DelayedStatus
        isActive={isSaving}
        label={localeText.eventAriaLabelSaving}
        getEndLabel={getSavedLabel}
      />
    </React.Fragment>
  );
}

interface DelayedStatusProps {
  isActive: boolean;
  label: string;
  /**
   * Returns what to announce at the end. Called each time, but only announced after `label`.
   */
  getEndLabel?: () => string;
}

/**
 * A live region for what takes long. A modal needs its own, as the rest of the page is hidden from
 * screen readers while it is open.
 */
export function DelayedStatus({ isActive, label, getEndLabel }: DelayedStatusProps) {
  const [text, setText] = React.useState('');
  const getEndLabelRef = React.useRef(getEndLabel);
  React.useEffect(() => {
    getEndLabelRef.current = getEndLabel;
  });

  React.useEffect(() => {
    if (!isActive) {
      return undefined;
    }
    let isAnnounced = false;
    setText('');
    const timeout = setTimeout(() => {
      isAnnounced = true;
      setText(label);
    }, ANNOUNCEMENT_DELAY);
    return () => {
      clearTimeout(timeout);
      const endLabel = getEndLabelRef.current?.() ?? '';
      if (isAnnounced) {
        setText(endLabel);
      }
    };
  }, [isActive, label]);

  return (
    <div role="status" style={visuallyHidden}>
      {text}
    </div>
  );
}
