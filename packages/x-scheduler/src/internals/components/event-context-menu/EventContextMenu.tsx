'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import Menu from '@mui/material/Menu';
import { useEventEditingStyledContext } from '../event-editing';
import { closingMenuHandlers, isFocusLostWith } from '../../utils/focus-utils';
import { useEventContextMenuItems } from './EventContextMenuItems';
import type { EventContextMenuProps } from './EventContextMenu.types';

/**
 * The menu shown on right-click of an event, or on Shift+F10 or the Menu key while it is focused.
 * Wraps `@mui/material/Menu`; the item logic lives in `useEventContextMenuItems`.
 */
export function EventContextMenu(props: EventContextMenuProps) {
  const {
    open,
    occurrence,
    anchorEl,
    anchorPosition,
    onEditingCanceled,
    stableAnchor,
    getFocusFallback,
    onClose,
  } = props;

  const { schedulerId, classes, localeText } = useEventEditingStyledContext();
  const items = useEventContextMenuItems({
    occurrence,
    anchorEl,
    onRequestClose: onClose,
    sourceResourceId: props.sourceResourceId,
    onEditingCanceled,
    stableAnchor,
  });

  // If a permission change removes the focused action, return focus to the event.
  // Otherwise focus falls back to the menu paper, where arrow keys no longer work.
  const focusedItemRef = React.useRef<HTMLElement | null>(null);
  useIsoLayoutEffect(() => {
    if (!open) {
      focusedItemRef.current = null;
    } else if (focusedItemRef.current?.isConnected === false) {
      onClose();
    }
  }, [open, items, onClose]);

  // The menu restores focus to the element focused when it opened, which fails once the event has
  // unmounted.
  const handleExited = (paper: HTMLElement) => {
    if (anchorEl.isConnected || !isFocusLostWith(paper)) {
      return;
    }
    getFocusFallback?.()?.focus({ preventScroll: true });
  };

  return (
    <Menu
      className={classes.eventContextMenu}
      id={schedulerId ? `${schedulerId}-event-context-menu` : undefined}
      open={open}
      onClose={onClose}
      anchorReference={anchorPosition ? 'anchorPosition' : 'anchorEl'}
      anchorPosition={anchorPosition ?? undefined}
      anchorEl={anchorPosition ? undefined : anchorEl}
      // The Menu key can fire `contextmenu` once focus is already in the menu (on key up on Windows).
      onContextMenu={(event) => event.preventDefault()}
      slotProps={{
        list: {
          'aria-label': localeText.eventContextMenuAriaLabel,
          ...(!open && closingMenuHandlers),
          onFocus: (event: React.FocusEvent<HTMLElement>) => {
            focusedItemRef.current = event.target;
          },
        },
        transition: { onExited: handleExited },
      }}
    >
      {items}
    </Menu>
  );
}
