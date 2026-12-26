import type * as React from 'react';
import type { GridContextMenuAnchorPosition } from '@mui/x-scheduler-internals/internals';

export interface GridContextMenuProviderProps {
  children: React.ReactNode;
}

export interface GridContextMenuProps {
  open: boolean;
  anchorPosition: GridContextMenuAnchorPosition;
  /**
   * Starts the event creation flow at the date (and resource) the menu is opened for.
   * The "New event" item is not rendered when it is not provided.
   */
  createEvent?: (event?: Event) => void;
  /**
   * Pastes the copied or cut event at the right-clicked date and resource, when allowed.
   */
  pasteEvent?: () => void;
  onClose: () => void;
}
