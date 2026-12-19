import type * as React from 'react';
import { act, createRenderer, fireEvent, screen, waitFor, within } from '@mui/internal-test-utils';
import { DataGridPremium, gridClasses } from '@mui/x-data-grid-premium';
import type {
  DataGridPremiumProps,
  GridColDef,
  GridPivotModel,
  GridApi,
} from '@mui/x-data-grid-premium';
import {
  $$,
  getCell,
  getColumnHeaderCell,
  getColumnHeadersTextContent,
  getColumnValues,
  getRowValues,
  sleep,
} from 'test/utils/helperFn';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, describe, it, expect } from 'vitest';

const ROWS = [
  {
    id: 1,
    date: '2024-03-15',
    ticker: 'AAPL',
    price: 192.45,
    volume: 5500,
    type: 'stock',
  },
  {
    id: 2,
    date: '2024-03-16',
    ticker: 'GOOGL',
    price: 125.67,
    volume: 3200,
    type: 'stock',
  },
  {
    id: 3,
    date: '2024-03-17',
    ticker: 'MSFT',
    price: 345.22,
    volume: 4100,
    type: 'stock',
  },
  {
    id: 4,
    date: '2023-03-18',
    ticker: 'AAPL',
    price: 193.1,
    volume: 6700,
    type: 'stock',
  },
  {
    id: 5,
    date: '2024-03-19',
    ticker: 'AMZN',
    price: 145.33,
    volume: 2900,
    type: 'stock',
  },
  {
    id: 6,
    date: '2024-03-20',
    ticker: 'GOOGL',
    price: 126.45,
    volume: 3600,
    type: 'stock',
  },
  {
    id: 7,
    date: '2024-03-21',
    ticker: 'US_TREASURY_2Y',
    price: 98.75,
    volume: 1000,
    type: 'bond',
  },
  {
    id: 8,
    date: '2024-03-22',
    ticker: 'MSFT',
    price: 347.89,
    volume: 4500,
    type: 'stock',
  },
  {
    id: 9,
    date: '2024-03-23',
    ticker: 'US_TREASURY_10Y',
    price: 95.6,
    volume: 750,
    type: 'bond',
  },
  {
    id: 10,
    date: '2024-03-24',
    ticker: 'AMZN',
    price: 146.22,
    volume: 3100,
    type: 'stock',
  },
];

const COLUMNS: GridColDef[] = [
  { field: 'id', headerName: 'ID', width: 90 },
  {
    field: 'date',
    type: 'date',
    headerName: 'Date',
    valueGetter: (value) => new Date(value),
    // Avoid the localization of the date to simplify the checks
    valueFormatter: (value?: Date) => {
      if (value == null) {
        return '';
      }

      return value.toLocaleDateString('en-GB');
    },
  },
  { field: 'ticker', headerName: 'Ticker' },
  {
    field: 'price',
    type: 'number',
    headerName: 'Price',
    valueFormatter: (value: number) => (value ? `$${value.toFixed(2)}` : null),
  },
  { field: 'volume', type: 'number', headerName: 'Volume' },
  {
    field: 'type',
    type: 'singleSelect',
    valueOptions: ['stock', 'bond'],
    headerName: 'Type',
  },
];

describe('<DataGridPremium /> - Pivoting', () => {
  const { render } = createRenderer();

  function Test(props: Partial<DataGridPremiumProps>) {
    return (
      <div style={{ height: 600, width: 600 }}>
        <DataGridPremium rows={ROWS} columns={COLUMNS} showToolbar cellSelection {...props} />
      </div>
    );
  }

  it('should name a derived pivot sort button while pivoting is inactive', async () => {
    render(
      <Test
        columns={COLUMNS.map((column) =>
          column.field === 'date' ? { ...column, headerName: 'Shipped' } : column,
        )}
        pivotActive={false}
        pivotPanelOpen
        initialState={{
          pivoting: { model: { rows: [], columns: [{ field: 'date-year' }], values: [] } },
        }}
      />,
    );

    expect(
      await screen.findByRole('button', { name: 'Sort Shipped (Year) in ascending order' }),
    ).not.to.equal(null);
  });

  it('should sort pivot columns in the order announced by the button', async () => {
    const onPivotModelChange = vi.fn();
    const { user } = render(
      <Test
        pivotActive={false}
        pivotPanelOpen
        sortingOrder={['desc', 'asc']}
        onPivotModelChange={onPivotModelChange}
        initialState={{
          pivoting: { model: { rows: [], columns: [{ field: 'type' }], values: [] } },
        }}
      />,
    );
    const checkbox = await screen.findByRole('checkbox', { name: 'Type' });
    const field = checkbox.closest<HTMLElement>(`.${gridClasses.pivotPanelField}`)!;
    const button = within(field).getByRole('button', { name: 'Sort Type in descending order' });

    await user.click(button);
    expect(onPivotModelChange.mock.lastCall?.[0].columns[0].sort).to.equal('desc');
    expect(button).to.have.attribute('aria-label', 'Sort Type in ascending order');
    await user.click(button);
    expect(onPivotModelChange.mock.lastCall?.[0].columns[0].sort).to.equal('asc');
    expect(button).to.have.attribute('aria-label', 'Sort Type in descending order');
  });

  it('should pivot the data without pivot columns', async () => {
    const { user } = render(
      <Test
        initialState={{
          pivoting: {
            model: {
              rows: [{ field: 'ticker' }],
              columns: [],
              values: [{ field: 'volume', aggFunc: 'sum' }],
            },
          },
        }}
      />,
    );

    const pivotButton = screen.getByRole('button', { name: 'Pivot' });
    await user.click(pivotButton);

    await waitFor(() => {
      screen.getByRole('switch', { name: 'Pivot' });
    });

    const pivotSwitch = screen.getByRole('switch', { name: 'Pivot' }) as HTMLInputElement;
    if (!pivotSwitch.checked) {
      await user.click(pivotSwitch);
      await waitFor(() => pivotSwitch.checked === true);
    }

    expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,200']);
    expect(getRowValues(1)).to.deep.equal(['GOOGL (2)', '6,800']);
    expect(getRowValues(2)).to.deep.equal(['MSFT (2)', '8,600']);
    expect(getRowValues(3)).to.deep.equal(['AMZN (2)', '6,000']);
    expect(getRowValues(4)).to.deep.equal(['US_TREASURY_2Y (1)', '1,000']);
    expect(getRowValues(5)).to.deep.equal(['US_TREASURY_10Y (1)', '750']);
  });

  it('should keep the ids of the pivot panel when pivoting is turned on and off', async () => {
    render(
      <Test
        initialState={{
          pivoting: {
            model: {
              rows: [{ field: 'ticker' }],
              columns: [],
              values: [{ field: 'volume', aggFunc: 'sum' }],
            },
          },
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Pivot' }));
    const pivotSwitch = screen.getByRole('switch', { name: 'Pivot' }) as HTMLInputElement;
    fireEvent.click(pivotSwitch);
    expect(pivotSwitch.checked).to.equal(true);
    // Turning pivoting off restores the state exported when it was turned on.
    fireEvent.click(pivotSwitch);
    expect(pivotSwitch.checked).to.equal(false);

    const pivotButton = screen.getByRole('button', { name: 'Pivot' });
    const sidebar = document.querySelector<HTMLElement>(`.${gridClasses.sidebar}`)!;
    expect(sidebar.id).not.to.equal('');
    expect(pivotButton.getAttribute('aria-controls')).to.equal(sidebar.id);
    expect(sidebar.getAttribute('aria-labelledby')).to.equal(pivotButton.id);
  });

  it('should pivot the data with 2 pivot values', async () => {
    const { user } = render(
      <Test
        initialState={{
          pivoting: {
            model: {
              rows: [{ field: 'ticker' }],
              columns: [],
              values: [
                { field: 'volume', aggFunc: 'sum' },
                { field: 'price', aggFunc: 'avg' },
              ],
            },
          },
        }}
      />,
    );

    const pivotButton = screen.getByRole('button', { name: 'Pivot' });
    await user.click(pivotButton);

    await waitFor(() => {
      screen.getByRole('switch', { name: 'Pivot' });
    });

    const pivotSwitch = screen.getByRole('switch', { name: 'Pivot' }) as HTMLInputElement;
    if (!pivotSwitch.checked) {
      await user.click(pivotSwitch);
      await waitFor(() => pivotSwitch.checked === true);
    }

    expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,200', '$192.77']);
    expect(getRowValues(1)).to.deep.equal(['GOOGL (2)', '6,800', '$126.06']);
    expect(getRowValues(2)).to.deep.equal(['MSFT (2)', '8,600', '$346.56']);
    expect(getRowValues(3)).to.deep.equal(['AMZN (2)', '6,000', '$145.78']);
    expect(getRowValues(4)).to.deep.equal(['US_TREASURY_2Y (1)', '1,000', '$98.75']);
    expect(getRowValues(5)).to.deep.equal(['US_TREASURY_10Y (1)', '750', '$95.60']);
  });

  it('should pivot the data with a pivot column and 2 pivot values', async () => {
    const { user } = render(
      <Test
        initialState={{
          pivoting: {
            model: {
              rows: [{ field: 'ticker' }],
              columns: [{ field: 'date-year' }],
              values: [
                { field: 'price', aggFunc: 'avg' },
                { field: 'volume', aggFunc: 'sum' },
              ],
            },
          },
        }}
      />,
    );

    const pivotButton = screen.getByRole('button', { name: 'Pivot' });
    await user.click(pivotButton);

    await waitFor(() => {
      screen.getByRole('switch', { name: 'Pivot' });
    });

    const pivotSwitch = screen.getByRole('switch', { name: 'Pivot' }) as HTMLInputElement;
    if (!pivotSwitch.checked) {
      await user.click(pivotSwitch);
      await waitFor(() => pivotSwitch.checked === true);
    }

    expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '$192.45', '5,500', '$193.10', '6,700']);
    expect(getRowValues(1)).to.deep.equal(['GOOGL (2)', '$126.06', '6,800', '', '']);
    expect(getRowValues(2)).to.deep.equal(['MSFT (2)', '$346.56', '8,600', '', '']);
    expect(getRowValues(3)).to.deep.equal(['AMZN (2)', '$145.78', '6,000', '', '']);
    expect(getRowValues(4)).to.deep.equal(['US_TREASURY_2Y (1)', '$98.75', '1,000', '', '']);
    expect(getRowValues(5)).to.deep.equal(['US_TREASURY_10Y (1)', '$95.60', '750', '', '']);
  });

  describe('state persistence', () => {
    const model: GridPivotModel = {
      rows: [{ field: 'ticker' }],
      columns: [],
      values: [{ field: 'volume', aggFunc: 'sum' }],
    };

    it('should restore the pivot model and mode from an exported state', async () => {
      const apiRef = { current: null } as React.RefObject<GridApi | null>;
      render(<Test apiRef={apiRef} initialState={{ pivoting: { enabled: true } }} />);

      act(() => apiRef.current!.setPivotModel(model));
      const snapshot = apiRef.current!.exportState();
      expect(snapshot.pivoting).to.deep.equal({ enabled: true, model });

      act(() => apiRef.current!.setPivotActive(false));
      expect(apiRef.current!.exportState().pivoting).to.deep.equal({ enabled: false, model });

      act(() => apiRef.current!.setPivotModel({ rows: [], columns: [], values: [] }));
      act(() => apiRef.current!.restoreState(snapshot));
      await waitFor(() => {
        expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,200']);
      });
    });

    it('should keep the restored filter when leaving controlled pivot mode', () => {
      const apiRef = { current: null } as React.RefObject<GridApi | null>;
      const onPivotActiveChange = vi.fn();
      const { setProps } = render(
        <Test
          apiRef={apiRef}
          pivotActive
          onPivotActiveChange={onPivotActiveChange}
          initialState={{ pivoting: { model } }}
        />,
      );

      const filterModel = { items: [{ field: 'ticker', operator: 'equals', value: 'MSFT' }] };
      act(() =>
        apiRef.current!.restoreState({ pivoting: { enabled: false }, filter: { filterModel } }),
      );
      expect(onPivotActiveChange.mock.lastCall?.[0]).to.equal(false);
      setProps({ pivotActive: false });

      const snapshot = apiRef.current!.exportState();
      expect(snapshot.pivoting).to.deep.equal({ enabled: false, model });
      expect(snapshot.filter?.filterModel?.items).to.deep.equal(filterModel.items);
    });

    it('should export only the modified pivot model when the mode is untouched', () => {
      const apiRef = { current: null } as React.RefObject<GridApi | null>;
      render(<Test apiRef={apiRef} />);

      act(() => apiRef.current!.setPivotModel(model));
      expect(apiRef.current!.exportState({ exportOnlyDirtyModels: true }).pivoting).to.deep.equal({
        model,
      });
    });

    it('should notify the controlled callbacks without overriding the props', () => {
      const apiRef = { current: null } as React.RefObject<GridApi | null>;
      const onPivotModelChange = vi.fn();
      const onPivotActiveChange = vi.fn();
      const emptyModel = { rows: [], columns: [], values: [] };
      render(
        <Test
          apiRef={apiRef}
          pivotActive={false}
          pivotModel={emptyModel}
          onPivotModelChange={onPivotModelChange}
          onPivotActiveChange={onPivotActiveChange}
        />,
      );

      act(() => apiRef.current!.restoreState({ pivoting: { enabled: true, model } }));
      expect(onPivotModelChange.mock.calls.map(([value]) => value)).to.deep.equal([model]);
      expect(onPivotActiveChange.mock.calls.map(([value]) => value)).to.deep.equal([true]);
      expect(apiRef.current!.exportState({ exportOnlyDirtyModels: true }).pivoting).to.deep.equal({
        enabled: false,
        model: emptyModel,
      });
    });
  });

  it('should render in pivot mode when mounted with pivoting enabled', async () => {
    render(
      <Test
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [{ field: 'ticker' }],
              columns: [{ field: 'date-year' }],
              values: [
                { field: 'price', aggFunc: 'avg' },
                { field: 'volume', aggFunc: 'sum' },
              ],
            },
          },
        }}
      />,
    );

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '$192.45', '5,500', '$193.10', '6,700']);
    });
    expect(getRowValues(1)).to.deep.equal(['GOOGL (2)', '$126.06', '6,800', '', '']);
    expect(getRowValues(2)).to.deep.equal(['MSFT (2)', '$346.56', '8,600', '', '']);
    expect(getRowValues(3)).to.deep.equal(['AMZN (2)', '$145.78', '6,000', '', '']);
    expect(getRowValues(4)).to.deep.equal(['US_TREASURY_2Y (1)', '$98.75', '1,000', '', '']);
    expect(getRowValues(5)).to.deep.equal(['US_TREASURY_10Y (1)', '$95.60', '750', '', '']);
  });

  it('should render in pivot mode when mounted with pivoting enabled and async data loading', async () => {
    function Component({ loading, rows }: { loading: boolean; rows: any[] }) {
      return (
        <Test
          loading={loading}
          rows={rows}
          initialState={{
            pivoting: {
              enabled: true,
              model: {
                rows: [{ field: 'ticker' }],
                columns: [{ field: 'date-year' }],
                values: [
                  { field: 'price', aggFunc: 'avg' },
                  { field: 'volume', aggFunc: 'sum' },
                ],
              },
            },
          }}
        />
      );
    }

    const { setProps } = render(<Component loading rows={[]} />);

    await sleep(500);
    setProps({ loading: false, rows: ROWS });

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '$192.45', '5,500', '$193.10', '6,700']);
    });
    expect(getRowValues(1)).to.deep.equal(['GOOGL (2)', '$126.06', '6,800', '', '']);
    expect(getRowValues(2)).to.deep.equal(['MSFT (2)', '$346.56', '8,600', '', '']);
    expect(getRowValues(3)).to.deep.equal(['AMZN (2)', '$145.78', '6,000', '', '']);
    expect(getRowValues(4)).to.deep.equal(['US_TREASURY_2Y (1)', '$98.75', '1,000', '', '']);
    expect(getRowValues(5)).to.deep.equal(['US_TREASURY_10Y (1)', '$95.60', '750', '', '']);
  });

  it('should render column groups with empty columns when there are no pivot values', async () => {
    render(
      <Test
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [],
              columns: [{ field: 'date-year' }, { field: 'type' }],
              values: [], // No pivot values
            },
          },
        }}
      />,
    );

    // Check that column groups are rendered
    const yearHeaders = document.querySelectorAll<HTMLElement>(
      '[aria-rowindex="1"] [role="columnheader"]',
    );
    const typeHeaders = document.querySelectorAll<HTMLElement>(
      '[aria-rowindex="2"] [role="columnheader"]',
    );

    expect(Array.from(yearHeaders).map((header) => header.textContent)).to.deep.equal([
      '2024',
      '2023',
    ]);
    expect(Array.from(typeHeaders).map((header) => header.textContent)).to.deep.equal([
      'stock',
      'bond',
      'stock',
    ]);
  });

  it('should render "empty pivot overlay" when pivot mode is enabled but no rows are defined', async () => {
    render(
      <Test
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [],
              columns: [],
              values: [],
            },
          },
        }}
      />,
    );
    expect(
      screen.getByText('Add fields to rows, columns, and values to create a pivot table'),
    ).not.to.equal(null);
  });

  it('should not render "empty pivot overlay" when pivot mode is enabled and there are rows', async () => {
    render(
      <Test
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [{ field: 'ticker' }],
              columns: [],
              values: [],
            },
          },
        }}
      />,
    );
    expect(
      screen.queryByText('Add fields to rows, columns, and values to create a pivot table'),
    ).to.equal(null);
  });

  it('should not throw when a field is moved from pivot values to pivot rows', async () => {
    function Component({ pivotModel }: { pivotModel: GridPivotModel }) {
      return (
        <Test
          initialState={{
            pivoting: {
              panelOpen: true,
              enabled: true,
            },
          }}
          pivotModel={pivotModel}
        />
      );
    }
    const { setProps } = render(
      <Component
        pivotModel={{
          rows: [],
          columns: [],
          values: [{ field: 'date-year', aggFunc: 'size' }],
        }}
      />,
    );

    expect(getColumnHeadersTextContent()).to.deep.equal(['Date (Year)size']);
    expect(getColumnValues(0)).to.have.length(0);

    setProps({
      pivotModel: {
        rows: [{ field: 'date-year' }],
        columns: [],
        values: [],
      },
    });

    expect(getColumnHeadersTextContent()).to.deep.equal(['Date (Year)']);
    expect(getColumnValues(0)).to.deep.equal(['2024 (9)', '2023 (1)']);
  });

  it('should allow to filter rows in pivot mode using original columns', async () => {
    const { user } = render(
      <Test
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [{ field: 'ticker' }],
              columns: [{ field: 'date-year' }],
              values: [
                { field: 'price', aggFunc: 'avg' },
                { field: 'volume', aggFunc: 'sum' },
              ],
            },
          },
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Filters' }));

    const columnSelector = screen.getByRole('combobox', { name: 'Column' });
    await user.click(columnSelector);

    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).to.deep.equal([
      'ID',
      'Date',
      'Date (Year)',
      'Date (Quarter)',
      'Ticker',
      'Type',
      'Price',
      'Volume',
    ]);
  });

  it('should support derived columns as pivot values', async () => {
    const derivedColumn: GridColDef = {
      field: 'total',
      type: 'number',
      valueGetter: (value, row) => {
        return row.price * row.volume;
      },
    };

    render(
      <Test
        columns={COLUMNS.concat(derivedColumn)}
        rows={ROWS.slice(0, 4)}
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [{ field: 'ticker' }],
              columns: [{ field: 'date-year' }],
              values: [{ field: 'total', aggFunc: 'sum' }],
            },
          },
        }}
      />,
    );

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '1,058,475', '1,293,770']);
    });
    expect(getRowValues(1)).to.deep.equal(['GOOGL (1)', '402,144', '']);
    expect(getRowValues(2)).to.deep.equal(['MSFT (1)', '1,415,402', '']);
  });

  it('should update available fields when new column is added', async () => {
    const { setProps } = render(
      <Test
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [{ field: 'ticker' }],
              columns: [{ field: 'date-year' }],
              values: [{ field: 'volume', aggFunc: 'sum' }],
            },
            panelOpen: true,
          },
        }}
      />,
    );

    const getAvailableFields = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.MuiDataGrid-pivotPanelAvailableFields .MuiDataGrid-pivotPanelField',
        ),
      ).map((field) => field.textContent);

    setProps({
      columns: COLUMNS.concat({
        field: 'total',
        type: 'number',
        headerName: 'Total',
        valueGetter: (value, row) => {
          return row.price * row.volume;
        },
      }),
    });

    await waitFor(() => {
      expect(getAvailableFields()).to.deep.equal([
        'ID',
        'Date',
        'Date (Quarter)',
        'Price',
        'Type',
        'Total',
      ]);
    });
  });

  it('should update available fields when a column is removed', async () => {
    const { setProps } = render(
      <Test
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [{ field: 'ticker' }],
              columns: [{ field: 'date-year' }],
              values: [{ field: 'volume', aggFunc: 'sum' }],
            },
            panelOpen: true,
          },
        }}
      />,
    );

    const getAvailableFields = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.MuiDataGrid-pivotPanelAvailableFields .MuiDataGrid-pivotPanelField',
        ),
      ).map((field) => field.textContent);

    setProps({
      columns: COLUMNS.filter((col) => col.field !== 'date'),
    });

    await waitFor(() => {
      expect(getAvailableFields()).to.deep.equal(['ID', 'Price', 'Type']);
    });
  });

  it('should not list multiSelect columns as available pivot fields', async () => {
    render(
      <Test
        columns={[
          { field: 'id', headerName: 'ID' },
          { field: 'ticker', headerName: 'Ticker' },
          {
            field: 'tags',
            headerName: 'Tags',
            type: 'multiSelect',
            valueOptions: ['A', 'B'],
          },
        ]}
        initialState={{
          pivoting: {
            enabled: true,
            model: { rows: [{ field: 'ticker' }], columns: [], values: [] },
            panelOpen: true,
          },
        }}
      />,
    );

    const getAvailableFields = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.MuiDataGrid-pivotPanelAvailableFields .MuiDataGrid-pivotPanelField',
        ),
      ).map((field) => field.textContent);

    await waitFor(() => {
      expect(getAvailableFields()).to.include('ID');
    });
    expect(getAvailableFields()).not.to.include('Tags');
  });

  it('should recalculate pivot values when a row is updated while in pivot mode', async () => {
    const apiRef = { current: null } as React.RefObject<GridApi | null>;

    const { setProps } = render(
      <Test
        apiRef={apiRef}
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [{ field: 'ticker' }],
              columns: [],
              values: [{ field: 'volume', aggFunc: 'sum' }],
            },
          },
        }}
      />,
    );

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,200']);
    });

    act(() => {
      apiRef.current?.updateRows([{ ...ROWS[0], volume: 6000 }]);
    });

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,700']);
    });

    setProps({ pivotActive: false });

    // The row should keep the updated volume after disabling pivot mode
    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal([
        '1',
        '15/03/2024',
        'AAPL',
        '$192.45',
        '6,000',
        'stock',
      ]);
    });

    setProps({ pivotActive: true });

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,700']);
    });

    act(() => {
      // Remove the first row
      apiRef.current?.setRows(ROWS.slice(1));
    });

    await waitFor(() => {
      expect(getRowValues(2)).to.deep.equal(['AAPL (1)', '6,700']);
    });
    expect(getRowValues(0)).to.deep.equal(['GOOGL (2)', '6,800']);

    setProps({ pivotActive: false });

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal([
        '2',
        '16/03/2024',
        'GOOGL',
        '$125.67',
        '3,200',
        'stock',
      ]);
    });
  });

  it('should store the row provided in a replace update verbatim while in pivot mode', async () => {
    const apiRef = { current: null } as React.RefObject<GridApi | null>;

    const { setProps } = render(
      <Test
        apiRef={apiRef}
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [{ field: 'ticker' }],
              columns: [],
              values: [{ field: 'volume', aggFunc: 'sum' }],
            },
          },
        }}
      />,
    );

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,200']);
    });

    const replacement = { ...ROWS[0], volume: 6000 };
    act(() => {
      apiRef.current?.updateRows([{ _action: 'replace', row: replacement }]);
    });

    // The envelope is unwrapped before the row reaches the non-pivot rows.
    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,700']);
    });

    setProps({ pivotActive: false });

    // The object provided in the envelope is the one stored, not a copy of it.
    await waitFor(() => {
      expect(apiRef.current?.getRow(1)).to.equal(replacement);
    });
  });

  it('should not throw if the ID column is used as a value', async () => {
    render(
      <Test
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [{ field: 'ticker' }],
              columns: [{ field: 'date-year' }],
              values: [{ field: 'id', aggFunc: 'size' }],
            },
          },
        }}
      />,
    );

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '1', '1']);
    });
  });

  it('should not revert prior edits when pivot mode is disabled', async () => {
    const columns = COLUMNS.map((col) => {
      if (col.field === 'ticker') {
        return { ...col, editable: true };
      }
      return col;
    });

    const { setProps, user } = render(
      <Test
        columns={columns}
        initialState={{
          pivoting: {
            model: {
              rows: [{ field: 'ticker' }],
              columns: [],
              values: [{ field: 'volume', aggFunc: 'sum' }],
            },
          },
        }}
      />,
    );

    const cell = getCell(0, 2);

    await user.dblClick(cell);

    await user.keyboard('[Backspace>4]BRKB');
    // await user.keyboard('{Enter}'); // This kept showing act warning in karma, so I used click instead
    await user.click(getCell(1, 2));

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal([
        '1',
        '15/03/2024',
        'BRKB',
        '$192.45',
        '5,500',
        'stock',
      ]);
    });

    await act(async () => {
      setProps({ pivotActive: true });
    });

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['BRKB (1)', '5,500']);
    });

    await act(async () => {
      setProps({ pivotActive: false });
    });

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(
        ['1', '15/03/2024', 'BRKB', '$192.45', '5,500', 'stock'],
        'The value should not revert to the original value',
      );
    });
  });

  it('should recalculate pivot values when `rows` prop changes while in pivot mode', async () => {
    const apiRef = { current: null } as React.RefObject<GridApi | null>;

    let rowsProp = ROWS;

    const { setProps } = render(
      <Test
        apiRef={apiRef}
        initialState={{
          pivoting: {
            enabled: true,
            model: {
              rows: [{ field: 'ticker' }],
              columns: [],
              values: [{ field: 'volume', aggFunc: 'sum' }],
            },
          },
        }}
      />,
    );

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,200']);
    });

    rowsProp = ROWS.map((row, index) => {
      if (index === 0) {
        return { ...row, volume: 6000 };
      }
      return row;
    });
    setProps({ rows: rowsProp });

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,700']);
    });

    setProps({ rows: rowsProp, pivotActive: false });

    // The row should keep the updated volume after disabling pivot mode
    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal([
        '1',
        '15/03/2024',
        'AAPL',
        '$192.45',
        '6,000',
        'stock',
      ]);
    });

    setProps({ rows: rowsProp, pivotActive: true });

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal(['AAPL (2)', '12,700']);
    });

    rowsProp = ROWS.slice(1);
    setProps({ rows: rowsProp });

    await waitFor(() => {
      expect(getRowValues(2)).to.deep.equal(['AAPL (1)', '6,700']);
    });
    expect(getRowValues(0)).to.deep.equal(['GOOGL (2)', '6,800']);

    setProps({ rows: rowsProp, pivotActive: false });

    await waitFor(() => {
      expect(getRowValues(0)).to.deep.equal([
        '2',
        '16/03/2024',
        'GOOGL',
        '$125.67',
        '3,200',
        'stock',
      ]);
    });
  });

  it('should work with complex singleSelect values as pivot columns', async () => {
    const apiRef = { current: null } as React.RefObject<GridApi | null>;

    const columns: GridColDef[] = [
      { field: 'id', headerName: 'ID' },
      { field: 'ticker' },
      {
        field: 'country',
        type: 'singleSelect',
        valueOptions: [
          { countryName: 'France', value: 'FR' },
          { countryName: 'Germany', value: 'DE' },
          { countryName: 'Italy', value: 'IT' },
        ],
        getOptionLabel: (option: { countryName: string }) => option.countryName,
      } as GridColDef<{ countryName: string }>,
    ];

    const rows = [
      { id: 1, ticker: 'FR1', country: { countryName: 'France', value: 'FR' } },
      { id: 2, ticker: 'DE2', country: { countryName: 'Germany', value: 'DE' } },
      { id: 3, ticker: 'IT3', country: { countryName: 'Italy', value: 'IT' } },
    ];

    render(
      <div style={{ height: 600, width: 600 }}>
        <DataGridPremium
          rows={rows}
          columns={columns}
          showToolbar
          cellSelection
          apiRef={apiRef}
          initialState={{
            pivoting: {
              enabled: true,
              model: {
                rows: [{ field: 'ticker' }],
                columns: [{ field: 'country' }],
                values: [{ field: 'id', aggFunc: 'size' }],
              },
            },
          }}
        />
      </div>,
    );

    await waitFor(() => {
      expect(getColumnHeadersTextContent()).to.deep.equal([
        '',
        'France',
        'Germany',
        'Italy',
        'ticker',
        'IDsize',
        'IDsize',
        'IDsize',
      ]);
    });
  });

  it.skipIf(isJSDOM)(
    'should not hide the pivot column on double click on the column separator',
    async () => {
      const onColumnWidthChange = vi.fn();

      const { user } = render(
        <Test
          initialState={{
            pivoting: {
              enabled: true,
              model: {
                rows: [{ field: 'ticker' }],
                columns: [{ field: 'date-year' }],
                values: [{ field: 'volume', aggFunc: 'sum' }],
              },
            },
          }}
          onColumnWidthChange={onColumnWidthChange}
        />,
      );

      const columnHeaders = ['', '2024', '2023', 'Ticker', 'Volumesum', 'Volumesum'];

      await waitFor(() => {
        expect(getColumnHeadersTextContent()).to.deep.equal(columnHeaders);
      });

      const separators = $$(`.${gridClasses['columnSeparator--resizable']}`);

      expect(onColumnWidthChange.mock.calls.length).to.equal(0);

      await user.dblClick(separators[1]);

      expect(onColumnWidthChange.mock.calls.length).to.equal(1);
      expect(onColumnWidthChange.mock.calls[0][0].colDef.field).to.equal('2024>->volume');
      expect(onColumnWidthChange.mock.calls[0][0].width).to.equal(68);
      expect(getColumnHeaderCell(1).offsetWidth).to.equal(68);

      await waitFor(() => {
        expect(getColumnHeadersTextContent()).to.deep.equal(columnHeaders);
      });
    },
  );

  it('should handle columns with non-existing or empty string values', async () => {
    const rows = [
      { id: 1, category: 'A', status: '', sales: 100 },
      { id: 2, category: 'A', status: 'Active', sales: 200 },
      { id: 3, category: 'B', status: '', sales: 150 },
      { id: 4, category: 'B', status: 'Inactive', sales: 300 },
      { id: 5, category: 'C', status: null, sales: 250 },
    ];

    const columns: GridColDef[] = [
      { field: 'category', headerName: 'Category' },
      { field: 'status', headerName: 'Status' },
      { field: 'sales', headerName: 'Sales', type: 'number' },
    ];

    render(
      <div style={{ height: 600, width: 600 }}>
        <DataGridPremium
          rows={rows}
          columns={columns}
          initialState={{
            pivoting: {
              enabled: true,
              model: {
                columns: [{ field: 'status' }],
                rows: [{ field: 'category' }],
                values: [{ field: 'sales', aggFunc: 'sum' }],
              },
            },
          }}
        />
      </div>,
    );

    await waitFor(() => {
      // Empty strings should be replaced with "(No value)" in column headers
      expect(getColumnHeadersTextContent()).to.deep.equal([
        '',
        '(No value)',
        'Active',
        'Inactive',
        'Category',
        'Salessum',
        'Salessum',
        'Salessum',
      ]);
    });
  });
});
