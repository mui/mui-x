import type { RefObject } from '@mui/x-internals/types';
import {
  DataGridPro,
  useGridApiRef,
  gridClasses,
  GridPinnedColumnPosition,
} from '@mui/x-data-grid-pro';
import type {
  GridApi,
  DataGridProProps,
  GridColumnGroupingModel,
  GridColDef,
} from '@mui/x-data-grid-pro';
import { useBasicDemoData } from '@mui/x-data-grid-generator';
import {
  createRenderer,
  fireEvent,
  screen,
  createEvent,
  act,
  waitFor,
} from '@mui/internal-test-utils';
import {
  $,
  $$,
  microtasks,
  getCell,
  getColumnHeaderCell,
  getColumnHeadersTextContent,
  getRow,
  getActiveCell,
  grid,
} from 'test/utils/helperFn';
import { fireUserEvent } from 'test/utils/fireUserEvent';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

// TODO Move to utils
// Fix https://github.com/mui/mui-x/pull/2085/files/058f56ac3c729b2142a9a28b79b5b13535cdb819#diff-db85480a519a5286d7341e9b8957844762cf04cdacd946331ebaaaff287482ec
function createDragOverEvent(target: ChildNode) {
  const dragOverEvent = createEvent.dragOver(target);
  // Safari 13 doesn't have DragEvent.
  // RTL fallbacks to Event which doesn't allow to set these fields during initialization.
  Object.defineProperty(dragOverEvent, 'clientX', { value: 1 });
  Object.defineProperty(dragOverEvent, 'clientY', { value: 1 });

  return dragOverEvent;
}

describe('<DataGridPro /> - Column pinning', () => {
  const { render } = createRenderer();

  let apiRef: RefObject<GridApi | null>;

  function TestCase({ nbCols = 20, ...other }: Partial<DataGridProProps> & { nbCols?: number }) {
    apiRef = useGridApiRef();
    const data = useBasicDemoData(1, nbCols);
    return (
      <div style={{ width: 302, height: 300 }}>
        <DataGridPro {...data} apiRef={apiRef} {...other} />
      </div>
    );
  }

  function ResizeObserverMock(
    callback: (entries: { borderBoxSize: [{ blockSize: number }] }[]) => void,
  ) {
    let timeout: ReturnType<typeof setTimeout>;

    return {
      observe: (element: HTMLElement) => {
        // Simulates the async behavior of the native ResizeObserver
        timeout = setTimeout(() => {
          callback([{ borderBoxSize: [{ blockSize: element.clientHeight }] }]);
        });
      },
      disconnect: () => {
        clearTimeout(timeout);
      },
      unobserve: () => {
        clearTimeout(timeout);
      },
    };
  }

  const originalResizeObserver = window.ResizeObserver;

  beforeEach(() => {
    const { userAgent } = window.navigator;

    if (userAgent.includes('Chrome') && !userAgent.includes('Headless')) {
      // Only use the mock in non-headless Chrome
      window.ResizeObserver = ResizeObserverMock as any;
    }
  });

  afterEach(() => {
    window.ResizeObserver = originalResizeObserver;
  });

  it.skipIf(isJSDOM)(
    'should scroll when the next cell to focus is covered by the left pinned columns',
    () => {
      render(<TestCase initialState={{ pinnedColumns: { left: ['id'] } }} />);
      const virtualScroller = document.querySelector(`.${gridClasses.virtualScroller}`)!;
      virtualScroller.scrollLeft = 100;
      act(() => virtualScroller.dispatchEvent(new Event('scroll')));
      const cell = getCell(0, 2);
      fireUserEvent.mousePress(cell);
      fireEvent.keyDown(cell, { key: 'ArrowLeft' });
      expect(virtualScroller.scrollLeft).to.equal(0);
    },
  );

  it.skipIf(isJSDOM)(
    'should scroll when the next cell to focus is covered by the right pinned columns',
    () => {
      render(<TestCase initialState={{ pinnedColumns: { right: ['price16M'] } }} />);
      const virtualScroller = document.querySelector(`.${gridClasses.virtualScroller}`)!;
      expect(virtualScroller.scrollLeft).to.equal(0);
      const cell = getCell(0, 1);
      fireUserEvent.mousePress(cell);
      fireEvent.keyDown(cell, { key: 'ArrowRight' });
      expect(virtualScroller.scrollLeft).to.equal(100);
    },
  );

  it.skipIf(isJSDOM)(
    'should increase the width of right pinned columns by resizing to the left',
    () => {
      render(<TestCase nbCols={3} initialState={{ pinnedColumns: { right: ['price1M'] } }} />);
      const columnHeader = getColumnHeaderCell(2);
      expect(columnHeader).toHaveInlineStyle({ width: '100px' });

      const separator = columnHeader.querySelector(
        `.${gridClasses['columnSeparator--resizable']}`,
      )!;
      fireEvent.mouseDown(separator, { clientX: 200 });
      fireEvent.mouseMove(separator, { clientX: 190, buttons: 1 });
      fireEvent.mouseUp(separator);

      expect(columnHeader).toHaveInlineStyle({ width: '110px' });
      expect(separator).to.have.class(gridClasses['columnSeparator--sideLeft']);
    },
  );

  it.skipIf(isJSDOM)(
    'should reduce the width of right pinned columns by resizing to the right',
    () => {
      render(<TestCase nbCols={3} initialState={{ pinnedColumns: { right: ['price1M'] } }} />);
      const columnHeader = getColumnHeaderCell(2);
      expect(columnHeader).toHaveInlineStyle({ width: '100px' });

      const separator = columnHeader.querySelector(
        `.${gridClasses['columnSeparator--resizable']}`,
      )!;
      fireEvent.mouseDown(separator, { clientX: 200 });
      fireEvent.mouseMove(separator, { clientX: 210, buttons: 1 });
      fireEvent.mouseUp(separator);

      expect(columnHeader).toHaveInlineStyle({ width: '90px' });
      expect(separator).to.have.class(gridClasses['columnSeparator--sideLeft']);
    },
  );

  it('should not allow to drag pinned columns', () => {
    render(
      <TestCase
        nbCols={3}
        initialState={{ pinnedColumns: { left: ['id'], right: ['price1M'] } }}
      />,
    );
    expect(getColumnHeaderCell(0).firstChild).to.have.attribute('draggable', 'false');
    expect(getColumnHeaderCell(2).firstChild).to.have.attribute('draggable', 'false');
  });

  it('should not allow to drop a column on top of a pinned column', () => {
    const onPinnedColumnsChange = vi.fn();
    render(
      <TestCase
        nbCols={3}
        initialState={{ pinnedColumns: { right: ['price1M'] } }}
        onPinnedColumnsChange={onPinnedColumnsChange}
      />,
    );

    const dragCol = getColumnHeaderCell(1).firstChild!;
    const targetCell = getCell(0, 2)!;
    fireEvent.dragStart(dragCol);
    fireEvent.dragEnter(targetCell);
    const dragOverEvent = createDragOverEvent(targetCell);
    fireEvent(targetCell, dragOverEvent);

    expect(onPinnedColumnsChange.mock.calls.length).to.equal(0);
  });

  it('should filter out invalid columns when blocking a column from being dropped', () => {
    render(<TestCase nbCols={3} initialState={{ pinnedColumns: { left: ['foo', 'bar'] } }} />);
    expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'Currency Pair', '1M']);
    const dragCol = getColumnHeaderCell(0).firstChild!;
    const targetCell = getCell(0, 1)!;
    fireEvent.dragStart(dragCol);
    fireEvent.dragEnter(targetCell);
    const dragOverEvent = createDragOverEvent(targetCell);
    fireEvent(targetCell, dragOverEvent);
    expect(getColumnHeadersTextContent()).to.deep.equal(['Currency Pair', 'id', '1M']);
  });

  it('should focus the last unpinned cell after a click on the empty space of a row', async () => {
    const { user } = render(
      <TestCase nbCols={3} initialState={{ pinnedColumns: { right: ['id'] } }} />,
    );
    await user.click(getRow(0).querySelector(`.${gridClasses.cellEmpty}`)!);
    expect(getActiveCell()).to.equal('0-1');
  });

  it('should not override the first left pinned column when checkboxSelection=true', () => {
    render(
      <TestCase nbCols={2} initialState={{ pinnedColumns: { left: ['id'] } }} checkboxSelection />,
    );
    expect(getColumnHeadersTextContent()).to.deep.equal(['id', '', 'Currency Pair']);
  });

  // Doesn't work with mocked window.getComputedStyle
  it.skipIf(isJSDOM)(
    'should add border to right pinned columns section when `showCellVerticalBorder={true}`',
    () => {
      render(
        <div style={{ width: 300, height: 500 }}>
          <TestCase showCellVerticalBorder initialState={{ pinnedColumns: { right: ['id'] } }} />
        </div>,
      );

      const computedStyle = window.getComputedStyle(
        document.querySelector<HTMLElement>('.MuiDataGrid-cell--pinnedRight')!,
      );
      const borderLeftColor = computedStyle.getPropertyValue('border-left-color');
      const borderLeftWidth = computedStyle.getPropertyValue('border-left-width');
      expect(borderLeftWidth).to.equal('1px');
      // should not be transparent
      expect(borderLeftColor).not.to.equal('rgba(0, 0, 0, 0)');
    },
  );

  // https://github.com/mui/mui-x/issues/12431
  it.skipIf(isJSDOM)('should not render unnecessary filler after the last row', () => {
    const rowHeight = 50;
    const columns: GridColDef[] = [
      { field: 'id', headerName: 'ID', width: 120 },
      { field: 'name', headerName: 'Name', width: 120 },
    ];
    const rows = [
      { id: 1, name: 'Robert Cooper' },
      { id: 2, name: 'Dora Wallace' },
      { id: 3, name: 'Howard Dixon' },
      { id: 4, name: 'Essie Reynolds' },
    ];

    render(
      <div style={{ height: 300, width: 300 }}>
        <DataGridPro
          rows={rows}
          columns={columns}
          initialState={{ pinnedColumns: { left: ['name'] } }}
          rowHeight={rowHeight}
          columnHeaderHeight={rowHeight}
        />
      </div>,
    );

    expect(grid('virtualScroller')?.scrollHeight).to.equal((rows.length + 1) * rowHeight);
  });

  it.skipIf(isJSDOM)('should apply the `classes` prop to the pinned filler elements', () => {
    render(
      <TestCase
        pinnedColumns={{ left: ['id'], right: ['currencyPair'] }}
        classes={{
          'filler--pinnedLeft': 'my_filler_left',
          'filler--pinnedRight': 'my_filler_right',
          'scrollbarFiller--pinnedRight': 'my_scrollbar_filler_right',
        }}
      />,
    );

    expect($(`.${gridClasses['filler--pinnedLeft']}`)).to.have.class('my_filler_left');
    expect($(`.${gridClasses['filler--pinnedRight']}`)).to.have.class('my_filler_right');
    expect($(`.${gridClasses['scrollbarFiller--pinnedRight']}`)).to.have.class(
      'my_scrollbar_filler_right',
    );
  });

  describe('props: onPinnedColumnsChange', () => {
    it('should call when a column is pinned', async () => {
      const handlePinnedColumnsChange = vi.fn();
      render(<TestCase onPinnedColumnsChange={handlePinnedColumnsChange} />);
      await act(() => apiRef.current?.pinColumn('currencyPair', GridPinnedColumnPosition.LEFT));
      expect(handlePinnedColumnsChange.mock.lastCall?.[0]).to.deep.equal({
        left: ['currencyPair'],
        right: [],
      });
      await act(() => apiRef.current?.pinColumn('price17M', GridPinnedColumnPosition.RIGHT));
      expect(handlePinnedColumnsChange.mock.lastCall?.[0]).to.deep.equal({
        left: ['currencyPair'],
        right: ['price17M'],
      });
    });

    // https://github.com/mui/mui-x/issues/19160
    it('should call after the column order is updated', async () => {
      const orderedFieldsInCallback: string[][] = [];
      render(
        <TestCase
          onPinnedColumnsChange={() => {
            orderedFieldsInCallback.push(apiRef.current!.state.columns.orderedFields);
          }}
        />,
      );
      const initialOrderedFields = apiRef.current!.state.columns.orderedFields;

      await act(() => apiRef.current?.pinColumn('price17M', GridPinnedColumnPosition.LEFT));
      expect(orderedFieldsInCallback).to.have.length(1);
      expect(orderedFieldsInCallback[0][0]).to.equal('price17M');
      expect(orderedFieldsInCallback[0]).to.deep.equal(apiRef.current!.state.columns.orderedFields);

      await act(() => apiRef.current?.unpinColumn('price17M'));
      expect(orderedFieldsInCallback).to.have.length(2);
      expect(orderedFieldsInCallback[1]).to.deep.equal(initialOrderedFields);
    });

    it('should not change the pinned columns when it is called', async () => {
      const handlePinnedColumnsChange = vi.fn();
      render(
        <TestCase
          pinnedColumns={{ left: ['currencyPair'] }}
          onPinnedColumnsChange={handlePinnedColumnsChange}
        />,
      );
      expect($$(`[role="gridcell"].${gridClasses['cell--pinnedLeft']}`)).to.have.length(1);
      await act(() => apiRef.current?.pinColumn('price17M', GridPinnedColumnPosition.LEFT));
      await microtasks();
      expect($$(`[role="gridcell"].${gridClasses['cell--pinnedLeft']}`)).to.have.length(1);
      expect(handlePinnedColumnsChange.mock.calls).to.have.length(1);
      expect(handlePinnedColumnsChange.mock.lastCall?.[0]).to.deep.equal({
        left: ['currencyPair', 'price17M'],
        right: [],
      });
    });
  });

  describe('prop: pinnedColumns', () => {
    it('should pin the columns specified', async () => {
      render(<TestCase pinnedColumns={{ left: ['currencyPair'] }} />);
      const cell = document.querySelector<HTMLDivElement>(
        `.${gridClasses['cell--pinnedLeft']}[data-field="currencyPair"]`,
      )!;
      expect(cell).not.to.equal(null);
    });

    it("should not change the pinned columns if the prop didn't change", async () => {
      render(<TestCase pinnedColumns={{ left: ['currencyPair'] }} />);
      expect(
        document.querySelector(`.${gridClasses['cell--pinnedLeft']}[data-field="currencyPair"]`),
      ).not.to.equal(null);
      await act(() => apiRef.current?.pinColumn('price17M', GridPinnedColumnPosition.LEFT));
      expect(
        document.querySelector(`.${gridClasses['cell--pinnedLeft']}[data-field="currencyPair"]`),
      ).not.to.equal(null);
    });

    it('should filter our duplicated columns', () => {
      render(<TestCase pinnedColumns={{ left: ['currencyPair'], right: ['currencyPair'] }} />);
      const cell = document.querySelector<HTMLDivElement>(
        `.${gridClasses['cell--pinnedLeft']}[data-field="currencyPair"]`,
      )!;
      expect(cell).not.to.equal(null);
      expect(
        document.querySelector(`.${gridClasses['cell--pinnedRight']}[data-field="currencyPair"]`),
      ).to.equal(null);
    });
  });

  describe('prop: disableColumnPinning', () => {
    it('should not add any button to the column menu', async () => {
      const { user } = render(<TestCase disableColumnPinning />);
      const columnCell = document.querySelector('[role="columnheader"][data-field="id"]')!;
      const menuIconButton = columnCell.querySelector('button[aria-label="brand column menu"]')!;

      await user.click(menuIconButton);
      expect(screen.queryByRole('menuitem', { name: 'Pin to left' })).to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'Pin to right' })).to.equal(null);
    });

    it('should allow to pin column using `initialState.pinnedColumns` prop', () => {
      render(<TestCase initialState={{ pinnedColumns: { left: ['id'] } }} disableColumnPinning />);
      const cell = document.querySelector<HTMLDivElement>(
        `.${gridClasses['cell--pinnedLeft']}[data-field="id"]`,
      )!;
      expect(cell).not.to.equal(null);
    });

    it('should allow to pin column using `pinnedColumns` prop', () => {
      render(<TestCase pinnedColumns={{ left: ['id'] }} disableColumnPinning />);
      const cell = document.querySelector<HTMLDivElement>(
        `.${gridClasses['cell--pinnedLeft']}[data-field="id"]`,
      )!;
      expect(cell).not.to.equal(null);
    });

    it('should allow to pin column using `apiRef.current.pinColumn`', async () => {
      render(<TestCase disableColumnPinning />);
      await act(() => apiRef.current?.pinColumn('id', GridPinnedColumnPosition.LEFT));
      const cell = document.querySelector<HTMLDivElement>(
        `.${gridClasses['cell--pinnedLeft']}[data-field="id"]`,
      )!;
      expect(cell).not.to.equal(null);
    });
  });

  describe('apiRef', () => {
    it('should reorder the columns to render the left pinned columns before all other columns', () => {
      render(<TestCase initialState={{ pinnedColumns: { left: ['currencyPair', 'price1M'] } }} />);
      expect($(`.${gridClasses['cell--pinnedLeft']}[data-field="currencyPair"]`)).not.to.equal(
        null,
      );
      expect($(`.${gridClasses['cell--pinnedLeft']}[data-field="price1M"]`)).not.to.equal(null);
    });

    it('should reorder the columns to render the right pinned columns after all other columns', () => {
      render(<TestCase initialState={{ pinnedColumns: { right: ['price16M', 'price17M'] } }} />);
      expect($(`.${gridClasses['cell--pinnedRight']}[data-field="price16M"]`)).not.to.equal(null);
      expect($(`.${gridClasses['cell--pinnedRight']}[data-field="price17M"]`)).not.to.equal(null);
    });

    it('should not crash if a non-existent column is pinned', () => {
      expect(() => {
        render(<TestCase initialState={{ pinnedColumns: { left: ['currency'] } }} />);
      }).not.to.throw();
      expect(() => {
        render(<TestCase initialState={{ pinnedColumns: { right: ['currency'] } }} />);
      }).not.to.throw();
    });

    describe('pinColumn', () => {
      it('should pin the given column', async () => {
        render(<TestCase />);
        expect($('[data-field="currencyPair"]')?.className).not.to.include('pinned');
        await act(() => apiRef.current?.pinColumn('currencyPair', GridPinnedColumnPosition.LEFT));
        expect($(`.${gridClasses['cell--pinnedLeft']}[data-field="currencyPair"]`)).not.to.equal(
          null,
        );
      });

      it('should change the side when called on a pinned column', async () => {
        render(<TestCase />);

        const renderZone = $(`.${gridClasses.virtualScrollerRenderZone}`)!;

        expect($(renderZone, '[data-field="currencyPair"]')!.className).not.to.include('pinned');

        await act(() => apiRef.current?.pinColumn('currencyPair', GridPinnedColumnPosition.LEFT));
        expect(
          $(renderZone, `.${gridClasses['cell--pinnedLeft']}[data-field="currencyPair"]`),
        ).not.to.equal(null);
        expect($(renderZone, '[data-field="currencyPair"]')!.className).to.include('pinned');

        await act(() => apiRef.current?.pinColumn('currencyPair', GridPinnedColumnPosition.RIGHT));
        expect($$(renderZone, `.${gridClasses['cell--pinnedLeft']}`).length).to.equal(0);
        expect(
          $(renderZone, `.${gridClasses['cell--pinnedRight']}[data-field="currencyPair"]`),
        ).not.to.equal(null);
      });

      it('should not change the columns when called on a pinned column with the same side', async () => {
        render(<TestCase />);
        await act(() => apiRef.current?.pinColumn('currencyPair', GridPinnedColumnPosition.LEFT));
        expect($$(`.${gridClasses['cell--pinnedLeft']}`)).to.have.length(1);
        await act(() => apiRef.current?.pinColumn('currencyPair', GridPinnedColumnPosition.LEFT));
        expect($$(`.${gridClasses['cell--pinnedLeft']}`)).to.have.length(1);
      });
    });

    describe('unpinColumn', () => {
      it('should unpin the given column', async () => {
        render(<TestCase />);
        await act(() => apiRef.current?.pinColumn('currencyPair', GridPinnedColumnPosition.LEFT));
        expect($$(`.${gridClasses['cell--pinnedLeft']}`).length).not.to.equal(0);
        await act(() => apiRef.current?.unpinColumn('currencyPair'));
        expect($$(`.${gridClasses['cell--pinnedLeft']}`).length).to.equal(0);
        const renderZone = $(`.${gridClasses.virtualScrollerRenderZone}`)!;
        expect(renderZone.querySelector('[data-field="currencyPair"]')).not.to.equal(null);
      });
    });

    describe('isColumnPinned', () => {
      it('should return the correct value', () => {
        render(
          <TestCase initialState={{ pinnedColumns: { left: ['id'], right: ['price16M'] } }} />,
        );
        expect(apiRef.current?.isColumnPinned('id')).to.equal(GridPinnedColumnPosition.LEFT);
        expect(apiRef.current?.isColumnPinned('price16M')).to.equal(GridPinnedColumnPosition.RIGHT);
        expect(apiRef.current?.isColumnPinned('currencyPair')).to.equal(false);
      });
    });

    // See https://github.com/mui/mui-x/issues/7819
    describe('`getCellElement` method should return cell element', () => {
      it('should return the correct value', () => {
        render(
          <TestCase initialState={{ pinnedColumns: { left: ['id'], right: ['price16M'] } }} />,
        );
        const cellElement = apiRef.current?.getCellElement(0, 'currencyPair');
        expect(cellElement).not.to.equal(null);
      });
    });
  });

  describe('column menu', () => {
    it('should pin the column to the left when clicking the "Pin to left" pinning button', async () => {
      const { user } = render(<TestCase />);
      const columnCell = $('[role="columnheader"][data-field="id"]')!;
      const menuIconButton = columnCell.querySelector('button[aria-label="id column menu"]')!;
      await user.click(menuIconButton);
      await user.click(screen.getByRole('menuitem', { name: 'Pin to left' }));
      expect($(`.${gridClasses['cell--pinnedLeft']}[data-field="id"]`)).not.to.equal(null);
    });

    it('should pin the column to the right when clicking the "Pin to right" pinning button', async () => {
      const { user } = render(<TestCase />);
      const columnCell = $('[role="columnheader"][data-field="id"]')!;
      const menuIconButton = columnCell.querySelector('button[aria-label="id column menu"]')!;
      await user.click(menuIconButton);
      await user.click(screen.getByRole('menuitem', { name: 'Pin to right' }));
      expect($(`.${gridClasses['cell--pinnedRight']}[data-field="id"]`)).not.to.equal(null);
    });

    it('should allow to invert the side when clicking on "Pin to right" pinning button on a left pinned column', async () => {
      const { user } = render(<TestCase initialState={{ pinnedColumns: { left: ['id'] } }} />);
      const columnCell = $('[role="columnheader"][data-field="id"]')!;
      const menuIconButton = columnCell.querySelector('button[aria-label="id column menu"]')!;
      await user.click(menuIconButton);
      await user.click(screen.getByRole('menuitem', { name: 'Pin to right' }));
      expect($(`.${gridClasses['cell--pinnedLeft']}[data-field="id"]`)).to.equal(null);
      expect($(`.${gridClasses['cell--pinnedRight']}[data-field="id"]`)).not.to.equal(null);
    });

    it('should allow to invert the side when clicking on "Pin to left" pinning button on a right pinned column', async () => {
      const { user } = render(<TestCase initialState={{ pinnedColumns: { right: ['id'] } }} />);
      const columnCell = $('[role="columnheader"][data-field="id"]')!;
      const menuIconButton = columnCell.querySelector('button[aria-label="id column menu"]')!;
      await user.click(menuIconButton);
      await user.click(screen.getByRole('menuitem', { name: 'Pin to left' }));
      expect($(`.${gridClasses['cell--pinnedRight']}[data-field="id"]`)).to.equal(null);
      expect($(`.${gridClasses['cell--pinnedLeft']}[data-field="id"]`)).not.to.equal(null);
    });

    it('should allow to unpin a pinned left column when clicking "Unpin" pinning button', async () => {
      const { user } = render(<TestCase initialState={{ pinnedColumns: { left: ['id'] } }} />);
      const columnCell = $('[role="columnheader"][data-field="id"]')!;
      const menuIconButton = columnCell.querySelector('button[aria-label="id column menu"]')!;
      await user.click(menuIconButton);
      await user.click(screen.getByRole('menuitem', { name: 'Unpin' }));
      expect($(`.${gridClasses['cell--pinnedLeft']}[data-field="id"]`)).to.equal(null);
    });

    describe('with fake timers', () => {
      it('should not render menu items if the column has `pinnable` equals to false', async () => {
        const { user } = render(
          <TestCase
            columns={[
              { field: 'brand', pinnable: true },
              { field: 'year', pinnable: false },
            ]}
            rows={[{ id: 0, brand: 'Nike', year: 1941 }]}
          />,
        );

        const brandHeader = document.querySelector('[role="columnheader"][data-field="brand"]')!;
        await user.click(brandHeader.querySelector('button[aria-label="brand column menu"]')!);
        expect(screen.queryByRole('menuitem', { name: 'Pin to left' })).not.to.equal(null);
        await user.keyboard('[Escape]');

        // Ensure that the first menu was closed
        await waitFor(() => {
          expect(screen.queryByRole('menuitem', { name: 'Pin to left' })).to.equal(null);
        });

        const yearHeader = document.querySelector('[role="columnheader"][data-field="year"]')!;
        await user.click(yearHeader.querySelector('button[aria-label="year column menu"]')!);
        expect(screen.queryByRole('menuitem', { name: 'Pin to left' })).to.equal(null);
      });
    });
  });

  describe('restore column position after unpinning', () => {
    it('should restore the position when unpinning existing columns', () => {
      const { setProps } = render(<TestCase nbCols={4} checkboxSelection disableVirtualization />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['', 'id', 'Currency Pair', '1M', '2M']);
      setProps({ pinnedColumns: { left: ['currencyPair', 'id'], right: ['__check__'] } });
      expect(getColumnHeadersTextContent()).to.deep.equal(['Currency Pair', 'id', '1M', '2M', '']);
      setProps({ pinnedColumns: { left: [], right: [] } });
      expect(getColumnHeadersTextContent()).to.deep.equal(['', 'id', 'Currency Pair', '1M', '2M']);
    });

    it('should restore the position when unpinning a column added after the first pinned column', async () => {
      const { setProps } = render(<TestCase nbCols={2} disableVirtualization />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'Currency Pair']);
      setProps({ pinnedColumns: { left: ['currencyPair'] } });
      expect(getColumnHeadersTextContent()).to.deep.equal(['Currency Pair', 'id']);
      await act(() => {
        apiRef.current?.updateColumns([{ field: 'foo' }, { field: 'bar' }]);
      });
      expect(getColumnHeadersTextContent()).to.deep.equal(['Currency Pair', 'id', 'foo', 'bar']);
      setProps({ pinnedColumns: { left: ['currencyPair', 'foo'] } });
      expect(getColumnHeadersTextContent()).to.deep.equal(['Currency Pair', 'foo', 'id', 'bar']);
      setProps({ pinnedColumns: {} });
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'Currency Pair', 'foo', 'bar']);
    });

    it('should restore the position of a column pinned before it is added', async () => {
      const { setProps } = render(
        <TestCase nbCols={2} pinnedColumns={{ left: ['foo'] }} disableVirtualization />,
      );
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'Currency Pair']);
      await act(() => apiRef.current?.updateColumns([{ field: 'foo' }, { field: 'bar' }]));
      expect(getColumnHeadersTextContent()).to.deep.equal(['foo', 'id', 'Currency Pair', 'bar']);
      setProps({ pinnedColumns: {} });
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'Currency Pair', 'foo', 'bar']);
    });

    it('should restore the position of a column unpinned after a column is removed', () => {
      const { setProps } = render(
        <TestCase
          nbCols={3}
          columns={[{ field: 'id' }, { field: 'currencyPair' }, { field: 'price1M' }]}
          pinnedColumns={{ left: ['price1M'] }}
          disableVirtualization
        />,
      );
      expect(getColumnHeadersTextContent()).to.deep.equal(['price1M', 'id', 'currencyPair']);
      setProps({ columns: [{ field: 'id' }, { field: 'price1M' }] });
      expect(getColumnHeadersTextContent()).to.deep.equal(['price1M', 'id']);
      setProps({ pinnedColumns: {}, columns: [{ field: 'id' }, { field: 'price1M' }] });
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'price1M']);
    });

    it('should restore the position when the column is reordered before being pinned', async () => {
      const { setProps } = render(<TestCase nbCols={4} disableVirtualization />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'Currency Pair', '1M', '2M']);
      await act(() => apiRef.current?.setColumnIndex('currencyPair', 2)); // move Currency Pair to index 2
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', '1M', 'Currency Pair', '2M']);
      setProps({ pinnedColumns: { left: ['currencyPair'] } });
      expect(getColumnHeadersTextContent()).to.deep.equal(['Currency Pair', 'id', '1M', '2M']);
      setProps({ pinnedColumns: {} });
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', '1M', 'Currency Pair', '2M']); // restored to reordered position
    });

    it('should restore the position when the neighboring columns are reordered', async () => {
      const { setProps } = render(<TestCase nbCols={4} disableVirtualization />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'Currency Pair', '1M', '2M']); // price1M's index = 2
      setProps({ pinnedColumns: { left: ['price1M'] } });
      expect(getColumnHeadersTextContent()).to.deep.equal(['1M', 'id', 'Currency Pair', '2M']);
      await act(() => apiRef.current?.setColumnIndex('id', 2));
      expect(getColumnHeadersTextContent()).to.deep.equal(['1M', 'Currency Pair', 'id', '2M']);
      setProps({ pinnedColumns: {} });
      expect(getColumnHeadersTextContent()).to.deep.equal(['Currency Pair', 'id', '1M', '2M']); // price1M's index = 2
    });

    it('should not crash when unpinning the first column', () => {
      const { setProps } = render(
        <TestCase
          nbCols={3}
          columns={[{ field: 'id' }, { field: 'currencyPair' }, { field: 'price1M' }]}
          pinnedColumns={{ left: ['id', 'currencyPair'] }}
          disableVirtualization
        />,
      );
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'currencyPair', 'price1M']);
      setProps({ pinnedColumns: { left: ['currencyPair'] } });
      expect(getColumnHeadersTextContent()).to.deep.equal(['currencyPair', 'id', 'price1M']);
    });

    it('should not crash when unpinning the last column', () => {
      const { setProps } = render(
        <TestCase
          nbCols={3}
          columns={[{ field: 'id' }, { field: 'currencyPair' }, { field: 'price1M' }]}
          pinnedColumns={{ right: ['currencyPair', 'price1M'] }}
          disableVirtualization
        />,
      );
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'currencyPair', 'price1M']);
      setProps({ pinnedColumns: { right: ['currencyPair'] } });
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'price1M', 'currencyPair']);
    });

    it('should not crash when removing a pinned column', () => {
      const { setProps } = render(
        <TestCase
          nbCols={3}
          columns={[{ field: 'id' }, { field: 'currencyPair' }, { field: 'price1M' }]}
          pinnedColumns={{ right: ['currencyPair'] }}
          disableVirtualization
        />,
      );
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'price1M', 'currencyPair']);
      setProps({
        pinnedColumns: { right: [] },
        columns: [{ field: 'id' }, { field: 'price1M' }],
      });
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'price1M']);
    });
  });

  describe('Column grouping', () => {
    const columns: GridColDef[] = [
      { field: 'id', headerName: 'ID', width: 90 },
      {
        field: 'firstName',
        headerName: 'First name',
        width: 150,
      },
      {
        field: 'lastName',
        headerName: 'Last name',
        width: 150,
      },
      {
        field: 'age',
        headerName: 'Age',
        type: 'number',
        width: 110,
      },
    ];

    const rows = [
      { id: 1, lastName: 'Snow', firstName: 'Jon', age: 35 },
      { id: 2, lastName: 'Lannister', firstName: 'Cersei', age: 42 },
      { id: 3, lastName: 'Lannister', firstName: 'Jaime', age: 45 },
      { id: 4, lastName: 'Stark', firstName: 'Arya', age: 16 },
      { id: 5, lastName: 'Targaryen', firstName: 'Daenerys', age: null },
      { id: 6, lastName: 'Melisandre', firstName: null, age: 150 },
      { id: 7, lastName: 'Clifford', firstName: 'Ferrara', age: 44 },
      { id: 8, lastName: 'Frances', firstName: 'Rossini', age: 36 },
      { id: 9, lastName: 'Roxie', firstName: 'Harvey', age: 65 },
    ];

    const columnGroupingModel: GridColumnGroupingModel = [
      {
        groupId: 'Internal',
        description: '',
        children: [{ field: 'id' }],
      },
      {
        groupId: 'Basic info',
        children: [
          {
            groupId: 'Full name',
            children: [{ field: 'lastName' }, { field: 'firstName' }],
          },
          { field: 'age' },
        ],
      },
    ];

    it('should create separate column groups for pinned and non-pinned columns having same column group', () => {
      render(
        <TestCase
          columns={columns}
          rows={rows}
          columnGroupingModel={columnGroupingModel}
          initialState={{ pinnedColumns: { right: ['age'] } }}
        />,
      );

      const firstNameLastNameColumnGroupHeader = document.querySelector(
        '[role="columnheader"][data-fields="|-firstName-|-lastName-|"]',
      )!;
      expect(firstNameLastNameColumnGroupHeader.textContent).to.equal('Basic info');
      const ageCellColumnGroupHeader = document.querySelector(
        '[role="columnheader"][data-fields="|-age-|"]',
      )!;
      expect(ageCellColumnGroupHeader.textContent).to.equal('Basic info');
    });
  });

  describe('pinned columns order in column management', () => {
    it('should keep pinned column order in column management panel when toggling columns', async () => {
      const { user } = render(
        <TestCase
          rows={[{ id: 1, brand: 'Nike' }]}
          columns={[{ field: 'id' }, { field: 'brand' }]}
          showToolbar
          initialState={{
            pinnedColumns: {
              left: ['brand'],
            },
          }}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Columns' }));

      const columnCheckboxes = screen.getAllByRole('checkbox');

      expect(columnCheckboxes[0]).to.have.attribute('name', 'brand');
      expect(columnCheckboxes[1]).to.have.attribute('name', 'id');

      await user.click(columnCheckboxes[1]);

      await user.click(screen.getByRole('button', { name: 'Columns' }));
      await user.click(screen.getByRole('button', { name: 'Columns' }));

      const checkboxesAfterToggle = screen.getAllByRole('checkbox');

      expect(checkboxesAfterToggle[0]).to.have.attribute('name', 'brand');
      expect(checkboxesAfterToggle[1]).to.have.attribute('name', 'id');
    });

    it('should keep pinned column order in column management panel when clicking show/hide all checkbox', async () => {
      const { user } = render(
        <TestCase
          rows={[{ id: 0, brand: 'Nike' }]}
          columns={[{ field: 'id' }, { field: 'brand' }]}
          showToolbar
          initialState={{
            pinnedColumns: {
              left: ['brand'],
            },
          }}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Columns' }));

      const columnCheckboxes = screen.getAllByRole('checkbox');

      expect(columnCheckboxes[0]).to.have.attribute('name', 'brand');
      expect(columnCheckboxes[1]).to.have.attribute('name', 'id');

      await user.click(columnCheckboxes[columnCheckboxes.length - 1]);

      await user.click(screen.getByRole('button', { name: 'Columns' }));
      await user.click(screen.getByRole('button', { name: 'Columns' }));

      const checkboxesAfterToggle = screen.getAllByRole('checkbox');
      expect(checkboxesAfterToggle[0]).to.have.attribute('name', 'brand');
      expect(checkboxesAfterToggle[1]).to.have.attribute('name', 'id');
    });

    it('should update column order when pinned columns are updated', async () => {
      const { user } = render(
        <TestCase
          rows={[{ id: 0, brand: 'Nike', price: 100 }]}
          columns={[{ field: 'id' }, { field: 'brand' }, { field: 'price' }]}
          showToolbar
          initialState={{
            pinnedColumns: {},
            columns: {
              columnVisibilityModel: { id: false },
            },
          }}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Columns' }));

      const columnCheckboxes = screen.getAllByRole('checkbox');

      expect(columnCheckboxes[0]).to.have.attribute('name', 'id');
      expect(columnCheckboxes[1]).to.have.attribute('name', 'brand');
      expect(columnCheckboxes[2]).to.have.attribute('name', 'price');

      await act(() => {
        apiRef.current?.pinColumn('brand', GridPinnedColumnPosition.LEFT);
        apiRef.current?.pinColumn('id', GridPinnedColumnPosition.RIGHT);
      });

      const checkboxesAfterPinning = screen.getAllByRole('checkbox');

      expect(checkboxesAfterPinning[0]).to.have.attribute('name', 'brand');
      expect(checkboxesAfterPinning[1]).to.have.attribute('name', 'price');
      expect(checkboxesAfterPinning[2]).to.have.attribute('name', 'id');
    });
  });
});
