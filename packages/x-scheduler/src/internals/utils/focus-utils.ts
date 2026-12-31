'use client';
import * as React from 'react';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type {
  RecurringEventScope,
  SchedulerEventId,
  SchedulerRenderableEventOccurrence,
} from '@mui/x-scheduler-internals/models';
import { createStartOfPlainDate, isEventOccurrence } from '@mui/x-scheduler-internals/internals';
import type { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import type { EventCalendarStore } from '@mui/x-scheduler-internals/use-event-calendar';
import type { SchedulerStoreInContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { eventCalendarClasses } from '../../event-calendar/eventCalendarClasses';

// A closing menu is still mounted. Keep a second click from stealing the restored focus
// or running the command again during the exit transition.
export const closingMenuHandlers = {
  onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
  onClickCapture: (event: React.MouseEvent) => event.stopPropagation(),
};

// Both helpers pierce shadow roots, where `document.activeElement` stops at the host.

/** Whether focus is on the document, which is where it lands when the focused element unmounts. */
export function isFocusOnDocument(ownerDocument: Document): boolean {
  const focused = activeElement(ownerDocument);
  return focused === null || focused === ownerDocument.body;
}

/**
 * Whether focus goes away with `container` when it unmounts: it is on the document, or inside
 * `container`.
 */
export function isFocusLostWith(container: HTMLElement): boolean {
  const ownerDocument = container.ownerDocument;
  return isFocusOnDocument(ownerDocument) || contains(container, activeElement(ownerDocument));
}

/**
 * Whether focus has to be given to `target` for it not to be lost: it is on the document, or inside
 * a modal of the scheduler (`data-scheduler-modal`) that `target` is not part of, which loses it
 * once it is done closing. Focus inside any other modal belongs to the app.
 */
export function isFocusLostFor(target: HTMLElement): boolean {
  const ownerDocument = target.ownerDocument;
  if (isFocusOnDocument(ownerDocument)) {
    return true;
  }
  const modal = activeElement(ownerDocument)?.closest('[data-scheduler-modal]');
  return modal != null && !contains(modal, target);
}

export function openDayAndFocus<TEvent extends object, TResource extends object>(
  store: EventCalendarStore<TEvent, TResource>,
  day: BaseTemporal.PlainDate,
  event: React.MouseEvent<HTMLElement>,
) {
  const content = event.currentTarget.closest(`.${eventCalendarClasses.content}`);
  const openingDay = store.state.view !== 'day';
  store.switchToDay(createStartOfPlainDate(day, store.state.displayTimezone), event);

  if (openingDay && content) {
    // Wait for the date button to unmount and for a controlled calendar to apply its view.
    queueMicrotask(() => {
      if (
        !content.isConnected ||
        content.getAttribute('data-view') !== 'day' ||
        !day.equals(schedulerOtherSelectors.visiblePlainDate(store.state)) ||
        !isFocusOnDocument(content.ownerDocument)
      ) {
        return;
      }
      const firstEvent = content.querySelector<HTMLElement>(
        `.${eventCalendarClasses.dayGridEvent}, .${eventCalendarClasses.timeGridEvent}`,
      );
      const target = firstEvent ?? content.querySelector<HTMLElement>('[role="gridcell"]');
      target?.focus({ preventScroll: true });
    });
  }
}

const VIEW_SELECTOR = `[role="grid"], [role="treegrid"], .${eventCalendarClasses.agendaView}`;
const AGENDA_EVENT_SELECTOR = `.${eventCalendarClasses.agendaViewEventListItem} [tabindex]`;

interface AgendaFallbackCandidate {
  element: HTMLElement;
  eventId: string;
  occurrenceTimestamp: number;
  isAfter: boolean;
}

/**
 * Snapshot captured by `captureFocusFallback`. A delete resolves it with `resolveFocusFallback`
 * once its actual scope is known (`null` for a non-recurring delete, which has none to pick), an
 * edit that moves the occurrence (`EventEditingProvider`) with `resolveConnectedFocusFallback`.
 */
export interface FocusFallbackSnapshot {
  owner: HTMLElement | null;
  eventId: string;
  occurrenceTimestamp: number;
  candidates: AgendaFallbackCandidate[];
}

/**
 * Snapshots where focus should go once `element` (an occurrence of `eventId`, started at
 * `occurrenceTimestamp`) is removed, by a delete or by an edit that moves the occurrence: the cell
 * or row it lives in (`owner`), or in the agenda every other row's identity (`data-event-id`,
 * `data-occurrence-timestamp` — both rendered by `EventItemCard`) and position relative to
 * `element` (`candidates`). `null` when `element` has no scheduler view to fall back within.
 *
 * Captured before the delete is requested: a row can still be connected when the delete resolves
 * (a `dataSource`'s `persistEvents` pending), and a recurring delete's scope isn't picked yet
 * either, so DOM state at that later point can't tell a row that's leaving apart from a surviving
 * one — identity, captured now, can.
 */
export function captureFocusFallback(
  element: HTMLElement,
  eventId: SchedulerEventId,
  occurrenceTimestamp: number,
): FocusFallbackSnapshot | null {
  const view = element.closest<HTMLElement>(VIEW_SELECTOR);
  if (view == null) {
    return null;
  }

  const owner = element.parentElement?.closest<HTMLElement>('[tabindex]');
  const candidates = Array.from(view.querySelectorAll<HTMLElement>(AGENDA_EVENT_SELECTOR))
    .filter((candidate) => candidate !== element)
    .map((candidate) => ({
      element: candidate,
      eventId: candidate.getAttribute('data-event-id') ?? '',
      occurrenceTimestamp: Number(candidate.getAttribute('data-occurrence-timestamp')),
      isAfter: element.compareDocumentPosition(candidate) === Node.DOCUMENT_POSITION_FOLLOWING,
    }));

  return {
    owner: owner != null && view.contains(owner) ? owner : null,
    eventId: String(eventId),
    occurrenceTimestamp,
    candidates,
  };
}

/**
 * Picks the fallback out of a `captureFocusFallback` snapshot once the delete's actual scope is
 * known: the owning cell or row if there is one, else in the agenda the next surviving row, else
 * the previous one — skipping only the rows `scope` says are also gone, not every row of the
 * same event.
 * - `null` (a non-recurring delete, which has no scope dialog) or `"all"`: every row of the
 *   event.
 * - `"only-this"`: only the deleted occurrence's own row(s) (same event, same start).
 * - `"this-and-following"`: the deleted occurrence's row(s) and every later one in the series.
 */
export function resolveFocusFallback(
  snapshot: FocusFallbackSnapshot,
  scope: RecurringEventScope | null,
): HTMLElement | null {
  if (snapshot.owner != null) {
    return snapshot.owner;
  }

  return pickNearestCandidate(
    snapshot.candidates.filter((candidate) => !isRemovedByDelete(candidate, snapshot, scope)),
  );
}

type OccurrenceIdentity = Pick<FocusFallbackSnapshot, 'eventId' | 'occurrenceTimestamp'>;

function getOccurrenceIdentity(occurrence: SchedulerRenderableEventOccurrence): OccurrenceIdentity {
  return {
    eventId: String(occurrence.id),
    occurrenceTimestamp: getOccurrenceTimestamp(occurrence),
  };
}

/** Whether deleting `deleted` with `scope` also removes `occurrence`. */
function isRemovedByDelete(
  occurrence: OccurrenceIdentity,
  deleted: OccurrenceIdentity,
  scope: RecurringEventScope | null,
): boolean {
  if (occurrence.eventId !== deleted.eventId) {
    return false;
  }
  if (scope === 'only-this') {
    return occurrence.occurrenceTimestamp === deleted.occurrenceTimestamp;
  }
  if (scope === 'this-and-following') {
    return occurrence.occurrenceTimestamp >= deleted.occurrenceTimestamp;
  }
  return true;
}

/** The next of `survivors` after the removed element, else the previous one. */
function pickNearestCandidate(survivors: AgendaFallbackCandidate[]): HTMLElement | null {
  return (
    survivors.find((candidate) => candidate.isAfter)?.element ??
    survivors.filter((candidate) => !candidate.isAfter).pop()?.element ??
    null
  );
}

/**
 * `resolveFocusFallback` once the removal has already landed: the rows still in the document are
 * exactly the ones that survived it, so every one of them is a candidate — including the other
 * occurrences of the same event, unlike a scope-less `resolveFocusFallback`.
 */
export function resolveConnectedFocusFallback(snapshot: FocusFallbackSnapshot): HTMLElement | null {
  if (snapshot.owner != null) {
    return snapshot.owner;
  }
  return pickNearestCandidate(
    snapshot.candidates.filter((candidate) => candidate.element.isConnected),
  );
}

/** The start `captureFocusFallback` identifies an occurrence's rows by. */
export function getOccurrenceTimestamp(occurrence: SchedulerRenderableEventOccurrence): number {
  return isEventOccurrence(occurrence) ? occurrence.start.epochMilliseconds : 0;
}

/**
 * Moves focus to the fallback of the element in `ref` (rendering `occurrence`) when it unmounts
 * while focused, e.g. once its event is removed through a controlled `events` prop. Without it,
 * focus is lost to the document.
 *
 * Runs in a layout cleanup, which React calls before detaching the element, so the fallback is
 * captured while the element is still in place; focus moves once the commit is done.
 */
export function useMoveFocusOutOnUnmount(
  ref: React.RefObject<HTMLElement | null>,
  occurrence: SchedulerRenderableEventOccurrence,
  enabled: boolean,
) {
  const occurrenceRef = React.useRef(occurrence);
  occurrenceRef.current = occurrence;

  useIsoLayoutEffect(() => {
    const node = ref.current;
    if (!enabled || node === null) {
      return undefined;
    }
    return () => {
      const ownerDocument = node.ownerDocument;
      if (!contains(node, activeElement(ownerDocument))) {
        return;
      }
      const snapshot = captureFocusFallback(
        node,
        occurrenceRef.current.id,
        getOccurrenceTimestamp(occurrenceRef.current),
      );
      if (snapshot === null) {
        return;
      }
      queueMicrotask(() => {
        // Still focused, or focus moved elsewhere in the meantime.
        if (!isFocusOnDocument(ownerDocument)) {
          return;
        }
        const focusFallback = resolveConnectedFocusFallback(snapshot);
        if (focusFallback?.isConnected) {
          focusFallback.focus({ preventScroll: true });
        }
      });
    };
  }, [ref, enabled]);
}

/**
 * Keeps focus on the element in `ref` when it is replaced by another one while focused, e.g. once
 * its event becomes a link. Both elements share `wasFocusedRef`, owned by a parent that stays
 * mounted.
 */
export function useKeepFocusOnReplacement(
  ref: React.RefObject<HTMLElement | null>,
  wasFocusedRef: React.RefObject<boolean>,
  enabled: boolean,
) {
  useIsoLayoutEffect(() => {
    const node = ref.current;
    if (!enabled || node === null) {
      return undefined;
    }
    if (wasFocusedRef.current) {
      // eslint-disable-next-line react-compiler/react-compiler -- a ref shared by both elements
      wasFocusedRef.current = false;
      node.focus({ preventScroll: true });
    }
    return () => {
      wasFocusedRef.current = contains(node, activeElement(node.ownerDocument));
    };
  }, [ref, wasFocusedRef, enabled]);
}

/**
 * Deletes `occurrence`. Once the delete applies, stops editing if it removed the edited occurrence,
 * and moves focus to the fallback of `anchor` (the element it was opened from).
 */
export function deleteOccurrenceAndRestoreFocus(
  store: SchedulerStoreInContext<any, any>,
  occurrence: SchedulerRenderableEventOccurrence,
  anchor: HTMLElement | null | undefined,
) {
  const snapshot = anchor
    ? captureFocusFallback(anchor, occurrence.id, getOccurrenceTimestamp(occurrence))
    : null;

  store.deleteOccurrence(occurrence, (pickedScope) => {
    const scope = pickedScope ?? null;
    const edited = schedulerOtherSelectors.editingOccurrence(store.state);
    if (
      edited !== null &&
      isRemovedByDelete(getOccurrenceIdentity(edited), getOccurrenceIdentity(occurrence), scope)
    ) {
      store.stopEditing();
    }
    const focusFallback = snapshot ? resolveFocusFallback(snapshot, scope) : null;
    // Deferred: a dialog's focus trap pulls back any focus moved while it is still mounted.
    setTimeout(() => focusFallback?.focus());
  });
}
