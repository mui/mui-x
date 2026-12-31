import * as React from 'react';
import { useMockServer } from '@mui/x-data-grid-generator';
import { act, createRenderer, waitFor, within } from '@mui/internal-test-utils';
import { actSleep, getCell, getRow } from 'test/utils/helperFn';
import type { RefObject } from '@mui/x-internals/types';
import { DataGridPro, useGridApiRef, GRID_ROOT_GROUP_ID } from '@mui/x-data-grid-pro';
import type {
  DataGridProProps,
  GridApi,
  GridDataSource,
  GridGetRowsParams,
  GridFilterItem,
  GridGetRowsResponse,
  GridDataSourceGroupNode,
  GridGroupNode,
  GridRowSelectionModel,
} from '@mui/x-data-grid-pro';
import { isJSDOM } from 'test/utils/skipIf';
import { TestCache } from '@mui/x-data-grid/internals';
import {
  gridDataSourceErrorSelector,
  gridDataSourceLoadingIdSelector,
} from '@mui/x-data-grid-pro/internals';
import { describe, it, expect, vi, onTestFinished, beforeEach } from 'vitest';

// Needs layout
describe.skipIf(isJSDOM)('<DataGridPro /> - Data source lazy loader', () => {
  const { render } = createRenderer();
  const defaultTransformGetRowsResponse = (response: GridGetRowsResponse) => response;
  const fetchRowsSpy = vi.fn();

  let transformGetRowsResponse: (response: GridGetRowsResponse) => GridGetRowsResponse;
  let apiRef: RefObject<GridApi | null>;
  let mockServer: ReturnType<typeof useMockServer>;

  const scrollEndThreshold = 60;
  const rowHeight = 50;
  const columnHeaderHeight = 50;
  const gridHeight =
    4 * rowHeight +
    columnHeaderHeight +
    // border
    2;

  // TODO: Resets strictmode calls, need to find a better fix for this, maybe an AbortController?
  function Reset() {
    React.useLayoutEffect(() => {
      fetchRowsSpy.mockClear();
    }, []);
    return null;
  }

  function TestDataSourceLazyLoader(
    props: Partial<DataGridProProps> & {
      mockServerRowCount?: number;
      onFetchRows?: typeof fetchRowsSpy;
    },
  ) {
    const { mockServerRowCount, onFetchRows, ...other } = props;
    const effectiveFetchRowsSpy = onFetchRows ?? fetchRowsSpy;
    apiRef = useGridApiRef();
    mockServer = useMockServer(
      { rowLength: mockServerRowCount ?? 100, maxColumns: 1 },
      { useCursorPagination: false, minDelay: 0, maxDelay: 0, verbose: false },
    );

    const { fetchRows } = mockServer;

    const dataSource: GridDataSource = React.useMemo(() => {
      return {
        getRows: async (params: GridGetRowsParams) => {
          const urlParams = new URLSearchParams({
            filterModel: JSON.stringify(params.filterModel),
            sortModel: JSON.stringify(params.sortModel),
            start: `${params.start}`,
            end: `${params.end}`,
          });

          const url = `https://mui.com/x/api/data-grid?${urlParams.toString()}`;
          effectiveFetchRowsSpy(url);
          const getRowsResponse = await fetchRows(url);

          const response = transformGetRowsResponse(getRowsResponse);
          return {
            rows: response.rows,
            rowCount: response.rowCount,
            pageInfo: response.pageInfo, // allow tests to exercise `hasNextPage`
          };
        },
      };
    }, [fetchRows, effectiveFetchRowsSpy]);

    if (!mockServer.isReady) {
      return null;
    }

    return (
      <div style={{ width: 300, height: gridHeight }}>
        <Reset />
        <DataGridPro
          apiRef={apiRef}
          columns={mockServer.columns}
          dataSource={dataSource}
          lazyLoading
          initialState={{ pagination: { paginationModel: { page: 0, pageSize: 10 }, rowCount: 0 } }}
          disableVirtualization
          scrollEndThreshold={scrollEndThreshold}
          rowHeight={rowHeight}
          columnHeaderHeight={columnHeaderHeight}
          {...other}
        />
      </div>
    );
  }

  beforeEach(() => {
    transformGetRowsResponse = defaultTransformGetRowsResponse;
  });

  if ('Activity' in React) {
    it.each([
      { treeData: false, settleWhileHidden: false },
      { treeData: false, settleWhileHidden: true },
      { treeData: true, settleWhileHidden: false },
      { treeData: true, settleWhileHidden: true },
    ])(
      'should resume polling when the Activity becomes visible (treeData=$treeData, settleWhileHidden=$settleWhileHidden)',
      async ({ treeData, settleWhileHidden }) => {
        const { promise, resolve } = Promise.withResolvers<GridGetRowsResponse>();
        const response = { rows: [{ id: 1, name: 'One', childrenCount: 0 }], rowCount: 1 };
        const getRows = vi.fn().mockReturnValueOnce(promise).mockResolvedValue(response);
        const dataSource: GridDataSource = {
          getRows,
          getGroupKey: (row) => row.name,
          getChildrenCount: (row) => row.childrenCount,
        };

        function Test({ mode = 'visible' }: { mode?: 'visible' | 'hidden' }) {
          apiRef = useGridApiRef();
          return (
            <React.Activity mode={mode}>
              <div style={{ width: 300, height: gridHeight }}>
                <DataGridPro
                  apiRef={apiRef}
                  columns={[{ field: 'name' }]}
                  dataSource={dataSource}
                  dataSourceCache={null}
                  dataSourceRevalidateMs={10}
                  lazyLoading
                  treeData={treeData}
                />
              </div>
            </React.Activity>
          );
        }

        const { setProps } = render(<Test />);
        await waitFor(() => expect(getRows).toHaveBeenCalledTimes(1));

        if (!settleWhileHidden) {
          await act(async () => resolve(response));
        }
        await waitFor(() =>
          expect(getRows.mock.calls.length).to.be.above(settleWhileHidden ? 0 : 1),
        );

        await act(async () => setProps({ mode: 'hidden' }));
        await act(async () => resolve(response));
        await waitFor(() => expect(apiRef.current?.getRowsCount()).to.equal(1));
        // Allow any already queued lazy-loading debounce to finish before checking the pause.
        await actSleep(30);
        const callCountWhileHidden = getRows.mock.calls.length;
        await actSleep(30);
        expect(getRows.mock.calls.length).to.equal(callCountWhileHidden);

        await act(async () => setProps({ mode: 'visible' }));
        await waitFor(() => expect(getRows.mock.calls.length).to.be.above(callCountWhileHidden));
      },
    );

    it.each([{ treeData: false }, { treeData: true }])(
      'should run a queued sort fetch when the Activity is hidden (treeData=$treeData)',
      async ({ treeData }) => {
        const getRows = vi.fn().mockResolvedValue({
          rows: [{ id: 1, name: 'One', childrenCount: 0 }],
          rowCount: 1,
        });
        const dataSource: GridDataSource = {
          getRows,
          getGroupKey: (row) => row.name,
          getChildrenCount: (row) => row.childrenCount,
        };

        function Test({ mode = 'visible' }: { mode?: 'visible' | 'hidden' }) {
          apiRef = useGridApiRef();
          return (
            <React.Activity mode={mode}>
              <div style={{ width: 300, height: gridHeight }}>
                <DataGridPro
                  apiRef={apiRef}
                  columns={[{ field: 'name' }]}
                  dataSource={dataSource}
                  lazyLoading
                  treeData={treeData}
                />
              </div>
            </React.Activity>
          );
        }

        const { setProps } = render(<Test />);
        await waitFor(() => expect(apiRef.current?.getRow(1)?.id).to.equal(1));
        const callCountBeforeSort = getRows.mock.calls.length;

        // Queue the sort fetch and hide the grid before the fetch runs.
        await act(async () => {
          apiRef.current!.setSortModel([{ field: 'name', sort: 'desc' }]);
          setProps({ mode: 'hidden' });
        });
        await waitFor(() => expect(getRows.mock.calls.length).to.be.above(callCountBeforeSort));
        expect(getRows.mock.lastCall![0].sortModel).to.deep.equal([
          { field: 'name', sort: 'desc' },
        ]);
      },
    );

    it('should run a queued nested viewport fetch when the Activity is hidden', async () => {
      const rows = Array.from({ length: 30 }, (_, i) => ({
        id: i,
        name: `Row ${i}`,
        childrenCount: 0,
      }));
      const getRows = vi.fn(async (params: GridGetRowsParams) => ({
        rows: rows.slice(params.start as number, (params.end as number) + 1),
        rowCount: rows.length,
      }));
      const dataSource: GridDataSource = {
        getRows,
        getGroupKey: (row) => row.name,
        getChildrenCount: (row) => row.childrenCount,
      };

      function Test({ mode = 'visible' }: { mode?: 'visible' | 'hidden' }) {
        apiRef = useGridApiRef();
        return (
          <React.Activity mode={mode}>
            <div style={{ width: 300, height: gridHeight }}>
              <DataGridPro
                apiRef={apiRef}
                columns={[{ field: 'name' }]}
                dataSource={dataSource}
                dataSourceCache={null}
                lazyLoading
                lazyLoadingRequestThrottleMs={0}
                treeData
                initialState={{
                  pagination: { paginationModel: { page: 0, pageSize: 10 }, rowCount: 0 },
                }}
              />
            </div>
          </React.Activity>
        );
      }

      const { setProps } = render(<Test />);
      await waitFor(() => expect(apiRef.current!.getRow(0)).not.to.equal(null));
      const callCountBeforeScroll = getRows.mock.calls.length;

      vi.useFakeTimers();
      onTestFinished(() => {
        vi.useRealTimers();
      });
      // Queue the debounced fetch of the next chunk, then hide the grid before it runs.
      act(() => {
        apiRef.current!.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 12,
          lastRowIndex: 18,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
        vi.advanceTimersByTime(0);
      });
      expect(getRows.mock.calls.length).to.equal(callCountBeforeScroll);
      act(() => {
        setProps({ mode: 'hidden' });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });

      expect(
        getRows.mock.calls.slice(callCountBeforeScroll).map(([params]) => params.start),
      ).to.include(10);
    });
  }

  it('should load the first page initially', async () => {
    render(<TestDataSourceLazyLoader />);
    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });
  });

  it('should re-fetch the data once if multiple models have changed', async () => {
    const { setProps } = render(<TestDataSourceLazyLoader />);
    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });

    setProps({
      sortModel: [{ field: 'id', sort: 'asc' }],
      filterModel: { items: [{ field: 'id', value: 'abc', operator: 'doesNotContain' }] },
    });

    await waitFor(() => {
      expect(fetchRowsSpy.mock.calls.length).to.equal(2);
    });
  });

  describe('incomplete filter items', () => {
    const upsertFilterItem = async (item: GridFilterItem) => {
      await act(async () => {
        apiRef.current!.upsertFilterItem(item);
      });
    };

    // See https://github.com/mui/mui-x/issues/23243
    it('should not send a filter item without a value to the data source', async () => {
      render(<TestDataSourceLazyLoader dataSourceCache={null} />);
      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(1);
      });

      await upsertFilterItem({ id: 1, field: 'id', operator: 'contains', value: '1' });
      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(2);
      });

      await upsertFilterItem({ id: 1, field: 'id', operator: 'contains' });

      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(3);
      });
      const url = new URL(fetchRowsSpy.mock.lastCall?.[0]);
      expect(JSON.parse(url.searchParams.get('filterModel')!).items).to.deep.equal([]);
    });

    it('should not re-fetch when the change only adds an incomplete item', async () => {
      render(<TestDataSourceLazyLoader dataSourceCache={null} />);
      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(1);
      });

      await upsertFilterItem({ id: 1, field: 'id', operator: 'contains' });
      await actSleep(50);

      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });
  });

  it('should keep the selection state on scroll', async () => {
    let rowSelectionModel: GridRowSelectionModel = {
      type: 'include',
      ids: new Set(),
    };

    function TestCase() {
      const handleSelectionChange: DataGridProProps['onRowSelectionModelChange'] = (newModel) => {
        rowSelectionModel = newModel;
      };

      return (
        <TestDataSourceLazyLoader
          onRowSelectionModelChange={handleSelectionChange}
          disableVirtualization={false}
        />
      );
    }

    render(<TestCase />);
    // wait until the rows are rendered
    await waitFor(() => expect(getRow(0)).not.to.be.undefined);

    expect(Array.from(rowSelectionModel.ids).length).to.equal(0);
    await act(async () => apiRef.current?.selectRow(getCell(1, 0).textContent!));
    expect(Array.from(rowSelectionModel.ids).length).to.equal(1);

    // arbitrary number to make sure that the bottom of the grid window is reached.
    await act(async () => apiRef.current?.scroll({ top: 12345 }));

    // wait until the row is not in the render context anymore
    await waitFor(() => expect(() => getRow(1)).to.throw());

    // selection is kept
    expect(Array.from(rowSelectionModel.ids).length).to.equal(1);
  });

  describe('Viewport loading', () => {
    it('should render skeleton rows if rowCount is bigger than the number of rows', async () => {
      render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // The 11th row should be a skeleton
      expect(getRow(10).dataset.id).to.equal('auto-generated-skeleton-row-root-10');
    });

    it('should make a new data source request once the skeleton rows are in the render context', async () => {
      render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // reset the spy call count
      fetchRowsSpy.mockClear();

      await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 10 }));

      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(1);
      });
    });

    it('should reset the scroll position when sorting is applied', async () => {
      render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      const initialSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      expect(initialSearchParams.get('end')).to.equal('9');

      await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 10 }));

      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(2);
      });

      const beforeSortSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      expect(beforeSortSearchParams.get('end')).not.to.equal('9');

      await act(async () => apiRef.current?.sortColumn(mockServer.columns[0].field, 'asc'));

      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(3);
      });

      const afterSortSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      expect(afterSortSearchParams.get('end')).to.equal('9');
    });

    it('should reset the scroll position when filter is applied', async () => {
      render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 10 }));

      // wait until the rows are rendered
      await waitFor(() => expect(fetchRowsSpy.mock.calls.length).to.equal(2));

      const beforeFilteringSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      // first row is not the first page anymore
      expect(beforeFilteringSearchParams.get('start')).to.equal('10');

      await act(async () => {
        apiRef.current?.setFilterModel({
          items: [
            {
              field: mockServer.columns[0].field,
              value: '0',
              operator: 'contains',
            },
          ],
        });
      });

      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(3);
      });

      const afterFilteringSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      // first row is the start of the first page
      expect(afterFilteringSearchParams.get('start')).to.equal('0');
    });

    it('should not refetch already fetched rows on scroll-back when cache entry is still valid', async () => {
      render(<TestDataSourceLazyLoader mockServerRowCount={20} disableVirtualization={false} />);
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      vi.useFakeTimers();
      fetchRowsSpy.mockClear();

      await act(async () => {
        apiRef.current?.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 1,
          lastRowIndex: 5,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
        await vi.advanceTimersByTimeAsync(700);
      });

      expect(fetchRowsSpy.mock.calls.length).to.equal(0);
      vi.useRealTimers();
    });

    it('should not refetch during polling when cache entry is still valid', async () => {
      const localFetchRowsSpy = vi.fn();
      render(
        <TestDataSourceLazyLoader
          mockServerRowCount={20}
          disableVirtualization={false}
          dataSourceRevalidateMs={1}
          onFetchRows={localFetchRowsSpy}
        />,
      );
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      vi.useFakeTimers();
      localFetchRowsSpy.mockClear();

      await act(async () => {
        apiRef.current?.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 0,
          lastRowIndex: 3,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
        await vi.advanceTimersByTimeAsync(50);
      });

      expect(localFetchRowsSpy.mock.calls.length).to.equal(0);
      vi.useRealTimers();
    });

    it('should keep a row deleted with `updateRows()` when scrolling back to a cached range', async () => {
      render(<TestDataSourceLazyLoader mockServerRowCount={20} lazyLoadingRequestThrottleMs={0} />);
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      const rowId = apiRef.current!.getRowIdFromRowIndex(3);

      vi.useFakeTimers();
      onTestFinished(() => {
        vi.useRealTimers();
      });
      fetchRowsSpy.mockClear();

      act(() => {
        apiRef.current!.updateRows([{ id: rowId, _action: 'delete' }]);
      });
      await act(async () => {
        apiRef.current!.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 1,
          lastRowIndex: 5,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
        await vi.advanceTimersByTimeAsync(50);
      });

      expect(apiRef.current!.getRow(rowId)).to.equal(null);
      expect(fetchRowsSpy.mock.calls.length).to.equal(0);
    });

    it('should keep a row updated with `updateRows()` when the cached range spans several chunks', async () => {
      render(<TestDataSourceLazyLoader mockServerRowCount={30} lazyLoadingRequestThrottleMs={0} />);
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      act(() => {
        apiRef.current!.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 10,
          lastRowIndex: 14,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
      });
      await waitFor(() =>
        expect(apiRef.current!.getRowNode(apiRef.current!.getRowIdFromRowIndex(19))?.type).to.equal(
          'leaf',
        ),
      );
      const rowId = apiRef.current!.getRowIdFromRowIndex(5);

      vi.useFakeTimers();
      onTestFinished(() => {
        vi.useRealTimers();
      });
      fetchRowsSpy.mockClear();

      act(() => {
        apiRef.current!.updateRows([{ id: rowId, extra: 'updated' }]);
      });
      // The range is adjusted to rows 0 to 19, cached as two chunks of 10 rows
      await act(async () => {
        apiRef.current!.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 5,
          lastRowIndex: 14,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
        await vi.advanceTimersByTimeAsync(50);
      });

      expect(apiRef.current!.getRow(rowId)).to.have.property('extra', 'updated');
      expect(fetchRowsSpy.mock.calls.length).to.equal(0);
    });

    [
      { label: 'some rows', deletedRowCount: 5 },
      { label: 'all the rows', deletedRowCount: 10 },
    ].forEach(({ label, deletedRowCount }) => {
      it(`should not restore ${label} of a cached page after deleting them with \`updateRows()\``, async () => {
        let serverRows = Array.from({ length: 30 }, (_, id) => ({ id, name: `Row ${id}` }));
        const getRows = vi.fn(async ({ start, end }: GridGetRowsParams) => ({
          rows: serverRows.slice(Number(start), end + 1),
          rowCount: serverRows.length,
        }));
        render(
          <TestDataSourceLazyLoader
            columns={[{ field: 'name' }]}
            dataSource={{ getRows }}
            disableVirtualization={false}
            lazyLoadingRequestThrottleMs={0}
          />,
        );
        await waitFor(() => expect(apiRef.current?.getRow(9)?.id).to.equal(9));
        getRows.mockClear();

        const deletedRows = serverRows.slice(0, deletedRowCount);
        serverRows = serverRows.slice(deletedRowCount);
        act(() => {
          apiRef.current!.updateRows(deletedRows.map(({ id }) => ({ id, _action: 'delete' })));
        });
        act(() => {
          apiRef.current!.publishEvent('renderedRowsIntervalChange', {
            firstRowIndex: 3,
            lastRowIndex: 8,
            firstColumnIndex: 0,
            lastColumnIndex: 0,
          });
        });

        const lastRowId = deletedRowCount + 9;
        await waitFor(() => expect(apiRef.current!.getRow(lastRowId)?.id).to.equal(lastRowId));
        expect(apiRef.current!.getRow(0)).to.equal(null);
        expect(getRows.mock.calls.length).to.equal(1);
      });
    });

    it('should use the cache for a last page with fewer rows than `rowCount`', async () => {
      const rows = Array.from({ length: 25 }, (_, id) => ({ id, name: `Row ${id}` }));
      const getRows = vi.fn(async ({ start, end }: GridGetRowsParams) => ({
        rows: rows.slice(Number(start), end + 1),
        rowCount: 30,
      }));
      render(
        <TestDataSourceLazyLoader
          columns={[{ field: 'name' }]}
          dataSource={{ getRows }}
          disableVirtualization={false}
          lazyLoadingRequestThrottleMs={0}
        />,
      );
      await waitFor(() => expect(apiRef.current?.getRow(9)?.id).to.equal(9));

      const renderRows = (firstRowIndex: number, lastRowIndex: number) =>
        act(async () => {
          apiRef.current!.publishEvent('renderedRowsIntervalChange', {
            firstRowIndex,
            lastRowIndex,
            firstColumnIndex: 0,
            lastColumnIndex: 0,
          });
        });
      await renderRows(22, 28);
      await waitFor(() => expect(apiRef.current!.getRow(24)?.id).to.equal(24));
      getRows.mockClear();

      await renderRows(21, 29);
      expect(getRows.mock.calls.length).to.equal(0);
    });

    it('should not send a queued revalidation after unmount', async () => {
      const getRows = vi.fn().mockResolvedValue({ rows: [{ id: 1, name: 'One' }], rowCount: 1 });
      const { setProps, unmount } = render(
        <TestDataSourceLazyLoader
          columns={[{ field: 'name' }]}
          dataSource={{ getRows }}
          lazyLoadingRequestThrottleMs={0}
        />,
      );
      await waitFor(() => expect(apiRef.current?.getRow(1)?.id).to.equal(1));

      vi.useFakeTimers();
      setProps({ dataSourceCache: null, dataSourceRevalidateMs: 10 });
      // Queue the debounced revalidation fetch, then unmount before it runs.
      act(() => {
        apiRef.current!.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 0,
          lastRowIndex: 2,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
        vi.advanceTimersByTime(0);
      });
      const callCountBeforeUnmount = getRows.mock.calls.length;
      unmount();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(getRows.mock.calls.length).to.equal(callCountBeforeUnmount);
      vi.useRealTimers();
    });

    it('should use the current viewport range when fetchRows is called via the API without params', async () => {
      render(<TestDataSourceLazyLoader dataSourceCache={null} disableVirtualization={false} />);
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // Scroll far enough so the viewport start is past the first page boundary
      // (adjustRowParams aligns to pageSize=10, so firstRowIndex must be >= 10)
      await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 30 }));

      // Wait for the scroll-triggered fetches to complete
      await waitFor(() => {
        const lastUrl = fetchRowsSpy.mock.lastCall?.[0];
        if (!lastUrl) {
          return;
        }
        const params = new URL(lastUrl).searchParams;
        expect(Number(params.get('start'))).to.be.greaterThan(0);
      });

      fetchRowsSpy.mockClear();

      // Call fetchRows without explicit params
      await act(() => {
        apiRef.current?.dataSource.fetchRows();
      });

      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(1);
      });

      // The request should use viewport-based start, not the default page 0
      const searchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      const start = Number(searchParams.get('start'));
      expect(start).to.be.greaterThan(0);
    });

    it('should periodically revalidate the current range when dataSourceRevalidateMs is set', async () => {
      const localFetchRowsSpy = vi.fn();
      render(
        <TestDataSourceLazyLoader
          mockServerRowCount={20}
          disableVirtualization={false}
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={localFetchRowsSpy}
        />,
      );
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 10 }));
      await waitFor(() => expect(getRow(19)).not.to.be.undefined);

      localFetchRowsSpy.mockClear();

      await waitFor(() => {
        expect(localFetchRowsSpy.mock.calls.length).to.be.greaterThan(1);
      });
    });

    it('should stop polling the lazy loaded range when lazyLoading turns off', async () => {
      const localFetchRowsSpy = vi.fn();
      const { setProps } = render(
        <TestDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={10}
          lazyLoadingRequestThrottleMs={0}
          onFetchRows={localFetchRowsSpy}
        />,
      );
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      await actSleep(50);

      const getRangeCallCount = () =>
        localFetchRowsSpy.mock.calls.filter(
          ([url]) => new URL(url).searchParams.get('start') === '20',
        ).length;

      await act(async () => {
        apiRef.current?.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 20,
          lastRowIndex: 26,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
      });
      await waitFor(() => expect(getRangeCallCount()).to.be.above(2));

      setProps({ lazyLoading: false });
      // Let a revalidation queued before the switch run.
      await actSleep(50);
      const callCountAfterSwitch = getRangeCallCount();
      await actSleep(100);
      expect(getRangeCallCount()).to.equal(callCountAfterSwitch);
    });

    it('should remove rows dropped by the server on revalidation', async () => {
      let dropRows = false;
      transformGetRowsResponse = (response: GridGetRowsResponse) => {
        if (!dropRows) {
          return response;
        }
        return {
          rows: response.rows.slice(0, Math.max(response.rows.length - 1, 0)),
          rowCount: (response.rowCount ?? 0) - 1,
        };
      };
      render(
        <TestDataSourceLazyLoader
          mockServerRowCount={12}
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={vi.fn()}
        />,
      );
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      dropRows = true;

      await waitFor(() => {
        expect(
          apiRef.current!.getRowNode<GridGroupNode>(GRID_ROOT_GROUP_ID)!.children.length,
        ).to.equal(11);
      });
    });

    it('should remove fields dropped by the server on revalidation', async () => {
      let dropField = false;
      transformGetRowsResponse = (response: GridGetRowsResponse) => ({
        ...response,
        rows: dropField ? response.rows : response.rows.map((row) => ({ ...row, extra: 'x' })),
      });
      render(
        <TestDataSourceLazyLoader
          mockServerRowCount={12}
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={vi.fn()}
        />,
      );
      const getLoadedRows = () => Array.from(apiRef.current!.getRowModels().values());
      await waitFor(() => expect(getLoadedRows()[0]).to.have.property('extra', 'x'));
      dropField = true;

      await waitFor(() => {
        expect(getLoadedRows().some((row) => 'extra' in row)).to.equal(false);
      });
    });
  });

  describe('Nested viewport loading', () => {
    type TreeRow = {
      id: string;
      name: string;
      value: number;
      childrenCount: number;
    };

    const treeRows: Record<string, Omit<TreeRow, 'value'>[]> = {
      '[]': [
        { id: 'A', name: 'A', childrenCount: 2 },
        { id: 'B', name: 'B', childrenCount: 0 },
        { id: 'C', name: 'C', childrenCount: 0 },
        { id: 'D', name: 'D', childrenCount: 0 },
        { id: 'E', name: 'E', childrenCount: 0 },
        { id: 'F', name: 'F', childrenCount: 0 },
        { id: 'G', name: 'G', childrenCount: 0 },
        { id: 'H', name: 'H', childrenCount: 0 },
        { id: 'I', name: 'I', childrenCount: 0 },
        { id: 'J', name: 'J', childrenCount: 0 },
        { id: 'K', name: 'K', childrenCount: 2 },
        { id: 'L', name: 'L', childrenCount: 0 },
      ],
      '["A"]': [
        { id: 'A-0', name: 'A-0', childrenCount: 0 },
        { id: 'A-1', name: 'A-1', childrenCount: 0 },
      ],
      '["K"]': [
        { id: 'K-0', name: 'K-0', childrenCount: 0 },
        { id: 'K-1', name: 'K-1', childrenCount: 0 },
      ],
    };

    function TestNestedDataSourceLazyLoader(
      props: Partial<DataGridProProps> & {
        onFetchRows: (params: GridGetRowsParams) => void;
        transformRows?: (
          rows: TreeRow[],
          params: GridGetRowsParams,
          requestCount: number,
        ) => TreeRow[];
      },
    ) {
      const { onFetchRows, transformRows = (rows) => rows, ...other } = props;
      const requestCountRef = React.useRef(0);
      apiRef = useGridApiRef();

      const dataSource: GridDataSource = React.useMemo(
        () => ({
          getRows: async (params: GridGetRowsParams) => {
            requestCountRef.current += 1;
            onFetchRows(params);

            const groupKeys = params.groupKeys ?? [];
            const allRows = (treeRows[JSON.stringify(groupKeys)] ?? []).map((row) => ({
              ...row,
              value: requestCountRef.current,
            }));
            const start = typeof params.start === 'number' ? params.start : 0;
            const end = typeof params.end === 'number' ? params.end : allRows.length - 1;
            const rows = transformRows(allRows, params, requestCountRef.current);

            return {
              rows: rows.slice(start, end + 1),
              rowCount: rows.length,
            };
          },
          getGroupKey: (row) => row.name,
          getChildrenCount: (row) => row.childrenCount,
        }),
        [onFetchRows, transformRows],
      );

      return (
        <div style={{ width: 300, height: gridHeight }}>
          <DataGridPro
            apiRef={apiRef}
            columns={[
              { field: 'name', width: 160 },
              { field: 'value', width: 120 },
            ]}
            dataSource={dataSource}
            lazyLoading
            treeData
            initialState={{
              pagination: { paginationModel: { page: 0, pageSize: 10 }, rowCount: 0 },
            }}
            rowHeight={rowHeight}
            columnHeaderHeight={columnHeaderHeight}
            disableVirtualization={false}
            {...other}
          />
        </div>
      );
    }

    it('should keep loaded root rows at their real index after a scroll jump', async () => {
      const ROOT_ROW_COUNT = 100;
      const rootRows = Array.from({ length: ROOT_ROW_COUNT }, (_, index) => ({
        id: `row-${index}`,
        name: `Row ${index}`,
        childrenCount: 0,
      }));

      function TestGapCase() {
        apiRef = useGridApiRef();
        const dataSource: GridDataSource = React.useMemo(
          () => ({
            getRows: async (params: GridGetRowsParams) => {
              if ((params.groupKeys ?? []).length > 0) {
                return { rows: [], rowCount: 0 };
              }
              const start = typeof params.start === 'number' ? params.start : 0;
              const end = typeof params.end === 'number' ? params.end : rootRows.length - 1;
              return { rows: rootRows.slice(start, end + 1), rowCount: rootRows.length };
            },
            getGroupKey: (row) => row.name,
            getChildrenCount: (row) => row.childrenCount,
          }),
          [],
        );

        return (
          <div style={{ width: 300, height: gridHeight }}>
            <DataGridPro
              apiRef={apiRef}
              columns={[{ field: 'name', width: 200 }]}
              dataSource={dataSource}
              dataSourceCache={null}
              lazyLoading
              treeData
              initialState={{
                pagination: { paginationModel: { page: 0, pageSize: 10 }, rowCount: 0 },
              }}
              rowHeight={rowHeight}
              columnHeaderHeight={columnHeaderHeight}
              disableVirtualization={false}
            />
          </div>
        );
      }

      render(<TestGapCase />);

      // The first page of root rows loads at the top.
      await waitFor(() => expect(apiRef.current!.getRow('row-0')).not.to.equal(null));

      const getRootChildren = () =>
        (apiRef.current!.state.rows.tree[GRID_ROOT_GROUP_ID] as GridGroupNode).children;

      // Jump straight to the middle, skipping the rows in between so they stay skeletons.
      await act(async () => {
        apiRef.current?.scroll({ top: 50 * rowHeight });
      });

      // The row scrolled into view gets fetched.
      await waitFor(() => expect(apiRef.current!.getRow('row-50')).not.to.equal(null));

      const rootChildren = getRootChildren();
      // The loaded row must stay at index 50, with the unfetched range above it still skeletons.
      expect(rootChildren.length).to.equal(ROOT_ROW_COUNT);
      expect(rootChildren.indexOf('row-50')).to.equal(50);
      expect(rootChildren[50]).to.equal('row-50');
    });

    it('should not re-apply stale expansion from before a sort to a later manual expansion', async () => {
      // Three levels: G1 → G1a → G1a-leaf, plus leaf siblings to fill the viewport.
      const deepTreeRows: Record<string, { id: string; name: string; childrenCount: number }[]> = {
        '[]': [
          { id: 'G1', name: 'G1', childrenCount: 1 },
          { id: 'S1', name: 'S1', childrenCount: 0 },
          { id: 'S2', name: 'S2', childrenCount: 0 },
        ],
        '["G1"]': [{ id: 'G1a', name: 'G1a', childrenCount: 1 }],
        '["G1","G1a"]': [{ id: 'G1a-leaf', name: 'G1a-leaf', childrenCount: 0 }],
      };

      function TestDeepNestedLazy() {
        apiRef = useGridApiRef();
        const dataSource: GridDataSource = React.useMemo(
          () => ({
            getRows: async (params: GridGetRowsParams) => {
              const rows = deepTreeRows[JSON.stringify(params.groupKeys ?? [])] ?? [];
              const start = typeof params.start === 'number' ? params.start : 0;
              const end = typeof params.end === 'number' ? params.end : rows.length - 1;
              return { rows: rows.slice(start, end + 1), rowCount: rows.length };
            },
            getGroupKey: (row) => row.name,
            getChildrenCount: (row) => row.childrenCount,
          }),
          [],
        );

        return (
          <div style={{ width: 300, height: gridHeight }}>
            <DataGridPro
              apiRef={apiRef}
              columns={[{ field: 'name', width: 200 }]}
              dataSource={dataSource}
              dataSourceCache={null}
              lazyLoading
              treeData
              initialState={{
                pagination: { paginationModel: { page: 0, pageSize: 10 }, rowCount: 0 },
              }}
              rowHeight={rowHeight}
              columnHeaderHeight={columnHeaderHeight}
              disableVirtualization={false}
            />
          </div>
        );
      }

      render(<TestDeepNestedLazy />);
      await waitFor(() => expect(apiRef.current!.getRow('G1')).not.to.equal(null));

      // Expand the full chain so G1a is expanded before the sort snapshot is taken.
      await act(async () => apiRef.current?.setRowChildrenExpansion('G1', true));
      await waitFor(() => expect(apiRef.current!.getRow('G1a')).not.to.equal(null));
      await act(async () => apiRef.current?.setRowChildrenExpansion('G1a', true));
      await waitFor(() => expect(apiRef.current!.getRow('G1a-leaf')).not.to.equal(null));

      // Sort: the tree is reset and the prior expansion is restored from the snapshot.
      await act(async () => apiRef.current?.sortColumn('name', 'asc'));
      await waitFor(() => expect(apiRef.current!.getRow('G1a-leaf')).not.to.equal(null));

      // Manually collapse, then re-expand G1.
      await act(async () => apiRef.current?.setRowChildrenExpansion('G1', false));
      await waitFor(() => expect(apiRef.current!.getRow('G1a')).to.equal(null));
      await act(async () => apiRef.current?.setRowChildrenExpansion('G1', true));
      await waitFor(() => expect(apiRef.current!.getRow('G1a')).not.to.equal(null));

      // The manual re-expansion must use the configured defaults (collapsed), not the
      // pre-sort snapshot that had `G1a` expanded.
      expect(apiRef.current!.getRowNode<GridGroupNode>('G1a')!.childrenExpanded).to.equal(false);
      expect(apiRef.current!.getRow('G1a-leaf')).to.equal(null);
    });

    it('should periodically revalidate root rows when dataSourceRevalidateMs is set', async () => {
      const localFetchRowsSpy = vi.fn();
      render(
        <TestNestedDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={localFetchRowsSpy}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      localFetchRowsSpy.mockClear();

      await waitFor(() => {
        expect(localFetchRowsSpy.mock.calls.length).to.be.greaterThan(1);
      });
      const rootRequest = localFetchRowsSpy.mock.calls.find((call) => {
        const params = call[0] as GridGetRowsParams;
        return params.groupKeys?.length === 0;
      })?.[0] as GridGetRowsParams | undefined;
      expect(rootRequest).not.to.equal(undefined);
      expect(rootRequest?.start).to.equal(0);
      expect(rootRequest?.end).to.equal(9);
    });

    // Context: https://github.com/mui/mui-x/issues/22730
    describe('row selection', () => {
      it('should keep a selected parent selected when its children load', async () => {
        render(<TestNestedDataSourceLazyLoader dataSourceCache={null} onFetchRows={vi.fn()} />);
        await waitFor(() => expect(getRow(0)).not.to.be.undefined);

        // Select the collapsed parent row A. Its children are skeleton rows.
        await act(async () => apiRef.current?.selectRow('A', true, true));
        expect(apiRef.current!.state.rowSelection.ids.has('A')).to.equal(true);

        // Expand A so that its children load.
        await act(async () => apiRef.current?.setRowChildrenExpansion('A', true));
        await waitFor(() => expect(apiRef.current!.getRow('A-1')).not.to.equal(null));

        // The parent must stay selected. The loaded children inherit the selection.
        await waitFor(() => {
          expect(apiRef.current!.state.rowSelection.ids.has('A')).to.equal(true);
        });
        expect(apiRef.current!.state.rowSelection.ids.has('A-0')).to.equal(true);
        expect(apiRef.current!.state.rowSelection.ids.has('A-1')).to.equal(true);
      });

      it('should not add skeleton rows to the selection model when selecting a collapsed parent', async () => {
        render(<TestNestedDataSourceLazyLoader dataSourceCache={null} onFetchRows={vi.fn()} />);
        await waitFor(() => expect(getRow(0)).not.to.be.undefined);

        await act(async () => apiRef.current?.selectRow('A', true, true));

        const selectionModel = apiRef.current!.state.rowSelection;
        expect(selectionModel.type).to.equal('include');
        expect(Array.from(selectionModel.ids)).to.deep.equal(['A']);
      });

      it('should keep a selected parent selected when children load with propagation disabled', async () => {
        render(
          <TestNestedDataSourceLazyLoader
            dataSourceCache={null}
            onFetchRows={vi.fn()}
            rowSelectionPropagation={{ parents: false, descendants: false }}
          />,
        );
        await waitFor(() => expect(getRow(0)).not.to.be.undefined);

        await act(async () => apiRef.current?.selectRow('A', true, true));
        await act(async () => apiRef.current?.setRowChildrenExpansion('A', true));
        await waitFor(() => expect(apiRef.current!.getRow('A-1')).not.to.equal(null));

        await waitFor(() => {
          expect(apiRef.current!.state.rowSelection.ids.has('A')).to.equal(true);
        });
        // Without descendants propagation the children stay unselected.
        expect(apiRef.current!.state.rowSelection.ids.has('A-0')).to.equal(false);
      });

      it('should keep an exclude select-all model when rows load', async () => {
        render(
          <TestNestedDataSourceLazyLoader
            dataSourceCache={null}
            onFetchRows={vi.fn()}
            checkboxSelection
            rowSelectionPropagation={{ parents: true, descendants: true }}
          />,
        );
        await waitFor(() => expect(getRow(0)).not.to.be.undefined);

        // Select all rows: an `exclude` model with no excluded ids.
        await act(async () =>
          apiRef.current?.setRowSelectionModel({ type: 'exclude', ids: new Set() }),
        );

        // Expand A so that its children load, which triggers a rows update.
        await act(async () => apiRef.current?.setRowChildrenExpansion('A', true));
        await waitFor(() => expect(apiRef.current!.getRow('A-1')).not.to.equal(null));

        // The model must stay `exclude`, so rows that load later count as selected.
        // Rewriting it into an `include` model of the loaded rows would drop them.
        const selectionModel = apiRef.current!.state.rowSelection;
        expect(selectionModel.type).to.equal('exclude');
        expect(selectionModel.ids.size).to.equal(0);
        expect(apiRef.current!.isRowSelected('A-0')).to.equal(true);
      });

      it('should propagate a derived parent selection to siblings that load later', async () => {
        // Documents intended behavior: skeleton siblings are neutral for the parent
        // derivation. Selecting the only loaded child of a partially loaded group derives
        // the parent as selected, and the siblings inherit that selection on arrival.
        let releaseSiblings!: () => void;
        const siblingsGate = new Promise<void>((resolve) => {
          releaseSiblings = resolve;
        });
        let childRequestCount = 0;

        function TestPartialGroup() {
          apiRef = useGridApiRef();
          const dataSource: GridDataSource = React.useMemo(
            () => ({
              getRows: async (params: GridGetRowsParams) => {
                const groupKeys = params.groupKeys ?? [];
                if (groupKeys.length === 0) {
                  return { rows: treeRows['[]'], rowCount: treeRows['[]'].length };
                }
                childRequestCount += 1;
                if (childRequestCount === 1) {
                  // Deliver only the first child. The second child stays a skeleton row.
                  return { rows: treeRows['["A"]'].slice(0, 1), rowCount: 2 };
                }
                await siblingsGate;
                return { rows: treeRows['["A"]'], rowCount: 2 };
              },
              getGroupKey: (row) => row.name,
              getChildrenCount: (row) => row.childrenCount,
            }),
            [],
          );

          return (
            <div style={{ width: 300, height: gridHeight }}>
              <DataGridPro
                apiRef={apiRef}
                columns={[{ field: 'name', width: 160 }]}
                dataSource={dataSource}
                dataSourceCache={null}
                lazyLoading
                treeData
                checkboxSelection
                rowSelectionPropagation={{ parents: true, descendants: true }}
                initialState={{
                  pagination: { paginationModel: { page: 0, pageSize: 10 }, rowCount: 0 },
                }}
                rowHeight={rowHeight}
                columnHeaderHeight={columnHeaderHeight}
                disableVirtualization={false}
              />
            </div>
          );
        }

        render(<TestPartialGroup />);
        await waitFor(() => expect(apiRef.current!.getRow('A')).not.to.equal(null));

        await act(async () => apiRef.current?.setRowChildrenExpansion('A', true));
        await waitFor(() => expect(apiRef.current!.getRow('A-0')).not.to.equal(null));

        // Select the only loaded child while its sibling is still a skeleton row.
        await act(async () => apiRef.current?.selectRow('A-0', true, false));

        // The skeleton sibling is neutral, so the parent derives as selected.
        await waitFor(() => expect(apiRef.current!.isRowSelected('A')).to.equal(true));

        releaseSiblings();
        await waitFor(() => expect(apiRef.current!.getRow('A-1')).not.to.equal(null));

        // The late sibling inherits the selection from the derived-selected parent.
        await waitFor(() => expect(apiRef.current!.isRowSelected('A-1')).to.equal(true));
      });
    });

    it('should lazy load children for default-expanded tree data groups', async () => {
      const localFetchRowsSpy = vi.fn();
      render(
        <TestNestedDataSourceLazyLoader
          defaultGroupingExpansionDepth={1}
          onFetchRows={localFetchRowsSpy}
        />,
      );

      await waitFor(() => {
        expect(apiRef.current!.getRow('A-0')).not.to.equal(null);
      });

      const parentNode = apiRef.current!.getRowNode<GridGroupNode>('A')!;
      expect(parentNode.childrenExpanded).to.equal(true);

      const nestedRequest = localFetchRowsSpy.mock.calls.find((call) => {
        const params = call[0] as GridGetRowsParams;
        return JSON.stringify(params.groupKeys) === JSON.stringify(['A']);
      })?.[0] as GridGetRowsParams | undefined;
      expect(nestedRequest).not.to.equal(undefined);
    });

    it('should apply default expansion to tree data groups loaded while scrolling', async () => {
      const localFetchRowsSpy = vi.fn();
      render(
        <TestNestedDataSourceLazyLoader
          defaultGroupingExpansionDepth={1}
          onFetchRows={localFetchRowsSpy}
        />,
      );

      await waitFor(() => expect(apiRef.current!.getRow('A')).not.to.equal(null));
      await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 10 }));

      await waitFor(() => {
        expect(apiRef.current!.getRow('K-0')).not.to.equal(null);
      });

      const scrolledParentNode = apiRef.current!.getRowNode<GridGroupNode>('K')!;
      expect(scrolledParentNode.childrenExpanded).to.equal(true);

      const scrolledNestedRequest = localFetchRowsSpy.mock.calls.find((call) => {
        const params = call[0] as GridGetRowsParams;
        return JSON.stringify(params.groupKeys) === JSON.stringify(['K']);
      })?.[0] as GridGetRowsParams | undefined;
      expect(scrolledNestedRequest).not.to.equal(undefined);
    });

    it('should use isGroupExpandedByDefault for lazy-loaded tree data groups', async () => {
      const localFetchRowsSpy = vi.fn();
      const isGroupExpandedByDefault = vi.fn((node: GridGroupNode) => node.id === 'K');
      render(
        <TestNestedDataSourceLazyLoader
          defaultGroupingExpansionDepth={-1}
          isGroupExpandedByDefault={isGroupExpandedByDefault}
          onFetchRows={localFetchRowsSpy}
        />,
      );

      await waitFor(() => expect(apiRef.current!.getRow('A')).not.to.equal(null));

      const firstParentNode = apiRef.current!.getRowNode<GridGroupNode>('A')!;
      expect(firstParentNode.childrenExpanded).to.equal(false);
      expect(apiRef.current!.getRow('A-0')).to.equal(null);

      await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 10 }));

      await waitFor(() => {
        expect(apiRef.current!.getRow('K-0')).not.to.equal(null);
      });

      const scrolledParentNode = apiRef.current!.getRowNode<GridGroupNode>('K')!;
      expect(scrolledParentNode.childrenExpanded).to.equal(true);
      expect(isGroupExpandedByDefault.mock.calls.length).to.be.greaterThan(0);
    });

    [
      {
        label: 'sorting',
        updateModel: () => apiRef.current!.setSortModel([{ field: 'name', sort: 'desc' }]),
        isMatchingRequest: (params: GridGetRowsParams) =>
          params.sortModel[0]?.field === 'name' && params.sortModel[0]?.sort === 'desc',
      },
      {
        label: 'filtering',
        updateModel: () =>
          apiRef.current!.setFilterModel({
            items: [{ field: 'name', operator: 'contains', value: 'A' }],
          }),
        isMatchingRequest: (params: GridGetRowsParams) =>
          params.filterModel.items[0]?.field === 'name' &&
          params.filterModel.items[0]?.value === 'A',
      },
    ].forEach(({ label, updateModel, isMatchingRequest }) => {
      it(`should preserve expanded tree data groups and fetch children after ${label}`, async () => {
        const localFetchRowsSpy = vi.fn();
        const { user } = render(
          <TestNestedDataSourceLazyLoader dataSourceCache={null} onFetchRows={localFetchRowsSpy} />,
        );

        await waitFor(() => expect(getRow(0)).not.to.be.undefined);
        await user.click(within(getCell(0, 0)).getByRole('button'));
        await waitFor(() => expect(apiRef.current!.getRow('A-0')).not.to.equal(null));

        const initialChildValue = apiRef.current!.getRow<TreeRow>('A-0')!.value;
        localFetchRowsSpy.mockClear();

        act(() => updateModel());

        await waitFor(() => {
          const nestedRequest = localFetchRowsSpy.mock.calls.find((call) => {
            const params = call[0] as GridGetRowsParams;
            return (
              JSON.stringify(params.groupKeys) === JSON.stringify(['A']) &&
              isMatchingRequest(params)
            );
          });

          expect(nestedRequest).not.to.equal(undefined);
        });

        await waitFor(() => {
          const childRow = apiRef.current!.getRow<TreeRow>('A-0');
          expect(childRow).not.to.equal(null);
          expect(childRow!.value).to.be.greaterThan(initialChildValue);
        });

        const parentNode = apiRef.current!.getRowNode<GridGroupNode>('A')!;
        expect(parentNode.childrenExpanded).to.equal(true);
      });
    });

    it('should periodically revalidate expanded nested rows without setting children loading', async () => {
      const localFetchRowsSpy = vi.fn();
      const { user } = render(
        <TestNestedDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={localFetchRowsSpy}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      await user.click(within(getCell(0, 0)).getByRole('button'));
      await waitFor(() => expect(apiRef.current!.getRow('A-0')).not.to.equal(null));

      const setChildrenLoadingSpy = vi.spyOn(apiRef.current!.dataSource, 'setChildrenLoading');
      onTestFinished(() => setChildrenLoadingSpy.mockRestore());
      localFetchRowsSpy.mockClear();
      setChildrenLoadingSpy.mockClear();

      await waitFor(() => {
        const hasNestedRequest = localFetchRowsSpy.mock.calls.some((call) => {
          const params = call[0] as GridGetRowsParams;
          return (params.groupKeys?.length ?? 0) > 0;
        });
        expect(hasNestedRequest).to.equal(true);
      });

      const hasLoadingTrueCall = setChildrenLoadingSpy.mock.calls.some(
        (call) => call[0] === 'A' && call[1] === true,
      );
      expect(hasLoadingTrueCall).to.equal(false);
    });

    it('should not call getRows during polling when the cache entry is still valid', async () => {
      const localFetchRowsSpy = vi.fn();
      render(
        <TestNestedDataSourceLazyLoader
          dataSourceRevalidateMs={1}
          onFetchRows={localFetchRowsSpy}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      vi.useFakeTimers();
      localFetchRowsSpy.mockClear();

      act(() => {
        apiRef.current?.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 0,
          lastRowIndex: 3,
          firstColumnIndex: 0,
          lastColumnIndex: 1,
        });
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(20);
      });

      expect(localFetchRowsSpy.mock.calls.length).to.equal(0);

      vi.useRealTimers();
    });

    [
      { label: 'root', rowId: 'B' },
      { label: 'nested', rowId: 'A-0' },
    ].forEach(({ label, rowId }) => {
      it(`should keep a ${label} row updated with \`updateRows()\` when scrolling back to a cached range`, async () => {
        const localFetchRowsSpy = vi.fn();
        render(
          <TestNestedDataSourceLazyLoader
            defaultGroupingExpansionDepth={1}
            lazyLoadingRequestThrottleMs={0}
            onFetchRows={localFetchRowsSpy}
          />,
        );
        await waitFor(() => expect(apiRef.current!.getRow('A-0')).not.to.equal(null));

        vi.useFakeTimers();
        onTestFinished(() => {
          vi.useRealTimers();
        });
        localFetchRowsSpy.mockClear();

        act(() => {
          apiRef.current!.updateRows([{ id: rowId, value: -1 }]);
        });
        await act(async () => {
          apiRef.current!.publishEvent('renderedRowsIntervalChange', {
            firstRowIndex: 1,
            lastRowIndex: 5,
            firstColumnIndex: 0,
            lastColumnIndex: 1,
          });
          await vi.advanceTimersByTimeAsync(50);
        });

        expect(apiRef.current!.getRow<TreeRow>(rowId)!.value).to.equal(-1);
        expect(localFetchRowsSpy.mock.calls.length).to.equal(0);
      });
    });

    it('should not restore root rows of a cached page after deleting them with `updateRows()`', async () => {
      const deletedRowIds = ['B', 'C', 'D', 'E', 'F'];
      let isDeleted = false;
      render(
        <TestNestedDataSourceLazyLoader
          lazyLoadingRequestThrottleMs={0}
          onFetchRows={vi.fn()}
          transformRows={(rows) =>
            isDeleted ? rows.filter((row) => !deletedRowIds.includes(row.id)) : rows
          }
        />,
      );
      await waitFor(() => expect(apiRef.current!.getRow('J')).not.to.equal(null));

      isDeleted = true;
      act(() => {
        apiRef.current!.updateRows(deletedRowIds.map((id) => ({ id, _action: 'delete' })));
      });
      act(() => {
        apiRef.current!.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 2,
          lastRowIndex: 7,
          firstColumnIndex: 0,
          lastColumnIndex: 1,
        });
      });

      await waitFor(() => expect(apiRef.current!.getRow('L')).not.to.equal(null));
      expect(apiRef.current!.getRow('B')).to.equal(null);
    });

    it('should not restart polling when a child revalidation settles after unmount', async () => {
      const revalidation = Promise.withResolvers<GridGetRowsResponse>();
      const rootResponse = {
        rows: [{ id: 'A', name: 'A', childrenCount: 1 }],
        rowCount: 1,
      };
      const childResponse = {
        rows: [{ id: 'A-0', name: 'Child', childrenCount: 0 }],
        rowCount: 1,
      };
      const getRows = vi.fn<GridDataSource['getRows']>((params) =>
        Promise.resolve(params.groupKeys?.length ? childResponse : rootResponse),
      );
      const { setProps, unmount } = render(
        <TestNestedDataSourceLazyLoader
          onFetchRows={vi.fn()}
          dataSource={{
            getRows,
            getGroupKey: (row) => row.name,
            getChildrenCount: (row) => row.childrenCount,
          }}
          defaultGroupingExpansionDepth={1}
        />,
      );
      await waitFor(() => expect(apiRef.current!.getRow('A-0')).not.to.equal(null));

      vi.useFakeTimers();
      getRows.mockImplementation((params) =>
        params.groupKeys?.length ? revalidation.promise : Promise.resolve(rootResponse),
      );
      setProps({ dataSourceCache: null, dataSourceRevalidateMs: 10 });
      const callCountBeforeRevalidation = getRows.mock.calls.length;
      await act(async () => {
        await apiRef.current!.dataSource.fetchRows('A', { showChildrenLoading: false });
      });
      expect(getRows.mock.calls.length).to.equal(callCountBeforeRevalidation + 1);
      expect(getRows.mock.lastCall![0].groupKeys).to.deep.equal(['A']);

      unmount();
      await act(async () => {
        revalidation.resolve(childResponse);
      });
      const callCountAfterResponse = getRows.mock.calls.length;
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(getRows.mock.calls.length).to.equal(callCountAfterResponse);
      vi.useRealTimers();
    });

    it('should not apply a queued root revalidation over the sort response', async () => {
      const names = Array.from({ length: 30 }, (_, index) => `R${String(index).padStart(2, '0')}`);
      const getRows = vi.fn(async (params: GridGetRowsParams) => {
        const sorted = params.sortModel?.[0]?.sort === 'desc' ? [...names].reverse() : names;
        const rows = sorted.map((name) => ({ id: name, name, childrenCount: 0 }));
        return {
          rows: rows.slice(params.start as number, (params.end as number) + 1),
          rowCount: rows.length,
        };
      });
      const dataSource: GridDataSource = {
        getRows,
        getGroupKey: (row) => row.name,
        getChildrenCount: (row) => row.childrenCount,
      };

      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: gridHeight }}>
            <DataGridPro
              apiRef={apiRef}
              columns={[{ field: 'name' }]}
              dataSource={dataSource}
              lazyLoading
              lazyLoadingRequestThrottleMs={0}
              treeData
              initialState={{
                pagination: { paginationModel: { page: 0, pageSize: 10 }, rowCount: 0 },
              }}
            />
          </div>
        );
      }

      render(<Test />);
      await waitFor(() => expect(apiRef.current!.getRow('R00')).not.to.equal(null));
      act(() => {
        apiRef.current!.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 12,
          lastRowIndex: 18,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
      });
      await waitFor(() => expect(apiRef.current!.getRow('R19')).not.to.equal(null));

      vi.useFakeTimers();
      onTestFinished(() => {
        vi.useRealTimers();
      });
      // Queue a root revalidation of the loaded rows, then sort before it runs
      act(() => {
        apiRef.current!.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 10,
          lastRowIndex: 16,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
        vi.advanceTimersByTime(0);
      });
      act(() => {
        apiRef.current!.sortColumn('name', 'desc');
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      vi.useRealTimers();
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 100);
        });
      });

      const rootChildren = (apiRef.current!.state.rows.tree[GRID_ROOT_GROUP_ID] as GridGroupNode)
        .children;
      const loadedRows = rootChildren.filter((id) => typeof id === 'string' && id.startsWith('R'));
      expect(loadedRows).to.deep.equal([...loadedRows].sort().reverse());
    });

    it('should not send a queued root revalidation after unmount', async () => {
      const getRows = vi.fn<GridDataSource['getRows']>(() =>
        Promise.resolve({
          rows: [
            { id: 'A', name: 'A', childrenCount: 0 },
            { id: 'B', name: 'B', childrenCount: 0 },
          ],
          rowCount: 2,
        }),
      );
      const { setProps, unmount } = render(
        <TestNestedDataSourceLazyLoader
          onFetchRows={vi.fn()}
          dataSource={{
            getRows,
            getGroupKey: (row) => row.name,
            getChildrenCount: (row) => row.childrenCount,
          }}
          lazyLoadingRequestThrottleMs={0}
        />,
      );
      await waitFor(() => expect(apiRef.current!.getRow('B')).not.to.equal(null));

      vi.useFakeTimers();
      setProps({ dataSourceCache: null, dataSourceRevalidateMs: 10 });
      // Queue the debounced root revalidation fetch, then unmount before it runs.
      act(() => {
        apiRef.current!.publishEvent('renderedRowsIntervalChange', {
          firstRowIndex: 0,
          lastRowIndex: 1,
          firstColumnIndex: 0,
          lastColumnIndex: 0,
        });
        vi.advanceTimersByTime(0);
      });
      const callCountBeforeUnmount = getRows.mock.calls.length;
      unmount();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50);
      });
      expect(getRows.mock.calls.length).to.equal(callCountBeforeUnmount);
      vi.useRealTimers();
    });

    it('should update same-id rows without losing nested selection', async () => {
      const localFetchRowsSpy = vi.fn();
      const { user } = render(
        <TestNestedDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={localFetchRowsSpy}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      await user.click(within(getCell(0, 0)).getByRole('button'));
      await waitFor(() => expect(apiRef.current!.getRow('A-0')).not.to.equal(null));

      act(() => {
        apiRef.current?.selectRow('A-0', true);
      });
      const initialValue = apiRef.current!.getRow<TreeRow>('A-0')!.value;

      localFetchRowsSpy.mockClear();

      await waitFor(() => {
        expect(apiRef.current!.getRow<TreeRow>('A-0')!.value).to.be.greaterThan(initialValue);
      });
      expect(apiRef.current!.isRowSelected('A-0')).to.equal(true);
    });

    it('should collapse expanded nested rows without deleting skeleton rows through row updates', async () => {
      const localFetchRowsSpy = vi.fn();
      const { user } = render(
        <TestNestedDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={localFetchRowsSpy}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      await user.click(within(getCell(0, 0)).getByRole('button'));
      await waitFor(() => expect(apiRef.current!.getRow('A-0')).not.to.equal(null));

      await user.click(within(getCell(0, 0)).getByRole('button'));

      await waitFor(() => {
        expect(apiRef.current!.getRow('A-0')).to.equal(null);
      });
    });

    it('should replace different-id rows under the correct parent', async () => {
      const localFetchRowsSpy = vi.fn();
      const transformRows = (rows: TreeRow[], params: GridGetRowsParams, requestCount: number) => {
        if ((params.groupKeys?.length ?? 0) === 1 && requestCount > 2) {
          return rows.map((row, index) =>
            index === 0 ? { ...row, id: 'A-0-updated', name: 'A-0-updated' } : row,
          );
        }
        return rows;
      };
      const { user } = render(
        <TestNestedDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={localFetchRowsSpy}
          transformRows={transformRows}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      await user.click(within(getCell(0, 0)).getByRole('button'));
      await waitFor(() => expect(apiRef.current!.getRow('A-0')).not.to.equal(null));

      localFetchRowsSpy.mockClear();

      await waitFor(() => {
        expect(apiRef.current!.getRow('A-0-updated')).not.to.equal(null);
      });
      expect(apiRef.current!.getRow('A-0')).to.equal(null);

      const parentNode = apiRef.current!.getRowNode<GridGroupNode>('A')!;
      expect(parentNode.children).to.include('A-0-updated');
    });

    it('should remove the last root row dropped by the server on revalidation', async () => {
      const transformRows = (rows: TreeRow[], params: GridGetRowsParams, requestCount: number) => {
        if ((params.groupKeys?.length ?? 0) === 0 && requestCount > 2) {
          return rows.filter((row) => row.id !== 'L');
        }
        return rows;
      };
      render(
        <TestNestedDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={vi.fn()}
          transformRows={transformRows}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      await waitFor(() => {
        expect(
          apiRef.current!.getRowNode<GridGroupNode>(GRID_ROOT_GROUP_ID)!.children.length,
        ).to.equal(11);
      });
      expect(apiRef.current!.getRow('L')).to.equal(null);
    });

    it('should remove a middle root row dropped by the server on revalidation', async () => {
      const transformRows = (rows: TreeRow[], params: GridGetRowsParams, requestCount: number) => {
        if ((params.groupKeys?.length ?? 0) === 0 && requestCount > 2) {
          return rows.filter((row) => row.id !== 'C');
        }
        return rows;
      };
      render(
        <TestNestedDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={vi.fn()}
          transformRows={transformRows}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      await waitFor(() => {
        expect(apiRef.current!.getRow('C')).to.equal(null);
      });
      await waitFor(() => {
        expect(
          apiRef.current!.getRowNode<GridGroupNode>(GRID_ROOT_GROUP_ID)!.children.length,
        ).to.equal(11);
      });

      // The tail skeleton left by the shrink must resolve to the row that moved up into it.
      await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 10 }));
      await waitFor(() => {
        expect(apiRef.current!.getRow('L')).not.to.equal(null);
      });
      const rootChildren = apiRef.current!.getRowNode<GridGroupNode>(GRID_ROOT_GROUP_ID)!.children;
      expect(rootChildren.length).to.equal(11);
      expect(
        rootChildren.filter((id) => apiRef.current!.getRowNode(id)?.type === 'skeletonRow').length,
      ).to.equal(0);
    });

    it('should remove the last child of an expanded group dropped by the server on revalidation', async () => {
      let dropChild = false;
      const transformRows = (rows: TreeRow[], params: GridGetRowsParams) => {
        if ((params.groupKeys?.length ?? 0) === 1 && dropChild) {
          return rows.filter((row) => row.id !== 'A-1');
        }
        return rows;
      };
      const { user } = render(
        <TestNestedDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={vi.fn()}
          transformRows={transformRows}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      await user.click(within(getCell(0, 0)).getByRole('button'));
      await waitFor(() => expect(apiRef.current!.getRow('A-1')).not.to.equal(null));

      dropChild = true;

      await waitFor(() => {
        expect(apiRef.current!.getRow('A-1')).to.equal(null);
      });
      const parentNode = apiRef.current!.getRowNode<GridGroupNode>('A')!;
      expect(parentNode.children.length).to.equal(1);
    });

    it('should remove every child when the server empties an expanded group', async () => {
      let emptyGroup = false;
      const transformRows = (rows: TreeRow[], params: GridGetRowsParams) =>
        (params.groupKeys?.length ?? 0) === 1 && emptyGroup ? [] : rows;
      const { user } = render(
        <TestNestedDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={1}
          onFetchRows={vi.fn()}
          transformRows={transformRows}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      await user.click(within(getCell(0, 0)).getByRole('button'));
      await waitFor(() => expect(apiRef.current!.getRow('A-0')).not.to.equal(null));

      emptyGroup = true;

      await waitFor(() => {
        expect(apiRef.current!.getRowNode<GridGroupNode>('A')!.children.length).to.equal(0);
      });
      expect(apiRef.current!.getRow('A-0')).to.equal(null);
      expect(apiRef.current!.getRow('A-1')).to.equal(null);
      expect(
        apiRef.current!.getRowNode<GridDataSourceGroupNode>('A')!.serverChildrenCount,
      ).to.equal(0);
    });

    it('should not leave orphaned descendants when a changed id replaces an expanded group', async () => {
      let returnUpdatedGroup = false;
      const orphanTreeRows: Record<string, { id: string; name: string; childrenCount: number }[]> =
        {
          '[]': [{ id: 'P', name: 'P', childrenCount: 1 }],
          '["P"]': [{ id: 'G', name: 'G', childrenCount: 2 }],
          '["P","G"]': [
            { id: 'G-0', name: 'G-0', childrenCount: 0 },
            { id: 'G-1', name: 'G-1', childrenCount: 0 },
          ],
        };

      function TestOrphanCase() {
        apiRef = useGridApiRef();
        const dataSource: GridDataSource = React.useMemo(
          () => ({
            getRows: async (params: GridGetRowsParams) => {
              const groupKeys = params.groupKeys ?? [];
              let rows = orphanTreeRows[JSON.stringify(groupKeys)] ?? [];
              if (returnUpdatedGroup && groupKeys.length === 1) {
                rows = rows.map((row) =>
                  row.id === 'G' ? { ...row, id: 'G-updated', name: 'G-updated' } : row,
                );
              }
              const start = typeof params.start === 'number' ? params.start : 0;
              const end = typeof params.end === 'number' ? params.end : rows.length - 1;
              return { rows: rows.slice(start, end + 1), rowCount: rows.length };
            },
            getGroupKey: (row) => row.name,
            getChildrenCount: (row) => row.childrenCount,
          }),
          [],
        );

        return (
          <div style={{ width: 300, height: gridHeight }}>
            <DataGridPro
              apiRef={apiRef}
              columns={[{ field: 'name', width: 200 }]}
              dataSource={dataSource}
              dataSourceCache={null}
              dataSourceRevalidateMs={0}
              lazyLoading
              treeData
              initialState={{
                pagination: { paginationModel: { page: 0, pageSize: 10 }, rowCount: 0 },
              }}
              rowHeight={rowHeight}
              columnHeaderHeight={columnHeaderHeight}
              disableVirtualization={false}
            />
          </div>
        );
      }

      render(<TestOrphanCase />);
      await waitFor(() => expect(apiRef.current!.getRow('P')).not.to.equal(null));

      // Expand P → G, then G → G-0, G-1 (the descendants that must be cleaned up later).
      await act(async () => apiRef.current?.setRowChildrenExpansion('P', true));
      await waitFor(() => expect(apiRef.current!.getRow('G')).not.to.equal(null));
      await act(async () => apiRef.current?.setRowChildrenExpansion('G', true));
      await waitFor(() => expect(apiRef.current!.getRow('G-0')).not.to.equal(null));

      // Re-fetch P's children with a changed id for the expanded group G.
      returnUpdatedGroup = true;
      await act(async () => apiRef.current?.dataSource.fetchRows('P', { start: 0, end: 0 }));
      await waitFor(() => expect(apiRef.current!.getRow('G-updated')).not.to.equal(null));

      // G's previously-loaded children must not linger as orphans in the tree/dataRowIds.
      expect(apiRef.current!.getRow('G-0')).to.equal(null);
      expect(apiRef.current!.getRow('G-1')).to.equal(null);
      expect(apiRef.current!.state.rows.dataRowIds).not.to.include('G-0');
      expect(apiRef.current!.state.rows.dataRowIds).not.to.include('G-1');
    });

    it('should not periodically revalidate when dataSourceRevalidateMs is zero', async () => {
      const localFetchRowsSpy = vi.fn();
      render(
        <TestNestedDataSourceLazyLoader
          dataSourceCache={null}
          dataSourceRevalidateMs={0}
          onFetchRows={localFetchRowsSpy}
        />,
      );

      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      vi.useFakeTimers();
      localFetchRowsSpy.mockClear();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(20);
      });

      expect(localFetchRowsSpy.mock.calls.length).to.equal(0);

      vi.useRealTimers();
    });

    // https://github.com/mui/mui-x/issues/22715
    describe('concurrent root and children requests', () => {
      type DeferredRequest = {
        params: GridGetRowsParams;
        resolve: () => void;
        reject: (error: Error) => void;
      };
      let deferredRequests: DeferredRequest[] = [];

      beforeEach(() => {
        deferredRequests = [];
      });

      const isRootRequest = (params: GridGetRowsParams) => (params.groupKeys ?? []).length === 0;

      const resolveDeferredRequests = (
        predicate: (params: GridGetRowsParams) => boolean = () => true,
      ) => {
        const requestsToResolve = deferredRequests.filter((request) => predicate(request.params));
        deferredRequests = deferredRequests.filter((request) => !predicate(request.params));
        requestsToResolve.forEach((request) => request.resolve());
      };

      const waitForPendingChildrenRequests = async (groupKeys: string[]) =>
        waitFor(() => {
          const pendingGroupKeys = deferredRequests.map((request) =>
            JSON.stringify(request.params.groupKeys),
          );
          groupKeys.forEach((key) => expect(pendingGroupKeys).to.include(key));
        });

      const concurrentTreeRows: Record<string, Omit<TreeRow, 'value'>[]> = {
        '[]': [
          { id: 'P1', name: 'P1', childrenCount: 2 },
          { id: 'P2', name: 'P2', childrenCount: 2 },
          { id: 'R1', name: 'R1', childrenCount: 0 },
        ],
        '["P1"]': [
          { id: 'P1-0', name: 'P1-0', childrenCount: 0 },
          { id: 'P1-1', name: 'P1-1', childrenCount: 0 },
        ],
        '["P2"]': [
          { id: 'P2-0', name: 'P2-0', childrenCount: 0 },
          { id: 'P2-1', name: 'P2-1', childrenCount: 0 },
        ],
      };

      function TestConcurrentRequests(
        props: Partial<DataGridProProps> & {
          onFetchRows?: (params: GridGetRowsParams) => void;
          deferRequest?: (params: GridGetRowsParams) => boolean;
          treeRows?: typeof concurrentTreeRows;
        },
      ) {
        const {
          onFetchRows,
          deferRequest = (params: GridGetRowsParams) => !isRootRequest(params),
          treeRows = concurrentTreeRows,
          ...other
        } = props;
        const requestCountRef = React.useRef(0);
        apiRef = useGridApiRef();

        const dataSource: GridDataSource = React.useMemo(
          () => ({
            getRows: async (params: GridGetRowsParams) => {
              requestCountRef.current += 1;
              onFetchRows?.(params);

              const groupKeys = params.groupKeys ?? [];
              const allRows = (treeRows[JSON.stringify(groupKeys)] ?? []).map((row) => ({
                ...row,
                value: requestCountRef.current,
              }));
              const start = typeof params.start === 'number' ? params.start : 0;
              const end = typeof params.end === 'number' ? params.end : allRows.length - 1;
              const response = {
                rows: allRows.slice(start, end + 1),
                rowCount: allRows.length,
              };

              if (deferRequest(params)) {
                await new Promise<void>((resolve, reject) => {
                  deferredRequests.push({ params, resolve, reject });
                });
              }

              return response;
            },
            getGroupKey: (row) => row.name,
            getChildrenCount: (row) => row.childrenCount,
          }),
          [onFetchRows, deferRequest, treeRows],
        );

        return (
          <div style={{ width: 300, height: 10 * rowHeight + columnHeaderHeight + 2 }}>
            <DataGridPro
              apiRef={apiRef}
              columns={[
                { field: 'name', width: 160 },
                { field: 'value', width: 120 },
              ]}
              dataSource={dataSource}
              dataSourceCache={null}
              lazyLoading
              treeData
              defaultGroupingExpansionDepth={-1}
              initialState={{
                pagination: { paginationModel: { page: 0, pageSize: 10 }, rowCount: 0 },
              }}
              rowHeight={rowHeight}
              columnHeaderHeight={columnHeaderHeight}
              disableVirtualization={false}
              {...other}
            />
          </div>
        );
      }

      it('should apply the children responses that are in flight when the root rows are revalidated', async () => {
        const localFetchRowsSpy = vi.fn();
        render(
          <TestConcurrentRequests dataSourceRevalidateMs={50} onFetchRows={localFetchRowsSpy} />,
        );

        await waitForPendingChildrenRequests(['["P1"]', '["P2"]']);

        const countRootRequests = () =>
          localFetchRowsSpy.mock.calls.filter(([params]) =>
            isRootRequest(params as GridGetRowsParams),
          ).length;
        const countRequestsFor = (groupKeys: string) =>
          localFetchRowsSpy.mock.calls.filter(
            ([params]) => JSON.stringify((params as GridGetRowsParams).groupKeys) === groupKeys,
          ).length;
        const rootRequestsBeforeRevalidation = countRootRequests();
        const inFlightChildrenRequests = deferredRequests.filter(
          (request) => !isRootRequest(request.params),
        );

        await waitFor(() => {
          expect(countRootRequests()).to.be.greaterThan(rootRequestsBeforeRevalidation);
        });
        await act(async () => {
          await new Promise((resolve) => {
            setTimeout(resolve, 150);
          });
        });

        // Nothing re-requests an aborted request, so these are the only ones
        expect(countRequestsFor('["P1"]')).to.equal(1);
        expect(countRequestsFor('["P2"]')).to.equal(1);

        inFlightChildrenRequests.forEach((request) => request.resolve());

        await waitFor(() => {
          expect(apiRef.current!.getRow('P1-0')).not.to.equal(null);
          expect(apiRef.current!.getRow('P1-1')).not.to.equal(null);
          expect(apiRef.current!.getRow('P2-0')).not.to.equal(null);
          expect(apiRef.current!.getRow('P2-1')).not.to.equal(null);
        });
      });

      const threePagesTreeRows = {
        ...concurrentTreeRows,
        '[]': [
          ...concurrentTreeRows['[]'],
          ...Array.from({ length: 27 }, (_, index) => ({
            id: `R${index + 2}`,
            name: `R${index + 2}`,
            childrenCount: 0,
          })),
        ],
      };

      it('should apply the children responses that are in flight when the next root rows are loaded', async () => {
        const localFetchRowsSpy = vi.fn();
        render(
          <TestConcurrentRequests
            treeRows={threePagesTreeRows}
            onFetchRows={localFetchRowsSpy}
            lazyLoadingRequestThrottleMs={0}
          />,
        );

        await waitForPendingChildrenRequests(['["P1"]', '["P2"]']);
        const inFlightChildrenRequests = deferredRequests.splice(0);

        // Rows 14+ are the root skeletons past the first page
        act(() => {
          apiRef.current!.publishEvent('renderedRowsIntervalChange', {
            firstRowIndex: 12,
            lastRowIndex: 18,
            firstColumnIndex: 0,
            lastColumnIndex: 0,
          });
        });
        await waitFor(() => {
          expect(apiRef.current!.getRow('R10')).not.to.equal(null);
        });

        inFlightChildrenRequests.forEach((request) => request.resolve());

        await waitFor(() => {
          expect(apiRef.current!.getRow('P1-0')).not.to.equal(null);
          expect(apiRef.current!.getRow('P2-0')).not.to.equal(null);
        });
        expect(
          localFetchRowsSpy.mock.calls.filter(
            ([params]) => JSON.stringify((params as GridGetRowsParams).groupKeys) === '["P1"]',
          ).length,
        ).to.equal(1);
      });

      [
        {
          label: 'sort',
          updateModel: () => apiRef.current!.sortColumn('name', 'desc'),
          deferRequest: (params: GridGetRowsParams) =>
            !isRootRequest(params) || (params.sortModel ?? []).length > 0,
        },
        {
          label: 'filter',
          updateModel: () =>
            apiRef.current!.setFilterModel({
              items: [{ field: 'name', operator: 'contains', value: 'P' }],
            }),
          deferRequest: (params: GridGetRowsParams) =>
            !isRootRequest(params) || (params.filterModel?.items ?? []).length > 0,
        },
      ].forEach(({ label, updateModel, deferRequest }) => {
        it(`should drop the children responses computed for the previous ${label} model`, async () => {
          render(<TestConcurrentRequests deferRequest={deferRequest} />);

          await waitForPendingChildrenRequests(['["P1"]', '["P2"]']);
          const staleRequests = deferredRequests.splice(0);

          // Held back so the stale children responses resolve before the tree is rebuilt
          await act(async () => updateModel());
          await waitFor(() => {
            expect(deferredRequests.some((request) => isRootRequest(request.params))).to.equal(
              true,
            );
          });

          staleRequests.forEach((request) => request.resolve());
          await act(async () => {
            await new Promise((resolve) => {
              setTimeout(resolve, 0);
            });
          });
          expect(apiRef.current!.getRow('P1-0')).to.equal(null);
          expect(apiRef.current!.getRow('P2-0')).to.equal(null);

          resolveDeferredRequests((params) => isRootRequest(params));
          await waitFor(() => {
            resolveDeferredRequests();
            expect(apiRef.current!.getRow('P1-0')).not.to.equal(null);
            expect(apiRef.current!.getRow('P2-0')).not.to.equal(null);
          });
        });
      });

      const deferChildrenAndSortedRootRequests = (params: GridGetRowsParams) =>
        !isRootRequest(params) || (params.sortModel ?? []).length > 0;

      it('should drop the children response of a group aborted more than once', async () => {
        render(<TestConcurrentRequests deferRequest={deferChildrenAndSortedRootRequests} />);

        await waitForPendingChildrenRequests(['["P1"]']);
        resolveDeferredRequests();
        await waitFor(() => expect(apiRef.current!.getRow('P1-0')).not.to.equal(null));

        await act(async () => apiRef.current!.sortColumn('name', 'desc'));
        await waitFor(() => {
          expect(deferredRequests.some((request) => isRootRequest(request.params))).to.equal(true);
        });
        // The rebuilt tree requests the children again
        resolveDeferredRequests((params) => isRootRequest(params));
        await waitForPendingChildrenRequests(['["P1"]']);
        const twiceAbortedRequests = deferredRequests.splice(0);

        await act(async () => apiRef.current!.sortColumn('name', 'asc'));
        await waitFor(() => {
          expect(deferredRequests.some((request) => isRootRequest(request.params))).to.equal(true);
        });

        twiceAbortedRequests.forEach((request) => request.resolve());
        await act(async () => {
          await new Promise((resolve) => {
            setTimeout(resolve, 0);
          });
        });

        expect(apiRef.current!.getRow('P1-0')).to.equal(null);
      });

      describe('children re-requested by the rebuilt tree', () => {
        const rebuildWhileChildrenLoad = async (
          props: Pick<DataGridProProps, 'onDataSourceError'> = {},
        ) => {
          render(
            <TestConcurrentRequests deferRequest={deferChildrenAndSortedRootRequests} {...props} />,
          );
          await waitForPendingChildrenRequests(['["P1"]']);
          const staleRequests = deferredRequests.splice(0);

          await act(async () => apiRef.current!.sortColumn('name', 'desc'));
          await waitFor(() => {
            expect(deferredRequests.some((request) => isRootRequest(request.params))).to.equal(
              true,
            );
          });
          resolveDeferredRequests((params) => isRootRequest(params));
          await waitForPendingChildrenRequests(['["P1"]']);
          return staleRequests;
        };

        it('should drop a stale children response that lands while the new request is pending', async () => {
          const staleRequests = await rebuildWhileChildrenLoad();

          staleRequests.forEach((request) => request.resolve());
          await act(async () => {
            await new Promise((resolve) => {
              setTimeout(resolve, 0);
            });
          });

          expect(apiRef.current!.getRow('P1-0')).to.equal(null);
          expect(gridDataSourceLoadingIdSelector(apiRef, 'P1')).to.equal(true);
        });

        it('should ignore a stale children request that fails while the new request is pending', async () => {
          const onDataSourceError = vi.fn();
          const staleRequests = await rebuildWhileChildrenLoad({ onDataSourceError });

          staleRequests.forEach((request) => request.reject(new Error('Network error')));
          await act(async () => {
            await new Promise((resolve) => {
              setTimeout(resolve, 0);
            });
          });

          expect(onDataSourceError.mock.calls.length).to.equal(0);
          expect(gridDataSourceErrorSelector(apiRef, 'P1')).to.equal(undefined);
          expect(gridDataSourceLoadingIdSelector(apiRef, 'P1')).to.equal(true);
        });

        it('should drop a stale children response that lands after the new one', async () => {
          const staleRequests = await rebuildWhileChildrenLoad();
          resolveDeferredRequests();
          await waitFor(() => expect(apiRef.current!.getRow('P1-0')).not.to.equal(null));
          const { value } = apiRef.current!.getRow('P1-0');

          staleRequests.forEach((request) => request.resolve());
          await act(async () => {
            await new Promise((resolve) => {
              setTimeout(resolve, 0);
            });
          });

          expect(apiRef.current!.getRow('P1-0').value).to.equal(value);
        });
      });

      it('should not fetch root skeleton rows while the tree is being rebuilt', async () => {
        const localFetchRowsSpy = vi.fn();
        const { user } = render(
          <TestConcurrentRequests
            treeRows={threePagesTreeRows}
            deferRequest={(params) =>
              !isRootRequest(params) ||
              (params.sortModel ?? []).length > 0 ||
              (params.start as number) > 0
            }
            onFetchRows={localFetchRowsSpy}
            defaultGroupingExpansionDepth={0}
          />,
        );
        // The root skeleton rows past the first page stay, their response is held back
        await waitFor(() => {
          expect(
            deferredRequests.some(
              (request) => isRootRequest(request.params) && request.params.start === 10,
            ),
          ).to.equal(true);
        });

        await act(async () => apiRef.current!.sortColumn('name', 'desc'));
        await waitFor(() => {
          expect(
            deferredRequests.some(
              (request) =>
                isRootRequest(request.params) && (request.params.sortModel ?? []).length > 0,
            ),
          ).to.equal(true);
        });

        const requestsBeforeExpansion = localFetchRowsSpy.mock.calls.length;
        await user.click(within(getCell(0, 0)).getByRole('button'));
        await act(async () => {
          await new Promise((resolve) => {
            setTimeout(resolve, 0);
          });
        });

        const requestsAfterExpansion = localFetchRowsSpy.mock.calls
          .slice(requestsBeforeExpansion)
          .map(([params]) => params as GridGetRowsParams);
        expect(requestsAfterExpansion.filter(isRootRequest)).to.have.length(0);
      });

      it('should fetch the children of a group expanded after a failed sort request', async () => {
        const onDataSourceError = vi.fn();
        const localFetchRowsSpy = vi.fn();
        localFetchRowsSpy.mockImplementation((params: GridGetRowsParams) => {
          if (isRootRequest(params) && (params.sortModel ?? []).length > 0) {
            throw new Error('Network error');
          }
        });
        const { user } = render(
          <TestConcurrentRequests
            deferRequest={() => false}
            onFetchRows={localFetchRowsSpy}
            onDataSourceError={onDataSourceError}
            defaultGroupingExpansionDepth={0}
          />,
        );
        await waitFor(() => expect(apiRef.current!.getRow('P1')).not.to.equal(null));

        await act(async () => apiRef.current!.sortColumn('name', 'desc'));
        await waitFor(() => expect(onDataSourceError.mock.calls.length).to.equal(1));

        await user.click(within(getCell(0, 0)).getByRole('button'));
        await waitFor(() => {
          expect(
            localFetchRowsSpy.mock.calls.some(
              ([params]) => JSON.stringify(params.groupKeys) === '["P1"]',
            ),
          ).to.equal(true);
        });
      });

      it('should ignore the children response of a group that a root refresh turned into a leaf', async () => {
        const treeRows = { ...concurrentTreeRows };
        const onDataSourceError = vi.fn();
        render(
          <TestConcurrentRequests
            treeRows={treeRows}
            dataSourceRevalidateMs={50}
            onDataSourceError={onDataSourceError}
          />,
        );
        await waitForPendingChildrenRequests(['["P1"]', '["P2"]']);
        const inFlightChildrenRequests = deferredRequests.splice(0);

        treeRows['[]'] = [
          { id: 'X', name: 'X', childrenCount: 0 },
          { id: 'P1', name: 'P1', childrenCount: 0 },
          { id: 'P2', name: 'P2', childrenCount: 2 },
          { id: 'R1', name: 'R1', childrenCount: 0 },
        ];
        await waitFor(() => expect(apiRef.current!.getRow('X')).not.to.equal(null));

        inFlightChildrenRequests.forEach((request) => request.resolve());
        await waitFor(() => expect(apiRef.current!.getRow('P2-0')).not.to.equal(null));

        expect(onDataSourceError.mock.calls.length).to.equal(0);
        expect(apiRef.current!.getRow('P1-0')).to.equal(null);
      });

      [
        { label: '`dataSource.fetchRows()`', failRefresh: false },
        { label: 'a `dataSource.fetchRows()` that fails', failRefresh: true },
      ].forEach(({ label, failRefresh }) => {
        it(`should request again the children aborted by ${label}`, async () => {
          const onDataSourceError = vi.fn();
          let rootRequestCount = 0;
          const onFetchRows = vi.fn();
          onFetchRows.mockImplementation((params: GridGetRowsParams) => {
            if (!isRootRequest(params)) {
              return;
            }
            rootRequestCount += 1;
            if (failRefresh && rootRequestCount > 1) {
              throw new Error('Network error');
            }
          });
          render(
            <TestConcurrentRequests
              onFetchRows={onFetchRows}
              onDataSourceError={onDataSourceError}
            />,
          );

          await waitForPendingChildrenRequests(['["P1"]', '["P2"]']);
          const abortedRequests = deferredRequests.splice(0);

          await act(async () => apiRef.current!.dataSource.fetchRows());
          expect(rootRequestCount).to.equal(2);
          expect(onDataSourceError.mock.calls.length).to.equal(failRefresh ? 1 : 0);

          abortedRequests.forEach((request) => request.resolve());
          await waitForPendingChildrenRequests(['["P1"]', '["P2"]']);
          resolveDeferredRequests();

          await waitFor(() => {
            expect(apiRef.current!.getRow('P1-0')).not.to.equal(null);
            expect(apiRef.current!.getRow('P2-0')).not.to.equal(null);
          });
        });
      });

      describe('children requests in flight', () => {
        const getRequestedRanges = (fetchRowsMock: ReturnType<typeof vi.fn>, groupKeys: string) =>
          fetchRowsMock.mock.calls
            .map(([params]) => params as GridGetRowsParams)
            .filter((params) => JSON.stringify(params.groupKeys) === groupKeys)
            .map((params) => `${params.start}-${params.end}`);

        it('should not request again a group whose children request is in flight', async () => {
          const onFetchRows = vi.fn();
          render(<TestConcurrentRequests onFetchRows={onFetchRows} />);

          await waitForPendingChildrenRequests(['["P1"]', '["P2"]']);
          resolveDeferredRequests((params) => JSON.stringify(params.groupKeys) === '["P1"]');
          await waitFor(() => expect(apiRef.current!.getRow('P1-0')).not.to.equal(null));

          // Collapsing a sibling scans the viewport, where the skeleton rows of P2 still are
          await act(async () => apiRef.current!.setRowChildrenExpansion('P1', false));

          expect(getRequestedRanges(onFetchRows, '["P2"]')).to.deep.equal(['0-9']);

          resolveDeferredRequests();
          await waitFor(() => expect(apiRef.current!.getRow('P2-0')).not.to.equal(null));
        });

        it('should still request another range of a group whose children request is in flight', async () => {
          const onFetchRows = vi.fn();
          const treeRows = {
            '[]': [{ id: 'P1', name: 'P1', childrenCount: 30 }],
            '["P1"]': Array.from({ length: 30 }, (_, index) => ({
              id: `P1-${index}`,
              name: `P1-${index}`,
              childrenCount: 0,
            })),
          };
          render(
            <TestConcurrentRequests
              treeRows={treeRows}
              onFetchRows={onFetchRows}
              lazyLoadingRequestThrottleMs={0}
            />,
          );

          await waitForPendingChildrenRequests(['["P1"]']);
          expect(getRequestedRanges(onFetchRows, '["P1"]')).not.to.include('20-29');

          // Rows 22+ are the children 21+ of P1
          act(() => {
            apiRef.current!.publishEvent('renderedRowsIntervalChange', {
              firstRowIndex: 22,
              lastRowIndex: 26,
              firstColumnIndex: 0,
              lastColumnIndex: 0,
            });
          });

          await waitFor(() => {
            expect(getRequestedRanges(onFetchRows, '["P1"]')).to.include('20-29');
          });
          resolveDeferredRequests();
          await waitFor(() => expect(apiRef.current!.getRow('P1-25')).not.to.equal(null));
        });
      });

      describe('children request replaced by `dataSource.fetchRows(parentId)`', () => {
        const isP1Request = (params: GridGetRowsParams) =>
          JSON.stringify(params.groupKeys) === '["P1"]';

        // The grid requests the children of P1, then the app clears the cache and requests them again
        async function renderWithReplacedRequest() {
          const cacheSet = vi.fn();
          render(
            <TestConcurrentRequests
              deferRequest={isP1Request}
              dataSourceCache={{ get: () => undefined, set: cacheSet, clear: () => {} }}
            />,
          );
          await waitFor(() => expect(deferredRequests.length).to.equal(1));

          act(() => {
            apiRef.current!.dataSource.cache.clear();
            apiRef.current!.dataSource.fetchRows('P1');
          });
          await waitFor(() => expect(deferredRequests.length).to.equal(2));
          expect(deferredRequests.map((request) => request.params.start)).to.deep.equal([0, 0]);

          const [replacedRequest, latestRequest] = deferredRequests;
          const getCachedP1Rows = () =>
            cacheSet.mock.calls
              .filter(([params]) => isP1Request(params))
              .flatMap(([, response]) => response.rows);
          return { replacedRequest, latestRequest, getCachedP1Rows };
        }

        it('should ignore the response of the replaced request when it lands last', async () => {
          const { replacedRequest, latestRequest, getCachedP1Rows } =
            await renderWithReplacedRequest();

          await act(async () => latestRequest.resolve());
          await waitFor(() => expect(apiRef.current!.getRow('P1-0')).not.to.equal(null));
          const latestRow = apiRef.current!.getRow('P1-0');

          await act(async () => replacedRequest.resolve());

          expect(apiRef.current!.getRow('P1-0')).to.equal(latestRow);
          expect(getCachedP1Rows()).to.deep.equal([latestRow, apiRef.current!.getRow('P1-1')]);
        });

        it('should keep the group loading when the replaced request lands first', async () => {
          const { replacedRequest, latestRequest, getCachedP1Rows } =
            await renderWithReplacedRequest();

          await act(async () => replacedRequest.resolve());

          expect(apiRef.current!.getRow('P1-0')).to.equal(null);
          expect(getCachedP1Rows()).to.deep.equal([]);
          expect(apiRef.current!.state.dataSource.loading.P1).to.equal(true);

          await act(async () => latestRequest.resolve());
          await waitFor(() => expect(apiRef.current!.getRow('P1-0')).not.to.equal(null));
          expect(apiRef.current!.state.dataSource.loading.P1).to.equal(undefined);
        });
      });

      describe('concurrent root requests', () => {
        // Loaded rows in the range are revalidated, like a polling tick does. Skeleton rows are requested.
        const revalidateRootRows = (lastRowIndex: number, firstRowIndex = 0) => {
          act(() => {
            apiRef.current!.publishEvent('renderedRowsIntervalChange', {
              firstRowIndex,
              lastRowIndex,
              firstColumnIndex: 0,
              lastColumnIndex: 0,
            });
            // Runs the throttled handler, then the debounced fetch it queues
            vi.advanceTimersByTime(1);
          });
        };

        const settleRequests = async (requests: DeferredRequest[]) => {
          await act(async () => {
            requests.forEach((request) => request.resolve());
            await vi.advanceTimersByTimeAsync(0);
          });
        };

        it('should apply a root page response that lands after a cached revalidation of another page', async () => {
          render(
            <TestConcurrentRequests
              treeRows={threePagesTreeRows}
              deferRequest={(params) => isRootRequest(params) && (params.start as number) > 0}
              dataSourceCache={undefined}
              defaultGroupingExpansionDepth={0}
              lazyLoadingRequestThrottleMs={0}
            />,
          );
          // The first page is loaded and cached, the next one is held back
          await waitFor(() => {
            expect(deferredRequests.some((request) => request.params.start === 10)).to.equal(true);
          });
          expect(apiRef.current!.getRow('R9')).to.equal(null);

          vi.useFakeTimers();
          onTestFinished(() => {
            vi.useRealTimers();
          });
          revalidateRootRows(5);

          await settleRequests(deferredRequests.splice(0));

          expect(apiRef.current!.getRow('R9')).not.to.equal(null);
        });

        it('should not request again a root page whose request is in flight', async () => {
          const onFetchRows = vi.fn();
          render(
            <TestConcurrentRequests
              treeRows={threePagesTreeRows}
              deferRequest={(params) => isRootRequest(params) && (params.start as number) > 0}
              onFetchRows={onFetchRows}
              defaultGroupingExpansionDepth={0}
              lazyLoadingRequestThrottleMs={0}
            />,
          );
          const countSecondPageRequests = () =>
            onFetchRows.mock.calls.filter(([params]) => params.start === 10).length;
          await waitFor(() => expect(countSecondPageRequests()).to.equal(1));

          vi.useFakeTimers();
          onTestFinished(() => {
            vi.useRealTimers();
          });
          // The rendered rows now end in the skeleton rows of the page that is loading
          revalidateRootRows(15);
          expect(countSecondPageRequests()).to.equal(1);

          await settleRequests(deferredRequests.splice(0));
          expect(apiRef.current!.getRow('R9')).not.to.equal(null);

          // The page can be requested again once its request has settled
          revalidateRootRows(16, 12);
          expect(countSecondPageRequests()).to.equal(2);
        });
      });
    });
  });

  describe('Infinite loading', () => {
    beforeEach(() => {
      // override rowCount
      transformGetRowsResponse = (response) => ({ ...response, rowCount: -1 });
    });

    it('should not render skeleton rows if rowCount is unknown', async () => {
      render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // The 11th row should not exist
      expect(() => getRow(10)).to.throw();
    });

    it('should make a new data source request in infinite loading mode once the bottom row is reached', async () => {
      render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // reset the spy call count
      fetchRowsSpy.mockClear();

      // make one small and one big scroll that makes sure that the bottom of the grid window is reached
      await act(async () => {
        apiRef.current?.scrollToIndexes({ rowIndex: 1 });
      });
      await act(async () => {
        apiRef.current?.scrollToIndexes({ rowIndex: 9 });
      });

      // Only one additional fetch should have been made
      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(1);
      });
    });

    it('should keep the row provided in a replace update when more rows are loaded', async () => {
      render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      const firstRowId = apiRef.current!.getAllRowIds()[0];
      const original = apiRef.current!.getRow(firstRowId);
      const replacement = { ...original };
      await act(async () => apiRef.current?.updateRows([{ _action: 'replace', row: replacement }]));

      // The object provided in the envelope is stored verbatim.
      expect(apiRef.current?.getRow(firstRowId)).to.equal(replacement);

      // reset the spy call count
      fetchRowsSpy.mockClear();

      // make one small and one big scroll that makes sure that the bottom of the grid window is reached
      await act(async () => {
        apiRef.current?.scrollToIndexes({ rowIndex: 1 });
      });
      await act(async () => {
        apiRef.current?.scrollToIndexes({ rowIndex: 9 });
      });

      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(1);
      });
      await waitFor(() => expect(getRow(10)).not.to.be.undefined);

      // Loading the next rows through infinite scroll does not touch the replaced row.
      expect(apiRef.current?.getRow(firstRowId)).to.equal(replacement);
    });

    it('should make a new data source request when there is not enough rows to cover the viewport height', async () => {
      render(
        <TestDataSourceLazyLoader
          initialState={{
            pagination: { paginationModel: { page: 0, pageSize: 2 } },
          }}
        />,
      );

      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(3); // grid is 4 rows high and the threshold is 60px, so 3 pages are loaded
      });
      const lastSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      expect(lastSearchParams.get('end')).to.equal('5'); // 6th row
    });

    it('should request the rows after the last row when `scrollEndThreshold` is larger than the rendered rows buffer', async () => {
      // See https://github.com/mui/mui-x/issues/16747
      render(<TestDataSourceLazyLoader disableVirtualization={false} scrollEndThreshold={400} />);

      // 10 rows are 500px high and the viewport is 200px high, so the trigger is within the visible area.
      // The last row is further away than the rendered rows buffer, but the new fetch is triggered anyway.
      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(2);
      });
      expect(() => getRow(9)).to.throw();
      const lastSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      expect(lastSearchParams.get('start')).to.equal('10');
      expect(lastSearchParams.get('end')).to.equal('19');

      // 20 rows are 1000px high, so the trigger is outside of the visible area.
      await actSleep(100);
      expect(fetchRowsSpy.mock.calls.length).to.equal(2);
    });

    it('should stop making data source requests if the new rows were not added on the last call', async () => {
      render(
        <TestDataSourceLazyLoader
          mockServerRowCount={2}
          initialState={{
            pagination: { paginationModel: { page: 0, pageSize: 2 } },
          }}
        />,
      );
      await waitFor(() => {
        expect(fetchRowsSpy.mock.calls.length).to.equal(2);
      });
      const lastSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      // 3rd and 4th row were requested but not added
      expect(lastSearchParams.get('start')).to.equal('2');
      expect(lastSearchParams.get('end')).to.equal('3');
    });

    it('should reset the scroll position when sorting is applied', async () => {
      render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 9 }));

      // wait until the rows are rendered
      await waitFor(() => expect(getRow(10)).not.to.be.undefined);

      const beforeSortingSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      // last row is not the first page anymore
      expect(beforeSortingSearchParams.get('end')).not.to.equal('9');

      await act(async () => apiRef.current?.sortColumn(mockServer.columns[0].field, 'asc'));

      const afterSortingSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      // last row is the end of the first page
      expect(afterSortingSearchParams.get('end')).to.equal('9');
    });

    it('should reset the scroll position when filter is applied', async () => {
      render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      await act(async () => apiRef.current?.scrollToIndexes({ rowIndex: 9 }));

      // wait until the rows are rendered
      await waitFor(() => expect(getRow(10)).not.to.be.undefined);

      const beforeFilteringSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      // last row is not the first page anymore
      expect(beforeFilteringSearchParams.get('end')).not.to.equal('9');

      await act(async () => {
        apiRef.current?.setFilterModel({
          items: [
            {
              field: mockServer.columns[0].field,
              value: '0',
              operator: 'contains',
            },
          ],
        });
      });

      const afterFilteringSearchParams = new URL(fetchRowsSpy.mock.lastCall?.[0]).searchParams;
      // last row is the end of the first page
      expect(afterFilteringSearchParams.get('end')).to.equal('9');
    });

    it('should not fetch more rows when the data source reports hasNextPage: false', async () => {
      // The first page is the final page: fewer rows than the page size, unknown row
      // count, and no next page available.
      transformGetRowsResponse = (response) => ({
        ...response,
        rowCount: -1,
        pageInfo: { hasNextPage: false },
      });

      // 2 rows with a page size of 2 do not fill the 4-row viewport, so the scroll-end
      // trigger is immediately within the threshold. Without honoring `hasNextPage`, the
      // grid makes a second (wasted) request to try to fill the viewport (see "should stop
      // making data source requests if the new rows were not added on the last call").
      // `hasNextPage: false` must prevent that second request.
      render(
        <TestDataSourceLazyLoader
          mockServerRowCount={2}
          initialState={{ pagination: { paginationModel: { page: 0, pageSize: 2 } } }}
        />,
      );

      // wait until the first page is rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // give the scroll-end intersection observer time to (incorrectly) fire a second fetch
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
      });

      // only the initial page was fetched; the wasted second request was suppressed
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });

    it('should resume fetching after a query change once hasNextPage is true again', async () => {
      let isFirstResponse = true;
      transformGetRowsResponse = (response) => ({
        ...response,
        rowCount: -1,
        // the initial response reports no next page, subsequent ones report more pages
        pageInfo: { hasNextPage: !isFirstResponse },
      });

      render(<TestDataSourceLazyLoader mockServerRowCount={100} />);

      // wait until the initial response (hasNextPage: false) is fully processed
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // subsequent responses now report that more pages are available
      isFirstResponse = false;
      fetchRowsSpy.mockClear();

      // a new query (sorting) re-queries the first page
      await act(async () => {
        apiRef.current?.sortColumn(mockServer.columns[0].field, 'asc');
      });
      await waitFor(() => expect(fetchRowsSpy.mock.calls.length).to.be.at.least(1));

      // scrolling to the bottom fetches the next page again
      fetchRowsSpy.mockClear();
      await act(async () => {
        apiRef.current?.scrollToIndexes({ rowIndex: 9 });
      });
      await waitFor(() => expect(fetchRowsSpy.mock.calls.length).to.be.at.least(1));
    });

    it('should handle an empty result set with hasNextPage: false without extra fetches', async () => {
      transformGetRowsResponse = (response) => ({
        ...response,
        rows: [],
        rowCount: -1,
        pageInfo: { hasNextPage: false },
      });

      render(<TestDataSourceLazyLoader mockServerRowCount={0} />);

      // Only the initial request is made. An empty result set produces no rows and no
      // skeleton rows, so there is no last row to attach the scroll-end trigger to and
      // therefore no further request — and no crash.
      await waitFor(() => expect(fetchRowsSpy.mock.calls.length).to.equal(1));
      expect(() => getRow(0)).to.throw();
    });

    it('should not fetch more rows when paginationMeta reports hasNextPage: false', async () => {
      // Row count stays unknown (infinite loading) and the response carries no pageInfo,
      // but the controlled `paginationMeta` prop signals there is no next page.
      transformGetRowsResponse = (response) => ({ ...response, rowCount: -1 });

      // 2 rows with a page size of 2 do not fill the 4-row viewport, so without honoring
      // `paginationMeta.hasNextPage` the grid would make a second (wasted) request.
      render(
        <TestDataSourceLazyLoader
          mockServerRowCount={2}
          paginationMeta={{ hasNextPage: false }}
          initialState={{ pagination: { paginationModel: { page: 0, pageSize: 2 } } }}
        />,
      );

      // wait until the first page is rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // give the scroll-end intersection observer time to (incorrectly) fire a second fetch
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
      });

      // only the initial page was fetched; the wasted second request was suppressed
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });

    it('should let a controlled paginationMeta.hasNextPage: true override a false response', async () => {
      // The data source response says there are no more pages, but the controlled
      // `paginationMeta` prop says there are — the controlled prop wins.
      transformGetRowsResponse = (response) => ({
        ...response,
        rowCount: -1,
        pageInfo: { hasNextPage: false },
      });

      render(
        <TestDataSourceLazyLoader
          mockServerRowCount={100}
          paginationMeta={{ hasNextPage: true }}
        />,
      );

      // wait until the first page is rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      fetchRowsSpy.mockClear();

      // scrolling to the bottom still fetches the next page despite the false response
      await act(async () => {
        apiRef.current?.scrollToIndexes({ rowIndex: 9 });
      });
      await waitFor(() => expect(fetchRowsSpy.mock.calls.length).to.be.at.least(1));
    });

    it('should honor initialState pagination meta hasNextPage: false', async () => {
      // The responses carry no pageInfo; the "no next page" signal comes solely from
      // initialState and must persist (a missing pageInfo keeps the previous value).
      transformGetRowsResponse = (response) => ({ ...response, rowCount: -1 });

      // 2 rows with a page size of 2 would normally trigger a wasted auto-fill request.
      render(
        <TestDataSourceLazyLoader
          mockServerRowCount={2}
          initialState={{
            pagination: {
              paginationModel: { page: 0, pageSize: 2 },
              meta: { hasNextPage: false },
            },
          }}
        />,
      );

      // wait until the first page is rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // give the scroll-end intersection observer time to (incorrectly) fire a second fetch
      await act(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 200);
        });
      });

      // only the initial page was fetched; initialState suppressed the wasted request
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });

    it('should re-evaluate hasNextPage when the dataSource reference changes', async () => {
      // A new `dataSource` reference is a full restart: the rows and the cache are cleared
      // and the first page is refetched. The previous source reporting no next page says
      // nothing about the new one, which here never sends `pageInfo` at all.
      const createStaticDataSource = (
        onFetch: (params: GridGetRowsParams) => void,
        pageInfo?: { hasNextPage: boolean },
      ): GridDataSource => ({
        getRows: async (params) => {
          onFetch(params);
          const start = Number(params.start ?? 0);
          const end = Number(params.end ?? 9);
          return {
            rows: Array.from({ length: end - start + 1 }, (__, index) => ({ id: start + index })),
            rowCount: -1,
            ...(pageInfo === undefined ? {} : { pageInfo }),
          };
        },
      });

      const exhaustedFetchSpy = vi.fn();
      const silentFetchSpy = vi.fn();
      const exhaustedDataSource = createStaticDataSource(exhaustedFetchSpy, {
        hasNextPage: false,
      });
      const silentDataSource = createStaticDataSource(silentFetchSpy);

      const { setProps } = render(<TestDataSourceLazyLoader dataSource={exhaustedDataSource} />);
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      setProps({ dataSource: silentDataSource });
      await waitFor(() => expect(silentFetchSpy.mock.calls.length).to.be.at.least(1));
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);
      silentFetchSpy.mockClear();

      // scrolling to the bottom must fetch again: the stale `false` from the previous
      // data source must not survive the restart
      await act(async () => {
        apiRef.current?.scrollToIndexes({ rowIndex: 9 });
      });
      await waitFor(() => expect(silentFetchSpy.mock.calls.length).to.be.at.least(1));
    });

    it('should honor a pagination meta update made through the API', async () => {
      // The response reports no next page, then `setPaginationMeta` says otherwise. An
      // explicit update of the pagination meta overrides the response.
      transformGetRowsResponse = (response) => ({
        ...response,
        rowCount: -1,
        pageInfo: { hasNextPage: false },
      });

      render(<TestDataSourceLazyLoader mockServerRowCount={100} />);
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      await act(async () => {
        apiRef.current?.setPaginationMeta({ hasNextPage: true });
      });
      fetchRowsSpy.mockClear();

      await act(async () => {
        apiRef.current?.scrollToIndexes({ rowIndex: 9 });
      });
      await waitFor(() => expect(fetchRowsSpy.mock.calls.length).to.be.at.least(1));
    });
  });

  describe('Row count updates', () => {
    it('should add skeleton rows once the rowCount becomes known', async () => {
      // override rowCount
      transformGetRowsResponse = (response) => ({ ...response, rowCount: undefined });
      const { setProps } = render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // The 11th row should not exist
      expect(() => getRow(10)).to.throw();

      // make the rowCount known
      setProps({ rowCount: 100 });

      // The 11th row should be a skeleton
      await waitFor(() =>
        expect(getRow(10).dataset.id).to.equal('auto-generated-skeleton-row-root-10'),
      );
    });

    it('should reset the grid if the rowCount becomes unknown', async () => {
      // override rowCount
      transformGetRowsResponse = (response) => ({ ...response, rowCount: undefined });
      const { setProps } = render(<TestDataSourceLazyLoader rowCount={100} />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // The 11th row should not exist
      expect(getRow(10).dataset.id).to.equal('auto-generated-skeleton-row-root-10');

      // make the rowCount unknown
      setProps({ rowCount: -1 });

      // The 11th row should not exist
      expect(() => getRow(10)).to.throw();
    });

    it('should reset the grid if the rowCount becomes smaller than the actual row count', async () => {
      // override rowCount
      transformGetRowsResponse = (response) => ({ ...response, rowCount: undefined });
      render(
        <TestDataSourceLazyLoader rowCount={100} paginationModel={{ page: 0, pageSize: 30 }} />,
      );
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // reset the spy call count
      fetchRowsSpy.mockClear();

      // reduce the rowCount to be more than the number of rows
      await act(async () => {
        apiRef.current?.setRowCount(80);
      });
      expect(fetchRowsSpy.mock.calls.length).to.equal(0);

      // reduce the rowCount once more, but now to be less than the number of rows
      await act(async () => {
        apiRef.current?.setRowCount(20);
      });
      await waitFor(() => expect(fetchRowsSpy.mock.calls.length).to.equal(1));
    });

    it('should allow setting the row count via API', async () => {
      // override rowCount
      transformGetRowsResponse = (response) => ({ ...response, rowCount: undefined });
      render(<TestDataSourceLazyLoader />);
      // wait until the rows are rendered
      await waitFor(() => expect(getRow(0)).not.to.be.undefined);

      // The 11th row should not exist
      expect(() => getRow(10)).to.throw();

      // set the rowCount via API
      await act(async () => apiRef.current?.setRowCount(100));

      // wait until the rows are added
      await waitFor(() => expect(getRow(10)).not.to.be.undefined);
      // The 11th row should be a skeleton
      expect(getRow(10).dataset.id).to.equal('auto-generated-skeleton-row-root-10');
    });
  });

  describe('Cache', () => {
    it('should combine cache chunks when possible to reduce the number of requests', async () => {
      const testCache = new TestCache();
      const cacheGetSpy = vi.spyOn(testCache, 'get');
      onTestFinished(() => cacheGetSpy.mockRestore());
      render(<TestDataSourceLazyLoader dataSourceCache={testCache} />);

      await waitFor(() => {
        expect(cacheGetSpy.mock.calls.length).to.be.greaterThan(0);
      });

      cacheGetSpy.mockClear();
      fetchRowsSpy.mockClear();

      act(() => {
        apiRef.current?.dataSource.fetchRows(GRID_ROOT_GROUP_ID, {
          start: 0,
          end: 29,
        });
      });

      await waitFor(() => {
        expect(cacheGetSpy.mock.calls.length).to.equal(3);
      });
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);

      act(() => {
        apiRef.current?.dataSource.fetchRows(GRID_ROOT_GROUP_ID, {
          start: 20,
          end: 29,
        });
      });

      await waitFor(() => {
        expect(cacheGetSpy.mock.calls.length).to.equal(4);
      });
      expect(fetchRowsSpy.mock.calls.length).to.equal(1);
    });
  });
});
