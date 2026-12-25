import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import {
  createRenderer,
  screen,
  ErrorBoundary,
  waitFor,
  reactMajor,
  act,
} from '@mui/internal-test-utils';
import { DataGrid, gridClasses, useGridApiRef } from '@mui/x-data-grid';
import type { DataGridProps, GridColDef, GridApi } from '@mui/x-data-grid';
import { ptBR } from '@mui/x-data-grid/locales';
import { useBasicDemoData } from '@mui/x-data-grid-generator';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import {
  $,
  grid,
  gridVar,
  getColumnHeaderCell,
  getColumnValues,
  getCell,
  getRow,
  sleep,
} from 'test/utils/helperFn';
import { isJSDOM, isOSX } from 'test/utils/skipIf';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { MockInstance } from 'vitest';

const getVariable = (name: string) => $('.MuiDataGrid-root')!.style.getPropertyValue(name);

describe('<DataGrid /> - Layout & warnings', () => {
  const { render } = createRenderer();

  const baselineProps = {
    rows: [
      { id: 0, brand: 'Nike' },
      { id: 1, brand: 'Adidas' },
      { id: 2, brand: 'Puma' },
    ],
    columns: [{ field: 'brand' }],
  };

  describe('immutable rows', () => {
    it('should throw an error if rows props is being mutated', () => {
      expect(() => {
        // We don't want to freeze baselineProps.rows
        const rows = [...baselineProps.rows];
        render(
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...baselineProps} rows={rows} />
          </div>,
        );
        rows.push({ id: 3, brand: 'Louis Vuitton' });
      }).to.throw();
    });

    // See https://github.com/mui/mui-x/issues/5411
    it('should fail silently if not possible to freeze', () => {
      expect(() => {
        // For example, MobX
        // https://github.com/mobxjs/mobx/blob/e60b36c9c78ff9871be1bd324831343c279dd69f/packages/mobx/src/types/observablearray.ts#L115
        const rows = new Proxy(baselineProps.rows, {
          preventExtensions() {
            throw new Error('Freezing is not supported');
          },
        });

        render(
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...baselineProps} rows={rows} />
          </div>,
        );
      }).not.to.throw();
    });
  });

  // Need layout to be able to measure the columns
  describe.skipIf(isJSDOM)('Layout', () => {
    it('should resize the width of the columns', async () => {
      interface TestCaseProps {
        width?: number;
      }

      function TestCase(props: TestCaseProps) {
        const { width = 300 } = props;
        return (
          <div style={{ width, height: 300 }}>
            <DataGrid {...baselineProps} />
          </div>
        );
      }

      const { setProps } = render(<TestCase width={300} />);
      let rect;
      rect = screen
        .getAllByRole('row')
        .find((el) => el.dataset.rowindex === '0')!
        .getBoundingClientRect();
      expect(rect.width).to.equal(300 - 2);

      setProps({ width: 400 });

      await waitFor(() => {
        rect = screen
          .getAllByRole('row')
          .find((el) => el.dataset.rowindex === '0')!
          .getBoundingClientRect();
        expect(rect.width).to.equal(400 - 2);
      });
    });

    // Adaptation of describeConformance()
    describe('MUI component API', () => {
      it(`attaches the ref`, () => {
        const ref = React.createRef<HTMLDivElement>();
        const { container } = render(
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...baselineProps} ref={ref} />
          </div>,
        );
        expect(ref.current).to.be.instanceof(window.HTMLDivElement);
        expect(ref.current).to.equal(container.firstChild?.firstChild);
      });

      it('mounts the root element during the first SPA commit', () => {
        let rootElementInLayoutEffect: HTMLDivElement | null | undefined;
        let renderCount = 0;

        function TestCase() {
          const apiRef = useGridApiRef();

          React.useLayoutEffect(() => {
            renderCount += 1;
            if (renderCount === 1) {
              rootElementInLayoutEffect = apiRef.current!.rootElementRef.current;
            }
          }, [apiRef]);

          return (
            <div style={{ width: 300, height: 300 }}>
              <DataGrid apiRef={apiRef} {...baselineProps} />
            </div>
          );
        }

        render(<TestCase />);

        // Assert against the actual mounted root node because `rootElementInLayoutEffect` starts as `undefined`.
        // A plain null check would pass if the effect never captured the node.
        expect(rootElementInLayoutEffect).to.equal(document.querySelector(`.${gridClasses.root}`));
      });

      describe('`classes` prop', () => {
        it("should apply the `root` rule name's value as a class to the root grid component", () => {
          const classes = {
            root: 'my_class_name',
          };

          const { container } = render(
            <div style={{ width: 300, height: 300 }}>
              <DataGrid {...baselineProps} classes={{ root: classes.root }} />
            </div>,
          );

          expect(container.firstChild?.firstChild).to.have.class(classes.root);
        });

        it('should support class names with underscores', () => {
          render(
            <div style={{ width: 300, height: 300 }}>
              <DataGrid {...baselineProps} classes={{ 'columnHeader--sortable': 'foobar' }} />
            </div>,
          );
          expect(getColumnHeaderCell(0)).to.have.class('foobar');
        });

        it('should apply the row--borderBottom rule name to the column headers row', () => {
          render(
            <div style={{ width: 300, height: 300 }}>
              <DataGrid {...baselineProps} classes={{ 'row--borderBottom': 'my_header_row' }} />
            </div>,
          );
          expect(
            document.querySelector(`.${gridClasses.columnHeaders} [role="row"]`),
          ).to.have.class('my_header_row');
        });

        it('should apply the filler rule names to the filler elements', () => {
          render(
            <div style={{ width: 300, height: 300 }}>
              <DataGrid
                {...baselineProps}
                classes={{
                  contentFiller: 'my_content_filler',
                  filler: 'my_filler',
                  scrollbarFiller: 'my_scrollbar_filler',
                }}
              />
            </div>,
          );

          expect(document.querySelector(`.${gridClasses.contentFiller}`)).to.have.class(
            'my_content_filler',
          );
          expect(document.querySelector(`.${gridClasses['filler--horizontal']}`)).to.have.class(
            'my_filler',
          );
          expect(document.querySelector(`.${gridClasses.scrollbarFiller}`)).to.have.class(
            'my_scrollbar_filler',
          );
        });

        it.skipIf(isJSDOM)('should apply the filler rule names to the bottom filler', () => {
          render(
            <div style={{ width: 300, height: 300 }}>
              <DataGrid {...baselineProps} classes={{ filler: 'my_filler' }} />
            </div>,
          );

          const filler = document.querySelector(
            `.${gridClasses.filler}:not(.${gridClasses['filler--horizontal']})`,
          );
          expect(filler).to.have.class('my_filler');
        });

        it('should apply the cell offset rule name to the offset element of the rows', () => {
          render(
            <div style={{ width: 300, height: 300 }}>
              <DataGrid {...baselineProps} classes={{ cellOffsetLeft: 'my_cell_offset' }} />
            </div>,
          );

          expect(document.querySelector(`.${gridClasses.cellOffsetLeft}`)).to.have.class(
            'my_cell_offset',
          );
        });
      });

      it('applies the className to the root component', () => {
        function randomStringValue() {
          return `r${Math.random().toString(36).slice(2)}`;
        }

        const className = randomStringValue();

        const { container } = render(
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...baselineProps} className={className} />
          </div>,
        );

        expect(document.querySelector(`.${className}`)).to.equal(container.firstChild?.firstChild);
      });

      it('should support columns.valueGetter using direct row access', () => {
        const columns: GridColDef[] = [
          { field: 'id' },
          { field: 'firstName' },
          { field: 'lastName' },
          {
            field: 'fullName',
            valueGetter: (value, row) => `${row.firstName || ''} ${row.lastName || ''}`,
          },
        ];

        const rows = [
          { id: 1, lastName: 'Snow', firstName: 'Jon' },
          { id: 2, lastName: 'Lannister', firstName: 'Cersei' },
        ];
        render(
          <div style={{ width: 300, height: 300 }}>
            <DataGrid rows={rows} columns={columns} />
          </div>,
        );
        expect(getColumnValues(3)).to.deep.equal(['Jon Snow', 'Cersei Lannister']);
      });
    });

    describe('layout warnings', () => {
      it('should error if the container has no intrinsic height', () => {
        expect(() => {
          render(
            <div style={{ width: 300, height: 0 }}>
              <DataGrid {...baselineProps} />
            </div>,
          );
          // Use timeout to allow simpler tests in JSDOM.
        }).toErrorDev(
          'MUI X: useResizeContainer - The parent DOM element of the Data Grid has an empty height.',
        );
      });

      it('should error if the container has no intrinsic width', () => {
        expect(() => {
          render(
            <div style={{ width: 0 }}>
              <div style={{ width: '100%', height: 300 }}>
                <DataGrid {...baselineProps} />
              </div>
            </div>,
          );
          // Use timeout to allow simpler tests in JSDOM.
        }).toErrorDev(
          'MUI X: useResizeContainer - The parent DOM element of the Data Grid has an empty width',
        );
      });

      it('should not error about an empty height when the height prop is set', () => {
        expect(() => {
          render(
            <div style={{ width: 300, height: 0 }}>
              <DataGrid {...baselineProps} height={300} />
            </div>,
          );
        }).not.toErrorDev();
      });
    });

    describe('swallow warnings', () => {
      let consoleError: MockInstance;

      beforeEach(() => {
        consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      });

      afterEach(() => {
        consoleError.mockRestore();
      });

      it('should have a stable height if the parent container has no intrinsic height', () => {
        render(
          <div>
            <p>The table keeps growing… and growing…</p>
            <DataGrid {...baselineProps} />
          </div>,
        );
        const firstHeight = grid('root')?.clientHeight;

        const secondHeight = grid('root')?.clientHeight;
        expect(firstHeight).to.equal(secondHeight);
      });
    });

    describe('column width', () => {
      it('should set the columns width to 100px by default', () => {
        const rows = [
          {
            id: 1,
            username: 'John Doe',
            age: 30,
          },
        ];

        const columns = [
          {
            field: 'id',
          },
          {
            field: 'name',
          },
          {
            field: 'age',
          },
        ];

        render(
          <div style={{ width: 300, height: 300 }}>
            <DataGrid columns={columns} rows={rows} />
          </div>,
        );

        screen.getAllByRole('columnheader').forEach((col: HTMLElement) => {
          expect(col).toHaveInlineStyle({ width: '100px' });
        });
      });

      it('should set the columns width value to what is provided', () => {
        const rows = [
          {
            id: 1,
            username: 'John Doe',
            age: 30,
          },
        ];

        const colWidthValues = [50, 50, 200];
        const columns = [
          {
            field: 'id',
            width: colWidthValues[0],
          },
          {
            field: 'name',
            width: colWidthValues[1],
          },
          {
            field: 'age',
            width: colWidthValues[2],
          },
        ];

        render(
          <div style={{ width: 300, height: 300 }}>
            <DataGrid columns={columns} rows={rows} />
          </div>,
        );

        screen.getAllByRole('columnheader').forEach((col: HTMLElement, index: number) => {
          expect(col).toHaveInlineStyle({ width: `${colWidthValues[index]}px` });
        });
      });

      it('should set the first column to be twice as wide as the second one', () => {
        const rows = [
          {
            id: 1,
            username: 'John Doe',
          },
        ];

        const columns = [
          {
            field: 'id',
            minWidth: 0,
            flex: 1,
          },
          {
            field: 'name',
            minWidth: 0,
            flex: 0.5,
          },
        ];

        render(
          <div style={{ width: 602, height: 300 }}>
            <DataGrid columns={columns} rows={rows} />
          </div>,
        );

        const firstColumn = getColumnHeaderCell(0);
        const secondColumn = getColumnHeaderCell(1);
        expect(firstColumn.offsetWidth).to.equal(2 * secondColumn.offsetWidth);
      });

      it('should set the first column to its `minWidth` and the second one to the remaining space', () => {
        const rows = [
          {
            id: 1,
            username: 'John Doe',
          },
        ];

        const columns = [
          {
            field: 'id',
            flex: 1,
            minWidth: 100,
          },
          {
            field: 'name',
            flex: 1000,
          },
        ];

        render(
          <div style={{ width: 400, height: 300 }}>
            <DataGrid columns={columns} rows={rows} />
          </div>,
        );

        expect(getColumnHeaderCell(0).offsetWidth).to.equal(100);
        expect(getColumnHeaderCell(1).offsetWidth).to.equal(298); // 2px border
      });

      it('should respect `minWidth` when a column is fluid', () => {
        const rows = [
          {
            id: 1,
            username: 'John Doe',
          },
        ];

        const columns = [
          {
            field: 'id',
            flex: 1,
            minWidth: 150,
          },
          {
            field: 'name',
            flex: 0.5,
          },
        ];

        render(
          <div style={{ width: 200, height: 300 }}>
            <DataGrid columns={columns} rows={rows} />
          </div>,
        );

        expect(getColumnHeaderCell(0).offsetWidth).to.equal(150);
        expect(getColumnHeaderCell(1).offsetWidth).to.equal(50);
      });

      it('should use `minWidth` on flex columns if there is no more space to distribute', () => {
        const rows = [{ id: 1, username: '@MUI', age: 20 }];

        const columns = [
          { field: 'id', flex: 1, minWidth: 50 },
          // this column is wider than the viewport width
          { field: 'username', width: 200 },
          { field: 'age', flex: 3, minWidth: 50 },
        ];

        render(
          <div style={{ width: 100, height: 200 }}>
            <DataGrid columns={columns} rows={rows} />
          </div>,
        );

        expect(getColumnHeaderCell(0).offsetWidth).to.equal(50);
        expect(getColumnHeaderCell(1).offsetWidth).to.equal(200);
        expect(getColumnHeaderCell(2).offsetWidth).to.equal(50);
      });

      // See https://github.com/mui/mui-x/issues/22080
      it('should restore the fluid width layout after shrinking the fixed column while scrolled horizontally', async () => {
        let apiRef!: RefObject<GridApi | null>;

        function TestCase() {
          apiRef = useGridApiRef();

          return (
            <div style={{ width: 302, height: 250 }}>
              <DataGrid
                apiRef={apiRef}
                hideFooter
                rows={[{ id: 1, username: '@MUI', age: 20 }]}
                columns={[
                  { field: 'id', flex: 1, minWidth: 150 },
                  { field: 'username', width: 200 },
                  { field: 'age', flex: 0.3, minWidth: 50 },
                ]}
              />
            </div>
          );
        }

        render(<TestCase />);

        const virtualScroller = document.querySelector<HTMLElement>(
          `.${gridClasses.virtualScroller}`,
        )!;
        const getMaxScrollLeft = () => {
          const { rowWidth, viewportOuterSize } = apiRef.current!.state.dimensions;
          return Math.max(0, rowWidth - viewportOuterSize.width);
        };

        await waitFor(() => {
          expect(getColumnHeaderCell(0).offsetWidth).to.equal(150);
          expect(getColumnHeaderCell(1).offsetWidth).to.equal(200);
          expect(getColumnHeaderCell(2).offsetWidth).to.equal(50);
          expect(getMaxScrollLeft()).to.be.greaterThan(0);
        });

        const initialMaxScrollLeft = getMaxScrollLeft();

        act(() => apiRef.current?.scroll({ left: initialMaxScrollLeft }));

        expect(Math.abs(virtualScroller.scrollLeft)).to.equal(initialMaxScrollLeft);

        act(() => apiRef.current?.setColumnWidth('username', 100));

        await waitFor(() => {
          const nextMaxScrollLeft = getMaxScrollLeft();

          expect(nextMaxScrollLeft).to.equal(0);
          expect(Math.abs(virtualScroller.scrollLeft)).to.equal(nextMaxScrollLeft);
          expect(getVariable('--DataGrid-hasScrollX')).to.equal('0');
        });
      });

      it('should ignore `minWidth` on flex columns when computed width is greater', () => {
        const rows = [{ id: 1, username: '@MUI', age: 20 }];
        const columns = [
          { field: 'id', flex: 1, minWidth: 150 },
          { field: 'username', width: 200 },
          { field: 'age', flex: 0.3, minWidth: 50 },
        ];

        render(
          // width 850px + 2px border
          <div style={{ width: 852, height: 200 }}>
            <DataGrid columns={columns} rows={rows} />
          </div>,
        );

        expect(getColumnHeaderCell(0).offsetWidth).to.equal(500);
        expect(getColumnHeaderCell(1).offsetWidth).to.equal(200);
        expect(getColumnHeaderCell(2).offsetWidth).to.equal(150);
      });

      it('should respect `maxWidth` when a column is fluid', () => {
        const rows = [
          {
            id: 1,
            username: 'John Doe',
          },
        ];

        const columns = [
          {
            field: 'id',
            flex: 1,
            maxWidth: 100,
          },
          {
            field: 'name',
            width: 50,
          },
        ];

        render(
          <div style={{ width: 200, height: 300 }}>
            <DataGrid columns={columns} rows={rows} />
          </div>,
        );

        const firstColumn = getColumnHeaderCell(0);
        expect(firstColumn).toHaveInlineStyle({
          width: '100px',
        });
      });

      it('should split the columns equally if they are all flex', () => {
        const rows = [
          {
            id: 1,
            name: 'John Doe',
            age: 30,
          },
        ];

        const columns = [
          {
            field: 'id',
            flex: 1,
          },
          {
            field: 'name',
            flex: 1,
          },
          {
            field: 'age',
            flex: 1,
          },
        ];

        const containerWidth = 408;

        render(
          // 2px border
          <div style={{ width: containerWidth + 2, height: 300 }}>
            <DataGrid columns={columns} rows={rows} />
          </div>,
        );

        const expectedWidth = containerWidth / 3;
        expect(getColumnHeaderCell(0).offsetWidth).to.be.equal(expectedWidth);
        expect(getColumnHeaderCell(1).offsetWidth).to.be.equal(expectedWidth);
        expect(getColumnHeaderCell(2).offsetWidth).to.be.equal(expectedWidth);
      });

      it('should handle hidden columns', () => {
        const rows = [{ id: 1, firstName: 'Jon' }];
        const columns = [
          { field: 'id', headerName: 'ID', flex: 1 },
          {
            field: 'firstName',
            headerName: 'First name',
          },
        ];

        render(
          <div style={{ width: 200, height: 300 }}>
            <DataGrid
              rows={rows}
              columns={columns}
              initialState={{ columns: { columnVisibilityModel: { firstName: false } } }}
            />
          </div>,
        );

        const firstColumn = getColumnHeaderCell(0);
        expect(firstColumn).toHaveInlineStyle({
          width: '198px', // because of the 2px border
        });
      });

      it('should resize flex: 1 column when changing columnVisibilityModel to avoid exceeding grid width', () => {
        function TestCase(props: DataGridProps) {
          return (
            <div style={{ width: 300, height: 500 }}>
              <DataGrid {...props} />
            </div>
          );
        }

        const { setProps } = render(
          <TestCase
            rows={[
              {
                id: 1,
                first: 'Mike',
                age: 11,
              },
              {
                id: 2,
                first: 'Jack',
                age: 11,
              },
              {
                id: 3,
                first: 'Mike',
                age: 20,
              },
            ]}
            columns={[
              { field: 'id', flex: 1 },
              { field: 'first', width: 100 },
              { field: 'age', width: 50 },
            ]}
            columnVisibilityModel={{ age: false }}
          />,
        );

        let firstColumn = document.querySelector('[role="columnheader"][aria-colindex="1"]');
        expect(firstColumn).toHaveInlineStyle({
          width: '198px', // because of the 2px border
        });

        setProps({
          columnVisibilityModel: {},
        });

        firstColumn = document.querySelector('[role="columnheader"][aria-colindex="1"]');
        expect(firstColumn).toHaveInlineStyle({
          width: '148px', // because of the 2px border
        });
      });

      it('should be rerender invariant', () => {
        function Test() {
          const columns = [{ field: 'id', headerName: 'ID', flex: 1 }];
          return (
            <div style={{ width: 200, height: 300 }}>
              <DataGrid rows={[]} columns={columns} />
            </div>
          );
        }

        const { setProps } = render(<Test />);
        setProps({});

        const firstColumn = getColumnHeaderCell(0);
        expect(firstColumn).toHaveInlineStyle({
          width: '198px', // because of the 2px border
        });
      });

      it('should set the columns width so that if fills the remaining width when "checkboxSelection" is used and the columns have "flex" set', () => {
        const rows = [
          {
            id: 1,
            username: 'John Doe',
          },
        ];

        const columns = [
          {
            field: 'id',
            flex: 1,
          },
          {
            field: 'name',
            flex: 0.5,
          },
        ];

        const totalWidth = 700;

        render(
          <div style={{ width: totalWidth, height: 300 }}>
            <DataGrid columns={columns} rows={rows} checkboxSelection />
          </div>,
        );

        expect(
          Array.from(document.querySelectorAll('[role="columnheader"]')).reduce(
            (width, item) => width + item.clientWidth,
            0,
          ),
        ).to.equal(totalWidth - 2);
      });
    });

    describe('autoHeight', () => {
      it('should have the correct intrinsic height', () => {
        const columnHeaderHeight = 40;
        const rowHeight = 30;
        render(
          <div style={{ width: 300 }}>
            <DataGrid
              {...baselineProps}
              columnHeaderHeight={columnHeaderHeight}
              rowHeight={rowHeight}
              autoHeight
            />
          </div>,
        );
        const rowsHeight = rowHeight * baselineProps.rows.length;
        expect($('.MuiDataGrid-main')!.clientHeight).to.equal(columnHeaderHeight + rowsHeight);
        expect($('.MuiDataGrid-virtualScroller')!.clientHeight).to.equal(
          columnHeaderHeight + rowsHeight,
        );
      });

      it('should have the correct intrinsic height inside of a flex container', () => {
        const columnHeaderHeight = 40;
        const rowHeight = 30;
        render(
          <div style={{ display: 'flex' }}>
            <DataGrid
              {...baselineProps}
              columnHeaderHeight={columnHeaderHeight}
              rowHeight={rowHeight}
              autoHeight
            />
          </div>,
        );
        const rowsHeight = rowHeight * baselineProps.rows.length;
        expect($('.MuiDataGrid-main')!.clientHeight).to.equal(columnHeaderHeight + rowsHeight);
        expect($('.MuiDataGrid-virtualScroller')!.clientHeight).to.equal(
          columnHeaderHeight + rowsHeight,
        );
      });

      // On MacOS the scrollbar has zero width
      it.skipIf(isOSX)(
        'should include the scrollbar in the intrinsic height when there are more columns to show',
        () => {
          const columnHeaderHeight = 40;
          const rowHeight = 30;

          let apiRef!: RefObject<GridApi | null>;
          function Test() {
            apiRef = useGridApiRef();
            return (
              <div style={{ width: 150 }}>
                <DataGrid
                  {...baselineProps}
                  apiRef={apiRef}
                  columnHeaderHeight={columnHeaderHeight}
                  rowHeight={rowHeight}
                  columns={[{ field: 'brand' }, { field: 'year' }]}
                  autoHeight
                />
              </div>
            );
          }
          render(<Test />);

          const scrollbarSize = apiRef.current?.state.dimensions.scrollbarSize || 0;
          expect(scrollbarSize).not.to.equal(0);
          expect(grid('main')!.clientHeight).to.equal(
            scrollbarSize + columnHeaderHeight + rowHeight * baselineProps.rows.length,
          );
        },
      );

      it('should give some space to the noRows overlay', () => {
        const rowHeight = 30;
        render(
          <div style={{ width: 300 }}>
            <DataGrid {...baselineProps} rows={[]} rowHeight={rowHeight} autoHeight />
          </div>,
        );
        expect($('.MuiDataGrid-overlay')!.clientHeight).to.equal(rowHeight * 2);
      });

      it('should allow to override the noRows overlay height', () => {
        render(
          <div style={{ width: 300 }}>
            <DataGrid
              {...baselineProps}
              rows={[]}
              autoHeight
              sx={{ '--DataGrid-overlayHeight': '300px' }}
            />
          </div>,
        );
        expect(document.querySelector<HTMLElement>('.MuiDataGrid-overlay')!.clientHeight).to.equal(
          300,
        );
      });

      it('should render loading overlay the same height as the content', () => {
        const rowHeight = 30;
        render(
          <div style={{ width: 300 }}>
            <DataGrid {...baselineProps} rowHeight={rowHeight} autoHeight loading />
          </div>,
        );
        expect($('.MuiDataGrid-overlay')!.clientHeight).to.equal(
          rowHeight * baselineProps.rows.length,
        );
      });

      it('should apply the autoHeight class to the root element', () => {
        render(
          <div style={{ width: 300 }}>
            <DataGrid {...baselineProps} autoHeight />
          </div>,
        );
        expect(grid('root')).to.have.class(gridClasses.autoHeight);
      });
    });

    describe('height prop', () => {
      it('should resolve the root element to the given pixel height without a wrapper', () => {
        render(<DataGrid {...baselineProps} height={300} />);
        expect(getComputedStyle(grid('root')!).height).to.equal('300px');
      });

      it('should resolve the root element to the given CSS height value without a wrapper', () => {
        render(<DataGrid {...baselineProps} height="150px" />);
        expect(getComputedStyle(grid('root')!).height).to.equal('150px');
      });

      it.each(['50%', 'calc(100% - 300px)', 'var(--grid-height)'])(
        'should resolve height=%s inside a flex column container',
        (height) => {
          render(
            <div style={{ display: 'flex', flexDirection: 'column', height: 600 }}>
              <DataGrid {...baselineProps} height={height} sx={{ '--grid-height': '300px' }} />
            </div>,
          );
          expect(grid('root')).toHaveComputedStyle({ height: '300px' });
        },
      );

      it('should let autoPageSize compute the page size from the height prop, without a wrapper', () => {
        const nbRows = 27;
        const height = 780;
        const columnHeaderHeight = 56;
        const rowHeight = 52;

        function TestCase() {
          const data = useBasicDemoData(nbRows, 10);
          return (
            <DataGrid
              columns={data.columns}
              rows={data.rows}
              autoPageSize
              height={height}
              columnHeaderHeight={columnHeaderHeight}
              rowHeight={rowHeight}
            />
          );
        }

        render(<TestCase />);
        const footerHeight = document.querySelector('.MuiDataGrid-footerContainer')!.clientHeight;
        const expectedFullPageRowsLength = Math.floor(
          (height - columnHeaderHeight - footerHeight) / rowHeight,
        );
        expect(getColumnValues(0)).to.have.length(expectedFullPageRowsLength);
      });

      it('should let sx override the height prop', () => {
        // The prop also sets `minHeight`, so the override has to set it too.
        render(<DataGrid {...baselineProps} height={300} sx={{ height: 150, minHeight: 150 }} />);
        expect(getComputedStyle(grid('root')!).height).to.equal('150px');
      });

      // See https://github.com/mui/mui-x/pull/23628#discussion_r4046270137
      it('should resolve the root element to the given height inside a flex column container', () => {
        render(
          <div style={{ display: 'flex', flexDirection: 'column', height: 500 }}>
            <DataGrid {...baselineProps} height={300} />
          </div>,
        );
        expect(getComputedStyle(grid('root')!).height).to.equal('300px');
      });

      // See https://github.com/mui/mui-x/pull/23628#discussion_r4046270137
      // Need layout
      it.skipIf(isJSDOM)(
        'should not grow past the given height inside a flex column container',
        () => {
          render(
            <div style={{ display: 'flex', flexDirection: 'column', height: 500 }}>
              <DataGrid {...baselineProps} height={300} />
            </div>,
          );
          expect(grid('root')).toHaveComputedStyle({ height: '300px' });
        },
      );

      // See https://github.com/mui/mui-x/pull/23628#discussion_r4046270137
      // Need layout
      it.skipIf(isJSDOM)(
        'should not shrink below the given height when the flex column parent is shorter',
        () => {
          render(
            <div style={{ display: 'flex', flexDirection: 'column', height: 200 }}>
              <DataGrid {...baselineProps} height={300} />
            </div>,
          );
          expect(grid('root')).toHaveComputedStyle({ height: '300px' });
        },
      );

      // See https://github.com/mui/mui-x/pull/23628#discussion_r4046270137
      // Need layout
      it.skipIf(isJSDOM)('should fill the available width inside a flex row container', () => {
        render(
          <div style={{ display: 'flex', width: 400 }}>
            <DataGrid {...baselineProps} height={300} />
          </div>,
        );
        expect(grid('root')).toHaveComputedStyle({ width: '400px' });
      });

      // Need layout
      it.skipIf(isJSDOM)(
        'should not overflow a flex row container narrower than the columns',
        () => {
          render(
            <div style={{ display: 'flex', width: 300 }}>
              <DataGrid
                {...baselineProps}
                columns={[{ field: 'brand', width: 500 }]}
                height={300}
              />
            </div>,
          );
          expect(grid('root')).toHaveComputedStyle({ width: '300px' });
        },
      );
    });

    // A function test counterpart of ScrollbarOverflowVerticalSnap.
    it('should not have a horizontal scrollbar if not needed', () => {
      function TestCase() {
        const data = useBasicDemoData(100, 1);
        return (
          <div style={{ width: 500, height: 300 }}>
            <DataGrid {...data} />
          </div>
        );
      }
      render(<TestCase />);
      // It should not have a horizontal scrollbar
      expect(gridVar('--DataGrid-hasScrollX')).to.equal('0');
    });

    // On MacOS the scrollbar has zero width
    it.skipIf(isOSX)(
      'should have a horizontal scrollbar when there are more columns to show and no rows',
      () => {
        render(
          <div style={{ width: 150, height: 300 }}>
            <DataGrid columns={[{ field: 'brand' }, { field: 'year' }]} rows={[]} />
          </div>,
        );
        expect(gridVar('--DataGrid-hasScrollX')).to.equal('1');
      },
    );

    it('should not place the overlay on top of the horizontal scrollbar when rows=[]', () => {
      const columnHeaderHeight = 40;
      const height = 300;
      const border = 1;
      let apiRef!: RefObject<GridApi | null>;
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 100 + 2 * border, height: height + 2 * border }}>
            <DataGrid
              apiRef={apiRef}
              rows={[]}
              columns={[{ field: 'brand' }, { field: 'price' }]}
              columnHeaderHeight={columnHeaderHeight}
              hideFooter
            />
          </div>
        );
      }
      render(<Test />);
      const scrollbarSize = apiRef.current?.state.dimensions.scrollbarSize || 0;
      const overlayWrapper = screen.getByText('No rows').parentElement;
      const expectedHeight = height - columnHeaderHeight - scrollbarSize;
      expect(overlayWrapper).toHaveComputedStyle({ height: `${expectedHeight}px` });
    });

    // See https://github.com/mui/mui-x/issues/14289
    describe('overlay position', () => {
      const renderGrid = (
        direction: 'ltr' | 'rtl',
        columns: GridColDef[],
        props?: Partial<DataGridProps>,
      ) => {
        render(
          <ThemeProvider theme={createTheme({ direction })}>
            <div dir={direction} style={{ width: 300, height: 300 }}>
              <DataGrid rows={[]} columns={columns} hideFooter {...props} />
            </div>
          </ThemeProvider>,
        );
        return { scroller: grid('virtualScroller')!, overlay: grid('overlayWrapperInner')! };
      };

      const expectOverlayToCoverTheViewport = (scroller: HTMLElement, overlay: HTMLElement) => {
        const scrollerRect = scroller.getBoundingClientRect();
        const overlayRect = overlay.getBoundingClientRect();
        expect(Math.round(overlayRect.left)).to.equal(Math.round(scrollerRect.left));
        expect(Math.round(overlayRect.right)).to.equal(Math.round(scrollerRect.right));
      };

      describe('columns wider than the viewport', () => {
        // The columns are more than twice as wide as the viewport, so the overlay has to travel
        // further than a single viewport width to stay in place.
        const wideColumns: GridColDef[] = Array.from({ length: 10 }, (_, index) => ({
          field: `col${index}`,
          width: 100,
        }));

        const expectOverlayToStayInTheViewport = async (
          direction: 'ltr' | 'rtl',
          props?: Partial<DataGridProps>,
        ) => {
          const { scroller, overlay } = renderGrid(direction, wideColumns, props);
          const maxScrollLeft = scroller.scrollWidth - scroller.clientWidth;
          expect(maxScrollLeft).to.be.greaterThan(scroller.clientWidth);

          // The content is wider than the viewport, so the overlay sits at its static position
          // rather than being pushed by the scroll. It has to cover the viewport already.
          expectOverlayToCoverTheViewport(scroller, overlay);

          await act(async () => {
            // In RTL, `scrollLeft` goes from 0 (scrolled to the start) to `-maxScrollLeft`
            scroller.scrollLeft = direction === 'rtl' ? -maxScrollLeft : maxScrollLeft;
            scroller.dispatchEvent(new Event('scroll'));
          });

          await waitFor(() => {
            expectOverlayToCoverTheViewport(scroller, overlay);
          });
        };

        it('should keep the overlay in the viewport in LTR', async () => {
          await expectOverlayToStayInTheViewport('ltr');
        });

        it('should keep the overlay in the viewport in RTL', async () => {
          await expectOverlayToStayInTheViewport('rtl');
        });

        // The controlled layout mode pins the whole viewport instead of the overlay alone.
        const controlledLayout: Partial<DataGridProps> = {
          experimentalFeatures: { virtualizerLayoutMode: 'controlled' },
        };

        it('should keep the overlay in the viewport in LTR with a controlled layout', async () => {
          await expectOverlayToStayInTheViewport('ltr', controlledLayout);
        });

        it('should keep the overlay in the viewport in RTL with a controlled layout', async () => {
          await expectOverlayToStayInTheViewport('rtl', controlledLayout);
        });
      });

      describe('columns narrower than the viewport', () => {
        // The columns leave empty space next to them, which the overlay has to cover as well.
        const narrowColumns: GridColDef[] = [{ field: 'col0', width: 100 }];

        it('should cover the viewport in LTR', () => {
          const { scroller, overlay } = renderGrid('ltr', narrowColumns);
          expect(scroller.scrollWidth).to.equal(scroller.clientWidth);
          expectOverlayToCoverTheViewport(scroller, overlay);
        });

        it('should cover the viewport in RTL', () => {
          const { scroller, overlay } = renderGrid('rtl', narrowColumns);
          expect(scroller.scrollWidth).to.equal(scroller.clientWidth);
          expectOverlayToCoverTheViewport(scroller, overlay);
        });
      });
    });

    it('should respect the maxHeight of the flex parent', () => {
      render(
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            maxHeight: 200,
          }}
        >
          <DataGrid
            columns={[{ field: 'id' }]}
            rows={[{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }, { id: 6 }]}
          />
        </div>,
      );

      expect(grid('root')!.offsetHeight).to.equal(200);
    });

    it('should respect the minHeight of the flex parent', () => {
      render(
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            minHeight: 600,
          }}
        >
          <DataGrid columns={[{ field: 'id' }]} rows={[{ id: 1 }]} />
        </div>,
      );

      expect(grid('root')!.offsetHeight).to.equal(600);
    });

    it('should update the height on rows count change', async () => {
      const rowHeight = 52;
      const columnHeaderHeight = 56;
      const borderWidth = 1;

      function Test() {
        const [rowCount, setRowCount] = React.useState(1);

        const rows = React.useMemo(
          () => Array.from({ length: rowCount }, (_, id) => ({ id })),
          [rowCount],
        );
        return (
          <div>
            <button onClick={() => setRowCount((prev) => prev + 1)}>Add row</button>
            <button onClick={() => setRowCount((prev) => prev - 1)}>Delete row</button>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                maxHeight: 250,
              }}
            >
              <DataGrid
                columns={[{ field: 'id' }]}
                rows={rows}
                hideFooter
                rowHeight={rowHeight}
                columnHeaderHeight={columnHeaderHeight}
              />
            </div>
          </div>
        );
      }
      const { user } = render(<Test />);

      expect(grid('root')!.offsetHeight).to.equal(columnHeaderHeight + rowHeight + 2 * borderWidth);

      await user.click(screen.getByText('Add row'));
      await user.click(screen.getByText('Add row'));
      expect(grid('root')!.offsetHeight).to.equal(
        columnHeaderHeight + 3 * rowHeight + 2 * borderWidth,
      );

      await user.click(screen.getByText('Add row'));
      expect(grid('root')!.offsetHeight).to.equal(250);

      await user.click(screen.getByText('Delete row'));
      expect(grid('root')!.offsetHeight).to.equal(
        columnHeaderHeight + 3 * rowHeight + 2 * borderWidth,
      );

      await user.click(screen.getByText('Delete row'));
      await user.click(screen.getByText('Delete row'));
      expect(grid('root')!.offsetHeight).to.equal(
        columnHeaderHeight + 1 * rowHeight + 2 * borderWidth,
      );
    });
  });

  describe('warnings', () => {
    // TODO: reintroduce chainProptypes that has been removed in https://github.com/mui/mui-x/pull/11303
    it.todo('should raise a warning if trying to use an enterprise feature', () => {
      expect(() => {
        render(
          <div style={{ width: 150, height: 300 }}>
            {/* @ts-expect-error Test the runtime warning when pagination is disabled in the community grid. */}
            <DataGrid pagination={false} columns={[]} rows={[]} />
          </div>,
        );
      }).toErrorDev('MUI X: `<DataGrid pagination={false} />` is not a valid prop.');
    });

    it('should throw if the rows has no id', () => {
      const rows = [
        {
          brand: 'Nike',
        },
      ];

      const errorRef = React.createRef<any>();
      expect(() => {
        render(
          <ErrorBoundary ref={errorRef}>
            <DataGrid {...baselineProps} rows={rows} />
          </ErrorBoundary>,
        );
      }).toErrorDev([
        reactMajor >= 19 &&
          'The Data Grid component requires all rows to have a unique `id` property',
        // `ForwardRef(DataGrid)` on newer `@vitejs/plugin-react`, `ForwardRef(DataGrid2)` on older ones.
        reactMajor < 19 && 'The above error occurred in the <ForwardRef(DataGrid',
      ]);
      expect((errorRef.current as any).errors).to.have.length(1);
      expect((errorRef.current as any).errors[0].toString()).to.include(
        'The Data Grid component requires all rows to have a unique `id` property',
      );
    });
  });

  describe('localeText', () => {
    it('should support translations in the theme', () => {
      render(
        <ThemeProvider theme={createTheme({}, ptBR)}>
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...baselineProps} />
          </div>
        </ThemeProvider>,
      );
      expect(document.querySelector('[aria-label="Ordenar"]')).not.to.equal(null);
    });

    it('should allow to change localeText on the fly', () => {
      function TestCase(props: Partial<DataGridProps>) {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...baselineProps} showToolbar {...props} />
          </div>
        );
      }
      const { setProps } = render(
        <TestCase localeText={{ toolbarQuickFilterPlaceholder: 'Recherche' }} />,
      );
      expect(screen.getByPlaceholderText('Recherche')).not.to.equal(null);
      setProps({ localeText: { toolbarQuickFilterPlaceholder: 'Buscar' } });
      expect(screen.getByPlaceholderText('Buscar')).not.to.equal(null);
    });
  });

  describe('non-strict mode', () => {
    const { render: innerRender } = createRenderer({ strict: false });

    it('should render in JSDOM', () => {
      innerRender(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...baselineProps} />
        </div>,
      );

      expect(getCell(0, 0).textContent).to.equal('Nike');
    });
  });

  // Doesn't work with mocked window.getComputedStyle
  it.skipIf(isJSDOM)('should allow style customization using the theme', () => {
    const theme = createTheme({
      components: {
        MuiDataGrid: {
          styleOverrides: {
            root: {
              backgroundColor: 'rgb(255, 0, 0)',
            },
            columnHeader: {
              backgroundColor: 'rgb(255, 255, 0)',
            },
            row: {
              backgroundColor: 'rgb(128, 0, 128)',
            },
            cell: {
              backgroundColor: 'rgb(0, 128, 0)',
            },
          },
        },
      },
    });

    render(
      <ThemeProvider theme={theme}>
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...baselineProps} />
        </div>
      </ThemeProvider>,
    );

    expect(window.getComputedStyle(grid('root')!).backgroundColor).to.equal('rgb(255, 0, 0)');
    expect(window.getComputedStyle(getColumnHeaderCell(0)).backgroundColor).to.equal(
      'rgb(255, 255, 0)',
    );
    expect(window.getComputedStyle(getRow(0)).backgroundColor).to.equal('rgb(128, 0, 128)');
    expect(window.getComputedStyle(getCell(0, 0)).backgroundColor).to.equal('rgb(0, 128, 0)');
  });

  // Doesn't work with mocked window.getComputedStyle
  it.skipIf(isJSDOM)('should allow customizing the filler elements using the theme', () => {
    const theme = createTheme({
      components: {
        MuiDataGrid: {
          styleOverrides: {
            contentFiller: { backgroundColor: 'rgb(0, 128, 0)' },
            filler: { borderTopColor: 'rgb(255, 0, 0)' },
            'filler--horizontal': { borderTopColor: 'rgb(0, 0, 255)' },
          },
        },
      },
    });

    render(
      <ThemeProvider theme={theme}>
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...baselineProps} />
        </div>
      </ThemeProvider>,
    );

    expect(
      window.getComputedStyle(document.querySelector(`.${gridClasses.contentFiller}`)!)
        .backgroundColor,
    ).to.equal('rgb(0, 128, 0)');
    expect(
      window.getComputedStyle(document.querySelector(`.${gridClasses['filler--horizontal']}`)!)
        .borderTopColor,
    ).to.equal('rgb(0, 0, 255)');
    expect(
      window.getComputedStyle(
        document.querySelector(
          `.${gridClasses.filler}:not(.${gridClasses['filler--horizontal']})`,
        )!,
      ).borderTopColor,
    ).to.equal('rgb(255, 0, 0)');
  });

  // Doesn't work with mocked window.getComputedStyle
  it.skipIf(isJSDOM)('should allow customizing the controlled layout mode using the theme', () => {
    const theme = createTheme({
      components: {
        MuiDataGrid: {
          styleOverrides: {
            'virtualizer--layoutControlled': { backgroundColor: 'rgb(255, 0, 0)' },
          },
        },
      },
    });

    render(
      <ThemeProvider theme={theme}>
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            {...baselineProps}
            experimentalFeatures={{ virtualizerLayoutMode: 'controlled' }}
          />
        </div>
      </ThemeProvider>,
    );

    expect(
      window.getComputedStyle(
        document.querySelector(`.${gridClasses['virtualizer--layoutControlled']}`)!,
      ).backgroundColor,
    ).to.equal('rgb(255, 0, 0)');
  });

  // Doesn't work with mocked window.getComputedStyle
  it.skipIf(isJSDOM)('should support the sx prop', () => {
    const theme = createTheme({
      palette: {
        primary: {
          main: 'rgb(0, 0, 255)',
        },
      },
    });

    render(
      <ThemeProvider theme={theme}>
        <div style={{ width: 300, height: 300 }}>
          <DataGrid columns={[]} rows={[]} sx={{ color: 'primary.main' }} />
        </div>
      </ThemeProvider>,
    );

    expect(grid('root')).toHaveComputedStyle({
      color: 'rgb(0, 0, 255)',
    });
  });

  it('should have ownerState in the theme style overrides', () => {
    expect(() =>
      render(
        <ThemeProvider
          theme={createTheme({
            components: {
              MuiDataGrid: {
                styleOverrides: {
                  root: ({ ownerState }) => ({
                    // test that ownerState is not undefined
                    ...(ownerState.columns && {}),
                  }),
                },
              },
            },
          })}
        >
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...baselineProps} />
          </div>
        </ThemeProvider>,
      ),
    ).not.to.throw();
  });

  it('should not render the "no rows" overlay when transitioning the loading prop from false to true', () => {
    const NoRowsOverlay = vi.fn(() => null);
    function TestCase(props: Partial<DataGridProps>) {
      return (
        <div style={{ width: 300, height: 500 }}>
          <DataGrid {...baselineProps} slots={{ noRowsOverlay: NoRowsOverlay }} {...props} />
        </div>
      );
    }
    const { setProps } = render(<TestCase rows={[]} loading />);
    expect(NoRowsOverlay.mock.calls.length).to.equal(0);
    setProps({ loading: false, rows: [{ id: 1 }] });
    expect(NoRowsOverlay.mock.calls.length).to.equal(0);
  });

  it('should render the "no rows" overlay when changing the loading to false but not changing the rows prop', () => {
    const NoRowsOverlay = vi.fn(() => null);
    function TestCase(props: Partial<DataGridProps>) {
      return (
        <div style={{ width: 300, height: 500 }}>
          <DataGrid {...baselineProps} slots={{ noRowsOverlay: NoRowsOverlay }} {...props} />
        </div>
      );
    }
    const rows: DataGridProps['rows'] = [];
    const { setProps } = render(<TestCase rows={rows} loading />);
    expect(NoRowsOverlay.mock.calls.length).to.equal(0);
    setProps({ loading: false });
    expect(NoRowsOverlay.mock.calls.length).not.to.equal(0);
  });

  // Doesn't work with mocked window.getComputedStyle
  describe.skipIf(isJSDOM)('should not overflow parent', () => {
    const rows = [{ id: 1, username: '@MUI', age: 20 }];
    const columns = [
      { field: 'id', width: 300 },
      { field: 'username', width: 300 },
    ];

    it('grid container', () => {
      render(
        <div style={{ maxWidth: 400 }}>
          <div style={{ display: 'grid' }}>
            <DataGrid autoHeight columns={columns} rows={rows} />
          </div>
        </div>,
      );

      expect(grid('root')).toHaveComputedStyle({ width: '400px' });
    });

    it('flex container', () => {
      render(
        <div style={{ maxWidth: 400 }}>
          <div style={{ display: 'flex' }}>
            <DataGrid autoHeight columns={columns} rows={rows} />
          </div>
        </div>,
      );

      expect(grid('root')).toHaveComputedStyle({ width: '400px' });
    });
  });

  // See https://github.com/mui/mui-x/issues/8737
  // Need layout
  it.skipIf(isJSDOM)(
    'should not add horizontal scrollbar when .MuiDataGrid-main has border',
    async () => {
      render(
        <div style={{ height: 300, width: 400, display: 'flex' }}>
          <DataGrid
            rows={[{ id: 1 }]}
            columns={[{ field: 'id', flex: 1 }]}
            sx={{ '.MuiDataGrid-main': { border: '2px solid red' } }}
          />
        </div>,
      );

      const virtualScroller = $('.MuiDataGrid-virtualScroller')!;
      const initialVirtualScrollerWidth = virtualScroller.clientWidth;

      // It should not have a horizontal scrollbar
      expect(getVariable('--DataGrid-hasScrollX')).to.equal('0');

      await act(async () => {
        await sleep(200);
      });
      // The width should not increase infinitely
      expect(virtualScroller.clientWidth).to.equal(initialVirtualScrollerWidth);
    },
  );

  // See https://github.com/mui/mui-x/issues/8689#issuecomment-1582616570
  // Need layout
  it.skipIf(isJSDOM)(
    'should not add scrollbars when the parent container has fractional size',
    async () => {
      render(
        <div style={{ height: 300.5, width: 400 }}>
          <DataGrid rows={[]} columns={[{ field: 'id', flex: 1 }]} />
        </div>,
      );

      // It should not have a horizontal scrollbar
      expect(getVariable('--DataGrid-hasScrollX')).to.equal('0');
      // It should not have a vertical scrollbar
      expect(getVariable('--DataGrid-hasScrollY')).to.equal('0');
    },
  );

  // See https://github.com/mui/mui-x/issues/9510
  // Need layout
  it.skipIf(isJSDOM)(
    'should not exceed maximum call stack size when the parent container has fractional width',
    () => {
      render(
        <div style={{ height: 300, width: 400.6 }}>
          <DataGrid rows={[{ id: 1 }]} columns={[{ field: 'id', flex: 1 }]} />
        </div>,
      );
    },
  );

  // See https://github.com/mui/mui-x/issues/9550
  // Need layout
  it.skipIf(isJSDOM)(
    'should not exceed maximum call stack size with duplicated flex fields',
    () => {
      expect(() => {
        render(
          <div style={{ height: 200, width: 400 }}>
            <DataGrid
              rows={[{ id: 1 }]}
              columns={[
                { field: 'id', flex: 1 },
                { field: 'id', flex: 1 },
              ]}
            />
          </div>,
        );
      }).toWarnDev('MUI X Data Grid: More than one column uses the field "id".');
    },
  );

  // See https://github.com/mui/mui-x/issues/9550#issuecomment-1619020477
  // Need layout
  it.skipIf(isJSDOM)(
    'should not exceed maximum call stack size caused by floating point precision error',
    () => {
      render(
        <div style={{ height: 300, width: 1584 }}>
          <DataGrid
            rows={[{ id: 1 }]}
            columns={[
              { field: '1', flex: 1 },
              { field: '2', flex: 1 },
              { field: '3', flex: 1 },
              { field: '4', flex: 1 },
              { field: '5', flex: 1 },
              { field: '6', flex: 1 },
            ]}
          />
        </div>,
      );
    },
  );

  // See https://github.com/mui/mui-x/issues/15721
  // Need layout
  it.skipIf(isJSDOM)(
    'should not exceed maximum call stack size caused by subpixel rendering',
    () => {
      render(
        <div style={{ width: 702.37 }}>
          <DataGrid
            columns={[
              { field: '1', flex: 1 },
              { field: '2', flex: 1 },
            ]}
            rows={[]}
          />
        </div>,
      );
    },
  );

  // See https://github.com/mui/mui-x/issues/22510
  // Need layout
  it.skipIf(isJSDOM)(
    'should keep the vertical scrollbar after the container size oscillates across the threshold',
    async () => {
      function TestCase({ height }: { height: number }) {
        return (
          <div style={{ width: 300, height }}>
            <DataGrid
              rows={Array.from({ length: 3 }, (_, i) => ({ id: i, brand: `b${i}` }))}
              columns={[{ field: 'brand' }]}
              resizeThrottleMs={0}
            />
          </div>
        );
      }
      const { setProps } = render(<TestCase height={150} />);
      await waitFor(() => {
        expect(getVariable('--DataGrid-hasScrollY')).to.equal('1');
      });
      // Pauses simulate user-paced resize (each flip > OSCILLATION_FLIP_WINDOW_MS apart).
      await sleep(150);
      setProps({ height: 400 });
      await waitFor(() => {
        expect(getVariable('--DataGrid-hasScrollY')).to.equal('0');
      });
      await sleep(150);
      setProps({ height: 150 });
      await waitFor(() => {
        expect(getVariable('--DataGrid-hasScrollY')).to.equal('1');
      });
    },
  );

  // See https://github.com/mui/mui-x/issues/20539
  // Need layout
  it.skipIf(isJSDOM)(
    'should force the vertical scrollbar off when consecutive flips happen inside one render frame',
    async () => {
      // Stub performance.now to drive the oscillation detector's elapsed-time check.
      let mockTime = 1000;
      const performanceNowStub = vi.spyOn(performance, 'now').mockImplementation(() => mockTime);
      try {
        function TestCase({ height }: { height: number }) {
          return (
            <div style={{ width: 300, height }}>
              <DataGrid
                rows={Array.from({ length: 3 }, (_, i) => ({ id: i, brand: `b${i}` }))}
                columns={[{ field: 'brand' }]}
                resizeThrottleMs={0}
              />
            </div>
          );
        }
        const { setProps } = render(<TestCase height={150} />);
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('1');
        });
        // First flip outside the window — counter resets.
        mockTime += 200;
        setProps({ height: 400 });
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('0');
        });
        // Second flip inside the window — force-suppressed despite needing the scrollbar.
        mockTime += 30;
        setProps({ height: 150 });
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('0');
        });
      } finally {
        performanceNowStub.mockRestore();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'should restore the vertical scrollbar after a short skeleton loading overlay',
    async () => {
      let mockTime = 1000;
      const performanceNowStub = vi.spyOn(performance, 'now').mockImplementation(() => mockTime);
      try {
        function TestCase({ loading }: { loading: boolean }) {
          return (
            <div style={{ width: 300, height: 300 }}>
              <DataGrid
                rows={Array.from({ length: 20 }, (_, i) => ({ id: i, brand: `b${i}` }))}
                columns={[{ field: 'brand' }]}
                loading={loading}
                slotProps={{ loadingOverlay: { variant: 'skeleton', noRowsVariant: 'skeleton' } }}
              />
            </div>
          );
        }
        const { setProps } = render(<TestCase loading={false} />);
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('1');
        });
        mockTime += 200;
        setProps({ loading: true });
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('0');
        });
        const nextFrame = () =>
          act(
            () =>
              new Promise<void>((resolve) => {
                requestAnimationFrame(() => resolve());
              }),
          );
        await nextFrame();
        await nextFrame();
        mockTime += 30;
        setProps({ loading: false });
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('1');
        });
      } finally {
        performanceNowStub.mockRestore();
      }
    },
  );

  it.skipIf(isJSDOM)(
    'should restore the vertical scrollbar after repeated short skeleton loading overlays',
    async () => {
      let mockTime = 1000;
      const performanceNowStub = vi.spyOn(performance, 'now').mockImplementation(() => mockTime);
      try {
        function TestCase({ loading }: { loading: boolean }) {
          return (
            <div style={{ width: 300, height: 300 }}>
              <DataGrid
                rows={Array.from({ length: 20 }, (_, i) => ({ id: i, brand: `b${i}` }))}
                columns={[{ field: 'brand' }]}
                loading={loading}
                slotProps={{ loadingOverlay: { variant: 'skeleton', noRowsVariant: 'skeleton' } }}
              />
            </div>
          );
        }
        const { setProps } = render(<TestCase loading={false} />);
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('1');
        });
        mockTime += 200;
        setProps({ loading: true });
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('0');
        });
        const nextFrame = () =>
          act(
            () =>
              new Promise<void>((resolve) => {
                requestAnimationFrame(() => resolve());
              }),
          );
        await nextFrame();
        await nextFrame();
        mockTime += 30;
        setProps({ loading: false });
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('1');
        });
        mockTime += 30;
        setProps({ loading: true });
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('0');
        });
        await nextFrame();
        await nextFrame();
        mockTime += 30;
        setProps({ loading: false });
        await waitFor(() => {
          expect(getVariable('--DataGrid-hasScrollY')).to.equal('1');
        });
      } finally {
        performanceNowStub.mockRestore();
      }
    },
  );

  // See https://github.com/mui/mui-x/issues/23573
  // Need layout
  it.skipIf(isJSDOM)(
    'should not reserve a vertical scrollbar while a growing container adapts to the horizontal scrollbar',
    async () => {
      function TestCase({ brandWidth }: { brandWidth: number }) {
        return (
          <div style={{ width: 400 }}>
            <DataGrid
              rows={Array.from({ length: 3 }, (_, i) => ({ id: i, brand: `b${i}` }))}
              columns={[
                { field: 'id', width: 100 },
                { field: 'brand', width: brandWidth },
              ]}
              scrollbarSize={15}
            />
          </div>
        );
      }
      // Samples both flags once per frame, after paint. Each frame gets its own `act()` scope,
      // because React 18 holds commits until an async `act()` scope ends.
      const sampleScrollFlagsPerFrame = async (frames: number) => {
        const flags: string[] = [];
        for (let i = 0; i < frames; i += 1) {
          // eslint-disable-next-line no-await-in-loop
          await act(
            () =>
              new Promise<void>((resolve) => {
                requestAnimationFrame(() => resolve());
              }),
          );
          flags.push(
            `${getVariable('--DataGrid-hasScrollX')}${getVariable('--DataGrid-hasScrollY')}`,
          );
        }
        return flags;
      };

      const { setProps } = render(<TestCase brandWidth={200} />);
      await waitFor(() => {
        expect(getVariable('--DataGrid-columnsTotalWidth')).to.equal('300px');
      });
      expect(getVariable('--DataGrid-hasScrollX')).to.equal('0');
      expect(getVariable('--DataGrid-hasScrollY')).to.equal('0');

      // The columns overflow, and the horizontal scrollbar filler makes the
      // container grow. Until that resize is observed the content is taller
      // than the stale root, which used to reserve a vertical scrollbar for the
      // duration of the resize throttle.
      setProps({ brandWidth: 500 });
      const flags = await sampleScrollFlagsPerFrame(10);

      expect(flags, `sampled hasScrollX+hasScrollY: ${flags.join(', ')}`).to.deep.equal(
        flags.map(() => '10'),
      );
    },
  );
});
