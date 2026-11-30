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
import {
  findAgendaDay,
  findSchedulerView,
  getFocusFallbackOwner,
  isFocusLostFor,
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
  // Where focus goes once the editing surface closes, when the surface doesn't give it back itself
  // (the drawer opens from a toolbar that is gone by then, and "Only this event" moves the
  // occurrence out of its series): the trigger it was opened from, else another trigger of the
  // edited occurrence, else the cell or row it was opened from.
  const focusFallbackRef = React.useRef<{
    trigger: HTMLElement;
    otherTriggers: HTMLElement[];
    owner: HTMLElement | null;
    agendaDay: HTMLElement | null;
  } | null>(null);
  const hasSurfaceOpenedRef = React.useRef(false);
  const editingMode = useStore(store, schedulerOtherSelectors.editingMode);

  React.useEffect(() => {
    if (editingMode === 'edit') {
      hasSurfaceOpenedRef.current = true;
    }
    if (editingMode != null) {
      return undefined;
    }
    const focusFallback = focusFallbackRef.current;
    const hasSurfaceOpened = hasSurfaceOpenedRef.current;
    focusFallbackRef.current = null;
    hasSurfaceOpenedRef.current = false;
    // An armed event that is disarmed has no surface to close.
    if (focusFallback == null || !hasSurfaceOpened) {
      return undefined;
    }
    const { trigger, otherTriggers, owner, agendaDay } = focusFallback;
    const group = owner ?? agendaDay;
    // Deferred: a dialog's focus trap pulls back any focus moved while it is still open.
    const timeout = setTimeout(() => {
      const connectedTriggers = [trigger, ...otherTriggers].filter((node) => node.isConnected);
      const target =
        // The one in the cell, row or day the surface was opened from, for an event rendered in several.
        connectedTriggers.find((node) => node === trigger || group?.contains(node)) ??
        connectedTriggers[0] ??
        owner;
      if (target != null && isFocusLostFor(target)) {
        target.focus({ preventScroll: true });
      }
    });
    return () => clearTimeout(timeout);
  }, [editingMode]);

  const registerAnchor = useStableCallback((node: HTMLElement) => {
    registeredAnchorsRef.current.add(node);
    focusFallbackRef.current?.otherTriggers.push(node);
    // Siblings only step in when there is nothing to anchor to.
    setAnchor((current) => (current === null || !current.isConnected ? node : current));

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
        const trigger = forwardedAnchorRef.current;
        // Not in a view in the "+N more" popover, which gives focus back itself.
        const view = trigger ? findSchedulerView(trigger) : null;
        focusFallbackRef.current =
          trigger && view
            ? {
                trigger,
                otherTriggers: [],
                owner: getFocusFallbackOwner(trigger, view),
                agendaDay: findAgendaDay(trigger),
              }
            : null;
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
