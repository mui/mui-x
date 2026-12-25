import * as React from 'react';
import { useMockServer } from '@mui/x-data-grid-generator';
import { act, createRenderer, waitFor, within } from '@mui/internal-test-utils';
import type { RefObject } from '@mui/x-internals/types';
import { DataGridPro, GRID_ROOT_GROUP_ID, useGridApiRef } from '@mui/x-data-grid-pro';
import type {
  DataGridProProps,
  GridApi,
  GridDataSource,
  GridGetRowsParams,
  GridGetRowsResponse,
  GridGroupNode,
  GridRowId,
  GridRowModel,
  GridUpdateRowParams,
} from '@mui/x-data-grid-pro';
import { actSleep, getCell, getColumnValues, getRow } from 'test/utils/helperFn';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, onTestFinished, describe, it, expect } from 'vitest';

const dataSetOptions = {
  dataSet: 'Employee' as const,
  rowLength: 100,
  maxColumns: 3,
  treeData: { maxDepth: 2, groupingField: 'name', averageChildren: 5 },
};
const pageSizeOptions = [5, 10, 50];

const serverOptions = { minDelay: 0, maxDelay: 0, verbose: false };

const SUPPORTS_ACTIVITY = 'Activity' in React;

describe('<DataGridPro /> - Data source tree data selection', () => {
  const { render } = createRenderer();

  it.each([false, true])(
    'should keep collapsed tree data groups and their ancestors indeterminate (sort: %s)',
    async (sort) => {
      let apiRef!: RefObject<GridApi | null>;
      const rowsByPath: Record<string, GridGetRowsResponse['rows']> = {
        '': [{ id: 'G', name: 'G', childrenCount: 1 }],
        G: [{ id: 'P', name: 'P', childrenCount: 2 }],
        'G/P': [
          { id: 'L1', name: 'First', childrenCount: 0 },
          { id: 'L2', name: 'Second', childrenCount: 0 },
        ],
      };
      const dataSource: GridDataSource = {
        getRows: async (params) => {
          const rows = rowsByPath[params.groupKeys!.join('/')];
          return { rows, rowCount: rows.length };
        },
        getGroupKey: (row) => row.name,
        getChildrenCount: (row) => row.childrenCount,
      };
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 600, height: 500 }}>
            <DataGridPro
              apiRef={apiRef}
              columns={[{ field: 'name' }]}
              dataSource={dataSource}
              dataSourceCache={null}
              treeData
              checkboxSelection
              keepNonExistentRowsSelected
              disableVirtualization
              autoHeight={isJSDOM}
            />
          </div>
        );
      }
      const { user } = render(<Test />);
      const checkbox = (id: GridRowId) =>
        within(apiRef.current!.getRowElement(id)!).getByRole('checkbox') as HTMLInputElement;
      const toggle = async (id: GridRowId) => {
        await user.click(within(apiRef.current!.getRowElement(id)!).getByRole('button'));
      };
      await waitFor(() => expect(apiRef.current!.getRowElement('G')).not.to.equal(null));
      await toggle('G');
      await waitFor(() => expect(apiRef.current!.getRowElement('P')).not.to.equal(null));
      await toggle('P');
      await waitFor(() => expect(apiRef.current!.getRowElement('L2')).not.to.equal(null));
      await user.click(checkbox('L1'));
      expect(checkbox('P')).to.have.attribute('data-indeterminate', 'true');
      expect(checkbox('G')).to.have.attribute('data-indeterminate', 'true');

      await toggle('P');
      expect(checkbox('P')).to.have.attribute('data-indeterminate', 'true');
      expect(checkbox('G')).to.have.attribute('data-indeterminate', 'true');
      await toggle('G');
      expect(checkbox('G')).to.have.attribute('data-indeterminate', 'true');
      expect(apiRef.current!.state.rowSelection.ids).to.deep.equal(new Set(['L1']));

      if (sort) {
        act(() => apiRef.current!.setSortModel([{ field: 'name', sort: 'desc' }]));
      }
      await waitFor(() => expect(apiRef.current!.getRowElement('G')).not.to.equal(null));
      expect(checkbox('G')).to.have.attribute('data-indeterminate', 'true');
      expect(apiRef.current!.state.rowSelection.ids).to.deep.equal(new Set(['L1']));

      await toggle('G');
      await waitFor(() => expect(apiRef.current!.getRowElement('P')).not.to.equal(null));
      await toggle('P');
      await waitFor(() => expect(apiRef.current!.getRowElement('L2')).not.to.equal(null));
      expect(checkbox('L1').checked).to.equal(true);
      expect(checkbox('L2').checked).to.equal(false);
    },
  );
});

// Needs layout
describe.skipIf(isJSDOM)('<DataGridPro /> - Data source tree data', () => {
  const { render } = createRenderer();
  const fetchRowsSpy = vi.fn();

  let apiRef: RefObject<GridApi | null>;
  let mockServer: ReturnType<typeof useMockServer>;

  // The mock server uses random data, so row 0 isn't guaranteed to be a
  // parent — find the first one that is.
  function findFirstParentRow(excludeId?: GridRowId) {
    const tree = apiRef.current!.state.rows.tree;
    const rootChildren = (tree[GRID_ROOT_GROUP_ID] as GridGroupNode).children;
    for (let i = 0; i < rootChildren.length; i += 1) {
      const node = tree[rootChildren[i]];
      if (node?.type === 'group' && node.id !== excludeId) {
        return { index: i, id: rootChildren[i] as string, cell: getCell(i, 0) };
      }
    }
    throw new Error('No parent row found in root group');
  }

  // TODO: Resets strictmode calls, need to find a better fix for this, maybe an AbortController?
  function Reset() {
    React.useLayoutEffect(() => {
      fetchRowsSpy.mockClear();
    }, []);
    return null;
  }
  function TestDataSource(
    props: Partial<DataGridProProps> & {
      shouldRequestsFail?: boolean;
      onFetchRows?: typeof fetchRowsSpy;
      transformGetRowsResponse?: (
        rows: GridGetRowsResponse['rows'],
        params: GridGetRowsParams,
      ) => GridGetRowsResponse['rows'];
    },
  ) {
    apiRef = useGridApiRef();
    const {
      shouldRequestsFail = false,
      onFetchRows,
      transformGetRowsResponse: transformGetRowsResponseProp = (rows) => rows,
      ...otherProps
    } = props;
    const effectiveFetchRowsSpy = onFetchRows ?? fetchRowsSpy;
    mockServer = useMockServer(dataSetOptions, serverOptions, shouldRequestsFail);
    const { columns } = mockServer;

    const { fetchRows } = mockServer;

    const dataSource: GridDataSource = React.useMemo(() => {
      return {
        getRows: async (params: GridGetRowsParams) => {
          const urlParams = new URLSearchParams({
            paginationModel: JSON.stringify(params.paginationModel),
            filterModel: JSON.stringify(params.filterModel),
            sortModel: JSON.stringify(params.sortModel),
            groupKeys: JSON.stringify(params.groupKeys),
          });

          const url = `https://mui.com/x/api/data-grid?${urlParams.toString()}`;
          effectiveFetchRowsSpy(url);
          const getRowsResponse = await fetchRows(url);

          return {
            rows: transformGetRowsResponseProp(getRowsResponse.rows, params),
            rowCount: getRowsResponse.rowCount,
          };
        },
        getGroupKey: (row) => row[dataSetOptions.treeData.groupingField],
        getChildrenCount: (row) => row.descendantCount,
      };
    }, [fetchRows, transformGetRowsResponseProp, effectiveFetchRowsSpy]);

    if (!mockServer.isReady) {
      return null;
    }

    return (
      <div style={{ width: 300, height: 300 }}>
        <Reset />
        <DataGridPro
          apiRef={apiRef}
          columns={columns}
          dataSource={dataSource}
          initialState={{ pagination: { paginationModel: { page: 0, pageSize: 10 }, rowCount: 0 } }}
          pagination
          treeData
          pageSizeOptions={pageSizeOptions}
          disableVirtualization
          {...otherProps}
        />
      </div>
    );
  }

  it('should fetch the data on initial render', async () => {
    render(<TestDataSource />);
    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });
  });

  it('should re-fetch the data on filter change', async () => {
    const { setProps } = render(<TestDataSource />);
    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });
    setProps({ filterModel: { items: [{ field: 'name', value: 'John', operator: 'contains' }] } });
    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(2);
    });
  });

  describe('incomplete filter items', () => {
    it('should not send a filter item without a value to the data source', async () => {
      render(<TestDataSource dataSourceCache={null} />);
      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(1);
      });

      await act(async () => {
        apiRef.current!.upsertFilterItem({
          id: 1,
          field: 'name',
          operator: 'contains',
          value: 'John',
        });
      });
      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(2);
      });

      await act(async () => {
        apiRef.current!.upsertFilterItem({ id: 1, field: 'name', operator: 'contains' });
      });

      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(3);
      });
      const url = new URL(fetchRowsSpy.mock.lastCall?.[0]);
      expect(JSON.parse(url.searchParams.get('filterModel')!).items).to.deep.equal([]);
    });

    it('should not re-fetch when the change only adds an incomplete item', async () => {
      render(<TestDataSource dataSourceCache={null} />);
      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(1);
      });

      await act(async () => {
        apiRef.current!.upsertFilterItem({ id: 1, field: 'name', operator: 'contains' });
      });
      await actSleep(50);

      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });
  });

  it('should re-fetch the data on sort change', async () => {
    const { setProps } = render(<TestDataSource />);
    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });
    setProps({ sortModel: [{ field: 'name', sort: 'asc' }] });
    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(2);
    });
  });

  it('should re-fetch the data on pagination change', async () => {
    const { setProps } = render(<TestDataSource />);
    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });
    setProps({ paginationModel: { page: 1, pageSize: 10 } });
    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(2);
    });
  });

  it('should periodically revalidate root rows when dataSourceRevalidateMs is set', async () => {
    const localFetchRowsSpy = vi.fn();
    const { unmount } = render(
      <TestDataSource
        dataSourceCache={null}
        dataSourceRevalidateMs={1}
        onFetchRows={localFetchRowsSpy}
      />,
    );

    await waitFor(() => {
      expect(localFetchRowsSpy.mock.calls.length).to.be.greaterThan(0);
    });

    const callCountAfterFirstFetch = localFetchRowsSpy.mock.calls.length;

    // With `dataSourceRevalidateMs` set, the grid refetches on an interval, so
    // the call count keeps growing on its own without any further prop change.
    await waitFor(() => {
      expect(localFetchRowsSpy.mock.calls.length).to.be.greaterThan(callCountAfterFirstFetch);
    });

    unmount();
  });

  it('should periodically revalidate expanded nested rows when dataSourceRevalidateMs is set', async () => {
    const localFetchRowsSpy = vi.fn();
    const { user, unmount } = render(
      <TestDataSource
        dataSourceCache={null}
        dataSourceRevalidateMs={1}
        onFetchRows={localFetchRowsSpy}
      />,
    );

    await waitFor(() => {
      expect(localFetchRowsSpy.mock.calls.length).to.equal(1);
    });

    await waitFor(() => expect(getRow(0)).not.to.be.undefined);
    const { cell: cell11 } = findFirstParentRow();
    await user.click(within(cell11).getByRole('button'));

    await waitFor(() => {
      expect(localFetchRowsSpy.mock.calls.length).to.be.greaterThan(1);
    });

    localFetchRowsSpy.mockClear();

    // The expanded group is revalidated on the interval; wait for one of those
    // background nested requests (a call carrying `groupKeys`) to be issued.
    await waitFor(() => {
      const hasNestedGroupRequest = localFetchRowsSpy.mock.calls.some((call) => {
        const url = new URL(call[0] as string);
        const groupKeys = JSON.parse(url.searchParams.get('groupKeys') || '[]');
        return groupKeys.length > 0;
      });
      expect(hasNestedGroupRequest).to.equal(true);
    });

    unmount();
  });

  it('should keep selected nested rows selected during background nested revalidation', async () => {
    const { user, unmount } = render(
      <TestDataSource dataSourceCache={null} dataSourceRevalidateMs={1} />,
    );

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });

    await waitFor(() => expect(getRow(0)).not.to.be.undefined);
    const { id: expandedRowId, cell: cell11 } = findFirstParentRow();
    await user.click(within(cell11).getByRole('button'));

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.be.greaterThan(1);
      const expandedNode = apiRef.current!.state.rows.tree[expandedRowId] as GridGroupNode;
      expect(expandedNode.children.length).to.be.greaterThan(0);
    });

    const firstChildId = (apiRef.current!.state.rows.tree[expandedRowId] as GridGroupNode)
      .children[0];
    act(() => {
      apiRef.current?.selectRow(firstChildId, true);
    });
    expect(apiRef.current!.isRowSelected(firstChildId)).to.equal(true);

    fetchRowsSpy.mockClear();

    // Wait for a background nested revalidation (a call carrying `groupKeys`).
    await waitFor(() => {
      const hasNestedGroupRequest = fetchRowsSpy.mock.calls.some((call) => {
        const url = new URL(call[0] as string);
        const groupKeys = JSON.parse(url.searchParams.get('groupKeys') || '[]');
        return groupKeys.length > 0;
      });
      expect(hasNestedGroupRequest).to.equal(true);
    });

    expect(apiRef.current!.isRowSelected(firstChildId)).to.equal(true);

    unmount();
  });

  it('should not set children loading state during background nested revalidation', async () => {
    const localFetchRowsSpy = vi.fn();
    const { user, unmount } = render(
      <TestDataSource
        dataSourceCache={null}
        dataSourceRevalidateMs={1}
        onFetchRows={localFetchRowsSpy}
      />,
    );

    await waitFor(() => {
      expect(localFetchRowsSpy.mock.calls.length).to.equal(1);
    });

    await waitFor(() => expect(getRow(0)).not.to.be.undefined);
    const { id: expandedRowId, cell: cell11 } = findFirstParentRow();
    await user.click(within(cell11).getByRole('button'));

    await waitFor(() => {
      expect(localFetchRowsSpy.mock.calls.length).to.be.greaterThan(1);
    });

    const setChildrenLoadingSpy = vi.spyOn(apiRef.current!.dataSource, 'setChildrenLoading');
    onTestFinished(() => setChildrenLoadingSpy.mockRestore());

    localFetchRowsSpy.mockClear();
    setChildrenLoadingSpy.mockClear();

    // Wait for a background nested revalidation (a call carrying `groupKeys`)...
    await waitFor(() => {
      const hasNestedGroupRequest = localFetchRowsSpy.mock.calls.some((call) => {
        const url = new URL(call[0] as string);
        const groupKeys = JSON.parse(url.searchParams.get('groupKeys') || '[]');
        return groupKeys.length > 0;
      });
      expect(hasNestedGroupRequest).to.equal(true);
    });

    // ...and confirm it never put the expanded group into a loading state.
    const hasLoadingTrueCall = setChildrenLoadingSpy.mock.calls.some(
      (call) => call[0] === expandedRowId && call[1] === true,
    );
    expect(hasLoadingTrueCall).to.equal(false);

    unmount();
  });

  it('should remove stale rows when re-fetching expanded nested rows', async () => {
    let hasTransformedTheNestedData = false;
    const testRowId = 'test-nested-row-id-1';
    const transformGetRowsResponse = (
      rows: GridGetRowsResponse['rows'],
      params: GridGetRowsParams,
    ) => {
      if (params.groupKeys?.length !== 1 || hasTransformedTheNestedData) {
        return rows;
      }

      hasTransformedTheNestedData = true;
      return rows.map((row, index) => {
        if (index === 0) {
          return { ...row, id: testRowId, name: `${row.name}-updated` };
        }
        return row;
      });
    };
    const { user } = render(
      <TestDataSource dataSourceCache={null} transformGetRowsResponse={transformGetRowsResponse} />,
    );

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });

    await waitFor(() => expect(getRow(0)).not.to.be.undefined);

    const { id: expandedRowId, cell: cell11 } = findFirstParentRow();
    await user.click(within(cell11).getByRole('button'));

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(2);
      expect(apiRef.current!.state.rows.tree[testRowId]).not.to.equal(undefined);
    });

    await act(async () => {
      await apiRef.current?.dataSource.fetchRows(expandedRowId);
    });

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(3);
      expect(apiRef.current!.state.rows.tree[testRowId]).to.equal(undefined);
    });
  });

  it('should fetch nested data when clicking on a dropdown', async () => {
    const { user } = render(<TestDataSource />);

    if (!apiRef.current?.state) {
      throw new Error('apiRef.current.state is not defined');
    }

    expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    await waitFor(() => {
      expect(Object.keys(apiRef.current!.state.rows.tree).length).to.equal(10 + 1);
    });

    const { cell: cell11 } = findFirstParentRow();
    await user.click(within(cell11).getByRole('button'));

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(2);
    });

    const cell11ChildrenCount = Number(cell11.innerText.split('(')[1].split(')')[0]);
    // `callCount` increments when the fetch starts, so wait for the children to
    // actually be added to the tree before asserting on it.
    await waitFor(() => {
      expect(Object.keys(apiRef.current!.state.rows.tree).length).to.equal(
        10 + 1 + cell11ChildrenCount,
      );
    });
  });

  it('should keep the nested data visible after the root level re-fetch and remove any stale rows', async () => {
    // in the first call, one row ID will be updated
    // this ID will not be present in the repeated call and we will confirm that it is not in the tree anymore
    let hasTransformedTheData = false;
    const testRowId = 'test-row-id-1';
    const transformGetRowsResponse = (rows: GridGetRowsResponse['rows']) =>
      rows.map((row, index) => {
        // change the second row
        if (!hasTransformedTheData && index === 1) {
          hasTransformedTheData = true;
          return { ...row, id: testRowId, name: `${row.name}-updated` };
        }
        return row;
      });
    const { user } = render(
      <TestDataSource dataSourceCache={null} transformGetRowsResponse={transformGetRowsResponse} />,
    );

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });

    await waitFor(() => {
      expect(Object.keys(apiRef.current!.state.rows.tree).length).to.equal(10 + 1);
    });

    // the second row is part of the tree
    expect(apiRef.current!.state.rows.tree[testRowId]).not.to.equal(undefined);

    // expand the first parent row, but not the renamed one: the server has no children for its new group key
    const { cell: cell11 } = findFirstParentRow(testRowId);
    await user.click(within(cell11).getByRole('button'));

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(2);
    });

    // children are part of the tree
    const cell11ChildrenCount = Number(cell11.innerText.split('(')[1].split(')')[0]);
    // `callCount` increments when the fetch starts, so wait for the children to
    // actually be added to the tree before asserting on it.
    await waitFor(() => {
      expect(Object.keys(apiRef.current!.state.rows.tree).length).to.equal(
        10 + 1 + cell11ChildrenCount,
      );
    });

    // refetch the root level
    act(() => {
      apiRef.current?.dataSource.fetchRows();
    });

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(3);
    });

    // children are still part of the tree, and the stale test row has been
    // removed once the background re-fetch settles.
    await waitFor(() => {
      expect(Object.keys(apiRef.current!.state.rows.tree).length).to.equal(
        10 + 1 + cell11ChildrenCount,
      );
      expect(apiRef.current!.state.rows.tree[testRowId]).to.equal(undefined);
    });
  });

  it('should collapse the nested data if refetching the root level with `keepChildrenExpanded` set to `false`', async () => {
    const { user } = render(<TestDataSource dataSourceCache={null} />);

    expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    await waitFor(() => {
      expect(Object.keys(apiRef.current!.state.rows.tree).length).to.equal(10 + 1);
    });

    const { cell: cell11 } = findFirstParentRow();
    await user.click(within(cell11).getByRole('button'));

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.be.greaterThan(1);
    });

    const cell11ChildrenCount = Number(cell11.innerText.split('(')[1].split(')')[0]);
    // `callCount` increments when the fetch starts, so wait for the children to
    // actually be added to the tree before asserting on it.
    await waitFor(() => {
      expect(Object.keys(apiRef.current!.state.rows.tree).length).to.equal(
        10 + 1 + cell11ChildrenCount,
      );
    });

    fetchRowsSpy.mockClear();

    act(() => {
      apiRef.current?.dataSource.fetchRows(undefined, { keepChildrenExpanded: false });
    });

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });

    // Children collapse once the re-fetch settles, leaving only the root rows.
    await waitFor(() => {
      expect(Object.keys(apiRef.current!.state.rows.tree).length).to.equal(10 + 1);
    });
  });

  // https://github.com/mui/mui-x/issues/21269
  // https://github.com/mui/mui-x/issues/20974
  it('should update root row order after params change when children are expanded', async () => {
    function TestComponent(props: { sortModel?: DataGridProProps['sortModel'] }) {
      apiRef = useGridApiRef();
      const { sortModel } = props;
      const dataSource: GridDataSource = React.useMemo(() => {
        const rootRows = [
          { id: 'A', name: 'A', descendantCount: 1 },
          { id: 'B', name: 'B', descendantCount: 0 },
        ];
        const childRows = [{ id: 'A-1', name: 'A1', descendantCount: 0 }];

        return {
          getRows: async (params: GridGetRowsParams) => {
            if (params.groupKeys!.length === 0) {
              const shouldReverse =
                params.sortModel[0]?.field === 'name' && params.sortModel[0]?.sort === 'desc';
              const rows = shouldReverse ? rootRows.toReversed() : rootRows;
              return { rows, rowCount: rows.length };
            }

            if (params.groupKeys![0] === 'A') {
              return { rows: childRows, rowCount: childRows.length };
            }

            return { rows: [], rowCount: 0 };
          },
          getGroupKey: (row) => row.name,
          getChildrenCount: (row) => row.descendantCount,
        };
      }, []);

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro
            apiRef={apiRef}
            columns={[{ field: 'name' }]}
            dataSource={dataSource}
            sortModel={sortModel}
            treeData
            disableVirtualization
          />
        </div>
      );
    }

    const { user, setProps } = render(<TestComponent />);

    await waitFor(() => {
      const rootChildren = (apiRef.current!.state.rows.tree[GRID_ROOT_GROUP_ID] as GridGroupNode)
        .children;
      expect(rootChildren).to.deep.equal(['A', 'B']);
    });

    await user.click(within(getCell(0, 0)).getByRole('button'));

    await waitFor(() => {
      expect(apiRef.current!.state.rows.tree['A-1']).not.to.equal(undefined);
    });

    setProps({ sortModel: [{ field: 'name', sort: 'desc' }] });

    await waitFor(() => {
      const rootChildren = (apiRef.current!.state.rows.tree[GRID_ROOT_GROUP_ID] as GridGroupNode)
        .children;
      expect(rootChildren).to.deep.equal(['B', 'A']);
    });
  });

  // The `dataSourceKeepPreviousData` prop must be a no-op for tree-data, otherwise the
  // existing tree is merged on top of the new response and rows render in stale order.
  // Regression coverage for https://github.com/mui/mui-x/pull/21619 + the follow-up to
  // https://github.com/mui/mui-x/pull/22465.
  it('should still update root row order on params change with `dataSourceKeepPreviousData` enabled', async () => {
    function TestComponent(props: { sortModel?: DataGridProProps['sortModel'] }) {
      apiRef = useGridApiRef();
      const { sortModel } = props;
      const dataSource: GridDataSource = React.useMemo(() => {
        const rootRows = [
          { id: 'A', name: 'A', descendantCount: 1 },
          { id: 'B', name: 'B', descendantCount: 0 },
        ];
        const childRows = [{ id: 'A-1', name: 'A1', descendantCount: 0 }];

        return {
          getRows: async (params: GridGetRowsParams) => {
            if (params.groupKeys!.length === 0) {
              const shouldReverse =
                params.sortModel[0]?.field === 'name' && params.sortModel[0]?.sort === 'desc';
              const rows = shouldReverse ? rootRows.toReversed() : rootRows;
              return { rows, rowCount: rows.length };
            }

            if (params.groupKeys![0] === 'A') {
              return { rows: childRows, rowCount: childRows.length };
            }

            return { rows: [], rowCount: 0 };
          },
          getGroupKey: (row) => row.name,
          getChildrenCount: (row) => row.descendantCount,
        };
      }, []);

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro
            apiRef={apiRef}
            columns={[{ field: 'name' }]}
            dataSource={dataSource}
            dataSourceKeepPreviousData
            sortModel={sortModel}
            treeData
            disableVirtualization
          />
        </div>
      );
    }

    // `dataSourceKeepPreviousData` is a no-op for tree data, so it also emits a dev warning.
    let renderResult!: ReturnType<typeof render>;
    await expect(async () => {
      renderResult = render(<TestComponent />);
      await waitFor(() => {
        const rootChildren = (apiRef.current!.state.rows.tree[GRID_ROOT_GROUP_ID] as GridGroupNode)
          .children;
        expect(rootChildren).to.deep.equal(['A', 'B']);
      });
    }).toWarnDev(
      [
        'MUI X: The `dataSourceKeepPreviousData` prop only applies to flat data.',
        'It is ignored when tree data or row grouping is enabled, because the rows are always reset on refetch to keep their order consistent with the response.',
        'For more details, see https://mui.com/x/react-data-grid/server-side-data/#keep-previous-data-while-fetching.',
      ].join('\n'),
    );

    const { user, setProps } = renderResult;

    await user.click(within(getCell(0, 0)).getByRole('button'));

    await waitFor(() => {
      expect(apiRef.current!.state.rows.tree['A-1']).not.to.equal(undefined);
    });

    setProps({ sortModel: [{ field: 'name', sort: 'desc' }] });

    await waitFor(() => {
      const rootChildren = (apiRef.current!.state.rows.tree[GRID_ROOT_GROUP_ID] as GridGroupNode)
        .children;
      expect(rootChildren).to.deep.equal(['B', 'A']);
    });
  });

  it('should fetch nested data when calling API method `dataSource.fetchRows`', async () => {
    render(<TestDataSource />);

    if (!apiRef.current?.state) {
      throw new Error('apiRef.current.state is not defined');
    }

    expect(fetchRowsSpy.mock.calls.length).to.equal(1);

    await waitFor(() => {
      expect(Object.keys(apiRef.current!.state.rows.tree).length).to.equal(10 + 1);
    });

    const { id: firstChildId, cell: cell11 } = findFirstParentRow();

    await act(async () => {
      apiRef.current?.dataSource.fetchRows(firstChildId);
    });

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.be.greaterThan(1);
    });

    const cell11ChildrenCount = Number(cell11.innerText.split('(')[1].split(')')[0]);
    // `callCount` increments when the fetch starts, so wait for the children to
    // actually be added to the tree before asserting on it.
    await waitFor(() => {
      expect(Object.keys(apiRef.current!.state.rows.tree).length).to.equal(
        10 + 1 + cell11ChildrenCount,
      );
    });
  });

  // https://github.com/mui/mui-x/issues/21263
  it('should not throw an error when non-sibling leaf rows share the same `groupKey` after data source change', async () => {
    const treeData: Record<string, any[]> = {
      '[]': [{ id: '1', name: 'Mark', descendantCount: 2 }],
      '["Mark"]': [
        { id: '2-1', name: 'Ryan', descendantCount: 1 },
        { id: '2-2', name: 'Jack', descendantCount: 1 },
      ],
      '["Mark","Ryan"]': [{ id: '2-1-1', name: 'John', descendantCount: 0 }],
      '["Mark","Jack"]': [{ id: '2-2-1', name: 'John', descendantCount: 0 }],
    };

    function TestComponent(props: { version?: number }) {
      apiRef = useGridApiRef();
      const { version = 0 } = props;

      const dataSource: GridDataSource = React.useMemo(
        () => ({
          getRows: async (params: GridGetRowsParams) => {
            const groupKeysString = JSON.stringify(params.groupKeys);
            const rows = treeData[groupKeysString] || [];
            return { rows, rowCount: rows.length, version };
          },
          getGroupKey: (row) => row.name,
          getChildrenCount: (row) => row.descendantCount,
        }),
        [version],
      );

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro
            apiRef={apiRef}
            columns={[{ field: 'name' }]}
            dataSource={dataSource}
            treeData
            defaultGroupingExpansionDepth={-1}
            disableVirtualization
          />
        </div>
      );
    }

    const { setProps } = render(<TestComponent />);

    // Wait for all nodes to be loaded, including the deeply nested leaf "Jhon" nodes
    await waitFor(() => {
      expect(apiRef.current!.state.rows.tree['2-1-1']).not.to.equal(undefined);
      expect(apiRef.current!.state.rows.tree['2-2-1']).not.to.equal(undefined);
    });

    // Trigger data source recomputation by changing the version prop.
    // This creates a new dataSource object, causing a full tree rebuild.
    setProps({ version: 1 });

    // Should NOT throw
    await waitFor(() => {
      expect(apiRef.current!.state.rows.tree['2-1-1']).not.to.equal(undefined);
      expect(apiRef.current!.state.rows.tree['2-2-1']).not.to.equal(undefined);
    });
  });

  it('should repaint rows when `getRows()` returns the stored row objects mutated in place', async () => {
    const rows = [{ id: 1, name: 'A', value: 1, descendantCount: 0 }];
    const dataSource: GridDataSource = {
      getRows: async () => ({ rows, rowCount: rows.length }),
      getGroupKey: (row) => row.name,
      getChildrenCount: (row) => row.descendantCount,
    };

    function TestComponent() {
      apiRef = useGridApiRef();
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro
            apiRef={apiRef}
            columns={[{ field: 'name' }, { field: 'value' }]}
            dataSource={dataSource}
            dataSourceCache={null}
            treeData
            disableVirtualization
          />
        </div>
      );
    }

    render(<TestComponent />);
    await waitFor(() => expect(getCell(0, 2).textContent).to.equal('1'));

    rows[0].value = 2;
    await act(async () => {
      await apiRef.current!.dataSource.fetchRows();
    });

    await waitFor(() => expect(getCell(0, 2).textContent).to.equal('2'));
  });

  it('should lazily fetch nested data when using `defaultGroupingExpansionDepth`', async () => {
    render(<TestDataSource defaultGroupingExpansionDepth={1} />);

    if (!apiRef.current?.state) {
      throw new Error('apiRef.current.state is not defined');
    }

    expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    await waitFor(() => {
      expect(apiRef.current!.state.rows.groupsToFetch?.length).to.be.greaterThan(0);
    });

    // All the group nodes belonging to the grid root group should be there for fetching
    (apiRef.current.state.rows.tree[GRID_ROOT_GROUP_ID] as GridGroupNode).children.forEach(
      (child) => {
        const node = apiRef.current?.state.rows.tree[child];
        if (node?.type === 'group') {
          // eslint-disable-next-line vitest/no-conditional-expect
          expect(apiRef.current?.state.rows.groupsToFetch).to.include(child);
        }
      },
    );
  });

  // https://github.com/mui/mui-x/issues/21357
  it('should work with `getRowId` prop', async () => {
    let counter = 0;
    const { user } = render(
      <TestDataSource
        getRowId={(row) => row.customId}
        transformGetRowsResponse={(rows) =>
          rows.map((row) => {
            counter += 1;
            return { ...row, customId: `custom-${counter}` };
          })
        }
      />,
    );

    await waitFor(() => expect(getRow(0)).not.to.be.undefined);

    // Expand the first parent row
    const { cell } = findFirstParentRow();
    await user.click(within(cell).getByRole('button'));

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.be.greaterThan(1);
    });

    // Collapse the first parent row
    await user.click(within(cell).getByRole('button'));
  });

  // See https://github.com/mui/mui-x/issues/10251
  it('should support switching from data source tree data to client-side rows', async () => {
    const { setProps } = render(<TestDataSource />);
    await waitFor(() => expect(getRow(0)).not.to.be.undefined);

    setProps({
      treeData: false,
      dataSource: undefined,
      columns: [{ field: 'name' }],
      rows: [
        { id: 1, name: 'A' },
        { id: 2, name: 'B' },
      ],
    });

    await waitFor(() => {
      expect(apiRef.current!.getAllRowIds()).to.deep.equal([1, 2]);
    });
  });

  // https://github.com/mui/mui-x/issues/23009
  describe('nested row updates', () => {
    const NESTED_DATA: Record<string, any[]> = {
      '[]': [
        { id: 'p1', name: 'Parent 1', website: 'p1.example', descendantCount: 3 },
        { id: 'p2', name: 'Parent 2', website: 'p2.example', descendantCount: 0 },
      ],
      '["Parent 1"]': [
        { id: 'c1', name: 'Child 1', website: 'c1.example', descendantCount: 0 },
        { id: 'c2', name: 'Child 2', website: 'c2.example', descendantCount: 0 },
        { id: 'c3', name: 'Child 3', website: 'c3.example', descendantCount: 0 },
      ],
    };
    // The parent row has a falsy id
    const FALSY_ID_DATA: Record<string, any[]> = {
      '[]': [{ id: 0, name: 'Parent 0', website: 'p0.example', descendantCount: 1 }],
      '["Parent 0"]': [{ id: 1, name: 'Child', website: 'c.example', descendantCount: 0 }],
    };

    type NestedRowsTestProps = Partial<DataGridProProps> & {
      data?: Record<string, any[]>;
      withUpdateRow?: boolean;
      onGetRows?: (params: GridGetRowsParams) => void;
      // Resolves with the rows of the request, to control when and with what it settles
      respond?: (params: GridGetRowsParams) => Promise<any[]> | undefined;
    };

    function NestedRowsTest(props: NestedRowsTestProps) {
      apiRef = useGridApiRef();
      const { data = NESTED_DATA, withUpdateRow = false, onGetRows, respond, ...other } = props;

      const dataSource: GridDataSource = React.useMemo(
        () => ({
          getRows: async (params: GridGetRowsParams) => {
            onGetRows?.(params);
            const rows = (await respond?.(params)) ?? data[JSON.stringify(params.groupKeys)] ?? [];
            return { rows, rowCount: rows.length };
          },
          updateRow: withUpdateRow
            ? async (params: GridUpdateRowParams) => params.updatedRow
            : undefined,
          getGroupKey: (row) => row.name,
          getChildrenCount: (row) => row.descendantCount,
        }),
        [data, withUpdateRow, onGetRows, respond],
      );

      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro
            apiRef={apiRef}
            columns={[{ field: 'name' }, { field: 'website', editable: true }]}
            dataSource={dataSource}
            dataSourceCache={null}
            treeData
            disableVirtualization
            {...other}
          />
        </div>
      );
    }

    const getTree = () => apiRef.current!.state.rows.tree;
    const getChildren = (id: GridRowId) => (getTree()[id] as GridGroupNode).children;

    async function renderWithExpandedParent(props: NestedRowsTestProps = {}) {
      const view = render(<NestedRowsTest {...props} />);
      await waitFor(() => {
        expect(getTree().p1).not.to.equal(undefined);
      });
      act(() => {
        apiRef.current!.dataSource.fetchRows('p1');
      });
      await waitFor(() => {
        expect(getChildren('p1')).to.deep.equal(['c1', 'c2', 'c3']);
      });
      return view;
    }

    async function editCell(id: GridRowId, field: string, value: string) {
      act(() => {
        apiRef.current!.startCellEditMode({ id, field });
      });
      await act(async () => {
        await apiRef.current!.setEditCellValue({ id, field, value });
      });
      act(() => {
        apiRef.current!.stopCellEditMode({ id, field });
      });
      await waitFor(() => {
        expect(apiRef.current!.getRow(id)[field]).to.equal(value);
      });
    }

    it('should replace the children request in flight when `dataSource.fetchRows(parentId)` is called', async () => {
      const childrenRequests: Array<(rows: any[]) => void> = [];
      const respond = (params: GridGetRowsParams) =>
        params.groupKeys?.length
          ? new Promise<any[]>((resolve) => {
              childrenRequests.push(resolve);
            })
          : undefined;
      // The grid requests the children of the expanded parent by itself
      render(<NestedRowsTest respond={respond} defaultGroupingExpansionDepth={-1} />);
      await waitFor(() => expect(childrenRequests.length).to.equal(1));

      act(() => {
        apiRef.current!.dataSource.fetchRows('p1');
      });
      await waitFor(() => expect(childrenRequests.length).to.equal(2));

      const [resolveReplacedRequest, resolveLatestRequest] = childrenRequests;
      await act(async () =>
        resolveLatestRequest([{ id: 'c1', name: 'Child 1', website: 'new', descendantCount: 0 }]),
      );
      await waitFor(() => expect(apiRef.current!.getRow('c1')?.website).to.equal('new'));

      await act(async () =>
        resolveReplacedRequest([{ id: 'c1', name: 'Child 1', website: 'old', descendantCount: 0 }]),
      );
      expect(apiRef.current!.getRow('c1').website).to.equal('new');
    });

    it('should bypass and refresh the cache when `dataSource.fetchRows(parentId)` is called with `skipCache`', async () => {
      let website = 'old';
      const respond = vi.fn(async (params: GridGetRowsParams) =>
        NESTED_DATA[JSON.stringify(params.groupKeys)].map((row) => ({ ...row, website })),
      );
      await renderWithExpandedParent({ dataSourceCache: undefined, respond });
      respond.mockClear();
      website = 'new';

      await act(async () => apiRef.current!.dataSource.fetchRows('p1'));
      expect(respond.mock.calls.length).to.equal(0);
      expect(apiRef.current!.getRow('c1').website).to.equal('old');

      await act(async () => apiRef.current!.dataSource.fetchRows('p1', { skipCache: true }));
      await waitFor(() => expect(apiRef.current!.getRow('c1').website).to.equal('new'));
      expect(respond.mock.calls.length).to.equal(1);
      expect(respond.mock.lastCall![0]).not.to.have.property('skipCache');

      await act(async () => apiRef.current!.dataSource.fetchRows('p1'));
      expect(respond.mock.calls.length).to.equal(1);
      expect(apiRef.current!.getRow('c1').website).to.equal('new');
    });

    it('should keep an updated nested row under its parent', async () => {
      await renderWithExpandedParent();

      act(() => {
        apiRef.current!.updateRows([{ id: 'c1', website: 'updated' }]);
      });

      expect(getTree().c1.parent).to.equal('p1');
      expect(getTree().c1.depth).to.equal(1);
      expect(getChildren('p1')).to.deep.equal(['c1', 'c2', 'c3']);
      expect(getChildren(GRID_ROOT_GROUP_ID)).to.deep.equal(['p1', 'p2']);
    });

    it('should keep the children order after re-fetching the root and the parent following a nested row update', async () => {
      const getRowsSpy = vi.fn();
      await renderWithExpandedParent({ onGetRows: getRowsSpy });

      act(() => {
        apiRef.current!.updateRows([{ id: 'c1', website: 'updated' }]);
      });

      const callsBeforeRefetch = getRowsSpy.mock.calls.length;
      act(() => {
        apiRef.current!.dataSource.fetchRows();
      });
      await waitFor(() => {
        expect(getRowsSpy.mock.calls.length).to.equal(callsBeforeRefetch + 1);
      });
      act(() => {
        apiRef.current!.dataSource.fetchRows('p1');
      });
      await waitFor(() => {
        expect(getRowsSpy.mock.calls.length).to.equal(callsBeforeRefetch + 2);
      });
      // The children re-fetch resets the edited value
      await waitFor(() => {
        expect(apiRef.current!.getRow('c1')?.website).to.equal('c1.example');
      });

      expect(getChildren('p1')).to.deep.equal(['c1', 'c2', 'c3']);
      expect(getChildren(GRID_ROOT_GROUP_ID)).to.deep.equal(['p1', 'p2']);
    });

    it('should keep an edited nested row under its parent when using `processRowUpdate`', async () => {
      const processRowUpdate = vi.fn((row: GridRowModel) => row);
      await renderWithExpandedParent({ processRowUpdate });

      await editCell('c1', 'website', 'edited');

      expect(processRowUpdate.mock.calls.length).to.equal(1);
      expect(getTree().c1.parent).to.equal('p1');
      expect(getChildren('p1')).to.deep.equal(['c1', 'c2', 'c3']);
    });

    it('should keep an edited nested row under a parent with a falsy id when using `dataSource.updateRow`', async () => {
      render(
        <NestedRowsTest data={FALSY_ID_DATA} withUpdateRow defaultGroupingExpansionDepth={-1} />,
      );
      await waitFor(() => {
        expect(getChildren(0)).to.deep.equal([1]);
      });

      await editCell(1, 'website', 'edited');

      expect(getTree()[1].parent).to.equal(0);
      expect(getChildren(0)).to.deep.equal([1]);
    });

    it('should fetch the children of a parent with a falsy id when expanding it', async () => {
      const getRowsSpy = vi.fn();
      const { user } = render(<NestedRowsTest data={FALSY_ID_DATA} onGetRows={getRowsSpy} />);
      await waitFor(() => {
        expect(getTree()[0]).not.to.equal(undefined);
      });

      const callsBeforeExpand = getRowsSpy.mock.calls.length;
      await user.click(within(getCell(0, 0)).getByRole('button'));

      await waitFor(() => {
        expect(getRowsSpy.mock.calls.length).to.equal(callsBeforeExpand + 1);
      });
      expect(getRowsSpy.mock.calls[callsBeforeExpand][0].groupKeys).to.deep.equal(['Parent 0']);
      await waitFor(() => {
        expect(getChildren(0)).to.deep.equal([1]);
      });
    });
  });

  // https://github.com/mui/mui-x/issues/23635
  describe('children order', () => {
    const getTree = () => apiRef.current!.state.rows.tree;
    const getChildren = (id: GridRowId) => (getTree()[id] as GridGroupNode).children;

    const child = (index: number, descendantCount = 0) => ({
      id: `c${index}`,
      name: `Child ${index}`,
      descendantCount,
    });

    function createData(): Record<string, any[]> {
      return {
        '[]': [
          { id: 'p1', name: 'Parent 1', descendantCount: 2 },
          { id: 'p3', name: 'Parent 3', descendantCount: 0 },
        ],
        '["Parent 1"]': [child(1), child(3)],
      };
    }

    function OrderTest(props: { data: Record<string, any[]>; throttleRowsMs?: number }) {
      apiRef = useGridApiRef();
      const { data, throttleRowsMs = 0 } = props;

      const dataSource: GridDataSource = React.useMemo(
        () => ({
          getRows: async (params: GridGetRowsParams) => {
            const rows = data[JSON.stringify(params.groupKeys)] ?? [];
            return { rows, rowCount: rows.length };
          },
          getGroupKey: (row) => row.name,
          getChildrenCount: (row) => row.descendantCount,
        }),
        [data],
      );

      return (
        <div style={{ width: 300, height: 400 }}>
          <DataGridPro
            apiRef={apiRef}
            columns={[{ field: 'name' }]}
            dataSource={dataSource}
            dataSourceCache={null}
            treeData
            disableVirtualization
            throttleRowsMs={throttleRowsMs}
          />
        </div>
      );
    }

    async function renderWithExpandedParent(data: Record<string, any[]>) {
      const view = render(<OrderTest data={data} />);
      await waitFor(() => {
        expect(getTree().p1).not.to.equal(undefined);
      });
      await view.user.click(within(getCell(0, 0)).getByRole('button'));
      await waitFor(() => {
        expect(getChildren('p1')).to.deep.equal(['c1', 'c3']);
      });
      return view;
    }

    it('should insert a new child row at the position returned by the data source', async () => {
      const data = createData();
      await renderWithExpandedParent(data);

      data['["Parent 1"]'] = [child(1), child(2), child(3)];
      act(() => {
        apiRef.current!.dataSource.fetchRows('p1');
      });

      await waitFor(() => {
        expect(getChildren('p1')).to.deep.equal(['c1', 'c2', 'c3']);
      });
      expect(getColumnValues(1)).to.deep.equal([
        'Parent 1',
        'Child 1',
        'Child 2',
        'Child 3',
        'Parent 3',
      ]);
    });

    it('should reorder the children when the data source returns them in another order', async () => {
      const data = createData();
      await renderWithExpandedParent(data);

      data['["Parent 1"]'] = [child(3), child(1)];
      act(() => {
        apiRef.current!.dataSource.fetchRows('p1');
      });

      await waitFor(() => {
        expect(getChildren('p1')).to.deep.equal(['c3', 'c1']);
      });
      expect(getColumnValues(1)).to.deep.equal(['Parent 1', 'Child 3', 'Child 1', 'Parent 3']);
    });

    it('should insert a new root row at the position returned by the data source', async () => {
      const data = createData();
      await renderWithExpandedParent(data);

      data['[]'] = [
        { id: 'p1', name: 'Parent 1', descendantCount: 2 },
        { id: 'p2', name: 'Parent 2', descendantCount: 0 },
        { id: 'p3', name: 'Parent 3', descendantCount: 0 },
      ];
      act(() => {
        apiRef.current!.dataSource.fetchRows();
      });

      await waitFor(() => {
        expect(getChildren(GRID_ROOT_GROUP_ID)).to.deep.equal(['p1', 'p2', 'p3']);
      });
      expect(getChildren('p1')).to.deep.equal(['c1', 'c3']);
    });

    it('should keep the loaded children and the expansion state of a moved group', async () => {
      const data = createData();
      data['["Parent 1"]'] = [child(1, 1), child(3)];
      data['["Parent 1","Child 1"]'] = [{ id: 'g1', name: 'Grandchild 1', descendantCount: 0 }];

      const { user } = render(<OrderTest data={data} />);
      await waitFor(() => {
        expect(getTree().p1).not.to.equal(undefined);
      });
      await user.click(within(getCell(0, 0)).getByRole('button'));
      await waitFor(() => {
        expect(getChildren('p1')).to.deep.equal(['c1', 'c3']);
      });
      await user.click(within(getCell(1, 0)).getByRole('button'));
      await waitFor(() => {
        expect(getChildren('c1')).to.deep.equal(['g1']);
      });

      data['["Parent 1"]'] = [child(0), child(1, 1), child(3)];
      act(() => {
        apiRef.current!.dataSource.fetchRows('p1');
      });

      await waitFor(() => {
        expect(getChildren('p1')).to.deep.equal(['c0', 'c1', 'c3']);
      });
      expect(getChildren('c1')).to.deep.equal(['g1']);
      expect((getTree().c1 as GridGroupNode).childrenExpanded).to.equal(true);
    });

    it('should order the root rows when the response starts with a row nested in another group', async () => {
      const data = createData();
      await renderWithExpandedParent(data);

      data['[]'] = [
        child(3),
        { id: 'p2', name: 'Parent 2', descendantCount: 0 },
        { id: 'p1', name: 'Parent 1', descendantCount: 2 },
        { id: 'p3', name: 'Parent 3', descendantCount: 0 },
      ];
      act(() => {
        apiRef.current!.dataSource.fetchRows();
      });

      await waitFor(() => {
        expect(getChildren(GRID_ROOT_GROUP_ID)).to.deep.equal(['p2', 'p1', 'p3']);
      });
      expect(getChildren('p1')).to.deep.equal(['c1', 'c3']);
    });

    it('should keep a row updated in the same throttle window as a root re-fetch under its parent', async () => {
      const data = createData();
      const { setProps } = await renderWithExpandedParent(data);
      setProps({ throttleRowsMs: 300 });

      act(() => {
        apiRef.current!.updateRows([{ id: 'c1', value: 1 }]);
        apiRef.current!.updateRows([{ id: 'c1', value: 2 }]);
        apiRef.current!.dataSource.fetchRows();
      });

      await waitFor(() => {
        expect(apiRef.current!.getRow('c1').value).to.equal(2);
      });
      expect(getChildren(GRID_ROOT_GROUP_ID)).to.deep.equal(['p1', 'p3']);
      expect(getChildren('p1')).to.deep.equal(['c1', 'c3']);
    });

    it('should keep the order of a root re-fetch followed by an update in the same throttle window', async () => {
      const data = createData();
      const { setProps } = await renderWithExpandedParent(data);
      setProps({ throttleRowsMs: 300 });

      data['[]'] = [
        { id: 'p1', name: 'Parent 1', descendantCount: 2 },
        { id: 'p2', name: 'Parent 2', descendantCount: 0 },
        { id: 'p3', name: 'Parent 3', descendantCount: 0 },
      ];
      await act(async () => {
        apiRef.current!.updateRows([{ id: 'c1', value: 1 }]);
        await apiRef.current!.dataSource.fetchRows();
        apiRef.current!.updateRows([{ id: 'c1', value: 2 }]);
      });

      await waitFor(() => {
        expect(apiRef.current!.getRow('c1').value).to.equal(2);
      });
      expect(getChildren(GRID_ROOT_GROUP_ID)).to.deep.equal(['p1', 'p2', 'p3']);
    });
  });

  if (SUPPORTS_ACTIVITY) {
    // https://github.com/mui/mui-x/issues/23262
    describe('Activity', () => {
      const NESTED_DATA: Record<string, any[]> = {
        '[]': [
          { id: 'g1', name: 'Group 1', descendantCount: 50 },
          { id: 'g2', name: 'Group 2', descendantCount: 50 },
        ],
        '["Group 1"]': Array.from({ length: 50 }, (_, i) => ({
          id: `g1-c${i}`,
          name: `G1 Child ${i}`,
          descendantCount: 0,
        })),
        '["Group 2"]': Array.from({ length: 50 }, (_, i) => ({
          id: `g2-c${i}`,
          name: `G2 Child ${i}`,
          descendantCount: 0,
        })),
      };

      function countSkeletonRows(api: GridApi) {
        return Object.values(api.state.rows.tree).filter((node) => node.type === 'skeletonRow')
          .length;
      }

      function TestActivity(props: { activityMode?: 'visible' | 'hidden'; rowCount?: number }) {
        const { activityMode = 'visible', rowCount } = props;
        apiRef = useGridApiRef();

        const dataSource: GridDataSource = React.useMemo(
          () => ({
            getRows: async (params: GridGetRowsParams) => {
              const rows = NESTED_DATA[JSON.stringify(params.groupKeys)] ?? [];
              const start = typeof params.start === 'number' ? params.start : 0;
              const end = typeof params.end === 'number' ? params.end + 1 : rows.length;
              return { rows: rows.slice(start, end), rowCount: rows.length };
            },
            getGroupKey: (row) => row.name,
            getChildrenCount: (row) => row.descendantCount,
          }),
          [],
        );

        return (
          <React.Activity mode={activityMode}>
            <div style={{ width: 400, height: 400 }}>
              <DataGridPro
                apiRef={apiRef}
                columns={[{ field: 'name', width: 200 }]}
                dataSource={dataSource}
                treeData
                lazyLoading
                disableVirtualization
                rowCount={rowCount}
              />
            </div>
          </React.Activity>
        );
      }

      it('should keep the loaded children, the skeleton rows and the expansion state when it becomes visible', async () => {
        const { setProps, user } = render(<TestActivity />);

        await waitFor(() => {
          expect(apiRef.current!.state.rows.tree.g1).not.to.equal(undefined);
        });

        await user.click(getCell(0, 0).querySelector('button')!);

        await waitFor(() => {
          const node = apiRef.current!.state.rows.tree.g1 as GridGroupNode;
          expect(node.childrenExpanded).to.equal(true);
          expect(node.children.length).to.be.greaterThan(0);
        });

        const childrenBefore = (apiRef.current!.state.rows.tree.g1 as GridGroupNode).children
          .length;
        const skeletonRowsBefore = countSkeletonRows(apiRef.current!);

        await act(async () => {
          setProps({ activityMode: 'hidden' });
        });
        await act(async () => {
          setProps({ activityMode: 'visible' });
        });

        const node = apiRef.current!.state.rows.tree.g1 as GridGroupNode;
        expect(node.children.length).to.equal(childrenBefore);
        expect(node.childrenExpanded).to.equal(true);
        expect(countSkeletonRows(apiRef.current!)).to.equal(skeletonRowsBefore);
      });

      it('should still apply a `rowCount` prop update when it becomes visible', async () => {
        const { setProps } = render(<TestActivity />);

        await waitFor(() => {
          expect(apiRef.current!.state.rows.tree.g1).not.to.equal(undefined);
        });

        await act(async () => {
          setProps({ rowCount: 99 });
        });

        await waitFor(() => {
          expect(apiRef.current!.state.rows.totalRowCount).to.equal(99);
        });
      });
    });
  }
});
