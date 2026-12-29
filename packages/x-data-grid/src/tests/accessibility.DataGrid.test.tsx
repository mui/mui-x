import { act, createRenderer, fireEvent, screen, waitFor, within } from '@mui/internal-test-utils';
import type { RefObject } from '@mui/x-internals/types';
import { DataGrid, gridClasses, useGridApiRef, GridPreferencePanelsValue } from '@mui/x-data-grid';
import type { GridApi } from '@mui/x-data-grid';
import {
  getCell,
  getColumnHeaderCell,
  openLongTextEditPopup,
  openLongTextViewPopup,
} from 'test/utils/helperFn';
import { useGridPrivateApiContext } from '@mui/x-data-grid/internals';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';

describe('<DataGrid /> - Accessibility', () => {
  const { render } = createRenderer();

  const baselineProps = {
    columns: [{ field: 'id' }],
    rows: [{ id: 0 }],
  };

  it('should use the `label` prop as the `aria-label` attribute of role="grid"', () => {
    render(<DataGrid {...baselineProps} label="Grid label" />);
    expect(document.querySelector('div[role="grid"]')).to.have.attribute(
      'aria-label',
      'Grid label',
    );
  });

  it('should only use the `label` prop as the `aria-label` attribute of role="grid" if `aria-label` is not provided', () => {
    render(<DataGrid {...baselineProps} label="Grid label" aria-label="Grid aria-label" />);
    expect(document.querySelector('div[role="grid"]')).to.have.attribute(
      'aria-label',
      'Grid aria-label',
    );
  });

  it('should only use the `label` prop as the `aria-label` attribute of role="grid" if `aria-labelledby` is not provided', () => {
    render(
      <DataGrid {...baselineProps} label="Grid label" aria-labelledby="Grid aria-labelledby" />,
    );
    expect(document.querySelector('div[role="grid"]')).to.have.attribute(
      'aria-labelledby',
      'Grid aria-labelledby',
    );
    expect(document.querySelector('div[role="grid"]')).not.to.have.attribute('aria-label');
  });

  it('should apply the rowheader role to cells in a row header column', () => {
    render(
      <div style={{ width: 300, height: 500 }}>
        <DataGrid
          rows={[
            { id: 0, brand: 'Nike' },
            { id: 1, brand: 'Adidas' },
            { id: 2, brand: 'Puma' },
          ]}
          columns={[{ field: 'brand', rowHeader: true }, { field: 'id' }]}
        />
      </div>,
    );

    expect(screen.getAllByRole('rowheader')).to.have.length(3);
    expect(getCell(0, 0)).to.have.attribute('role', 'rowheader');
    expect(getCell(0, 1)).to.have.attribute('role', 'gridcell');
  });

  // JSDOM has no layout, so every column stays inside the render context and the test would pass
  // whether or not row header cells are retained.
  it.skipIf(isJSDOM)(
    'should keep row header cells mounted during horizontal virtualization',
    async () => {
      const columns = Array.from({ length: 10 }, (_, index) => ({
        field: `field${index}`,
        width: 100,
        rowHeader: index === 0 || index === 9,
      }));
      const row = columns.reduce<Record<string, string | number>>(
        (model, column) => ({ ...model, [column.field]: column.field }),
        { id: 0 },
      );

      render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid rows={[row]} columns={columns} columnBufferPx={0} />
        </div>,
      );

      const firstRowHeader = getCell(0, 0);
      const lastRowHeader = getCell(0, 9);

      const virtualScroller = document.querySelector<HTMLElement>(
        `.${gridClasses.virtualScroller}`,
      )!;
      fireEvent.scroll(virtualScroller, { target: { scrollLeft: 700 } });

      await waitFor(() => {
        expect(getCell(0, 7)).to.have.attribute('data-field', 'field7');
      });
      expect(getCell(0, 0)).to.equal(firstRowHeader);
      expect(getCell(0, 9)).to.equal(lastRowHeader);

      // The retained cells keep their place in the reading order...
      const colIndexes = Array.from(
        document.querySelectorAll<HTMLElement>(
          '[role="row"][data-rowindex] :is([role="gridcell"], [role="rowheader"])',
        ),
      ).map((cell) => Number(cell.getAttribute('data-colindex')));
      expect(colIndexes).to.deep.equal([...colIndexes].sort((a, b) => a - b));

      // ...without taking up space, so the rendered cells stay aligned with their column headers.
      expect(getCell(0, 7).getBoundingClientRect().left).to.equal(
        getColumnHeaderCell(7).getBoundingClientRect().left,
      );
    },
  );

  // A cell collapsed outside the render context can hold the grid's tab stop: the row header is
  // retained, and `tabIndex.cell` outlives the focus state (it survives a click outside the grid).
  // Same JSDOM caveat as above.
  it.skipIf(isJSDOM)(
    'should not make a row header cell a tab stop while it is outside the render context',
    async () => {
      const columns = Array.from({ length: 10 }, (_, index) => ({
        field: `field${index}`,
        width: 100,
        rowHeader: index === 0,
      }));
      const row = columns.reduce<Record<string, string | number>>(
        (model, column) => ({ ...model, [column.field]: column.field }),
        { id: 0 },
      );

      let apiRef: RefObject<GridApi | null>;
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid apiRef={apiRef} rows={[row]} columns={columns} columnBufferPx={0} />
          </div>
        );
      }
      render(<Test />);

      act(() => {
        apiRef.current!.setCellFocus(0, 'field0');
      });
      expect(getCell(0, 0)).to.have.attribute('tabindex', '0');

      const virtualScroller = document.querySelector<HTMLElement>(
        `.${gridClasses.virtualScroller}`,
      )!;
      fireEvent.scroll(virtualScroller, { target: { scrollLeft: 700 } });

      await waitFor(() => {
        expect(getCell(0, 7)).to.have.attribute('data-field', 'field7');
      });

      // The cell keeps the focus it already had, but takes up no space, so tabbing into the grid
      // must not land on it.
      const rowHeader = getCell(0, 0);
      expect(rowHeader.getBoundingClientRect().width).to.equal(0);
      expect(rowHeader).to.have.attribute('tabindex', '-1');
      expect(document.activeElement).to.equal(rowHeader);

      // Scrolling the column back into view makes it a tab stop again.
      fireEvent.scroll(virtualScroller, { target: { scrollLeft: 0 } });
      await waitFor(() => {
        expect(getCell(0, 0)).to.have.attribute('tabindex', '0');
      });
    },
  );

  it('should apply the rowgroup role to the column headers', () => {
    render(<DataGrid {...baselineProps} />);

    expect(document.querySelector(`.${gridClasses.columnHeaders}`)).to.have.attribute(
      'role',
      'rowgroup',
    );
  });

  // See https://github.com/mui/mui-x/issues/24660
  it('should only expose the overlay as a row when there are no visible columns', () => {
    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid {...baselineProps} columnVisibilityModel={{ id: false }} />
      </div>,
    );

    const headers = document.querySelector<HTMLElement>(`.${gridClasses.columnHeaders}`)!;
    expect(within(headers).queryByRole('row')).to.equal(null);
    expect(headers.querySelector('[aria-rowindex]')).to.equal(null);

    const cell = screen
      .getByRole('button', { name: 'Manage columns' })
      .closest('[role="gridcell"]');
    expect(cell).not.to.equal(null);
    expect(cell!.parentElement).to.have.attribute('role', 'row');
  });

  it('should not expose the overlay as a row when there are visible columns', () => {
    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid {...baselineProps} rows={[]} />
      </div>,
    );

    expect(screen.getByText('No rows').closest('[role="row"]')).to.equal(null);
  });

  it('should not describe the keyboard reorder keys, which need Pro', () => {
    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid {...baselineProps} />
      </div>,
    );
    act(() => getCell(0, 0).focus());

    expect(getColumnHeaderCell(0)).not.to.have.attribute('aria-describedby');
    expect(getCell(0, 0)).not.to.have.attribute('aria-describedby');
  });

  describe('popups', () => {
    it('should not use role="tooltip" on the column menu popper', async () => {
      const { user } = render(<DataGrid {...baselineProps} />);

      await user.click(within(getColumnHeaderCell(0)).getByLabelText('id column menu'));

      expect(screen.getByRole('menu')).not.to.equal(null);
      expect(screen.queryByRole('tooltip')).to.equal(null);
    });

    it('should use role="dialog" on the columns panel labelled by its trigger', async () => {
      const { user } = render(<DataGrid {...baselineProps} showToolbar />);

      const button = screen.getByRole('button', { name: 'Columns' });
      expect(button).to.have.attribute('aria-haspopup', 'dialog');

      await user.click(button);

      const dialog = screen.getByRole('dialog');
      expect(button).to.have.attribute('aria-controls', dialog.id);
      expect(dialog).to.have.attribute('aria-labelledby', button.id);
      expect(screen.queryByRole('tooltip')).to.equal(null);
    });

    it('should use role="dialog" on the filter panel labelled by its trigger', async () => {
      const { user } = render(<DataGrid {...baselineProps} showToolbar />);

      const button = screen.getByRole('button', { name: 'Filters' });
      expect(button).to.have.attribute('aria-haspopup', 'dialog');

      await user.click(button);

      const dialog = screen.getByRole('dialog');
      expect(button).to.have.attribute('aria-controls', dialog.id);
      expect(dialog).to.have.attribute('aria-labelledby', button.id);
      expect(screen.queryByRole('tooltip')).to.equal(null);
    });

    it('should fall back to an aria-label on the filter panel opened from the column menu', async () => {
      const { user } = render(<DataGrid {...baselineProps} />);

      await user.click(within(getColumnHeaderCell(0)).getByLabelText('id column menu'));
      await user.click(screen.getByRole('menuitem', { name: 'Filter' }));

      const dialog = screen.getByRole('dialog', { name: 'Show filters' });
      expect(dialog).not.to.have.attribute('aria-labelledby');
    });

    it('should fall back to an aria-label on the columns panel opened programmatically', async () => {
      let apiRef: RefObject<GridApi | null>;
      function Test() {
        apiRef = useGridApiRef();
        return <DataGrid {...baselineProps} apiRef={apiRef} />;
      }
      render(<Test />);

      await act(async () => apiRef.current?.showPreferences(GridPreferencePanelsValue.columns));

      const dialog = screen.getByRole('dialog', { name: 'Select columns' });
      expect(dialog).not.to.have.attribute('aria-labelledby');
    });

    it('should keep trigger aria-controls valid across API and menu entry points', async () => {
      let apiRef: RefObject<GridApi | null>;
      function Test(props: { initialState?: any }) {
        apiRef = useGridApiRef();
        return <DataGrid {...baselineProps} apiRef={apiRef} showToolbar {...props} />;
      }

      const expectControlsDialog = (triggerName: string) => {
        const trigger = screen.getByRole('button', { name: triggerName });
        const dialog = screen.getByRole('dialog');
        expect(trigger).to.have.attribute('aria-expanded', 'true');
        expect(dialog.id).not.to.equal('');
        expect(trigger).to.have.attribute('aria-controls', dialog.id);
        expect(document.getElementById(dialog.id)).to.equal(dialog);
        return { trigger, dialog };
      };

      const expectFallbackControls = (triggerName: string, expectedLabel: string) => {
        const { dialog } = expectControlsDialog(triggerName);
        expect(dialog).to.have.attribute('aria-label', expectedLabel);
        expect(dialog).not.to.have.attribute('aria-labelledby');
      };

      const { user } = render(<Test />);

      await act(async () => apiRef.current?.showPreferences(GridPreferencePanelsValue.columns));
      expectFallbackControls('Columns', 'Select columns');

      await user.click(within(getColumnHeaderCell(0)).getByLabelText('id column menu'));
      await user.click(screen.getByRole('menuitem', { name: 'Filter' }));
      expectFallbackControls('Filters', 'Show filters');

      await act(async () => apiRef.current?.hidePreferences());
      await act(async () => apiRef.current?.showFilterPanel());
      expectFallbackControls('Filters', 'Show filters');

      await user.click(within(getColumnHeaderCell(0)).getByLabelText('id column menu'));
      await user.click(screen.getByRole('menuitem', { name: 'Manage columns' }));
      expectFallbackControls('Columns', 'Select columns');

      await act(async () => apiRef.current?.hidePreferences());
      const columnsTrigger = screen.getByRole('button', { name: 'Columns' });
      await user.click(columnsTrigger);
      await act(async () => apiRef.current?.showPreferences(GridPreferencePanelsValue.columns));
      const { dialog: sameDialog } = expectControlsDialog('Columns');
      expect(sameDialog).to.have.attribute('aria-labelledby', columnsTrigger.id);

      await act(async () => apiRef.current?.showPreferences(GridPreferencePanelsValue.filters));
      expectFallbackControls('Filters', 'Show filters');

      await act(async () => apiRef.current?.hidePreferences());
      await act(async () =>
        apiRef.current?.restoreState({
          preferencePanel: { open: true, openedPanelValue: GridPreferencePanelsValue.filters },
        }),
      );
      expectFallbackControls('Filters', 'Show filters');
    });

    it('should keep trigger aria-controls valid when opened from GridNoColumnsOverlay or initialState', async () => {
      const expectFallbackControls = (triggerName: string, expectedLabel: string) => {
        const trigger = screen.getByRole('button', { name: triggerName });
        const dialog = screen.getByRole('dialog');
        expect(trigger).to.have.attribute('aria-expanded', 'true');
        expect(dialog.id).not.to.equal('');
        expect(trigger).to.have.attribute('aria-controls', dialog.id);
        expect(document.getElementById(dialog.id)).to.equal(dialog);
        expect(dialog).to.have.attribute('aria-label', expectedLabel);
        expect(dialog).not.to.have.attribute('aria-labelledby');
      };

      const { user, unmount } = render(
        <DataGrid
          {...baselineProps}
          showToolbar
          initialState={{ columns: { columnVisibilityModel: { id: false } } }}
        />,
      );
      await user.click(screen.getByRole('button', { name: 'Manage columns' }));
      expectFallbackControls('Columns', 'Select columns');
      unmount();

      render(
        <DataGrid
          {...baselineProps}
          showToolbar
          initialState={{
            preferencePanel: { open: true, openedPanelValue: GridPreferencePanelsValue.columns },
          }}
        />,
      );
      expectFallbackControls('Columns', 'Select columns');
    });

    it('should give each grid instance its own preference panel id', async () => {
      render(
        <div>
          <DataGrid {...baselineProps} showToolbar />
          <DataGrid {...baselineProps} showToolbar />
        </div>,
      );

      const [firstTrigger, secondTrigger] = screen.getAllByRole('button', { name: 'Filters' });
      fireEvent.click(firstTrigger);
      const firstId = firstTrigger.getAttribute('aria-controls');
      expect(firstId).not.to.equal(null);

      fireEvent.click(secondTrigger);
      const secondId = secondTrigger.getAttribute('aria-controls');
      expect(secondId).not.to.equal(null);
      expect(secondId).not.to.equal(firstId);
    });
  });

  describe('column type: longText', () => {
    const longTextProps = {
      rows: [{ id: 0, bio: 'Long text content' }],
      columns: [{ field: 'bio', type: 'longText' as const, headerName: 'Biography' }],
    };

    it('expand button should have aria-haspopup and aria-expanded', async () => {
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...longTextProps} />
        </div>,
      );

      const cell = getCell(0, 0);
      await user.click(cell);

      const expandButton = cell.querySelector(
        'button[aria-haspopup="dialog"]',
      ) as HTMLButtonElement;
      expect(expandButton).to.have.attribute('aria-haspopup', 'dialog');
      expect(expandButton).to.have.attribute('aria-expanded', 'false');
      expect(expandButton).not.to.have.attribute('aria-controls');
    });

    it('edit popup should have role="dialog" with aria-label', async () => {
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            rows={[{ id: 0, bio: 'Long text content' }]}
            columns={[{ field: 'bio', type: 'longText', headerName: 'Biography', editable: true }]}
          />
        </div>,
      );

      const cell = getCell(0, 0);
      await openLongTextEditPopup(cell, user);

      const popup = screen.getByRole('dialog');
      expect(popup).to.have.attribute('aria-label', 'Biography');

      const textarea = screen.getByRole('textbox');
      expect(textarea.tagName).to.equal('TEXTAREA');
    });

    it('expand button should set aria-controls when view popup is open', async () => {
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...longTextProps} />
        </div>,
      );

      const cell = getCell(0, 0);
      await openLongTextViewPopup(cell, user, 'spacebar');

      const expandButton = cell.querySelector(
        'button[aria-haspopup="dialog"]',
      ) as HTMLButtonElement;
      expect(expandButton).to.have.attribute('aria-expanded', 'true');
      expect(expandButton).to.have.attribute('aria-controls');
    });
  });

  describe('live region', () => {
    let privateApi: ReturnType<typeof useGridPrivateApiContext>;

    function Footer() {
      privateApi = useGridPrivateApiContext();
      return null;
    }

    const getLiveRegions = () => screen.queryAllByRole('status');

    it('should render one empty live region per grid', () => {
      render(<DataGrid {...baselineProps} />);
      const regions = getLiveRegions();
      expect(regions).to.have.length(1);
      expect(regions[0]).to.have.attribute('aria-live', 'polite');
      expect(regions[0]).to.have.attribute('aria-atomic', 'true');
      expect(regions[0]).to.have.text('');
    });

    it('should render one live region for each grid', () => {
      render(
        <div>
          <DataGrid {...baselineProps} />
          <DataGrid {...baselineProps} />
        </div>,
      );
      expect(getLiveRegions()).to.have.length(2);
    });

    it('should render the live region outside of the virtual scroller', () => {
      render(<DataGrid {...baselineProps} />);
      const scroller = document.querySelector(`.${gridClasses.virtualScroller}`)!;
      expect(scroller.contains(getLiveRegions()[0])).to.equal(false);
    });

    it('should show the announced message', () => {
      render(<DataGrid {...baselineProps} slots={{ footer: Footer }} />);
      act(() => privateApi.current.announce('Row moved.'));
      expect(getLiveRegions()[0]).to.have.text('Row moved.');
    });

    it('should replace the message node when the same message is announced again', () => {
      render(<DataGrid {...baselineProps} slots={{ footer: Footer }} />);
      act(() => privateApi.current.announce('Row moved.'));
      const firstNode = getLiveRegions()[0].firstChild;
      act(() => privateApi.current.announce('Row moved.'));
      expect(getLiveRegions()[0]).to.have.text('Row moved.');
      expect(getLiveRegions()[0].firstChild).not.to.equal(firstNode);
    });
  });
});
