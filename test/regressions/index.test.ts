import * as path from 'path';
import * as childProcess from 'child_process';
import { chromium } from '@playwright/test';
import type { Browser, ConsoleMessage, Page } from '@playwright/test';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, test as base, afterAll, beforeEach, afterEach } from 'vitest';
import { minimatch } from 'minimatch';

declare global {
  interface Window {
    /** Removes the pointer dot and its listener — set by `enablePointerDot`. */
    pointerDotCleanup?: () => void;
  }
}

// Suites that get an extra 100ms wait before the screenshot.
const timeSensitiveSuites = [
  'ColumnAutosizingAsync',
  'DensitySelectorGrid',
  'DataGridOverlays',
  'GridToolbarFilterBar',
  'ColumnSpanningDerived',
  'PopularFeaturesDemo',
  'ServerSideRowGroupingGroupExpansion',
  'RowSpanningClassSchedule',
  'ListView',
  'RowSpanningCalendar',
  // The grid measures its container once on mount and then corrects that
  // measurement through the resize debounce, so the overlay is one pixel short
  // for the first ~60ms. Its content is centered, which turns that pixel into a
  // half-pixel offset and moves the text to a different device row depending on
  // whether the screenshot beat the correction.
  'NoColumnsOverlay',
];

interface RouteConfig {
  /**
   * Set to `false` to skip the screenshot for this route. Defaults to `true`
   * when no rule matches.
   */
  enabled?: boolean;
  /**
   * Override the playwright viewport for the route. Defaults to
   * `DEFAULT_VIEWPORT` when no rule matches.
   */
  viewport?: { width: number; height: number };
  /**
   * Wait for this selector before screenshotting, on top of `navigateToTest`.
   * Prefer rendering `data-screenshot-pending` while the demo loads, so no rule is needed.
   */
  waitForSelector?: string;
}

interface RouteRule extends RouteConfig {
  /** Minimatch glob against the route URL (`/${suite}/${name}`). */
  test: string;
}

const DEFAULT_VIEWPORT = { width: 1000, height: 700 };

// Per-route overrides matched back-to-front against the route URL — the last
// matching rule wins, and rules don't inherit from each other (an override
// must restate any field it cares about). Mirrors the rule-array pattern in
// mui-material's `test/regressions/demoMeta.ts`.
const TEST_RULES: RouteRule[] = [
  // Routes with dedicated `test` blocks elsewhere in this file (clicks,
  // mouse positioning, ...) — the generic screenshot pass would race with
  // those, so opt out here rather than dropping them from the bundle.
  {
    test: '/docs-charts-tooltip/Interaction',
    // There is a dedicated test for it in this file, and this is why we don't
    // exclude it with the glob pattern in test/regressions/testsBySuite.ts.
    enabled: false,
  },
  {
    test: '/test-regressions-charts/LineChartPointerInteraction',
    // Dedicated tests handle mouse positioning.
    enabled: false,
  },
  {
    test: '/test-regressions-charts/ReversedBandAxis',
    // A dedicated test hovers a bar and screenshots the tooltips rendered outside the testcase.
    enabled: false,
  },
  {
    test: '/docs-charts-map/MarsMap',
    // `MapImagePlot` renders its `<image>` only after the texture loads and is
    // reprojected. The `<img>` wait below does not see that load.
    waitForSelector: 'svg image',
  },
  {
    test: '/test-regressions-charts/ImageExportAutoSize',
    // The exported image is screenshotted by a dedicated `test` block below.
    enabled: false,
  },

  // Overview composites embed desktop-breakpoint media queries that don't
  // match at the default 1000x700 viewport, leaving panes hidden in
  // screenshots. Bump per product so each captures its live-docs desktop
  // layout.
  { test: '/test-regressions-overviews-pickers/**', viewport: { width: 1280, height: 800 } },
  { test: '/test-regressions-overviews-scheduler/**', viewport: { width: 1440, height: 900 } },

  {
    test: '/test-regressions-data-grid/DataGridScrollRestoration',
    // The grid restores its scroll to top:2000/left:2000 after an async remount,
    // and the cell has to pin both axes. `aria-rowindex` is the absolute dataset
    // position, so the row for the restored vertical scroll (top:2000, 52px rows
    // => row ~41 => aria-rowindex 43) only enters the DOM once the virtualizer
    // has rendered the scrolled window. Rows are rendered for that window while
    // the horizontal render context can still be empty though, which paints row
    // separators but no column headers and no cell contents, so pin the column
    // too: `maturityDate` is inside the column window for left:2000 and outside
    // the one for left:0.
    waitForSelector:
      '.MuiDataGrid-row[aria-rowindex="43"] .MuiDataGrid-cell[data-field="maturityDate"]',
  },
];

function getRouteConfig(routeUrl: string): RouteConfig | undefined {
  for (let i = TEST_RULES.length - 1; i >= 0; i -= 1) {
    if (minimatch(routeUrl, TEST_RULES[i].test)) {
      return TEST_RULES[i];
    }
  }
  return undefined;
}

await main();

async function main() {
  const screenshotDir = path.resolve(import.meta.dirname, './screenshots/chrome');

  const browser = await chromium.launch({
    args: [
      // Force grayscale antialiasing — `-webkit-font-smoothing: antialiased`
      // is a no-op on Linux Chromium, so without this flag screenshots pick
      // up LCD subpixel color fringes that vary across hosts.
      '--disable-lcd-text',
      // Not `--hide-scrollbars`: it also hides the scrollbars of the components under test.
      // Only the page scrollbar is hidden, see `TestViewer`.
    ],
    headless: false,
  });

  const pool = createPagePool(() => newTestPage(browser));

  // prepare screenshots
  await emptyDir(screenshotDir);

  const probePage = await pool.acquire();
  const routes = await probePage.evaluate(() => window.muiFixture.allTests);
  pool.release(probePage);

  interface PageFixture {
    page: Page;
    errors: string[];
  }

  const test = base.extend<{ pooled: PageFixture }>({
    // eslint-disable-next-line no-empty-pattern
    pooled: async ({}, use) => {
      const page = await pool.acquire();
      const errors: string[] = [];
      const handler = (msg: ConsoleMessage) => {
        if (msg.args().length > 0 && (msg.type() === 'error' || msg.type() === 'warning')) {
          const text = msg.text();
          if (!isConsoleWarningIgnored(text)) {
            errors.push(text);
          }
        }
      };
      page.on('console', handler);
      try {
        // `use` here is the vitest fixture callback, not a React hook.
        // eslint-disable-next-line react-hooks/rules-of-hooks
        await use({ page, errors });
      } finally {
        pool.release(page);
        page.off('console', handler);
      }
    },
  });

  async function navigateToTest(page: Page, route: string) {
    // Screenshots taken with fallback faces look like a repo-wide text rendering
    // change. Wait here rather than at page creation: every caller is inside a
    // test or hook, so vitest's timeouts cover it, and nothing that does not need
    // fonts (route discovery, page setup) is blocked. It has to happen before the
    // fixture mounts -- components that measure text at mount would otherwise
    // bake in fallback metrics that the later font swap does not recompute.
    // Use client-side routing which is much faster than full page navigation via page.goto().
    await page.evaluate(async (_route) => {
      await window.muiFixture.fontsReady;
      window.muiFixture.navigate(_route);
    }, route);

    // Wait until nothing in the test case is marked `data-screenshot-pending`: the viewer until the
    // test case mounted and its fonts loaded, and demos while they load something the timers
    // don't cover, for example a script from the network. Content that mounts once that's done
    // still has its timers faked. The timers only run after this wait, so a marker must not wait
    // for a timer, or the test times out.
    const testcase = await page.waitForSelector(
      `[data-testid="testcase"][data-testpath="${route}"]:not(:has([data-screenshot-pending]))`,
    );

    // Run the timers the test case scheduled while mounting, then switch to real timers.
    await page.evaluate(() => window.muiFixture.flushTimers());

    return testcase;
  }

  describe('visual regressions', () => {
    afterAll(async () => {
      await browser.close();
    });

    const getTimeout = (route: { url: string }) => {
      // With the playwright inspector we might want to call `page.pause` which would lead to a timeout.
      if (process.env.PWDEBUG) {
        return 0;
      }

      // Some routes are more complex and take longer to render.
      if (route.url.includes('DataGridProDemo')) {
        return 6000;
      }

      return undefined;
    };

    describe.concurrent('routes', () => {
      // Close pool pages once the concurrent batch finishes so the
      // sequential print-preview tests below see only one browser window
      // on the shared xvfb display (ffmpeg x11grab uses fixed coordinates
      // and Chromium tiles windows differently when several are open).
      // The pool lazily re-creates pages for the few sequential pool-using
      // tests that follow.
      afterAll(async () => {
        await pool.closeAll();
      });

      routes.forEach((route) => {
        test(
          `creates screenshots of ${route.url}`,
          {
            timeout: getTimeout(route),
          },
          async ({ pooled }) => {
            const { page, errors } = pooled;

            const routeConfig = getRouteConfig(route.url);

            if (routeConfig?.enabled === false) {
              return;
            }

            await page.setViewportSize(routeConfig?.viewport ?? DEFAULT_VIEWPORT);

            // Move cursor offscreen to not trigger unwanted hover effects.
            await page.mouse.move(0, 0);

            const testcase = await navigateToTest(page, route.url);

            const screenshotPath = path.resolve(screenshotDir, `.${route.url}.png`);

            if (routeConfig?.waitForSelector) {
              // Scope the wait to this route's testcase: pooled pages keep the
              // previous route's DOM around briefly, and a global selector could
              // match a leftover grid instead of the one being screenshotted.
              await testcase.waitForSelector(routeConfig.waitForSelector);
            }

            await page.evaluate(async () => {
              const images = document.querySelectorAll('img');
              if (images.length <= 0) {
                return;
              }
              const promises = [];
              for (const img of images) {
                if (img.complete) {
                  continue;
                }
                if (img.loading === 'lazy') {
                  // Force lazy-loaded images to load
                  img.setAttribute('loading', 'eager');
                }
                const { promise, resolve } = Promise.withResolvers<void>();
                img.onload = () => resolve();
                // Most image requests are aborted in `newTestPage`, so an error still means settled.
                img.onerror = () => resolve();
                promises.push(promise);
              }
              await Promise.all(promises);
            });

            if (timeSensitiveSuites.some((suite) => route.url.includes(suite))) {
              await sleep(100);
            }

            // Wait for the page to settle after taking the screenshot.
            await page.waitForLoadState();

            await testcase.screenshot({ path: screenshotPath, type: 'png' });

            expect(errors, errors.join('\n')).to.have.lengthOf(0);
          },
        );
      });
    });

    test('should position the headers matching the columns', async ({ pooled }) => {
      const { page } = pooled;
      const route = '/docs-data-grid-virtualization/ColumnVirtualizationGrid';
      const screenshotPath = path.resolve(screenshotDir, `.${route}ScrollLeft400px.png`);

      const testcase = await navigateToTest(page, route);

      await sleep(100);
      await page.evaluate(() => {
        const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller');

        if (!virtualScroller) {
          throw new Error('missing virtualScroller');
        }

        virtualScroller.scrollLeft = 400;
        virtualScroller.dispatchEvent(new Event('scroll'));
      });
      await sleep(100);

      await testcase.screenshot({ path: screenshotPath, type: 'png' });
    });

    test('should clamp the horizontal scroll position in the fluid width column dimensions scenario', async ({
      pooled,
    }) => {
      const { page } = pooled;
      const route = '/test-regressions-data-grid/ColumnFluidWidthScrollClamp';
      const screenshotPath = path.resolve(screenshotDir, `.${route}AfterResize.png`);

      const testcase = await navigateToTest(page, route);

      await page.getByRole('button', { name: 'Scroll to max' }).click();
      await page.getByRole('button', { name: 'Shrink username' }).click();

      await page.waitForFunction(() => {
        const root = document.querySelector<HTMLElement>('.MuiDataGrid-root');
        const virtualScroller = document.querySelector<HTMLElement>('.MuiDataGrid-virtualScroller');

        if (!root || !virtualScroller) {
          return false;
        }

        const rowWidth = Number.parseFloat(root.style.getPropertyValue('--DataGrid-rowWidth'));
        const maxScrollLeft = Math.max(0, rowWidth - virtualScroller.clientWidth);

        return maxScrollLeft === 0 && Math.abs(virtualScroller.scrollLeft) === 0;
      });

      const scrollState = await page.evaluate(() => {
        const root = document.querySelector<HTMLElement>('.MuiDataGrid-root');
        const virtualScroller = document.querySelector<HTMLElement>('.MuiDataGrid-virtualScroller');

        if (!root || !virtualScroller) {
          throw new Error('missing grid elements');
        }

        const rowWidth = Number.parseFloat(root.style.getPropertyValue('--DataGrid-rowWidth'));

        return {
          hasScrollX: root.style.getPropertyValue('--DataGrid-hasScrollX'),
          maxScrollLeft: Math.max(0, rowWidth - virtualScroller.clientWidth),
          scrollLeft: Math.abs(virtualScroller.scrollLeft),
        };
      });

      expect(scrollState.maxScrollLeft).to.equal(0);
      expect(scrollState.scrollLeft).to.equal(0);
      expect(scrollState.hasScrollX).to.equal('0');

      await testcase.screenshot({ path: screenshotPath, type: 'png' });
    });

    test('should show clipboard actions in Scheduler context menus', async ({ pooled }) => {
      const { page } = pooled;
      const route = '/docs-scheduler-event-calendar-views/BasicMonthView';
      const eventMenuPath = path.resolve(screenshotDir, `.${route}EventContextMenu.png`);
      const gridMenuPath = path.resolve(screenshotDir, `.${route}GridContextMenu.png`);

      const testcase = await navigateToTest(page, route);

      await page.getByRole('button', { name: /Haircut/ }).click({ button: 'right' });
      const copy = page.getByRole('menuitem', { name: 'Copy' });
      await copy.waitFor();
      await testcase.screenshot({ path: eventMenuPath, type: 'png' });

      await copy.click();
      await page.getByRole('gridcell', { name: /July 13,/ }).click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Paste' }).waitFor();
      await testcase.screenshot({ path: gridMenuPath, type: 'png' });
      await page.keyboard.press('Escape');
    });

    test('should position charts axis tooltip 8px away from the pointer', async ({ pooled }) => {
      const { page } = pooled;
      const route = '/docs-charts-tooltip/Interaction';
      const axisScreenshotPath = path.resolve(screenshotDir, `.${route}AxisTooltip.png`);

      await navigateToTest(page, route);

      const charts = await page.locator('svg').all();

      await charts[0].click();
      // Should also trigger the item in charts[1]. But did not succeed to trigger the react `onPointerEnter`

      // Need to screenshot the body because the tooltip is outside of the testcase div
      const body = await page.waitForSelector(`body`);
      await body.screenshot({ path: axisScreenshotPath, type: 'png' });
    });

    test('should highlight line series when pointer is within the proximity threshold', async ({
      pooled,
      onTestFinished,
    }) => {
      const { page } = pooled;
      const route = '/test-regressions-charts/LineChartPointerInteraction';
      const screenshotPath = path.resolve(screenshotDir, `.${route}LineHighlight.png`);

      const testcase = await navigateToTest(page, route);

      await enablePointerDot(page, onTestFinished);

      // At index 5: Series C (area)=9, Series A=5, Series B=3. yAxis 0-10.
      // Both tests position the pointer relative to Series A's line.
      // LINE_PROXIMITY_THRESHOLD = 15px.
      const drawingArea = await getDrawingArea(page);
      const pointerX = drawingArea.left + drawingArea.width / 2;
      const seriesAY = drawingArea.top + (drawingArea.height * (10 - 5)) / 10;
      // 13px below Series A → inside area fill, within threshold → line highlighted
      const pointerY = seriesAY + 13;

      await page.mouse.move(pointerX, pointerY);
      await sleep(300);

      await testcase.screenshot({ path: screenshotPath, type: 'png' });
    });

    test('should highlight area series when pointer is inside fill but outside line threshold', async ({
      pooled,
      onTestFinished,
    }) => {
      const { page } = pooled;
      const route = '/test-regressions-charts/LineChartPointerInteraction';
      const screenshotPath = path.resolve(screenshotDir, `.${route}AreaHighlight.png`);

      const testcase = await navigateToTest(page, route);

      await enablePointerDot(page, onTestFinished);

      // Same reference point, but 17px below Series A → outside threshold → area highlighted
      const drawingArea = await getDrawingArea(page);
      const pointerX = drawingArea.left + drawingArea.width / 2;
      const seriesAY = drawingArea.top + (drawingArea.height * (10 - 5)) / 10;
      const pointerY = seriesAY + 17;

      await page.mouse.move(pointerX, pointerY);
      await sleep(300);

      await testcase.screenshot({ path: screenshotPath, type: 'png' });
    });

    test('should resolve the clicked bar on a reversed band axis', async ({
      pooled,
      onTestFinished,
    }) => {
      const { page } = pooled;
      const route = '/test-regressions-charts/ReversedBandAxis';
      const screenshotPath = path.resolve(screenshotDir, `.${route}BarClick.png`);

      const testcase = await navigateToTest(page, route);
      // Pooled pages can keep the scroll position of a previous test.
      await page.evaluate(() => window.scrollTo(0, 0));

      await enablePointerDot(page, onTestFinished);

      // Bar D is the fourth bar of the first chart, drawn on the left of the reversed axis.
      // Clicking it keeps it highlighted, unlike a hover that later pointer events can clear.
      const testcaseLocator = page.locator(`[data-testpath="${route}"]`);
      await testcaseLocator.locator('rect.MuiBarChart-element').nth(3).click();
      await testcaseLocator.getByText('Clicked: D').waitFor();

      const tooltips = page.getByRole('tooltip');
      await tooltips.filter({ hasText: 'G2' }).waitFor();
      await tooltips.filter({ hasText: 'G7' }).waitFor();
      // Let the poppers settle on their final position.
      await sleep(300);

      // Clip a viewport screenshot instead of an element one, which would scroll.
      // It still captures the zoom slider tooltips rendered outside the testcase.
      const clip = await testcase.boundingBox();
      if (!clip) {
        throw new Error('The reversed band axis testcase is not visible.');
      }
      await page.screenshot({ path: screenshotPath, type: 'png', clip });
    });

    test('should export a chart as PNG', async ({ pooled }) => {
      const { page } = pooled;
      const route = '/docs-charts-export/ExportChartAsImage';
      const screenshotPath = path.resolve(screenshotDir, `.${route}PNG.png`);

      await navigateToTest(page, route);

      const downloadPromise = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Export Image' }).click();

      const download = await downloadPromise;

      await download.saveAs(screenshotPath);
    });

    describe('print preview', () => {
      /* These tests do not properly clean up after themselves, so moving them to their own describe block to close the
       * page after every test. */

      let printPage: Page;

      beforeEach(async () => {
        printPage = await newTestPage(browser);
      });

      afterEach(async () => {
        await printPage.close();
      });

      it('should take a screenshot of the data grid print preview', async () => {
        const route = '/docs-data-grid-export/ExportDefaultToolbar';
        const screenshotPath = path.resolve(screenshotDir, `.${route}Print.png`);

        await navigateToTest(printPage, route);

        // Click the export button in the toolbar.
        await printPage.getByRole('button', { name: 'Export' }).click();

        const printButton = printPage.getByRole('menuitem', { name: 'Print' });
        // Click the print export option from the export menu in the toolbar.
        // Trigger the action async because window.print() is blocking the main thread
        // like window.alert() is.
        setTimeout(() => {
          printButton.click();
        });

        await sleep(5000);

        await screenshotPrintDialogPreview(screenshotPath, {
          x: 72,
          y: 99,
          width: 520,
          height: 400,
        });
      });

      it('should take a screenshot of the print export with dynamic row height', async () => {
        const route = '/test-regressions-data-grid/PrintExportDynamicRowHeight';
        const screenshotPath = path.resolve(screenshotDir, `.${route}Print.png`);

        await navigateToTest(printPage, route);

        // Click the export button in the toolbar.
        await printPage.getByRole('button', { name: 'Export' }).click();

        const printButton = printPage.getByRole('menuitem', { name: 'Print' });
        // Click the print export option from the export menu in the toolbar.
        // Trigger the action async because window.print() is blocking the main thread
        // like window.alert() is.
        setTimeout(() => {
          printButton.click();
        });

        await sleep(5000);

        await screenshotPrintDialogPreview(screenshotPath, {
          x: 72,
          y: 99,
          width: 520,
          height: 400,
        });
      });

      it('should take a screenshot of the charts print preview', async () => {
        const route = '/docs-charts-export/PrintChart';
        const screenshotPath = path.resolve(screenshotDir, `.${route}Print.png`);

        await navigateToTest(printPage, route);

        const printButton = printPage.getByRole('button', { name: 'Print' });

        // Trigger the action async because window.print() is blocking the main thread
        // like window.alert() is.
        setTimeout(() => {
          printButton.click();
        });

        await sleep(4000);

        await screenshotPrintDialogPreview(screenshotPath, {
          x: 94,
          y: 107,
          width: 490,
          height: 200,
        });
      });
    });

    it('should export a chart as PNG when page is zoomed out', async () => {
      const route = '/docs-charts-export/ExportChartAsImage';
      const screenshotPath = path.resolve(screenshotDir, `.${route}ZoomedOutPNG.png`);

      const page = await newTestPage(browser, { deviceScaleFactor: 0.8 });
      try {
        await navigateToTest(page, route);

        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Export Image' }).click();

        const download = await downloadPromise;

        await download.saveAs(screenshotPath);
      } finally {
        await page.close();
      }
    });

    it('should export a chart sized by its parent element as PNG', async () => {
      const route = '/test-regressions-charts/ImageExportAutoSize';
      const screenshotPath = path.resolve(screenshotDir, `.${route}PNG.png`);

      const page = await pool.acquire();
      // The export catches its own errors and logs them, which would leave the download
      // promise hanging until the test times out. Surface the error instead.
      const { promise: exportError, reject } = Promise.withResolvers<never>();
      const handler = (msg: ConsoleMessage) => {
        if (msg.type() === 'error') {
          reject(new Error(msg.text()));
        }
      };
      page.on('console', handler);
      try {
        await navigateToTest(page, route);

        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Export Image' }).click();

        const download = await Promise.race([downloadPromise, exportError]);

        await download.saveAs(screenshotPath);
      } finally {
        page.off('console', handler);
        pool.release(page);
      }
    });

    it('should export a chart as PNG when page is zoomed in', async () => {
      const route = '/docs-charts-export/ExportChartAsImage';
      const screenshotPath = path.resolve(screenshotDir, `.${route}ZoomedInPNG.png`);

      const page = await newTestPage(browser, { deviceScaleFactor: 1.25 });
      try {
        await navigateToTest(page, route);

        const downloadPromise = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Export Image' }).click();

        const download = await downloadPromise;

        await download.saveAs(screenshotPath);
      } finally {
        await page.close();
      }
    });
  });
}

function createPagePool(factory: () => Promise<Page>) {
  const all = new Set<Page>();
  const available: Page[] = [];

  return {
    async acquire(): Promise<Page> {
      const existing = available.shift();
      if (existing) {
        return existing;
      }
      const page = await factory();
      all.add(page);
      return page;
    },
    release(page: Page) {
      available.push(page);
    },
    async closeAll() {
      const pages = Array.from(all);
      all.clear();
      available.length = 0;
      await Promise.all(pages.map((page) => page.close()));
    },
  };
}

function isConsoleWarningIgnored(msg?: string) {
  const isReactRouterFlagsError = msg?.includes('React Router Future Flag Warning');

  const isNoDevRoute = msg?.includes('No routes matched location "/#no-dev"');

  // We use the Tailwind CDN in iframed docs demos to isolate the library and avoid having to bundle it.
  const isTailwindCdnWarning = msg?.includes(
    'The browser build of Tailwind CSS should not be used in production.',
  );

  if (isReactRouterFlagsError || isNoDevRoute || isTailwindCdnWarning) {
    return true;
  }
  return false;
}

function sleep(timeoutMS: number | undefined) {
  return new Promise((resolve) => {
    setTimeout(resolve, timeoutMS);
  });
}

function screenshotPrintDialogPreview(
  screenshotPath: string,
  { x, y, width, height }: { x: number; y: number; width: number; height: number },
) {
  return new Promise<void>((resolve, reject) => {
    // See https://ffmpeg.org/ffmpeg-devices.html#x11grab
    const args = `-y -f x11grab -framerate 1 -video_size ${width}x${height} -i :99.0+${x},${y} -vframes 1 ${screenshotPath}`;
    const ffmpeg = childProcess.spawn('ffmpeg', args.split(' '));

    ffmpeg.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg exited with code ${code}`));
      }
    });
  });
}

// Adds a red dot on the body that follows the mouse cursor.
// Takes the test context's `onTestFinished` (rather than the global one, so it
// stays correct if these tests ever move under `describe.concurrent`) to tear
// the dot and its document-level pointermove listener down once the test
// finishes — otherwise they would leak onto the pooled page for the next test.
async function enablePointerDot(
  page: Page,
  onTestFinished: (fn: () => void | Promise<void>) => void,
) {
  onTestFinished(async () => {
    await page.evaluate(() => {
      window.pointerDotCleanup?.();
    });
  });

  await page.evaluate(() => {
    const dot = document.createElement('div');
    Object.assign(dot.style, {
      position: 'fixed',
      width: '4px',
      height: '4px',
      borderRadius: '50%',
      background: 'red',
      pointerEvents: 'none',
      zIndex: '999999',
      transform: 'translate(-50%, -50%)',
    });
    document.body.appendChild(dot);

    const handlePointerMove = (event: PointerEvent) => {
      dot.style.left = `${event.clientX}px`;
      dot.style.top = `${event.clientY}px`;
    };
    document.addEventListener('pointermove', handlePointerMove);

    window.pointerDotCleanup = () => {
      document.removeEventListener('pointermove', handlePointerMove);
      dot.remove();
      delete window.pointerDotCleanup;
    };
  });
}

/**
 * Returns the chart drawing area in viewport coordinates by reading
 * the MuiLineElement path's bounding box and the container position.
 * Falls back to the SVG clipPath rect if available.
 */
async function getDrawingArea(page: Page) {
  return page.evaluate(() => {
    const svg = document.querySelector('svg')!;
    const svgRect = svg.getBoundingClientRect();

    // The clipPath rect defines the drawing area within the SVG.
    const clipRect = svg.querySelector('clipPath rect');
    if (clipRect) {
      const x = Number(clipRect.getAttribute('x'));
      const y = Number(clipRect.getAttribute('y'));
      const width = Number(clipRect.getAttribute('width'));
      const height = Number(clipRect.getAttribute('height'));
      return {
        left: svgRect.left + x,
        top: svgRect.top + y,
        width,
        height,
      };
    }

    return { left: svgRect.left, top: svgRect.top, width: svgRect.width, height: svgRect.height };
  });
}

type NewPageOptions = Parameters<Browser['newPage']>[0];

/**
 * A 20×15 grey PNG, the size of the `w20` flags from flagcdn.com.
 */
const FLAG_PLACEHOLDER_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABQAAAAPCAIAAABr+ngCAAAAFklEQVR42mM4QwFgGNU8qnlUM5U1AwD/6s1PCbpwUAAAAABJRU5ErkJggg==',
  'base64',
);

async function newTestPage(browser: Browser, newPageOptions: NewPageOptions = {}): Promise<Page> {
  // reuse viewport from `vrtest`
  // https://github.com/nathanmarks/vrtest/blob/1185b852a6c1813cedf5d81f6d6843d9a241c1ce/src/server/runner.js#L44
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, ...newPageOptions });

  // Block images since they slow down tests (need download).
  // They're also most likely decorative for documentation demos
  const allowedImages = [
    // Map raster base maps are reprojected on a canvas, so they must actually load.
    '/static/x/charts/mars-viking-mdim21.jpg',
  ];
  await page.route(/./, async (route, request) => {
    const type = request.resourceType();
    if (type === 'image' && request.url().startsWith('https://flagcdn.com/')) {
      // Serve flags from a local placeholder instead of the CDN.
      route.fulfill({ contentType: 'image/png', body: FLAG_PLACEHOLDER_PNG });
    } else if (
      type === 'image' &&
      !allowedImages.some((allowed) => request.url().includes(allowed))
    ) {
      route.abort();
    } else if (request.url() === 'https://unpkg.com/@tailwindcss/browser@4') {
      // TailwindDemoContainer keeps the screenshot pending until the script loads.
      // Serve the browser build locally so the demos don't depend on the CDN.
      await route.fulfill({
        path: fileURLToPath(import.meta.resolve('@tailwindcss/browser')),
        contentType: 'text/javascript',
      });
    } else {
      route.continue();
    }
  });

  // Skip animations
  await page.emulateMedia({ reducedMotion: 'reduce' });

  // Simulate portrait mode for date pickers.
  // See `usePickerOrientation`.
  await page.evaluate(() => {
    Object.defineProperty(window.screen.orientation, 'angle', {
      get() {
        return 0;
      },
    });
  });

  const baseUrl = 'http://localhost:5001';
  // Wait for all requests to finish. Fonts are awaited per navigation in
  // `navigateToTest`, not here.
  await page.goto(baseUrl, { waitUntil: 'networkidle' });

  await page.waitForFunction(() => window.muiFixture?.isReady);

  return page;
}

async function emptyDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  const items = await fs.readdir(dir);
  await Promise.all(items.map((item) => fs.rm(path.join(dir, item), { recursive: true })));
}
