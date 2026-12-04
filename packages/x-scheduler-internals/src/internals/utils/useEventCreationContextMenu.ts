'use client';
import type * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useSchedulerStoreContext } from '../../use-scheduler-store-context';
import { schedulerEventSelectors, schedulerOtherSelectors } from '../../scheduler-selectors';
import { isCoarsePointer } from './pointer-utils';
import { useGridContextMenuContext } from './GridContextMenuContext';
import { EVENT_CREATION_EXCLUDED_TARGET_SELECTOR } from './useEventCreation';
import type { CreationPlaceholderFields, GetCreationPlaceholderParams } from './useEventCreation';

/** Shift+F10 or the Menu key, the keyboard shortcuts for a context menu. */
export function isContextMenuKey(event: React.KeyboardEvent) {
  return event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
}

/**
 * Returns the handlers that open the grid context menu when the grid is right-clicked outside
 * any event, or when Shift+F10 or the Menu key is pressed while the cell is focused.
 *
 * Takes the same `getCreationPlaceholder` as `useEventCreation`: the placeholder fields are read
 * when the menu opens, so the "New event" action creates the event at the right-clicked date,
 * time and resource, even though it runs later, once the item is clicked.
 * From the keyboard there is no pointer to read a time from, so "New event" runs
 * `createEventFromKeyboard`, the same creation as the cell's keyboard shortcut.
 *
 * The menu does not open (and the native browser menu stays) when it would be empty, on a coarse
 * pointer (like the event context menu), or when the right-click targets an event (including a
 * read-only event link, whose native link menu is kept) or a button.
 */
export function useEventCreationContextMenu(
  getCreationPlaceholder: (params: GetCreationPlaceholderParams) => CreationPlaceholderFields,
  createEventFromKeyboard?: (event?: Event) => void,
): {
  onContextMenu?: React.MouseEventHandler<HTMLDivElement>;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
} {
  const store = useSchedulerStoreContext();
  const creationConfig = useStore(store, schedulerEventSelectors.creationConfig);
  const menuContext = useGridContextMenuContext();

  if (!menuContext) {
    return {};
  }

  const onContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    // The browser can still fire `contextmenu` for the key that just opened the menu.
    if (menuContext.isMenuOpenForAnchor(event.currentTarget)) {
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

    let createEvent: ((nativeEvent?: Event) => void) | undefined;
    if (creationConfig !== false) {
      const fields = getCreationPlaceholder({
        event,
        creationConfig,
        timezone: schedulerOtherSelectors.displayTimezone(store.state),
      });
      createEvent = (nativeEvent?: Event) => {
        store.setOccurrencePlaceholder({ type: 'creation', ...fields }, nativeEvent);
      };
    }

    // Don't open an empty menu.
    if (!createEvent) {
      return;
    }

    event.preventDefault();
    menuContext.openMenu({
      anchorEl: event.currentTarget,
      anchorPosition: { top: event.clientY - 4, left: event.clientX - 2 },
      createEvent,
    });
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      event.target !== event.currentTarget ||
      event.defaultPrevented ||
      !isContextMenuKey(event) ||
      // Don't open an empty menu.
      !createEventFromKeyboard ||
      isCoarsePointer()
    ) {
      return;
    }

    event.preventDefault();
    // A time column is taller than the viewport: anchor the menu to the part of the cell in view.
    const rect = event.currentTarget.getBoundingClientRect();
    const viewportHeight = event.currentTarget.ownerDocument.documentElement.clientHeight;
    const visibleTop = Math.max(rect.top, 0);
    const visibleBottom = Math.max(Math.min(rect.bottom, viewportHeight), visibleTop);
    menuContext.openMenu({
      anchorEl: event.currentTarget,
      anchorPosition: {
        top: (visibleTop + visibleBottom) / 2,
        left: rect.left + rect.width / 2,
      },
      createEvent: createEventFromKeyboard,
    });
  };

  return { onContextMenu, onKeyDown };
}
