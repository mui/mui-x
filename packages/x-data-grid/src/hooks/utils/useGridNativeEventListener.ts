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
  const listener = useEventCallback(handler);
  const boundRef = React.useRef<{ target: HTMLElement; unbind: () => void } | null>(null);
  const isMountedRef = React.useRef(false);

  const bind = useEventCallback(() => {
    const targetElement = ref();

    if (!targetElement || !eventName || boundRef.current?.target === targetElement) {
      return;
    }

    boundRef.current?.unbind();
    logger.debug(`Binding native ${eventName} event`);
    targetElement.addEventListener(eventName, listener, options);

    boundRef.current = {
      target: targetElement,
      unbind: () => {
        logger.debug(`Clearing native ${eventName} event`);
        targetElement.removeEventListener(eventName, listener, options);
      },
    };
  });

  useGridEventPriority(apiRef, 'rootMount', () => {
    if (isMountedRef.current) {
      bind();
    }
  });

  React.useEffect(() => {
    isMountedRef.current = true;
    bind();

    return () => {
      isMountedRef.current = false;
      boundRef.current?.unbind();
      boundRef.current = null;
    };
  }, [bind]);
};
