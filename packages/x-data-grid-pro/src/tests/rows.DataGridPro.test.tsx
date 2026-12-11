import * as React from 'react';
import { createRenderer, act, fireEvent, waitFor } from '@mui/internal-test-utils';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { RefObject } from '@mui/x-internals/types';
import {
  $,
  $$,
  grid,
  gridOffsetTop,
  getCell,
  getRow,
  getColumnValues,
  getRows,
  getColumnHeaderCell,
  raf,
} from 'test/utils/helperFn';
import {
  useGridApiRef,
  DataGridPro,
  gridFocusCellSelector,
  gridClasses,
} from '@mui/x-data-grid-pro';
import type {
  GridRowModel,
  DataGridProProps,
  GridApi,
  GridValidRowModel,
} from '@mui/x-data-grid-pro';
import { useBasicDemoData, getBasicGridData } from '@mui/x-data-grid-generator';
import { isJSDOM } from 'test/utils/skipIf';

interface BaselineProps extends DataGridProProps {
  rows: GridValidRowModel[];
}

describe('<DataGridPro /> - Rows', () => {
  let baselineProps: BaselineProps;

  const { render } = createRenderer();

  describe('getRowId', () => {
    beforeEach(() => {
      baselineProps = {
        autoHeight: isJSDOM,
        rows: [
          {
            clientId: 'c1',
            first: 'Mike',
            age: 11,
          },
          {
            clientId: 'c2',
            first: 'Jack',
            age: 11,
          },
          {
            clientId: 'c3',
            first: 'Mike',
            age: 20,
          },
        ],
        columns: [{ field: 'clientId' }, { field: 'first' }, { field: 'age' }],
      };
    });

    it('should not crash with weird id', () => {
      const columns = [{ field: 'id' }];
      const rows = [{ id: "'1" }, { id: '"2' }];

      render(
        <div style={{ height: 300, width: 300 }}>
          <DataGridPro rows={rows} columns={columns} checkboxSelection />
        </div>,
      );
    });

    it('should allow to switch between cell mode', () => {
      let apiRef: RefObject<GridApi | null>;
      const editableProps = { ...baselineProps };
      editableProps.columns = editableProps.columns.map((col) => ({ ...col, editable: true }));
      const getRowId: DataGridProProps['getRowId'] = (row) => `${row.clientId}`;

      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro {...editableProps} apiRef={apiRef} getRowId={getRowId} />
          </div>
        );
      }
      render(<Test />);
      act(() => apiRef.current?.startCellEditMode({ id: 'c2', field: 'first' }));
      const cell = getCell(1, 1);

      expect(cell).to.have.class('MuiDataGrid-cell--editable');
      expect(cell).to.have.class('MuiDataGrid-cell--editing');
      expect(cell.querySelector('input')!.value).to.equal('Jack');
      act(() => apiRef.current?.stopCellEditMode({ id: 'c2', field: 'first' }));

      expect(cell).to.have.class('MuiDataGrid-cell--editable');
      expect(cell).not.to.have.class('MuiDataGrid-cell--editing');
      expect(cell.querySelector('input')).to.equal(null);
    });

    it('should not clone the row', () => {
      const getRowId: DataGridProProps['getRowId'] = (row) => `${row.clientId}`;
      let apiRef: RefObject<GridApi | null>;
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro {...baselineProps} getRowId={getRowId} apiRef={apiRef} />
          </div>
        );
      }
      render(<Test />);
      expect(apiRef!.current?.getRow('c1')).to.equal(baselineProps.rows[0]);
    });
  });

  describe('prop: rows', () => {
    it('should not throttle even when props.throttleRowsMs is defined', () => {
      const { rows, columns } = getBasicGridData(5, 2);

      function Test(props: Pick<DataGridProProps, 'rows'>) {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro
              {...props}
              columns={columns}
              autoHeight={isJSDOM}
              throttleRowsMs={100}
              disableVirtualization
            />
          </div>
        );
      }

      const { setProps } = render(<Test rows={rows.slice(0, 2)} />);

      expect(getColumnValues(0)).to.deep.equal(['0', '1']);
      setProps({ rows });
      expect(getColumnValues(0)).to.deep.equal(['0', '1', '2', '3', '4']);
    });
  });

  describe('apiRef: updateRows', () => {
    beforeEach(() => {
      baselineProps = {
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
          {
            id: 2,
            brand: 'Puma',
          },
        ],
        columns: [{ field: 'brand', headerName: 'Brand' }],
      };
    });

    let apiRef: RefObject<GridApi | null>;

    function TestCase(props: Partial<DataGridProProps>) {
      apiRef = useGridApiRef();
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro {...baselineProps} apiRef={apiRef} {...props} disableVirtualization />
        </div>
      );
    }

    describe('throttling', () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('should not throttle by default', () => {
        render(<TestCase />);
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
        act(() => apiRef.current?.updateRows([{ id: 1, brand: 'Fila' }]));
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Fila', 'Puma']);
      });

      it('should allow to enable throttle', async () => {
        render(<TestCase throttleRowsMs={100} />);
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);

        await act(async () => apiRef.current?.updateRows([{ id: 1, brand: 'Fila' }]));

        await act(async () => {
          await vi.advanceTimersByTimeAsync(10);
        });
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);

        await act(async () => {
          await vi.advanceTimersByTimeAsync(100);
        });
        // It seems that the trigger is not dependant only on timeout.
        vi.useRealTimers();
        await waitFor(async () => {
          expect(getColumnValues(0)).to.deep.equal(['Nike', 'Fila', 'Puma']);
        });
      });
    });

    it('should allow to update row data', () => {
      render(<TestCase />);
      act(() => apiRef.current?.updateRows([{ id: 1, brand: 'Fila' }]));
      act(() => apiRef.current?.updateRows([{ id: 0, brand: 'Pata' }]));
      act(() => apiRef.current?.updateRows([{ id: 2, brand: 'Pum' }]));
      expect(getColumnValues(0)).to.deep.equal(['Pata', 'Fila', 'Pum']);
    });

    it('update row data can also add rows', () => {
      render(<TestCase />);
      act(() => apiRef.current?.updateRows([{ id: 1, brand: 'Fila' }]));
      act(() => apiRef.current?.updateRows([{ id: 0, brand: 'Pata' }]));
      act(() => apiRef.current?.updateRows([{ id: 2, brand: 'Pum' }]));
      act(() => apiRef.current?.updateRows([{ id: 3, brand: 'Jordan' }]));
      expect(getColumnValues(0)).to.deep.equal(['Pata', 'Fila', 'Pum', 'Jordan']);
    });

    it('update row data can also add rows in bulk', () => {
      render(<TestCase />);
      act(() =>
        apiRef.current?.updateRows([
          { id: 1, brand: 'Fila' },
          { id: 0, brand: 'Pata' },
          { id: 2, brand: 'Pum' },
          { id: 3, brand: 'Jordan' },
        ]),
      );
      expect(getColumnValues(0)).to.deep.equal(['Pata', 'Fila', 'Pum', 'Jordan']);
    });

    it('update row data can also delete rows', () => {
      render(<TestCase />);
      act(() => apiRef.current?.updateRows([{ id: 1, _action: 'delete' }]));
      act(() => apiRef.current?.updateRows([{ id: 0, brand: 'Apple' }]));
      act(() => apiRef.current?.updateRows([{ id: 2, _action: 'delete' }]));
      act(() => apiRef.current?.updateRows([{ id: 5, brand: 'Atari' }]));
      expect(getColumnValues(0)).to.deep.equal(['Apple', 'Atari']);
    });

    it('update row data can also delete rows in bulk', () => {
      render(<TestCase />);
      act(() =>
        apiRef.current?.updateRows([
          { id: 1, _action: 'delete' },
          { id: 0, brand: 'Apple' },
          { id: 2, _action: 'delete' },
          { id: 5, brand: 'Atari' },
        ]),
      );
      expect(getColumnValues(0)).to.deep.equal(['Apple', 'Atari']);
    });

    describe('_action: "replace" in a batch', () => {
      class BrandRow {
        id: number;
        brand: string;
        constructor(id: number, brand: string) {
          this.id = id;
          this.brand = brand;
        }
        getBrand() {
          return this.brand;
        }
      }

      it('should keep the reference identity when the replace is the last entry for its id', () => {
        render(<TestCase />);
        const replacement = new BrandRow(1, 'Fila');
        act(() =>
          apiRef.current?.updateRows([
            { id: 1, brand: 'Kappa' },
            { _action: 'replace', row: replacement },
          ]),
        );
        expect(apiRef.current?.getRow(1)).to.equal(replacement);
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Fila', 'Puma']);
      });

      it('should stay a replace when a partial update follows it for the same id', () => {
        render(<TestCase rows={[{ id: 1, brand: 'Adidas', stock: 5 }]} />);
        const replacement = new BrandRow(1, 'Fila');
        expect(() => {
          act(() =>
            apiRef.current?.updateRows([
              { _action: 'replace', row: replacement },
              { id: 1, brand: 'Kappa' },
            ]),
          );
        }).toWarnDev(
          [
            "MUI X Data Grid: A row was provided with `_action: 'replace'` but it is not the last update for that row in this batch.",
            'The remaining updates are merged onto the replacement, so the row keeps its prototype but is neither the same object nor carries its `#private` fields, which a merge cannot copy.',
            'Make the replace the last update for that row if `apiRef.current.getRow(id)` must return the object you passed in.',
            'For more detail, see https://mui.com/x/react-data-grid/row-updates/.',
          ].join('\n'),
        );

        const updatedRow = apiRef.current?.getRow(1) as BrandRow;
        // Only the reference identity is lost, the replace semantics are not.
        expect(updatedRow).not.to.equal(replacement);
        expect(updatedRow instanceof BrandRow).to.equal(true);
        expect(updatedRow.getBrand()).to.equal('Kappa');
        expect('stock' in updatedRow).to.equal(false);
        expect('_action' in updatedRow).to.equal(false);
        // The caller's instance is never mutated, even in the merge path.
        expect('_action' in replacement).to.equal(false);
      });

      it('should cancel a deletion queued earlier in the same batch', () => {
        render(<TestCase />);
        const replacement = new BrandRow(1, 'Fila');
        act(() =>
          apiRef.current?.updateRows([
            { id: 1, _action: 'delete' },
            { _action: 'replace', row: replacement },
          ]),
        );
        expect(apiRef.current?.getRow(1)).to.equal(replacement);
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Fila', 'Puma']);
      });

      it('should replace a row inserted earlier in the same batch', () => {
        render(<TestCase />);
        const replacement = new BrandRow(5, 'Atari');
        act(() =>
          apiRef.current?.updateRows([
            { id: 5, brand: 'Amiga' },
            { _action: 'replace', row: replacement },
          ]),
        );
        expect(apiRef.current?.getRow(5)).to.equal(replacement);
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma', 'Atari']);
      });
    });

    it('update row data should process getRowId', () => {
      function TestCaseGetRowId() {
        apiRef = useGridApiRef();
        const getRowId = React.useCallback((row: GridRowModel) => row.idField, []);
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro
              {...baselineProps}
              apiRef={apiRef}
              rows={baselineProps.rows.map((row) => ({ idField: row.id, brand: row.brand }))}
              getRowId={getRowId}
            />
          </div>
        );
      }

      render(<TestCaseGetRowId />);
      expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
      act(() =>
        apiRef.current?.updateRows([
          { idField: 1, _action: 'delete' },
          { idField: 0, brand: 'Apple' },
          { idField: 2, _action: 'delete' },
          { idField: 5, brand: 'Atari' },
        ]),
      );
      expect(getColumnValues(0)).to.deep.equal(['Apple', 'Atari']);
    });

    it('should not loose partial updates after a props.loading switch', () => {
      function Test(props: Partial<DataGridProProps>) {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro {...baselineProps} apiRef={apiRef} {...props} />
          </div>
        );
      }

      const { setProps } = render(<Test />);
      expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);

      setProps({ loading: true });
      act(() => apiRef.current?.updateRows([{ id: 0, brand: 'Nike 2' }]));
      setProps({ loading: false });
      expect(getColumnValues(0)).to.deep.equal(['Nike 2', 'Adidas', 'Puma']);
    });

    it('should not trigger unnecessary cells rerenders', () => {
      const renderCellSpy = vi.fn((params: any) => {
        return params.value;
      });
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro
              rows={[{ id: 1, name: 'John' }]}
              columns={[{ field: 'name', renderCell: renderCellSpy }]}
              apiRef={apiRef}
            />
          </div>
        );
      }

      render(<Test />);
      const initialRendersCount = 2;
      expect(renderCellSpy.mock.calls.length).to.equal(initialRendersCount);

      act(() => apiRef.current?.updateRows([{ id: 1, name: 'John' }]));
      expect(renderCellSpy.mock.calls.length).to.equal(initialRendersCount + 2);
    });
  });

  describe('apiRef: setRows', () => {
    beforeEach(() => {
      baselineProps = {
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
          {
            id: 2,
            brand: 'Puma',
          },
        ],
        columns: [{ field: 'brand', headerName: 'Brand' }],
      };
    });

    let apiRef: RefObject<GridApi | null>;

    function TestCase(props: Partial<DataGridProProps>) {
      apiRef = useGridApiRef();
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro {...baselineProps} apiRef={apiRef} {...props} />
        </div>
      );
    }

    describe('throttling', () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('should not throttle by default', () => {
        render(<TestCase />);
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
        act(() => apiRef.current?.setRows([{ id: 3, brand: 'Asics' }]));

        expect(getColumnValues(0)).to.deep.equal(['Asics']);
      });

      it('should allow to enable throttle', async () => {
        render(<TestCase throttleRowsMs={100} />);
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
        await act(() => apiRef.current?.setRows([{ id: 3, brand: 'Asics' }]));

        await act(async () => {
          await vi.advanceTimersByTimeAsync(10);
        });
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
        expect(vi.getTimerCount()).to.equal(2);

        await act(async () => {
          await vi.advanceTimersByTimeAsync(100);
        });
        expect(vi.getTimerCount()).to.equal(0);

        // It seems that the trigger is not dependant only on timeout.
        vi.useRealTimers();
        await waitFor(async () => {
          expect(getColumnValues(0)).to.deep.equal(['Asics']);
        });
      });
    });

    it('should work with `loading` prop change', async () => {
      const { setProps } = render(<TestCase />);
      expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);

      const newRows = [{ id: 3, brand: 'Asics' }];
      setProps({ loading: true });
      act(() => apiRef.current?.setRows(newRows));
      setProps({ loading: false });

      await waitFor(() => {
        expect(getColumnValues(0)).to.deep.equal(['Asics']);
      });
    });
  });

  // Need layouting
  describe.skipIf(isJSDOM)('virtualization', () => {
    let apiRef: RefObject<GridApi | null>;
    function TestCaseVirtualization(
      props: Partial<DataGridProProps> & {
        nbRows?: number;
        nbCols?: number;
        width?: number;
        height?: number;
      },
    ) {
      apiRef = useGridApiRef();
      const data = useBasicDemoData(props.nbRows || 100, props.nbCols || 10);

      return (
        <div style={{ width: props.width || 300, height: props.height || 300 }}>
          <DataGridPro apiRef={apiRef} columns={data.columns} rows={data.rows} {...props} />
        </div>
      );
    }

    it('should compute rows correctly on height change', async () => {
      const { setProps } = render(
        <TestCaseVirtualization nbRows={5} nbCols={2} height={160} rowBufferPx={0} />,
      );
      // `getIndexesToRender` renders one extra row past the visible viewport so
      // there is no empty space if the user starts scrolling, hence the +1.
      expect(getRows()).to.have.length(2);
      setProps({
        height: 220,
      });
      await waitFor(() => {
        expect(getRows()).to.have.length(4);
      });
    });

    it('should render last row when scrolling to the bottom', async () => {
      const n = 4;
      const rowHeight = 50;
      const rowBufferPx = n * rowHeight;
      const nbRows = 996;
      const height = 600;
      const headerHeight = rowHeight;
      const innerHeight = height - headerHeight;
      render(
        <TestCaseVirtualization
          nbRows={nbRows}
          columnHeaderHeight={headerHeight}
          rowHeight={rowHeight}
          rowBufferPx={rowBufferPx}
          hideFooter
          height={height}
        />,
      );

      const virtualScroller = grid('virtualScroller')!;
      await act(async () => {
        // scrollTo doesn't seem to work in this case
        virtualScroller.scrollTop = 1000000;
        virtualScroller.dispatchEvent(new Event('scroll'));
      });

      await waitFor(() => {
        const lastCell = $$('[role="row"]:last-child [role="gridcell"]')[0];
        expect(lastCell).to.have.text('995');
      });

      await waitFor(() => {
        const renderingZone = grid('virtualScrollerRenderZone')!;
        expect(renderingZone.children.length).to.equal(
          Math.floor(innerHeight / rowHeight) + n,
          'children should have the correct length',
        );
      });
      const scrollbarSize = apiRef.current?.state.dimensions.scrollbarSize || 0;
      const renderingZone = grid('virtualScrollerRenderZone')!;
      const distanceToFirstRow = (nbRows - renderingZone.children.length) * rowHeight;
      expect(gridOffsetTop()).to.equal(
        headerHeight + distanceToFirstRow,
        'gridOffsetTop should be correct',
      );
      expect(virtualScroller.scrollHeight - scrollbarSize - headerHeight).to.equal(
        nbRows * rowHeight,
        'scrollHeight should be correct',
      );
    });

    it('should have all the rows rendered of the page in the DOM when autoPageSize: true', () => {
      render(<TestCaseVirtualization autoPageSize pagination />);
      expect(getRows()).to.have.length(apiRef.current!.state.pagination.paginationModel.pageSize);
    });

    it('should have all the rows rendered in the DOM when autoPageSize: true', () => {
      render(<TestCaseVirtualization autoHeight />);
      expect(getRows()).to.have.length(apiRef.current!.state.pagination.paginationModel.pageSize);
    });

    it('should render extra columns when the columnBuffer prop is present', async () => {
      const border = 1;
      const width = 300;
      const n = 2;
      const columnWidth = 100;
      const columnBufferPx = n * columnWidth;
      // `getIndexesToRender` renders one extra column past the visible viewport
      // (or past the buffer) so a horizontal scroll does not leave empty space.
      const extra = 1;
      render(
        <TestCaseVirtualization
          width={width + border * 2}
          nbRows={1}
          columnBufferPx={columnBufferPx}
        />,
      );
      const firstRow = getRow(0);
      expect($$(firstRow, '[role="gridcell"]')).to.have.length(
        Math.floor(width / columnWidth) + n + extra,
      );
      const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
      await act(async () => virtualScroller.scrollTo({ left: 301 }));
      await waitFor(() => {
        expect($$(firstRow, '[role="gridcell"]')).to.have.length(
          n + 1 + Math.floor(width / columnWidth) + n + extra,
        );
      });
    });

    it('should render new rows when scrolling past the threshold value', async () => {
      const rowHeight = 50;
      const rowThresholdPx = 1 * rowHeight;
      render(<TestCaseVirtualization rowHeight={rowHeight} rowBufferPx={0} />);
      const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
      const renderingZone = document.querySelector('.MuiDataGrid-virtualScrollerRenderZone')!;
      let firstRow = renderingZone.firstChild;
      expect(firstRow).to.have.attr('data-rowindex', '0');
      await act(async () => virtualScroller.scrollTo({ top: rowThresholdPx }));
      firstRow = renderingZone.firstChild;
      await waitFor(() => {
        expect(firstRow).to.have.attr('data-rowindex', '1');
      });
    });

    describe('controlled layout', () => {
      const controlledLayout = { virtualizerLayoutMode: 'controlled' as const };

      // Lets the browser fire the scroll event and the grid handle it, like a real scroll.
      const scrollTo = (position: { top?: number; left?: number }) =>
        act(async () => {
          grid('virtualScroller')!.scrollTo(position);
          await raf();
        });

      function expectViewportCovered() {
        const { viewportInnerSize } = apiRef.current!.state.dimensions;
        const viewportTop = grid('columnHeaders')!.getBoundingClientRect().bottom;
        const viewportLeft = grid('virtualScroller')!.getBoundingClientRect().left;

        const rows = $$('[role="row"][data-rowindex]');
        const rowRects = rows.map((row) => row.getBoundingClientRect());
        expect(Math.min(...rowRects.map((rect) => rect.top))).to.be.at.most(viewportTop + 0.5);
        expect(Math.max(...rowRects.map((rect) => rect.bottom))).to.be.at.least(
          viewportTop + viewportInnerSize.height - 0.5,
        );

        const cellRects = $$(rows[0], '[role="gridcell"]').map((cell) =>
          cell.getBoundingClientRect(),
        );
        expect(Math.min(...cellRects.map((rect) => rect.left))).to.be.at.most(viewportLeft + 0.5);
        expect(Math.max(...cellRects.map((rect) => rect.right))).to.be.at.least(
          viewportLeft + viewportInnerSize.width - 0.5,
        );
      }

      it('should render the rows in the viewport when scrolling up by less than a row', async () => {
        const rowHeight = 50;
        render(
          <TestCaseVirtualization rowHeight={rowHeight} experimentalFeatures={controlledLayout} />,
        );

        // Start in the middle of a row, so the steps below reach the previous row before
        // they add up to a full row height.
        const initialTop = 20 * rowHeight + rowHeight / 2;
        await scrollTo({ top: initialTop });
        for (let top = initialTop - 10; top >= 18 * rowHeight; top -= 10) {
          // eslint-disable-next-line no-await-in-loop
          await scrollTo({ top });
          expectViewportCovered();
        }
      });

      it('should render the rows in the viewport when scrolling down past rows shorter than the average', async () => {
        // Every 10th row is tall, so the other rows are shorter than the average row height
        // and a scroll smaller than the average can bring several of them into view.
        render(
          <TestCaseVirtualization
            getRowHeight={({ id }) => (Number(id) % 10 === 0 ? 300 : 25)}
            experimentalFeatures={controlledLayout}
          />,
        );

        for (let top = 0; top <= 600; top += 40) {
          // eslint-disable-next-line no-await-in-loop
          await scrollTo({ top });
          expectViewportCovered();
        }
      });

      it('should render the columns in the viewport when scrolling left by less than a column', async () => {
        const columnWidth = 100;
        render(<TestCaseVirtualization nbCols={20} experimentalFeatures={controlledLayout} />);

        // Start in the middle of a column and step by less than the column threshold.
        const initialLeft = 10 * columnWidth + columnWidth / 2;
        await scrollTo({ left: initialLeft });
        for (let left = initialLeft - 10; left >= 8 * columnWidth; left -= 10) {
          // eslint-disable-next-line no-await-in-loop
          await scrollTo({ left });
          expectViewportCovered();
        }
      });

      it('should render the columns in the viewport when scrolling right past columns narrower than the threshold', async () => {
        const columns = Array.from({ length: 60 }, (_, index) => ({
          field: `column${index}`,
          width: 30,
          minWidth: 30,
        }));
        render(
          <TestCaseVirtualization columns={columns} experimentalFeatures={controlledLayout} />,
        );

        for (let left = 0; left <= 400; left += 10) {
          // eslint-disable-next-line no-await-in-loop
          await scrollTo({ left });
          expectViewportCovered();
        }
      });
    });

    it('should render new columns when scrolling past the threshold value', async () => {
      const columnWidth = 100;
      const columnThresholdPx = 1 * columnWidth;
      render(<TestCaseVirtualization nbRows={1} columnBufferPx={0} />);
      const virtualScroller = grid('virtualScroller')!;
      const renderingZone = grid('virtualScrollerRenderZone')!;
      const firstRow = $(renderingZone, '[role="row"]:first-child')!;
      let firstColumn = $$(firstRow, '[role="gridcell"]')[0];
      expect(firstColumn).to.have.attr('data-colindex', '0');
      await act(async () => virtualScroller.scrollTo({ left: columnThresholdPx }));
      await waitFor(() => {
        firstColumn = $(renderingZone, '[role="row"] > [role="gridcell"]')!;
        expect(firstColumn).to.have.attr('data-colindex', '1');
      });
    });

    describe('Pagination', () => {
      it('should render only the pageSize', async () => {
        const rowHeight = 50;
        const nbRows = 32;
        render(
          <TestCaseVirtualization
            pagination
            rowHeight={50}
            initialState={{ pagination: { paginationModel: { pageSize: nbRows } } }}
            pageSizeOptions={[nbRows]}
          />,
        );
        const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
        // scroll to the bottom
        await act(async () => virtualScroller.scrollTo({ top: 2000 }));

        // `scrollTo` updates `scrollTop` synchronously but the browser dispatches the native
        // `scroll` event asynchronously, and the render context only updates from that event.
        // Poll until the bottom window is rendered to avoid a flaky race.
        await waitFor(() => {
          const lastCell = $$('[role="row"]:last-child [role="gridcell"]')[0];
          expect(lastCell).to.have.text('31');
        });

        const dimensions = apiRef.current!.state.dimensions;
        expect(virtualScroller.scrollHeight).to.equal(
          dimensions.headerHeight + nbRows * rowHeight + dimensions.scrollbarSize,
        );
      });

      it('should not virtualize the last page if smaller than viewport', async () => {
        render(
          <TestCaseVirtualization
            pagination
            initialState={{ pagination: { paginationModel: { pageSize: 32, page: 3 } } }}
            pageSizeOptions={[32]}
            height={500}
          />,
        );
        const virtualScroller = grid('virtualScroller')!;

        await act(async () => virtualScroller.scrollTo({ top: 2000 }));

        const lastCell = $$('[role="row"]:last-child [role="gridcell"]')[0];
        expect(lastCell).to.have.text('99');
        expect(virtualScroller.scrollTop).to.equal(0);
        expect(virtualScroller.scrollHeight).to.equal(virtualScroller.clientHeight);
        expect(grid('virtualScrollerRenderZone')!.children).to.have.length(4);
      });

      it('should paginate small dataset in auto page-size #1492', () => {
        render(
          <TestCaseVirtualization pagination autoPageSize height={496} nbCols={1} nbRows={9} />,
        );
        const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;

        const lastCell = $$('[role="row"]:last-child [role="gridcell"]')[0];
        expect(lastCell).to.have.text('6');
        const rows = document.querySelectorAll('.MuiDataGrid-row[role="row"]')!;
        expect(rows.length).to.equal(7);

        expect(virtualScroller.scrollTop).to.equal(0);
        expect(virtualScroller.scrollHeight).to.equal(virtualScroller.clientHeight);
        expect(grid('virtualScrollerRenderZone')!.children).to.have.length(7);
      });
    });

    describe('scrollToIndexes', () => {
      it('should scroll correctly when the given rowIndex is partially visible at the bottom', async () => {
        const columnHeaderHeight = 40;
        const rowHeight = 50;
        const offset = 10;
        const border = 1;
        render(
          <TestCaseVirtualization
            hideFooter
            columnHeaderHeight={columnHeaderHeight}
            height={columnHeaderHeight + 4 * rowHeight + offset + border * 2}
            nbCols={2}
            rowHeight={rowHeight}
          />,
        );
        const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
        await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 4, colIndex: 0 }));
        expect(virtualScroller.scrollTop).to.equal(rowHeight - offset);
      });

      it('should scroll correctly when the given index is partially visible at the top', async () => {
        const columnHeaderHeight = 40;
        const rowHeight = 50;
        const offset = 10;
        const border = 1;
        render(
          <TestCaseVirtualization
            hideFooter
            columnHeaderHeight={columnHeaderHeight}
            height={columnHeaderHeight + 4 * rowHeight + border + border * 2}
            nbCols={2}
            rowHeight={rowHeight}
          />,
        );
        const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
        // Simulate browser behavior
        await act(async () => virtualScroller.scrollTo({ top: offset }));
        await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 2, colIndex: 0 }));
        expect(virtualScroller.scrollTop).to.equal(offset);
        await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 1, colIndex: 0 }));
        expect(virtualScroller.scrollTop).to.equal(offset);
        await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 0, colIndex: 0 }));
        expect(virtualScroller.scrollTop).to.equal(0);
      });

      it('should scroll correctly when the given colIndex is partially visible at the right', async () => {
        const width = 300;
        const border = 1;
        const columnWidth = 120;
        const rows = [{ id: 0, firstName: 'John', lastName: 'Doe', age: 11 }];
        const columns = [
          { field: 'id', width: columnWidth },
          { field: 'firstName', width: columnWidth },
          { field: 'lastName', width: columnWidth },
          { field: 'age', width: columnWidth },
        ];
        render(<TestCaseVirtualization width={width + border * 2} rows={rows} columns={columns} />);
        const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
        expect(virtualScroller.scrollLeft).to.equal(0);
        await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 0, colIndex: 2 }));
        expect(virtualScroller.scrollLeft).to.equal(columnWidth * 3 - width);
      });

      it('should not scroll when going back', async () => {
        const width = 300;
        const border = 1;
        const columnWidth = 120;
        const rows = [{ id: 0, firstName: 'John', lastName: 'Doe', age: 11 }];
        const columns = [
          { field: 'id', width: columnWidth },
          { field: 'firstName', width: columnWidth },
          { field: 'lastName', width: columnWidth },
          { field: 'age', width: columnWidth },
        ];
        render(<TestCaseVirtualization width={width + border * 2} rows={rows} columns={columns} />);
        const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
        expect(virtualScroller.scrollLeft).to.equal(0);
        await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 0, colIndex: 2 }));
        await act(async () => virtualScroller.dispatchEvent(new Event('scroll'))); // Simulate browser behavior
        expect(virtualScroller.scrollLeft).to.equal(columnWidth * 3 - width);
        await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 0, colIndex: 1 }));
        expect(virtualScroller.scrollLeft).to.equal(columnWidth * 3 - width);
      });
    });
  });

  describe('no virtualization', () => {
    let apiRef: RefObject<GridApi | null>;

    function TestCase(props: Partial<DataGridProProps> & { nbRows?: number; nbCols?: number }) {
      apiRef = useGridApiRef();
      const data = useBasicDemoData(props.nbRows || 10, props.nbCols || 10);
      return (
        <div style={{ width: 100, height: 300 }}>
          <DataGridPro
            apiRef={apiRef}
            columns={data.columns}
            rows={data.rows}
            disableVirtualization
            {...props}
          />
        </div>
      );
    }

    it('should allow to disable virtualization', () => {
      render(<TestCase />);
      expect(document.querySelectorAll('[role="row"][data-rowindex]')).to.have.length(10);
      expect(document.querySelectorAll('[role="gridcell"]')).to.have.length(10 * 10);
    });

    it('should render the correct rows when changing pages', async () => {
      render(
        <TestCase
          initialState={{ pagination: { paginationModel: { pageSize: 6 } } }}
          pageSizeOptions={[6]}
          pagination
        />,
      );
      expect(document.querySelectorAll('[role="row"][data-rowindex]')).to.have.length(6);
      await act(async () => {
        apiRef.current?.setPage(1);
      });
      expect(document.querySelectorAll('[role="row"][data-rowindex]')).to.have.length(4);
    });
  });

  describe('Cell focus', () => {
    let apiRef: RefObject<GridApi | null>;

    function TestCase(props: Partial<DataGridProProps>) {
      apiRef = useGridApiRef();

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro apiRef={apiRef} {...baselineProps} {...props} />
        </div>
      );
    }

    beforeEach(() => {
      baselineProps = {
        autoHeight: isJSDOM,
        rows: [
          {
            id: 1,
            clientId: 'c1',
            first: 'Mike',
            age: 11,
          },
          {
            id: 2,
            clientId: 'c2',
            first: 'Jack',
            age: 11,
          },
          {
            id: 3,
            clientId: 'c3',
            first: 'Mike',
            age: 20,
          },
        ],
        columns: [{ field: 'clientId' }, { field: 'first' }, { field: 'age' }],
      };
    });

    it('should focus the clicked cell in the state', async () => {
      const { user } = render(<TestCase rows={baselineProps.rows} />);

      await user.click(getCell(0, 0));
      expect(apiRef.current?.state.focus.cell).to.deep.equal({
        id: baselineProps.rows[0].id,
        field: baselineProps.columns[0].field,
      });
    });

    it('should reset focus when removing the row containing the focus cell', async () => {
      const { setProps } = render(<TestCase rows={baselineProps.rows} />);

      fireEvent.focus(getCell(0, 0));
      setProps({ rows: baselineProps.rows.slice(1) });
      await waitFor(() => {
        expect(gridFocusCellSelector(apiRef)).to.equal(null);
      });
    });

    it('should not reset focus when removing a row not containing the focus cell', async () => {
      const { setProps, user } = render(<TestCase rows={baselineProps.rows} />);

      await user.click(getCell(1, 0));
      setProps({ rows: baselineProps.rows.slice(1) });
      expect(gridFocusCellSelector(apiRef)).to.deep.equal({
        id: baselineProps.rows[1].id,
        field: baselineProps.columns[0].field,
      });
    });

    it('should set the focus when pressing a key inside a cell', async () => {
      const { user } = render(<TestCase rows={baselineProps.rows} />);
      const cell = getCell(1, 0);
      await user.click(cell);
      await user.keyboard('a');
      expect(gridFocusCellSelector(apiRef)).to.deep.equal({
        id: baselineProps.rows[1].id,
        field: baselineProps.columns[0].field,
      });
    });

    it('should update the focus when clicking from one cell to another', async () => {
      const { user } = render(<TestCase rows={baselineProps.rows} />);
      await user.click(getCell(1, 0));
      expect(gridFocusCellSelector(apiRef)).to.deep.equal({
        id: baselineProps.rows[1].id,
        field: baselineProps.columns[0].field,
      });
      await user.click(getCell(2, 1));
      expect(gridFocusCellSelector(apiRef)).to.deep.equal({
        id: baselineProps.rows[2].id,
        field: baselineProps.columns[1].field,
      });
    });

    it('should reset focus when clicking outside the focused cell', async () => {
      const { user } = render(<TestCase rows={baselineProps.rows} />);
      await user.click(getCell(1, 0));
      expect(gridFocusCellSelector(apiRef)).to.deep.equal({
        id: baselineProps.rows[1].id,
        field: baselineProps.columns[0].field,
      });
      await user.click(document.body);
      expect(gridFocusCellSelector(apiRef)).to.deep.equal(null);
    });

    it('should publish "cellFocusOut" when clicking outside the focused cell', async () => {
      const handleCellFocusOut = vi.fn();
      const { user } = render(<TestCase rows={baselineProps.rows} />);
      apiRef.current?.subscribeEvent('cellFocusOut', handleCellFocusOut);
      await user.click(getCell(1, 0));
      expect(handleCellFocusOut.mock.calls.length).to.equal(0);
      await user.click(document.body);
      expect(handleCellFocusOut.mock.calls.length).to.equal(1);
      expect(handleCellFocusOut.mock.calls[0][0].id).to.equal(baselineProps.rows[1].id);
      expect(handleCellFocusOut.mock.calls[0][0].field).to.equal(baselineProps.columns[0].field);
    });

    it('should not crash when the row is removed during the click', async () => {
      const { user } = render(
        <TestCase
          rows={baselineProps.rows}
          onCellClick={() => {
            apiRef.current?.updateRows([{ id: 1, _action: 'delete' }]);
          }}
        />,
      );
      const cell = getCell(0, 0);
      await user.click(cell);
    });

    it('should not crash when the row is removed between events', async () => {
      const { user } = render(<TestCase rows={baselineProps.rows} />);
      const cell = getCell(0, 0);

      await user.pointer([{ keys: '[MouseLeft>]', target: cell }]);
      await act(async () => apiRef.current?.updateRows([{ id: 1, _action: 'delete' }]));
      // cleanup
      await user.pointer([{ keys: '[/MouseLeft]', target: cell }]);
    });

    // See https://github.com/mui/mui-x/issues/5742
    it('should not crash when focusing header after row is removed during the click', async () => {
      const { user } = render(
        <TestCase
          rows={baselineProps.rows}
          onCellClick={() => {
            apiRef.current?.updateRows([{ id: 1, _action: 'delete' }]);
          }}
        />,
      );
      const cell = getCell(0, 0);
      const columnHeaderCell = getColumnHeaderCell(0);
      await user.click(cell);
      fireEvent.focus(columnHeaderCell);
    });
  });

  describe('prop: rowCount', () => {
    function TestCase(props: DataGridProProps) {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro {...props} />
        </div>
      );
    }

    it('should not show total row count in footer if `rowCount === rows.length`', () => {
      const { rows, columns } = getBasicGridData(10, 2);
      const rowCount = rows.length;
      render(
        <TestCase rows={rows} columns={columns} rowCount={rowCount} paginationMode="server" />,
      );

      const rowCountElement = document.querySelector<HTMLElement>(`.${gridClasses.rowCount}`);
      expect(rowCountElement!.textContent).to.equal(`Total Rows: ${rows.length}`);
    });

    it('should show total row count in footer if `rowCount !== rows.length`', () => {
      const { rows, columns } = getBasicGridData(10, 2);
      const rowCount = rows.length + 10;
      render(
        <TestCase rows={rows} columns={columns} rowCount={rowCount} paginationMode="server" />,
      );

      const rowCountElement = document.querySelector<HTMLElement>(`.${gridClasses.rowCount}`);
      expect(rowCountElement!.textContent).to.equal(`Total Rows: ${rows.length} of ${rowCount}`);
    });

    it('should format the total row count with `localeText.formatNumber`', () => {
      const { rows, columns } = getBasicGridData(10, 2);
      const { setProps } = render(
        <TestCase
          rows={rows}
          columns={columns}
          rowCount={rows.length}
          paginationMode="server"
          localeText={{ formatNumber: new Intl.NumberFormat('ar-EG').format }}
        />,
      );

      const rowCountElement = document.querySelector<HTMLElement>(`.${gridClasses.rowCount}`);
      expect(rowCountElement!.textContent).to.equal('Total Rows: ١٠');

      setProps({ rowCount: 20 });
      expect(rowCountElement!.textContent).to.equal('Total Rows: ١٠ of ٢٠');
    });

    it('should update total row count in footer on `rowCount` prop change', () => {
      const { rows, columns } = getBasicGridData(10, 2);
      let rowCount = rows.length;
      const { setProps } = render(
        <TestCase rows={rows} columns={columns} rowCount={rowCount} paginationMode="server" />,
      );
      rowCount += 1;
      setProps({ rowCount });

      const rowCountElement = document.querySelector<HTMLElement>(`.${gridClasses.rowCount}`);
      expect(rowCountElement!.textContent).to.equal(`Total Rows: ${rows.length} of ${rowCount}`);
    });
  });

  // See https://github.com/mui/mui-x/issues/22831
  it('should not throw when getting params for a field without a matching column', () => {
    const apiRef = React.createRef<GridApi>();
    render(
      <div style={{ width: 400, height: 300 }}>
        <DataGridPro
          apiRef={apiRef}
          rows={[
            { id: 1, name: 'a' },
            { id: 2, name: 'b' },
          ]}
          columns={[{ field: 'name' }]}
        />
      </div>,
    );

    expect(() => apiRef.current!.getCellParams(1, 'does-not-exist')).not.to.throw();
    expect(apiRef.current!.getCellParams(1, 'does-not-exist').value).to.equal(undefined);
  });

  describe('apiRef: updateRows with throttleRowsMs', () => {
    // Two updates of the same row in one throttle wait must be merged into one action.
    let apiRef: RefObject<GridApi | null>;

    function TestCase(props: Partial<DataGridProProps>) {
      apiRef = useGridApiRef();
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro
            autoHeight={isJSDOM}
            rows={[
              { id: 0, brand: 'Nike' },
              { id: 1, brand: 'Adidas' },
              { id: 2, brand: 'Puma' },
            ]}
            columns={[{ field: 'brand', headerName: 'Brand' }]}
            apiRef={apiRef}
            {...props}
            disableVirtualization
          />
        </div>
      );
    }

    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    const treeDataProps: Partial<DataGridProProps> = {
      rows: [
        { id: 0, path: ['Nike'], brand: 'Nike' },
        { id: 1, path: ['Adidas'], brand: 'Adidas' },
        { id: 2, path: ['Puma'], brand: 'Puma' },
      ],
      treeData: true,
      getTreeDataPath: (row) => row.path,
      columns: [{ field: 'brand' }],
      throttleRowsMs: 100,
    };

    // The first update is applied at once and starts the wait, the next ones land in it.
    const updateInOneWait = async (...updates: GridRowModel[][]) => {
      await act(async () => apiRef.current?.updateRows([{ id: 0, brand: 'Nike changed' }]));
      await act(async () => {
        updates.forEach((update) => apiRef.current?.updateRows(update));
      });
      // Run out the wait that holds the updates and the next one it starts.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(200);
      });
    };

    it('should delete a row changed earlier in the wait', async () => {
      render(<TestCase {...treeDataProps} />);

      await updateInOneWait(
        [{ id: 1, path: ['Adidas'], brand: 'Adidas changed' }],
        [{ id: 1, _action: 'delete' }],
      );

      expect(apiRef.current?.getRowsCount()).to.equal(2);
      expect(apiRef.current?.getRow(1)).to.equal(null);
      // Later updates are still applied.
      await act(async () => apiRef.current?.updateRows([{ id: 2, brand: 'Puma changed' }]));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      expect(apiRef.current?.getRow(2).brand).to.equal('Puma changed');
    });

    it('should drop a row inserted and deleted in the wait', async () => {
      render(<TestCase {...treeDataProps} />);

      await updateInOneWait(
        [{ id: 3, path: ['Asics'], brand: 'Asics' }],
        [{ id: 3, _action: 'delete' }],
      );

      expect(apiRef.current?.getRow(0).brand).to.equal('Nike changed');
      expect(apiRef.current?.getRowsCount()).to.equal(3);
      expect(apiRef.current?.getRow(3)).to.equal(null);
    });

    it('should keep a row deleted and added again with the same id in the wait', async () => {
      render(<TestCase {...treeDataProps} />);

      await updateInOneWait(
        [{ id: 1, _action: 'delete' }],
        [{ id: 1, path: ['Fila'], brand: 'Fila' }],
      );

      expect(apiRef.current?.getRow(1)?.brand).to.equal('Fila');
      expect(apiRef.current?.getRowsCount()).to.equal(3);
    });

    it('should keep a row deleted and added again with the same id in the wait without tree data', async () => {
      render(<TestCase throttleRowsMs={100} />);

      await updateInOneWait([{ id: 1, _action: 'delete' }], [{ id: 1, brand: 'Fila' }]);

      expect(getColumnValues(0)).to.deep.equal(['Nike changed', 'Fila', 'Puma']);
    });
  });
});
