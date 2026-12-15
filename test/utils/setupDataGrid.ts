import { afterEach, vi } from 'vitest';
import { cleanup } from '@mui/internal-test-utils/createRenderer';
import { unstable_resetCleanupTracking } from '@mui/x-data-grid';
import { isJSDOM } from './skipIf';

// Only registered by the Data Grid projects. Loading `@mui/x-data-grid` evaluates the whole
// grid source graph (~650 modules plus `@mui/material`), so keeping it out of the shared
// `setupVitest.ts` avoids pulling it into every other project's browser page.
// `@mui/x-data-grid-pro` re-exports `@mui/x-data-grid/hooks`, so it shares this exact
// registry and does not need a second reset.
afterEach(() => {
  // Unmount before the shared teardown flushes fake timers. Otherwise a debounced
  // grid update can schedule a jsdom frame that is lost when real timers resume,
  // leaving requestAnimationFrame stuck for subsequent tests in the same worker.
  if (isJSDOM && vi.isFakeTimers()) {
    cleanup();
  }
  unstable_resetCleanupTracking();
});
