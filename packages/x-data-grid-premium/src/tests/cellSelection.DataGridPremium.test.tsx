import * as React from 'react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import Dialog from '@mui/material/Dialog';
import type { RefObject } from '@mui/x-internals/types';
import { spyApi, getCell, getRow, grid, microtasks } from 'test/utils/helperFn';
import { createRenderer, act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import {
  DataGridPremium,
  GridActionsCellItem,
  useGridApiRef,
  gridClasses,
} from '@mui/x-data-grid-premium';
import type { DataGridPremiumProps, GridApi, GridColDef } from '@mui/x-data-grid-premium';
import { getBasicGridData } from '@mui/x-data-grid-generator';
import { isJSDOM, isOSX } from 'test/utils/skipIf';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { MockInstance } from 'vitest';

describe('<DataGridPremium /> - Cell selection', () => {
  const { render } = createRenderer();

  let apiRef: RefObject<GridApi | null>;

  function TestDataGridSelection({
    rowLength = 4,
    width = 400,
    height = 300,
    ...other
  }: Omit<DataGridPremiumProps, 'rows' | 'columns' | 'apiRef'> &
    Partial<Pick<DataGridPremiumProps, 'rows' | 'columns'>> & {
      rowLength?: number;
      width?: number;
      height?: number;
    }) {
    apiRef = useGridApiRef();

    const data = React.useMemo(() => getBasicGridData(rowLength, 3), [rowLength]);

    return (
      <div style={{ width, height }}>
        <DataGridPremium
          {...data}
          apiRef={apiRef}
          rowSelection={false}
          cellSelection
          disableVirtualization
          hideFooter
          {...other}
        />
      </div>
    );
  }

  function renderRtl(node: React.ReactElement) {
    const rtlTheme = createTheme({ direction: 'rtl' });

    return render(
      <ThemeProvider theme={rtlTheme}>
        <div dir="rtl">{node}</div>
      </ThemeProvider>,
    );
  }

  it('should select the cell clicked', async () => {
    const { user } = render(<TestDataGridSelection />);
    expect(document.querySelector('.Mui-selected')).to.equal(null);
    const cell = getCell(0, 1);

    await user.click(cell);
    expect(document.querySelector('.Mui-selected')).to.equal(cell);
  });

  it('should unselect already selected cells when selecting a cell', async () => {
    const { user } = render(<TestDataGridSelection />);
    const cell01 = getCell(0, 1);
    await user.click(cell01);
    expect(cell01).to.have.class('Mui-selected');
    const cell11 = getCell(1, 1);
    await user.click(cell11);
    expect(cell01).not.to.have.class('Mui-selected');
    expect(cell11).to.have.class('Mui-selected');
  });

  // https://github.com/mui/mui-x/issues/10777
  it('should work with the paginated grid', async () => {
    const { user } = render(
      <TestDataGridSelection
        initialState={{ pagination: { paginationModel: { page: 0, pageSize: 3 }, rowCount: 4 } }}
        rowLength={30}
        pagination
        pageSizeOptions={[3]}
        hideFooter={false}
      />,
    );
    const cell01 = getCell(2, 0);
    await user.click(cell01);
    expect(cell01).to.have.class('Mui-selected');
    await user.click(screen.getByRole('button', { name: /next page/i }));
    const cell02 = getCell(5, 0);
    await user.click(cell02);
    expect(cell02).to.have.class('Mui-selected');
  });

  // https://github.com/mui/mui-x/pull/23448
  it('should not warn when extending the selection with the keyboard on a page other than the first', async () => {
    const { user } = render(
      <TestDataGridSelection
        rowLength={30}
        pagination
        initialState={{ pagination: { paginationModel: { page: 1, pageSize: 3 } } }}
        pageSizeOptions={[3]}
        hideFooter={false}
      />,
    );
    const spiedSelectCellRange = spyApi(apiRef.current!, 'selectCellRange');
    // First cell of the second page (absolute row index 3).
    const cell = getCell(3, 0);
    await act(() => {
      cell.focus();
    });
    await user.click(cell);
    // This extends the selection and calls `scrollToIndexes` internally. Before the fix
    // it passed a page-relative row index, which is out of bounds on page > 0 and logged a
    // warning. `vitest-fail-on-console` fails the test if that warning is emitted.
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    expect(spiedSelectCellRange.mock.calls.length).to.be.greaterThan(0);
  });

  it('should use an absolute row index for keyboard selection with server pagination', async () => {
    const serverData = getBasicGridData(3, 3);
    const rows = serverData.rows.map((row, index) => ({ ...row, id: index + 3 }));
    const { user } = render(
      <TestDataGridSelection
        rows={rows}
        columns={serverData.columns}
        rowCount={6}
        pagination
        paginationMode="server"
        paginationModel={{ page: 1, pageSize: 3 }}
        pageSizeOptions={[3]}
        hideFooter={false}
      />,
    );
    const scrollToIndexes = spyApi(apiRef.current!, 'scrollToIndexes');
    const cell = getCell(0, 0);
    await user.click(cell);

    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');

    expect(scrollToIndexes.mock.lastCall?.[0]).to.deep.include({ rowIndex: 4 });
  });

  describe('Ctrl + click', () => {
    it('should add the clicked cells to the selection', async () => {
      const { user } = render(<TestDataGridSelection />);
      expect(document.querySelector('.Mui-selected')).to.equal(null);
      const cell11 = getCell(1, 1);
      await user.click(cell11);
      expect(cell11).to.have.class('Mui-selected');
      const cell21 = getCell(2, 1);
      await user.keyboard('{Control>}');
      await user.click(cell21);
      await user.keyboard('{/Control}');
      expect(cell21).to.have.class('Mui-selected');
      expect(cell11).to.have.class('Mui-selected');
    });

    it('should unselect the cell if the cell is already selected', async () => {
      const { user } = render(<TestDataGridSelection />);
      expect(document.querySelector('.Mui-selected')).to.equal(null);
      const cell = getCell(1, 1);
      await user.click(cell);
      expect(cell).to.have.class('Mui-selected');
      await user.keyboard('{Control>}');
      await user.click(cell);
      await user.keyboard('{/Control}');
      expect(cell).not.to.have.class('Mui-selected');
    });
  });

  // https://github.com/mui/mui-x/issues/23388
  describe('Ctrl + A', () => {
    const fullSelectionModel = {
      '0': { id: true, currencyPair: true, price1M: true },
      '1': { id: true, currencyPair: true, price1M: true },
      '2': { id: true, currencyPair: true, price1M: true },
      '3': { id: true, currencyPair: true, price1M: true },
    };

    it('should select all visible cells', async () => {
      const { user } = render(<TestDataGridSelection />);
      const cell = getCell(0, 0);
      await user.click(cell);
      fireEvent.keyDown(cell, { key: 'a', keyCode: 65, ctrlKey: true });
      expect(apiRef.current?.getCellSelectionModel()).to.deep.equal(fullSelectionModel);
    });

    it('should call onCellSelectionModelChange', async () => {
      const onCellSelectionModelChange = vi.fn();
      const { user } = render(
        <TestDataGridSelection onCellSelectionModelChange={onCellSelectionModelChange} />,
      );
      const cell = getCell(0, 0);
      await user.click(cell);
      onCellSelectionModelChange.mockClear();
      fireEvent.keyDown(cell, { key: 'a', keyCode: 65, ctrlKey: true });
      expect(onCellSelectionModelChange.mock.calls.length).to.equal(1);
      expect(onCellSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(fullSelectionModel);
    });

    it('should only select the cells of the current page', async () => {
      const { user } = render(
        <TestDataGridSelection
          initialState={{ pagination: { paginationModel: { page: 0, pageSize: 3 }, rowCount: 4 } }}
          rowLength={30}
          pagination
          pageSizeOptions={[3]}
          hideFooter={false}
        />,
      );
      const cell = getCell(0, 0);
      await user.click(cell);
      fireEvent.keyDown(cell, { key: 'a', keyCode: 65, ctrlKey: true });
      expect(Object.keys(apiRef.current!.getCellSelectionModel())).to.deep.equal(['0', '1', '2']);
    });

    it('should select cells instead of rows when row selection is enabled', async () => {
      const { user } = render(
        <TestDataGridSelection rowSelection checkboxSelection disableRowSelectionOnClick />,
      );
      const cell = getCell(0, 1);
      await user.click(cell);
      fireEvent.keyDown(cell, { key: 'a', keyCode: 65, ctrlKey: true });
      expect(apiRef.current?.getSelectedRows().size).to.equal(0);
      const cellSelectionModel = apiRef.current!.getCellSelectionModel();
      expect(Object.keys(cellSelectionModel)).to.have.length(4);
      expect(cellSelectionModel['0']).to.deep.equal({
        id: true,
        currencyPair: true,
        price1M: true,
      });
    });

    it('should not select the row reordering cells', async () => {
      const { user } = render(<TestDataGridSelection rowReordering />);
      const cell = getCell(0, 1);
      await user.click(cell);
      fireEvent.keyDown(cell, { key: 'a', keyCode: 65, ctrlKey: true });
      const cellSelectionModel = apiRef.current!.getCellSelectionModel();
      expect(Object.keys(cellSelectionModel)).to.have.length(4);
      expect(cellSelectionModel['0']).to.deep.equal({
        id: true,
        currencyPair: true,
        price1M: true,
      });
    });

    it('should not select skeleton rows when rows are loaded lazily', async () => {
      const { user } = render(
        <TestDataGridSelection
          sortingMode="server"
          filterMode="server"
          paginationMode="server"
          rowsLoadingMode="server"
          rowCount={10}
        />,
      );
      const cell = getCell(0, 0);
      await user.click(cell);
      fireEvent.keyDown(cell, { key: 'a', keyCode: 65, ctrlKey: true });
      expect(Object.keys(apiRef.current!.getCellSelectionModel())).to.deep.equal([
        '0',
        '1',
        '2',
        '3',
      ]);
    });

    it('should not select group footer rows', async () => {
      const columns: GridColDef[] = [
        { field: 'id' },
        { field: 'category' },
        { field: 'value', type: 'number' },
      ];
      const rows = [
        { id: 0, category: 'Cat A', value: 5 },
        { id: 1, category: 'Cat A', value: 10 },
        { id: 2, category: 'Cat B', value: 15 },
      ];
      const { user } = render(
        <TestDataGridSelection
          columns={columns}
          rows={rows}
          initialState={{
            rowGrouping: { model: ['category'] },
            aggregation: { model: { value: 'sum' } },
          }}
          getAggregationPosition={() => 'footer'}
          defaultGroupingExpansionDepth={-1}
        />,
      );
      const cell = getCell(0, 1);
      await user.click(cell);
      fireEvent.keyDown(cell, { key: 'a', keyCode: 65, ctrlKey: true });
      expect(Object.keys(apiRef.current!.getCellSelectionModel())).to.deep.equal([
        '0',
        '1',
        '2',
        'auto-generated-row-category/Cat A',
        'auto-generated-row-category/Cat B',
      ]);
    });

    it('should reset the selection when a cell is clicked afterwards', async () => {
      const { user } = render(<TestDataGridSelection />);
      const cell = getCell(0, 0);
      await user.click(cell);
      fireEvent.keyDown(cell, { key: 'a', keyCode: 65, ctrlKey: true });
      expect(apiRef.current?.getCellSelectionModel()).to.deep.equal(fullSelectionModel);
      await user.click(getCell(1, 1));
      expect(apiRef.current?.getCellSelectionModel()).to.deep.equal({
        '1': { currencyPair: true },
      });
    });

    it('should not change the selection when the cell is in edit mode', async () => {
      const columns = [{ field: 'id' }, { field: 'name', editable: true }, { field: 'age' }];
      const rows = [
        { id: 0, name: 'Alice', age: 30 },
        { id: 1, name: 'Bob', age: 25 },
      ];
      const { user } = render(<TestDataGridSelection columns={columns} rows={rows} />);
      const cell = getCell(0, 1);
      await user.dblClick(cell);
      const input = cell.querySelector('input')!;
      fireEvent.keyDown(input, { key: 'a', keyCode: 65, ctrlKey: true });
      expect(apiRef.current?.getCellSelectionModel()).to.deep.equal({ '0': { name: true } });
    });
  });

  describe('Shift + click', () => {
    it('should select all cells between two cells', async () => {
      const { user } = render(<TestDataGridSelection />);
      expect(document.querySelector('.Mui-selected')).to.equal(null);
      const cell = getCell(0, 0);
      act(() => cell.focus());
      await user.click(cell);
      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 1));
      await user.keyboard('{/Shift}');
      expect(document.querySelectorAll('.Mui-selected')).to.have.length(3 * 2); // 3 rows with 2 cells each
    });

    it('should call selectCellRange', async () => {
      const { user } = render(<TestDataGridSelection />);
      const spiedSelectCellsBetweenRange = spyApi(apiRef.current!, 'selectCellRange');

      const cell = getCell(0, 0);
      act(() => cell.focus());
      await user.click(cell);
      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 1));
      await user.keyboard('{/Shift}');
      expect(spiedSelectCellsBetweenRange.mock.lastCall?.[0]).to.deep.equal({ id: 0, field: 'id' });
      expect(spiedSelectCellsBetweenRange.mock.lastCall?.[1]).to.deep.equal({
        id: 2,
        field: 'currencyPair',
      });
    });

    it('should add classes to the cells that are at the corners of a range', async () => {
      const { user } = render(<TestDataGridSelection />);
      const cell = getCell(0, 0);
      act(() => cell.focus());
      await user.click(cell);
      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 2));
      await user.keyboard('{/Shift}');

      expect(getCell(0, 0)).to.have.class(gridClasses['cell--rangeTop']);
      expect(getCell(0, 0)).to.have.class(gridClasses['cell--rangeLeft']);
      expect(getCell(0, 1)).to.have.class(gridClasses['cell--rangeTop']);
      expect(getCell(0, 2)).to.have.class(gridClasses['cell--rangeRight']);
      expect(getCell(0, 2)).to.have.class(gridClasses['cell--rangeTop']);

      expect(getCell(1, 0)).to.have.class(gridClasses['cell--rangeLeft']);
      expect(getCell(1, 2)).to.have.class(gridClasses['cell--rangeRight']);

      expect(getCell(2, 0)).to.have.class(gridClasses['cell--rangeBottom']);
      expect(getCell(2, 0)).to.have.class(gridClasses['cell--rangeLeft']);
      expect(getCell(2, 1)).to.have.class(gridClasses['cell--rangeBottom']);
      expect(getCell(2, 2)).to.have.class(gridClasses['cell--rangeRight']);
      expect(getCell(2, 2)).to.have.class(gridClasses['cell--rangeBottom']);
    });

    it('should mark the cell where the range ends', async () => {
      const { user } = render(<TestDataGridSelection />);
      const cell = getCell(0, 0);
      cell.focus();
      await user.click(cell);
      expect(cell).not.to.have.class(gridClasses['cell--rangeEnd']);

      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 2));
      await user.keyboard('{/Shift}');

      expect(getCell(2, 2)).to.have.class(gridClasses['cell--rangeEnd']);
      expect(document.querySelectorAll(`.${gridClasses['cell--rangeEnd']}`)).to.have.length(1);
    });

    it('should keep the focus on first clicked cell', async () => {
      const { user } = render(<TestDataGridSelection />);
      const cell = getCell(0, 0);
      act(() => cell.focus());
      expect(cell).toHaveFocus();
      await user.click(cell);
      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 1));
      await user.keyboard('{/Shift}');
      expect(cell).toHaveFocus();
    });
  });

  describe('Editing', () => {
    // https://github.com/mui/mui-x/issues/20542
    it('should not clear cell selection (from shift key) when pressing space in edit mode', async () => {
      const columns = [{ field: 'id' }, { field: 'name', editable: true }, { field: 'age' }];
      const rows = [
        { id: 0, name: 'Alice', age: 30 },
        { id: 1, name: 'Bob', age: 25 },
        { id: 2, name: 'Charlie', age: 35 },
      ];
      const { user } = render(<TestDataGridSelection columns={columns} rows={rows} />);

      // Click the editable cell first, then Shift+click to extend selection
      const editableCell = getCell(0, 1); // name column (editable)
      await user.click(editableCell);
      await user.keyboard('{Shift>}');
      await user.click(getCell(1, 1));
      await user.keyboard('{/Shift}');

      expect(document.querySelectorAll('.Mui-selected')).to.have.length(2);

      // Start typing to enter edit mode and type **space** character
      // Focus is on the editable cell, so typing will start editing
      await user.keyboard('Hello World');

      expect(document.querySelectorAll('.Mui-selected')).to.have.length(2);
    });

    it('should not clear cell selection (from dragging) when pressing space in edit mode', async () => {
      const columns = [{ field: 'id' }, { field: 'name', editable: true }, { field: 'age' }];
      const rows = [
        { id: 0, name: 'Alice', age: 30 },
        { id: 1, name: 'Bob', age: 25 },
        { id: 2, name: 'Charlie', age: 35 },
      ];
      const { user } = render(<TestDataGridSelection columns={columns} rows={rows} />);

      // Drag to select cells
      await user.pointer([
        { keys: '[MouseLeft>]', target: getCell(0, 1) },
        { target: getCell(1, 1) },
        { keys: '[/MouseLeft]' },
      ]);

      expect(document.querySelectorAll('.Mui-selected')).to.have.length(2);

      // Start typing to enter edit mode and type **space** character
      // Focus is on the editable cell, so typing will start editing
      await user.keyboard('Hello World');

      expect(document.querySelectorAll('.Mui-selected')).to.have.length(2);
    });
  });

  describe('Shift + arrow keys', () => {
    it('should extend the range from the cell where the drag ends', async () => {
      const { user } = render(<TestDataGridSelection />);
      await user.pointer([
        { keys: '[MouseLeft>]', target: getCell(0, 0) },
        { target: getCell(1, 1) },
        { keys: '[/MouseLeft]' },
      ]);
      expect(getCell(1, 1)).to.have.class(gridClasses['cell--rangeEnd']);

      await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
      expect(apiRef.current?.getCellSelectionModel()).to.deep.equal({
        0: { id: true, currencyPair: true },
        1: { id: true, currencyPair: true },
        2: { id: true, currencyPair: true },
      });
      expect(getCell(2, 1)).to.have.class(gridClasses['cell--rangeEnd']);
    });

    it('should not extend a later range from the end of a drag that started on the focused cell', async () => {
      const { user } = render(<TestDataGridSelection />);
      await user.click(getCell(0, 0));
      await user.pointer([
        { keys: '[MouseLeft>]', target: getCell(0, 0) },
        { target: getCell(1, 1) },
        { keys: '[/MouseLeft]' },
      ]);
      expect(apiRef.current?.getCellSelectionModel()).to.deep.equal({
        0: { id: true, currencyPair: true },
        1: { id: true, currencyPair: true },
      });

      // To the header and back, the same cell gets the focus again and the cells stay selected
      await act(async () => apiRef.current!.setColumnHeaderFocus('id'));
      await act(async () => apiRef.current!.setCellFocus(0, 'id'));
      expect(getCell(0, 0)).toHaveFocus();

      await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
      expect(apiRef.current?.getCellSelectionModel()).to.deep.equal({
        0: { id: true },
        1: { id: true },
      });
    });

    it('should move the range end mark with the extended corner', async () => {
      const { user } = render(<TestDataGridSelection />);
      const cell = getCell(1, 1);
      await act(() => {
        cell.focus();
      });
      await user.click(cell);
      await user.keyboard('{Shift>}{ArrowDown}{ArrowLeft}{/Shift}');

      expect(getCell(2, 0)).to.have.class(gridClasses['cell--rangeEnd']);
      expect(document.querySelectorAll(`.${gridClasses['cell--rangeEnd']}`)).to.have.length(1);

      await user.keyboard('{Shift>}{ArrowUp}{/Shift}');
      expect(getCell(1, 0)).to.have.class(gridClasses['cell--rangeEnd']);
      expect(getCell(2, 0)).not.to.have.class(gridClasses['cell--rangeEnd']);

      // Back on the anchor, nothing to mark
      await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
      expect(document.querySelectorAll(`.${gridClasses['cell--rangeEnd']}`)).to.have.length(0);
    });

    it('should call selectCellRange when ArrowDown is pressed', async () => {
      const { user } = render(<TestDataGridSelection />);
      const spiedSelectCellsBetweenRange = spyApi(apiRef.current!, 'selectCellRange');
      const cell = getCell(0, 0);
      act(() => cell.focus());
      await user.click(cell);
      await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
      expect(spiedSelectCellsBetweenRange.mock.lastCall?.[0]).to.deep.equal({ id: 0, field: 'id' });
      expect(spiedSelectCellsBetweenRange.mock.lastCall?.[1]).to.deep.equal({ id: 1, field: 'id' });
    });

    it('should call selectCellRange when ArrowUp is pressed', async () => {
      const { user } = render(<TestDataGridSelection />);
      const spiedSelectCellsBetweenRange = spyApi(apiRef.current!, 'selectCellRange');
      const cell = getCell(1, 0);
      await act(() => {
        cell.focus();
      });
      await user.click(cell);
      await user.keyboard('{Shift>}{ArrowUp}{/Shift}');
      expect(spiedSelectCellsBetweenRange.mock.lastCall?.[0]).to.deep.equal({ id: 1, field: 'id' });
      expect(spiedSelectCellsBetweenRange.mock.lastCall?.[1]).to.deep.equal({ id: 0, field: 'id' });
    });

    it('should call selectCellRange when ArrowLeft is pressed', async () => {
      const { user } = render(<TestDataGridSelection />);
      const spiedSelectCellsBetweenRange = spyApi(apiRef.current!, 'selectCellRange');
      const cell = getCell(0, 1);
      act(() => cell.focus());
      await user.click(cell);
      await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
      expect(spiedSelectCellsBetweenRange.mock.lastCall?.[0]).to.deep.equal({
        id: 0,
        field: 'currencyPair',
      });
      expect(spiedSelectCellsBetweenRange.mock.lastCall?.[1]).to.deep.equal({ id: 0, field: 'id' });
    });

    it('should call selectCellRange when ArrowRight is pressed', async () => {
      const { user } = render(<TestDataGridSelection />);
      const spiedSelectCellsBetweenRange = spyApi(apiRef.current!, 'selectCellRange');
      const cell = getCell(0, 0);
      act(() => cell.focus());
      await user.click(cell);
      await user.keyboard('{Shift>}{ArrowRight}{/Shift}');
      expect(spiedSelectCellsBetweenRange.mock.lastCall?.[0]).to.deep.equal({ id: 0, field: 'id' });
      expect(spiedSelectCellsBetweenRange.mock.lastCall?.[1]).to.deep.equal({
        id: 0,
        field: 'currencyPair',
      });
    });

    it('should keep the focus on first clicked cell', async () => {
      const { user } = render(<TestDataGridSelection />);
      const cell = getCell(0, 0);
      act(() => cell.focus());
      await user.click(cell);
      await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
      expect(cell).toHaveFocus();
    });
  });

  describe('accessibility', () => {
    it('should add aria-selected to the cells that can be selected', async () => {
      const { user } = render(
        <TestDataGridSelection rowSelection checkboxSelection disableRowSelectionOnClick />,
      );
      await user.click(getCell(1, 1));

      expect(getCell(1, 1)).to.have.attribute('aria-selected', 'true');
      expect(getCell(1, 2)).to.have.attribute('aria-selected', 'false');
      expect(getCell(0, 1)).to.have.attribute('aria-selected', 'false');
      // The checkbox column
      expect(getCell(1, 0)).not.to.have.attribute('aria-selected');
    });

    it('should not add aria-selected="false" to the cells of a selected row', async () => {
      const { user } = render(<TestDataGridSelection rowSelection disableRowSelectionOnClick />);
      await user.click(getCell(1, 1));
      expect(getCell(1, 2)).to.have.attribute('aria-selected', 'false');

      await act(() => apiRef.current!.selectRow(1));
      expect(getRow(1)).to.have.attribute('aria-selected', 'true');
      expect(getCell(1, 1)).to.have.attribute('aria-selected', 'true');
      expect(getCell(1, 2)).not.to.have.attribute('aria-selected');
      expect(getCell(0, 1)).to.have.attribute('aria-selected', 'false');

      await act(() => apiRef.current!.selectRow(1, false));
      expect(getCell(1, 2)).to.have.attribute('aria-selected', 'false');
    });

    it('should not add aria-selected to the cells of the pinned rows', () => {
      const data = getBasicGridData(3, 2);
      render(
        <TestDataGridSelection
          rows={data.rows.slice(1)}
          columns={data.columns}
          pinnedRows={{ top: [data.rows[0]] }}
        />,
      );
      expect(getCell(0, 0)).not.to.have.attribute('aria-selected');
      expect(getCell(1, 0)).to.have.attribute('aria-selected', 'false');
    });

    it('should not add aria-selected to the cells when the cell selection is disabled', () => {
      render(<TestDataGridSelection rowSelection cellSelection={false} />);
      expect(getCell(0, 0)).not.to.have.attribute('aria-selected');
    });

    it('should set aria-multiselectable on the grid when the cell selection is enabled', () => {
      const { setProps } = render(
        <TestDataGridSelection rowSelection disableMultipleRowSelection />,
      );
      expect(screen.getByRole('grid')).to.have.attribute('aria-multiselectable', 'true');

      setProps({ cellSelection: false });
      expect(screen.getByRole('grid')).to.have.attribute('aria-multiselectable', 'false');
    });
  });

  describe('keyboard shortcuts', () => {
    const getSelectedRowIds = () =>
      Array.from(apiRef.current!.getSelectedRows().keys()).sort((a, b) => Number(a) - Number(b));

    async function focusCell(rowIndex: number, colIndex: number) {
      const cell = getCell(rowIndex, colIndex);
      await act(() => cell.focus());
      return cell;
    }

    describe('Space', () => {
      it('should select only the focused cell', async () => {
        const { user } = render(<TestDataGridSelection />);
        await focusCell(0, 1);
        await user.keyboard('[Space]');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { currencyPair: true },
        });

        await user.keyboard('[ArrowDown][Space]');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
        });
      });

      it('should not select the row', async () => {
        const { user } = render(<TestDataGridSelection rowSelection />);
        await focusCell(0, 1);
        await user.keyboard('[Space]');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { currencyPair: true },
        });
        expect(getSelectedRowIds()).to.deep.equal([]);
      });

      // The viewport page size is 0 in JSDOM, so Space does not navigate there
      it.skipIf(isJSDOM)('should not navigate to the next page', async () => {
        const { user } = render(<TestDataGridSelection rowLength={30} />);
        await focusCell(0, 1);
        await user.keyboard('[Space]');
        expect(getCell(0, 1)).toHaveFocus();
      });

      it('should not select the cell when the focus is on an element inside of the cell', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[
              { field: 'id' },
              { field: 'action', renderCell: () => <button type="button">Action</button> },
            ]}
            rows={[{ id: 0 }]}
          />,
        );
        await act(() => screen.getByRole('button', { name: 'Action' }).focus());
        await user.keyboard('[Space]');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({});
      });

      it('should expand the group instead of selecting the grouping cell', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[{ field: 'id' }, { field: 'category' }]}
            rows={[
              { id: 0, category: 'A' },
              { id: 1, category: 'A' },
            ]}
            rowGroupingModel={['category']}
          />,
        );
        await focusCell(0, 0);
        await user.keyboard('[Space]');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({});
        expect(apiRef.current!.getRowNode('auto-generated-row-category/A')).to.have.property(
          'childrenExpanded',
          true,
        );
      });
    });

    describe('Shift + Space', () => {
      const allFields = { id: true, currencyPair: true, price1M: true };

      it('should select all the cells of the row when the row selection is disabled', async () => {
        const { user } = render(<TestDataGridSelection />);
        await focusCell(1, 1);
        await user.keyboard('{Shift>}[Space]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 1: allFields });
        expect(getCell(1, 1)).toHaveFocus();

        // The same as Ctrl/Cmd + Shift + Space
        await act(() => apiRef.current!.setCellSelectionModel({}));
        await user.keyboard('{Control>}{Shift>}[Space]{/Shift}{/Control}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 1: allFields });
      });

      it('should select all the cells of the rows of the range', async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[ArrowDown][ArrowDown][Space]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: allFields,
          2: allFields,
          3: allFields,
        });
        expect(getCell(1, 1)).toHaveFocus();
      });

      it('should keep extending whole rows with Shift + ArrowUp / ArrowDown', async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[Space][ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: allFields,
          2: allFields,
        });

        // The range crosses the focused row
        await user.keyboard('{Shift>}[ArrowUp][ArrowUp]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: allFields,
          1: allFields,
        });
        expect(getCell(1, 1)).toHaveFocus();
      });

      it('should mark the last cell of the row where the range ends', async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.click(getCell(1, 0));
        await user.keyboard('{Shift>}[Space]{/Shift}');
        expect(getCell(1, 2)).to.have.class(gridClasses['cell--rangeEnd']);
        expect(document.querySelectorAll(`.${gridClasses['cell--rangeEnd']}`)).to.have.length(1);

        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(getCell(2, 2)).to.have.class(gridClasses['cell--rangeEnd']);
        expect(document.querySelectorAll(`.${gridClasses['cell--rangeEnd']}`)).to.have.length(1);

        // Back to a range of cells
        await user.keyboard('{Shift>}[ArrowRight]{/Shift}');
        expect(getCell(2, 1)).to.have.class(gridClasses['cell--rangeEnd']);
        expect(document.querySelectorAll(`.${gridClasses['cell--rangeEnd']}`)).to.have.length(1);
      });

      it('should select a range of cells with Shift + ArrowLeft / ArrowRight after selecting whole rows', async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[Space][ArrowRight]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true, price1M: true },
        });
      });

      it('should extend whole rows when all the cells of the focused row are selected', async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.click(getCell(1, 0));
        await user.keyboard('{Shift>}[End][ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: allFields,
          2: allFields,
        });
      });

      it('should skip the cells that cannot be selected', async () => {
        const { user } = render(<TestDataGridSelection rowReordering />);
        await focusCell(1, 2);
        await user.keyboard('{Shift>}[Space]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 1: allFields });
      });

      it('should keep extending the range from a cell that cannot be selected', async () => {
        const { user } = render(<TestDataGridSelection rowReordering />);
        await focusCell(1, 0);
        await user.keyboard('{Shift>}[Space][ArrowDown][ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: allFields,
          2: allFields,
          3: allFields,
        });
      });

      it('should toggle only the row when the row selection is enabled', async () => {
        const { user } = render(<TestDataGridSelection rowSelection disableRowSelectionOnClick />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        const cellSelectionModel = { 1: { currencyPair: true }, 2: { currencyPair: true } };
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);
        expect(getSelectedRowIds()).to.deep.equal([]);

        await user.keyboard('{Shift>}[Space]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([1]);
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);

        // The range of cells keeps extending from where it ended
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          ...cellSelectionModel,
          3: { currencyPair: true },
        });

        await user.keyboard('{Shift>}[Space]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([]);
      });
    });

    describe('Ctrl/Cmd + Shift + Space', () => {
      it('should toggle only the row when the row selection is enabled', async () => {
        const { user } = render(<TestDataGridSelection rowSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Control>}');
        await user.click(getCell(3, 2));
        await user.keyboard('{/Control}');
        const cellSelectionModel = { 1: { currencyPair: true }, 3: { price1M: true } };
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);
        expect(getSelectedRowIds()).to.deep.equal([1, 3]);

        await user.keyboard('{Control>}{Shift>}[Space]{/Shift}{/Control}');
        expect(getSelectedRowIds()).to.deep.equal([1]);
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);

        await user.keyboard('{Meta>}{Shift>}[Space]{/Shift}{/Meta}');
        expect(getSelectedRowIds()).to.deep.equal([1, 3]);
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);
      });

      it('should select all the cells of the row with Cmd when the row selection is disabled', async () => {
        const { user } = render(<TestDataGridSelection />);
        await focusCell(1, 1);
        await user.keyboard('{Meta>}{Shift>}[Space]{/Shift}{/Meta}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { id: true, currencyPair: true, price1M: true },
        });
        expect(getCell(1, 1)).toHaveFocus();
      });
    });

    describe('Ctrl/Cmd + Shift + vertical navigation keys', () => {
      it('should extend only the selected rows when the row selection is enabled', async () => {
        const { user } = render(<TestDataGridSelection rowSelection />);
        await user.click(getCell(1, 1));
        expect(getSelectedRowIds()).to.deep.equal([1]);

        await user.keyboard('{Control>}{Shift>}[ArrowDown]{/Shift}{/Control}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2]);
        expect(getCell(2, 1)).toHaveFocus();
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
        });

        await user.keyboard('{Meta>}{Shift>}[ArrowUp][ArrowUp]{/Shift}{/Meta}');
        expect(getSelectedRowIds()).to.deep.equal([0, 1]);
        expect(getCell(0, 1)).toHaveFocus();
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
        });

        await user.keyboard('{Control>}{Shift>}[End]{/Shift}{/Control}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2, 3]);
      });

      it('should extend the selected rows up to the last row when the aggregation footer is focused', async () => {
        const { user } = render(
          <TestDataGridSelection rowSelection aggregationModel={{ price1M: 'sum' }} />,
        );
        await user.click(getCell(0, 1));
        await user.keyboard('{Control>}{Shift>}[End]{/Shift}{/Control}');
        // The focus moves to the aggregation footer, a pinned row
        expect(document.activeElement!.closest('[role="row"]')).to.have.attribute(
          'data-id',
          'auto-generated-group-footer-root',
        );
        expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3]);
      });

      it('should select all the cells of the rows when the row selection is disabled', async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.click(getCell(1, 1));

        await user.keyboard('{Control>}{Shift>}[ArrowDown]{/Shift}{/Control}');
        const allFields = { id: true, currencyPair: true, price1M: true };
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: allFields,
          2: allFields,
        });
        expect(getCell(1, 1)).toHaveFocus();

        await user.keyboard('{Control>}{Shift>}[Home]{/Shift}{/Control}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: allFields,
          1: allFields,
        });

        await user.keyboard('{Control>}{Shift>}[End]{/Shift}{/Control}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: allFields,
          2: allFields,
          3: allFields,
        });
      });

      it('should extend the cells when pressing Ctrl/Cmd + Shift + ArrowRight', async () => {
        const { user } = render(<TestDataGridSelection rowSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Control>}{Shift>}[ArrowRight]{/Shift}{/Control}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true, price1M: true },
        });
        expect(getSelectedRowIds()).to.deep.equal([1]);
      });
    });

    describe('Shift + Home / End / PageUp / PageDown', () => {
      it('should extend the cells to the first and last columns', async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.click(getCell(1, 1));

        await user.keyboard('{Shift>}[End]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true, price1M: true },
        });

        await user.keyboard('{Shift>}[Home]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { id: true, currencyPair: true },
        });
        expect(getCell(1, 1)).toHaveFocus();
      });

      it('should extend the cells and keep the rows unchanged when the row selection is enabled', async () => {
        const { user } = render(<TestDataGridSelection rowSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[End]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true, price1M: true },
        });
        expect(getSelectedRowIds()).to.deep.equal([1]);
      });

      it('should not extend the cells up with Shift + PageDown from the last group footer row', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[{ field: 'id' }, { field: 'category' }, { field: 'value', type: 'number' }]}
            rows={[
              { id: 0, category: 'Cat A', value: 5 },
              { id: 1, category: 'Cat A', value: 10 },
            ]}
            initialState={{
              rowGrouping: { model: ['category'] },
              aggregation: { model: { value: 'sum' } },
            }}
            getAggregationPosition={(group) => (group.depth === -1 ? null : 'footer')}
            defaultGroupingExpansionDepth={-1}
          />,
        );
        await microtasks();
        // The rows are the group, the two leaves and the group footer
        await user.click(getCell(3, 3));
        const modelBefore = apiRef.current!.getCellSelectionModel();

        // There is no row below, the leaf row above is not selected
        await user.keyboard('{Shift>}[PageDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(modelBefore);

        await user.keyboard('{Control>}{Shift>}[PageDown]{/Shift}{/Control}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(modelBefore);
      });

      // The viewport page size is 0 in JSDOM
      it.skipIf(isJSDOM)('should extend the cells by one page', async () => {
        const { user } = render(<TestDataGridSelection rowLength={30} />);
        await user.click(getCell(0, 1));
        await user.keyboard('{Shift>}[PageDown]{/Shift}');
        const selectedRowIds = Object.keys(apiRef.current!.getCellSelectionModel()).map(Number);
        // A page of rows is selected, from the focused row
        expect(selectedRowIds.length).to.be.greaterThan(1);
        expect(selectedRowIds.length).to.be.lessThan(30);
        expect(selectedRowIds).to.deep.equal(selectedRowIds.map((_, index) => index));

        await user.keyboard('{Shift>}[PageUp]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { currencyPair: true },
        });
        expect(getCell(0, 1)).toHaveFocus();
      });
    });

    describe('Escape', () => {
      it('should clear the selected rows and cells', async () => {
        const { user } = render(<TestDataGridSelection rowSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        await user.keyboard('{Control>}{Shift>}[ArrowDown]{/Shift}{/Control}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2]);
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
          2: { currencyPair: true },
        });

        await user.keyboard('[Escape]');
        expect(getSelectedRowIds()).to.deep.equal([]);
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({});
        expect(getCell(2, 1)).toHaveFocus();
      });

      it('should clear the selected rows and cells when the focus is on the checkbox of a row', async () => {
        const { user } = render(<TestDataGridSelection rowSelection checkboxSelection />);
        await user.click(getCell(1, 1));
        await user.click(getCell(2, 0).querySelector('input')!);
        expect(getSelectedRowIds()).to.deep.equal([1, 2]);
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 1: { id: true } });

        await user.keyboard('[Escape]');
        expect(getSelectedRowIds()).to.deep.equal([]);
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({});
      });

      it('should restart the range from the focused cell', async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[ArrowDown][ArrowRight]{/Shift}');
        await user.keyboard('[Escape]');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({});

        await user.keyboard('{Shift>}[ArrowUp]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { currencyPair: true },
          1: { currencyPair: true },
        });
      });

      it('should close a parent dialog only when nothing is selected', async () => {
        const onClose = vi.fn();
        const { user } = render(
          <Dialog open onClose={onClose}>
            <TestDataGridSelection />
          </Dialog>,
        );
        await user.click(getCell(1, 1));
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
        });

        await user.keyboard('[Escape]');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({});
        expect(onClose.mock.calls.length).to.equal(0);

        await user.keyboard('[Escape]');
        expect(onClose.mock.calls.length).to.equal(1);
      });

      it('should stop the editing and keep the selected cells', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[{ field: 'id' }, { field: 'name', editable: true }]}
            rows={[
              { id: 0, name: 'Alice' },
              { id: 1, name: 'Bob' },
            ]}
          />,
        );
        await user.click(getCell(0, 1));
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        const cellSelectionModel = { 0: { name: true }, 1: { name: true } };
        await user.keyboard('[Enter]');
        expect(apiRef.current!.getCellMode(0, 'name')).to.equal('edit');

        await user.keyboard('[Escape]');
        expect(apiRef.current!.getCellMode(0, 'name')).to.equal('view');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);
      });
    });

    describe('cells that cannot be selected', () => {
      const columnsWithActions: GridColDef[] = [
        { field: 'id' },
        { field: 'actions', type: 'actions', getActions: () => [] },
        { field: 'name' },
        { field: 'other', type: 'actions', getActions: () => [] },
      ];
      const rowsWithActions = [
        { id: 0, name: 'Alice' },
        { id: 1, name: 'Bob' },
      ];

      it('should keep the range when there is no selectable column in that direction', async () => {
        const { user } = render(
          <TestDataGridSelection columns={columnsWithActions} rows={rowsWithActions} />,
        );
        await user.click(getCell(0, 2));

        await user.keyboard('{Shift>}[ArrowRight]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 0: { name: true } });

        // A single key press extends the range in the other direction
        await user.keyboard('{Shift>}[ArrowLeft]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { id: true, name: true },
        });
      });

      it('should skip the columns that cannot be selected', async () => {
        const { user } = render(
          <TestDataGridSelection columns={columnsWithActions} rows={rowsWithActions} />,
        );
        await user.click(getCell(0, 0));

        await user.keyboard('{Shift>}[ArrowRight]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { id: true, name: true },
        });

        await user.keyboard('{Shift>}[ArrowLeft]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 0: { id: true } });

        await user.keyboard('{Shift>}[End]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { id: true, name: true },
        });

        await user.keyboard('{Shift>}[ArrowLeft]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 0: { id: true } });
      });

      it('should keep the range when the next row cannot be selected', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[
              { field: 'id' },
              { field: 'category' },
              { field: 'quantity', type: 'number' },
            ]}
            rows={[
              { id: 0, category: 'A', quantity: 1 },
              { id: 1, category: 'A', quantity: 2 },
            ]}
            rowGroupingModel={['category']}
            defaultGroupingExpansionDepth={-1}
            aggregationModel={{ quantity: 'sum' }}
            getAggregationPosition={() => 'footer'}
          />,
        );
        // The rows are the group, the two leaves and the group footer
        await user.click(getCell(2, 3));
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 1: { quantity: true } });

        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 1: { quantity: true } });

        await user.keyboard('{Shift>}[ArrowUp]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { quantity: true },
          1: { quantity: true },
        });
      });
    });

    it('should ignore the shortcuts on pinned rows', async () => {
      const { user } = render(
        <TestDataGridSelection
          pinnedRows={{ bottom: [{ id: 'pinned', currencyPair: 'Pinned', price1M: 0 }] }}
        />,
      );
      const pinnedCell = document.querySelector<HTMLElement>(
        '[data-id="pinned"] [data-field="currencyPair"]',
      )!;
      await user.click(pinnedCell);
      await user.keyboard(
        '[Space]{Shift>}[Space][ArrowUp][End]{/Shift}{Control>}{Shift>}[Space][ArrowUp]{/Shift}{/Control}',
      );
      expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({});
    });

    it('should extend the cells in the visual direction in RTL', async () => {
      const { user } = renderRtl(<TestDataGridSelection />);
      await user.click(getCell(0, 1));

      await user.keyboard('{Shift>}[ArrowLeft]{/Shift}');
      expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
        0: { currencyPair: true, price1M: true },
      });

      await user.keyboard('{Shift>}[ArrowRight][ArrowRight]{/Shift}');
      expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
        0: { id: true, currencyPair: true },
      });
    });

    describe('range restart', () => {
      it('should restart the range from the focused cell when a row of the range moves', async () => {
        const { user } = render(<TestDataGridSelection rowLength={6} />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
          2: { currencyPair: true },
        });

        // Row 2 moves below row 3, row 3 is now between the focused cell and the end of the range
        await act(async () => apiRef.current!.setRowIndex(2, 3));

        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
          3: { currencyPair: true },
        });
      });

      it('should restart the range from the focused cell when a column of the range moves', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[{ field: 'id' }, { field: 'a' }, { field: 'b' }, { field: 'c' }]}
            rows={[{ id: 0, a: 'a', b: 'b', c: 'c' }]}
          />,
        );
        await user.click(getCell(0, 0));
        await user.keyboard('{Shift>}[ArrowRight]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { id: true, a: true },
        });

        // Column `a` moves after column `b`, `b` is now between the focused cell and the end of the range
        await act(async () => apiRef.current!.setColumnIndex('a', 2));

        await user.keyboard('{Shift>}[ArrowRight]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { id: true, b: true },
        });
      });

      it('should restart the range from the focused cell after clicking on it', async () => {
        const { user } = render(<TestDataGridSelection rowLength={6} />);
        const cell = getCell(1, 1);
        await user.click(cell);
        await user.keyboard('{Shift>}[ArrowDown][ArrowDown]{/Shift}');
        expect(Object.keys(apiRef.current!.getCellSelectionModel())).to.deep.equal(['1', '2', '3']);

        await user.click(cell);
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
          2: { currencyPair: true },
        });
      });

      it('should restart the range from the focused cell after unselecting it with Ctrl + click', async () => {
        const { user } = render(<TestDataGridSelection rowLength={6} />);
        const cell = getCell(1, 1);
        await user.click(cell);
        await user.keyboard('{Shift>}[ArrowDown][ArrowDown]{/Shift}');

        await user.keyboard('{Control>}');
        await user.click(cell);
        await user.keyboard('{/Control}');
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
          2: { currencyPair: true },
        });
      });

      it('should restart the range from the focused cell after selecting all the cells', async () => {
        const { user } = render(<TestDataGridSelection rowLength={6} />);
        const cell = getCell(1, 1);
        await user.click(cell);
        await user.keyboard('{Shift>}[ArrowDown][ArrowDown]{/Shift}');
        fireEvent.keyDown(cell, { key: 'a', keyCode: 65, ctrlKey: true });
        expect(Object.keys(apiRef.current!.getCellSelectionModel())).to.have.length(6);

        // The whole focused row is selected, the range is made of whole rows
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        const allFields = { id: true, currencyPair: true, price1M: true };
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: allFields,
          2: allFields,
        });
      });

      it('should restart the range from the focused cell when the selection is replaced', async () => {
        const { user } = render(<TestDataGridSelection rowLength={6} />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[ArrowDown][ArrowDown]{/Shift}');

        await act(async () => apiRef.current!.setCellSelectionModel({}));

        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
          2: { currencyPair: true },
        });
      });

      it('should restart the range when the selection is replaced by one that keeps the end of the range', async () => {
        const { user } = render(<TestDataGridSelection rowLength={6} />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(getCell(2, 1)).to.have.class(gridClasses['cell--rangeEnd']);

        // The end of the range is still selected, the focused cell is not
        await act(async () =>
          apiRef.current!.setCellSelectionModel({
            2: { currencyPair: true },
            3: { price1M: true },
          }),
        );
        expect(document.querySelectorAll(`.${gridClasses['cell--rangeEnd']}`)).to.have.length(0);

        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { currencyPair: true },
          2: { currencyPair: true },
        });
      });

      it('should start the range from the cell that gets the focus when the focused row is removed', async () => {
        const { user } = render(<TestDataGridSelection rowLength={6} />);
        await user.click(getCell(2, 1));

        await act(async () => apiRef.current!.updateRows([{ id: 2, _action: 'delete' }]));
        // The row that took the place of the removed one gets the focus
        await waitFor(() => expect(getCell(2, 1)).toHaveFocus());
        expect(apiRef.current!.state.focus.cell).to.deep.equal({ id: 3, field: 'currencyPair' });

        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          3: { currencyPair: true },
          4: { currencyPair: true },
        });
      });

      it('should keep extending a range that ends on a group footer row', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[{ field: 'id' }, { field: 'category' }, { field: 'value', type: 'number' }]}
            rows={[
              { id: 0, category: 'Cat A', value: 5 },
              { id: 1, category: 'Cat A', value: 10 },
              { id: 2, category: 'Cat B', value: 15 },
            ]}
            initialState={{
              rowGrouping: { model: ['category'] },
              aggregation: { model: { value: 'sum' } },
            }}
            getAggregationPosition={() => 'footer'}
            defaultGroupingExpansionDepth={-1}
          />,
        );
        await microtasks();
        // The rows are the group, the two leaves and the group footer
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}');
        await user.click(getCell(3, 3));
        await user.keyboard('{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { id: true, category: true, value: true },
          1: { id: true, category: true, value: true },
        });

        await user.keyboard('{Shift>}[ArrowLeft]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { id: true, category: true },
          1: { id: true, category: true },
        });

        // After clearing the selection, the range restarts from the focused cell
        await user.keyboard('[Escape]{Shift>}[ArrowRight]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { id: true, category: true },
        });
      });

      it('should keep extending a range that starts on a group footer row', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[{ field: 'id' }, { field: 'category' }, { field: 'value', type: 'number' }]}
            rows={[
              { id: 0, category: 'Cat A', value: 5 },
              { id: 1, category: 'Cat A', value: 10 },
            ]}
            initialState={{
              rowGrouping: { model: ['category'] },
              aggregation: { model: { value: 'sum' } },
            }}
            getAggregationPosition={(group) => (group.depth === -1 ? null : 'footer')}
            defaultGroupingExpansionDepth={-1}
          />,
        );
        await microtasks();
        // The rows are the group, the two leaves and the group footer
        await user.click(getCell(3, 3));
        await user.keyboard('{Shift>}[ArrowUp][ArrowUp]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { value: true },
          1: { value: true },
        });
      });
    });

    describe('keys for the content of the cell', () => {
      it.each([
        ['a text field', () => <input />],
        [
          'a native select',
          () => (
            <select>
              <option>a</option>
            </select>
          ),
        ],
      ])('should leave the keys pressed in %s to the element', async (_, renderCell) => {
        render(
          <TestDataGridSelection
            columns={[{ field: 'id' }, { field: 'content', renderCell }, { field: 'other' }]}
            rows={[{ id: 0 }, { id: 1 }, { id: 2 }]}
          />,
        );
        const element = getCell(1, 1).querySelector<HTMLElement>('input, select')!;
        await act(() => element.focus());
        const cellSelectionModel = { 0: { id: true }, 1: { id: true } };
        await act(() => apiRef.current!.setCellSelectionModel(cellSelectionModel));

        const keys = [
          { key: ' ', shiftKey: true },
          { key: 'ArrowDown', shiftKey: true },
          { key: 'ArrowRight', shiftKey: true },
          { key: 'ArrowDown', shiftKey: true, ctrlKey: true },
          { key: 'a', keyCode: 65, ctrlKey: true },
          { key: 'Escape' },
        ];
        for (const key of keys) {
          // `false` if the default action of the element was prevented
          expect(fireEvent.keyDown(element, key)).to.equal(true);
          expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);
        }

        // The keyboard navigation handles these keys, the selection still ignores them
        fireEvent.keyDown(element, { key: ' ' });
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);
        // Space moved the focus one page down, which is a different row outside JSDOM
        await act(() => element.focus());
        fireEvent.keyDown(element, { key: 'ArrowLeft' });
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);
      });

      it('should keep the selected cells when closing the menu of a cell', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[
              { field: 'id' },
              {
                field: 'actions',
                type: 'actions',
                getActions: () => [<GridActionsCellItem label="print" showInMenu />],
              },
            ]}
            rows={[{ id: 0 }, { id: 1 }]}
          />,
        );
        await user.click(getCell(0, 0));
        await user.click(getCell(0, 1).querySelector('button')!);
        expect(screen.queryByRole('menu')).not.to.equal(null);

        await user.keyboard('[Escape]');
        await waitFor(() => expect(screen.queryByRole('menu')).to.equal(null));
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 0: { id: true } });
      });

      it('should clear the selection when pressing an arrow key in an element that does not use it', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[
              { field: 'id' },
              { field: 'action', renderCell: () => <button type="button">Action</button> },
            ]}
            rows={[{ id: 0 }, { id: 1 }]}
          />,
        );
        const button = getCell(0, 1).querySelector('button')!;
        await user.click(button);
        expect(button).toHaveFocus();
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 0: { action: true } });

        await user.keyboard('[ArrowDown]');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({});
      });

      it('should clear the selection when pressing an arrow key in the checkbox of a row', async () => {
        const { user } = render(<TestDataGridSelection rowSelection checkboxSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        await user.click(getCell(0, 0).querySelector('input')!);
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          1: { id: true },
          2: { id: true },
        });

        await user.keyboard('[ArrowDown]');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({});
      });

      it('should handle the keys pressed in the pre-mounted editor of `imeFastEdit`', async () => {
        const { user } = render(
          <TestDataGridSelection
            columns={[{ field: 'id' }, { field: 'name', editable: true }]}
            rows={[
              { id: 0, name: 'Alice' },
              { id: 1, name: 'Bob' },
            ]}
            experimentalFeatures={{ imeFastEdit: true }}
          />,
        );
        const cell = getCell(0, 1);
        await user.click(cell);
        await act(() => apiRef.current!.setCellSelectionModel({}));
        expect(cell.contains(document.activeElement)).to.equal(true);
        expect(document.activeElement).not.to.equal(cell);

        await user.keyboard('[Space]');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({ 0: { name: true } });

        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(apiRef.current!.getCellSelectionModel()).to.deep.equal({
          0: { name: true },
          1: { name: true },
        });
      });
    });

    it('should not change the cell selection when pressing the arrow keys in edit mode', async () => {
      const { user } = render(
        <TestDataGridSelection
          columns={[{ field: 'id' }, { field: 'name', editable: true }]}
          rows={[
            { id: 0, name: 'Alice' },
            { id: 1, name: 'Bob' },
          ]}
        />,
      );
      await user.click(getCell(0, 1));
      await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
      const cellSelectionModel = { 0: { name: true }, 1: { name: true } };
      expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);

      await user.keyboard('[Enter]');
      expect(apiRef.current!.getCellMode(0, 'name')).to.equal('edit');

      await user.keyboard('{Shift>}[ArrowLeft]{/Shift}[ArrowLeft]{Shift>}[Space]{/Shift}');
      expect(apiRef.current!.getCellSelectionModel()).to.deep.equal(cellSelectionModel);
    });
  });

  describe('Fill down', () => {
    it('should emit clipboard paste events once for a multi-column Ctrl+D fill', async () => {
      const onClipboardPasteStart = vi.fn();
      const onClipboardPasteEnd = vi.fn();
      const columns: GridColDef[] = [
        { field: 'id' },
        { field: 'name', editable: true },
        { field: 'quantity', editable: true, type: 'number' },
      ];
      const rows = [
        { id: 0, name: 'Keyboard', quantity: 10 },
        { id: 1, name: 'Mouse', quantity: 20 },
      ];
      const { user } = render(
        <TestDataGridSelection
          rows={rows}
          columns={columns}
          cellSelectionFillHandle
          onClipboardPasteStart={onClipboardPasteStart}
          onClipboardPasteEnd={onClipboardPasteEnd}
        />,
      );

      const startCell = getCell(0, 1);
      act(() => startCell.focus());
      await user.click(startCell);
      await user.keyboard('{Shift>}');
      await user.click(getCell(1, 2));
      await user.keyboard('{/Shift}');

      fireEvent.keyDown(startCell, { key: 'd', keyCode: 68, ctrlKey: true });

      await waitFor(() => {
        expect(onClipboardPasteStart.mock.calls.length).to.equal(1);
        expect(onClipboardPasteEnd.mock.calls.length).to.equal(1);
      });

      expect(onClipboardPasteStart.mock.lastCall?.[0]).to.deep.equal({
        data: [['Keyboard', '10']],
      });
      expect(getCell(1, 1)).to.have.text('Keyboard');
      expect(getCell(1, 2)).to.have.text('10');
    });

    it('should use clipboard serialization when filling down complex values', async () => {
      const columns: GridColDef[] = [
        { field: 'id' },
        {
          field: 'status',
          editable: true,
          valueFormatter: (value: { label: string } | null) => value?.label ?? '',
          pastedValueParser: (value: string) => ({ label: value }),
          renderCell: (params) => params.value?.label ?? '',
        },
      ];
      const rows = [
        { id: 0, status: { label: 'Open' } },
        { id: 1, status: { label: 'Closed' } },
      ];
      const { user } = render(
        <TestDataGridSelection rows={rows} columns={columns} cellSelectionFillHandle />,
      );

      const startCell = getCell(0, 1);
      act(() => startCell.focus());
      await user.click(startCell);
      await user.keyboard('{Shift>}');
      await user.click(getCell(1, 1));
      await user.keyboard('{/Shift}');

      fireEvent.keyDown(startCell, { key: 'd', keyCode: 68, ctrlKey: true });

      await waitFor(() => {
        expect(getCell(1, 1)).to.have.text('Open');
      });
    });
  });

  describe('onCellSelectionModelChange', () => {
    it('should update the selection state when a cell is selected', async () => {
      const onCellSelectionModelChange = vi.fn();
      const { user } = render(
        <TestDataGridSelection
          cellSelectionModel={{}}
          onCellSelectionModelChange={onCellSelectionModelChange}
        />,
      );
      await user.click(getCell(0, 0));

      expect(onCellSelectionModelChange.mock.calls.length).to.equal(1);
      expect(onCellSelectionModelChange.mock.lastCall?.[0]).to.deep.equal({ '0': { id: true } });
    });

    // Context: https://github.com/mui/mui-x/issues/14184
    it('should add the new cell selection range to the existing state', async () => {
      const onCellSelectionModelChange = vi.fn();
      const { user } = render(
        <TestDataGridSelection
          cellSelectionModel={{ '0': { id: true } }}
          onCellSelectionModelChange={onCellSelectionModelChange}
        />,
      );

      // Add a new cell range to the selection
      await user.keyboard(isOSX ? '{Meta>}' : '{Control>}');
      await user.pointer([
        // touch the screen at element1
        { keys: '[MouseLeft>]', target: getCell(2, 0) },
        // move the touch pointer to element2
        { target: getCell(3, 0) },
        // release the touch pointer at the last position (element2)
        { keys: '[/MouseLeft]' },
      ]);
      await user.keyboard(isOSX ? '{/Meta}' : '{/Control}');

      expect(onCellSelectionModelChange.mock.lastCall?.[0]).to.deep.equal({
        '0': { id: true },
        '2': { id: true },
        '3': { id: true },
      });
    });
  });

  describe('apiRef', () => {
    describe('selectCellRange', () => {
      it('should select all cells within the given arguments if end > start', async () => {
        render(<TestDataGridSelection />);
        act(() =>
          apiRef.current?.selectCellRange({ id: 0, field: 'id' }, { id: 2, field: 'price1M' }),
        );

        expect(getCell(0, 0)).to.have.class('Mui-selected');
        expect(getCell(0, 1)).to.have.class('Mui-selected');
        expect(getCell(0, 2)).to.have.class('Mui-selected');

        expect(getCell(1, 0)).to.have.class('Mui-selected');
        expect(getCell(1, 1)).to.have.class('Mui-selected');
        expect(getCell(1, 2)).to.have.class('Mui-selected');

        expect(getCell(2, 0)).to.have.class('Mui-selected');
        expect(getCell(2, 1)).to.have.class('Mui-selected');
        expect(getCell(2, 2)).to.have.class('Mui-selected');
      });

      it('should select all cells within the given arguments if start > end', async () => {
        render(<TestDataGridSelection />);
        await act(() =>
          apiRef.current?.selectCellRange({ id: 0, field: 'id' }, { id: 2, field: 'price1M' }),
        );

        expect(getCell(0, 0)).to.have.class('Mui-selected');
        expect(getCell(0, 1)).to.have.class('Mui-selected');
        expect(getCell(0, 2)).to.have.class('Mui-selected');

        expect(getCell(1, 0)).to.have.class('Mui-selected');
        expect(getCell(1, 1)).to.have.class('Mui-selected');
        expect(getCell(1, 2)).to.have.class('Mui-selected');

        expect(getCell(2, 0)).to.have.class('Mui-selected');
        expect(getCell(2, 1)).to.have.class('Mui-selected');
        expect(getCell(2, 2)).to.have.class('Mui-selected');
      });

      it('should discard previously selected cells and keep only the ones inside the range', async () => {
        render(
          <TestDataGridSelection
            initialState={{ cellSelection: { 0: { id: true, currencyPair: true, price1M: true } } }}
          />,
        );

        expect(getCell(0, 0)).to.have.class('Mui-selected');
        expect(getCell(0, 1)).to.have.class('Mui-selected');
        expect(getCell(0, 2)).to.have.class('Mui-selected');

        act(() =>
          apiRef.current?.selectCellRange({ id: 1, field: 'id' }, { id: 2, field: 'price1M' }),
        );

        expect(getCell(0, 0)).not.to.have.class('Mui-selected');
        expect(getCell(0, 1)).not.to.have.class('Mui-selected');
        expect(getCell(0, 2)).not.to.have.class('Mui-selected');

        expect(getCell(1, 0)).to.have.class('Mui-selected');
        expect(getCell(1, 1)).to.have.class('Mui-selected');
        expect(getCell(1, 2)).to.have.class('Mui-selected');

        expect(getCell(2, 0)).to.have.class('Mui-selected');
        expect(getCell(2, 1)).to.have.class('Mui-selected');
        expect(getCell(2, 2)).to.have.class('Mui-selected');
      });

      it('should not select cells of non-selectable columns inside the range', async () => {
        const columns: GridColDef[] = [
          { field: 'id' },
          { field: 'actions', type: 'actions', getActions: () => [] },
          { field: 'name' },
        ];
        const rows = [
          { id: 0, name: 'Alice' },
          { id: 1, name: 'Bob' },
        ];
        render(<TestDataGridSelection columns={columns} rows={rows} />);
        act(() =>
          apiRef.current?.selectCellRange({ id: 0, field: 'id' }, { id: 1, field: 'name' }),
        );
        expect(apiRef.current?.getCellSelectionModel()).to.deep.equal({
          '0': { id: true, name: true },
          '1': { id: true, name: true },
        });
      });

      it('should not select cells of group footer rows inside the range', async () => {
        const columns: GridColDef[] = [
          { field: 'id' },
          { field: 'category' },
          { field: 'value', type: 'number' },
        ];
        const rows = [
          { id: 0, category: 'Cat A', value: 5 },
          { id: 1, category: 'Cat A', value: 10 },
          { id: 2, category: 'Cat B', value: 15 },
        ];
        render(
          <TestDataGridSelection
            columns={columns}
            rows={rows}
            initialState={{
              rowGrouping: { model: ['category'] },
              aggregation: { model: { value: 'sum' } },
            }}
            getAggregationPosition={() => 'footer'}
            defaultGroupingExpansionDepth={-1}
          />,
        );
        await microtasks();
        await act(() =>
          apiRef.current?.selectCellRange({ id: 0, field: 'id' }, { id: 2, field: 'value' }),
        );
        expect(Object.keys(apiRef.current!.getCellSelectionModel())).to.deep.equal([
          '0',
          '1',
          '2',
          'auto-generated-row-category/Cat B',
        ]);
      });
    });

    describe('getSelectedCellsAsArray', () => {
      it('should return the selected cells as an array', () => {
        render(
          <TestDataGridSelection
            cellSelectionModel={{ 0: { id: true, currencyPair: true, price1M: false } }}
          />,
        );
        expect(apiRef.current?.getSelectedCellsAsArray()).to.deep.equal([
          { id: 0, field: 'id' },
          { id: 0, field: 'currencyPair' },
        ]);
      });
    });
  });

  // JSDOM doesn't support scroll events
  describe.skipIf(isJSDOM)('Auto-scroll', () => {
    let rafStub: MockInstance;

    beforeEach(() => {
      rafStub = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    });

    afterEach(() => {
      rafStub.mockRestore();
    });

    it('should auto-scroll when the mouse approaches the bottom edge', async () => {
      const rowHeight = 30;
      const columnHeaderHeight = 50;
      const border = 1;
      const { user } = render(
        <TestDataGridSelection
          rowLength={20}
          rowHeight={30}
          columnHeaderHeight={50}
          height={rowHeight * 8 + columnHeaderHeight + 2 * border}
          width={400}
        />,
      );
      const cell11 = getCell(1, 1);
      const cell71 = getCell(7, 1);
      const virtualScroller = document.querySelector(`.${gridClasses.virtualScroller}`)!;
      const rect = virtualScroller.getBoundingClientRect();
      expect(virtualScroller.scrollTop).to.equal(0);
      await user.pointer([
        { keys: '[MouseLeft>]', target: cell11 },
        // 25=half speed
        { target: cell71, coords: { x: rect.x, y: rect.y + rect.height - 25 } },
        { keys: '[/MouseLeft]' },
      ]);
      expect(virtualScroller.scrollTop).to.equal(10);

      await act(async () => {
        virtualScroller.scrollTop = 0;
        virtualScroller.dispatchEvent(new Event('scroll'));
      });

      expect(virtualScroller.scrollTop).to.equal(0);

      // Test is a bit flaky, so we wrap the pointer in a waitFor to retry
      await waitFor(async () => {
        await user.pointer([
          { keys: '[MouseLeft>]', target: cell11 },
          // 0=full speed
          { target: cell71, coords: { x: rect.x, y: rect.y + rect.height + 0 } },
          { keys: '[/MouseLeft]' },
        ]);

        expect(virtualScroller.scrollTop).to.equal(20);
      });
    });

    it('should auto-scroll when the mouse approaches the top edge', async () => {
      const rowHeight = 30;
      const columnHeaderHeight = 50;
      const border = 1;
      const { user } = render(
        <TestDataGridSelection
          rowLength={20}
          rowHeight={30}
          columnHeaderHeight={50}
          height={rowHeight * 8 + columnHeaderHeight + 2 * border}
          width={400}
        />,
      );
      const cell11 = getCell(1, 1);
      const cell71 = getCell(7, 1);

      const virtualScroller = document.querySelector(`.${gridClasses.virtualScroller}`)!;
      const gridRect = grid('root')!.getBoundingClientRect();

      await act(async () => {
        virtualScroller.scrollTo({ top: 30 });
      });
      expect(virtualScroller.scrollTop).to.equal(30);

      await user.pointer([
        { keys: '[MouseLeft>]', target: cell71 },
        {
          target: cell11,
          coords: {
            x: gridRect.x,
            // 25=half speed
            y: gridRect.y + border + columnHeaderHeight + 25,
          },
        },
        { keys: '[/MouseLeft]' },
      ]);
      expect(virtualScroller.scrollTop).to.equal(20);

      await user.pointer([
        { keys: '[MouseLeft>]', target: cell71 },
        {
          target: cell11,
          coords: {
            x: gridRect.x,
            // 0=full speed
            y: gridRect.y + border + columnHeaderHeight + 0,
          },
        },
        { keys: '[/MouseLeft]' },
      ]);
      expect(virtualScroller.scrollTop).to.equal(0);
    });
  });

  describe('Fill handle', () => {
    const fillColumns = [
      { field: 'id', type: 'number' as const },
      { field: 'name', editable: true },
      { field: 'value', type: 'number' as const, editable: true },
      { field: 'category', editable: true },
      { field: 'readOnly' },
    ];
    const fillRows = [
      { id: 0, name: 'Alice', value: 10, category: 'A', readOnly: 'x' },
      { id: 1, name: 'Bob', value: 20, category: 'B', readOnly: 'y' },
      { id: 2, name: 'Charlie', value: 30, category: 'C', readOnly: 'z' },
      { id: 3, name: '', value: 0, category: '', readOnly: 'w' },
      { id: 4, name: '', value: 0, category: '', readOnly: 'v' },
      { id: 5, name: '', value: 0, category: '', readOnly: 'u' },
    ];

    describe('Fill handle visibility', () => {
      it('should not show fill handle when `cellSelectionFillHandle` is false', async () => {
        const { user } = render(<TestDataGridSelection columns={fillColumns} rows={fillRows} />);
        await user.click(getCell(0, 1)); // editable 'name' column
        expect(document.querySelector(`.${gridClasses['cell--withFillHandle']}`)).to.equal(null);
      });

      it('should show fill handle on the bottom-right cell of selection', async () => {
        const { user } = render(
          <TestDataGridSelection columns={fillColumns} rows={fillRows} cellSelectionFillHandle />,
        );
        await user.click(getCell(0, 1)); // editable 'name' column
        expect(getCell(0, 1)).to.have.class(gridClasses['cell--withFillHandle']);
      });

      it.skipIf(isJSDOM)(
        'should keep pinned cells sticky when they show the fill handle',
        async () => {
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              initialState={{ pinnedColumns: { left: ['id', 'name'] } }}
            />,
          );
          await user.click(getCell(0, 1)); // pinned column that is not the first one
          expect(getCell(0, 1)).to.have.class(gridClasses['cell--withFillHandle']);
          expect(window.getComputedStyle(getCell(0, 1)).position).to.equal('sticky');
        },
      );

      it('should show fill handle on the bottom-right cell of a multi-cell selection', async () => {
        const { user } = render(
          <TestDataGridSelection columns={fillColumns} rows={fillRows} cellSelectionFillHandle />,
        );
        await user.click(getCell(0, 1));
        await user.keyboard('{Shift>}');
        await user.click(getCell(2, 3));
        await user.keyboard('{/Shift}');

        // Only the bottom-right cell should have the fill handle
        expect(getCell(2, 3)).to.have.class(gridClasses['cell--withFillHandle']);
        expect(getCell(0, 1)).not.to.have.class(gridClasses['cell--withFillHandle']);
        expect(getCell(2, 1)).not.to.have.class(gridClasses['cell--withFillHandle']);
        expect(getCell(0, 3)).not.to.have.class(gridClasses['cell--withFillHandle']);
      });

      it('should not show fill handle if no selected column is editable', async () => {
        const { user } = render(
          <TestDataGridSelection columns={fillColumns} rows={fillRows} cellSelectionFillHandle />,
        );
        // Click non-editable 'id' column
        await user.click(getCell(0, 0));
        expect(document.querySelector(`.${gridClasses['cell--withFillHandle']}`)).to.equal(null);

        // Click non-editable 'readOnly' column
        await user.click(getCell(0, 4));
        expect(document.querySelector(`.${gridClasses['cell--withFillHandle']}`)).to.equal(null);
      });

      it('should show fill handle on focused cell after arrow navigation when no selection exists', async () => {
        const { user } = render(
          <TestDataGridSelection columns={fillColumns} rows={fillRows} cellSelectionFillHandle />,
        );
        await user.click(getCell(0, 1)); // 'name' (editable)
        expect(getCell(0, 1)).to.have.class(gridClasses['cell--withFillHandle']);

        // Arrow down clears selection, focuses cell(1, 1)
        await user.keyboard('{ArrowDown}');
        expect(getCell(1, 1)).to.have.class(gridClasses['cell--withFillHandle']);
        expect(getCell(0, 1)).not.to.have.class(gridClasses['cell--withFillHandle']);
      });

      it('should not show fill handle on focused non-editable cell after arrow navigation', async () => {
        const { user } = render(
          <TestDataGridSelection columns={fillColumns} rows={fillRows} cellSelectionFillHandle />,
        );
        await user.click(getCell(0, 1)); // 'name' (editable)
        // Arrow left to 'id' column (non-editable)
        await user.keyboard('{ArrowLeft}');
        expect(document.querySelector(`.${gridClasses['cell--withFillHandle']}`)).to.equal(null);
      });

      it('should show fill handle when at least one selected column in the row is editable', async () => {
        const { user } = render(
          <TestDataGridSelection columns={fillColumns} rows={fillRows} cellSelectionFillHandle />,
        );
        // Select range including 'id' (non-editable) and 'name' (editable)
        await user.click(getCell(0, 0));
        await user.keyboard('{Shift>}');
        await user.click(getCell(0, 1));
        await user.keyboard('{/Shift}');

        expect(document.querySelector(`.${gridClasses['cell--withFillHandle']}`)).not.to.equal(
          null,
        );
      });
    });

    describe('Ctrl+D - Fill down', () => {
      it('should fill down from focused cell when no selection exists', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        // Click cell then arrow down to clear selection but keep focus
        await user.click(getCell(0, 1)); // 'Alice'
        await user.keyboard('{ArrowDown}'); // focus moves to cell(1, 1) = 'Bob', selection cleared

        // Ctrl+D should fill from focused cell (Bob) down to cell(2, 1)
        fireEvent.keyDown(getCell(1, 1), { key: 'd', keyCode: 68, ctrlKey: true });

        await waitFor(() => {
          expect(getCell(2, 1).textContent).to.equal('Bob');
        });
        expect(processRowUpdateSpy.mock.calls.length).to.equal(1);
      });

      it('should fill the cell below with the selected cell value', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        const cell = getCell(0, 1); // 'Alice'
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'd', keyCode: 68, ctrlKey: true });

        await waitFor(() => {
          expect(getCell(1, 1).textContent).to.equal('Alice');
        });
        expect(processRowUpdateSpy.mock.calls.length).to.equal(1);
      });

      it('should move selection to the filled cell after single-cell fill', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        const cell = getCell(0, 1); // 'Alice'
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'd', keyCode: 68, ctrlKey: true });

        await waitFor(() => {
          expect(getCell(1, 1).textContent).to.equal('Alice');
        });
        expect(getCell(0, 1)).not.to.have.class('Mui-selected');
        expect(getCell(1, 1)).to.have.class('Mui-selected');
      });

      it('should not fill if the column is not editable', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        const cell = getCell(0, 0); // non-editable 'id' column
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'd', keyCode: 68, ctrlKey: true });

        expect(processRowUpdateSpy.mock.calls.length).to.equal(0);
        expect(getCell(1, 0).textContent).to.equal('1');
      });

      it('should not fill if the cell is in the last visible row', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        const cell = getCell(5, 1); // last row
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'd', keyCode: 68, ctrlKey: true });

        expect(processRowUpdateSpy.mock.calls.length).to.equal(0);
      });

      it('should fill all rows below the top row when multiple cells are selected', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        // Select cells (0,1), (1,1), (2,1) via Shift+click
        const startCell = getCell(0, 1);
        await user.click(startCell);
        await user.keyboard('{Shift>}');
        await user.click(getCell(2, 1));
        await user.keyboard('{/Shift}');

        fireEvent.keyDown(startCell, { key: 'd', keyCode: 68, ctrlKey: true });

        // Top row value 'Alice' should fill rows 1 and 2
        await waitFor(() => {
          expect(getCell(1, 1).textContent).to.equal('Alice');
        });
        expect(getCell(2, 1).textContent).to.equal('Alice');
        expect(processRowUpdateSpy.mock.calls.length).to.equal(2);
      });

      it('should skip non-editable columns when filling with Ctrl+D', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        // Select range including non-editable 'id' (col 0) and editable 'name' (col 1)
        const startCell = getCell(0, 0);
        await user.click(startCell);
        await user.keyboard('{Shift>}');
        await user.click(getCell(1, 1));
        await user.keyboard('{/Shift}');

        fireEvent.keyDown(startCell, { key: 'd', keyCode: 68, ctrlKey: true });

        // Only editable 'name' column should be filled
        await waitFor(() => {
          expect(getCell(1, 1).textContent).to.equal('Alice');
        });
        // Non-editable 'id' column should remain unchanged
        expect(getCell(1, 0).textContent).to.equal('1');
      });

      it('should fill down when a single row with multiple columns is selected', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        // Select name (col 1) and value (col 2) in row 0
        const startCell = getCell(0, 1);
        await user.click(startCell);
        await user.keyboard('{Shift>}');
        await user.click(getCell(0, 2));
        await user.keyboard('{/Shift}');

        fireEvent.keyDown(startCell, { key: 'd', keyCode: 68, ctrlKey: true });

        // Row 1 should be filled with row 0 values
        await waitFor(() => {
          expect(getCell(1, 1).textContent).to.equal('Alice');
        });
        expect(getCell(1, 2).textContent).to.equal('10');
        expect(processRowUpdateSpy.mock.calls.length).to.equal(1);
      });

      it('should skip non-editable columns when filling single-row multi-column with Ctrl+D', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        // Select id (col 0, non-editable) and name (col 1, editable) in row 0
        const startCell = getCell(0, 0);
        await user.click(startCell);
        await user.keyboard('{Shift>}');
        await user.click(getCell(0, 1));
        await user.keyboard('{/Shift}');

        fireEvent.keyDown(startCell, { key: 'd', keyCode: 68, ctrlKey: true });

        // Only editable 'name' column should be filled
        await waitFor(() => {
          expect(getCell(1, 1).textContent).to.equal('Alice');
        });
        // Non-editable 'id' column should remain unchanged
        expect(getCell(1, 0).textContent).to.equal('1');
      });
    });

    describe('Ctrl+R - Fill right', () => {
      it('should fill the cell to the right with the selected cell value', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        // value (col 2, number, editable) → category (col 3, string, editable)
        const cell = getCell(0, 2); // '10'
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'r', keyCode: 82, ctrlKey: true });

        await waitFor(() => {
          expect(getCell(0, 3).textContent).to.equal('10');
        });
        expect(processRowUpdateSpy.mock.calls.length).to.equal(1);
      });

      it('should move selection to the filled cell after single-cell fill right', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        // value (col 2) → category (col 3)
        const cell = getCell(0, 2);
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'r', keyCode: 82, ctrlKey: true });

        await waitFor(() => {
          expect(getCell(0, 3).textContent).to.equal('10');
        });
        expect(getCell(0, 2)).not.to.have.class('Mui-selected');
        expect(getCell(0, 3)).to.have.class('Mui-selected');
      });

      it('should not fill right if the target column is not editable', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        // category (col 3) → readOnly (col 4, non-editable)
        const cell = getCell(0, 3);
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'r', keyCode: 82, ctrlKey: true });

        expect(processRowUpdateSpy.mock.calls.length).to.equal(0);
        expect(getCell(0, 4).textContent).to.equal('x');
      });

      it('should fill all columns to the right of the leftmost column when multiple cells are selected', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        // Select name (col 1), value (col 2), category (col 3) via Shift+click
        const startCell = getCell(0, 1);
        await user.click(startCell);
        await user.keyboard('{Shift>}');
        await user.click(getCell(0, 3));
        await user.keyboard('{/Shift}');

        fireEvent.keyDown(startCell, { key: 'r', keyCode: 82, ctrlKey: true });

        // Leftmost value 'Alice' should fill value (col 2) and category (col 3)
        await waitFor(() => {
          expect(getCell(0, 3).textContent).to.equal('Alice');
        });
      });

      it('should fill right when a single column with multiple rows is selected', async () => {
        const processRowUpdateSpy = vi.fn((newRow) => newRow);
        const { user } = render(
          <TestDataGridSelection
            columns={fillColumns}
            rows={fillRows}
            cellSelectionFillHandle
            processRowUpdate={processRowUpdateSpy}
          />,
        );

        // Select value (col 2, number) for rows 0, 1, 2
        const startCell = getCell(0, 2);
        await user.click(startCell);
        await user.keyboard('{Shift>}');
        await user.click(getCell(2, 2));
        await user.keyboard('{/Shift}');

        fireEvent.keyDown(startCell, { key: 'r', keyCode: 82, ctrlKey: true });

        // category (col 3) should be filled with value column's values
        await waitFor(() => {
          expect(getCell(0, 3).textContent).to.equal('10');
        });
        expect(getCell(1, 3).textContent).to.equal('20');
        expect(getCell(2, 3).textContent).to.equal('30');
      });
    });

    describe.skipIf(isJSDOM)('Fill via mouse drag', () => {
      /* eslint-disable testing-library/no-unnecessary-act */
      async function simulateFillDrag(
        sourceCell: HTMLElement,
        targetCell: HTMLElement,
        options?: { handleSide?: 'left' | 'right' },
      ) {
        const handleSide = options?.handleSide ?? 'right';

        act(() => {
          const rect = sourceCell.getBoundingClientRect();
          fireEvent.mouseDown(sourceCell, {
            clientX: handleSide === 'left' ? rect.left + 4 : rect.right - 4,
            clientY: rect.bottom - 4,
          });
        });
        // Mousemove to target cell
        act(() => {
          const targetRect = targetCell.getBoundingClientRect();
          const moveEvent = new MouseEvent('mousemove', {
            clientX: targetRect.x + targetRect.width / 2,
            clientY: targetRect.y + targetRect.height / 2,
            bubbles: true,
          });
          document.dispatchEvent(moveEvent);
        });
        // Wait for rAF-throttled mousemove handler to execute
        await act(async () => {
          await new Promise((resolve) => {
            requestAnimationFrame(() => {
              requestAnimationFrame(resolve as FrameRequestCallback);
            });
          });
        });
        // Mouseup triggers applyFill
        act(() => {
          document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        });
      }
      /* eslint-enable testing-library/no-unnecessary-act */

      describe('Vertical fill', () => {
        it('should fill down when dragging the fill handle downward', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          await user.click(getCell(0, 1)); // 'Alice'

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(2, 1));

          await waitFor(() => {
            expect(getCell(1, 1).textContent).to.equal('Alice');
          });
          expect(getCell(2, 1).textContent).to.equal('Alice');
          expect(processRowUpdateSpy.mock.calls.length).to.equal(2);
        });

        it('should start fill drag from the bottom-left corner in RTL', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = renderRtl(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          await user.click(getCell(0, 1)); // 'Alice'

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(2, 1), { handleSide: 'left' });

          await waitFor(() => {
            expect(getCell(1, 1).textContent).to.equal('Alice');
          });
          expect(getCell(2, 1).textContent).to.equal('Alice');
          expect(processRowUpdateSpy.mock.calls.length).to.equal(2);
        });

        it('should cycle source values when filling with multiple source rows', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              height={500}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          // Select rows 0 and 1 in 'name' column ("Alice", "Bob")
          await user.click(getCell(0, 1));
          await user.keyboard('{Shift>}');
          await user.click(getCell(1, 1));
          await user.keyboard('{/Shift}');

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(5, 1));

          // Should cycle: Alice, Bob, Alice, Bob
          await waitFor(() => {
            expect(getCell(2, 1).textContent).to.equal('Alice');
          });
          expect(getCell(3, 1).textContent).to.equal('Bob');
          expect(getCell(4, 1).textContent).to.equal('Alice');
          expect(getCell(5, 1).textContent).to.equal('Bob');
        });

        it('should extend selection to include filled cells', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          await user.click(getCell(0, 1)); // 'Alice'

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(2, 1));

          await waitFor(() => {
            expect(getCell(1, 1).textContent).to.equal('Alice');
          });
          // All target cells should be selected
          expect(getCell(1, 1)).to.have.class('Mui-selected');
          expect(getCell(2, 1)).to.have.class('Mui-selected');
        });

        it('should fill multiple columns simultaneously', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          // Select cells in 'name' and 'value' columns for row 0
          await user.click(getCell(0, 1));
          await user.keyboard('{Shift>}');
          await user.click(getCell(0, 2));
          await user.keyboard('{/Shift}');

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(2, 2));

          // Both columns should be filled
          await waitFor(() => {
            expect(getCell(1, 1).textContent).to.equal('Alice');
          });
          expect(getCell(2, 1).textContent).to.equal('Alice');
          expect(getCell(1, 2).textContent).to.equal('10');
          expect(getCell(2, 2).textContent).to.equal('10');
        });
      });

      describe('Horizontal fill', () => {
        it('should fill right when dragging the fill handle to the right', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          // Select 'value' column (number) and drag right to 'category' (string)
          await user.click(getCell(0, 2)); // value=10

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(0, 3)); // drag to 'category' column

          await waitFor(() => {
            expect(getCell(0, 3).textContent).to.equal('10');
          });
        });

        it('should only fill selected rows when horizontal filling with gaps', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          // Select rows 0 and 2 in 'value' column (skipping row 1)
          await user.click(getCell(0, 2)); // value=10
          await user.keyboard('{Control>}');
          await user.click(getCell(2, 2)); // value=30
          await user.keyboard('{/Control}');

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          // Drag right to 'category' column
          await simulateFillDrag(handleCell, getCell(2, 3));

          await waitFor(() => {
            expect(getCell(0, 3).textContent).to.equal('10');
          });
          expect(getCell(2, 3).textContent).to.equal('30');
          // Row 1 should NOT be filled (it was not selected)
          expect(processRowUpdateSpy.mock.calls.length).to.equal(2);
          expect(getCell(1, 3).textContent).to.equal('B');
        });

        it('should map source columns to target columns by offset', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          // Select 'name' and 'value' columns (cols 1 and 2)
          await user.click(getCell(0, 1));
          await user.keyboard('{Shift>}');
          await user.click(getCell(0, 2));
          await user.keyboard('{/Shift}');

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          // Drag right by 2 columns (to col 3 and beyond if available)
          await simulateFillDrag(handleCell, getCell(0, 3)); // 'category' column

          // Target col 3 should get source col 1 ('name') value by offset
          await waitFor(() => {
            expect(getCell(0, 3).textContent).to.equal('Alice');
          });
        });
      });

      describe('Fill preview', () => {
        it('should remove fill preview classes after mouse release', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          await user.click(getCell(0, 1)); // 'Alice'

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(2, 1));

          // Wait for batched row updates to flush
          await waitFor(() => {
            expect(getCell(1, 1).textContent).to.equal('Alice');
          });

          // After mouseup, no elements should have fill preview class
          expect(document.querySelectorAll(`.${gridClasses['cell--fillPreview']}`).length).to.equal(
            0,
          );
        });

        it('should keep the pinned cell background opaque inside the fill preview', async () => {
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              initialState={{ pinnedColumns: { left: ['id', 'name'] } }}
            />,
          );

          await user.click(getCell(0, 1)); // pinned column that is not the first one

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          /* eslint-disable testing-library/no-unnecessary-act */
          act(() => {
            const rect = handleCell.getBoundingClientRect();
            fireEvent.mouseDown(handleCell, {
              clientX: rect.right - 4,
              clientY: rect.bottom - 4,
            });
          });
          act(() => {
            const targetRect = getCell(2, 1).getBoundingClientRect();
            document.dispatchEvent(
              new MouseEvent('mousemove', {
                clientX: targetRect.x + targetRect.width / 2,
                clientY: targetRect.y + targetRect.height / 2,
                bubbles: true,
              }),
            );
          });
          // Wait for rAF-throttled mousemove handler to execute
          await act(async () => {
            await new Promise((resolve) => {
              requestAnimationFrame(() => {
                requestAnimationFrame(resolve as FrameRequestCallback);
              });
            });
          });

          // The preview is still active here, the mouse has not been released yet
          const previewCell = getCell(1, 1); // pinned column, inside the fill preview
          expect(previewCell).to.have.class(gridClasses['cell--fillPreview']);
          expect(window.getComputedStyle(previewCell).backgroundColor).to.equal(
            window.getComputedStyle(getCell(4, 1)).backgroundColor, // same pinned column, outside the preview
          );

          act(() => {
            document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
          });
          /* eslint-enable testing-library/no-unnecessary-act */

          // Wait for the batched row updates triggered by the release to flush
          await waitFor(() => {
            expect(getCell(1, 1).textContent).to.equal('Alice');
          });
        });
      });

      describe('Non-editable columns', () => {
        it('should not update non-editable columns during fill', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          // Select editable 'name' (col 1) and non-editable 'id' (col 0) via Shift+Click
          // Since 'name' is editable, the fill handle should appear
          await user.click(getCell(0, 1)); // 'Alice' in name
          await user.keyboard('{Shift>}');
          await user.click(getCell(0, 2)); // value=10
          await user.keyboard('{/Shift}');

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(2, 2));

          // Editable columns should be filled
          await waitFor(() => {
            expect(getCell(1, 1).textContent).to.equal('Alice');
          });
          expect(getCell(2, 1).textContent).to.equal('Alice');
          // Non-editable 'id' column (col 0) should remain unchanged
          expect(getCell(1, 0).textContent).to.equal('1');
          expect(getCell(2, 0).textContent).to.equal('2');
        });
      });

      describe('processRowUpdate integration', () => {
        it('should call processRowUpdate for each affected row', async () => {
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={fillColumns}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          await user.click(getCell(0, 1)); // 'Alice'

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(2, 1));

          await waitFor(() => {
            expect(processRowUpdateSpy.mock.calls.length).to.equal(2);
          });
          // First call: row 1
          expect(processRowUpdateSpy.mock.calls[0][0].name).to.equal('Alice');
          expect((processRowUpdateSpy.mock.calls[0] as any)[1].name).to.equal('Bob');
          // Second call: row 2
          expect(processRowUpdateSpy.mock.calls[1][0].name).to.equal('Alice');
          expect((processRowUpdateSpy.mock.calls[1] as any)[1].name).to.equal('Charlie');
        });
      });

      describe('pastedValueParser', () => {
        it('should use pastedValueParser when filling a number column', async () => {
          const pastedValueParserSpy = vi.fn((value: string) => Number(value) || 0);
          const columnsWithParser = [
            { field: 'id', type: 'number' as const },
            { field: 'name', editable: true },
            {
              field: 'value',
              type: 'number' as const,
              editable: true,
              pastedValueParser: pastedValueParserSpy,
            },
            { field: 'category', editable: true },
          ];
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={columnsWithParser}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          await user.click(getCell(0, 2)); // value=10

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(1, 2));

          await waitFor(() => {
            expect(pastedValueParserSpy.mock.calls.length).to.be.greaterThan(0);
          });
          expect(processRowUpdateSpy.mock.calls.length).to.equal(1);
        });

        it('should use valueParser as fallback when pastedValueParser is not defined', async () => {
          const valueParserSpy = vi.fn((value: string) => Number(value) || 0);
          const columnsWithValueParser = [
            { field: 'id', type: 'number' as const },
            { field: 'name', editable: true },
            {
              field: 'value',
              type: 'number' as const,
              editable: true,
              valueParser: valueParserSpy,
            },
            { field: 'category', editable: true },
          ];
          const processRowUpdateSpy = vi.fn((newRow) => newRow);
          const { user } = render(
            <TestDataGridSelection
              columns={columnsWithValueParser}
              rows={fillRows}
              cellSelectionFillHandle
              processRowUpdate={processRowUpdateSpy}
            />,
          );

          await user.click(getCell(0, 2)); // value=10

          const handleCell = document.querySelector(
            `.${gridClasses['cell--withFillHandle']}`,
          )! as HTMLElement;

          await simulateFillDrag(handleCell, getCell(1, 2));

          await waitFor(() => {
            expect(valueParserSpy.mock.calls.length).to.be.greaterThan(0);
          });
          expect(processRowUpdateSpy.mock.calls.length).to.equal(1);
        });
      });
    });
  });
});
