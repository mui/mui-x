'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import visuallyHidden from '@mui/utils/visuallyHidden';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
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
  const isSaving = useStore(store, schedulerOtherSelectors.isSaving);

  // An undone change shows its own error, or none when it is discarded.
  const isEverythingSavedRef = React.useRef(true);
  React.useEffect(() => {
    if (isSaving) {
      isEverythingSavedRef.current = true;
    }
  }, [isSaving]);
  React.useEffect(
    () =>
      store.subscribeEvent('saveSettled', ({ isSaved }) => {
        isEverythingSavedRef.current &&= isSaved;
      }),
    [store],
  );

  return (
    <React.Fragment>
      <DelayedStatus isActive={isLoading} getLabel={() => localeText.loadingAnnouncement} />
      <DelayedStatus
        isActive={isSaving}
        getLabel={() =>
          // The form announces its own save.
          schedulerOtherSelectors.editingMode(store.state) === 'edit'
            ? ''
            : localeText.eventAriaLabelSaving
        }
        getEndLabel={() => (isEverythingSavedRef.current ? localeText.savedAnnouncement : '')}
      />
    </React.Fragment>
  );
}

interface DelayedStatusProps {
  isActive: boolean;
  /**
   * Returns what to announce when it takes long.
   */
  getLabel: () => string;
  /**
   * Returns what to announce at the end, when it took long.
   */
  getEndLabel?: () => string;
}

/**
 * A live region for what takes long. A modal needs its own, as the rest of the page is hidden from
 * screen readers while it is open.
 */
export function DelayedStatus({ isActive, getLabel, getEndLabel }: DelayedStatusProps) {
  const [text, setText] = React.useState('');
  const labelsRef = React.useRef({ getLabel, getEndLabel });
  React.useEffect(() => {
    labelsRef.current = { getLabel, getEndLabel };
  });

  React.useEffect(() => {
    if (!isActive) {
      return undefined;
    }
    let isLong = false;
    setText('');
    const timeout = setTimeout(() => {
      isLong = true;
      setText(labelsRef.current.getLabel());
    }, ANNOUNCEMENT_DELAY);
    return () => {
      clearTimeout(timeout);
      // Called each time, as it can depend on what happened since the previous one.
      const endLabel = labelsRef.current.getEndLabel?.() ?? '';
      if (isLong) {
        setText(endLabel);
      }
    };
  }, [isActive]);

  return (
    <div role="status" style={visuallyHidden}>
      {text}
    </div>
  );
}
