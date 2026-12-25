'use client';
import * as React from 'react';
import Menu from '@mui/material/Menu';
import { useEventEditingStyledContext } from '../event-editing';
import { closingMenuHandlers } from '../../utils/focus-utils';
import { useGridContextMenuItems } from './GridContextMenuItems';
import type { GridContextMenuProps } from './GridContextMenu.types';

/**
 * The menu shown on right-click of the grid outside any event, or on Shift+F10 or the Menu key
 * while a cell is focused. Wraps `@mui/material/Menu`;
 * the opening logic lives in the headless `useEventCreationContextMenu`.
 */
export function GridContextMenu(props: GridContextMenuProps) {
  const { open, anchorPosition, createEvent, pasteEvent, onClose } = props;

  const { schedulerId, classes, localeText } = useEventEditingStyledContext();
  const items = useGridContextMenuItems({ createEvent, pasteEvent, onRequestClose: onClose });

  return (
    <Menu
      className={classes.gridContextMenu}
      id={schedulerId ? `${schedulerId}-grid-context-menu` : undefined}
      open={open}
      onClose={onClose}
      anchorReference="anchorPosition"
      anchorPosition={anchorPosition}
      // The Menu key can fire `contextmenu` once focus is already in the menu (on key up on Windows).
      onContextMenu={(event) => event.preventDefault()}
      slotProps={{
        list: {
          'aria-label': localeText.gridContextMenuAriaLabel,
          ...(!open && closingMenuHandlers),
        },
      }}
    >
      {items}
    </Menu>
  );
}
