import * as ReactDOMServer from 'react-dom/server';
import { createRenderer, fireEvent } from '@mui/internal-test-utils';
import { vi, describe, it, expect } from 'vitest';
import { useGridNativeEventListener } from './useGridNativeEventListener';

describe('useGridNativeEventListener', () => {
  const { render } = createRenderer();

  function setup() {
    const rootMountListeners = new Set<(root: HTMLElement, event: object) => void>();
    const apiRef = {
      current: {
        getLogger: () => ({ debug: () => {} }),
        subscribeEvent: (_: string, listener: (root: HTMLElement, event: object) => void) => {
          rootMountListeners.add(listener);
          return () => rootMountListeners.delete(listener);
        },
      },
    };
    const target: { current: HTMLElement | null } = { current: null };
    const handler = vi.fn();
    function Test() {
      useGridNativeEventListener(apiRef as any, () => target.current, 'click', handler);
      return null;
    }
    return { Test, target, handler, rootMountListeners };
  }

  it('should not subscribe to `rootMount` from a render that is not committed', () => {
    const { Test, rootMountListeners } = setup();
    ReactDOMServer.renderToString(<Test />);
    expect(rootMountListeners.size).to.equal(0);
  });

  it('should bind once the root is mounted, and clean up on unmount', () => {
    const { Test, target, handler, rootMountListeners } = setup();
    const { unmount } = render(<Test />);
    expect(rootMountListeners.size).to.equal(1);

    const root = document.createElement('div');
    target.current = root;
    rootMountListeners.forEach((listener) => listener(root, {}));
    fireEvent.click(root);
    expect(handler).toHaveBeenCalledTimes(1);

    unmount();
    expect(rootMountListeners.size).to.equal(0);
    fireEvent.click(root);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
