'use client';
import type * as React from 'react';
import type {
  SchedulerEvent,
  SchedulerEventCreationConfig,
  SchedulerEventPasteProperties,
} from '../../models';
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
import { getVisibleCenter, isContextMenuKey } from './dom-utils';
import { useGridContextMenuContext } from './GridContextMenuContext';
import { EVENT_CREATION_EXCLUDED_TARGET_SELECTOR } from './useEventCreation';
import type { CreationPlaceholderFields, GetCreationPlaceholderParams } from './useEventCreation';

function getPasteChanges(
  store: SchedulerStoreInContext<any, any>,
  fields: CreationPlaceholderFields,
  targetAllDay: boolean | undefined,
  pasteStart = fields.start,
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
    changes.allDay = allDay;
  }

  let start = pasteStart;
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
    const overridesReadOnlyDestination =
      copiedEvent.action === 'cut' && original.modelInBuiltInFormat.readOnly === false;
    if (
      !overridesReadOnlyDestination &&
      schedulerResourceSelectors.isResourceReadOnly(store.state, fields.resourceId)
    ) {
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
      Object.assign(changes, getResourceChange(resource, sourceResourceId, fields.resourceId));
    }
  }

  return changes;
}

/**
 * Returns the handlers that open the grid context menu when the grid is right-clicked outside
 * any event, or when Shift+F10 or the Menu key is pressed while the cell is focused.
 *
 * Both actions use the same destination. Read it when the menu opens so that pointer
 * coordinates and the focused cell are still available, even when creation is disabled.
 *
 * The menu does not open (and the native browser menu stays) when it would be empty, on a coarse
 * pointer (like the event context menu), or when the right-click targets an event (including a
 * read-only event link, whose native link menu is kept) or a button.
 */
export function useEventCreationContextMenu(parameters: {
  creationConfig: SchedulerEventCreationConfig | false;
  getPointerTarget: (params: GetCreationPlaceholderParams) => {
    fields: CreationPlaceholderFields;
    pasteStart?: number;
  };
  getKeyboardPlaceholder: (
    params: Omit<GetCreationPlaceholderParams, 'event'>,
  ) => CreationPlaceholderFields;
  addPropertiesToDroppedEvent?: () => Partial<SchedulerEvent>;
  isTargetValid?: () => boolean;
}): {
  onContextMenu?: React.MouseEventHandler<HTMLDivElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
} {
  const {
    creationConfig,
    getPointerTarget,
    getKeyboardPlaceholder,
    addPropertiesToDroppedEvent,
    isTargetValid,
  } = parameters;
  const store = useSchedulerStoreContext();
  const menuContext = useGridContextMenuContext();

  if (!menuContext) {
    return {};
  }

  const openMenu = (
    event: React.MouseEvent<HTMLDivElement> | React.KeyboardEvent<HTMLDivElement>,
  ) => {
    const { copiedEvent } = store.state;
    if (creationConfig === false && !copiedEvent) {
      return;
    }

    const timezone = schedulerOtherSelectors.displayTimezone(store.state);
    const visibleTimestamp = schedulerOtherSelectors.visibleTimestamp(store.state);
    const params = { creationConfig: creationConfig || DEFAULT_EVENT_CREATION_CONFIG, timezone };
    const { fields, pasteStart } =
      'key' in event
        ? { fields: getKeyboardPlaceholder(params) }
        : getPointerTarget({ ...params, event });

    let createEvent: ((nativeEvent?: Event) => void) | undefined;
    if (creationConfig !== false) {
      createEvent = (nativeEvent?: Event) => {
        store.setOccurrencePlaceholder({ type: 'creation', ...fields }, nativeEvent);
      };
    }

    const targetAllDay = copiedEvent ? addPropertiesToDroppedEvent?.().allDay : undefined;
    const getChanges = () => getPasteChanges(store, fields, targetAllDay, pasteStart);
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
      const currentConfig = schedulerEventSelectors.creationConfigForTarget(
        state,
        fields.surfaceType === 'day-grid' || fields.allDay === true,
        fields.resourceId,
      );
      const targetRemoved =
        fields.resourceId != null &&
        !schedulerResourceSelectors.processedResource(state, fields.resourceId);

      if (
        schedulerOtherSelectors.visibleTimestamp(state) !== visibleTimestamp ||
        schedulerOtherSelectors.displayTimezone(state) !== timezone ||
        (currentConfig && currentConfig.duration) !== (creationConfig && creationConfig.duration) ||
        (currentConfig && currentConfig.durationUnit) !==
          (creationConfig && creationConfig.durationUnit) ||
        targetRemoved ||
        isTargetValid?.() === false
      ) {
        return false;
      }

      return !pasteEvent || (state.copiedEvent === copiedEvent && canPaste());
    };

    event.preventDefault();
    menuContext.openMenu({
      anchorPosition:
        'key' in event
          ? getVisibleCenter(event.currentTarget)
          : { top: event.clientY - 4, left: event.clientX - 2 },
      createEvent,
      pasteEvent,
      isValid,
    });
  };

  const onContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    // The browser can still fire `contextmenu` for the key that just opened the menu.
    if (menuContext.isMenuOpen()) {
      event.preventDefault();
      return;
    }
    // An event's own context menu already handled it.
    if (event.defaultPrevented || isCoarsePointer()) {
      return;
    }
    const target = event.target as HTMLElement;
    if (target !== event.currentTarget && target.closest(EVENT_CREATION_EXCLUDED_TARGET_SELECTOR)) {
      return;
    }

    openMenu(event);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.target !== event.currentTarget ||
      event.defaultPrevented ||
      !isContextMenuKey(event) ||
      isCoarsePointer()
    ) {
      return;
    }

    openMenu(event);
  };

  return { onContextMenu, onKeyDown };
}
