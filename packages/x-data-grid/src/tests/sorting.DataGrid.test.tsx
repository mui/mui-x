import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import { createRenderer, fireEvent, screen, act } from '@mui/internal-test-utils';
import {
  DataGrid,
  useGridApiRef,
  gridNilComparator,
  gridStringOrNumberComparator,
  GridColumnHeaderSortIcon,
} from '@mui/x-data-grid';
import type {
  DataGridProps,
  GridComparatorFn,
  GridSortModel,
  GridApi,
  GridColDef,
  GridInitialState,
} from '@mui/x-data-grid';
import { getColumnValues, getColumnHeaderCell, sleep } from 'test/utils/helperFn';
import { vi, describe, it, expect } from 'vitest';
import { koKR } from '@mui/x-data-grid/locales';

const isJSDOM = /jsdom/.test(window.navigator.userAgent);

describe('<DataGrid /> - Sorting', () => {
  const { render } = createRenderer();

  const baselineProps: DataGridProps = {
    autoHeight: isJSDOM,
    rows: [
      {
        id: 0,
        brand: 'Nike',
        isPublished: false,
      },
      {
        id: 1,
        brand: 'Adidas',
        isPublished: true,
      },
      {
        id: 2,
        brand: 'Puma',
        isPublished: true,
      },
    ],
    columns: [{ field: 'brand' }, { field: 'isPublished', type: 'boolean' }],
  };

  it('should identify the column in each sort button label', async () => {
    const { user } = render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          {...baselineProps}
          columns={[{ field: 'brand', headerName: 'Brand' }, { field: 'isPublished' }]}
        />
      </div>,
    );

    const brandSort = screen.getByLabelText('Sort Brand in ascending order', {
      selector: 'button',
    });
    expect(
      screen.getByLabelText('Sort isPublished in ascending order', { selector: 'button' }),
    ).not.to.equal(brandSort);
    await user.hover(getColumnHeaderCell(0));
    await user.click(brandSort);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    expect(getColumnHeaderCell(0)).to.have.attribute('aria-sort', 'ascending');
    expect(brandSort).to.have.attribute('aria-label', 'Sort Brand in descending order');
    await user.click(brandSort);
    expect(getColumnHeaderCell(0)).to.have.attribute('aria-sort', 'descending');
    expect(brandSort).to.have.attribute('aria-label', 'Remove sorting from Brand');
    await user.click(brandSort);
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    expect(brandSort).to.have.attribute('aria-label', 'Sort Brand in ascending order');
  });

  it.each(['columns prop', 'updateColumns'])(
    'should update the sort label after a header rename via %s',
    (method) => {
      let apiRef: RefObject<GridApi | null>;
      function TestCase(props: Partial<DataGridProps>) {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...baselineProps} apiRef={apiRef} {...props} />
          </div>
        );
      }

      const { setProps } = render(<TestCase columns={[{ field: 'brand', headerName: 'Brand' }]} />);
      const columns = [{ field: 'brand', headerName: 'Maker' }];
      if (method === 'columns prop') {
        setProps({ columns });
      } else {
        act(() => apiRef.current!.updateColumns(columns));
      }

      expect(getColumnHeaderCell(0)).to.have.text('Maker');
      expect(
        screen.getByLabelText('Sort Maker in ascending order', { selector: 'button' }),
      ).not.to.equal(null);
    },
  );

  it('should use the built-in translation for each sorting action', async () => {
    const { user } = render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          {...baselineProps}
          columns={[{ field: 'brand', headerName: '브랜드' }]}
          localeText={koKR.components.MuiDataGrid.defaultProps.localeText}
        />
      </div>,
    );

    const button = screen.getByLabelText('브랜드 오름차순 정렬', { selector: 'button' });
    await user.hover(getColumnHeaderCell(0));
    await user.click(button);
    expect(button).to.have.attribute('aria-label', '브랜드 내림차순 정렬');
    await user.click(button);
    expect(button).to.have.attribute('aria-label', '브랜드 정렬 해제');
  });

  it('should support localized sort button labels without changing the tooltip', async () => {
    const { user } = render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          {...baselineProps}
          localeText={{
            columnHeaderSortIconLabel: 'Trier',
            columnHeaderSortIconAriaLabel: (columnName, direction) =>
              `Trier ${columnName} (${direction})`,
          }}
          slotProps={{ baseTooltip: { enterDelay: 0 } }}
        />
      </div>,
    );

    const button = screen.getByLabelText('Trier brand (asc)', { selector: 'button' });
    await user.hover(getColumnHeaderCell(0));
    await user.hover(button);
    expect(await screen.findByRole('tooltip')).to.have.text('Trier');
  });

  it('should describe the next direction in the column sorting order', async () => {
    const { user } = render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          {...baselineProps}
          columns={[{ field: 'brand', sortingOrder: ['desc', 'asc'] }]}
        />
      </div>,
    );
    const button = screen.getByLabelText('Sort brand in descending order', { selector: 'button' });
    await user.hover(getColumnHeaderCell(0));
    await user.click(button);
    expect(getColumnHeaderCell(0)).to.have.attribute('aria-sort', 'descending');
    expect(button).to.have.attribute('aria-label', 'Sort brand in ascending order');
    await user.click(button);
    expect(button).to.have.attribute('aria-label', 'Sort brand in descending order');
  });

  it('should use the field when a custom sort icon omits the column name', async () => {
    const { user } = render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          {...baselineProps}
          columns={[{ field: 'brand', headerName: 'Brand' }]}
          slots={{
            columnHeaderSortIcon: ({ field, direction, sortingOrder, onClick }) => (
              <GridColumnHeaderSortIcon
                field={field}
                direction={direction}
                sortingOrder={sortingOrder}
                onClick={onClick}
              />
            ),
          }}
        />
      </div>,
    );

    const button = screen.getByLabelText('Sort brand in ascending order', { selector: 'button' });
    await user.hover(getColumnHeaderCell(0));
    await user.click(button);
    expect(getColumnHeaderCell(0)).to.have.attribute('aria-sort', 'ascending');
    expect(button).to.have.attribute('aria-label', 'Sort brand in descending order');
  });

  it('should preserve an explicit sort button label', () => {
    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          {...baselineProps}
          columns={[{ field: 'brand' }]}
          slotProps={{ columnHeaderSortIcon: { 'aria-label': 'Custom sort label' } }}
        />
      </div>,
    );

    expect(screen.getByLabelText('Custom sort label', { selector: 'button' })).not.to.equal(null);
  });

  it('should keep the initial order', () => {
    const cols = [{ field: 'id' }];
    const rows = [{ id: 10 }, { id: 0 }, { id: 5 }];

    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid autoHeight={isJSDOM} columns={cols} rows={rows} />
      </div>,
    );
    expect(getColumnValues(0)).to.deep.equal(['10', '0', '5']);
  });

  it('should allow sorting using `initialState` and `filterModel` for unsortable columns', () => {
    function TestCase(props: Partial<DataGridProps>) {
      const cols = [{ field: 'id', sortable: false }];
      const rows = [{ id: 10 }, { id: 0 }, { id: 5 }];
      const initialState: GridInitialState = {
        sorting: {
          sortModel: [
            {
              field: 'id',
              sort: 'asc',
            },
          ],
        },
      };

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid columns={cols} rows={rows} initialState={initialState} {...props} />
        </div>
      );
    }

    const { setProps } = render(<TestCase />);
    // check if initial sort is applied
    expect(getColumnValues(0)).to.deep.equal(['0', '5', '10']);
    const header = getColumnHeaderCell(0);

    // should not sort on header click when `colDef.sortable` is `false`
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['0', '5', '10']);

    // should allow sort using `filterModel`
    setProps({ sortModel: [{ field: 'id', sort: 'desc' }] });
    expect(getColumnValues(0)).to.deep.equal(['10', '5', '0']);
  });

  it('should allow sorting using `apiRef` for unsortable columns', () => {
    let apiRef: RefObject<GridApi | null>;
    function TestCase() {
      apiRef = useGridApiRef();
      const cols = [{ field: 'id', sortable: false }];
      const rows = [{ id: 10 }, { id: 0 }, { id: 5 }];

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid apiRef={apiRef} columns={cols} rows={rows} />
        </div>
      );
    }

    render(<TestCase />);
    expect(getColumnValues(0)).to.deep.equal(['10', '0', '5']);
    const header = getColumnHeaderCell(0);
    // should not sort on header click when `colDef.sortable` is `false`
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['10', '0', '5']);

    // should allow sort using `apiRef`
    act(() => apiRef.current?.sortColumn('id', 'desc'));
    expect(getColumnValues(0)).to.deep.equal(['10', '5', '0']);
    act(() => apiRef.current?.sortColumn('id', 'asc'));
    expect(getColumnValues(0)).to.deep.equal(['0', '5', '10']);
    act(() => apiRef.current?.sortColumn('id', null));
    expect(getColumnValues(0)).to.deep.equal(['10', '0', '5']);
  });

  it('should allow clearing the current sorting using `sortColumn` idempotently', async () => {
    let apiRef: RefObject<GridApi | null>;
    function TestCase() {
      apiRef = useGridApiRef();
      const cols = [{ field: 'id' }];
      const rows = [{ id: 10 }, { id: 0 }, { id: 5 }];

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid apiRef={apiRef} columns={cols} rows={rows} />
        </div>
      );
    }

    const { user } = render(<TestCase />);
    expect(getColumnValues(0)).to.deep.equal(['10', '0', '5']);
    const header = getColumnHeaderCell(0);

    // Trigger a sort using the header
    await user.click(header);
    expect(getColumnValues(0)).to.deep.equal(['0', '5', '10']);

    // Clear the value using `apiRef`
    await act(() => apiRef.current?.sortColumn('id', null));
    expect(getColumnValues(0)).to.deep.equal(['10', '0', '5']);

    // Check the behavior is idempotent
    await act(() => apiRef.current?.sortColumn('id', null));
    expect(getColumnValues(0)).to.deep.equal(['10', '0', '5']);
  });

  // See https://github.com/mui/mui-x/issues/12271
  it('should not keep the sort item with `item.sort = null`', () => {
    let apiRef: RefObject<GridApi | null>;
    const onSortModelChange = vi.fn();
    function TestCase() {
      apiRef = useGridApiRef();
      const cols = [{ field: 'id' }];
      const rows = [{ id: 10 }, { id: 0 }, { id: 5 }];

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            apiRef={apiRef}
            columns={cols}
            rows={rows}
            onSortModelChange={onSortModelChange}
          />
        </div>
      );
    }

    render(<TestCase />);
    expect(getColumnValues(0)).to.deep.equal(['10', '0', '5']);
    const header = getColumnHeaderCell(0);

    // Trigger a `asc` sort
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['0', '5', '10']);
    expect(onSortModelChange.mock.calls.length).to.equal(1);
    expect(onSortModelChange.mock.lastCall?.[0]).to.deep.equal([{ field: 'id', sort: 'asc' }]);

    // Clear the sort using `apiRef`
    act(() => apiRef.current?.sortColumn('id', null));
    expect(getColumnValues(0)).to.deep.equal(['10', '0', '5']);
    expect(onSortModelChange.mock.calls.length).to.equal(2);

    // Confirm that the sort item is cleared and not passed to `onSortModelChange`
    expect(onSortModelChange.mock.lastCall?.[0]).to.deep.equal([]);
  });

  it('should always set correct `aria-sort` attribute', () => {
    const cols = [{ field: 'id' }];
    const rows = [{ id: 10 }, { id: 0 }, { id: 5 }];

    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid columns={cols} rows={rows} />
      </div>,
    );
    const header = getColumnHeaderCell(0);
    expect(header).to.have.attribute('aria-sort', 'none');

    fireEvent.click(header);
    expect(header).to.have.attribute('aria-sort', 'ascending');

    fireEvent.click(header);
    expect(header).to.have.attribute('aria-sort', 'descending');
  });

  it('should update the order server side', () => {
    const cols = [{ field: 'id' }];
    const rows = [{ id: 10 }, { id: 0 }, { id: 5 }];

    function Demo(props: Omit<DataGridProps, 'columns'>) {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid autoHeight={isJSDOM} columns={cols} sortingMode="server" {...props} />
        </div>
      );
    }

    const { setProps } = render(<Demo rows={rows} />);
    expect(getColumnValues(0)).to.deep.equal(['10', '0', '5']);
    setProps({ rows: [{ id: 5 }, { id: 0 }, { id: 10 }] });
    expect(getColumnValues(0)).to.deep.equal(['5', '0', '10']);
  });

  it('should sort string column when clicking the header cell', () => {
    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid {...baselineProps} />
      </div>,
    );
    const header = getColumnHeaderCell(0);
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Puma', 'Nike', 'Adidas']);
  });

  it('should sort boolean column when clicking the header cell', () => {
    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid {...baselineProps} />
      </div>,
    );
    const header = screen
      .getByRole('columnheader', { name: 'isPublished' })
      .querySelector('.MuiDataGrid-columnHeaderTitleContainer')!;
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Puma', 'Nike']);
  });

  it('should only allow ascending sorting using sortingOrder', () => {
    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid {...baselineProps} sortingOrder={['asc']} />
      </div>,
    );
    const header = getColumnHeaderCell(0);
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
  });

  it('should only allow ascending and initial sorting using sortingOrder', () => {
    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid {...baselineProps} sortingOrder={['asc', null]} />
      </div>,
    );
    const header = getColumnHeaderCell(0);
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
  });

  it('should only allow ascending and descending sorting using sortingOrder', () => {
    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid {...baselineProps} sortingOrder={['desc', 'asc']} />
      </div>,
    );
    const header = getColumnHeaderCell(0);
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Puma', 'Nike', 'Adidas']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Puma', 'Nike', 'Adidas']);
  });

  it('should allow per-column sortingOrder override', () => {
    render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          {...baselineProps}
          sortingOrder={['asc', 'desc']}
          columns={[{ field: 'brand', sortingOrder: ['desc', 'asc'] }]}
        />
      </div>,
    );
    const header = getColumnHeaderCell(0);
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Puma', 'Nike', 'Adidas']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Puma', 'Nike', 'Adidas']);
  });

  it('should keep rows sorted when rows prop change', () => {
    interface TestCaseProps {
      rows: DataGridProps['rows'];
    }

    function TestCase(props: TestCaseProps) {
      const { rows } = props;
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            {...baselineProps}
            rows={rows}
            sortModel={[
              {
                field: 'brand',
                sort: 'asc',
              },
            ]}
          />
        </div>
      );
    }

    const { setProps } = render(<TestCase rows={baselineProps.rows} />);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);

    setProps({
      rows: [
        {
          id: 3,
          brand: 'Asics',
        },
        {
          id: 4,
          brand: 'RedBull',
        },
        {
          id: 5,
          brand: 'Hugo',
        },
      ],
    });
    expect(getColumnValues(0)).to.deep.equal(['Asics', 'Hugo', 'RedBull']);
  });

  it('should support server-side sorting', () => {
    interface TestCaseProps {
      rows: any[];
    }

    function TestCase(props: TestCaseProps) {
      const { rows } = props;
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            {...baselineProps}
            sortingMode="server"
            rows={rows}
            sortModel={[
              {
                field: 'brand',
                sort: 'desc',
              },
            ]}
          />
        </div>
      );
    }

    const rows = [
      {
        id: 3,
        brand: 'Asics',
      },
      {
        id: 4,
        brand: 'RedBull',
      },
      {
        id: 5,
        brand: 'Hugo',
      },
    ];

    const { setProps } = render(<TestCase rows={[rows[0], rows[1]]} />);
    expect(getColumnValues(0)).to.deep.equal(['Asics', 'RedBull']);
    setProps({ rows });
    expect(getColumnValues(0)).to.deep.equal(['Asics', 'RedBull', 'Hugo']);
  });

  it('should support new dataset', () => {
    function TestCase(props: DataGridProps) {
      const { rows, columns } = props;
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid autoHeight={isJSDOM} rows={rows} columns={columns} />
        </div>
      );
    }

    const { setProps } = render(<TestCase {...baselineProps} />);

    const header = screen
      .getByRole('columnheader', { name: 'brand' })
      .querySelector('.MuiDataGrid-columnHeaderTitleContainer')!;
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    const newData = {
      rows: [
        {
          id: 0,
          country: 'France',
        },
        {
          id: 1,
          country: 'UK',
        },
        {
          id: 12,
          country: 'US',
        },
      ],
      columns: [{ field: 'country' }],
    };
    setProps(newData);
    expect(getColumnValues(0)).to.deep.equal(['France', 'UK', 'US']);
  });

  it('should support new dataset in control mode', () => {
    function TestCase(props: DataGridProps) {
      const { rows, columns } = props;
      const [sortModel, setSortModel] = React.useState<GridSortModel>();

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            autoHeight={isJSDOM}
            rows={rows}
            columns={columns}
            sortModel={sortModel}
            onSortModelChange={(newSortModel) => setSortModel(newSortModel)}
          />
        </div>
      );
    }

    const { setProps } = render(<TestCase {...baselineProps} />);

    const header = screen
      .getByRole('columnheader', { name: 'brand' })
      .querySelector('.MuiDataGrid-columnHeaderTitleContainer')!;
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    fireEvent.click(header);
    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    const newData = {
      rows: [
        {
          id: 0,
          country: 'France',
        },
        {
          id: 1,
          country: 'UK',
        },
        {
          id: 12,
          country: 'US',
        },
      ],
      columns: [{ field: 'country' }],
    };
    setProps(newData);
    expect(getColumnValues(0)).to.deep.equal(['France', 'UK', 'US']);
  });

  it('should clear the sorting col when passing an empty sortModel', () => {
    function TestCase(props: Partial<DataGridProps>) {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...baselineProps} {...props} />
        </div>
      );
    }

    const { setProps } = render(<TestCase sortModel={[{ field: 'brand', sort: 'asc' }]} />);

    expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    setProps({ sortModel: [] });
    expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
  });

  describe('prop: initialState.sorting', () => {
    function Test(props: Partial<DataGridProps>) {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...baselineProps} {...props} />
        </div>
      );
    }

    it('should allow to initialize the sortModel', () => {
      render(
        <Test
          initialState={{
            sorting: {
              sortModel: [
                {
                  field: 'brand',
                  sort: 'asc',
                },
              ],
            },
          }}
        />,
      );

      expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    });

    it('should use the control state upon the initialize state when both are defined', () => {
      render(
        <Test
          sortModel={[
            {
              field: 'brand',
              sort: 'desc',
            },
          ]}
          initialState={{
            sorting: {
              sortModel: [
                {
                  field: 'brand',
                  sort: 'asc',
                },
              ],
            },
          }}
        />,
      );

      expect(getColumnValues(0)).to.deep.equal(['Puma', 'Nike', 'Adidas']);
    });

    it('should not update the sort order when updating the initial state', () => {
      const { setProps } = render(
        <Test
          initialState={{
            sorting: {
              sortModel: [
                {
                  field: 'brand',
                  sort: 'asc',
                },
              ],
            },
          }}
        />,
      );

      setProps({
        initialState: {
          sorting: {
            sortModel: [
              {
                field: 'brand',
                sort: 'desc',
              },
            ],
          },
        },
      });

      expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
    });

    it('should allow to update the sorting when initialized with initialState', () => {
      render(
        <Test
          initialState={{
            sorting: {
              sortModel: [
                {
                  field: 'brand',
                  sort: 'asc',
                },
              ],
            },
          }}
        />,
      );

      expect(getColumnValues(0)).to.deep.equal(['Adidas', 'Nike', 'Puma']);
      fireEvent.click(screen.getAllByRole('columnheader')[0]);
      expect(getColumnValues(0)).to.deep.equal(['Puma', 'Nike', 'Adidas']);
    });

    it('should not allow to initialize the sorting with several items', () => {
      expect(() => {
        render(
          <Test
            columns={[{ field: 'id', type: 'number' }, { field: 'brand' }]}
            rows={[
              {
                id: 0,
                brand: 'Nike',
              },
              {
                id: 1,
                brand: 'Nike',
              },
              {
                id: 2,
                brand: 'Adidas',
              },
              {
                id: 3,
                brand: 'Puma',
              },
            ]}
            initialState={{
              sorting: {
                sortModel: [
                  {
                    field: 'brand',
                    sort: 'asc',
                  },
                  {
                    field: 'id',
                    sort: 'desc',
                  },
                ],
              },
            }}
          />,
        );

        expect(getColumnValues(0)).to.deep.equal(['2', '0', '1', '3']);
      }).toErrorDev(
        'MUI X: The `sortModel` can only contain a single item when the `disableMultipleColumnsSorting` prop is set to `true`.',
      );
    });
  });

  // https://github.com/mui/mui-x/issues/22601
  describe('sortModel prop with a new reference but the same items', () => {
    const rows = Array.from({ length: 40 }, (_, index) => ({ id: index + 1 }));

    it('should keep the current page', async () => {
      function TestCase() {
        const [paginationModel, setPaginationModel] = React.useState({ page: 0, pageSize: 5 });
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid
              autoHeight={isJSDOM}
              rows={rows}
              columns={[{ field: 'id' }]}
              sortModel={[{ field: 'id', sort: 'desc' }]}
              pageSizeOptions={[5]}
              paginationModel={paginationModel}
              onPaginationModelChange={setPaginationModel}
            />
          </div>
        );
      }

      const { user } = render(<TestCase />);
      await user.click(screen.getByRole('button', { name: /next page/i }));
      // The page reset is debounced
      await act(async () => sleep(50));

      expect(getColumnValues(0)).to.deep.equal(['35', '34', '33', '32', '31']);
    });

    it.skipIf(isJSDOM)('should keep the scroll position', async () => {
      let apiRef: RefObject<GridApi | null>;
      function TestCase(props: Partial<DataGridProps>) {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid
              rows={rows}
              columns={[{ field: 'id' }]}
              apiRef={apiRef}
              sortModel={[{ field: 'id', sort: 'desc' }]}
              {...props}
            />
          </div>
        );
      }

      const { setProps } = render(<TestCase />);
      await act(async () => apiRef.current!.scroll({ top: 500 }));
      setProps({ rowSelectionModel: { type: 'include', ids: new Set([5]) } });
      await act(async () => sleep(50));

      expect(apiRef!.current!.getScrollPosition().top).to.equal(500);
    });

    it('should apply a sort item changed in place', async () => {
      const sortModel: GridSortModel = [{ field: 'id', sort: 'asc' }];
      function TestCase(props: Partial<DataGridProps>) {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid
              autoHeight={isJSDOM}
              rows={rows}
              columns={[{ field: 'id' }]}
              sortModel={sortModel}
              initialState={{ pagination: { paginationModel: { page: 2, pageSize: 5 } } }}
              pageSizeOptions={[5]}
              {...props}
            />
          </div>
        );
      }

      const { setProps } = render(<TestCase />);
      expect(getColumnValues(0)).to.deep.equal(['11', '12', '13', '14', '15']);

      sortModel[0].sort = 'desc';
      setProps({ sortModel: [...sortModel] });
      // The page reset is debounced
      await act(async () => sleep(50));

      expect(getColumnHeaderCell(0)).to.have.attribute('aria-sort', 'descending');
      expect(getColumnValues(0)).to.deep.equal(['40', '39', '38', '37', '36']);
    });
  });

  it('should apply the sortModel prop correctly on GridApiRef update row data', () => {
    let apiRef: RefObject<GridApi | null>;
    function TestCase() {
      apiRef = useGridApiRef();

      const sortModel: GridSortModel = [{ field: 'brand', sort: 'asc' }];

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...baselineProps} apiRef={apiRef} sortModel={sortModel} />
        </div>
      );
    }

    render(<TestCase />);
    act(() => apiRef.current?.updateRows([{ id: 1, brand: 'Fila' }]));
    act(() => apiRef.current?.updateRows([{ id: 0, brand: 'Patagonia' }]));
    expect(getColumnValues(0)).to.deep.equal(['Fila', 'Patagonia', 'Puma']);
  });

  it('should update the sorting model on columns change', async () => {
    const columns = [{ field: 'id' }, { field: 'brand' }];
    const rows = [
      { id: 0, brand: 'Nike' },
      { id: 1, brand: 'Adidas' },
      { id: 2, brand: 'Puma' },
    ];
    const onSortModelChange = vi.fn();

    function Demo(props: Omit<DataGridProps, 'columns'>) {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            autoHeight={isJSDOM}
            columns={columns}
            sortModel={[{ field: 'brand', sort: 'asc' }]}
            onSortModelChange={onSortModelChange}
            {...props}
          />
        </div>
      );
    }
    const { setProps } = render(<Demo rows={rows} />);
    expect(getColumnValues(1)).to.deep.equal(['Adidas', 'Nike', 'Puma']);

    setProps({ columns: [{ field: 'id' }] });
    expect(getColumnValues(0)).to.deep.equal(['0', '1', '2']);
    expect(onSortModelChange.mock.calls.length).to.equal(2);
    expect(onSortModelChange.mock.lastCall?.[0]).to.deep.equal([]);
  });

  // See https://github.com/mui/mui-x/issues/9204
  it('should not clear the sorting model when both columns and sortModel change', async () => {
    const columns = [{ field: 'id' }, { field: 'brand' }];
    const rows = [
      { id: 0, brand: 'Nike' },
      { id: 1, brand: 'Adidas' },
      { id: 2, brand: 'Puma' },
    ];

    const onSortModelChange = vi.fn();

    function Demo(props: Omit<DataGridProps, 'columns'>) {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            autoHeight={isJSDOM}
            columns={columns}
            sortModel={[{ field: 'brand', sort: 'asc' }]}
            onSortModelChange={onSortModelChange}
            {...props}
          />
        </div>
      );
    }
    const { setProps } = render(<Demo rows={rows} />);
    expect(getColumnValues(1)).to.deep.equal(['Adidas', 'Nike', 'Puma']);

    setProps({ columns: [{ field: 'id' }], sortModel: [{ field: 'id', sort: 'desc' }] });
    expect(getColumnValues(0)).to.deep.equal(['2', '1', '0']);
    expect(onSortModelChange.mock.calls.length).to.equal(0);
  });

  describe('getSortComparator', () => {
    it('should allow to define sort comparators depending on the sort direction', async () => {
      const cols: GridColDef[] = [
        {
          field: 'value',
          getSortComparator: (sortDirection) => {
            const modifier = sortDirection === 'desc' ? -1 : 1;
            return (value1, value2, cellParams1, cellParams2) => {
              if (value1 === null) {
                return 1;
              }
              if (value2 === null) {
                return -1;
              }
              return (
                modifier * gridStringOrNumberComparator(value1, value2, cellParams1, cellParams2)
              );
            };
          },
        },
      ];
      const rows = [
        { id: 1, value: 'a' },
        { id: 2, value: null },
        { id: 3, value: 'b' },
        { id: 4, value: null },
      ];
      render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid autoHeight={isJSDOM} columns={cols} rows={rows} />
        </div>,
      );

      expect(getColumnValues(0)).to.deep.equal(['a', '', 'b', '']);

      const header = getColumnHeaderCell(0);
      fireEvent.click(header);
      expect(getColumnValues(0)).to.deep.equal(['a', 'b', '', '']);

      fireEvent.click(header);
      expect(getColumnValues(0)).to.deep.equal(['b', 'a', '', '']);
    });
  });

  describe('gridNilComparator', () => {
    it('should sort nil values before non-nil values', () => {
      expect(gridNilComparator(null, 'a')).to.equal(-1);
      expect(gridNilComparator(undefined, 0)).to.equal(-1);
      expect(gridNilComparator('a', null)).to.equal(1);
      expect(gridNilComparator(0, undefined)).to.equal(1);
    });

    it('should consider two nil values as equal', () => {
      expect(gridNilComparator(null, null)).to.equal(0);
      expect(gridNilComparator(undefined, undefined)).to.equal(0);
      expect(gridNilComparator(null, undefined)).to.equal(0);
    });

    it('should return null when both values are non-nil', () => {
      expect(gridNilComparator('a', 'b')).to.equal(null);
      expect(gridNilComparator(0, '')).to.equal(null);
      expect(gridNilComparator(false, NaN)).to.equal(null);
    });

    it('should allow to build a custom comparator handling nil values', () => {
      const lengthComparator: GridComparatorFn<string | null> = (value1, value2) =>
        gridNilComparator(value1, value2) ?? value1!.length - value2!.length;

      render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            autoHeight={isJSDOM}
            columns={[{ field: 'value', sortComparator: lengthComparator }]}
            rows={[
              { id: 1, value: 'ccc' },
              { id: 2, value: null },
              { id: 3, value: 'a' },
              { id: 4, value: 'bb' },
            ]}
            sortModel={[{ field: 'value', sort: 'asc' }]}
          />
        </div>,
      );

      expect(getColumnValues(0)).to.deep.equal(['', 'a', 'bb', 'ccc']);
    });
  });

  describe('Header class names', () => {
    it('should have the sortable class when the column is sortable', () => {
      render(
        <div style={{ width: 300, height: 500 }}>
          <DataGrid {...baselineProps} columns={[{ field: 'brand', sortable: true }]} />
        </div>,
      );
      expect(getColumnHeaderCell(0)).to.have.class('MuiDataGrid-columnHeader--sortable');
    });

    it('should not have the sortable class when the column is not sortable', () => {
      render(
        <div style={{ width: 300, height: 500 }}>
          <DataGrid {...baselineProps} columns={[{ field: 'brand', sortable: false }]} />
        </div>,
      );
      expect(getColumnHeaderCell(0)).not.to.have.class('MuiDataGrid-columnHeader--sortable');
    });

    it('should not have the sortable class when column sorting is disabled', () => {
      render(
        <div style={{ width: 300, height: 500 }}>
          <DataGrid {...baselineProps} disableColumnSorting columns={[{ field: 'brand' }]} />
        </div>,
      );
      expect(getColumnHeaderCell(0)).not.to.have.class('MuiDataGrid-columnHeader--sortable');
    });
  });
});
