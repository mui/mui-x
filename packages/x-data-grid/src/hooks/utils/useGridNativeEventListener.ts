'use client';
import * as React from 'react';
import useEventCallback from '@mui/utils/useEventCallback';
import type { RefObject } from '@mui/x-internals/types';
import { useGridLogger } from './useGridLogger';
import type { GridPrivateApiCommon } from '../../models/api/gridApiCommon';
import { useGridEventPriority } from './useGridEvent';

export const useGridNativeEventListener = <
  PrivateApi extends GridPrivateApiCommon,
  K extends keyof HTMLElementEventMap,
>(
  apiRef: RefObject<PrivateApi>,
  ref: () => HTMLElement | undefined | null,
  eventName: K,
  handler: (event: HTMLElementEventMap[K]) => any,
  options?: AddEventListenerOptions,
) => {
  const logger = useGridLogger(apiRef, 'useNativeEventListener');
  // The event manager ignores what a `rootMount` handler returns, so the removal is kept here
  // and run on unmount. It matters when the target outlives the grid, like the document.
  const cleanupRef = React.useRef<(() => void) | null>(null);

  const bind = useEventCallback(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;

    const targetElement = ref();

    if (!targetElement || !eventName) {
      return;
    }

    logger.debug(`Binding native ${eventName} event`);
    targetElement.addEventListener(eventName, handler, options);

    cleanupRef.current = () => {
      logger.debug(`Clearing native ${eventName} event`);
      targetElement.removeEventListener(eventName, handler, options);
    };
  });

  useGridEventPriority(apiRef, 'rootMount', bind);

  React.useEffect(() => {
    // StrictMode runs the cleanup below and remounts without publishing `rootMount` again,
    // so bind here when the root is already mounted.
    if (!cleanupRef.current) {
      bind();
    }
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [bind]);
};
