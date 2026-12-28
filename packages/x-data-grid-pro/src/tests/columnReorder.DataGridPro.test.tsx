import type { RefObject } from '@mui/x-internals/types';
import { createRenderer, fireEvent, createEvent, act } from '@mui/internal-test-utils';
import {
  getColumnHeadersTextContent,
  getColumnHeaderCell,
  getCell,
  raf,
} from 'test/utils/helperFn';
import {
  useGridApiRef,
  DataGridPro,
  gridClasses,
  gridColumnFieldsSelector,
} from '@mui/x-data-grid-pro';
import type { GridApi } from '@mui/x-data-grid-pro';
import { useBasicDemoData } from '@mui/x-data-grid-generator';
import { vi, describe, it, expect } from 'vitest';
import { getColumnReorderTargetIndex } from '../hooks/features/columnReorder/columnReorderUtils';

const isJSDOM = /jsdom/.test(window.navigator.userAgent);

function createDragOverEvent(target: ChildNode) {
  const dragOverEvent = createEvent.dragOver(target);
  // Safari 13 doesn't have DragEvent.
  // RTL fallbacks to Event which doesn't allow to set these fields during initialization.
  Object.defineProperty(dragOverEvent, 'clientX', { value: 1 });
  Object.defineProperty(dragOverEvent, 'clientY', { value: 1 });

  return dragOverEvent;
}

function createDragEndEvent(target: ChildNode, isOutsideTheGrid: boolean = false) {
  const dragEndEvent = createEvent.dragEnd(target);
  Object.defineProperty(dragEndEvent, 'dataTransfer', {
    value: { dropEffect: isOutsideTheGrid ? 'none' : 'copy' },
  });

  return dragEndEvent;
}

describe('<DataGridPro /> - Columns reorder', () => {
  const { render } = createRenderer();

  const baselineProps = {
    autoHeight: isJSDOM,
    rows: [
      {
        id: 0,
        brand: 'Nike',
      },
      {
        id: 1,
        brand: 'Adidas',
      },
    ],
    columns: [{ field: 'id' }, { field: 'brand' }],
  };

  it('resizing after columns reorder should respect the new columns order', async () => {
    let apiRef: RefObject<GridApi | null>;

    function TestCase(props: { width: number }) {
      const { width } = props;
      apiRef = useGridApiRef();
      return (
        <div style={{ width, height: 300 }}>
          <DataGridPro apiRef={apiRef} columns={baselineProps.columns} rows={baselineProps.rows} />
        </div>
      );
    }

    const { setProps } = render(<TestCase width={300} />);

    expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'brand']);
    await act(() => apiRef.current?.setColumnIndex('id', 1));
    await act(async () => {
      setProps({ width: 200 });
      // `hydrateRowsMeta()` inside `ResizeObserver -> requestAnimationFrame()`
      await raf();
    });
    expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'id']);
  });

  it('should not reset the column order when a prop change', async () => {
    let apiRef: RefObject<GridApi | null>;
    const rows = [{ id: 0, brand: 'Nike' }];
    const columns = [{ field: 'brand' }, { field: 'desc' }, { field: 'type' }];

    function Test() {
      apiRef = useGridApiRef();

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro apiRef={apiRef} rows={rows} columns={columns} />
        </div>
      );
    }

    const { forceUpdate } = render(<Test />);
    expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
    await act(() => apiRef.current?.setColumnIndex('brand', 2));
    expect(getColumnHeadersTextContent()).to.deep.equal(['desc', 'type', 'brand']);
    forceUpdate(); // test stability
    expect(getColumnHeadersTextContent()).to.deep.equal(['desc', 'type', 'brand']);
  });

  describe('setColumnIndex with hidden columns', () => {
    let apiRef: RefObject<GridApi | null> = { current: null };
    const rows = [{ id: 0, hidden: 0, a: 1, b: 2, c: 3 }];
    const columns = [{ field: 'hidden' }, { field: 'a' }, { field: 'b' }, { field: 'c' }];

    function Test() {
      apiRef = useGridApiRef();

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro
            apiRef={apiRef}
            rows={rows}
            columns={columns}
            initialState={{ columns: { columnVisibilityModel: { hidden: false } } }}
          />
        </div>
      );
    }

    it('should count all columns with `useVisibleColumns: false`', async () => {
      render(<Test />);
      const handleColumnIndexChange = vi.fn();
      apiRef.current?.subscribeEvent('columnIndexChange', handleColumnIndexChange);
      await act(() => apiRef.current?.setColumnIndex('c', 2, false));
      expect(getColumnHeadersTextContent()).to.deep.equal(['a', 'c', 'b']);
      expect(apiRef.current?.getColumnIndex('c', false)).to.equal(2);
      expect(handleColumnIndexChange.mock.calls[0][0]).to.deep.include({
        targetIndex: 2,
        oldIndex: 3,
      });
    });

    it('should count the visible columns with `useVisibleColumns: true`', async () => {
      render(<Test />);
      await act(() => apiRef.current?.setColumnIndex('c', 1, true));
      expect(getColumnHeadersTextContent()).to.deep.equal(['a', 'c', 'b']);
      expect(apiRef.current?.getColumnIndex('c')).to.equal(1);

      await act(() => apiRef.current?.setColumnIndex('a', 2, true));
      expect(getColumnHeadersTextContent()).to.deep.equal(['c', 'b', 'a']);
      expect(apiRef.current?.getColumnIndex('a')).to.equal(2);
    });

    it('should warn that the default changes in v10 when `useVisibleColumns` is omitted', async () => {
      render(<Test />);
      await expect(() => act(() => apiRef.current?.setColumnIndex('c', 2))).toWarnDev([
        'MUI X: The default value of `useVisibleColumns` in `setColumnIndex()` will change',
      ]);
      expect(getColumnHeadersTextContent()).to.deep.equal(['a', 'c', 'b']);
    });

    it('should not move the column when `useVisibleColumns: true` targets its current index', async () => {
      function TestMiddleHidden() {
        apiRef = useGridApiRef();

        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro
              apiRef={apiRef}
              rows={[{ id: 0, a: 1, hidden: 0, b: 2 }]}
              columns={[{ field: 'a' }, { field: 'hidden' }, { field: 'b' }]}
              initialState={{ columns: { columnVisibilityModel: { hidden: false } } }}
            />
          </div>
        );
      }

      render(<TestMiddleHidden />);
      const handleColumnIndexChange = vi.fn();
      apiRef.current?.subscribeEvent('columnIndexChange', handleColumnIndexChange);
      await act(() => apiRef.current?.setColumnIndex('b', 1, true));
      expect(gridColumnFieldsSelector(apiRef)).to.deep.equal(['a', 'hidden', 'b']);
      expect(handleColumnIndexChange.mock.calls.length).to.equal(0);
    });
  });

  it('should allow to reorder columns by dropping outside the header row', () => {
    const rows = [{ id: 0, brand: 'Nike' }];
    const columns = [{ field: 'brand' }, { field: 'desc' }, { field: 'type' }];

    function Test() {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro rows={rows} columns={columns} />
        </div>
      );
    }

    render(<Test />);
    expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
    const dragCol = getColumnHeaderCell(0).firstChild!;
    const targetCell = getCell(0, 2)!;

    fireEvent.dragStart(dragCol);
    fireEvent.dragEnter(targetCell);
    const dragOverEvent = createDragOverEvent(targetCell);
    fireEvent(targetCell, dragOverEvent);
    expect(getColumnHeadersTextContent()).to.deep.equal(['desc', 'type', 'brand']);

    const dragEndEvent = createDragEndEvent(dragCol);
    fireEvent(dragCol, dragEndEvent);
    expect(getColumnHeadersTextContent()).to.deep.equal(['desc', 'type', 'brand']);
  });

  it('should mark the dragged column header as moving during the drag', () => {
    const rows = [{ id: 0, brand: 'Nike' }];
    const columns = [{ field: 'brand' }, { field: 'desc' }];

    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGridPro rows={rows} columns={columns} />
      </div>,
    );
    const dragCol = getColumnHeaderCell(0).firstChild!;
    expect(getColumnHeaderCell(0)).not.to.have.class(gridClasses['columnHeader--moving']);

    fireEvent.dragStart(dragCol);
    expect(getColumnHeaderCell(0)).to.have.class(gridClasses['columnHeader--moving']);
    expect(getColumnHeaderCell(1)).not.to.have.class(gridClasses['columnHeader--moving']);

    fireEvent(dragCol, createDragEndEvent(dragCol));
    expect(getColumnHeaderCell(0)).not.to.have.class(gridClasses['columnHeader--moving']);
  });

  it('should support custom classes for the dragged column header', () => {
    const rows = [{ id: 0, brand: 'Nike' }];
    const columns = [{ field: 'brand' }, { field: 'desc' }];

    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGridPro
          rows={rows}
          columns={columns}
          classes={{ 'columnHeader--dragging': 'custom-dragging' }}
        />
      </div>,
    );

    // `composeClasses` joins the default and the custom class with a space, which `classList.add` rejects
    const dragCol = getColumnHeaderCell(0).firstChild! as Element;
    fireEvent.dragStart(dragCol);
    expect(dragCol).to.have.class('custom-dragging');
    expect(dragCol).to.have.class(gridClasses['columnHeader--dragging']);

    fireEvent(dragCol, createDragEndEvent(dragCol));
    expect(dragCol).not.to.have.class('custom-dragging');
    expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc']);
  });

  it('should cancel the reordering when dropping the column outside the grid', () => {
    const rows = [{ id: 0, brand: 'Nike' }];
    const columns = [{ field: 'brand' }, { field: 'desc' }, { field: 'type' }];

    function Test() {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro rows={rows} columns={columns} />
        </div>
      );
    }

    render(<Test />);
    expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
    const dragCol = getColumnHeaderCell(0).firstChild!;
    const targetCell = getCell(0, 2);

    fireEvent.dragStart(dragCol);
    fireEvent.dragEnter(targetCell);
    const dragOverEvent = createDragOverEvent(targetCell);
    fireEvent(targetCell, dragOverEvent);
    expect(getColumnHeadersTextContent()).to.deep.equal(['desc', 'type', 'brand']);

    const dragEndEvent = createDragEndEvent(dragCol, true);
    fireEvent(dragCol, dragEndEvent);
    expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
  });

  it('should keep the order of the columns when dragStart is fired and disableColumnReorder=true', () => {
    const rows = [{ id: 0, brand: 'Nike' }];
    const columns = [{ field: 'brand' }, { field: 'desc' }, { field: 'type' }];

    function Test() {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro rows={rows} columns={columns} disableColumnReorder />
        </div>
      );
    }

    render(<Test />);
    expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
    const columnHeader = getColumnHeaderCell(0);
    const columnHeaderDraggableContainer = columnHeader.firstChild!;
    fireEvent.dragStart(columnHeaderDraggableContainer.firstChild!);
    expect(columnHeaderDraggableContainer).not.to.have.class(gridClasses['columnHeader--dragging']);
  });

  it('should keep the order of the columns when dragEnd is fired and disableColumnReorder=true', () => {
    const rows = [{ id: 0, brand: 'Nike' }];
    const columns = [{ field: 'brand' }, { field: 'desc' }, { field: 'type' }];

    function Test() {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro rows={rows} columns={columns} disableColumnReorder />
        </div>
      );
    }

    render(<Test />);
    expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
    const dragCol = getColumnHeaderCell(2).firstChild!;
    const dragEndEvent = createDragEndEvent(dragCol, true);
    fireEvent(dragCol, dragEndEvent);
    expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
  });

  it('should call onColumnOrderChange after the column has been reordered', () => {
    const onColumnOrderChange = vi.fn();
    function Test() {
      const data = useBasicDemoData(1, 3);

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro {...data} onColumnOrderChange={onColumnOrderChange} />
        </div>
      );
    }

    render(<Test />);

    const dragCol = getColumnHeaderCell(0).firstChild!;
    const targetCell = getCell(0, 2)!;

    fireEvent.dragStart(dragCol);
    fireEvent.dragEnter(targetCell);
    const dragOverEvent = createDragOverEvent(targetCell);
    fireEvent(targetCell, dragOverEvent);
    const dragEndEvent = createDragEndEvent(dragCol);
    fireEvent(dragCol, dragEndEvent);

    expect(onColumnOrderChange.mock.calls.length).to.equal(1);
    expect(onColumnOrderChange.mock.lastCall?.[2].api.state.columns.orderedFields).to.deep.equal([
      'currencyPair',
      'price1M',
      'id',
    ]);
  });

  it('should not call onColumnOrderChange when the column is dropped at its original position', () => {
    const onColumnOrderChange = vi.fn();
    function Test() {
      const data = useBasicDemoData(1, 3);

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro {...data} onColumnOrderChange={onColumnOrderChange} />
        </div>
      );
    }

    render(<Test />);

    const dragCol = getColumnHeaderCell(0).firstChild!;
    fireEvent.dragStart(dragCol);
    const dragEndEvent = createDragEndEvent(dragCol);
    fireEvent(dragCol, dragEndEvent);

    expect(onColumnOrderChange.mock.calls.length).to.equal(0);
  });

  describe('column - disableReorder', () => {
    it('should not allow to start dragging a column with disableReorder=true', () => {
      const rows = [{ id: 0, brand: 'Nike' }];
      const columns = [
        { field: 'brand' },
        { field: 'desc', disableReorder: true },
        { field: 'type' },
      ];

      function Test() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro rows={rows} columns={columns} />
          </div>
        );
      }

      render(<Test />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
      const dragCol = getColumnHeaderCell(1).firstChild!;
      const targetCol = getColumnHeaderCell(0).firstChild!;

      fireEvent.dragStart(dragCol);

      expect(dragCol).to.have.attribute('draggable', 'false');
      expect(dragCol).not.to.have.class(gridClasses['columnHeader--dragging']);

      fireEvent.dragEnter(targetCol);
      const dragOverEvent = createDragOverEvent(targetCol);
      fireEvent(targetCol, dragOverEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);

      const dragEndEvent = createDragEndEvent(dragCol);
      fireEvent(dragCol, dragEndEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
    });

    it('should not allow to drag left of first visible column if it has disableReorder=true', () => {
      const rows = [{ id: 0, brand: 'Nike' }];
      const columns = [
        { field: 'brand', disableReorder: true },
        { field: 'desc' },
        { field: 'type' },
      ];

      function Test() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro rows={rows} columns={columns} />
          </div>
        );
      }

      render(<Test />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
      const dragCol = getColumnHeaderCell(1).firstChild!;
      const targetCol = getColumnHeaderCell(0).firstChild!;

      fireEvent.dragStart(dragCol);
      fireEvent.dragEnter(targetCol);
      const dragOverEvent = createDragOverEvent(targetCol);
      fireEvent(targetCol, dragOverEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);

      const dragEndEvent = createDragEndEvent(dragCol);
      fireEvent(dragCol, dragEndEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
    });

    it('should not allow to drag right of last visible column if it has disableReorder=true', () => {
      const rows = [{ id: 0, brand: 'Nike' }];
      const columns = [
        { field: 'brand' },
        { field: 'desc' },
        { field: 'type', disableReorder: true },
      ];

      function Test() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro rows={rows} columns={columns} />
          </div>
        );
      }

      render(<Test />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
      const dragCol = getColumnHeaderCell(1).firstChild!;
      const targetCol = getColumnHeaderCell(2).firstChild!;

      fireEvent.dragStart(dragCol);
      fireEvent.dragEnter(targetCol);
      const dragOverEvent = createDragOverEvent(targetCol);
      fireEvent(targetCol, dragOverEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);

      const dragEndEvent = createDragEndEvent(dragCol);
      fireEvent(dragCol, dragEndEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
    });

    it('should allow to drag right of a column with disableReorder=true if it is not the last visible one', () => {
      const rows = [{ id: 0, brand: 'Nike' }];
      const columns = [
        { field: 'brand' },
        { field: 'desc', disableReorder: true },
        { field: 'type' },
      ];

      function Test() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro rows={rows} columns={columns} />
          </div>
        );
      }

      render(<Test />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['brand', 'desc', 'type']);
      const dragCol = getColumnHeaderCell(0).firstChild!;
      const targetCol = getColumnHeaderCell(2).firstChild!;

      fireEvent.dragStart(dragCol);
      fireEvent.dragEnter(targetCol);
      const dragOverEvent2 = createDragOverEvent(targetCol);
      fireEvent(targetCol, dragOverEvent2);
      expect(getColumnHeadersTextContent()).to.deep.equal(['desc', 'type', 'brand']);

      const dragEndEvent = createDragEndEvent(dragCol);
      fireEvent(dragCol, dragEndEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal(['desc', 'type', 'brand']);
    });
  });

  it('should prevent drag events propagation', () => {
    const handleDragStart = vi.fn();
    const handleDragEnter = vi.fn();
    const handleDragOver = vi.fn();
    const handleDragEnd = vi.fn();
    function Test() {
      const data = useBasicDemoData(3, 3);

      return (
        <div
          draggable
          onDragStart={handleDragStart}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          style={{ width: 300, height: 300 }}
        >
          <DataGridPro {...data} rowReordering />
        </div>
      );
    }

    render(<Test />);

    const dragCol = getColumnHeaderCell(1).firstChild!;
    const targetCell = getCell(1, 2)!;

    fireEvent.dragStart(dragCol);
    fireEvent.dragEnter(targetCell);
    const dragOverCellEvent = createDragOverEvent(targetCell);
    fireEvent(targetCell, dragOverCellEvent);
    const dragEndColEvent = createDragEndEvent(dragCol);
    fireEvent(dragCol, dragEndColEvent);

    expect(handleDragStart.mock.calls.length).to.equal(0);
    expect(handleDragEnter.mock.calls.length).to.equal(0);
    expect(handleDragOver.mock.calls.length).to.equal(0);
    expect(handleDragEnd.mock.calls.length).to.equal(0);
  });

  it('should not prevent dragenter propagation when no column is dragged', () => {
    const handleDragEnter = vi.fn();
    function Test() {
      const data = useBasicDemoData(3, 3);

      return (
        <div onDragEnter={handleDragEnter} style={{ width: 300, height: 300 }}>
          <DataGridPro {...data} />
        </div>
      );
    }

    render(<Test />);

    fireEvent.dragEnter(getCell(1, 2)!);
    expect(handleDragEnter.mock.calls.length).to.equal(1);

    fireEvent.dragEnter(getColumnHeaderCell(1).firstChild!);
    expect(handleDragEnter.mock.calls.length).to.equal(2);
  });

  describe('reorder with column grouping', () => {
    it('should not allow to drag column outside of its group', () => {
      const rows = [{ id: 0 }];
      const columns = [{ field: 'col1' }, { field: 'col2' }, { field: 'col3' }];

      const columnGroupingModel = [
        { groupId: 'col12', children: [{ field: 'col1' }, { field: 'col2' }] },
      ];

      function Test() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro rows={rows} columns={columns} columnGroupingModel={columnGroupingModel} />
          </div>
        );
      }

      render(<Test />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['col12', '', 'col1', 'col2', 'col3']);
      const dragCol = getColumnHeaderCell(0, 1).firstChild!;
      const targetCol = getColumnHeaderCell(2, 1).firstChild!;

      fireEvent.dragStart(dragCol);
      fireEvent.dragEnter(targetCol);
      const dragOverEvent2 = createDragOverEvent(targetCol);
      fireEvent(targetCol, dragOverEvent2);
      expect(getColumnHeadersTextContent()).to.deep.equal(['col12', '', 'col1', 'col2', 'col3']);

      const dragEndEvent = createDragEndEvent(dragCol);
      fireEvent(dragCol, dragEndEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal(['col12', '', 'col1', 'col2', 'col3']);
    });

    describe('column - hidden', () => {
      it('should use the correct start and end index', () => {
        const rows = [{ id: 0 }];
        const columns = [
          { field: 'col1' },
          { field: 'col2' },
          { field: 'col3' },
          { field: 'col4' },
        ];

        const columnGroupingModel = [
          { groupId: 'col23', children: [{ field: 'col2' }, { field: 'col3' }] },
        ];

        function Test() {
          return (
            <div style={{ width: 300, height: 300 }}>
              <DataGridPro
                rows={rows}
                columns={columns}
                columnGroupingModel={columnGroupingModel}
                columnVisibilityModel={{ col1: false }}
              />
            </div>
          );
        }

        render(<Test />);
        expect(getColumnHeadersTextContent()).to.deep.equal(['col23', '', 'col2', 'col3', 'col4']);
        const dragCol = getColumnHeaderCell(0, 1).firstChild!;
        const col3 = getColumnHeaderCell(1, 1).firstChild!;
        const col4 = getColumnHeaderCell(2, 1).firstChild!;

        // Do not allow to move col2 after col4
        fireEvent.dragStart(dragCol);
        fireEvent.dragEnter(col3);
        const dragOverEvent1 = createDragOverEvent(col3);
        fireEvent(col3, dragOverEvent1);
        expect(getColumnHeadersTextContent()).to.deep.equal(['col23', '', 'col3', 'col2', 'col4']);

        // Allow to move col2 after col3
        fireEvent.dragEnter(col4);
        const dragOverEvent2 = createDragOverEvent(col4);
        fireEvent(col4, dragOverEvent2);
        expect(getColumnHeadersTextContent()).to.deep.equal(['col23', '', 'col3', 'col2', 'col4']);
      });

      it('should consider moving the column between hidden columns if it respect group constraint and visible behavior', () => {
        const rows = [{ id: 0 }];
        const columns = [{ field: 'col1' }, { field: 'col2' }, { field: 'col3' }];

        const columnGroupingModel = [
          { groupId: 'col23', children: [{ field: 'col2' }, { field: 'col3' }] },
        ];

        function Test(props: any) {
          return (
            <div style={{ width: 300, height: 300 }}>
              <DataGridPro
                rows={rows}
                columns={columns}
                columnGroupingModel={columnGroupingModel}
                columnVisibilityModel={{ col3: false }}
                {...props}
              />
            </div>
          );
        }

        const { setProps } = render(<Test />);
        expect(getColumnHeadersTextContent()).to.deep.equal(['', 'col23', 'col1', 'col2']);
        const dragCol = getColumnHeaderCell(0, 1).firstChild!;
        const targetCol = getColumnHeaderCell(1, 1).firstChild!;

        // Move col 1 after col 3 to respect column grouping consistency even if col3 is hidden
        fireEvent.dragStart(dragCol);
        fireEvent.dragEnter(targetCol);
        const dragOverEvent = createDragOverEvent(targetCol);
        fireEvent(targetCol, dragOverEvent);
        expect(getColumnHeadersTextContent()).to.deep.equal(['col23', '', 'col2', 'col1']);

        setProps({ columnVisibilityModel: {} });
        expect(getColumnHeadersTextContent()).to.deep.equal(['col23', '', 'col2', 'col3', 'col1']);
      });
    });

    it('should not allow to drag column inside a group', () => {
      const rows = [{ id: 0 }];
      const columns = [{ field: 'col1' }, { field: 'col2' }, { field: 'col3' }];

      const columnGroupingModel = [
        { groupId: 'col12', children: [{ field: 'col1' }, { field: 'col2' }] },
      ];

      function Test() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro rows={rows} columns={columns} columnGroupingModel={columnGroupingModel} />
          </div>
        );
      }

      render(<Test />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['col12', '', 'col1', 'col2', 'col3']);
      const dragCol = getColumnHeaderCell(2, 1).firstChild!;
      const targetCol = getColumnHeaderCell(1, 1).firstChild!;

      fireEvent.dragStart(dragCol);
      fireEvent.dragEnter(targetCol);
      const dragOverEvent2 = createDragOverEvent(targetCol);
      fireEvent(targetCol, dragOverEvent2);
      expect(getColumnHeadersTextContent()).to.deep.equal(['col12', '', 'col1', 'col2', 'col3']);

      const dragEndEvent = createDragEndEvent(dragCol);
      fireEvent(dragCol, dragEndEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal(['col12', '', 'col1', 'col2', 'col3']);
    });

    it('should allow to drag column outside of its group if it allows freeReordering', () => {
      const rows = [{ id: 0 }];
      const columns = [{ field: 'col1' }, { field: 'col2' }, { field: 'col3' }];

      const columnGroupingModel = [
        {
          groupId: 'col12',
          children: [{ field: 'col1' }, { field: 'col2' }],
          freeReordering: true,
        },
      ];

      function Test() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro rows={rows} columns={columns} columnGroupingModel={columnGroupingModel} />
          </div>
        );
      }

      render(<Test />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['col12', '', 'col1', 'col2', 'col3']);
      const dragCol = getColumnHeaderCell(0, 1).firstChild!;
      const targetCol = getColumnHeaderCell(2, 1).firstChild!;

      fireEvent.dragStart(dragCol);
      fireEvent.dragEnter(targetCol);
      const dragOverEvent2 = createDragOverEvent(targetCol);
      fireEvent(targetCol, dragOverEvent2);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'col12',
        '',
        'col12',
        'col2',
        'col3',
        'col1',
      ]);

      const dragEndEvent = createDragEndEvent(dragCol);
      fireEvent(dragCol, dragEndEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'col12',
        '',
        'col12',
        'col2',
        'col3',
        'col1',
      ]);
    });

    it('should allow to drag column inside a group if it allows freeReordering', () => {
      // TODO: I observed columns are always moved from left to right
      // The reason being that is:
      // - when event.clientX does not change we consider that column is moving to the right
      // - fireEvent.dragStart always set event.clientX = 1 (did not managed to modify this behavior)
      const rows = [{ id: 0 }];
      const columns = [{ field: 'col1' }, { field: 'col2' }, { field: 'col3' }];

      const columnGroupingModel = [
        {
          groupId: 'col23',
          children: [{ field: 'col2' }, { field: 'col3' }],
          freeReordering: true,
        },
      ];

      function Test() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro rows={rows} columns={columns} columnGroupingModel={columnGroupingModel} />
          </div>
        );
      }

      render(<Test />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['', 'col23', 'col1', 'col2', 'col3']);
      const dragCol = getColumnHeaderCell(0, 1).firstChild!;
      const targetCol = getColumnHeaderCell(1, 1).firstChild!;

      fireEvent.dragStart(dragCol);
      fireEvent.dragEnter(targetCol);
      const dragOverEvent2 = createDragOverEvent(targetCol);
      fireEvent(targetCol, dragOverEvent2);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'col23',
        '',
        'col23',
        'col2',
        'col1',
        'col3',
      ]);

      const dragEndEvent = createDragEndEvent(dragCol);
      fireEvent(dragCol, dragEndEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'col23',
        '',
        'col23',
        'col2',
        'col1',
        'col3',
      ]);
    });

    it('should allow to split a group with freeReordering in another group', () => {
      const rows = [{ id: 0 }];
      const columns = [{ field: 'col1' }, { field: 'col2' }, { field: 'col3' }];

      const columnGroupingModel = [
        {
          groupId: 'col123',
          children: [
            { field: 'col1' },
            {
              groupId: 'col23',
              children: [{ field: 'col2' }, { field: 'col3' }],
              freeReordering: true,
            },
          ],
        },
      ];

      function Test() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro rows={rows} columns={columns} columnGroupingModel={columnGroupingModel} />
          </div>
        );
      }

      render(<Test />);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'col123',
        '',
        'col23',
        'col1',
        'col2',
        'col3',
      ]);
      const dragCol = getColumnHeaderCell(0, 2).firstChild!;
      const targetCol = getColumnHeaderCell(1, 2).firstChild!;

      fireEvent.dragStart(dragCol);
      fireEvent.dragEnter(targetCol);
      const dragOverEvent2 = createDragOverEvent(targetCol);
      fireEvent(targetCol, dragOverEvent2);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'col123',
        'col23',
        '',
        'col23',
        'col2',
        'col1',
        'col3',
      ]);

      const dragEndEvent = createDragEndEvent(dragCol);
      fireEvent(dragCol, dragEndEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'col123',
        'col23',
        '',
        'col23',
        'col2',
        'col1',
        'col3',
      ]);
    });

    it('should block dragging outside of a group even at deeper level', () => {
      const rows = [{ id: 0 }];
      const columns = [{ field: 'col1' }, { field: 'col2' }, { field: 'col3' }];

      const columnGroupingModel = [
        {
          groupId: 'col12',
          children: [
            { field: 'col1' },
            {
              groupId: 'col2',
              children: [{ field: 'col2' }],
              freeReordering: true,
            },
          ],
        },
      ];

      function Test() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro rows={rows} columns={columns} columnGroupingModel={columnGroupingModel} />
          </div>
        );
      }

      render(<Test />);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'col12',
        '',
        '',
        'col2',
        '',
        'col1',
        'col2',
        'col3',
      ]);
      const dragCol = getColumnHeaderCell(0, 1).firstChild!;
      const targetCol = getColumnHeaderCell(2, 1).firstChild!;

      fireEvent.dragStart(dragCol);
      fireEvent.dragEnter(targetCol);
      const dragOverEvent2 = createDragOverEvent(targetCol);
      fireEvent(targetCol, dragOverEvent2);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'col12',
        '',
        '',
        'col2',
        '',
        'col1',
        'col2',
        'col3',
      ]);

      const dragEndEvent = createDragEndEvent(dragCol);
      fireEvent(dragCol, dragEndEvent);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'col12',
        '',
        '',
        'col2',
        '',
        'col1',
        'col2',
        'col3',
      ]);
    });
  });

  describe('getColumnReorderTargetIndex', () => {
    let apiRef: RefObject<GridApi | null>;

    function Test() {
      apiRef = useGridApiRef();
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro
            apiRef={apiRef}
            rows={[{ id: 0 }]}
            columns={[{ field: 'a' }, { field: 'b' }, { field: 'c' }]}
          />
        </div>
      );
    }

    const getTargetIndex = (targetField: string, direction: 'left' | 'right', isRtl: boolean) =>
      getColumnReorderTargetIndex(apiRef as any, {
        dragField: 'b',
        targetField,
        direction,
        isRtl,
        forbiddenIndexes: {},
      });

    it('should move toward the visual direction in LTR', () => {
      render(<Test />);
      expect(getTargetIndex('c', 'right', false)).to.equal(2);
      expect(getTargetIndex('a', 'left', false)).to.equal(0);
    });

    it('should not move when the target is on the other side in LTR', () => {
      render(<Test />);
      expect(getTargetIndex('c', 'left', false)).to.equal(null);
      expect(getTargetIndex('a', 'right', false)).to.equal(null);
    });

    it('should move toward the visual direction in RTL', () => {
      render(<Test />);
      expect(getTargetIndex('c', 'left', true)).to.equal(2);
      expect(getTargetIndex('a', 'right', true)).to.equal(0);
    });

    it('should not move when the target is on the other side in RTL', () => {
      render(<Test />);
      expect(getTargetIndex('c', 'right', true)).to.equal(null);
      expect(getTargetIndex('a', 'left', true)).to.equal(null);
    });
  });
});
