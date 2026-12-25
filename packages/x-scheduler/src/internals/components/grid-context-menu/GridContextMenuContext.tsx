'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useSchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { GridContextMenuContext } from '@mui/x-scheduler-internals/internals';
import type {
  GridContextMenuContextValue,
  OpenGridContextMenuParameters,
} from '@mui/x-scheduler-internals/internals';
import { GridContextMenu } from './GridContextMenu';
import type { GridContextMenuProviderProps } from './GridContextMenu.types';

interface GridContextMenuState extends OpenGridContextMenuParameters {
  open: boolean;
}

/**
 * Renders the grid context menu and provides the headless `GridContextMenuContext` that the grid
 * cells, columns and rows open it through.
 */
export function GridContextMenuProvider(props: GridContextMenuProviderProps) {
  const { children } = props;
  const store = useSchedulerStoreContext();
  const [state, setState] = React.useState<GridContextMenuState | null>(null);
  const isValid = useStore(store, () => !state?.open || state.isValid());

  const openMenu = useStableCallback((parameters: OpenGridContextMenuParameters) => {
    setState({
      open: true,
      ...parameters,
    });
  });

  // Keep the actions and position while closing so the menu's exit transition can play.
  const closeMenu = useStableCallback(() => {
    setState((prev) => (prev?.open ? { ...prev, open: false } : prev));
  });

  React.useEffect(() => {
    if (!isValid) {
      closeMenu();
    }
  }, [isValid, closeMenu]);

  const isMenuOpen = useStableCallback(() => state?.open ?? false);

  const contextValue = React.useMemo<GridContextMenuContextValue>(
    () => ({ openMenu, isMenuOpen }),
    [openMenu, isMenuOpen],
  );

  return (
    <GridContextMenuContext.Provider value={contextValue}>
      {children}
      {state && (
        <GridContextMenu
          open={state.open && isValid}
          anchorPosition={state.anchorPosition}
          createEvent={state.createEvent}
          pasteEvent={state.pasteEvent}
          onClose={closeMenu}
        />
      )}
    </GridContextMenuContext.Provider>
  );
}
