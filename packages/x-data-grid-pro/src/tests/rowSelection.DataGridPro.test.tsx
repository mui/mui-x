import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import {
  getCell,
  getColumnValues,
  getRows,
  includeRowSelection,
  excludeRowSelection,
} from 'test/utils/helperFn';
import { createRenderer, screen, act, fireEvent } from '@mui/internal-test-utils';
import { useGridApiRef, DataGridPro, gridRowSelectionIdsSelector } from '@mui/x-data-grid-pro';
import type {
  GridApi,
  DataGridProProps,
  GridRowSelectionModel,
  GridRowsProp,
  GridColDef,
  GridFilterModel,
} from '@mui/x-data-grid-pro';
import { getBasicGridData } from '@mui/x-data-grid-generator';
import { vi, describe, it, expect } from 'vitest';

function getSelectedRowIds() {
  const hasCheckbox = !!document.querySelector('input[type="checkbox"]');
  return Array.from(getRows())
    .filter((row) => row.classList.contains('Mui-selected'))
    .map((row) =>
      Number(
        row.querySelector(`[role="gridcell"][data-colindex="${hasCheckbox ? 1 : 0}"]`)!.textContent,
      ),
    );
}

describe('<DataGridPro /> - Row selection', () => {
  const { render } = createRenderer();

  let apiRef: RefObject<GridApi | null>;

  function TestDataGridSelection({
    rowLength = 4,
    ...other
  }: Omit<DataGridProProps, 'rows' | 'columns' | 'apiRef'> &
    Partial<Pick<DataGridProProps, 'rows' | 'columns'>> & { rowLength?: number }) {
    apiRef = useGridApiRef();

    const data = React.useMemo(() => getBasicGridData(rowLength, 2), [rowLength]);

    return (
      <div style={{ width: 300, height: 300 }}>
        <DataGridPro {...data} {...other} apiRef={apiRef} disableVirtualization />
      </div>
    );
  }

  const rows: GridRowsProp = [
    {
      hierarchy: ['Sarah'],
      jobTitle: 'Head of Human Resources',
      recruitmentDate: new Date(2020, 8, 12),
      id: 0,
    },
    {
      hierarchy: ['Thomas'],
      jobTitle: 'Head of Sales',
      recruitmentDate: new Date(2017, 3, 4),
      id: 1,
    },
    {
      hierarchy: ['Thomas', 'Robert'],
      jobTitle: 'Sales Person',
      recruitmentDate: new Date(2020, 11, 20),
      id: 2,
    },
    {
      hierarchy: ['Thomas', 'Karen'],
      jobTitle: 'Sales Person',
      recruitmentDate: new Date(2020, 10, 14),
      id: 3,
    },
    {
      hierarchy: ['Thomas', 'Nancy'],
      jobTitle: 'Sales Person',
      recruitmentDate: new Date(2017, 10, 29),
      id: 4,
    },
    {
      hierarchy: ['Thomas', 'Daniel'],
      jobTitle: 'Sales Person',
      recruitmentDate: new Date(2020, 7, 21),
      id: 5,
    },
    {
      hierarchy: ['Thomas', 'Christopher'],
      jobTitle: 'Sales Person',
      recruitmentDate: new Date(2020, 7, 20),
      id: 6,
    },
    {
      hierarchy: ['Thomas', 'Donald'],
      jobTitle: 'Sales Person',
      recruitmentDate: new Date(2019, 6, 28),
      id: 7,
    },
    {
      hierarchy: ['Mary'],
      jobTitle: 'Head of Engineering',
      recruitmentDate: new Date(2016, 3, 14),
      id: 8,
    },
    {
      hierarchy: ['Mary', 'Jennifer'],
      jobTitle: 'Tech lead front',
      recruitmentDate: new Date(2016, 5, 17),
      id: 9,
    },
    {
      hierarchy: ['Mary', 'Jennifer', 'Anna'],
      jobTitle: 'Front-end developer',
      recruitmentDate: new Date(2019, 11, 7),
      id: 10,
    },
    {
      hierarchy: ['Mary', 'Michael'],
      jobTitle: 'Tech lead devops',
      recruitmentDate: new Date(2021, 7, 1),
      id: 11,
    },
    {
      hierarchy: ['Mary', 'Linda'],
      jobTitle: 'Tech lead back',
      recruitmentDate: new Date(2017, 0, 12),
      id: 12,
    },
    {
      hierarchy: ['Mary', 'Linda', 'Elizabeth'],
      jobTitle: 'Back-end developer',
      recruitmentDate: new Date(2019, 2, 22),
      id: 13,
    },
    {
      hierarchy: ['Mary', 'Linda', 'William'],
      jobTitle: 'Back-end developer',
      recruitmentDate: new Date(2018, 4, 19),
      id: 14,
    },
  ];

  const columns: GridColDef[] = [
    { field: 'jobTitle', headerName: 'Job Title', width: 200 },
    {
      field: 'recruitmentDate',
      headerName: 'Recruitment Date',
      type: 'date',
      width: 150,
    },
  ];

  const getTreeDataPath: DataGridProProps['getTreeDataPath'] = (row) => row.hierarchy;

  function TreeDataGrid(props: Partial<DataGridProProps>) {
    apiRef = useGridApiRef();
    return (
      <div style={{ height: 800, width: '100%' }}>
        <DataGridPro
          apiRef={apiRef}
          treeData
          rows={rows}
          columns={columns}
          getTreeDataPath={getTreeDataPath}
          checkboxSelection
          {...props}
        />
      </div>
    );
  }

  // Context: https://github.com/mui/mui-x/pull/15509#discussion_r1878082687
  it('should keep the selection on the clicked row if selection range is deselected', async () => {
    const { user } = render(<TestDataGridSelection />);
    await user.click(getCell(0, 1));
    await user.keyboard('{Shift>}');
    await user.click(getCell(2, 1));
    await user.keyboard('{/Shift}');
    expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);
    await user.click(getCell(1, 1));
    expect(getSelectedRowIds()).to.deep.equal([1]);
  });

  it('should restart the Shift + arrow keys range when a row of the range moves', async () => {
    const { user } = render(<TestDataGridSelection rowLength={6} />);
    await user.click(getCell(2, 0));
    await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
    expect(apiRef.current?.getSelectedRows()).to.have.keys([2, 3]);

    // Row 3 moves below row 4, row 4 is now between the anchor and the focused row
    await act(async () => apiRef.current?.setRowIndex(3, 4));

    await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
    // The range restarts from row 3 instead of selecting row 4, which the user never went over
    expect(apiRef.current?.getSelectedRows()).to.have.keys([2, 3, 5]);
  });

  it('should extend the Shift + navigation keys range up to the pinned rows', async () => {
    const { user } = render(
      <TestDataGridSelection
        rowLength={4}
        pinnedRows={{ top: [{ id: 'top' }], bottom: [{ id: 'bottom' }] }}
      />,
    );
    // Row 1, the top pinned row is the first row of the DOM
    await user.click(getCell(2, 0));
    // The focus moves to the bottom pinned row
    await user.keyboard('{Shift>}[End]{/Shift}');
    expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3]);

    // The focus moves from the bottom pinned row to the top pinned row
    await user.keyboard('{Shift>}[Home]{/Shift}');
    expect(apiRef.current?.getSelectedRows()).to.have.keys([0, 1]);
  });

  it('should restart the Shift + arrow keys range when a controlled selection changed after Shift + click', async () => {
    function ControlledGrid() {
      const [rowSelectionModel, setRowSelectionModel] = React.useState<GridRowSelectionModel>(
        includeRowSelection([]),
      );
      return (
        <TestDataGridSelection
          rowLength={8}
          rowSelectionModel={rowSelectionModel}
          onRowSelectionModelChange={setRowSelectionModel}
        />
      );
    }
    const { user } = render(<ControlledGrid />);
    await user.click(getCell(1, 0));
    await user.keyboard('{Shift>}');
    await user.click(getCell(3, 0));
    await user.keyboard('{/Shift}');
    expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3]);

    await act(async () => apiRef.current?.selectRow(6));
    await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
    expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 6]);
  });

  it('should continue the Shift + click range of a controlled selection with Shift + arrow keys', async () => {
    function ControlledGrid() {
      const [rowSelectionModel, setRowSelectionModel] = React.useState<GridRowSelectionModel>(
        includeRowSelection([]),
      );
      return (
        <TestDataGridSelection
          rowLength={8}
          rowSelectionModel={rowSelectionModel}
          onRowSelectionModelChange={setRowSelectionModel}
        />
      );
    }
    const { user } = render(<ControlledGrid />);
    await user.click(getCell(1, 0));
    await user.keyboard('{Shift>}');
    await user.click(getCell(3, 0));
    await user.keyboard('{/Shift}');
    expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3]);

    // The range shrinks, then grows above its anchor. A new range from row 3 would keep rows 2 and 3 selected.
    await user.keyboard('{Shift>}[ArrowUp][ArrowUp][ArrowUp]{/Shift}');
    expect(apiRef.current?.getSelectedRows()).to.have.keys([0, 1]);
  });

  it('should keep the previously selected tree data parent selected if it becomes leaf after filtering', async () => {
    const { user } = render(<TreeDataGrid defaultGroupingExpansionDepth={-1} density="compact" />);

    await user.click(
      screen.getByRole('checkbox', {
        name: /select all rows/i,
      }),
    );

    expect(apiRef.current?.getSelectedRows()).to.have.length(15);

    await act(async () => {
      apiRef.current?.setFilterModel({
        items: [
          {
            field: 'jobTitle',
            value: 'Head of Sales',
            operator: 'equals',
          },
        ],
      });
    });

    expect(apiRef.current?.getSelectedRows()).to.have.keys([1]);
  });

  // Context: https://github.com/mui/mui-x/issues/15045
  it('should not throw when using `isRowSelectable` and `keepNonExistentRowsSelected`', async () => {
    function TestDataGrid() {
      const [gridRows, setRows] = React.useState(rows);
      const onFilterChange = React.useCallback(
        (filterModel: GridFilterModel) => {
          if (filterModel.items?.length === 0) {
            return;
          }

          const filteredRows = rows.filter((row) => {
            return row.jobTitle.includes(filterModel.items[0].value);
          });
          setRows(filteredRows);
        },
        [setRows],
      );
      return (
        <TreeDataGrid
          defaultGroupingExpansionDepth={-1}
          isRowSelectable={() => true}
          rows={gridRows}
          onFilterModelChange={onFilterChange}
          keepNonExistentRowsSelected
          rowSelectionPropagation={{ parents: false, descendants: false }}
        />
      );
    }
    const { user } = render(<TestDataGrid />);

    // Select `Thomas`
    await user.click(
      screen.getAllByRole('checkbox', {
        name: /select row/i,
      })[1],
    );

    expect(apiRef.current?.getSelectedRows()).to.have.length(1);
    expect(Array.from(apiRef.current!.getSelectedRows())[0][0]).to.equal(1);

    await act(async () => {
      apiRef.current?.setFilterModel({
        items: [{ field: 'jobTitle', value: 'Head of Human Resources', operator: 'contains' }],
      });
    });

    expect(apiRef.current?.getSelectedRows()).to.have.length(1);
    expect(Array.from(apiRef.current!.getSelectedRows())[0][0]).to.equal(1);
  });

  // Context: https://github.com/mui/mui-x/issues/15068
  it('should not call `onRowSelectionModelChange` when adding a new row', async () => {
    const onRowSelectionModelChange = vi.fn();
    const { setProps } = render(
      <TreeDataGrid onRowSelectionModelChange={onRowSelectionModelChange} />,
    );

    await act(async () => {
      setProps({ rows: [...rows, { id: 15, hierarchy: ['New'], jobTitle: 'Test Job' }] });
    });

    expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
  });

  it('should put the parent into indeterminate if some but not all the children are selected', async () => {
    const { user } = render(<TreeDataGrid defaultGroupingExpansionDepth={-1} density="compact" />);

    await user.click(getCell(2, 0).querySelector('input')!);
    expect(getCell(1, 0).querySelector('input')!).to.have.attr('data-indeterminate', 'true');
  });

  // Context: https://github.com/mui/mui-x/issues/14859
  it('should not throw when controlling a selection model', () => {
    function TestDataGrid() {
      const [rowSelectionModel, setRowSelectionModel] = React.useState<GridRowSelectionModel>(
        includeRowSelection([]),
      );
      return (
        <TreeDataGrid
          rowSelectionModel={rowSelectionModel}
          onRowSelectionModelChange={setRowSelectionModel}
        />
      );
    }
    expect(() => {
      render(<TestDataGrid />);
    }).not.to.throw();
  });

  describe('prop: checkboxSelectionVisibleOnly = false', () => {
    it('should select all rows of all pages if no row is selected', async () => {
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          initialState={{ pagination: { paginationModel: { pageSize: 2 } } }}
          pagination
          pageSizeOptions={[2]}
        />,
      );
      const selectAllCheckbox: HTMLInputElement = screen.getByRole('checkbox', {
        name: /select all rows/i,
      });
      await user.click(selectAllCheckbox);
      expect(apiRef.current?.getSelectedRows()).to.have.length(4);
      expect(selectAllCheckbox.checked).to.equal(true);
    });

    it('should select all rows of all the pages if 1 row of another page is selected', async () => {
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          initialState={{ pagination: { paginationModel: { pageSize: 2 } } }}
          pagination
          pageSizeOptions={[2]}
        />,
      );
      await user.click(getCell(0, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0]);
      await user.click(screen.getByRole('button', { name: /next page/i }));
      const selectAllCheckbox: HTMLInputElement = screen.getByRole('checkbox', {
        name: /select all rows/i,
      });
      await user.click(selectAllCheckbox);
      expect(apiRef.current?.getSelectedRows()).to.have.length(4);
      expect(selectAllCheckbox.checked).to.equal(true);
    });

    it('should select all visible rows if pagination is not enabled', async () => {
      const rowLength = 10;

      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          checkboxSelectionVisibleOnly={false}
          rowLength={rowLength}
        />,
      );

      const selectAllCheckbox: HTMLInputElement = screen.getByRole('checkbox', {
        name: /select all rows/i,
      });
      await user.click(selectAllCheckbox);
      expect(apiRef.current?.getSelectedRows()).to.have.length(rowLength);
      expect(selectAllCheckbox.checked).to.equal(true);
    });

    it('should set the header checkbox in a indeterminate state when some rows of other pages are not selected', async () => {
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          checkboxSelectionVisibleOnly={false}
          initialState={{ pagination: { paginationModel: { pageSize: 2 } } }}
          pagination
          pageSizeOptions={[2]}
        />,
      );

      const selectAllCheckbox = screen.getByRole('checkbox', {
        name: /select all rows/i,
      });

      await user.click(getCell(0, 0).querySelector('input')!);
      await user.click(getCell(1, 0).querySelector('input')!);
      await user.click(screen.getByRole('button', { name: /next page/i }));
      expect(selectAllCheckbox).to.have.attr('data-indeterminate', 'true');
    });

    it('should not select more than one row when disableMultipleRowSelection = true', async () => {
      const { user } = render(
        <TestDataGridSelection checkboxSelection disableMultipleRowSelection />,
      );
      const input1 = getCell(0, 0).querySelector('input')!;
      await user.click(input1);
      expect(input1.checked).to.equal(true);

      const input2 = getCell(1, 0).querySelector('input')!;
      await user.click(input2);
      expect(input1.checked).to.equal(false);
      expect(input2.checked).to.equal(true);
    });
  });

  describe('prop: checkboxSelectionVisibleOnly = true', () => {
    it('should throw a console error if used without pagination', () => {
      expect(() => {
        render(
          <TestDataGridSelection checkboxSelection checkboxSelectionVisibleOnly rowLength={100} />,
        );
      }).toErrorDev(
        'MUI X: The `checkboxSelectionVisibleOnly` prop has no effect when the pagination is not enabled.',
      );
    });

    it('should select all the rows of the current page if no row of the current page is selected', async () => {
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          checkboxSelectionVisibleOnly
          initialState={{ pagination: { paginationModel: { pageSize: 2 } } }}
          pagination
          pageSizeOptions={[2]}
        />,
      );

      await user.click(getCell(0, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0]);
      await user.click(screen.getByRole('button', { name: /next page/i }));
      const selectAllCheckbox: HTMLInputElement = screen.getByRole('checkbox', {
        name: /select all rows/i,
      });
      await user.click(selectAllCheckbox);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0, 2, 3]);
      expect(selectAllCheckbox.checked).to.equal(true);
    });

    it('should select all the rows of the current page if 1 row of the current page is selected', async () => {
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          initialState={{ pagination: { paginationModel: { pageSize: 2 } } }}
          pagination
          checkboxSelectionVisibleOnly
          pageSizeOptions={[2]}
        />,
      );

      await user.click(getCell(0, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0]);
      await user.click(screen.getByRole('button', { name: /next page/i }));
      await user.click(getCell(2, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0, 2]);
      const selectAllCheckbox: HTMLInputElement = screen.getByRole('checkbox', {
        name: /select all rows/i,
      });
      await user.click(selectAllCheckbox);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0, 2, 3]);
      expect(selectAllCheckbox.checked).to.equal(true);
    });

    it('should only unselect the rows of the current page when pressing Escape', async () => {
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          initialState={{ pagination: { paginationModel: { pageSize: 2 } } }}
          pagination
          checkboxSelectionVisibleOnly
          pageSizeOptions={[2]}
        />,
      );

      await user.click(getCell(0, 0).querySelector('input')!);
      await user.click(screen.getByRole('button', { name: /next page/i }));
      await user.click(getCell(2, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0, 2]);

      await user.keyboard('[Escape]');
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0]);
    });

    it('should not set the header checkbox in a indeterminate state when some rows of other pages are not selected', async () => {
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          initialState={{ pagination: { paginationModel: { pageSize: 2 } } }}
          pagination
          pageSizeOptions={[2]}
        />,
      );

      await user.click(getCell(0, 0));
      await user.click(getCell(1, 0));
      await user.click(screen.getByRole('button', { name: /next page/i }));
      const selectAllCheckbox = screen.getByRole('checkbox', {
        name: /select all rows/i,
      });
      expect(selectAllCheckbox).to.have.attr('data-indeterminate', 'false');
    });

    it('should allow to select all the current page rows when props.paginationMode="server"', async () => {
      function TestDataGridSelectionServerSide({
        rowLength = 4,
      }: Omit<DataGridProProps, 'rows' | 'columns' | 'apiRef'> &
        Partial<Pick<DataGridProProps, 'rows' | 'columns'>> & { rowLength?: number }) {
        apiRef = useGridApiRef();
        const paginationModel = { pageSize: 2, page: 1 };

        const data = React.useMemo(() => getBasicGridData(rowLength, 2), [rowLength]);

        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPro
              {...data}
              rows={data.rows.slice(
                paginationModel.pageSize * paginationModel.page,
                paginationModel.pageSize * (paginationModel.page + 1),
              )}
              checkboxSelection
              checkboxSelectionVisibleOnly
              initialState={{ pagination: { paginationModel } }}
              pagination
              paginationMode="server"
              pageSizeOptions={[2]}
              apiRef={apiRef}
              rowCount={rowLength}
              disableVirtualization
            />
          </div>
        );
      }
      const { user } = render(<TestDataGridSelectionServerSide />);

      const selectAllCheckbox = screen.getByRole('checkbox', {
        name: /select all rows/i,
      });

      await user.click(selectAllCheckbox);
      expect(apiRef.current?.getSelectedRows()).to.have.length(2);
    });

    // https://github.com/mui/mui-x/issues/14074
    it('should select all the rows of the current page keeping the previously selected rows when a filter is applied', async () => {
      const { user } = render(
        <TestDataGridSelection
          rowLength={50}
          checkboxSelection
          checkboxSelectionVisibleOnly
          initialState={{
            pagination: { paginationModel: { pageSize: 2 } },
            filter: {
              filterModel: {
                items: [
                  {
                    field: 'currencyPair',
                    value: 'usd',
                    operator: 'contains',
                  },
                ],
              },
            },
          }}
          pagination
          pageSizeOptions={[2]}
        />,
      );

      await user.click(getCell(0, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0]);
      await user.click(screen.getByRole('button', { name: /next page/i }));
      const selectAllCheckbox: HTMLInputElement = screen.getByRole('checkbox', {
        name: /select all rows/i,
      });
      await user.click(selectAllCheckbox);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0, 3, 4]);
      expect(selectAllCheckbox.checked).to.equal(true);
    });
  });

  describe('prop: rowSelectionPropagation = { descendants: false, parents: false }', () => {
    function SelectionPropagationGrid(props: Partial<DataGridProProps>) {
      return (
        <TreeDataGrid rowSelectionPropagation={{ descendants: false, parents: false }} {...props} />
      );
    }

    it('should not auto select parents when controlling row selection model', () => {
      const onRowSelectionModelChange = vi.fn();
      render(
        <SelectionPropagationGrid
          rowSelectionModel={includeRowSelection([2, 3, 4, 5, 6, 7])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
    });

    it('should select the parent only when selecting it', async () => {
      const { user } = render(<SelectionPropagationGrid />);

      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1]);
    });

    it('should deselect the parent only when deselecting it', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(1, 0).querySelector('input')!);
      await user.click(getCell(2, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2]);
      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([2]);
    });

    it('should not auto select the parent if all the children are selected', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(2, 0).querySelector('input')!);
      await user.click(getCell(3, 0).querySelector('input')!);
      await user.click(getCell(4, 0).querySelector('input')!);
      await user.click(getCell(5, 0).querySelector('input')!);
      await user.click(getCell(6, 0).querySelector('input')!);
      await user.click(getCell(7, 0).querySelector('input')!);
      // The parent row (Thomas, id: 1) should not be among the selected rows
      expect(apiRef.current?.getSelectedRows()).to.have.keys([2, 3, 4, 5, 6, 7]);
    });

    it('should not deselect selected parent if one of the children is deselected', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(1, 0).querySelector('input')!);
      await user.click(getCell(2, 0).querySelector('input')!);
      await user.click(getCell(3, 0).querySelector('input')!);
      await user.click(getCell(4, 0).querySelector('input')!);
      await user.click(getCell(5, 0).querySelector('input')!);
      await user.click(getCell(6, 0).querySelector('input')!);
      await user.click(getCell(7, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 5, 6, 7]);
      await user.click(getCell(2, 0).querySelector('input')!);
      // The parent row (Thomas, id: 1) should still be among the selected rows
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 3, 4, 5, 6, 7]);
    });

    it('should select only the unwrapped rows when clicking "Select All" checkbox', async () => {
      const { user } = render(<SelectionPropagationGrid />);

      await user.click(screen.getByRole('checkbox', { name: /select all rows/i }));
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0, 1, 8]);
    });

    it('should deselect only the unwrapped rows when clicking "Select All" checkbox', async () => {
      const { user } = render(<SelectionPropagationGrid />);

      await user.click(screen.getByRole('checkbox', { name: /select all rows/i }));
      expect(apiRef.current?.getSelectedRows()).to.have.keys([0, 1, 8]);
      await user.click(screen.getByRole('checkbox', { name: /select all rows/i }));
      expect(apiRef.current?.getSelectedRows().size).to.equal(0);
    });

    it('should not auto select the parent when all the children are selected using controlled row selection model', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { setProps } = render(
        <SelectionPropagationGrid
          rowSelectionModel={includeRowSelection([])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
      act(() => {
        setProps({ rowSelectionModel: includeRowSelection([2, 3, 4, 5, 6, 7]) });
      });
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
    });

    it('should not auto select descendants when a parent is selected using controlled row selection model', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { setProps } = render(
        <SelectionPropagationGrid
          rowSelectionModel={includeRowSelection([])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
      act(() => {
        setProps({ rowSelectionModel: includeRowSelection([1]) });
      });
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
    });
  });

  describe('prop: rowSelectionPropagation = { descendants: true, parents: false }', () => {
    function SelectionPropagationGrid(props: Partial<DataGridProProps>) {
      return (
        <TreeDataGrid rowSelectionPropagation={{ descendants: true, parents: false }} {...props} />
      );
    }

    it('should select all the children when selecting a parent', async () => {
      const { user } = render(<SelectionPropagationGrid />);

      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 5, 6, 7]);
    });

    it('should deselect all the children when deselecting a parent', async () => {
      const { user } = render(<SelectionPropagationGrid />);

      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 5, 6, 7]);
      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows().size).to.equal(0);
    });

    it('should not auto select the parent if all the children are selected', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(2, 0).querySelector('input')!);
      await user.click(getCell(3, 0).querySelector('input')!);
      await user.click(getCell(4, 0).querySelector('input')!);
      await user.click(getCell(5, 0).querySelector('input')!);
      await user.click(getCell(6, 0).querySelector('input')!);
      await user.click(getCell(7, 0).querySelector('input')!);
      // The parent row (Thomas, id: 1) should not be among the selected rows
      expect(apiRef.current?.getSelectedRows()).to.have.keys([2, 3, 4, 5, 6, 7]);
    });

    it('should not deselect selected parent if one of the children is deselected', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 5, 6, 7]);
      await user.click(getCell(2, 0).querySelector('input')!);
      // The parent row (Thomas, id: 1) should still be among the selected rows
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 3, 4, 5, 6, 7]);
    });

    it('should select all the nested rows when clicking "Select All" checkbox', async () => {
      const { user } = render(<SelectionPropagationGrid />);

      await user.click(screen.getByRole('checkbox', { name: /select all rows/i }));
      expect(apiRef.current?.getSelectedRows().size).to.equal(15);
    });

    it('should deselect all the nested rows when clicking "Select All" checkbox', async () => {
      const { user } = render(<SelectionPropagationGrid />);

      await user.click(screen.getByRole('checkbox', { name: /select all rows/i }));
      expect(apiRef.current?.getSelectedRows().size).to.equal(15);
      await user.click(screen.getByRole('checkbox', { name: /select all rows/i }));
      expect(apiRef.current?.getSelectedRows().size).to.equal(0);
    });

    it('should not auto select the parent when all the children are selected using controlled row selection model', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { setProps } = render(
        <SelectionPropagationGrid
          rowSelectionModel={includeRowSelection([])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
      act(() => {
        setProps({ rowSelectionModel: includeRowSelection([2, 3, 4, 5, 6, 7]) });
      });
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
    });

    it('should auto select descendants when a parent is selected using controlled row selection model', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { setProps } = render(
        <SelectionPropagationGrid
          rowSelectionModel={includeRowSelection([])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
      act(() => {
        setProps({ rowSelectionModel: includeRowSelection([1]) });
      });
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(1);
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([1, 2, 3, 4, 5, 6, 7]),
      );
    });

    describe('prop: isRowSelectable', () => {
      it("should not select a parent or it's descendants if not allowed", () => {
        render(
          <SelectionPropagationGrid
            defaultGroupingExpansionDepth={-1}
            density="compact"
            isRowSelectable={(params) => params.id !== 1}
          />,
        );

        fireEvent.click(getCell(1, 0).querySelector('input')!);
        expect(apiRef.current?.getSelectedRows().size).to.equal(0);
      });

      it('should not auto-select a descendant if not allowed', async () => {
        const { user } = render(
          <SelectionPropagationGrid
            defaultGroupingExpansionDepth={-1}
            density="compact"
            isRowSelectable={(params) => params.id !== 2}
          />,
        );

        await user.click(getCell(1, 0).querySelector('input')!);
        expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 3, 4, 5, 6, 7]);
      });
    });
  });

  describe('prop: rowSelectionPropagation = { descendants: false, parents: true }', () => {
    function SelectionPropagationGrid(props: Partial<DataGridProProps>) {
      return (
        <TreeDataGrid rowSelectionPropagation={{ descendants: false, parents: true }} {...props} />
      );
    }

    it('should select the parents at every level when a Shift + arrow keys range selects the last children', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );
      await user.click(getCell(10, 0).querySelector('input')!);
      await user.click(getCell(11, 0).querySelector('input')!);
      await user.click(getCell(13, 2));
      expect(apiRef.current?.getSelectedRows()).to.have.keys([9, 10, 11, 13]);

      await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
      expect(apiRef.current?.getSelectedRows()).to.have.keys([8, 9, 10, 11, 12, 13, 14]);
    });

    it('should unselect the parent when a Shift + arrow keys range unselects some of the children', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );
      await user.click(getCell(2, 2));
      await user.keyboard(
        '{Shift>}[ArrowDown][ArrowDown][ArrowDown][ArrowDown][ArrowDown]{/Shift}',
      );
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 5, 6, 7]);
      await user.click(getCell(8, 2));
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 5, 6, 7, 8]);

      // The range unselects the rows because it starts from a row that was unselected
      await user.keyboard('{Shift>}[Space][ArrowUp][ArrowUp]{/Shift}');
      expect(apiRef.current?.getSelectedRows()).to.have.keys([2, 3, 4, 5]);
    });

    it('should auto select parents when controlling row selection model', () => {
      const onRowSelectionModelChange = vi.fn();
      render(
        <SelectionPropagationGrid
          rowSelectionModel={includeRowSelection([2, 3, 4, 5, 6, 7])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(3);
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([2, 3, 4, 5, 6, 7, 1]),
      );
    });

    it('should select the parent only when selecting it', async () => {
      const { user } = render(<SelectionPropagationGrid />);

      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1]);
    });

    it('should deselect the parent only when deselecting it', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(1, 0).querySelector('input')!);
      await user.click(getCell(2, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2]);
      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([2]);
    });

    it('should auto select the parent if all the children are selected', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(2, 0).querySelector('input')!);
      await user.click(getCell(3, 0).querySelector('input')!);
      await user.click(getCell(4, 0).querySelector('input')!);
      await user.click(getCell(5, 0).querySelector('input')!);
      await user.click(getCell(6, 0).querySelector('input')!);
      await user.click(getCell(7, 0).querySelector('input')!);
      // The parent row (Thomas, id: 1) should be among the selected rows
      expect(apiRef.current?.getSelectedRows()).to.have.keys([2, 3, 4, 5, 6, 7, 1]);
    });

    it('should deselect selected parent if one of the children is deselected', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(2, 0).querySelector('input')!);
      await user.click(getCell(3, 0).querySelector('input')!);
      await user.click(getCell(4, 0).querySelector('input')!);
      await user.click(getCell(5, 0).querySelector('input')!);
      await user.click(getCell(6, 0).querySelector('input')!);
      await user.click(getCell(7, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([2, 3, 4, 5, 6, 7, 1]);
      await user.click(getCell(2, 0).querySelector('input')!);
      // The parent row (Thomas, id: 1) should not be among the selected rows
      expect(apiRef.current?.getSelectedRows()).to.have.keys([3, 4, 5, 6, 7]);
    });

    it('should auto select the parent when all the children are selected using controlled row selection model', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { setProps } = render(
        <SelectionPropagationGrid
          rowSelectionModel={includeRowSelection([])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
      act(() => {
        setProps({ rowSelectionModel: includeRowSelection([2, 3, 4, 5, 6, 7]) });
      });
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(1);
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([2, 3, 4, 5, 6, 7, 1]),
      );
    });

    it('should not auto select descendants when a parent is selected using controlled row selection model', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { setProps } = render(
        <SelectionPropagationGrid
          rowSelectionModel={includeRowSelection([])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
      act(() => {
        setProps({ rowSelectionModel: includeRowSelection([1]) });
      });
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
    });

    describe('prop: isRowSelectable', () => {
      it('should not auto select a parent if not allowed', async () => {
        const { user } = render(
          <SelectionPropagationGrid
            defaultGroupingExpansionDepth={-1}
            density="compact"
            isRowSelectable={(params) => params.id !== 1}
          />,
        );

        await user.click(getCell(2, 0).querySelector('input')!);
        await user.click(getCell(3, 0).querySelector('input')!);
        await user.click(getCell(4, 0).querySelector('input')!);
        await user.click(getCell(5, 0).querySelector('input')!);
        await user.click(getCell(6, 0).querySelector('input')!);
        await user.click(getCell(7, 0).querySelector('input')!);
        // The parent row (Thomas, id: 1) should still not be among the selected rows
        expect(apiRef.current?.getSelectedRows()).to.have.keys([2, 3, 4, 5, 6, 7]);
      });
    });
  });

  describe('prop: rowSelectionPropagation = { descendants: true, parents: true }', () => {
    function SelectionPropagationGrid(props: Partial<DataGridProProps>) {
      return (
        <TreeDataGrid rowSelectionPropagation={{ descendants: true, parents: true }} {...props} />
      );
    }

    it('should select all the children when selecting a parent', async () => {
      const { user } = render(<SelectionPropagationGrid />);

      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 5, 6, 7]);
    });

    it('should deselect all the children when deselecting a parent', async () => {
      const { user } = render(<SelectionPropagationGrid />);

      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 5, 6, 7]);
      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows().size).to.equal(0);
    });

    it.each([
      ['', {}],
      [' with isRowSelectable', { isRowSelectable: () => true }],
    ])(
      'should unselect the children of a collapsed parent when pressing Escape%s',
      async (_, props) => {
        const handleKeyDown = vi.fn();
        const { user } = render(
          <div onKeyDown={handleKeyDown}>
            <SelectionPropagationGrid {...props} />
          </div>,
        );
        await act(async () => apiRef.current?.selectRow(2));
        expect(apiRef.current?.getSelectedRows()).to.have.keys([2]);
        await act(async () => getCell(0, 1).focus());

        await user.keyboard('[Escape]');
        expect(apiRef.current?.getSelectedRows().size).to.equal(0);
        expect(handleKeyDown.mock.calls.filter(([event]) => event.key === 'Escape')).to.have.length(
          0,
        );
      },
    );

    it('should auto select the parent if all the children are selected', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(9, 0).querySelector('input')!);
      await user.click(getCell(11, 0).querySelector('input')!);
      await user.click(getCell(12, 0).querySelector('input')!);

      // The parent row (Mary, id: 8) should be among the selected rows
      expect(apiRef.current?.getSelectedRows()).to.have.keys([9, 10, 11, 12, 8, 13, 14]);
    });

    it('should update the parent when extending and reducing a range with Shift + arrow keys', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      // Robert, the first child of Thomas
      await user.click(getCell(2, 2));
      await user.keyboard(
        '{Shift>}[ArrowDown][ArrowDown][ArrowDown][ArrowDown][ArrowDown]{/Shift}',
      );
      // All the children of Thomas are selected, so Thomas is selected too
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 5, 6, 7]);

      await user.keyboard('{Shift>}[ArrowUp]{/Shift}');
      expect(apiRef.current?.getSelectedRows()).to.have.keys([2, 3, 4, 5, 6]);
    });

    it('should deselect auto selected parent if one of the children is deselected', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(9, 0).querySelector('input')!);
      await user.click(getCell(11, 0).querySelector('input')!);
      await user.click(getCell(12, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([9, 10, 11, 12, 8, 13, 14]);
      await user.click(getCell(9, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([11, 12, 13, 14]);
    });

    it('should select all the children when selecting an indeterminate parent', async () => {
      const { user } = render(
        <SelectionPropagationGrid defaultGroupingExpansionDepth={-1} density="compact" />,
      );

      await user.click(getCell(2, 0).querySelector('input')!);
      expect(getCell(1, 0).querySelector('input')!).to.have.attr('data-indeterminate', 'true');
      await user.click(getCell(1, 0).querySelector('input')!);
      expect(apiRef.current?.getSelectedRows()).to.have.keys([1, 2, 3, 4, 5, 6, 7]);
    });

    it('should auto select the parent when all the children are selected using controlled row selection model', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { setProps } = render(
        <SelectionPropagationGrid
          rowSelectionModel={includeRowSelection([])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
      act(() => {
        setProps({ rowSelectionModel: includeRowSelection([2, 3, 4, 5, 6, 7]) });
      });
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(1);
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([2, 3, 4, 5, 6, 7, 1]),
      );
    });

    it('should auto select descendants when a parent is selected using controlled row selection model', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { setProps } = render(
        <SelectionPropagationGrid
          rowSelectionModel={includeRowSelection([])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
      act(() => {
        setProps({ rowSelectionModel: includeRowSelection([1]) });
      });
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(1);
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([1, 2, 3, 4, 5, 6, 7]),
      );
    });

    describe('prop: keepNonExistentRowsSelected = true', () => {
      it('should keep non-existent rows selected on filtering', async () => {
        const { user } = render(<SelectionPropagationGrid keepNonExistentRowsSelected />);

        await user.click(getCell(1, 0).querySelector('input')!);
        expect(gridRowSelectionIdsSelector(apiRef)).to.have.keys([1, 2, 3, 4, 5, 6, 7]);

        await act(async () => {
          apiRef.current?.setFilterModel({
            items: [
              {
                field: 'jobTitle',
                value: 'Head of Human Resources',
                operator: 'equals',
              },
            ],
          });
        });

        await user.click(getCell(0, 0).querySelector('input')!);

        expect(gridRowSelectionIdsSelector(apiRef)).to.have.keys([0, 1, 2, 3, 4, 5, 6, 7]);
      });

      it('should preserve selected tree data parents when rows are paged out and back', async () => {
        // Mixed selectability: Thomas (id: 1) and some children (Robert: 2, Karen: 3) are
        // selectable, while others (Nancy: 4, Daniel: 5, Christopher: 6, Donald: 7) are not.
        const selectableIds = new Set([1, 2, 3, 8]);
        function TreeDataServerPaginationSelection() {
          apiRef = useGridApiRef();
          const [page, setPage] = React.useState(0);
          const pageRoots = React.useMemo(() => (page === 0 ? ['Thomas'] : ['Mary']), [page]);
          const pageRows = React.useMemo(
            () => rows.filter((row) => pageRoots.includes(row.hierarchy[0])),
            [pageRoots],
          );

          return (
            <div style={{ height: 800, width: '100%' }}>
              <button type="button" onClick={() => setPage((prev) => 1 - prev)}>
                Toggle page
              </button>
              <DataGridPro
                apiRef={apiRef}
                treeData
                rows={pageRows}
                columns={columns}
                getTreeDataPath={getTreeDataPath}
                checkboxSelection
                keepNonExistentRowsSelected
                isRowSelectable={(params) => selectableIds.has(params.id as number)}
                disableVirtualization
              />
            </div>
          );
        }

        const { user } = render(<TreeDataServerPaginationSelection />);
        // With descendants propagation, selecting Thomas auto-selects selectable children
        await user.click(getCell(0, 0).querySelector('input')!);
        expect(gridRowSelectionIdsSelector(apiRef)).to.have.keys([1, 2, 3]);

        await user.click(screen.getByRole('button', { name: /toggle page/i }));
        await user.click(screen.getByRole('button', { name: /toggle page/i }));

        // Thomas and its selectable children should still be selected
        expect(gridRowSelectionIdsSelector(apiRef)).to.have.keys([1, 2, 3]);
        expect((getCell(0, 0).querySelector('input') as HTMLInputElement).checked).to.equal(true);
      });

      it('should not apply row selection propagation on filtered rows', async () => {
        const { user } = render(
          <SelectionPropagationGrid
            keepNonExistentRowsSelected
            defaultGroupingExpansionDepth={-1}
          />,
        );

        await user.click(getCell(3, 0).querySelector('input')!);
        expect(gridRowSelectionIdsSelector(apiRef)).to.have.keys([3]);

        await act(async () => {
          apiRef.current?.setFilterModel({
            items: [
              {
                field: 'jobTitle',
                value: 'a-value-that-does-not-exist',
                operator: 'equals',
              },
            ],
          });
        });

        expect(gridRowSelectionIdsSelector(apiRef)).to.have.keys([3]);
      });
    });
  });

  describe('apiRef: getSelectedRows', () => {
    it('should handle the event internally before triggering onRowSelectionModelChange', async () => {
      render(
        <TestDataGridSelection
          onRowSelectionModelChange={(model) => {
            expect(apiRef.current?.getSelectedRows()).to.have.length(1);
            expect(model).to.deep.equal(includeRowSelection([1]));
          }}
        />,
      );
      expect(apiRef.current?.getSelectedRows()).to.have.length(0);
      await act(async () => apiRef.current?.selectRow(1));
      expect(apiRef.current?.getSelectedRows().get(1)).to.deep.equal({
        id: 1,
        currencyPair: 'USDEUR',
      });
    });
  });

  describe('apiRef: isRowSelected', () => {
    it('should check if the rows selected by clicking on the rows are selected', async () => {
      const { user } = render(<TestDataGridSelection />);

      await user.click(getCell(1, 0));

      expect(apiRef.current?.isRowSelected(0)).to.equal(false);
      expect(apiRef.current?.isRowSelected(1)).to.equal(true);
    });

    it('should check if the rows selected with the rowSelectionModel prop are selected', () => {
      render(<TestDataGridSelection rowSelectionModel={includeRowSelection([1])} />);

      expect(apiRef.current?.isRowSelected(0)).to.equal(false);
      expect(apiRef.current?.isRowSelected(1)).to.equal(true);
    });
  });

  describe('apiRef: selectRow', () => {
    it('should call onRowSelectionModelChange with the ids selected', async () => {
      const handleRowSelectionModelChange = vi.fn();
      render(<TestDataGridSelection onRowSelectionModelChange={handleRowSelectionModelChange} />);
      await act(async () => apiRef.current?.selectRow(1));
      expect(handleRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([1]),
      );
      // Reset old selection
      await act(async () => apiRef.current?.selectRow(2, true, true));
      expect(handleRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([2]),
      );
      // Keep old selection
      await act(async () => apiRef.current?.selectRow(3));
      expect(handleRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([2, 3]),
      );
      await act(async () => apiRef.current?.selectRow(3, false));
      expect(handleRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([2]),
      );
    });

    it('should not call onRowSelectionModelChange if the row is unselectable', async () => {
      const handleRowSelectionModelChange = vi.fn();
      render(
        <TestDataGridSelection
          isRowSelectable={(params) => Number(params.id) > 0}
          onRowSelectionModelChange={handleRowSelectionModelChange}
        />,
      );
      await act(async () => apiRef.current?.selectRow(0));
      expect(handleRowSelectionModelChange.mock.calls.length).to.equal(0);
      await act(async () => apiRef.current?.selectRow(1));
      expect(handleRowSelectionModelChange.mock.calls.length).to.equal(1);
    });
  });

  describe('apiRef: selectRows', () => {
    it('should call onRowSelectionModelChange with the ids selected', async () => {
      const handleRowSelectionModelChange = vi.fn();
      render(
        <TestDataGridSelection
          onRowSelectionModelChange={handleRowSelectionModelChange}
          rowSelectionPropagation={{ parents: false, descendants: false }}
        />,
      );

      await act(async () => apiRef.current?.selectRows([1, 2]));
      expect(handleRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([1, 2]),
      );

      await act(async () => apiRef.current?.selectRows([3]));
      expect(handleRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([1, 2, 3]),
      );

      await act(async () => apiRef.current?.selectRows([1, 2], false));
      expect(handleRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([3]),
      );

      // Deselect others
      await act(async () => apiRef.current?.selectRows([4, 5], true, true));
      expect(handleRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([4, 5]),
      );
    });

    it('should filter out unselectable rows before calling onRowSelectionModelChange', async () => {
      const handleRowSelectionModelChange = vi.fn();
      render(
        <TestDataGridSelection
          isRowSelectable={(params) => Number(params.id) > 0}
          onRowSelectionModelChange={handleRowSelectionModelChange}
        />,
      );
      await act(async () => apiRef.current?.selectRows([0, 1, 2]));
      expect(handleRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([1, 2]),
      );
    });

    it('should not select a range of several elements when disableMultipleRowSelection = true', async () => {
      render(<TestDataGridSelection disableMultipleRowSelection />);

      await act(async () => apiRef.current?.selectRows([0, 1, 2], true));
      expect(getSelectedRowIds()).to.deep.equal([]);
    });
  });

  describe('apiRef: selectRowRange', () => {
    it('should select all the rows in the range', async () => {
      render(<TestDataGridSelection />);

      await act(async () => apiRef.current?.selectRowRange({ startId: 1, endId: 3 }, true));
      expect(getSelectedRowIds()).to.deep.equal([1, 2, 3]);
    });

    it('should unselect all the rows in the range', async () => {
      render(<TestDataGridSelection />);

      await act(async () => apiRef.current?.setRowSelectionModel(includeRowSelection([2, 3])));
      expect(getSelectedRowIds()).to.deep.equal([2, 3]);
      await act(async () => apiRef.current?.selectRowRange({ startId: 0, endId: 3 }, false));
      expect(getSelectedRowIds()).to.deep.equal([]);
    });

    it('should not unselect the selected elements if the range is to be selected', async () => {
      render(<TestDataGridSelection />);

      await act(async () => {
        apiRef.current?.setRowSelectionModel(includeRowSelection([2]));
      });
      await act(async () => {
        apiRef.current?.selectRowRange({ startId: 1, endId: 3 }, true);
      });
      expect(getSelectedRowIds()).to.deep.equal([1, 2, 3]);
    });

    it('should not reset the other selections when resetSelection = false', async () => {
      render(<TestDataGridSelection />);

      await act(async () => {
        apiRef.current?.setRowSelectionModel(includeRowSelection([0]));
      });
      await act(async () => {
        apiRef.current?.selectRowRange({ startId: 2, endId: 3 }, true, false);
      });
      expect(getSelectedRowIds()).to.deep.equal([0, 2, 3]);
    });

    it('should reset the other selections when resetSelection = true', async () => {
      render(<TestDataGridSelection />);

      await act(async () => {
        apiRef.current?.setRowSelectionModel(includeRowSelection([0]));
      });
      await act(async () => {
        apiRef.current?.selectRowRange({ startId: 2, endId: 3 }, true, true);
      });
      expect(getSelectedRowIds()).to.deep.equal([2, 3]);
    });

    it('should not select unselectable rows inside the range', async () => {
      render(<TestDataGridSelection isRowSelectable={(params) => Number(params.id) % 2 === 1} />);

      await act(async () => apiRef.current?.selectRowRange({ startId: 1, endId: 3 }, true));
      expect(getSelectedRowIds()).to.deep.equal([1, 3]);
    });

    it('should not select a range of several elements when disableMultipleRowSelection = true', async () => {
      render(<TestDataGridSelection disableMultipleRowSelection />);

      await act(async () => apiRef.current?.selectRowRange({ startId: 1, endId: 3 }, true));
      expect(getSelectedRowIds()).to.deep.equal([]);
    });

    it('should select only filtered rows selecting a range', async () => {
      render(
        <TestDataGridSelection
          filterModel={{ items: [{ field: 'id', value: 1, operator: '!=' }] }}
        />,
      );
      await act(async () => apiRef.current?.selectRowRange({ startId: 0, endId: 2 }, true));
      expect(getSelectedRowIds()).to.deep.equal([0, 2]);
    });
  });

  describe('apiRef: getPropagatedRowSelectionModel', () => {
    it('`getPropagatedRowSelectionModel` should return exclude models unchanged', () => {
      render(<TreeDataGrid rowSelectionPropagation={{ descendants: true, parents: true }} />);

      // Exclude models are not affected by propagation
      const excludeModel = excludeRowSelection([1]);
      const propagatedModel = apiRef.current?.getPropagatedRowSelectionModel(excludeModel);

      expect(propagatedModel).to.equal(excludeModel); // same object

      // Include models are affected by propagation
      const includeModel = includeRowSelection([1]);
      const propagatedIncludeModel = apiRef.current?.getPropagatedRowSelectionModel(includeModel);

      expect(propagatedIncludeModel?.type).to.equal('include');
      expect(propagatedIncludeModel?.ids).to.have.keys([1, 2, 3, 4, 5, 6, 7]);
    });
  });

  it('should select only filtered rows after filter is applied', async () => {
    const { user } = render(<TestDataGridSelection checkboxSelection />);
    const selectAll = screen.getByRole('checkbox', {
      name: /select all rows/i,
    });
    await act(async () =>
      apiRef.current?.setFilterModel({
        items: [
          {
            field: 'currencyPair',
            value: 'usd',
            operator: 'startsWith',
          },
        ],
      }),
    );
    expect(getColumnValues(1)).to.deep.equal(['0', '1']);
    await user.click(selectAll);
    expect(getSelectedRowIds()).to.deep.equal([0, 1]);
    await user.click(selectAll);
    expect(getSelectedRowIds()).to.deep.equal([]);
    await user.click(selectAll);
    expect(getSelectedRowIds()).to.deep.equal([0, 1]);
    await user.click(selectAll);
    expect(getSelectedRowIds()).to.deep.equal([]);
  });

  describe('controlled selection', () => {
    it('should not publish "rowSelectionChange" if the selection state did not change', () => {
      const handleSelectionChange = vi.fn();
      const rowSelectionModel: GridRowSelectionModel = includeRowSelection([]);
      render(<TestDataGridSelection rowSelectionModel={rowSelectionModel} />);
      apiRef.current?.subscribeEvent('rowSelectionChange', handleSelectionChange);
      apiRef.current?.setRowSelectionModel(rowSelectionModel);
      expect(handleSelectionChange.mock.calls.length).to.equal(0);
    });

    it('should not call onRowSelectionModelChange on initialization if rowSelectionModel contains more than one id and checkboxSelection=false', () => {
      const onRowSelectionModelChange = vi.fn();
      render(
        <TestDataGridSelection
          onRowSelectionModelChange={onRowSelectionModelChange}
          rowSelectionModel={includeRowSelection([0, 1])}
        />,
      );
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
    });

    it('should call onRowSelectionModelChange with the `exclude` set when select all checkbox is clicked and filters are empty', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          onRowSelectionModelChange={onRowSelectionModelChange}
          initialState={{
            filter: {
              filterModel: {
                items: [],
                quickFilterValues: [''],
              },
            },
          }}
        />,
      );
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows' });
      await user.click(selectAllCheckbox);
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal({
        type: 'exclude',
        ids: new Set(),
      });
    });
  });
});
