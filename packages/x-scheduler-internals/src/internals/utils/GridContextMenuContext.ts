'use client';
import * as React from 'react';

export interface GridContextMenuAnchorPosition {
  top: number;
  left: number;
}

export interface OpenGridContextMenuParameters {
  /**
   * The point the menu is anchored to.
   */
  anchorPosition: GridContextMenuAnchorPosition;
  /**
   * Starts the event creation flow at the date (and resource) the menu is opened for.
   * Not provided when event creation is disabled.
   */
  createEvent?: (event?: Event) => void;
  /**
   * Pastes the copied or cut event at the right-clicked date and resource, when allowed.
   */
  pasteEvent?: () => void;
  /** Whether the actions still apply after a controlled update. */
  isValid: () => boolean;
}

export interface GridContextMenuContextValue {
  /**
   * Opens the menu shown on right-click of the grid outside any event, or on Shift+F10 or the
   * Menu key while a cell is focused.
   */
  openMenu: (parameters: OpenGridContextMenuParameters) => void;
  /**
   * Whether the menu is open.
   */
  isMenuOpen: () => boolean;
}

/**
 * Provided by the styled layer, which renders the menu itself.
 * Without a provider, right-clicking the grid keeps the native browser behavior.
 */
export const GridContextMenuContext = React.createContext<GridContextMenuContextValue | undefined>(
  undefined,
);

export function useGridContextMenuContext(): GridContextMenuContextValue | undefined {
  return React.useContext(GridContextMenuContext);
}
