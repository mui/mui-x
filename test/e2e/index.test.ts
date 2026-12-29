import { platform } from 'node:os';
import * as React from 'react';
import { chromium, webkit, firefox, devices } from '@playwright/test';
import type {
  Page,
  Browser,
  BrowserContext,
  BrowserContextOptions,
  BrowserType,
  WebError,
  Locator,
} from '@playwright/test';
import { pickersSectionListClasses } from '@mui/x-date-pickers/PickersSectionList';
import { pickersOutlinedInputClasses } from '@mui/x-date-pickers/PickersTextField';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

function sleep(timeoutMS: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(), timeoutMS);
  });
}

// A simplified version of https://github.com/testing-library/dom-testing-library/blob/main/src/wait-for.js
function waitFor(callback: () => Promise<void>): Promise<void> {
  return new Promise((resolve, reject) => {
    let intervalId: NodeJS.Timeout | null = null;
    let timeoutId: NodeJS.Timeout | null = null;
    let lastError: any = null;

    function handleTimeout() {
      clearTimeout(timeoutId!);
      clearInterval(intervalId!);
      reject(lastError);
    }

    async function checkCallback() {
      try {
        await callback();
        clearTimeout(timeoutId!);
        clearInterval(intervalId!);
        resolve();
      } catch (error) {
        lastError = error;
      }
    }

    timeoutId = setTimeout(handleTimeout, 1000);
    intervalId = setTimeout(checkCallback, 50);
  });
}

// Pick the new/fake "now" for you test pages.
const fakeNow = new Date('2022-04-17T13:37:11').valueOf();

let browser: Browser;
let context: BrowserContext;
let page: Page;
const baseUrl = 'http://localhost:5001';

async function renderFixture(fixturePath: string) {
  if (page.url().includes(fixturePath)) {
    // ensure that the page is reloaded if the it's the same fixture
    // ensures that page is reset on firefox
    await page.reload();
  } else {
    await page.goto(`${baseUrl}/e2e/${fixturePath}#no-dev`);
  }
}

async function initializeEnvironment(
  browserType: BrowserType,
  contextOptions?: BrowserContextOptions,
) {
  browser = await browserType.launch({
    headless: true,
  });
  // eslint-disable-next-line no-console
  console.log(`Running on: ${browserType.name()}, version: ${browser.version()}.`);
  context = await browser.newContext({
    // ensure consistent date formatting regardless of environment
    locale: 'en-US',
    // popups that move while opening make clicks miss their target
    reducedMotion: 'reduce',
    ...contextOptions,
  });
  // Circle CI has low-performance CPUs.
  context.setDefaultTimeout(process.env.CIRCLECI === 'true' ? 20000 : 5000);
  page = await context.newPage();
  // taken from: https://github.com/microsoft/playwright/issues/6347#issuecomment-1085850728
  // Update the Date accordingly in your test pages
  await page.addInitScript(`{
    // Extend Date constructor to default to fakeNow
    Date = class extends Date {
      constructor(...args) {
        if (args.length === 0) {
          super(${fakeNow});
        } else {
          super(...args);
        }
      }
    }
    // Override Date.now() to start from fakeNow
    const __DateNowOffset = ${fakeNow} - Date.now();
    const __DateNow = Date.now;
    Date.now = () => __DateNow() + __DateNowOffset;
  }`);
  await page.goto(`${baseUrl}#no-dev`);
  return { browser, context, page };
}

[chromium, webkit, firefox].forEach((browserType) => {
  describe(`e2e: ${browserType.name()}`, () => {
    beforeAll(async () => {
      await initializeEnvironment(browserType);
    });

    afterAll(async () => {
      await context.close();
      await browser.close();
    });

    describe('<DataGrid />', () => {
      it.runIf(React.version.startsWith('17.'))(
        'should toggle the scrollbar when detail panel content resizes without a ResizeObserver loop on React 17',
        async () => {
          await renderFixture('DataGridPro/AutoHeightDetailPanel');
          const summary = page.getByText('Panel content', { exact: true });
          await summary.waitFor();

          const errors = await page.evaluateHandle(() => {
            const resizeErrors: string[] = [];
            window.addEventListener('error', (event) => {
              if (event.message.includes('ResizeObserver')) {
                resizeErrors.push(event.message);
              }
            });
            return resizeErrors;
          });

          const scrollbar = page.locator('.MuiDataGrid-scrollbar--vertical');
          expect(await scrollbar.isVisible()).to.equal(false);
          await summary.click();
          await scrollbar.waitFor({ state: 'visible' });
          await summary.click();
          await scrollbar.waitFor({ state: 'hidden' });
          expect(await errors.jsonValue()).to.deep.equal([]);
        },
      );

      it.skipIf(React.version.startsWith('17.'))(
        'should account for the scrollbar in the same frame when detail panel content expands',
        async () => {
          await renderFixture('DataGridPro/AutoHeightDetailPanel');
          const details = page.locator('details').filter({ hasText: 'Panel content' });
          const narrowedInSameFrame = await details.evaluate((element: HTMLDetailsElement) => {
            return new Promise<boolean>((resolve) => {
              requestAnimationFrame(() => {
                const width = element.clientWidth;
                element.open = true;
                // Sample before a frame requested from the ensuing resize delivery can run.
                requestAnimationFrame(() => resolve(element.clientWidth < width));
              });
            });
          });
          expect(narrowedInSameFrame).to.equal(true);
        },
      );

      it('should select the first column header when pressing tab key', async () => {
        await renderFixture('DataGrid/KeyboardNavigationFocus');

        const button = page.locator('text=initial focus');
        expect(await button.evaluate((node) => document.activeElement === node));

        await page.keyboard.press('Tab');
        expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('brand');
      });

      it('should implement the roving tabindex pattern', async () => {
        await renderFixture('DataGrid/KeyboardNavigationFocus');

        const button = page.locator('text=initial focus');
        expect(await button.evaluate((node) => document.activeElement === node));

        await page.keyboard.press('Tab');
        await waitFor(async () => {
          expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('brand');
          expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).to.equal(
            'columnheader',
          );
        });
        await page.keyboard.press('ArrowDown');
        await waitFor(async () => {
          expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('Nike');
          expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).to.equal(
            'gridcell',
          );
        });
        await page.keyboard.press('ArrowDown');
        await waitFor(async () => {
          expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('Adidas');
          expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).to.equal(
            'gridcell',
          );
        });
        await page.keyboard.press('Tab');
        await waitFor(async () => {
          expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('100');
          expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).to.equal(
            'combobox',
          );
        });
        await page.keyboard.press('Shift+Tab');
        await waitFor(async () => {
          expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('Adidas');
          expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).to.equal(
            'gridcell',
          );
        });
        // WebKit does not focus on buttons by default when pressing tab.
        // https://github.com/microsoft/playwright/issues/5609#issuecomment-832684772
        await page.keyboard.press(browserType.name() === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
        await waitFor(async () => {
          expect(
            await page.evaluate(() => document.activeElement?.getAttribute('data-testid')),
          ).to.equal('initial-focus');
        });
      });

      it('should display the rows', async () => {
        await renderFixture('DataGrid/ConcurrentReactUpdate');
        const cells = page.locator('[role="gridcell"]');
        await cells.first().waitFor();
        expect(await cells.allTextContents()).to.deep.equal(['1', '2']);
      });

      it('should work with a select as the edit cell', async () => {
        await renderFixture('DataGrid/SelectEditCell');
        await page.dblclick('"Nike"');
        await page.click('"Gucci"');
        expect(
          await page.evaluate(() => {
            const selector = '[role="row"][data-rowindex="0"] [role="gridcell"][data-colindex="0"]';
            return document.querySelector(selector)!.textContent!;
          }),
        ).to.equal('Gucci');
      });

      // this test sometimes fails on webkit for some reason
      it.skipIf(browserType.name() === 'webkit' && process.env.CIRCLECI)(
        'should reorder columns by dropping into the header',
        async () => {
          await renderFixture('DataGrid/ColumnReorder');

          expect(await page.locator('[role="row"]').first().textContent()).to.equal('brandyear');

          const brand = page.locator('[role="columnheader"][aria-colindex="1"] > [draggable]');
          const year = page.locator('[role="columnheader"][aria-colindex="2"] > [draggable]');
          await brand.dragTo(year);

          expect(
            await page.evaluate(() => document.querySelector('[role="row"]')!.textContent!),
          ).to.equal('yearbrand');
        },
      );

      // this test sometimes fails on webkit for some reason
      it.skipIf(browserType.name() === 'webkit' && process.env.CIRCLECI)(
        'should reorder columns by dropping into the grid row column',
        async () => {
          await renderFixture('DataGrid/ColumnReorder');

          expect(await page.locator('[role="row"]').first().textContent()).to.equal('brandyear');

          const brand = page.locator('[role="columnheader"][aria-colindex="1"] > [draggable]');
          const rowColumn1990 = page.locator(
            '[role="row"][data-rowindex="0"] [role="gridcell"][data-colindex="1"]',
          );
          await brand.dragTo(rowColumn1990);

          expect(await page.locator('[role="row"]').first().textContent()).to.equal('yearbrand');
        },
      );

      // this test sometimes fails on webkit for some reason
      it.skipIf(browserType.name() === 'webkit' && process.env.CIRCLECI)(
        'should reorder rows by dropping the row reorder cell on another row',
        async () => {
          await renderFixture('DataGridPro/RowReorder');

          const readRowOrder = () =>
            page.evaluate(() =>
              Array.from(
                document.querySelectorAll('[role="gridcell"][data-field="brand"]'),
                (cell) => cell.textContent,
              ),
            );

          await waitFor(async () => {
            expect(await readRowOrder()).to.deep.equal(['Nike', 'Adidas', 'Puma']);
          });

          const nikeReorderCell = page.locator(
            '[role="row"][data-rowindex="0"] [data-field="__reorder__"] [draggable]',
          );
          const pumaRow = page.locator('[role="row"][data-rowindex="2"]');
          // Drop into the lower half of the last row, so the dragged row lands below it.
          await nikeReorderCell.dragTo(pumaRow, { targetPosition: { x: 20, y: 45 } });

          await waitFor(async () => {
            expect(await readRowOrder()).to.deep.equal(['Adidas', 'Puma', 'Nike']);
          });
        },
      );

      // https://github.com/mui/mui-x/pull/9117
      it('should not trigger sorting after resizing', async () => {
        await renderFixture('DataGridPro/NotResize');

        const separator = page.locator('.MuiDataGrid-columnSeparator--resizable').first();
        const boundingBox = (await separator?.boundingBox())!;

        const x = boundingBox.x + boundingBox.width / 2;
        const y = boundingBox.y + boundingBox.height / 2;

        await page.mouse.move(x, y, { steps: 5 });
        await page.mouse.down();
        await page.mouse.move(x - 20, y, { steps: 5 });
        await page.mouse.up();

        expect(
          await page.evaluate(() =>
            document
              .querySelector('.MuiDataGrid-columnHeader--sorted')!
              .getAttribute('data-field')!,
          ),
        ).to.equal('brand');
      });

      it('should select one row', async () => {
        await renderFixture('DataGrid/CheckboxSelection');
        await page.click('[role="row"][data-rowindex="0"] [role="gridcell"] input');
        expect(
          await page.evaluate(
            () => document.querySelector('[role="row"][data-rowindex="0"]')!.className!,
          ),
        ).to.contain('Mui-selected');
      });

      it('should not scroll when changing the selected row', async () => {
        await renderFixture('DataGrid/RowSelection');
        await page.click('[role="row"][data-rowindex="0"] [role="gridcell"]');
        await page.evaluate(() =>
          document
            .querySelector('[role="row"][data-rowindex="3"] [role="gridcell"]')!
            .scrollIntoView(),
        );
        const scrollTop = await page.evaluate(
          () => document.querySelector('.MuiDataGrid-virtualScroller')!.scrollTop!,
        );
        expect(scrollTop).not.to.equal(0);
        await page.click('[role="row"][data-rowindex="3"] [role="gridcell"]');
        expect(
          await page.evaluate(
            () => document.querySelector('.MuiDataGrid-virtualScroller')!.scrollTop!,
          ),
        ).to.equal(scrollTop);
      });

      // if this test fails locally on chromium, be aware that it uses system locale format,
      // instead of one specified by the `locale`
      // webkit has issues with date input locale on circleci
      it.skipIf(browserType.name() === 'webkit' && process.env.CIRCLECI)(
        'should edit date cells',
        async () => {
          await renderFixture('DataGrid/KeyboardEditDate');

          // Edit date column
          expect(
            await page.locator('[role="gridcell"][data-field="birthday"]').textContent(),
          ).to.equal('2/29/1984');

          // set 06/25/1986
          await page.dblclick('[role="gridcell"][data-field="birthday"]');
          await page.type('[role="gridcell"][data-field="birthday"] input', '06/25/1986');

          await page.keyboard.press('Enter');

          expect(
            await page.locator('[role="gridcell"][data-field="birthday"]').textContent(),
          ).to.equal('6/25/1986');

          // Edit dateTime column
          expect(
            await page.locator('[role="gridcell"][data-field="lastConnection"]').textContent(),
          ).to.equal('2/20/2022, 6:50:00 AM');

          // start editing lastConnection
          await page.keyboard.press('ArrowRight');
          await page.keyboard.press('Enter');

          // set 01/31/2025 04:05:00 PM
          const dateTimeInput = page.locator(
            '[role="gridcell"][data-field="lastConnection"] input',
          );
          await dateTimeInput.fill('2025-01-31T16:05');

          await page.keyboard.press('Enter');

          await page.getByText('1/31/2025, 4:05:00 PM').waitFor();
        },
      );

      // https://github.com/mui/mui-x/issues/23414
      // Chromium clears the typing buffer of a date section whenever the value of the input
      // is written programmatically. Applying the new value after `onValueChange` deferred the
      // state update past the change event, so React reverted the input and rewrote it on the
      // next render, and every keystroke started a new buffer instead of extending the previous
      // one. Only the year is asserted, because the order of the day and month sections follows
      // the system locale on Chromium.
      it.skipIf(browserType.name() !== 'chromium')(
        'should keep the typing buffer of a date section between keystrokes',
        async () => {
          await renderFixture('DataGrid/KeyboardEditDateWithValueChange');

          await page.dblclick('[role="gridcell"][data-field="birthday"]');
          const input = page.locator('[role="gridcell"][data-field="birthday"] input');

          // Fill the first two sections to move the focus to the year section.
          await page.keyboard.type('0611');
          // Each of these keystrokes fires a change event and must extend the year buffer.
          await page.keyboard.type('1986');

          expect(await input.inputValue()).to.match(/^1986-/);
        },
      );

      // https://github.com/mui/mui-x/issues/3613
      it('should not lose cell focus when scrolling with arrow down', async () => {
        await renderFixture('DataGridPro/KeyboardNavigationFocus');

        async function keyDown() {
          await page.keyboard.down('ArrowDown');
          // wait between keydown events for virtualization
          await sleep(100);
        }

        const button = page.locator('text=initial focus');
        expect(await button.evaluate((node) => document.activeElement === node));

        await page.keyboard.down('Tab');

        await keyDown(); // 0
        await keyDown(); // 1
        await keyDown(); // 2
        await keyDown(); // 3

        expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).to.equal(
          'gridcell',
          'Expected cell to be focused',
        );
        expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('3');
      });

      // https://github.com/mui/mui-x/issues/3795#issuecomment-1025628771
      it('should allow horizontal scroll when there are more columns and no rows', async () => {
        await renderFixture('DataGrid/EmptyGrid');
        await page.locator('.MuiDataGrid-virtualScroller').waitFor();
        await page.mouse.move(150, 150);
        await page.mouse.wheel(50, 0);

        await page.waitForFunction(
          () => document.querySelector('.MuiDataGrid-virtualScroller')!.scrollLeft > 0,
        );
      });

      // https://github.com/mui/mui-x/issues/4190
      it('should move the focus from left pinned column to the cell in main render zone after pressing Tab during row editing', async () => {
        await renderFixture('DataGridPro/RowEditingWithPinnedColumns');

        await page.dblclick('[role="gridcell"][data-field="column0"]');
        await page.keyboard.down('Tab');

        expect(
          await page.evaluate(() => (document.activeElement as HTMLInputElement).value),
        ).to.equal('0-1');
      });

      // https://github.com/mui/mui-x/issues/5590
      it('should allow to click a button in NoRowsOverlay', async () => {
        await renderFixture('DataGrid/NoRowsOverlayWithButton');

        await page.click('[data-testid="refresh"]');

        expect(
          await page.evaluate(() => document.querySelector('[data-testid="refresh"]')!.textContent),
        ).to.equal('Clicked');
      });

      it('should start editing a cell when a printable char is pressed', async () => {
        await renderFixture('DataGrid/KeyboardEditInput');

        expect(await page.locator('[role="gridcell"][data-field="brand"]').textContent()).to.equal(
          'Nike',
        );

        await page.click('[role="gridcell"][data-field="brand"]');
        await page.keyboard.press('p');

        expect(
          await page.locator('[role="gridcell"][data-field="brand"] input').inputValue(),
        ).to.equal('p');
      });

      // https://github.com/mui/mui-x/issues/9281
      it('should return a number value when editing with a digit key press', async () => {
        await renderFixture('DataGrid/KeyboardEditNumber');

        await page.click('[role="gridcell"][data-field="age"]');
        await page.keyboard.press('1');
        await page.keyboard.press('Enter');

        expect(await page.getByTestId('new-value').textContent()).to.equal('number 1');
      });

      // https://github.com/mui/mui-x/issues/10582
      it('should update input value when editing starts with `0` key press', async () => {
        await renderFixture('DataGrid/KeyboardEditNumber');

        await page.click('[role="gridcell"][data-field="age"]');
        await page.keyboard.press('0');

        expect(
          await page.locator('[role="gridcell"][data-field="age"] input').inputValue(),
        ).to.equal('0');
      });

      // https://github.com/mui/mui-x/issues/10582
      it('should update input value when editing starts with `-` key press', async () => {
        await renderFixture('DataGrid/KeyboardEditNumber');

        await page.click('[role="gridcell"][data-field="age"]');
        await page.keyboard.press('-');

        expect(
          await page.locator('[role="gridcell"][data-field="age"] input').inputValue(),
        ).to.equal('');
      });

      // https://github.com/mui/mui-x/issues/9195
      it('should not paste "v" on Ctrl+V press', async () => {
        await renderFixture('DataGrid/KeyboardEditInput');

        await page.click('[role="gridcell"][data-field="brand"]');
        await page.keyboard.press('Control+v');

        expect(
          await page.locator('[role="gridcell"][data-field="brand"] input').inputValue(),
        ).not.to.equal('v');
      });

      // https://github.com/mui/mui-x/issues/12705
      it('should not crash if the date is invalid', async () => {
        await renderFixture('DataGrid/KeyboardEditDate');

        await page.hover('div[role="columnheader"][data-field="birthday"]');
        await page.click(
          'div[role="columnheader"][data-field="birthday"] button[aria-label="birthday column menu"]',
        );
        await page.click('"Filter"');
        await page.getByLabel('Value').focus();
        await page.keyboard.type('08/04/2024', { delay: 10 });

        let thrownError: Error | null = null;
        context.once('weberror', (webError: WebError) => {
          thrownError = webError.error();
          console.error(thrownError);
        });

        await page.keyboard.press('Backspace');

        await sleep(200);
        expect(thrownError).to.equal(null);
      });

      // https://github.com/mui/mui-x/issues/12290
      it('should properly set the width of a group header if the resize happened in a group with fluid columns', async () => {
        await renderFixture('DataGrid/ResizeWithFlex');
        await page.locator('.MuiDataGrid-columnSeparator--resizable').first().waitFor();

        const headers = await page.locator('.MuiDataGrid-columnHeaders > div').all();
        const columnHeader = headers.pop()!;

        const columns = columnHeader.locator('.MuiDataGrid-columnHeader');
        const separators = await columnHeader
          .locator('.MuiDataGrid-columnSeparator--resizable')
          .all();

        const moveSeparator = async (separator: Locator) => {
          const boundingBox = (await separator?.boundingBox())!;
          const x = boundingBox.x + boundingBox.width / 2;
          const y = boundingBox.y + boundingBox.height / 2;

          await page.mouse.move(x, y, { steps: 5 });
          await page.mouse.down();
          await page.mouse.move(x - 20, y, { steps: 5 });
          await page.mouse.up();
        };

        await moveSeparator(separators[0]);
        await moveSeparator(separators[1]);

        const groupHeaderWidth = await headers[0]
          .locator('.MuiDataGrid-columnHeader--filledGroup')
          .first()
          .evaluate((node) => node.clientWidth);
        const subGroupHeaderWidth = await headers[1]
          .locator('.MuiDataGrid-columnHeader--filledGroup')
          .first()
          .evaluate((node) => node.clientWidth);

        const groupHeaderColumnsTotalWidth = await columns.evaluateAll((elements) =>
          // last column is not part of the group
          elements.slice(0, -1).reduce((acc, element) => acc + element.clientWidth, 0),
        );
        const subGroupHeaderColumnsTotalWidth = await columns.evaluateAll((elements) =>
          // first and last columns are not part of the sub-group
          elements.slice(1, -1).reduce((acc, element) => acc + element.clientWidth, 0),
        );

        expect(groupHeaderWidth).to.equal(groupHeaderColumnsTotalWidth);
        expect(subGroupHeaderWidth).to.equal(subGroupHeaderColumnsTotalWidth);
      });

      // https://github.com/mui/mui-x/issues/3524#issuecomment-2313533915
      it('should allow vertical scroll when inside of a flex parent with maxHeight', async () => {
        await renderFixture('DataGrid/MaxHeight');
        await page.locator('.MuiDataGrid-virtualScroller').waitFor();
        await page.mouse.move(150, 150);
        await page.mouse.wheel(0, 50);

        await page.waitForFunction(
          () => document.querySelector('.MuiDataGrid-virtualScroller')!.scrollTop > 0,
        );
      });

      // https://github.com/mui/mui-x/issues/14726
      it('should not cause scroll jumping when the focused cell is outside of the viewport', async () => {
        await renderFixture('DataGrid/DynamicRowHeight');

        await page.click('[role="row"][data-id="2"] [role="gridcell"][data-field="id"]');

        const scrollPositions: number[] = [];
        await page.exposeFunction('storeScrollPosition', async (scrollTop: number) => {
          scrollPositions.push(scrollTop);
        });
        await page.evaluate(() => {
          const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
          virtualScroller.addEventListener('scroll', () => {
            // @ts-expect-error Playwright exposes storeScrollPosition on the browser window for this test.
            window.storeScrollPosition(virtualScroller.scrollTop);
          });
        });

        await page.mouse.wheel(0, 150);
        await page.waitForTimeout(500);

        const hadScrollJump = scrollPositions.some((scrollTop, index) => {
          if (index === 0) {
            return false;
          }
          // When scrolling down, the scrollTop should be always decreasing
          const prevScrollTop = scrollPositions[index - 1];
          return scrollTop < prevScrollTop;
        });

        expect(hadScrollJump).to.equal(false, `Scroll jumped, scrollPositions: ${scrollPositions}`);
      });
    });

    describe('<DatePicker />', () => {
      describe('<DesktopDatePicker />', () => {
        it('should allow selecting a value', async () => {
          await renderFixture('DatePicker/BasicDesktopDatePicker');
          await page.getByRole('button').click();
          expect(
            await page.getByRole('gridcell', { name: '17' }).getAttribute('aria-current'),
          ).to.equal('date');
          await page.getByRole('gridcell', { name: '11' }).click();

          // assert that the dialog closes after selection is complete
          // could run into race condition otherwise
          await page.waitForSelector('[role="dialog"]', { state: 'detached' });
          expect(await page.getByRole('textbox', { includeHidden: true }).inputValue()).to.equal(
            '04/11/2022',
          );
        });

        // assertion for: https://github.com/mui/mui-x/issues/12652
        it('should allow field editing after opening and closing the picker', async () => {
          await renderFixture('DatePicker/BasicDesktopDatePicker');

          // open picker
          await page.getByRole('button').click();
          await page.waitForSelector('[role="dialog"]', { state: 'attached' });
          // close picker
          await page.getByRole('button', { name: 'Choose date' }).click();
          await page.waitForSelector('[role="dialog"]', { state: 'detached' });

          await page.getByRole(`spinbutton`, { name: 'Month' }).fill('04');
          await page.getByRole(`spinbutton`, { name: 'Day' }).fill('11');
          await page.getByRole(`spinbutton`, { name: 'Year' }).fill('2022');

          const input = page.getByRole('textbox', { includeHidden: true });
          expect(await input.inputValue()).to.equal('04/11/2022');
        });

        it('should allow filling in a value and clearing a value', async () => {
          await renderFixture('DatePicker/BasicDesktopDatePicker');

          const input = page.getByRole('textbox', { includeHidden: true });

          await page.getByRole(`spinbutton`, { name: 'Month' }).fill('04');
          await page.getByRole(`spinbutton`, { name: 'Day' }).fill('11');
          await page.getByRole(`spinbutton`, { name: 'Year' }).fill('2022');

          expect(await input.inputValue()).to.equal('04/11/2022');

          await page.keyboard.press('Control+a');
          expect(await page.evaluate(() => document.getSelection()?.toString())).to.equal(
            '04/11/2022',
          );

          await page.keyboard.press('Delete');
          expect(await input.inputValue()).to.equal('');
        });

        it('should handle change event on the input', async () => {
          await renderFixture('DatePicker/BasicDesktopDatePicker');

          const input = page.getByRole('textbox', { includeHidden: true });

          // The hidden `<input>` is the surface under test here, so we focus
          // it directly. With the current focus-delegation design, the focus
          // moves through to the first section on the first focus; the
          // subsequent `fill()` then sees `focused === true` in React state
          // and skips the re-entrant section-selection that would otherwise
          // race with the value setter. Tracked for refactor in
          // https://github.com/mui/mui-x/issues/22592.
          await input.focus();
          await input.fill('02/12/2020');

          expect(
            await page.getByRole('button', { name: /Choose date/ }).getAttribute('aria-label'),
          ).to.equal('Choose date, selected date is Feb 12, 2020');
        });

        it('should allow pasting a section', async () => {
          if (
            // Only firefox is capable of reliably running this test in CI and headless browsers
            (browserType.name() !== 'firefox' && process.env.CIRCLECI) ||
            // chromium seems to fail when running this test locally in headless mode
            (browserType.name() === 'chromium' && !process.env.CIRCLECI)
          ) {
            return;
          }
          await renderFixture('DatePicker/BasicDesktopDatePicker');

          const input = page.getByRole('textbox', { includeHidden: true });

          const isMac = platform() === 'darwin';
          const modifier = isMac ? 'Meta' : 'Control';

          const monthSection = page.getByRole(`spinbutton`, { name: 'Month' });
          const daySection = page.getByRole(`spinbutton`, { name: 'Day' });
          const yearSection = page.getByRole(`spinbutton`, { name: 'Year' });

          await monthSection.fill('04');
          await daySection.fill('11');
          await yearSection.fill('2022');

          // move to day section
          await yearSection.press('ArrowLeft');
          // copy day section value
          await daySection.press(`${modifier}+KeyC`);
          // move to month section
          await daySection.press('ArrowLeft');
          // initiate search query on month section
          await monthSection.press('1');
          // paste day section value to month section
          await monthSection.press(`${modifier}+KeyV`);

          expect(await input.inputValue()).to.equal('11/11/2022');

          // move back to month section
          await daySection.press('ArrowLeft');
          // check that the search query has been cleared after pasting
          await monthSection.press('2');
          expect(await input.inputValue()).to.equal('02/11/2022');
        });

        it('should focus the first field section after clearing a value', async () => {
          await renderFixture('DatePicker/BasicDesktopDatePicker');

          const monthSection = page.getByRole('spinbutton', { name: 'Month' });
          await monthSection.press('2');
          await page.getByRole('button', { name: 'Clear' }).click();

          expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('MM');
        });

        it('should keep the selected section when clicking the blank space after the last section', async () => {
          // Needs trusted input: Chromium delegates the focus to the nearest
          // section without the `preventDefault` on mousedown.
          await renderFixture('DatePicker/BasicDesktopDatePicker');

          await page.getByRole('spinbutton', { name: 'Day' }).click();

          const container = (await page
            .locator(`.${pickersSectionListClasses.root}`)
            .boundingBox())!;
          const year = (await page.getByRole('spinbutton', { name: 'Year' }).boundingBox())!;
          // Without blank space to click, the assertion below would pass vacuously.
          expect(container.x + container.width).to.be.greaterThan(year.x + year.width + 16);

          await page.mouse.click(
            container.x + container.width - 2,
            container.y + container.height / 2,
          );

          expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('DD');
        });

        it('should keep the selected section when clicking the padding of the field', async () => {
          // Needs trusted input: the browser blurs the section without the
          // `preventDefault` on mousedown, so the field flashes.
          await renderFixture('DatePicker/BasicDesktopDatePicker');

          await page.getByRole('spinbutton', { name: 'Day' }).click();

          const root = (await page.locator(`.${pickersOutlinedInputClasses.root}`).boundingBox())!;
          const container = (await page
            .locator(`.${pickersSectionListClasses.root}`)
            .boundingBox())!;
          // Without padding to click, the assertion below would pass vacuously.
          expect(container.x).to.be.greaterThan(root.x + 8);

          await page.mouse.click(root.x + 4, root.y + root.height / 2);

          expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('DD');
        });

        it('should correctly select a day in a calendar with "AdapterMomentJalaali"', async () => {
          await renderFixture('DatePicker/MomentJalaliDateCalendar');

          await page.getByRole('gridcell', { name: '11' }).click();

          const day11 = page.getByRole('gridcell', { name: '11' });
          expect(await day11.getAttribute('aria-selected')).to.equal('true');
          // check that selecting a day doesn't change the day text
          expect(await day11.textContent()).to.equal('11');
        });

        it('should assert that disabled field is not tabbable', async () => {
          await renderFixture('DatePicker/DesktopDatePickerDisabledField');

          const startButton = page.getByTestId('start-btn');

          await startButton.focus();
          await page.keyboard.press('Tab');

          const endButton = page.getByTestId('end-btn');
          expect(await endButton.evaluate((el) => document.activeElement === el)).to.equal(true);
        });
      });

      describe('<MobileDatePicker />', () => {
        it('should allow selecting a value', async () => {
          await renderFixture('DatePicker/BasicMobileDatePicker');

          await page.getByRole('button').click();
          await page.getByRole('gridcell', { name: '11' }).click();
          await page.getByRole('button', { name: 'OK' }).click();

          // assert that the dialog closes after selection is complete
          // could run into race condition otherwise
          await page.waitForSelector('[role="dialog"]', { state: 'detached' });
          expect(await page.getByRole('textbox', { includeHidden: true }).inputValue()).to.equal(
            '04/11/2022',
          );
        });
      });
    });

    describe('<DesktopDateTimePicker />', () => {
      it('should allow selecting a value', async () => {
        await renderFixture('DatePicker/BasicDesktopDateTimePicker');

        await page.getByRole('button').click();

        await page.getByRole('gridcell', { name: '11' }).click();
        await page.getByRole('option', { name: '3 hours' }).click();
        await page.getByRole('option', { name: '30 minutes' }).click();
        await page.getByRole('option', { name: 'PM' }).click();

        // dialog closes after user actively closes it
        await page.keyboard.press('Escape');
        await page.waitForSelector('[role="dialog"]', { state: 'detached' });
        expect(await page.getByRole('textbox', { includeHidden: true }).inputValue()).to.equal(
          '04/11/2022 03:30 PM',
        );
      });

      it('should allow selecting same view multiple times with keyboard', async () => {
        await renderFixture('DatePicker/BasicDesktopDateTimePicker');

        await page.getByRole('button').click();

        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');

        // move back to date calendar
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');

        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');

        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');

        // check that the picker has not been closed
        await page.waitForSelector('[role="dialog"]', { state: 'visible' });

        // Change the hours
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');

        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');

        // check that the picker has not been closed
        await page.waitForSelector('[role="dialog"]', { state: 'visible' });

        // Change the minutes
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');

        // Change the meridiem
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');

        // check that the picker has not been closed
        await page.waitForSelector('[role="dialog"]', { state: 'visible' });

        // Click 'OK' button to close dialog
        await page.getByRole('button', { name: 'OK' }).click();

        await page.waitForSelector('[role="dialog"]', { state: 'detached' });
        expect(await page.getByRole('textbox', { includeHidden: true }).inputValue()).to.equal(
          '04/21/2022 02:05 PM',
        );
      });

      it('should correctly select hours section when there are no time renderers', async () => {
        await renderFixture('DatePicker/DesktopDateTimePickerNoTimeRenderers');

        await page.getByRole('button').click();

        await page.getByRole('gridcell', { name: '11' }).click();

        // assert that the hours section has been selected using two APIs
        await waitFor(async () => {
          expect(await page.evaluate(() => document.getSelection()?.toString())).to.equal('12');
          expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('12');
        });
      });
    });

    describe('<DateRangePicker />', () => {
      it('should allow selecting a range value', async () => {
        // firefox in CI is not happy with this test
        if (browserType.name() === 'firefox') {
          return;
        }
        await renderFixture('DatePicker/MultiInputDesktopDateRangePicker');

        // Old selector: await page.getByRole('textbox', { name: 'Start' }).click();
        await page.locator(`.${pickersSectionListClasses.root}`).first().click();

        await page.getByRole('gridcell', { name: '11' }).first().click();
        await page.getByRole('gridcell', { name: '17' }).last().click();

        // assert that the tooltip closes after selection is complete
        await page.waitForSelector('[role="tooltip"]', { state: 'detached' });

        expect(
          await page.getByRole('textbox', { name: 'Start', includeHidden: true }).inputValue(),
        ).to.equal('04/11/2022');
        expect(
          await page.getByRole('textbox', { name: 'End', includeHidden: true }).inputValue(),
        ).to.equal('05/17/2022');
      });

      it('should not close the tooltip when the focus switches between inputs', async () => {
        // firefox in CI is not happy with this test
        if (browserType.name() === 'firefox') {
          return;
        }
        await renderFixture('DatePicker/MultiInputDesktopDateRangePicker');

        // Old selector: await page.getByRole('textbox', { name: 'Start' }).click();
        await page.locator(`.${pickersSectionListClasses.root}`).first().click();

        // assert that the tooltip has been opened
        await page.waitForSelector('[role="tooltip"]', { state: 'attached' });

        // Old selector: await page.getByRole('textbox', { name: 'End' }).click();
        await page.locator(`.${pickersSectionListClasses.root}`).last().click();

        // assert that the tooltip has not been closed after changing the active input
        await page.waitForSelector('[role="tooltip"]', { state: 'visible' });

        await page.keyboard.press('Escape');

        await page.waitForSelector('[role="tooltip"]', { state: 'detached' });
      });

      it('should have the same selection process as a non-range picker when using a single input field with an accessible DOM structure', async () => {
        // firefox in CI is not happy with this test
        if (browserType.name() === 'firefox') {
          return;
        }

        await renderFixture('DatePicker/ReadonlyDesktopDateRangePickerSingle');
        await page.getByRole('button').click();

        // assert that the dialog has been opened
        await page.waitForSelector('[role="dialog"]', { state: 'attached' });

        await page.getByRole('gridcell', { name: '11' }).first().click();
        await page.getByRole('gridcell', { name: '13' }).first().click();

        // assert that the tooltip closes after selection is complete
        await page.waitForSelector('[role="dialog"]', { state: 'detached' });

        expect(await page.getByRole('textbox', { includeHidden: true }).inputValue()).to.equal(
          '04/11/2022 – 04/13/2022',
        );
      });

      // TEMPORARY: finds the step where the test above hangs on webkit. Do not merge.
      /* eslint-disable no-await-in-loop */
      it.runIf(browserType.name() === 'webkit')(
        'DIAGNOSE the flaky single input range selection',
        { timeout: 30 * 60 * 1000 },
        async () => {
          const iterations = Number(process.env.DIAGNOSE_ITERATIONS ?? 200);
          const actionTimeout = 15000;
          const failures: string[] = [];
          const durations: number[] = [];

          const withLimit = <T>(promise: Promise<T>, label: string): Promise<T | string> =>
            Promise.race([
              promise.catch((error) => `${label} threw: ${error.message}`),
              sleep(5000).then(() => `${label} did not answer in 5s`),
            ]);

          const prepare = async () => {
            context.setDefaultTimeout(actionTimeout);
            await page.addInitScript(() => {
              const log: string[] = [];
              (window as any).diagnoseLog = log;
              ['pointerdown', 'pointerup', 'click', 'focusin', 'focusout', 'scroll'].forEach(
                (type) =>
                  window.addEventListener(
                    type,
                    (event) => {
                      const target = event.target as HTMLElement;
                      const point =
                        event instanceof MouseEvent ? `${event.clientX},${event.clientY}` : '';
                      const text = (target.textContent ?? '').slice(0, 12);
                      log.push(
                        `${Math.round(performance.now())} ${type} ${target.tagName ?? 'DOC'}:${text} ${point}`,
                      );
                    },
                    true,
                  ),
              );
            });
          };

          const readState = () =>
            page.evaluate(async () => {
              const wait = (ms: number) =>
                new Promise<string>((resolve) => {
                  setTimeout(() => resolve('none in 1s'), ms);
                });
              const start = performance.now();
              const frame = await Promise.race([
                new Promise<string>((resolve) => {
                  requestAnimationFrame(() => {
                    requestAnimationFrame(() =>
                      resolve(`2 frames in ${Math.round(performance.now() - start)}ms`),
                    );
                  });
                }),
                wait(1000),
              ]);
              const paper = document.querySelector<HTMLElement>('.MuiPickerPopper-paper');
              const cells = Array.from(document.querySelectorAll<HTMLElement>('[role="gridcell"]'));
              const describeCell = (day: string) => {
                const cell = cells.find((element) => element.textContent === day);
                if (!cell) {
                  return 'missing';
                }
                const rect = cell.getBoundingClientRect();
                const x = rect.x + rect.width / 2;
                const y = rect.y + rect.height / 2;
                const hit = document.elementFromPoint(x, y);
                return `center ${Math.round(x)},${Math.round(y)} hit ${hit?.tagName}:${hit?.textContent?.slice(0, 12)}`;
              };
              return {
                frame,
                now: Math.round(performance.now()),
                visibility: document.visibilityState,
                hasFocus: document.hasFocus(),
                dialog: document.querySelector('[role="dialog"]') !== null,
                paperStyle: paper?.getAttribute('style'),
                paperTransform: paper ? getComputedStyle(paper).transform : null,
                scroll: `${window.scrollX},${window.scrollY}`,
                selected: cells
                  .filter((element) => element.getAttribute('aria-selected') === 'true')
                  .map((element) => element.textContent),
                active: `${document.activeElement?.tagName}:${document.activeElement?.textContent?.slice(0, 12)}`,
                input: document.querySelector('input')?.value,
                day11: describeCell('11'),
                day13: describeCell('13'),
                log: (window as any).diagnoseLog,
              };
            });

          await prepare();

          let browserAge = 'whole suite';
          let roundsInBrowser = 0;
          let shouldRelaunch = false;

          for (let i = 0; i < iterations && failures.length < 5; i += 1) {
            // The first half keeps the browser that ran the suite, like the flaky test does.
            if (shouldRelaunch || (i >= iterations / 2 && i % 10 === 0)) {
              await context.close();
              await browser.close();
              await initializeEnvironment(browserType);
              await prepare();
              browserAge = 'new';
              roundsInBrowser = 0;
              shouldRelaunch = false;
            }
            roundsInBrowser += 1;

            let step = '';
            const start = performance.now();
            const timeline: string[] = [];
            const enter = (name: string) => {
              step = name;
              timeline.push(`${name} at ${Math.round(performance.now() - start)}ms`);
            };
            try {
              // Same steps as the test that runs before the flaky one.
              enter('previous test');
              await renderFixture('DatePicker/MultiInputDesktopDateRangePicker');
              await page.locator(`.${pickersSectionListClasses.root}`).first().click();
              await page.waitForSelector('[role="tooltip"]', { state: 'attached' });
              await page.locator(`.${pickersSectionListClasses.root}`).last().click();
              await page.waitForSelector('[role="tooltip"]', { state: 'visible' });
              await Promise.race([
                page.keyboard.press('Escape'),
                sleep(actionTimeout).then(() => {
                  throw new Error('Escape press did not finish');
                }),
              ]);
              await page.waitForSelector('[role="tooltip"]', { state: 'detached' });

              enter('goto');
              await renderFixture('DatePicker/ReadonlyDesktopDateRangePickerSingle');
              enter('open');
              await page.getByRole('button').click();
              enter('dialog attached');
              await page.waitForSelector('[role="dialog"]', { state: 'attached' });
              enter('click 11');
              await page.getByRole('gridcell', { name: '11' }).first().click();
              enter('click 13');
              await page.getByRole('gridcell', { name: '13' }).first().click();
              enter('dialog detached');
              await page.waitForSelector('[role="dialog"]', { state: 'detached' });
              enter('value');
              expect(
                await page.getByRole('textbox', { includeHidden: true }).inputValue(),
              ).to.equal('04/11/2022 – 04/13/2022');
              const duration = Math.round(performance.now() - start);
              durations.push(duration);
              if (duration > 10000) {
                // eslint-disable-next-line no-console
                console.log(`DIAGNOSE SLOW iteration=${i} ${duration}ms: ${timeline.join(', ')}`);
              }
            } catch (error: any) {
              shouldRelaunch = true;
              const state = await withLimit(readState(), 'state');
              await sleep(2000);
              const later = await withLimit(readState(), 'later state');
              const report = [
                `DIAGNOSE FAILURE iteration=${i} browser=${browserAge} round=${roundsInBrowser} step="${step}"`,
                `timeline: ${timeline.join(', ')}`,
                error.message,
                `state: ${JSON.stringify(state)}`,
                `2s later: ${JSON.stringify(later)}`,
              ].join('\n');
              failures.push(report);
              // eslint-disable-next-line no-console
              console.log(report);
            }

            if (i % 10 === 9) {
              // eslint-disable-next-line no-console
              console.log(
                `DIAGNOSE ${i + 1}/${iterations} failures=${failures.length} slowest=${Math.max(...durations)}ms`,
              );
            }
          }

          expect(failures).to.deep.equal([]);
        },
      );

      /* eslint-enable no-await-in-loop */

      it('should not change timezone when changing the start date from non DST to DST', async () => {
        // firefox in CI is not happy with this test
        if (browserType.name() === 'firefox') {
          return;
        }
        const thrownErrors: string[] = [];
        context.on('weberror', (webError) => {
          thrownErrors.push(webError.error().message);
        });

        await renderFixture('DatePicker/SingleDesktopDateRangePickerWithTZ');

        // open the picker
        await page.getByRole('button').click();

        await page.getByRole('spinbutton', { name: 'Month' }).first().press('ArrowDown');

        expect(thrownErrors).not.to.contain(
          'The timezone of the start and the end date should be the same.',
        );
      });

      it('should keep the focus on the clicked section', async () => {
        // firefox in CI is not happy with this test
        if (browserType.name() === 'firefox') {
          return;
        }
        await renderFixture('DatePicker/DesktopDateRangePickerWithValue');

        const startDaySection = page.getByRole('spinbutton', { name: 'Day' }).first();
        await startDaySection.click();
        expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('12');

        const endYearSection = page.getByRole('spinbutton', { name: 'Year' }).last();
        await endYearSection.click();
        expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('2024');
      });

      it('should keep the focus on the clicked section with single input field', async () => {
        // firefox in CI is not happy with this test
        if (browserType.name() === 'firefox') {
          return;
        }
        await renderFixture('DatePicker/SingleDesktopDateRangePickerWithTZ');

        const startDaySection = page.getByRole('spinbutton', { name: 'Day' }).first();
        await startDaySection.click();
        expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('12');

        const endYearSection = page.getByRole('spinbutton', { name: 'Year' }).last();
        await endYearSection.click();
        expect(await page.evaluate(() => document.activeElement?.textContent)).to.equal('2024');
      });
    });
  });
});

describe('e2e: chromium on Android', () => {
  beforeAll(async () => {
    await initializeEnvironment(chromium, devices['Pixel 5']);
  });

  afterAll(async () => {
    await context.close();
    await browser.close();
  });

  it('should allow re-selecting value to have the same start and end date', async () => {
    await renderFixture('DatePicker/MultiInputDesktopDateRangePicker');

    // Old selector: await page.getByRole('textbox', { name: 'Start' }).tap();
    await page.locator(`.${pickersSectionListClasses.root}`).first().tap();

    await page.getByRole('gridcell', { name: '11' }).first().tap();
    await page.getByRole('gridcell', { name: '17' }).first().tap();

    const toolbarButtons = await page.getByRole('button', { name: /Apr/ }).all();
    expect(await toolbarButtons[0].textContent()).to.equal('Apr 11');
    expect(await toolbarButtons[1].textContent()).to.equal('Apr 17');

    // tap twice on the same date to select a range within one day
    const april11 = page.getByRole('gridcell', { name: '11' }).first();
    await april11.tap();
    await april11.tap();

    expect(await toolbarButtons[0].textContent()).to.equal('Apr 11');
    expect(await toolbarButtons[1].textContent()).to.equal('Apr 11');
  });
});
