import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import {
  createRenderer,
  screen,
  act,
  waitFor,
  fireEvent,
  flushMicrotasks,
} from '@mui/internal-test-utils';
import {
  DataGrid,
  GridActionsCellItem,
  GridEditModes,
  useGridApiRef,
  gridRowSelectionIdsSelector,
  gridClasses,
} from '@mui/x-data-grid';
import type { DataGridProps, GridRowId, GridApi, GridRowSelectionModel } from '@mui/x-data-grid';
import {
  getCell,
  getRow,
  getRows,
  getColumnHeaderCell,
  getColumnHeadersTextContent,
  getActiveCell,
  getActiveColumnHeader,
  grid,
  includeRowSelection,
  excludeRowSelection,
} from 'test/utils/helperFn';
import { getBasicGridData } from '@mui/x-data-grid-generator';
import { isJSDOM } from 'test/utils/skipIf';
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

describe('<DataGrid /> - Row selection', () => {
  const { render } = createRenderer();

  const defaultData = getBasicGridData(4, 2);

  function TestDataGridSelection(props: Partial<DataGridProps>) {
    return (
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          {...defaultData}
          {...props}
          autoHeight={isJSDOM}
          experimentalFeatures={{
            // Unsure why this fails with `user.click` but not with `fireEvent.click`
            warnIfFocusStateIsNotSynced: false,
            ...props.experimentalFeatures,
          }}
        />
      </div>
    );
  }

  // Context: https://github.com/mui/mui-x/issues/15079
  it('should not call `onRowSelectionModelChange` twice when using filterMode="server"', async () => {
    const onRowSelectionModelChange = vi.fn();
    function TestDataGrid() {
      const [, setRowSelectionModel] = React.useState<GridRowSelectionModel>(
        includeRowSelection([]),
      );
      const handleRowSelectionModelChange = React.useCallback((model: GridRowSelectionModel) => {
        setRowSelectionModel(model);
        onRowSelectionModelChange(model);
      }, []);
      return (
        <TestDataGridSelection
          getRowId={(row) => row.id}
          checkboxSelection
          onRowSelectionModelChange={handleRowSelectionModelChange}
          filterMode="server"
        />
      );
    }
    const { user } = render(<TestDataGrid />);
    await user.click(getCell(0, 0).querySelector('input')!);
    expect(onRowSelectionModelChange.mock.calls.length).to.equal(1);
  });

  describe('prop: checkboxSelection = false (single selection)', () => {
    it('should select one row at a time on click WITHOUT ctrl or meta pressed', async () => {
      const { user } = render(<TestDataGridSelection />);
      await user.click(getCell(0, 0));
      expect(getSelectedRowIds()).to.deep.equal([0]);
      await user.click(getCell(1, 0));
      expect(getSelectedRowIds()).to.deep.equal([1]);
    });

    it(`should deselect the selected row on click`, async () => {
      const { user } = render(<TestDataGridSelection />);
      await user.click(getCell(0, 0));
      expect(getSelectedRowIds()).to.deep.equal([0]);
      await user.click(getCell(0, 0));
      expect(getSelectedRowIds()).to.deep.equal([]);
    });

    ['Meta', 'Ctrl'].forEach((key) => {
      it(`should select one row at a time on click WITH ${key} pressed`, async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.keyboard(`{${key}>}`);
        await user.click(getCell(0, 0));
        expect(getSelectedRowIds()).to.deep.equal([0]);
        await user.click(getCell(1, 0));
        await user.keyboard(`{/${key}}`);
        expect(getSelectedRowIds()).to.deep.equal([1]);
      });

      it(`should deselect the selected row on click WITH ${key} pressed`, async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.click(getCell(0, 0));
        expect(getSelectedRowIds()).to.deep.equal([0]);
        await user.keyboard(`{${key}>}`);
        await user.click(getCell(0, 0));
        await user.keyboard(`{/${key}}`);
        expect(getSelectedRowIds()).to.deep.equal([]);
      });
    });

    it('should not select a range with shift pressed', async () => {
      const { user } = render(<TestDataGridSelection />);
      await user.click(getCell(0, 0));
      expect(getSelectedRowIds()).to.deep.equal([0]);
      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 0));
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([2]);
    });
  });

  describe('prop: checkboxSelection = false (single selection), with keyboard events', () => {
    it('should select one row at a time on Shift + Space', async () => {
      const { user } = render(<TestDataGridSelection disableRowSelectionOnClick />);

      const cell0 = getCell(0, 0);
      await user.click(cell0);
      await user.keyboard('{Shift>}[Space]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([0]);

      const cell1 = getCell(1, 0);
      await user.click(cell1);
      await user.keyboard('{Shift>}[Space]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([1]);
    });

    [GridEditModes.Cell, GridEditModes.Row].forEach((editMode) => {
      it(`should select row on Shift + Space without starting editing the ${editMode}`, async () => {
        const onCellEditStart = vi.fn();
        const { user } = render(
          <TestDataGridSelection
            columns={[
              { field: 'id', type: 'number' },
              { field: 'name', editable: true },
            ]}
            rows={[
              { id: 0, name: 'React' },
              { id: 1, name: 'Vue' },
            ]}
            onCellEditStart={onCellEditStart}
            editMode={editMode}
            disableRowSelectionOnClick
          />,
        );
        expect(onCellEditStart.mock.calls.length).to.equal(0);

        const cell01 = getCell(0, 1);
        await user.click(cell01);

        await user.keyboard('{Shift>}[Space]{/Shift}');

        expect(onCellEditStart.mock.calls.length).to.equal(0);
        expect(getSelectedRowIds()).to.deep.equal([0]);

        const cell11 = getCell(1, 1);
        await user.click(cell11);
        await user.keyboard('{Shift>}[Space]{/Shift}');

        expect(onCellEditStart.mock.calls.length).to.equal(0);
        expect(getSelectedRowIds()).to.deep.equal([1]);
      });
    });

    it(`should deselect the selected row on Shift + Space`, async () => {
      const { user } = render(<TestDataGridSelection disableRowSelectionOnClick />);
      const cell00 = getCell(0, 0);
      await user.click(cell00);

      await user.keyboard('{Shift>}[Space]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([0]);

      await user.keyboard('{Shift>}[Space]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([]);
    });

    it('should not select a range with shift pressed', async () => {
      const { user } = render(<TestDataGridSelection disableRowSelectionOnClick />);
      const cell00 = getCell(0, 0);
      await user.click(cell00);

      await user.keyboard('{Shift>}[Space]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([0]);

      await user.keyboard('{Shift>}[ArrowDown]{/Shift}');

      expect(getSelectedRowIds()).to.deep.equal([1]);
    });
  });

  describe('prop: checkboxSelection = true (multi selection)', () => {
    it('should allow to toggle prop.checkboxSelection', () => {
      const { setProps } = render(<TestDataGridSelection />);
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'Currency Pair']);
      expect(getColumnHeaderCell(0).querySelectorAll('input')).to.have.length(0);
      setProps({ checkboxSelection: true });
      expect(getColumnHeadersTextContent()).to.deep.equal(['', 'id', 'Currency Pair']);
      expect(getColumnHeaderCell(0).querySelectorAll('input')).to.have.length(1);
    });

    it('should check then uncheck when clicking twice the row', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      expect(getSelectedRowIds()).to.deep.equal([]);
      expect(getRow(0).querySelector('input')).to.have.property('checked', false);

      await user.click(getCell(0, 1));
      expect(getSelectedRowIds()).to.deep.equal([0]);
      expect(getRow(0).querySelector('input')).to.have.property('checked', true);

      await user.click(getCell(0, 1));
      expect(getSelectedRowIds()).to.deep.equal([]);
      expect(getRow(0).querySelector('input')).to.have.property('checked', false);
    });

    it('should check and uncheck when double clicking the checkbox', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      expect(getSelectedRowIds()).to.deep.equal([]);
      expect(getRow(0).querySelector('input')).to.have.property('checked', false);

      await user.click(getCell(0, 0).querySelector('input')!);
      expect(getSelectedRowIds()).to.deep.equal([0]);
      expect(getRow(0).querySelector('input')).to.have.property('checked', true);

      await user.click(getCell(0, 0).querySelector('input')!);
      expect(getSelectedRowIds()).to.deep.equal([]);
      expect(getRow(0).querySelector('input')).to.have.property('checked', false);
    });

    it('should set focus on the cell when clicking the checkbox', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      expect(getActiveCell()).to.equal(null);

      const checkboxInput = getCell(0, 0).querySelector('input');

      await user.click(checkboxInput!);

      expect(getActiveCell()).to.equal('0-0');
    });

    it('should return all row IDs when selection type is exclude with empty ids', async () => {
      // Context: https://github.com/mui/mui-x/issues/17878#issuecomment-3084263294
      const onRowSelectionModelChange = vi.fn();
      const apiRef: RefObject<GridApi | null> = { current: null };

      function TestWithApiRef() {
        return (
          <TestDataGridSelection
            checkboxSelection
            apiRef={apiRef}
            onRowSelectionModelChange={onRowSelectionModelChange}
          />
        );
      }

      const { user } = render(<TestWithApiRef />);

      // Click "Select All" checkbox
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows' });
      await user.click(selectAllCheckbox);

      // The callback should be called with exclude type and empty ids
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(1);
      const selectionModel = onRowSelectionModelChange.mock.calls[0][0];
      expect(selectionModel.type).to.equal('exclude');
      expect(selectionModel.ids.size).to.equal(0);

      // Verify that all rows are visually selected
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3]);

      // Verify that `gridRowSelectionIdsSelector` returns all row data
      const selectedRows = gridRowSelectionIdsSelector(apiRef);
      expect(selectedRows.size).to.equal(4);
      expect(Array.from(selectedRows.keys())).to.deep.equal([0, 1, 2, 3]);
    });

    it('should handle exclude type selection when deselecting a single row after select all', async () => {
      // Context: https://github.com/mui/mui-x/issues/17878#issuecomment-3084263294
      const onRowSelectionModelChange = vi.fn();
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      // First select all rows
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows' });
      await user.click(selectAllCheckbox);

      // Reset the spy to check the next call
      onRowSelectionModelChange.mockClear();

      // Deselect one row
      await user.click(getCell(1, 0).querySelector('input')!);

      // Should still be exclude type but with the deselected row ID
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(1);
      const selectionModel = onRowSelectionModelChange.mock.calls[0][0];
      expect(selectionModel.type).to.equal('exclude');
      expect(selectionModel.ids.size).to.equal(1);
      expect(selectionModel.ids.has(1)).to.equal(true);

      // Verify visual selection (all rows except row 1)
      expect(getSelectedRowIds()).to.deep.equal([0, 2, 3]);
    });

    it('should select all visible rows regardless of pagination', async () => {
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          initialState={{ pagination: { paginationModel: { pageSize: 1 } } }}
          pageSizeOptions={[1]}
        />,
      );
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows' });
      await user.click(selectAllCheckbox);
      expect(getSelectedRowIds()).to.deep.equal([0]);
      await user.click(screen.getByRole('button', { name: /next page/i }));
      expect(getSelectedRowIds()).to.deep.equal([1]);
    });

    it('should check the checkbox when there is no rows', () => {
      render(<TestDataGridSelection rows={[]} checkboxSelection />);
      const selectAll = screen.getByRole('checkbox', {
        name: /select all rows/i,
      });
      expect(selectAll).to.have.property('checked', false);
    });

    it('should disable the checkbox if isRowSelectable returns false', () => {
      render(
        <TestDataGridSelection isRowSelectable={(params) => params.id === 0} checkboxSelection />,
      );
      expect(getRow(0).querySelector('input')?.getAttribute('aria-disabled')).to.equal(null);
      expect(getRow(1).querySelector('input')?.getAttribute('aria-disabled')).to.equal('true');
      expect(getRow(1).querySelector('input')?.getAttribute('disabled')).to.equal('');
    });

    it('disabled checkboxes cannot be selected', async () => {
      render(
        <TestDataGridSelection isRowSelectable={(params) => params.id === 0} checkboxSelection />,
      );

      const firstCheckbox = getCell(0, 0).querySelector('input');
      act(() => {
        firstCheckbox?.click();
      });

      expect(getSelectedRowIds()).to.deep.equal([0]);
      // user.click() doesn't work here because of `pointer-events: none`
      const secondCheckbox = getCell(1, 0).querySelector('input');
      act(() => {
        secondCheckbox?.click();
      });

      expect(getSelectedRowIds()).to.deep.equal([0]);
    });

    it('disabled checkboxes cannot be focused', async () => {
      const { user } = render(
        <TestDataGridSelection isRowSelectable={(params) => params.id !== 1} checkboxSelection />,
      );

      expect(getSelectedRowIds()).to.deep.equal([]);
      const firstCheckbox = getCell(0, 0).querySelector('input');
      await user.keyboard('{Tab}');
      await user.keyboard('{ArrowDown}');
      expect(document.activeElement).to.equal(firstCheckbox);

      await user.keyboard('{ArrowDown}');
      const secondCheckboxCell = getCell(1, 0);
      const secondCheckbox = secondCheckboxCell.querySelector('input');
      expect(secondCheckbox?.getAttribute('tabindex')).to.equal('-1');
      expect(document.activeElement).to.equal(secondCheckboxCell);
    });

    it('should select a range with shift pressed when clicking the row', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      await user.click(getCell(0, 1));
      expect(getSelectedRowIds()).to.deep.equal([0]);
      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 1));
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);
    });

    it('should create selection range only between selected rows', async () => {
      const extendedData = getBasicGridData(10, 2);
      const { user } = render(
        <TestDataGridSelection checkboxSelection disableVirtualization {...extendedData} />,
      );

      await user.click(getCell(0, 1));
      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 1));
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);

      const headerCheckbox = getColumnHeaderCell(0).querySelector('input')!;
      await user.click(headerCheckbox); // Select all
      await user.click(headerCheckbox); // Then unselect all
      expect(getSelectedRowIds()).to.deep.equal([]);

      await user.keyboard('{Shift>}');
      await user.click(getCell(5, 1));
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([5]);
    });

    it('should select a range with shift pressed when clicking the checkbox', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      await user.click(getCell(0, 0).querySelector('input')!);
      expect(getSelectedRowIds()).to.deep.equal([0]);
      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 0).querySelector('input')!);
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);
    });

    // Context: https://github.com/mui/mui-x/issues/17441
    it('should deselect a row within the range when clicking the row', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      await user.click(getCell(0, 1));
      expect(getSelectedRowIds()).to.deep.equal([0]);
      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 1));
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);
      await user.click(getCell(1, 1));
      expect(getSelectedRowIds()).to.deep.equal([0, 2]);
    });

    it('should unselect from last clicked cell to cell after clicked cell if clicking inside a selected range', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection disableVirtualization />);
      await user.click(getCell(0, 0).querySelector('input')!);
      expect(getSelectedRowIds()).to.deep.equal([0]);

      await user.keyboard('{Shift>}');
      await user.click(getCell(3, 0).querySelector('input')!);
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3]);

      await user.keyboard('{Shift>}');
      await user.click(getCell(1, 0).querySelector('input')!);
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([0, 1]);
    });

    it('should not change the selection with shift pressed when clicking on the last row of the selection', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      await user.click(getCell(0, 0).querySelector('input')!);
      expect(getSelectedRowIds()).to.deep.equal([0]);

      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 0).querySelector('input')!);
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);

      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 0).querySelector('input')!);
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);
    });

    it('should reset selected rows when turning off checkboxSelection', async () => {
      const { setProps, user } = render(<TestDataGridSelection checkboxSelection />);
      await user.click(getCell(0, 0).querySelector('input')!);
      await user.click(getCell(1, 0).querySelector('input')!);
      expect(getSelectedRowIds()).to.deep.equal([0, 1]);
      setProps({ checkboxSelection: false });
      expect(getSelectedRowIds()).to.deep.equal([]);
    });

    it('should reset row selection in the current page as selected when turning off checkboxSelection', async () => {
      const { setProps, user } = render(
        <TestDataGridSelection
          checkboxSelection
          pagination
          initialState={{ pagination: { paginationModel: { pageSize: 2 } } }}
          pageSizeOptions={[2]}
        />,
      );
      await user.click(getCell(0, 0).querySelector('input')!);
      expect(getSelectedRowIds()).to.deep.equal([0]);
      await user.click(screen.getByRole('button', { name: /next page/i }));
      await user.click(getCell(2, 0).querySelector('input')!);
      expect(screen.getByText('2 rows selected')).not.to.equal(null);
      setProps({ checkboxSelection: false });
      expect(getSelectedRowIds()).to.deep.equal([]);
      expect(screen.queryByText('2 row selected')).to.equal(null);
    });

    it('should set the correct aria-label on the column header checkbox', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      expect(screen.queryByRole('checkbox', { name: 'Unselect all rows' })).to.equal(null);
      expect(screen.queryByRole('checkbox', { name: 'Select all rows' })).not.to.equal(null);
      await user.click(screen.getByRole('checkbox', { name: 'Select all rows' }));
      expect(screen.queryByRole('checkbox', { name: 'Select all rows' })).to.equal(null);
      expect(screen.queryByRole('checkbox', { name: 'Unselect all rows' })).not.to.equal(null);
    });

    it('should set the correct aria-label on the cell checkbox', async () => {
      const { user } = render(
        <TestDataGridSelection checkboxSelection rows={[{ id: 0, name: 'React' }]} />,
      );
      expect(screen.queryByRole('checkbox', { name: 'Unselect row' })).to.equal(null);
      expect(screen.queryByRole('checkbox', { name: 'Select row' })).not.to.equal(null);
      await user.click(screen.getByRole('checkbox', { name: 'Select row' }));
      expect(screen.queryByRole('checkbox', { name: 'Select row' })).to.equal(null);
      expect(screen.queryByRole('checkbox', { name: 'Unselect row' })).not.to.equal(null);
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

    it('keyboard navigation when disableMultipleRowSelection is true', async () => {
      const { user } = render(
        <div>
          <button>Before</button>
          <TestDataGridSelection checkboxSelection disableMultipleRowSelection hideFooter />
          <button>After</button>
        </div>,
      );

      // Tab into the grid and focus first column header (checkbox column)
      await user.keyboard('{Tab}{Tab}');
      expect(getActiveColumnHeader()).to.equal('0');

      // Arrow down to the first cell
      await user.keyboard('{ArrowDown}');
      expect(getActiveCell()).to.equal('0-0');

      // Tab out of the grid
      await user.keyboard('{Tab}');
      expect(document.activeElement).to.equal(screen.getByRole('button', { name: 'After' }));

      // Tab back into the grid - focus should return to the last focused cell
      await user.keyboard('{Shift>}{Tab}{/Shift}');
      expect(getActiveCell()).to.equal('0-0');

      await user.keyboard('{ArrowUp}');
      expect(getActiveColumnHeader()).to.equal('0');

      // Tab out to button before
      await user.keyboard('{Shift>}{Tab}{/Shift}');
      expect(document.activeElement).to.equal(screen.getByRole('button', { name: 'Before' }));

      await user.keyboard('{Tab}');
      expect(getActiveColumnHeader()).to.equal('0');
    });

    it('should remove the selection from rows that are filtered out', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows' });
      await user.click(selectAllCheckbox);
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3]);
      expect(grid('selectedRowCount')?.textContent).to.equal('4 rows selected');

      const idText = screen.getByRole('columnheader', { name: 'id' });
      await user.hover(idText);
      const idMenu = idText.querySelector('button[aria-label="id column menu"]')!;
      await user.click(idMenu);

      const filterButton = screen.getByText('Filter');
      await user.click(filterButton);

      await user.type(screen.getByLabelText('Value'), '1');

      await waitFor(() => {
        // Previous selection is cleaned with only the filtered rows
        expect(getSelectedRowIds()).to.deep.equal([1]);
      });
      expect(grid('selectedRowCount')?.textContent).to.equal('1 row selected');
    });

    it('should only select filtered items when "select all" is toggled after applying a filter', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);

      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows' });
      await user.click(selectAllCheckbox);
      await waitFor(() => {
        expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3]);
      });
      expect(grid('selectedRowCount')?.textContent).to.equal('4 rows selected');

      const idText = screen.getByRole('columnheader', { name: 'id' });
      await user.hover(idText);
      const idMenu = idText.querySelector('button[aria-label="id column menu"]')!;
      await user.click(idMenu);

      const filterButton = screen.getByText('Filter');
      await user.click(filterButton);

      await user.type(screen.getByLabelText('Value'), '1');

      await waitFor(() => {
        // Previous selection is cleared and only the filtered row is selected
        expect(getSelectedRowIds()).to.deep.equal([1]);
      });
      expect(grid('selectedRowCount')?.textContent).to.equal('1 row selected');

      await user.click(selectAllCheckbox); // Unselect all
      await waitFor(() => {
        expect(getSelectedRowIds()).to.deep.equal([]);
      });
      expect(grid('selectedRowCount')).to.equal(null);

      await user.click(selectAllCheckbox); // Select all filtered rows
      await waitFor(() => {
        expect(getSelectedRowIds()).to.deep.equal([1]);
      });
      expect(grid('selectedRowCount')?.textContent).to.equal('1 row selected');
    });

    it('should select all the rows when clicking on "Select All" checkbox in indeterminate state', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows' });
      await user.click(screen.getAllByRole('checkbox', { name: /select row/i })[0]);
      await user.click(selectAllCheckbox);
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3]);
    });
  });

  describe('prop: checkboxSelection = true (multi selection), with keyboard events', () => {
    // Context: https://github.com/mui/mui-x/issues/15352
    it('should select all rows when pressing Ctrl+A after a click on the empty space of a row', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      await user.click(getRow(1).querySelector(`.${gridClasses.cellEmpty}`)!);
      expect(getSelectedRowIds()).to.deep.equal([1]);
      expect(getActiveCell()).to.equal('1-2');

      fireEvent.keyDown(getCell(1, 2), { key: 'a', keyCode: 65, ctrlKey: true });
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3]);
    });

    it('should select row below when pressing "ArrowDown" + shiftKey', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      await user.click(getCell(2, 1));
      expect(getSelectedRowIds()).to.deep.equal([2]);
      await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([2, 3]);
      await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([2, 3]); // Already on the last row
    });

    it('should unselect previous row when pressing "ArrowDown" + shiftKey', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      await user.click(getCell(3, 1));
      expect(getSelectedRowIds()).to.deep.equal([3]);

      await user.keyboard('{Shift>}');
      await user.click(getCell(1, 1));
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([1, 2, 3]);

      await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([2, 3]);
    });

    it('should not unselect row above when pressing "ArrowDown" + shiftKey', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      await user.click(getCell(1, 1));
      expect(getSelectedRowIds()).to.deep.equal([1]);

      await user.keyboard('{Shift>}');
      await user.click(getCell(2, 1));
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([1, 2]);

      await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([1, 2, 3]);

      await user.keyboard('{ArrowDown}');
      expect(getSelectedRowIds()).to.deep.equal([1, 2, 3]); // Already on the last row
    });

    it('should unselect previous row when pressing "ArrowUp" + shiftKey', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      await user.click(getCell(2, 1));
      expect(getSelectedRowIds()).to.deep.equal([2]);

      await user.keyboard('{Shift>}');
      await user.click(getCell(3, 1));
      await user.keyboard('{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([2, 3]);

      await user.keyboard('{Shift>}[ArrowUp]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([2]);
    });

    it('should add new row to the selection when pressing Shift+Space', async () => {
      const { user } = render(
        <TestDataGridSelection checkboxSelection disableRowSelectionOnClick />,
      );

      expect(getSelectedRowIds()).to.deep.equal([]);

      const cell21 = getCell(2, 1);
      await user.click(cell21);
      await user.keyboard('{Shift>}[Space]{/Shift}');

      expect(getSelectedRowIds()).to.deep.equal([2]);

      const cell11 = getCell(1, 1);
      await user.click(cell11);
      await user.keyboard('{Shift>}[Space]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([1, 2]);
    });

    it('should remove a row from the selection when pressing Shift+Space while the row is selected', async () => {
      const { user } = render(
        <TestDataGridSelection checkboxSelection disableRowSelectionOnClick />,
      );

      expect(getSelectedRowIds()).to.deep.equal([]);

      const cell21 = getCell(2, 1);
      await user.click(cell21);
      await user.keyboard('{Shift>}[Space]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([2]);

      await user.keyboard('{Shift>}[Space]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([]);
    });

    // HTMLElement.focus() only scrolls to the element on a real browser
    it.skipIf(isJSDOM)(
      'should not jump during scroll while the focus is on the checkbox',
      async () => {
        const data = getBasicGridData(20, 1);
        const { user } = render(
          <TestDataGridSelection {...data} rowHeight={50} checkboxSelection hideFooter />,
        );
        const checkboxes = screen.queryAllByRole('checkbox', { name: /select row/i });
        await user.click(checkboxes[0]);
        expect(checkboxes[0]).toHaveFocus();

        await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');
        const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
        await act(async () => virtualScroller.scrollTo({ top: 250, behavior: 'instant' }));
        expect(virtualScroller.scrollTop).to.equal(250);
      },
    );

    it('should set tabindex=0 on the checkbox when the it receives focus', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection />);
      const checkbox = screen.getAllByRole('checkbox', { name: /select row/i })[0];
      const checkboxCell = getCell(0, 0);
      const secondCell = getCell(0, 1);
      expect(checkbox).to.have.attribute('tabindex', '-1');
      expect(checkboxCell).to.have.attribute('tabindex', '-1');
      expect(secondCell).to.have.attribute('tabindex', '-1');

      await user.click(secondCell);
      expect(secondCell).to.have.attribute('tabindex', '0');

      await user.keyboard('{ArrowLeft}');
      expect(secondCell).to.have.attribute('tabindex', '-1');
      // Ensure that checkbox has tabindex=0 and the cell has tabindex=-1
      expect(checkbox).to.have.attribute('tabindex', '0');
      expect(checkboxCell).to.have.attribute('tabindex', '-1');
    });

    it('should select/unselect all rows when pressing space', async () => {
      const { user } = render(<TestDataGridSelection checkboxSelection disableVirtualization />);

      const selectAllCell = document.querySelector<HTMLElement>(
        '[role="columnheader"][data-field="__check__"] input',
      )!;
      await act(async () => selectAllCell.focus());

      await user.keyboard('[Space]');

      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3]);
      await user.keyboard('[Space]');

      expect(getSelectedRowIds()).to.deep.equal([]);
    });

    describe('Escape', () => {
      it('should clear the selected rows', async () => {
        const { user } = render(<TestDataGridSelection checkboxSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2]);

        await user.keyboard('[Escape]');
        expect(getSelectedRowIds()).to.deep.equal([]);
        expect(getActiveCell()).to.equal('2-1');

        // The range restarts from the focused row
        await user.keyboard('{Shift>}[ArrowUp]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2]);
      });

      it('should clear the rows selected with the header checkbox', async () => {
        const onRowSelectionModelChange = vi.fn();
        const { user } = render(
          <TestDataGridSelection
            checkboxSelection
            onRowSelectionModelChange={onRowSelectionModelChange}
          />,
        );
        fireEvent.click(screen.getByRole('checkbox', { name: /select all rows/i }));
        expect(onRowSelectionModelChange.mock.lastCall![0].type).to.equal('exclude');
        expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3]);

        await act(() => getCell(1, 1).focus());
        await user.keyboard('[Escape]');
        expect(getSelectedRowIds()).to.deep.equal([]);
        expect(onRowSelectionModelChange.mock.lastCall![0]).to.deep.equal(includeRowSelection([]));
      });

      it('should let the key reach the parent only when no row is selected', async () => {
        const handleKeyDown = vi.fn();
        const { user } = render(
          <div onKeyDown={handleKeyDown}>
            <TestDataGridSelection checkboxSelection />
          </div>,
        );
        await user.click(getCell(1, 1));
        expect(getSelectedRowIds()).to.deep.equal([1]);

        await user.keyboard('[Escape]');
        expect(getSelectedRowIds()).to.deep.equal([]);
        expect(handleKeyDown.mock.calls.filter(([event]) => event.key === 'Escape')).to.have.length(
          0,
        );

        await user.keyboard('[Escape]');
        expect(handleKeyDown.mock.calls.filter(([event]) => event.key === 'Escape')).to.have.length(
          1,
        );
      });

      it('should keep the selected rows that cannot be unselected', async () => {
        const handleKeyDown = vi.fn();
        const apiRef: RefObject<GridApi | null> = { current: null };
        function ControlledSelectionGrid() {
          const [model, setModel] = React.useState<GridRowSelectionModel>(
            includeRowSelection([0, 1, 2]),
          );
          return (
            <div onKeyDown={handleKeyDown}>
              <TestDataGridSelection
                apiRef={apiRef}
                checkboxSelection
                isRowSelectable={(params) => params.id !== 0}
                rowSelectionModel={model}
                onRowSelectionModelChange={setModel}
              />
            </div>
          );
        }
        const { user } = render(<ControlledSelectionGrid />);
        await act(() => getCell(1, 1).focus());

        await user.keyboard('[Escape]');
        expect(Array.from(apiRef.current!.getSelectedRows().keys())).to.deep.equal([0]);
        expect(handleKeyDown.mock.calls.filter(([event]) => event.key === 'Escape')).to.have.length(
          0,
        );

        // Nothing left to clear
        await user.keyboard('[Escape]');
        expect(Array.from(apiRef.current!.getSelectedRows().keys())).to.deep.equal([0]);
        expect(handleKeyDown.mock.calls.filter(([event]) => event.key === 'Escape')).to.have.length(
          1,
        );
      });

      it('should let the key reach the parent when the model excludes all the rows', async () => {
        const handleKeyDown = vi.fn();
        const { user } = render(
          <div onKeyDown={handleKeyDown}>
            <TestDataGridSelection
              checkboxSelection
              rowSelectionModel={excludeRowSelection([0, 1, 2, 3])}
            />
          </div>,
        );
        await act(() => getCell(1, 1).focus());

        await user.keyboard('[Escape]');
        expect(handleKeyDown.mock.calls.filter(([event]) => event.key === 'Escape')).to.have.length(
          1,
        );
      });

      [GridEditModes.Cell, GridEditModes.Row].forEach((editMode) => {
        it(`should stop the editing and keep the selected rows when editMode="${editMode}"`, async () => {
          const { user } = render(
            <TestDataGridSelection
              checkboxSelection
              editMode={editMode}
              columns={[{ field: 'id' }, { field: 'name', editable: true }]}
              rows={[
                { id: 0, name: 'Alice' },
                { id: 1, name: 'Bob' },
              ]}
            />,
          );
          await user.click(getCell(0, 2));
          expect(getSelectedRowIds()).to.deep.equal([0]);
          await user.keyboard('[Enter]');
          expect(getCell(0, 2)).to.have.class(gridClasses['cell--editing']);

          await user.keyboard('[Escape]');
          expect(getCell(0, 2)).not.to.have.class(gridClasses['cell--editing']);
          expect(getSelectedRowIds()).to.deep.equal([0]);
        });
      });

      it('should keep the selected rows when pressing Escape on a cell that is not editable in a row being edited', async () => {
        const { user } = render(
          <TestDataGridSelection
            checkboxSelection
            editMode="row"
            columns={[{ field: 'id' }, { field: 'name', editable: true }]}
            rows={[
              { id: 0, name: 'Alice' },
              { id: 1, name: 'Bob' },
            ]}
          />,
        );
        await user.click(getCell(0, 2));
        await user.keyboard('[Enter]');
        expect(getRow(0)).to.have.class(gridClasses['row--editing']);
        await act(() => getCell(0, 1).focus());

        await user.keyboard('[Escape]');
        expect(getSelectedRowIds()).to.deep.equal([0]);
      });

      it('should keep the selected rows when the focus is on an element inside of the cell', async () => {
        const { user } = render(
          <TestDataGridSelection
            checkboxSelection
            columns={[{ field: 'id' }, { field: 'input', renderCell: () => <input /> }]}
            rows={[{ id: 0 }, { id: 1 }]}
          />,
        );
        await user.click(getCell(0, 1));
        expect(getSelectedRowIds()).to.deep.equal([0]);
        await act(() => getCell(0, 2).querySelector('input')!.focus());

        await user.keyboard('[Escape]');
        expect(getSelectedRowIds()).to.deep.equal([0]);
      });

      it('should keep the selected rows when closing the menu of a cell', async () => {
        const { user } = render(
          <TestDataGridSelection
            checkboxSelection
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
        await user.click(getCell(0, 1));
        expect(getSelectedRowIds()).to.deep.equal([0]);
        await user.click(getCell(0, 2).querySelector('button')!);
        expect(screen.queryByRole('menu')).not.to.equal(null);

        await user.keyboard('[Escape]');
        await waitFor(() => expect(screen.queryByRole('menu')).to.equal(null));
        expect(getSelectedRowIds()).to.deep.equal([0]);
      });

      it('should clear the selected row without the checkbox selection', async () => {
        const { user } = render(<TestDataGridSelection />);
        await user.click(getCell(1, 0));
        expect(getSelectedRowIds()).to.deep.equal([1]);

        await user.keyboard('[Escape]');
        expect(getSelectedRowIds()).to.deep.equal([]);
      });

      it('should not throw when the event published is not a React event and no row is selected', async () => {
        const apiRef: RefObject<GridApi | null> = { current: null };
        render(<TestDataGridSelection apiRef={apiRef} />);
        const cell = getCell(1, 0);

        expect(() =>
          act(() =>
            apiRef.current!.publishEvent('cellKeyDown', apiRef.current!.getCellParams(1, 'id'), {
              key: 'Escape',
              target: cell,
              currentTarget: cell,
            } as any),
          ),
        ).not.to.throw();
      });

      it('should keep the selected rows that are filtered out', async () => {
        const handleKeyDown = vi.fn();
        const apiRef: RefObject<GridApi | null> = { current: null };
        const { user } = render(
          <div onKeyDown={handleKeyDown}>
            <TestDataGridSelection apiRef={apiRef} checkboxSelection keepNonExistentRowsSelected />
          </div>,
        );
        await act(async () => apiRef.current!.setRowSelectionModel(includeRowSelection([0, 1])));
        await act(async () =>
          apiRef.current!.setFilterModel({ items: [{ field: 'id', operator: '!=', value: '0' }] }),
        );
        expect(Array.from(apiRef.current!.getSelectedRows().keys())).to.deep.equal([0, 1]);
        await act(() => getCell(0, 1).focus());

        await user.keyboard('[Escape]');
        expect(Array.from(apiRef.current!.getSelectedRows().keys())).to.deep.equal([0]);
        expect(handleKeyDown.mock.calls.filter(([event]) => event.key === 'Escape')).to.have.length(
          0,
        );

        // Nothing left to clear
        await user.keyboard('[Escape]');
        expect(Array.from(apiRef.current!.getSelectedRows().keys())).to.deep.equal([0]);
        expect(handleKeyDown.mock.calls.filter(([event]) => event.key === 'Escape')).to.have.length(
          1,
        );
      });
    });

    describe('range selection with Shift + navigation keys', () => {
      // Small rows so that all the rows are rendered in the browser, `getSelectedRowIds` reads the DOM
      const rangeData = { ...getBasicGridData(6, 2), rowHeight: 30, hideFooter: true };

      // Context: https://github.com/mui/mui-x/issues/13631
      it('should extend the range from the last selected row without unselecting the other rows', async () => {
        const { user } = render(<TestDataGridSelection {...rangeData} checkboxSelection />);
        await user.click(getCell(0, 1));
        await user.click(getCell(2, 1));
        expect(getSelectedRowIds()).to.deep.equal([0, 2]);

        await user.keyboard('{Shift>}[ArrowDown][ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 2, 3, 4]);

        await user.keyboard('{Shift>}[ArrowUp][ArrowUp][ArrowUp][ArrowUp]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);
      });

      it('should restore the rows outside of the range when moving back past the anchor', async () => {
        const { user } = render(<TestDataGridSelection {...rangeData} checkboxSelection />);
        await user.click(getCell(2, 1));

        await user.keyboard('{Shift>}[ArrowDown][ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([2, 3, 4]);

        await user.keyboard('{Shift>}[ArrowUp][ArrowUp][ArrowUp]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2]);
      });

      it('should extend the range from the row toggled with Shift+Space', async () => {
        const { user } = render(
          <TestDataGridSelection {...rangeData} checkboxSelection disableRowSelectionOnClick />,
        );
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[Space][ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2]);
      });

      it('should unselect the range when the row has been unselected with Shift+Space', async () => {
        const { user } = render(
          <TestDataGridSelection {...rangeData} checkboxSelection disableRowSelectionOnClick />,
        );
        const cell = getCell(1, 1);
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'a', keyCode: 65, ctrlKey: true });
        expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3, 4, 5]);

        await user.keyboard('{Shift>}[Space]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 2, 3, 4, 5]);

        await user.keyboard('{Shift>}[ArrowDown][ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 4, 5]);
      });

      it('should start a new range after navigating without Shift', async () => {
        const { user } = render(<TestDataGridSelection {...rangeData} checkboxSelection />);
        await user.click(getCell(0, 1));
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 1]);

        await user.keyboard('[ArrowDown][ArrowDown]');
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 1, 3, 4]);

        // Moving back to the new anchor does not change the first range
        await user.keyboard('{Shift>}[ArrowUp]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 1, 3]);
      });

      it('should start a new range when the selection is changed by something else', async () => {
        let apiRef: RefObject<GridApi | null>;
        function Test() {
          apiRef = useGridApiRef();
          return <TestDataGridSelection {...rangeData} apiRef={apiRef} checkboxSelection />;
        }
        const { user } = render(<Test />);
        await user.click(getCell(0, 1));
        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 1]);

        await act(() => apiRef.current!.selectRow(4));
        expect(getSelectedRowIds()).to.deep.equal([0, 1, 4]);

        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 4]);
      });

      it('should continue the range selected with Shift + click', async () => {
        const { user } = render(<TestDataGridSelection {...rangeData} checkboxSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}');
        await user.click(getCell(3, 1));
        await user.keyboard('{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2, 3]);

        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2, 3, 4]);
        await user.keyboard('{Shift>}[ArrowUp][ArrowUp][ArrowUp][ArrowUp]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 1]);
      });

      it('should not continue the range selected with Shift + click after another click', async () => {
        const { user } = render(<TestDataGridSelection {...rangeData} checkboxSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}');
        await user.click(getCell(3, 1));
        await user.keyboard('{/Shift}');
        await user.click(getCell(5, 1));
        expect(getSelectedRowIds()).to.deep.equal([1, 2, 3, 5]);

        // Unselect the last row of the range, the focus goes back to it
        await user.click(getCell(3, 0).querySelector('input')!);
        expect(getSelectedRowIds()).to.deep.equal([1, 2, 5]);

        await user.keyboard('{Shift>}[ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2, 3, 4, 5]);
      });

      it('should support Ctrl/Cmd + Shift + navigation keys', async () => {
        const { user } = render(<TestDataGridSelection {...rangeData} checkboxSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Control>}{Shift>}[ArrowDown]{/Shift}{/Control}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2]);

        await user.keyboard('{Meta>}{Shift>}[ArrowDown]{/Shift}{/Meta}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2, 3]);

        await user.keyboard('{Control>}{Shift>}[Space]{/Shift}{/Control}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2]);
      });

      it('should extend the range to the last and first rows with Shift+End and Shift+Home', async () => {
        const { user } = render(<TestDataGridSelection {...rangeData} checkboxSelection />);
        await user.click(getCell(2, 1));

        await user.keyboard('{Shift>}[End]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([2, 3, 4, 5]);

        await user.keyboard('{Shift>}[Home]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);
      });

      it('should keep the focus on the first row when pressing Shift+ArrowUp', async () => {
        const { user } = render(<TestDataGridSelection {...rangeData} checkboxSelection />);
        await user.click(getCell(1, 1));
        await user.keyboard('{Shift>}[ArrowUp][ArrowUp]{/Shift}');
        expect(getActiveCell()).to.equal('0-1');
        expect(getActiveColumnHeader()).to.equal(null);
        expect(getSelectedRowIds()).to.deep.equal([0, 1]);

        await user.keyboard('{Shift>}[PageUp]{/Shift}');
        expect(getActiveCell()).to.equal('0-1');
        expect(getActiveColumnHeader()).to.equal(null);
      });

      it('should move the focus to the header with Shift+ArrowUp and Shift+PageUp when the row selection is disabled', async () => {
        const { user } = render(<TestDataGridSelection {...rangeData} rowSelection={false} />);
        await user.click(getCell(0, 1));
        await user.keyboard('{Shift>}[ArrowUp]{/Shift}');
        expect(getActiveColumnHeader()).to.equal('1');

        await user.click(getCell(0, 1));
        await user.keyboard('{Shift>}[PageUp]{/Shift}');
        expect(getActiveColumnHeader()).to.equal('1');
      });

      it('should skip the rows that are not selectable', async () => {
        const { user } = render(
          <TestDataGridSelection
            {...rangeData}
            checkboxSelection
            isRowSelectable={(params) => params.id !== 1}
          />,
        );
        await user.click(getCell(0, 1));
        await user.keyboard('{Shift>}[ArrowDown][ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([0, 2]);
      });

      it('should extend and shrink the range with a controlled selection model', async () => {
        const onRowSelectionModelChange = vi.fn();
        function ControlledTest() {
          const [rowSelectionModel, setRowSelectionModel] = React.useState<GridRowSelectionModel>(
            includeRowSelection([]),
          );
          return (
            <TestDataGridSelection
              {...rangeData}
              checkboxSelection
              disableRowSelectionOnClick
              rowSelectionModel={rowSelectionModel}
              onRowSelectionModelChange={(model) => {
                onRowSelectionModelChange(model);
                setRowSelectionModel(model);
              }}
            />
          );
        }
        const { user } = render(<ControlledTest />);
        await user.click(getCell(3, 1));
        await user.keyboard('{Shift>}[Space][ArrowUp][ArrowUp]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2, 3]);

        await user.keyboard('{Shift>}[ArrowDown][ArrowDown][ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([3, 4]);
        expect(onRowSelectionModelChange.mock.calls.length).to.equal(6);
      });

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
      ])('should not change the selection with the keys pressed in %s', async (_, renderCell) => {
        const { user } = render(
          <TestDataGridSelection
            {...rangeData}
            columns={[...rangeData.columns, { field: 'content', renderCell }]}
            checkboxSelection
            disableRowSelectionOnClick
          />,
        );
        const keys = [
          '{Shift>}[Space]{/Shift}',
          '{Shift>}[ArrowDown]{/Shift}',
          '{Control>}{Shift>}[ArrowDown]{/Shift}{/Control}',
        ];
        const getElement = () =>
          getCell(1, 3).querySelector<HTMLElement>('input:not([type]), select')!;
        for (const key of keys) {
          // Click again, the keyboard navigation can move the focus out of the element
          // eslint-disable-next-line no-await-in-loop
          await user.click(getElement());
          // eslint-disable-next-line no-await-in-loop
          await user.keyboard(key);
        }
        await user.click(getElement());
        // The select all shortcut reads the `keyCode`, which `user.keyboard()` does not set
        fireEvent.keyDown(getElement(), { key: 'a', keyCode: 65, ctrlKey: true });
        expect(getSelectedRowIds()).to.deep.equal([]);
      });

      it('should handle the keys pressed in the pre-mounted editor of `imeFastEdit`', async () => {
        const { user } = render(
          <TestDataGridSelection
            {...rangeData}
            columns={rangeData.columns.map((column) => ({ ...column, editable: true }))}
            experimentalFeatures={{ imeFastEdit: true }}
            checkboxSelection
            disableRowSelectionOnClick
          />,
        );
        const cell = getCell(1, 2);
        await user.click(cell);
        expect(cell.contains(document.activeElement)).to.equal(true);
        expect(document.activeElement).not.to.equal(cell);

        await user.keyboard('{Shift>}[Space][ArrowDown]{/Shift}');
        expect(getSelectedRowIds()).to.deep.equal([1, 2]);
      });
    });

    // Skip on everything as this is failing on all environments on ubuntu/CI
    describe.todo('ripple', () => {
      // JSDOM doesn't fire "blur" when .focus is called in another element
      // FIXME Firefox doesn't show any ripple
      it.skipIf(isJSDOM)(
        'should keep only one ripple visible when navigating between checkboxes',
        async () => {
          const { user } = render(<TestDataGridSelection checkboxSelection />);
          const cell = getCell(1, 1);
          await user.click(cell);
          fireEvent.keyDown(cell, { key: 'ArrowLeft' });
          fireEvent.keyDown(getCell(1, 0).querySelector('input')!, { key: 'ArrowUp' });

          await flushMicrotasks();
          expect(document.querySelectorAll('.MuiTouchRipple-rippleVisible')).to.have.length(1);
        },
      );
    });
  });

  describe('prop: isRowSelectable', () => {
    it('should update the selected rows when the isRowSelectable prop changes', async () => {
      const { setProps, user } = render(
        <TestDataGridSelection isRowSelectable={() => true} checkboxSelection />,
      );

      await user.click(getCell(0, 0).querySelector('input')!);
      await user.click(getCell(1, 0).querySelector('input')!);

      expect(getSelectedRowIds()).to.deep.equal([0, 1]);

      setProps({ isRowSelectable: (params: { id: GridRowId }) => Number(params.id) % 2 === 0 });
      expect(getSelectedRowIds()).to.deep.equal([0]);
    });

    it('should not select unselectable rows given in rowSelectionModel', () => {
      const { setProps } = render(
        <TestDataGridSelection
          rowSelectionModel={includeRowSelection([0, 1])}
          isRowSelectable={(params) => Number(params.id) % 2 === 0}
          checkboxSelection
        />,
      );

      expect(getSelectedRowIds()).to.deep.equal([0]);
      setProps({ rowSelectionModel: includeRowSelection([0, 1, 2, 3]) });
      expect(getSelectedRowIds()).to.deep.equal([0, 2]);
    });

    it('should filter out unselectable rows when the rowSelectionModel prop changes', () => {
      const { setProps } = render(
        <TestDataGridSelection
          rowSelectionModel={includeRowSelection([1])}
          isRowSelectable={(params) => Number(params.id) > 0}
          checkboxSelection
        />,
      );
      expect(getSelectedRowIds()).to.deep.equal([1]);
      expect(getColumnHeaderCell(0).querySelector('input')).to.have.attr(
        'data-indeterminate',
        'true',
      );

      setProps({ rowSelectionModel: includeRowSelection([0]) });
      expect(getColumnHeaderCell(0).querySelector('input')).to.have.attr(
        'data-indeterminate',
        'false',
      );
      expect(getSelectedRowIds()).to.deep.equal([]);
    });

    it('should not crash when paginationMode="server" and some selected rows are not provided to the grid', () => {
      expect(() => {
        render(
          <TestDataGridSelection
            paginationMode="server"
            rowCount={4}
            rowSelectionModel={includeRowSelection([1, 4])}
            isRowSelectable={(params) => Number(params.id) > 0}
            checkboxSelection
          />,
        );
      }).not.toErrorDev();
    });

    it('should set the "Select all" checkbox to selected state on clicking even when some rows are not selectable', async () => {
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          isRowSelectable={({ id }) => Number(id) % 2 === 0}
        />,
      );
      await user.click(getColumnHeaderCell(0).querySelector('input')!);
      expect(getColumnHeaderCell(0).querySelector('input')).to.have.property('checked', true);
    });
  });

  describe('prop: rows', () => {
    it('should remove the outdated selected rows when rows prop changes', () => {
      const data = getBasicGridData(4, 2);

      const { setProps } = render(
        <TestDataGridSelection
          rowSelectionModel={includeRowSelection([0, 1, 2])}
          checkboxSelection
          {...data}
        />,
      );
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);

      setProps({
        rows: data.rows.slice(0, 1),
      });
      expect(getSelectedRowIds()).to.deep.equal([0]);
    });

    // Related to https://github.com/mui/mui-x/issues/14964
    it('should call `onRowSelectionModelChange` when outdated selected rows are removed', () => {
      const data = getBasicGridData(4, 2);
      const onRowSelectionModelChangeSpy = vi.fn();

      const { setProps } = render(
        <TestDataGridSelection
          rowSelectionModel={includeRowSelection([0, 1, 2])}
          onRowSelectionModelChange={onRowSelectionModelChangeSpy}
          checkboxSelection
          {...data}
        />,
      );

      setProps({
        rows: data.rows.slice(0, 1),
      });

      expect(onRowSelectionModelChangeSpy.mock.calls.length).to.be.greaterThan(0);
    });

    it('should retain the outdated selected rows when the rows prop changes when keepNonExistentRowsSelected is true', () => {
      const data = getBasicGridData(10, 2);
      const onRowSelectionModelChange = vi.fn();

      const { setProps } = render(
        <TestDataGridSelection
          rowSelectionModel={includeRowSelection([0, 1, 2])}
          checkboxSelection
          keepNonExistentRowsSelected
          onRowSelectionModelChange={onRowSelectionModelChange}
          {...data}
        />,
      );
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2]);

      setProps({ rows: data.rows.slice(0, 1) });
      // This expectation is around visible rows
      expect(getSelectedRowIds()).to.deep.equal([0]);
      // Check number of selected rows in the footer
      expect(() => screen.getByText('3 rows selected')).not.to.throw();
      // The callback should not be called when the selection changes
      expect(onRowSelectionModelChange.mock.calls).to.have.length(0);
    });

    // Context: https://github.com/mui/mui-x/issues/23960
    it('should remove the id of a removed row from an `exclude` model without an update loop', () => {
      const data = getBasicGridData(4, 2);
      const onRowSelectionModelChange = vi.fn();

      function ControlledGrid(props: Pick<DataGridProps, 'rows'>) {
        const [rowSelectionModel, setRowSelectionModel] = React.useState<GridRowSelectionModel>(
          excludeRowSelection([1]),
        );
        return (
          <TestDataGridSelection
            columns={data.columns}
            rows={props.rows}
            // An inline `getRowId` processes the rows again on each render
            getRowId={(row) => row.id}
            checkboxSelection
            rowSelectionModel={rowSelectionModel}
            onRowSelectionModelChange={(model) => {
              onRowSelectionModelChange(model);
              setRowSelectionModel(model);
            }}
          />
        );
      }

      const { setProps } = render(<ControlledGrid rows={data.rows} />);
      setProps({ rows: data.rows.filter((row) => row.id !== 1) });

      expect(onRowSelectionModelChange.mock.calls.length).to.be.greaterThan(0);
      onRowSelectionModelChange.mock.calls.forEach(([model]) => {
        expect(model).to.deep.equal(excludeRowSelection([]));
      });
      expect(getSelectedRowIds()).to.deep.equal([0, 2, 3]);

      // Another render processes the rows again, but the model has no stale id left to remove.
      onRowSelectionModelChange.mockClear();
      setProps({ rows: data.rows.filter((row) => row.id !== 1) });
      expect(onRowSelectionModelChange.mock.calls).to.have.length(0);

      // The removed row lost its state. It comes back with the default state of the `exclude` model.
      setProps({ rows: data.rows });
      expect(getSelectedRowIds()).to.deep.equal([0, 1, 2, 3]);
    });

    it('should keep the id of a filtered row in an `exclude` model', () => {
      const onRowSelectionModelChange = vi.fn();

      const { setProps } = render(
        <TestDataGridSelection
          checkboxSelection
          rowSelectionModel={excludeRowSelection([1])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      setProps({ filterModel: { items: [{ field: 'id', operator: '!=', value: 1 }] } });
      expect(onRowSelectionModelChange.mock.calls).to.have.length(0);

      setProps({ filterModel: { items: [] } });
      expect(onRowSelectionModelChange.mock.calls).to.have.length(0);
      expect(getSelectedRowIds()).to.deep.equal([0, 2, 3]);
    });

    it('should keep the id of a missing row in an `exclude` model with paginationMode="server"', () => {
      const data = getBasicGridData(4, 2);
      const onRowSelectionModelChange = vi.fn();

      const { setProps } = render(
        <TestDataGridSelection
          columns={data.columns}
          rows={data.rows}
          paginationMode="server"
          rowCount={4}
          checkboxSelection
          rowSelectionModel={excludeRowSelection([1])}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      // The row can be on another page, so the grid keeps its id and emits no change event.
      setProps({ rows: data.rows.filter((row) => row.id !== 1) });
      expect(onRowSelectionModelChange.mock.calls).to.have.length(0);
    });
  });

  describe('prop: rowSelectionModel and onRowSelectionModelChange', () => {
    it('should select rows when initialised', () => {
      render(<TestDataGridSelection rowSelectionModel={includeRowSelection([1])} />);
      expect(getSelectedRowIds()).to.deep.equal([1]);
    });

    it('should not call onRowSelectionModelChange on initialization or on rowSelectionModel prop change', () => {
      const onRowSelectionModelChange = vi.fn();

      const { setProps } = render(
        <TestDataGridSelection
          onRowSelectionModelChange={onRowSelectionModelChange}
          rowSelectionModel={includeRowSelection([0])}
        />,
      );
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
      setProps({ rowSelectionModel: includeRowSelection([1]) });
      expect(onRowSelectionModelChange.mock.calls.length).to.equal(0);
    });

    it('should call onRowSelectionModelChange with an empty array if no row is selectable in the current page when turning off checkboxSelection', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { setProps, user } = render(
        <TestDataGridSelection
          checkboxSelection
          pagination
          initialState={{ pagination: { paginationModel: { pageSize: 2 } } }}
          pageSizeOptions={[2]}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );
      await user.click(getCell(0, 0).querySelector('input')!);
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(includeRowSelection([0]));
      await user.click(screen.getByRole('button', { name: /next page/i }));
      await user.click(getCell(2, 0).querySelector('input')!);
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([0, 2]),
      );
      setProps({ checkboxSelection: false, isRowSelectable: () => false });
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(includeRowSelection([]));
    });

    it('should call onRowSelectionModelChange with the correct reason when clicking on a row', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          pagination
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );
      await user.click(getCell(0, 0).querySelector('input')!);
      expect(onRowSelectionModelChange.mock.lastCall?.[1].reason).to.equal('singleRowSelection');
    });

    it('should call onRowSelectionModelChange with the correct reason when clicking on the header checkbox', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          pagination
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );
      await user.click(getColumnHeaderCell(0).querySelector('input')!);
      expect(onRowSelectionModelChange.mock.lastCall?.[1].reason).to.equal('multipleRowsSelection');
    });

    it('should call onRowSelectionModelChange with an empty array if there is no selected row in the current page when turning off checkboxSelection', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { setProps, user } = render(
        <TestDataGridSelection
          checkboxSelection
          initialState={{ pagination: { paginationModel: { pageSize: 2 } } }}
          pageSizeOptions={[2]}
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );
      await user.click(getCell(0, 0).querySelector('input')!);
      await user.click(getCell(1, 0).querySelector('input')!);
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(
        includeRowSelection([0, 1]),
      );
      await user.click(screen.getByRole('button', { name: /next page/i }));
      setProps({ checkboxSelection: false });
      expect(onRowSelectionModelChange.mock.lastCall?.[0]).to.deep.equal(includeRowSelection([]));
    });

    it('should deselect the old selected rows when updating rowSelectionModel', () => {
      const { setProps } = render(
        <TestDataGridSelection rowSelectionModel={includeRowSelection([0])} />,
      );

      expect(getSelectedRowIds()).to.deep.equal([0]);

      setProps({ rowSelectionModel: includeRowSelection([1]) });
      expect(getSelectedRowIds()).to.deep.equal([1]);
    });

    it('should update the selection when neither the model nor the onChange are set', async () => {
      const { user } = render(<TestDataGridSelection />);
      await user.click(getCell(0, 0));
      expect(getSelectedRowIds()).to.deep.equal([0]);
    });

    it('should not update the selection model when the rowSelectionModel prop is set', async () => {
      const rowSelectionModel: GridRowSelectionModel = includeRowSelection([1]);
      const { user } = render(<TestDataGridSelection rowSelectionModel={rowSelectionModel} />);
      expect(getSelectedRowIds()).to.deep.equal([1]);

      await user.click(getCell(0, 0));
      expect(getSelectedRowIds()).to.deep.equal([1]);
    });

    it('should update the selection when the model is not set, but the onChange is set', async () => {
      const onModelChange = vi.fn();
      const { user } = render(<TestDataGridSelection onRowSelectionModelChange={onModelChange} />);

      await user.click(getCell(0, 0));
      expect(getSelectedRowIds()).to.deep.equal([0]);
      expect(onModelChange.mock.calls.length).to.equal(1);
      expect(onModelChange.mock.calls[0][0]).to.deep.equal(includeRowSelection([0]));
    });

    it('should control selection state when the model and the onChange are set', async () => {
      function ControlCase() {
        const [rowSelectionModel, setRowSelectionModel] = React.useState<any>(
          includeRowSelection([]),
        );

        const handleSelectionChange: DataGridProps['onRowSelectionModelChange'] = (newModel) => {
          if (newModel.ids.size > 0) {
            const model = { ...newModel, ids: new Set(newModel.ids) };
            model.ids.add(2);
            setRowSelectionModel(model);
            return;
          }
          setRowSelectionModel(newModel);
        };

        return (
          <TestDataGridSelection
            rowSelectionModel={rowSelectionModel}
            onRowSelectionModelChange={handleSelectionChange}
            checkboxSelection
          />
        );
      }

      const { user } = render(<ControlCase />);
      expect(getSelectedRowIds()).to.deep.equal([]);
      await user.click(getCell(1, 1));
      expect(getSelectedRowIds()).to.deep.equal([1, 2]);
    });

    it('should throw if rowSelectionModel contains more than 1 row', () => {
      let apiRef: RefObject<GridApi | null>;
      function ControlCase() {
        apiRef = useGridApiRef();
        return <TestDataGridSelection apiRef={apiRef} />;
      }

      render(<ControlCase />);
      expect(() => apiRef.current?.setRowSelectionModel(includeRowSelection([0, 1]))).to.throw(
        /`rowSelectionModel` can only contain 1 item in DataGrid/,
      );
    });

    it('should not throw if rowSelectionModel contains more than 1 item with checkbox selection', () => {
      let apiRef: RefObject<GridApi | null>;
      function ControlCase() {
        apiRef = useGridApiRef();
        return <TestDataGridSelection apiRef={apiRef} checkboxSelection />;
      }

      render(<ControlCase />);
      expect(() =>
        act(() => {
          apiRef.current?.setRowSelectionModel(includeRowSelection([0, 1]));
        }),
      ).not.to.throw();
    });
  });

  describe('prop: rowSelection = false', () => {
    it('should not select rows when clicking the checkbox', async () => {
      const { user } = render(<TestDataGridSelection rowSelection={false} checkboxSelection />);
      expect(getSelectedRowIds()).to.deep.equal([]);
      expect(getRow(0).querySelector('input')).to.have.property('checked', false);
      await user.click(getCell(0, 1));
      expect(getSelectedRowIds()).to.deep.equal([]);
      expect(getRow(0).querySelector('input')).to.have.property('checked', false);
    });

    it('should not select rows with Shift + Space', async () => {
      const { user } = render(
        <TestDataGridSelection rowSelection={false} disableRowSelectionOnClick />,
      );
      const cell0 = getCell(0, 0);
      await user.click(cell0);
      await user.keyboard('{Shift>}[Space]{/Shift}');
      expect(getSelectedRowIds()).to.deep.equal([]);
    });

    it('should not select rows passed in the rowSelectionModel prop', () => {
      render(
        <TestDataGridSelection rowSelection={false} rowSelectionModel={includeRowSelection([0])} />,
      );
      expect(getSelectedRowIds()).to.deep.equal([]);
    });
  });

  describe('accessibility', () => {
    it('should add aria-selected attributes to the selectable rows', async () => {
      const { user } = render(<TestDataGridSelection />);

      // Select the first row
      await user.click(getCell(0, 0));
      expect(getRow(0).getAttribute('aria-selected')).to.equal('true');
      expect(getRow(1).getAttribute('aria-selected')).to.equal('false');
      // Only the Premium plan has the cell selection
      expect(getCell(0, 0).getAttribute('aria-selected')).to.equal(null);
    });

    it('should not add aria-selected attributes if the row selection is disabled', async () => {
      const { user } = render(<TestDataGridSelection rowSelection={false} />);
      expect(getRow(0).getAttribute('aria-selected')).to.equal(null);

      // Try to select the first row
      await user.click(getCell(0, 0));
      // nothing should change
      expect(getRow(0).getAttribute('aria-selected')).to.equal(null);
    });
  });

  describe('prop: disableRowSelectionExcludeModel', () => {
    it('should use include model when disableRowSelectionExcludeModel is true', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          disableRowSelectionExcludeModel
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      // Click "Select all" checkbox
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows' });
      await user.click(selectAllCheckbox);

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(1);
      const selectionModel = onRowSelectionModelChange.mock.lastCall?.[0];
      // With disableRowSelectionExcludeModel=true, it should use include model with all IDs
      expect(selectionModel.type).to.equal('include');
      expect(selectionModel.ids.size).to.equal(4); // 4 rows in defaultData
      expect(Array.from(selectionModel.ids)).to.deep.equal([0, 1, 2, 3]);
    });

    it('should use exclude model by default when conditions are met', async () => {
      const onRowSelectionModelChange = vi.fn();
      const { user } = render(
        <TestDataGridSelection
          checkboxSelection
          onRowSelectionModelChange={onRowSelectionModelChange}
        />,
      );

      // Click "Select all" checkbox
      const selectAllCheckbox = screen.getByRole('checkbox', { name: 'Select all rows' });
      await user.click(selectAllCheckbox);

      expect(onRowSelectionModelChange.mock.calls.length).to.equal(1);
      const selectionModel = onRowSelectionModelChange.mock.lastCall?.[0];
      // By default (disableRowSelectionExcludeModel=false), it should use exclude model with empty IDs
      expect(selectionModel.type).to.equal('exclude');
      expect(selectionModel.ids.size).to.equal(0);
    });
  });

  describe('performance', () => {
    it('should not rerender unrelated nodes', async () => {
      // Couldn't use <RenderCounter> because we need to track multiple components
      let commits: any[] = [];
      function CustomCell(props: any) {
        React.useEffect(() => {
          commits.push({
            rowId: props.id,
          });
        });
        return <div>Hello</div>;
      }

      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            columns={[
              { field: 'id', headerName: 'id', type: 'number' },
              {
                field: 'currencyPair',
                headerName: 'Currency Pair',
                renderCell: (params) => <CustomCell {...params} />,
              },
            ]}
            rows={[
              { id: 0, currencyPair: 'USDGBP' },
              { id: 1, currencyPair: 'USDEUR' },
            ]}
            autoHeight={isJSDOM}
            checkboxSelection
          />
        </div>,
      );
      expect(getSelectedRowIds()).to.deep.equal([]);
      expect(getRow(0).querySelector('input')).to.have.property('checked', false);
      commits = [];
      await user.click(getCell(0, 1));
      expect(getSelectedRowIds()).to.deep.equal([0]);
      expect(getRow(0).querySelector('input')).to.have.property('checked', true);
      // It shouldn't rerender any of the custom cells
      expect(commits).to.deep.equal([]);
    });
  });
});
