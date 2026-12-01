'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { SchedulerRenderableEventOccurrence } from '@mui/x-scheduler-internals/models';
import {
  schedulerEventSelectors,
  schedulerOccurrencePlaceholderSelectors,
  schedulerOtherSelectors,
} from '@mui/x-scheduler-internals/scheduler-selectors';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { isEventFromNestedInteractiveElement } from '@mui/x-internals/domUtils';
import type {
  CompactEventEditingProviderProps,
  EventEditingContextValue,
  EventEditingProviderProps,
  EventEditingTriggerProps,
} from './EventEditing.types';
import { getInitialEditingMode } from './editingModePolicy';
import { eventCalendarClasses } from '../../../event-calendar/eventCalendarClasses';
import type { FocusFallbackSnapshot } from '../../utils/focus-utils';
import {
  captureFocusFallback,
  getOccurrenceTimestamp,
  isFocusLostFor,
  resolveConnectedFocusFallback,
} from '../../utils/focus-utils';

export const EventEditingContext = React.createContext<EventEditingContextValue | undefined>(
  undefined,
);

export function useEventEditingContext(): EventEditingContextValue {
  const context = React.useContext(EventEditingContext);
  if (!context) {
    throw new Error(
      'MUI X Scheduler: `EventEditingContext` is missing. Hook must be placed within its Provider.',
    );
  }
  return context;
}

/**
 * Surface-agnostic editing backbone. Editing state (which occurrence, which stage) lives on the store;
 * this context only adds the anchor element and the start/stop helpers. Consumers provide the surface.
 */
export function EventEditingProvider(props: EventEditingProviderProps) {
  const { children, surface } = props;
  const store = useSchedulerStoreContext();
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  // Every mounted trigger of the edited occurrence.
  const registeredAnchorsRef = React.useRef(new Set<HTMLElement>());
  // An armed start skips `onEventEditingStart`, so the activation's stable anchor is retained
  // here until the toolbar's Edit finally fires the callback.
  const stableAnchorRef = React.useRef<HTMLElement | null>(null);
  // The cell, row or agenda day editing started from. For an event rendered in several, the
  // trigger rendered there takes over as the anchor once the anchor unmounts.
  const groupRef = React.useRef<HTMLElement | null>(null);
  // The anchor of the open surface, and where focus goes when it is not rendered anymore. The
  // surface gives focus back to the element it was opened from, which is gone once it closes in
  // the compact views (the toolbar's Edit button) and after "Only this event" moves the occurrence
  // out of its series. Focus goes to the anchor instead, which follows the occurrence onto the
  // event created by the edit.
  const returnFocusRef = React.useRef<[HTMLElement, FocusFallbackSnapshot] | null>(null);
  const editingMode = useStore(store, schedulerOtherSelectors.editingMode);

  React.useEffect(() => {
    const returnFocus = returnFocusRef.current;
    if (editingMode === 'edit' && anchor) {
      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state)!;
      // `null` in the "+N more" popover, which gives focus back itself.
      const fallback = captureFocusFallback(
        anchor,
        occurrence.id,
        getOccurrenceTimestamp(occurrence),
      );
      returnFocusRef.current = fallback && [anchor, fallback];
    } else if (!editingMode && returnFocus) {
      returnFocusRef.current = null;
      // Deferred: a dialog's focus trap pulls back any focus moved while it is still open.
      setTimeout(() => {
        const target = returnFocus[0].isConnected
          ? returnFocus[0]
          : resolveConnectedFocusFallback(returnFocus[1]);
        if (target && isFocusLostFor(target)) {
          target.focus({ preventScroll: true });
        }
      });
    }
  }, [store, editingMode, anchor]);

  const registerAnchor = useStableCallback((node: HTMLElement) => {
    registeredAnchorsRef.current.add(node);
    const group = groupRef.current;
    // Siblings only step in when there is nothing to anchor to, or when the anchor is not where
    // editing started from anymore.
    setAnchor((current) =>
      current === null ||
      !current.isConnected ||
      (group?.contains(node) && !group.contains(current))
        ? node
        : current,
    );

    return () => {
      registeredAnchorsRef.current.delete(node);
      let replacement: HTMLElement | null = null;
      for (const candidate of registeredAnchorsRef.current) {
        if (candidate.isConnected) {
          replacement = candidate;
          break;
        }
      }
      // Hand over in the same update: an intermediate `null` unmounts the surface and drops the draft.
      setAnchor((current) => (current === node ? replacement : current));
    };
  });

  const startEditing = useStableCallback(
    (
      forwardedAnchorRef: React.RefObject<HTMLElement | null>,
      occurrence: SchedulerRenderableEventOccurrence,
      event?: Event,
      stableAnchor?: HTMLElement | null,
    ) => {
      const isCreating = schedulerOccurrencePlaceholderSelectors.isCreating(store.state);
      const isReadOnly = schedulerEventSelectors.isReadOnly(store.state, occurrence.id);
      const started = store.startEditing(
        occurrence,
        getInitialEditingMode(surface, { isCreating, isReadOnly }),
        event,
        forwardedAnchorRef.current ?? undefined,
        stableAnchor ?? undefined,
      );
      if (started) {
        // Batched with the store write above, so the surface never renders anchored to `null`.
        setAnchor(forwardedAnchorRef.current);
        stableAnchorRef.current = stableAnchor ?? null;
        groupRef.current =
          forwardedAnchorRef.current?.parentElement?.closest<HTMLElement>(
            `[tabindex], .${eventCalendarClasses.agendaViewRow}`,
          ) ?? null;
      }
      return started;
    },
  );

  const contextValue = React.useMemo<EventEditingContextValue>(
    () => ({
      startEditing,
      stopEditing: store.stopEditing,
      anchor,
      registerAnchor,
      stableAnchorRef,
    }),
    [startEditing, store, anchor, registerAnchor],
  );

  return (
    <EventEditingContext.Provider value={contextValue}>{children}</EventEditingContext.Provider>
  );
}

/**
 * Ref, anchoring, and `startEditing` wiring shared by every trigger that edits an occurrence
 * (`EventEditingTrigger` below and `EventContextMenuTrigger`), so they stay in lockstep instead of
 * duplicating the re-anchoring effect.
 */
export function useEventEditingTriggerProps(
  occurrence: SchedulerRenderableEventOccurrence,
  options: { onEditingCanceled?: () => void; stableAnchor?: HTMLElement | null } = {},
) {
  const { onEditingCanceled, stableAnchor } = options;
  const ref = React.useRef<HTMLElement | null>(null);
  const store = useSchedulerStoreContext();
  const { startEditing, registerAnchor } = useEventEditingContext();

  const isEdited = useStore(store, schedulerOtherSelectors.isEditedOccurrence, occurrence.key);

  // Several triggers can render the same occurrence at once (month cell + "+N more" popover,
  // multi-day rows). Each offers itself as the anchor while it is mounted.
  useIsoLayoutEffect(() => {
    const node = ref.current;
    if (!isEdited || node === null) {
      return undefined;
    }
    return registerAnchor(node);
  }, [isEdited, registerAnchor]);

  return {
    ref,
    onClick: (event: React.MouseEvent<HTMLElement>) => {
      // A link or a button rendered inside the event keeps its own clicks.
      if (isEventFromNestedInteractiveElement(event)) {
        return;
      }
      const started = startEditing(ref, occurrence, event.nativeEvent, stableAnchor);
      if (!started) {
        onEditingCanceled?.();
      }
    },
  };
}

/**
 * Wraps an element so activating it edits its occurrence and opens the editing surface. Works for
 * both the desktop dialog and the compact drawer.
 */
export function EventEditingTrigger(props: EventEditingTriggerProps) {
  const { occurrence, onClick, onEditingCanceled, stableAnchor, children } = props;
  const editing = useEventEditingTriggerProps(occurrence, { onEditingCanceled, stableAnchor });

  return React.cloneElement(children as React.ReactElement<any>, {
    ref: editing.ref,
    onClick: (event: React.MouseEvent<HTMLElement>) => {
      onClick?.(event);
      editing.onClick(event);
    },
  });
}

/**
 * Compact (mobile) editing surface: reuses the backbone but renders no surface of its own. The
 * drawer is rendered in-flow by `CompactDayTimeGrid`, reading editing state from the store.
 */
export function CompactEventEditingProvider(props: CompactEventEditingProviderProps) {
  return <EventEditingProvider surface="drawer">{props.children}</EventEditingProvider>;
}
