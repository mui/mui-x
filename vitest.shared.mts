import { resolve, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import type { CDPSession, Page } from '@playwright/test';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = resolve(CURRENT_DIR, './');

export const REACT_MAJOR = Number(
  createRequire(import.meta.url)('react/package.json').version.split('.')[0],
);

// React 17 has no `exports` map, so native ESM cannot resolve `react/jsx-runtime` in these packages.
export const react17InlineDeps = REACT_MAJOR < 18 ? [/@mui\//, /@base-ui\//] : [];

const pendingPrintFonts = new WeakMap<Page, { url: string; resolve: (fail: boolean) => void }>();
// Chromium clears an emulation when its CDP session detaches, so keep one session per page.
const cdpSessions = new WeakMap<Page, Promise<CDPSession>>();

export const alias = [
  // React 17 has no `react-dom/client`.
  ...(REACT_MAJOR < 18
    ? [
        {
          find: 'react-dom/client',
          replacement: resolve(WORKSPACE_ROOT, './test/reactDomClient17.js'),
        },
      ]
    : []),
  // Generates resolver aliases for all packages and their plans.
  ...[
    { lib: 'x-charts', plans: ['pro', 'premium'] },
    { lib: 'x-chat', plans: ['headless', 'unstyled'] },
    { lib: 'x-date-pickers', plans: ['pro'] },
    { lib: 'x-tree-view', plans: ['pro'] },
    { lib: 'x-data-grid', plans: ['pro', 'premium', 'generator'] },
    { lib: 'x-scheduler', plans: ['premium'] },
    { lib: 'x-scheduler-internals', plans: ['premium'] },
    { lib: 'x-agent-tools' },
    { lib: 'x-internals' },
    { lib: 'x-internal-gestures' },
    { lib: 'x-license' },
    { lib: 'x-telemetry' },
    { lib: 'x-virtualizer' },
  ].flatMap((v) => {
    return [
      {
        find: `@mui/${v.lib}`,
        replacement: resolve(WORKSPACE_ROOT, `./packages/${v.lib}/src`),
      },
      ...(v.plans ?? []).map((plan) => ({
        find: `@mui/${v.lib}-${plan}`,
        replacement: resolve(WORKSPACE_ROOT, `./packages/${v.lib}-${plan}/src`),
      })),
    ];
  }),
  // x-charts-vendor uses a build directory structure
  {
    find: /^@mui\/x-charts-vendor\/(.+)$/,
    replacement: resolve(WORKSPACE_ROOT, './packages/x-charts-vendor/build/$1'),
  },
  {
    find: 'test/utils',
    replacement: fileURLToPath(new URL('./test/utils', import.meta.url)),
  },
];

export default defineConfig({
  // If enabling babel plugins, ensure the tests in CI are stable
  // https://github.com/mui/mui-x/pull/18341
  plugins: [react()],
  // We seem to need both this and the `env` property below to make it work.
  define: {
    'process.env.NODE_ENV': '"test"',
    __ALLOW_TEST_LICENSES__: 'true',
  },
  resolve: {
    alias,
  },
  test: {
    setupFiles: [fileURLToPath(new URL('test/setupVitest.ts', import.meta.url))],
    // Inline so Vite resolves @mui/material's `react-transition-group/TransitionGroupContext`
    // directory import (legacy `main`/`module`, no `exports`), which native ESM rejects.
    // @TODO: Remove once https://github.com/mui/material-ui/pull/48645 is merged.
    server: {
      deps: {
        inline: [/@mui\/material/, /react-transition-group/, ...react17InlineDeps],
      },
    },
    // Required for some tests that contain early returns or conditional tests.
    passWithNoTests: true,
    benchmark: {
      // Benchmarks import source modules whose exports Vite's module runner wraps
      // in getters. The resulting warning is advisory and `vitest-fail-on-console`
      // turns it into a failure, so silence it.
      suppressExportGetterWarnings: true,
    },
    env: {
      NODE_ENV: 'test',
    },
    browser: {
      provider: playwright({
        launchOptions: {
          args: [
            // Enable GPU so WebGL2 is enabled in browser tests
            '--enable-gpu',
          ],
          // Required for tests which use scrollbars.
          ignoreDefaultArgs: ['--hide-scrollbars'],
        },
      }),
      viewport: { width: 1280, height: 800 },
      headless: true,
      screenshotFailures: false,
      commands: {
        async deferPrintFont({ page }) {
          const url = new URL(`/print-font-${crypto.randomUUID()}.woff2`, page.url()).href;
          let resolveFont!: (fail: boolean) => void;
          const response = new Promise<boolean>((resolveResponse) => {
            resolveFont = resolveResponse;
          });
          pendingPrintFonts.set(page, { url, resolve: resolveFont });
          await page.route(
            url,
            async (route) => {
              const fail = await response;
              await route.fulfill(
                fail
                  ? { status: 404, body: '' }
                  : {
                      contentType: 'font/woff2',
                      path: resolve(
                        WORKSPACE_ROOT,
                        'docs/public/static/fonts/IBMPlexSans-Regular-subset.woff2',
                      ),
                    },
              );
            },
            { times: 1 },
          );
          return url;
        },
        async resolvePrintFont({ page }, result: 'loaded' | 'error' | 'cleanup') {
          const pending = pendingPrintFonts.get(page);
          if (pending) {
            pending.resolve(result !== 'loaded');
            if (result === 'cleanup') {
              await page.unroute(pending.url);
              pendingPrintFonts.delete(page);
            }
          }
        },
        async resetMousePosition(ctx) {
          // Move the pointer out of the page. A pointer left over the content
          // makes components react to hover during unrelated tests.
          await ctx.page.mouse.move(10_000, 10_000);
        },
        // Makes `(pointer: coarse)` and `(hover: none)` match in CSS, not only in a mocked `matchMedia`.
        async setTouchEmulation({ page }, enabled: boolean) {
          if (!cdpSessions.has(page)) {
            cdpSessions.set(page, page.context().newCDPSession(page));
          }
          const session = await cdpSessions.get(page)!;
          await session.send('Emulation.setTouchEmulationEnabled', {
            enabled,
            maxTouchPoints: enabled ? 5 : undefined,
          });
        },
        async setupCrashHandler(ctx) {
          ctx.page.on('crash', (page) => {
            console.error(`Browser page crashed! URL: ${page.url()}`);
          });
        },
      },
      orchestratorScripts: [
        {
          id: 'vitest-reload-on-error',
          content: `window.addEventListener('vite:preloadError', (event) => { window.location.reload(); });`,
          async: true,
        },
      ],
    },
    // Disable isolation to speed up the tests.
    isolate: false,
    // Performance improvements for the tests.
    // https://vitest.dev/guide/improving-performance.html#improving-performance
    ...(process.env.CI && {
      // Increase the timeout for the tests due to slow CI machines.
      // Tests run ~3x slower under React 19 stable than React 18 (CPU-bound,
      // mostly @testing-library/user-event async timing); the slowest legitimate
      // tests touch ~17s in CI, so 30s leaves no headroom for noise.
      testTimeout: 60000,
      // Retry failed tests up to 3 times. This is useful for flaky tests.
      retry: 3,
      // Total across all projects. 4 saturates the CPU of the `large.gen2` browser job; 8 runs out of memory.
      maxWorkers: 4,
    }),
    exclude: ['**/*.spec.{js,ts,tsx}', '**/node_modules/**', '**/dist/**'],
  },
});
