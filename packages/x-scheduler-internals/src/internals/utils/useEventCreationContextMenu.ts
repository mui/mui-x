'use client';
import type * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import type { SchedulerEvent, SchedulerEventPasteProperties } from '../../models';
import type { SchedulerStoreInContext } from '../../use-scheduler-store-context';
import { DEFAULT_EVENT_CREATION_CONFIG } from '../../constants';
import { useSchedulerStoreContext } from '../../use-scheduler-store-context';
import {
  schedulerEventSelectors,
  schedulerOtherSelectors,
  schedulerResourceSelectors,
} from '../../scheduler-selectors';
import { getEventResourceIds, getResourceChange } from './event-utils';
import {
  getStartOfDayMs,
  moveTimestampToPlainDate,
  toPlainDate,
} from './plain-date-utils/timeZone';
import { isCoarsePointer } from './pointer-utils';
import { useGridContextMenuContext } from './GridContextMenuContext';
import { EVENT_CREATION_EXCLUDED_TARGET_SELECTOR } from './useEventCreation';
import type { CreationPlaceholderFields, GetCreationPlaceholderParams } from './useEventCreation';

function getPasteChanges(
  store: SchedulerStoreInContext<any, any>,
  fields: CreationPlaceholderFields,
  targetAllDay: boolean | undefined,
): SchedulerEventPasteProperties | null {
  const { copiedEvent, displayTimezone } = store.state;
  const original = schedulerEventSelectors.processedEvent(store.state, copiedEvent?.id);
  if (!copiedEvent || !original) {
    return null;
  }

  // Like a drop, only the all-day row and time columns force a change of event type.
  const allDay = targetAllDay ?? original.allDay ?? false;
  const changes: SchedulerEventPasteProperties = {};
  if (allDay !== (original.allDay ?? false)) {
    if (!schedulerEventSelectors.canWriteEventProperty(store.state, 'allDay')) {
      return null;
    }
    changes.allDay = allDay;
  }

  let start = fields.start;
  if (allDay) {
    start = getStartOfDayMs(start, displayTimezone);
  } else if (fields.surfaceType === 'day-grid') {
    // A month cell picks a date but leaves the meeting's time of day alone.
    start = moveTimestampToPlainDate(
      original.start.epochMilliseconds,
      toPlainDate(start, displayTimezone),
      displayTimezone,
    );
  }
  changes.start = new Date(start);

  if (fields.resourceId != null) {
    // The clicked row can be a secondary resource, which the store's primary check won't see.
    if (schedulerResourceSelectors.isResourceReadOnly(store.state, fields.resourceId)) {
      return null;
    }

    const { resource } = original;
    const { sourceResourceId } = copiedEvent;

    // A refresh can remove the selected row or change the remaining resources to a single ID.
    if (sourceResourceId != null && !getEventResourceIds(resource).includes(sourceResourceId)) {
      return null;
    }
    if (sourceResourceId == null && Array.isArray(resource)) {
      return null;
    }

    const currentResourceId = Array.isArray(resource) ? sourceResourceId : resource;
    if (currentResourceId !== fields.resourceId) {
      if (!schedulerEventSelectors.canWriteEventProperty(store.state, 'resource')) {
        return null;
      }
      Object.assign(changes, getResourceChange(resource, sourceResourceId, fields.resourceId));
    }
  }

  return changes;
}

/**
 * Returns the `onContextMenu` handler that opens the grid context menu when the grid is
 * right-clicked outside any event.
 *
 * Takes the same `getCreationPlaceholder` as `useEventCreation`: the placeholder fields are read
 * when the menu opens, so the "New event" action creates the event at the right-clicked date,
 * time and resource, even though it runs later, once the item is clicked.
 *
 * The menu does not open (and the native browser menu stays) when it would be empty, on a coarse
 * pointer (like the event context menu), or when the right-click targets an event (including a
 * read-only event link, whose native link menu is kept) or a button.
 */
export function useEventCreationContextMenu(
  getCreationPlaceholder: (params: GetCreationPlaceholderParams) => CreationPlaceholderFields,
  addPropertiesToDroppedEvent?: () => Partial<SchedulerEvent>,
): { onContextMenu?: React.MouseEventHandler<HTMLDivElement> } {
  const store = useSchedulerStoreContext();
  const creationConfig = useStore(store, schedulerEventSelectors.creationConfig);
  const menuContext = useGridContextMenuContext();

  if (!menuContext) {
    return {};
  }

  const onContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    // An event's own context menu already handled it.
    if (event.defaultPrevented || isCoarsePointer()) {
      return;
    }
    const target = event.target as HTMLElement;
    if (target !== event.currentTarget && target.closest(EVENT_CREATION_EXCLUDED_TARGET_SELECTOR)) {
      return;
    }

    const { copiedEvent } = store.state;
    if (creationConfig === false && copiedEvent?.action !== 'cut') {
      return;
    }

    const timezone = schedulerOtherSelectors.displayTimezone(store.state);
    const visibleTimestamp = schedulerOtherSelectors.visibleTimestamp(store.state);
    const fields = getCreationPlaceholder({
      event,
      creationConfig: creationConfig || DEFAULT_EVENT_CREATION_CONFIG,
      timezone,
    });

    let createEvent: ((nativeEvent?: Event) => void) | undefined;
    if (creationConfig !== false) {
      createEvent = (nativeEvent?: Event) => {
        store.setOccurrencePlaceholder({ type: 'creation', ...fields }, nativeEvent);
      };
    }

    const targetAllDay = copiedEvent ? addPropertiesToDroppedEvent?.().allDay : undefined;
    const getChanges = () => getPasteChanges(store, fields, targetAllDay);
    const canPaste = () => {
      const changes = getChanges();
      return changes != null && store.canPasteEvent(changes);
    };

    let pasteEvent: (() => void) | undefined;
    if (copiedEvent && canPaste()) {
      pasteEvent = () => {
        const changes = getChanges();
        if (changes) {
          store.pasteEvent(changes);
        }
      };
    }

    if (!createEvent && !pasteEvent) {
      return;
    }

    // Parents can recreate the same events and resources. Recheck the actual target and actions.
    const isValid = () => {
      const state = store.state;
      const currentConfig = schedulerEventSelectors.creationConfig(state);
      const targetRemoved =
        fields.resourceId != null &&
        !schedulerResourceSelectors.processedResource(state, fields.resourceId);

      if (
        schedulerOtherSelectors.visibleTimestamp(state) !== visibleTimestamp ||
        schedulerOtherSelectors.displayTimezone(state) !== timezone ||
        (currentConfig && currentConfig.duration) !== (creationConfig && creationConfig.duration) ||
        targetRemoved
      ) {
        return false;
      }

      return !pasteEvent || (state.copiedEvent === copiedEvent && canPaste());
    };

    event.preventDefault();
    menuContext.openMenu({
      anchorPosition: { top: event.clientY - 4, left: event.clientX - 2 },
      createEvent,
      pasteEvent,
      isValid,
    });
  };

  return { onContextMenu };
}
