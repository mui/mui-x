import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import { useGridApiRef, DataGridPremium } from '@mui/x-data-grid-premium';
import type { GridApi, DataGridPremiumProps, GridColDef } from '@mui/x-data-grid-premium';
import { act, createRenderer, fireEvent, waitFor } from '@mui/internal-test-utils';
import {
  excludeRowSelection,
  getCell,
  getColumnValues,
  includeRowSelection,
  sleep,
} from 'test/utils/helperFn';
import Portal from '@mui/material/Portal';
import { getBasicGridData } from '@mui/x-data-grid-generator';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, describe, it, expect, afterEach } from 'vitest';
import type { MockInstance } from 'vitest';

describe('<DataGridPremium /> - Clipboard', () => {
  const { render, clock } = createRenderer();

  let apiRef: RefObject<GridApi | null>;

  function Test({
    rowLength = 4,
    colLength = 3,
    ...other
  }: Omit<DataGridPremiumProps, 'rows' | 'columns' | 'apiRef'> &
    Partial<Pick<DataGridPremiumProps, 'rows' | 'columns'>> & {
      rowLength?: number;
      colLength?: number;
    }) {
    apiRef = useGridApiRef();

    const data = React.useMemo(() => {
      const basicData = getBasicGridData(rowLength, colLength);
      return {
        ...basicData,
        columns: basicData.columns.map(
          (column) =>
            ({
              ...column,
              type: 'string',
              editable: true,
            }) as GridColDef,
        ),
      };
    }, [rowLength, colLength]);

    return (
      <div style={{ width: 300, height: 300 }}>
        <DataGridPremium
          {...data}
          {...other}
          apiRef={apiRef}
          disableRowSelectionOnClick
          cellSelection
          disableVirtualization
        />
      </div>
    );
  }

  describe('copy', () => {
    let writeText: MockInstance | undefined;

    afterEach(function afterEachHook() {
      writeText?.mockRestore();
    });

    ['ctrlKey', 'metaKey'].forEach((key) => {
      it(`should copy the selected cells to the clipboard when ${key} + C is pressed`, async () => {
        const { user } = render(<Test />);

        writeText = vi.spyOn(navigator.clipboard, 'writeText');

        const cell = getCell(0, 0);
        await act(() => cell.focus());
        await user.click(cell);

        fireEvent.keyDown(cell, { key: 'Shift' });
        fireEvent.click(getCell(2, 2), { shiftKey: true });

        fireEvent.keyDown(cell, { key: 'c', keyCode: 67, [key]: true });
        expect(writeText.mock.calls[0][0]).to.equal(
          [
            ['0', 'USDGBP', '1'].join('\t'),
            ['1', 'USDEUR', '11'].join('\t'),
            ['2', 'GBPEUR', '21'].join('\t'),
          ].join('\r\n'),
        );
      });
    });

    it(`should copy cells range selected in one row`, async () => {
      const { user } = render(<Test />);

      writeText = vi.spyOn(navigator.clipboard, 'writeText');

      const cell = getCell(0, 0);
      await act(() => cell.focus());
      await user.click(cell);

      fireEvent.keyDown(cell, { key: 'Shift' });
      fireEvent.click(getCell(0, 2), { shiftKey: true });

      fireEvent.keyDown(cell, { key: 'c', keyCode: 67, ctrlKey: true });
      expect(writeText.mock.calls[0][0]).to.equal([['0', 'USDGBP', '1'].join('\t')].join('\r\n'));
    });

    it(`should copy cells range selected based on their sorted order`, async () => {
      const columns = [{ field: 'brand' }];
      const rows = [
        { id: 0, brand: 'Nike' },
        { id: 1, brand: 'Adidas' },
        { id: 2, brand: 'Puma' },
      ];
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGridPremium
            columns={columns}
            rows={rows}
            cellSelection
            sortModel={[{ field: 'brand', sort: 'asc' }]}
          />
        </div>,
      );

      writeText = vi.spyOn(navigator.clipboard, 'writeText');

      const cell = getCell(0, 0);
      await act(() => cell.focus());
      await user.click(cell);

      fireEvent.keyDown(cell, { key: 'Ctrl' });
      fireEvent.click(getCell(1, 0), { ctrlKey: true });

      fireEvent.keyDown(cell, { key: 'Ctrl' });
      fireEvent.click(getCell(2, 0), { ctrlKey: true });

      fireEvent.keyDown(cell, { key: 'c', keyCode: 67, ctrlKey: true });
      expect(writeText.mock.lastCall?.[0]).to.equal(['Adidas', 'Nike', 'Puma'].join('\r\n'));
    });

    it('should not escape double quotes when copying multiple cells to clipboard', async () => {
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGridPremium
            columns={[{ field: 'value' }]}
            rows={[
              { id: 0, value: '1 " 1' },
              { id: 1, value: '2' },
            ]}
            cellSelection
            disableRowSelectionOnClick
          />
        </div>,
      );

      writeText = vi.spyOn(navigator.clipboard, 'writeText');

      const cell = getCell(0, 0);
      await act(() => cell.focus());
      await user.click(cell);

      fireEvent.keyDown(cell, { key: 'Ctrl' });
      fireEvent.click(getCell(1, 0), { ctrlKey: true });

      fireEvent.keyDown(cell, { key: 'c', keyCode: 67, ctrlKey: true });
      expect(writeText.mock.lastCall?.[0]).to.equal(['1 " 1', '2'].join('\r\n'));
    });

    it('should copy aggregation cell value to clipboard', async () => {
      const columns: GridColDef[] = [{ field: 'group' }, { field: 'value', type: 'number' }];
      const rows = [
        { id: 0, group: 'A', value: 10 },
        { id: 1, group: 'A', value: 20 },
      ];

      const { user } = render(<Test columns={columns} rows={rows} rowGroupingModel={['group']} />);

      // set aggregation model through API to avoid act error
      await act(async () => apiRef.current?.setAggregationModel({ value: 'sum' }));

      writeText = vi.spyOn(navigator.clipboard, 'writeText');

      // Because of the row grouping, the value column only displays the aggregation cells initially
      const aggregationCell = getCell(0, 2);

      expect(aggregationCell.textContent).to.equal('30');

      await user.click(aggregationCell);
      fireEvent.keyDown(aggregationCell, { key: 'c', keyCode: 67, ctrlKey: true });

      expect(writeText.mock.calls[0][0]).to.equal('30');
    });
  });

  describe('paste', () => {
    function paste(cell: HTMLElement, pasteText: string) {
      const pasteEvent = new Event('paste');

      // @ts-expect-error The synthetic Event supplies clipboardData, which only ClipboardEvent declares.
      pasteEvent.clipboardData = {
        getData: () => pasteText,
      };

      fireEvent.keyDown(cell, { key: 'v', keyCode: 86, ctrlKey: true }); // Ctrl+V
      act(() => document.activeElement!.dispatchEvent(pasteEvent));
    }

    ['ctrlKey', 'metaKey'].forEach((key) => {
      it(`should not enter cell edit mode when ${key} + V is pressed`, async () => {
        const { user } = render(<Test />);

        const listener = vi.fn();
        apiRef.current?.subscribeEvent('cellEditStart', listener);
        const cell = getCell(0, 1);
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'v', keyCode: 86, [key]: true }); // Ctrl+V
        expect(listener.mock.calls.length).to.equal(0);
      });
    });

    ['ctrlKey', 'metaKey'].forEach((key) => {
      it(`should not enter row edit mode when ${key} + V is pressed`, async () => {
        const { user } = render(<Test editMode="row" />);

        const listener = vi.fn();
        apiRef.current?.subscribeEvent('rowEditStart', listener);
        const cell = getCell(0, 1);
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'v', keyCode: 86, [key]: true }); // Ctrl+V
        expect(listener.mock.calls.length).to.equal(0);
      });
    });

    describe('cell selection', () => {
      it('should paste into each cell of the range when single value is pasted', async () => {
        const { user } = render(<Test />);

        const cell = getCell(0, 1);
        await act(() => cell.focus());
        await user.click(cell);

        fireEvent.keyDown(cell, { key: 'Shift' });
        fireEvent.click(getCell(2, 2), { shiftKey: true });

        const clipboardData = '12';
        paste(cell, clipboardData);

        await waitFor(() => {
          expect(getCell(0, 1)).to.have.text(clipboardData);
        });
        expect(getCell(0, 2)).to.have.text(clipboardData);
        expect(getCell(1, 1)).to.have.text(clipboardData);
        expect(getCell(1, 2)).to.have.text(clipboardData);
        expect(getCell(2, 1)).to.have.text(clipboardData);
        expect(getCell(2, 2)).to.have.text(clipboardData);
      });

      // Context: https://github.com/mui/mui-x/issues/14233
      it('should paste into cells on the current page when `paginationMode="server"`', async () => {
        const rowLength = 4;

        const { setProps, user } = render(
          <Test
            rowLength={rowLength}
            pagination
            paginationModel={{ pageSize: 2, page: 0 }}
            paginationMode="server"
            pageSizeOptions={[2]}
            rowCount={rowLength}
            editMode="cell"
          />,
        );

        const clipboardData = '12';
        const cell = getCell(3, 1); // cell in the first row on the next page

        expect(cell).not.to.have.text(clipboardData);

        await act(() => cell.focus());
        await user.click(cell);
        paste(cell, clipboardData);

        // no update
        await waitFor(() => {
          expect(getCell(3, 1)).not.to.have.text(clipboardData);
        });

        // go to the next page
        setProps({ paginationModel: { pageSize: 2, page: 1 } });

        await act(() => cell.focus());
        await user.click(cell);
        paste(cell, clipboardData);

        // updated
        await waitFor(() => {
          expect(getCell(3, 1)).to.have.text(clipboardData);
        });
      });

      it('should not paste values outside of the selected cells range', async () => {
        const { user } = render(<Test rowLength={5} colLength={5} />);

        const cell = getCell(0, 1);
        await act(() => cell.focus());
        await user.click(cell);

        fireEvent.keyDown(cell, { key: 'Shift' });
        fireEvent.click(getCell(2, 2), { shiftKey: true });

        const clipboardData = [
          ['01', '02', '03'],
          ['11', '12', '13'],
          ['21', '22', '23'],
          ['31', '32', '33'],
          ['41', '42', '43'],
          ['51', '52', '53'],
        ]
          .map((row) => row.join('\t'))
          .join('\n');
        paste(cell, clipboardData);

        // selected cells should be updated
        await waitFor(() => {
          expect(getCell(0, 1)).to.have.text('01');
        });
        expect(getCell(0, 2)).to.have.text('02');
        expect(getCell(1, 1)).to.have.text('11');
        expect(getCell(1, 2)).to.have.text('12');
        expect(getCell(2, 1)).to.have.text('21');
        expect(getCell(2, 2)).to.have.text('22');

        // cells out of selection range should not be updated
        expect(getCell(0, 3)).not.to.have.text('03');
        expect(getCell(3, 1)).not.to.have.text('31');
      });

      it('should not paste empty values into cells within selected range when there are no corresponding values in the clipboard', async () => {
        const { user } = render(<Test rowLength={5} colLength={5} />);

        const cell = getCell(0, 1);
        await act(() => cell.focus());
        await user.click(cell);

        fireEvent.keyDown(cell, { key: 'Shift' });
        fireEvent.click(getCell(2, 2), { shiftKey: true });

        const clipboardData = [
          ['01'], // first row
          ['11'], // second row
          ['21'], // third row
        ]
          .map((row) => row.join('\t'))
          .join('\n');
        paste(cell, clipboardData);

        const secondColumnValuesBeforePaste = [
          getCell(0, 2).textContent!,
          getCell(1, 2).textContent!,
          getCell(2, 2).textContent!,
        ];

        // selected cells should be updated if there's data in the clipboard
        await waitFor(() => {
          expect(getCell(0, 1)).to.have.text('01');
        });
        expect(getCell(1, 1)).to.have.text('11');
        expect(getCell(2, 1)).to.have.text('21');

        // selected cells should be updated if there's no data for them in the clipboard
        expect(getCell(0, 2)).to.have.text(secondColumnValuesBeforePaste[0]);
        expect(getCell(1, 2)).to.have.text(secondColumnValuesBeforePaste[1]);
        expect(getCell(2, 2)).to.have.text(secondColumnValuesBeforePaste[2]);
      });

      // https://github.com/mui/mui-x/issues/9732
      it('should ignore the `pageSize` when pagination is disabled', async () => {
        const { user } = render(
          <Test
            rowLength={8}
            colLength={4}
            paginationModel={{ page: 0, pageSize: 5 }}
            pagination={false}
          />,
        );

        const cell = getCell(1, 1);
        await act(() => cell.focus());
        await user.click(cell);

        const clipboardData = [
          ['p11', 'p12', 'p13'],
          ['p21', 'p22', 'p23'],
          ['p31', 'p32', 'p33'],
          ['p41', 'p42', 'p43'],
          ['p51', 'p52', 'p53'],
          ['p61', 'p62', 'p63'],
          ['p71', 'p72', 'p73'],
        ]
          .map((row) => row.join('\t'))
          .join('\n');

        paste(cell, clipboardData);

        await waitFor(() => {
          expect(getCell(3, 3).textContent).to.equal('p33');
        });
        expect(getCell(6, 2).textContent).to.equal('p62');
        expect(getCell(7, 1).textContent).to.equal('p71');
        expect(getCell(7, 3).textContent).to.equal('p73');
      });
    });

    describe('apiRef: pasteText', () => {
      it('should paste the text into the selected cells without the keyboard shortcut', async () => {
        const { user } = render(<Test />);

        const cell = getCell(0, 1);
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'Shift' });
        fireEvent.click(getCell(1, 2), { shiftKey: true });

        const listener = vi.fn();
        apiRef.current?.subscribeEvent('clipboardPasteEnd', listener);

        await act(async () => apiRef.current?.pasteText('a\tb\nc\td'));

        // The promise resolves after the paste is applied
        expect(listener.mock.calls.length).to.equal(1);
        expect(getCell(0, 1)).to.have.text('a');
        expect(getCell(0, 2)).to.have.text('b');
        expect(getCell(1, 1)).to.have.text('c');
        expect(getCell(1, 2)).to.have.text('d');
      });

      it('should do nothing when `disableClipboardPaste` is `true`', async () => {
        const { user } = render(<Test disableClipboardPaste />);
        const cell = getCell(0, 1);
        const initialText = cell.textContent;
        await user.click(cell);

        await act(async () => apiRef.current?.pasteText('pasted'));

        expect(getCell(0, 1)).to.have.text(initialText!);
      });

      it('should do nothing when the focused cell is in edit mode', async () => {
        const { user } = render(<Test />);
        const cell = getCell(0, 1);
        await user.click(cell);
        await act(async () => apiRef.current?.startCellEditMode({ id: 0, field: 'currencyPair' }));
        const listener = vi.fn();
        apiRef.current?.subscribeEvent('clipboardPasteStart', listener);

        await act(async () => apiRef.current?.pasteText('pasted'));

        expect(listener.mock.calls.length).to.equal(0);
      });
    });

    describe('row selection', () => {
      it('should paste into each selected row if single row of data is pasted', async () => {
        const { user } = render(<Test rowSelectionModel={includeRowSelection([0, 1, 2])} />);

        const cell = getCell(2, 1);
        await act(() => cell.focus());
        await user.click(cell);

        const clipboardData = ['p01', 'p02', 'p03'].join('\t');
        paste(cell, clipboardData);

        await waitFor(() => {
          // the last row is not selected and should not be updated
          expect(getColumnValues(1)).to.deep.equal(['p02', 'p02', 'p02', 'JPYUSD']);
        });
        expect(getColumnValues(2)).to.deep.equal(['p03', 'p03', 'p03', '31']);
      });

      it('should paste into selected rows if multiple rows of data are pasted', async () => {
        const { user } = render(<Test rowSelectionModel={includeRowSelection([0, 1, 2])} />);

        const cell = getCell(2, 1);
        await act(() => cell.focus());
        await user.click(cell);

        const clipboardData = [
          ['p01', 'p02', 'p03'].join('\t'),
          ['p11', 'p12', 'p13'].join('\t'),
          ['p21', 'p22', 'p23'].join('\t'),
          ['p31', 'p32', 'p33'].join('\t'),
        ].join('\n');
        paste(cell, clipboardData);

        await waitFor(() => {
          // the last row is not selected and should not be updated
          expect(getColumnValues(1)).to.deep.equal(['p02', 'p12', 'p22', 'JPYUSD']);
        });
        expect(getColumnValues(2)).to.deep.equal(['p03', 'p13', 'p23', '31']);
      });

      it('should ignore row selection when single cell value is pasted', async () => {
        const { user } = render(<Test rowSelectionModel={includeRowSelection([0, 1, 2])} />);

        const cell = getCell(2, 1);
        await act(() => cell.focus());
        await user.click(cell);

        paste(cell, 'pasted');

        await waitFor(() => {
          // should ignore selected rows and paste into selected cell
          expect(getColumnValues(1)).to.deep.equal(['USDGBP', 'USDEUR', 'pasted', 'JPYUSD']);
        });
        expect(getColumnValues(2)).to.deep.equal(['1', '11', '21', '31']);
      });

      it('should paste into selected rows when checkbox selection cell is focused', async () => {
        const { user } = render(<Test checkboxSelection />);

        const checkboxInput = getCell(0, 0).querySelector('input')!;
        await user.click(checkboxInput!);

        const clipboardData = ['p01', 'p02', 'p03'].join('\t');
        paste(checkboxInput, clipboardData);

        await waitFor(() => {
          // the first column (id) is not editable and won't be updated
          expect(getCell(0, 2).textContent).to.equal('p02');
        });
        expect(getCell(0, 3).textContent).to.equal('p03');
      });

      it('should not paste into the filtered out rows of an `exclude` model', async () => {
        const { user, setProps } = render(
          <Test
            rowSelectionModel={excludeRowSelection([0])}
            filterModel={{ items: [{ field: 'id', operator: 'equals', value: '3' }] }}
          />,
        );

        const cell = getCell(0, 1);
        await act(() => cell.focus());
        await user.click(cell);

        paste(cell, ['p01', 'p02', 'p03'].join('\t'));

        await waitFor(() => {
          expect(getColumnValues(1)).to.deep.equal(['p02']);
        });
        setProps({ filterModel: { items: [] } });
        expect(getColumnValues(1)).to.deep.equal(['USDGBP', 'USDEUR', 'GBPEUR', 'p02']);
      });
    });

    it('should work well with `getRowId` prop', async () => {
      const columns = [{ field: 'brand', editable: true }];
      const rows = [
        { customIdField: 0, brand: 'Nike' },
        { customIdField: 1, brand: 'Adidas' },
        { customIdField: 2, brand: 'Puma' },
      ];
      function Component() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={columns}
              rows={rows}
              getRowId={(row) => row.customIdField}
              rowSelection={false}
              cellSelection
            />
          </div>
        );
      }

      const { user } = render(<Component />);

      expect(getColumnValues(0)).to.deep.equal(['Nike', 'Adidas', 'Puma']);

      const cell = getCell(1, 0);
      await act(() => cell.focus());
      await user.click(cell);

      paste(cell, 'Nike');

      await waitFor(() => {
        expect(getColumnValues(0)).to.deep.equal(['Nike', 'Nike', 'Puma']);
      });
    });

    [
      { key: '\\n', value: '\n' },
      { key: '\\r\\n', value: '\r\n' },
    ].forEach((newLine) => {
      it(`should support ${newLine.key} new line character`, async () => {
        const { user } = render(<Test />);

        const cell = getCell(0, 1);
        await act(() => cell.focus());
        await user.click(cell);

        fireEvent.keyDown(cell, { key: 'Shift' });
        fireEvent.click(getCell(1, 2), { shiftKey: true });

        const clipboardData = [['p01', 'p02'].join('\t'), ['p11', 'p12'].join('\t')].join(
          newLine.value,
        );
        paste(cell, clipboardData);

        // selected cells should be updated
        await waitFor(() => {
          expect(getCell(0, 1)).to.have.text('p01');
        });
        expect(getCell(0, 2)).to.have.text('p02');
        expect(getCell(1, 1)).to.have.text('p11');
        expect(getCell(1, 2)).to.have.text('p12');
      });
    });

    it('should not change row id value', async () => {
      const columns = [{ field: 'customIdField' }, { field: 'brand' }];
      const rows = [
        { customIdField: 0, brand: 'Nike' },
        { customIdField: 1, brand: 'Adidas' },
        { customIdField: 2, brand: 'Puma' },
      ];
      function Component() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={columns}
              rows={rows}
              getRowId={(row) => row.customIdField}
              rowSelection={false}
              cellSelection
            />
          </div>
        );
      }

      const { user } = render(<Component />);

      const cell = getCell(1, 0);
      await act(() => cell.focus());
      await user.click(cell);

      paste(cell, '0');

      await waitFor(() => {
        expect(getColumnValues(0)).to.deep.equal(['0', '1', '2']);
      });
      expect(getColumnValues(1)).to.deep.equal(['Nike', 'Adidas', 'Puma']);
    });

    it('should use valueSetter if the column has one', async () => {
      const processRowUpdateSpy = vi.fn((newRow) => newRow);

      const columns: GridColDef<(typeof rows)[number]>[] = [
        { field: 'firstName' },
        { field: 'lastName' },
        {
          field: 'fullName',
          valueGetter: (value, row) => {
            return `${row.firstName} ${row.lastName}`;
          },
          valueSetter: (value, row) => {
            const [firstName, lastName] = value!.toString().split(' ');
            return { ...row, firstName, lastName };
          },
          editable: true,
        },
      ];
      const rows = [
        { id: 0, firstName: 'Jon', lastName: 'Snow' },
        { id: 1, firstName: 'Cersei', lastName: 'Lannister' },
      ];
      function Component() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={columns}
              rows={rows}
              rowSelection={false}
              processRowUpdate={processRowUpdateSpy}
            />
          </div>
        );
      }

      const { user } = render(<Component />);

      const cell = getCell(1, 2);
      await act(() => cell.focus());
      await user.click(cell);

      paste(cell, 'John Doe');

      await waitFor(() => expect(getColumnValues(0)).to.deep.equal(['Jon', 'John']));
      expect(processRowUpdateSpy.mock.calls.length).to.equal(1);
      expect(processRowUpdateSpy.mock.calls[0]).to.deep.equal([
        { id: 1, firstName: 'John', lastName: 'Doe' },
        { id: 1, firstName: 'Cersei', lastName: 'Lannister' },
        { rowId: 1 },
      ]);
    });

    it('should use valueParser if the column has one', async () => {
      const columns: GridColDef[] = [
        {
          field: 'name',
          editable: true,
          valueParser: (value) => {
            return String(value)
              .split(' ')
              .map((str) => (str.length > 0 ? str[0].toUpperCase() + str.slice(1) : ''))
              .join(' ');
          },
        },
      ];
      const rows = [
        { id: 0, name: 'Jon Snow' },
        { id: 1, name: 'Cersei Lannister' },
      ];
      function Component() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium columns={columns} rows={rows} rowSelection={false} />
          </div>
        );
      }

      const { user } = render(<Component />);

      const cell = getCell(1, 0);
      await act(() => cell.focus());
      await user.click(cell);

      paste(cell, 'john doe');

      await waitFor(() => expect(getColumnValues(0)).to.deep.equal(['Jon Snow', 'John Doe']));
    });

    it('should only paste if the cell is editable', async () => {
      const rows = [
        { id: 0, brand: 'Nike', category: 'Shoes', price: '$120', rating: '4.0' },
        { id: 1, brand: 'Adidas', category: 'Sneakers', price: '$100', rating: '4.2' },
        { id: 2, brand: 'Puma', category: 'Shoes', price: '$90', rating: '4.9' },
      ];
      const columns: GridColDef[] = [
        { field: 'id' },
        { field: 'brand', editable: true },
        { field: 'category', editable: true },
        { field: 'price', editable: false },
        { field: 'rating', editable: true },
      ];

      function Component() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={columns}
              rows={rows}
              rowSelection={false}
              cellSelection
              disableVirtualization
            />
          </div>
        );
      }

      const { user } = render(<Component />);

      const cell = getCell(1, 0);
      await act(() => cell.focus());
      await user.click(cell);

      fireEvent.keyDown(cell, { key: 'Shift' });
      fireEvent.click(getCell(1, 4), { shiftKey: true });

      paste(cell, ['0', 'Nike', 'Shoes', '$120', '4.0'].join('\t'));

      await waitFor(() => {
        expect(getColumnValues(1)).to.deep.equal(['Nike', 'Nike', 'Puma']);
      });
      expect(getColumnValues(2)).to.deep.equal(['Shoes', 'Shoes', 'Shoes']);
      expect(getColumnValues(3)).to.deep.equal(['$120', '$100', '$90']);
      expect(getColumnValues(4)).to.deep.equal(['4.0', '4.0', '4.9']);
    });

    it('should respect the cell editable state when pasting', async () => {
      const rows = [
        { id: 0, brand: 'Nike', category: 'Shoes', price: '$120', rating: '4.0' },
        { id: 1, brand: 'Adidas', category: 'Sneakers', price: '$100', rating: '4.2' },
        { id: 2, brand: 'Puma', category: 'Shoes', price: '$90', rating: '4.9' },
      ];
      const columns: GridColDef[] = [
        { field: 'id' },
        { field: 'brand', editable: true },
        { field: 'category', editable: true },
        { field: 'price', editable: true },
        { field: 'rating', editable: false },
      ];

      function Component() {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={columns}
              rows={rows}
              rowSelection={false}
              cellSelection
              disableVirtualization
              isCellEditable={(params) => {
                // Make price cell non-editable for row with id 1 via isCellEditable
                if (params.field === 'price' && params.id === 1) {
                  return false;
                }
                return true;
              }}
            />
          </div>
        );
      }

      const { user } = render(<Component />);

      const cell = getCell(1, 0);
      await act(() => cell.focus());
      await user.click(cell);

      fireEvent.keyDown(cell, { key: 'Shift' });
      fireEvent.click(getCell(1, 4), { shiftKey: true });

      paste(cell, ['0', 'Nike', 'Shoes', '$120', '4.0'].join('\t'));

      await waitFor(() => {
        expect(getColumnValues(1)).to.deep.equal(['Nike', 'Nike', 'Puma']);
      });
      expect(getColumnValues(2)).to.deep.equal(['Shoes', 'Shoes', 'Shoes']);
      // Price should not be updated for row 1 due to isCellEditable returning false
      expect(getColumnValues(3)).to.deep.equal(['$120', '$100', '$90']);
      // Rating should not be updated because column is not editable
      expect(getColumnValues(4)).to.deep.equal(['4.0', '4.2', '4.9']);
    });

    it('should call `processRowUpdate` with each row impacted by the paste', async () => {
      const processRowUpdateSpy = vi.fn((newRow) => {
        return newRow;
      });
      const { user } = render(<Test processRowUpdate={processRowUpdateSpy} />);

      const cell = getCell(0, 1);
      await act(() => cell.focus());
      await user.click(cell);

      fireEvent.keyDown(cell, { key: 'Shift' });
      fireEvent.click(getCell(2, 2), { shiftKey: true });

      paste(cell, '12');

      await waitFor(() => {
        expect(getCell(2, 2).textContent).to.equal('12');
      });

      expect(processRowUpdateSpy.mock.calls.length).to.equal(3);
      expect(processRowUpdateSpy.mock.calls).to.deep.equal([
        [
          { id: 0, currencyPair: '12', price1M: '12' }, // new row
          { id: 0, currencyPair: 'USDGBP', price1M: 1 }, // old row
          { rowId: 0 }, // row id
        ],
        [
          { id: 1, currencyPair: '12', price1M: '12' }, // new row
          { id: 1, currencyPair: 'USDEUR', price1M: 11 }, // old row
          { rowId: 1 }, // row id
        ],
        [
          { id: 2, currencyPair: '12', price1M: '12' }, // new row
          { id: 2, currencyPair: 'GBPEUR', price1M: 21 }, // old row
          { rowId: 2 }, // row id
        ],
      ]);
    });

    it('should use the returned value from `processRowUpdate`', async () => {
      const { user } = render(
        <Test
          processRowUpdate={(newRow) => {
            return { ...newRow, currencyPair: '123' };
          }}
        />,
      );

      await waitFor(() => {
        expect(getColumnValues(1)).to.deep.equal(['USDGBP', 'USDEUR', 'GBPEUR', 'JPYUSD']);
      });

      const cell = getCell(0, 1);
      await act(() => cell.focus());
      await user.click(cell);

      paste(cell, '12');

      await waitFor(() => {
        expect(getColumnValues(1)).to.deep.equal(['123', 'USDEUR', 'GBPEUR', 'JPYUSD']);
      });
    });

    it('should not update the row if `processRowUpdate` throws an error', async () => {
      const { user } = render(
        <Test
          processRowUpdate={() => {
            throw new Error();
          }}
          onProcessRowUpdateError={() => {}} // suppress error
        />,
      );

      await waitFor(() => {
        expect(getColumnValues(1)).to.deep.equal(['USDGBP', 'USDEUR', 'GBPEUR', 'JPYUSD']);
      });

      const cell = getCell(0, 1);
      await act(() => cell.focus());
      await user.click(cell);

      paste(cell, '12');

      // wait to make sure that the row is not updated
      await sleep(200);
      await waitFor(() => {
        expect(getColumnValues(1)).to.deep.equal(['USDGBP', 'USDEUR', 'GBPEUR', 'JPYUSD']);
      });
    });

    it('should not update the row if `processRowUpdate` returns a rejected promise', async () => {
      const { user } = render(
        <Test
          processRowUpdate={() => {
            return Promise.reject();
          }}
          onProcessRowUpdateError={() => {}} // suppress error
        />,
      );

      await waitFor(() => {
        expect(getColumnValues(1)).to.deep.equal(['USDGBP', 'USDEUR', 'GBPEUR', 'JPYUSD']);
      });

      const cell = getCell(0, 1);
      await act(() => cell.focus());
      await user.click(cell);

      paste(cell, '12');

      // wait to make sure that the row is not updated
      await sleep(200);
      await waitFor(() => {
        expect(getColumnValues(1)).to.deep.equal(['USDGBP', 'USDEUR', 'GBPEUR', 'JPYUSD']);
      });
    });

    it('should call `onProcessRowUpdateError()` if `processRowUpdate()` fails', async () => {
      const onProcessRowUpdateError = vi.fn();
      const error = new Error('Something went wrong');
      const { user } = render(
        <Test
          processRowUpdate={() => {
            throw error;
          }}
          onProcessRowUpdateError={onProcessRowUpdateError}
        />,
      );

      await waitFor(() => {
        expect(getColumnValues(1)).to.deep.equal(['USDGBP', 'USDEUR', 'GBPEUR', 'JPYUSD']);
      });

      const cell = getCell(0, 1);
      await act(() => cell.focus());
      await user.click(cell);

      paste(cell, '12');

      await waitFor(() => {
        expect(onProcessRowUpdateError.mock.calls.length).to.equal(1);
      });
      expect(onProcessRowUpdateError.mock.calls[0][0]).to.equal(error);
    });

    it('should emit clipboard paste events', async () => {
      const calls: string[] = [];
      const onClipboardPasteStartSpy = vi.fn(() => {
        calls.push('onClipboardPasteStart');
      });
      const onClipboardPasteEndSpy = vi.fn(() => {
        calls.push('onClipboardPasteEnd');
      });
      const processRowUpdateSpy = vi.fn((newRow) => {
        calls.push('processRowUpdate');
        return newRow;
      });
      const { user } = render(
        <Test
          onClipboardPasteStart={onClipboardPasteStartSpy}
          onClipboardPasteEnd={onClipboardPasteEndSpy}
          processRowUpdate={processRowUpdateSpy}
        />,
      );

      const cell = getCell(0, 1);
      await act(() => cell.focus());
      await user.click(cell);

      fireEvent.keyDown(cell, { key: 'Shift' });
      fireEvent.click(getCell(0, 2), { shiftKey: true });

      const clipboardData = '12';
      paste(cell, clipboardData);

      await waitFor(() => {
        expect(getCell(0, 2).textContent).to.equal('12');
      });
      expect(calls).to.deep.equal([
        'onClipboardPasteStart',
        'processRowUpdate',
        'onClipboardPasteEnd',
      ]);
    });

    it('should store the row verbatim when `processRowUpdate` returns a replace update', async () => {
      class CurrencyRow {
        id: number;
        currencyPair: string;
        price1M: string | number;
        constructor(id: number, currencyPair: string, price1M: string | number) {
          this.id = id;
          this.currencyPair = currencyPair;
          this.price1M = price1M;
        }
      }

      let replacement: CurrencyRow | undefined;
      const onClipboardPasteEnd = vi.fn();
      const { user } = render(
        <Test
          onClipboardPasteEnd={onClipboardPasteEnd}
          processRowUpdate={(newRow) => {
            replacement = new CurrencyRow(newRow.id, newRow.currencyPair, newRow.price1M);
            return { _action: 'replace' as const, row: replacement };
          }}
        />,
      );

      const cell = getCell(0, 1);
      await act(() => cell.focus());
      await user.click(cell);

      paste(cell, '12');

      await waitFor(() => {
        expect(getCell(0, 1).textContent).to.equal('12');
      });
      // The instance returned in the envelope is stored verbatim.
      expect(apiRef.current?.getRow(0)).to.equal(replacement);
      // The `clipboardPasteEnd` event exposes the stored row, not the envelope.
      expect(onClipboardPasteEnd.mock.lastCall?.[0].newRows.get(0)).to.equal(replacement);
    });

    describe('should copy and paste cell value', () => {
      let clipboardData = '';
      const writeText = (data: string) => {
        clipboardData = data;
        return Promise.resolve();
      };
      let writeTextStub: MockInstance;

      const stubClipboard = () => {
        writeTextStub = vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText);
      };

      afterEach(function afterEachHook() {
        writeTextStub.mockRestore();
        clipboardData = '';
      });

      function CopyPasteTest(props: DataGridPremiumProps) {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium rowSelection={false} ignoreValueFormatterDuringExport {...props} />
          </div>
        );
      }

      async function copyCell(cell: HTMLElement, userEvent: ReturnType<typeof render>['user']) {
        await userEvent.click(cell);
        fireEvent.keyDown(cell, { key: 'c', keyCode: 67, ctrlKey: true });
      }

      async function pasteIntoCell(
        cell: HTMLElement,
        userEvent: ReturnType<typeof render>['user'],
      ) {
        await act(() => cell.focus());
        await userEvent.click(cell);
        paste(cell, clipboardData);
      }

      it('column type: string', async () => {
        const rows = [
          { id: 0, brand: 'Nike' },
          { id: 1, brand: 'Adidas' },
        ];
        const columns: GridColDef[] = [
          { field: 'id' },
          { field: 'brand', type: 'string', editable: true },
        ];

        const { user } = render(<CopyPasteTest columns={columns} rows={rows} />);
        // Call after render to override the `@testing-library/user-event` stub
        stubClipboard();

        const sourceCell = getCell(0, 1);
        const targetCell = getCell(1, 1);
        await waitFor(() => expect(targetCell.textContent).not.to.equal(sourceCell.textContent));

        await copyCell(sourceCell, user);
        await pasteIntoCell(targetCell, user);

        await waitFor(() => expect(targetCell.textContent).to.equal(sourceCell.textContent));
      });

      it('column type: number', async () => {
        const rows = [
          { id: 0, price: 100000 },
          { id: 1, price: 120000 },
        ];
        const columns: GridColDef[] = [
          { field: 'id' },
          { field: 'price', type: 'number', editable: true },
        ];

        const { user } = render(<CopyPasteTest columns={columns} rows={rows} />);
        // Call after render to override the `@testing-library/user-event` stub
        stubClipboard();

        const sourceCell = getCell(0, 1);
        const targetCell = getCell(1, 1);
        await waitFor(() => expect(targetCell.textContent).not.to.equal(sourceCell.textContent));

        await copyCell(sourceCell, user);
        await pasteIntoCell(targetCell, user);

        await waitFor(() => expect(targetCell.textContent).to.equal(sourceCell.textContent));
      });

      it('column type: boolean', async () => {
        const rows = [
          { id: 0, isAdmin: false },
          { id: 1, isAdmin: true },
        ];
        const columns: GridColDef[] = [
          { field: 'id' },
          { field: 'isAdmin', type: 'boolean', editable: true },
        ];

        const { user } = render(<CopyPasteTest columns={columns} rows={rows} />);
        // Call after render to override the `@testing-library/user-event` stub
        stubClipboard();

        const sourceCell = getCell(0, 1);
        const targetCell = getCell(1, 1);

        await waitFor(() => {
          expect(targetCell.querySelector('svg')!.getAttribute('data-value')).not.to.equal(
            sourceCell.querySelector('svg')!.getAttribute('data-value'),
          );
        });

        await copyCell(sourceCell, user);
        await pasteIntoCell(targetCell, user);

        await waitFor(() => {
          expect(targetCell.querySelector('svg')!.getAttribute('data-value')).to.equal(
            sourceCell.querySelector('svg')!.getAttribute('data-value'),
          );
        });
      });

      it('column type: date', async () => {
        const rows = [
          { id: 0, date: new Date(2023, 3, 17) },
          { id: 1, date: new Date(2022, 2, 26) },
        ];
        const columns: GridColDef[] = [
          { field: 'id' },
          { field: 'date', type: 'date', editable: true },
        ];

        const { user } = render(<CopyPasteTest columns={columns} rows={rows} />);
        // Call after render to override the `@testing-library/user-event` stub
        stubClipboard();

        const sourceCell = getCell(0, 1);
        const targetCell = getCell(1, 1);
        await waitFor(() => expect(targetCell.textContent).not.to.equal(sourceCell.textContent));

        await copyCell(sourceCell, user);
        await pasteIntoCell(targetCell, user);

        await waitFor(() => expect(targetCell.textContent).to.equal(sourceCell.textContent));
      });

      it('column type: dateTime', async () => {
        const rows = [
          { id: 0, dateTime: new Date(2023, 3, 17, 15, 45) },
          { id: 1, dateTime: new Date(2022, 2, 26, 9, 12) },
        ];
        const columns: GridColDef[] = [
          { field: 'id' },
          { field: 'dateTime', type: 'dateTime', editable: true },
        ];

        const { user } = render(<CopyPasteTest columns={columns} rows={rows} />);
        // Call after render to override the `@testing-library/user-event` stub
        stubClipboard();

        const sourceCell = getCell(0, 1);
        const targetCell = getCell(1, 1);
        await waitFor(() => expect(targetCell.textContent).not.to.equal(sourceCell.textContent));

        await copyCell(sourceCell, user);
        await pasteIntoCell(targetCell, user);

        await waitFor(() => expect(targetCell.textContent).to.equal(sourceCell.textContent));
      });

      it('column type: singleSelect', async () => {
        const rows = [
          { id: 0, value: 'Three' },
          { id: 1, value: 'One' },
        ];
        const columns: GridColDef[] = [
          { field: 'id' },
          {
            field: 'value',
            type: 'singleSelect',
            valueOptions: ['One', 'Two', 'Three'],
            editable: true,
          },
        ];

        const { user } = render(<CopyPasteTest columns={columns} rows={rows} />);
        // Call after render to override the `@testing-library/user-event` stub
        stubClipboard();

        const sourceCell = getCell(0, 1);
        const targetCell = getCell(1, 1);
        await waitFor(() => expect(targetCell.textContent).not.to.equal(sourceCell.textContent));

        await copyCell(sourceCell, user);
        await pasteIntoCell(targetCell, user);

        await waitFor(() => expect(targetCell.textContent).to.equal(sourceCell.textContent));
      });

      it('column type: singleSelect advanced', async () => {
        const rows = [
          { id: 0, size: { size: 'M', sizeNumber: 10 } },
          { id: 1, size: { size: 'L', sizeNumber: 12 } },
        ];
        const sizes = [
          { size: 'S', sizeNumber: 8 },
          { size: 'M', sizeNumber: 10 },
          { size: 'L', sizeNumber: 12 },
        ];
        const columns: GridColDef[] = [
          { field: 'id' },
          {
            field: 'size',
            type: 'singleSelect',
            valueOptions: sizes,
            valueGetter: (value: { size: number }) => value.size,
            valueSetter: (value: string, row) => {
              const size = sizes.find((option) => option.size === value);
              return { ...row, size };
            },
            getOptionValue: (option: any) => option.size,
            getOptionLabel: (option: any) => option.size,
            editable: true,
          },
        ];

        const { user } = render(<CopyPasteTest columns={columns} rows={rows} />);
        // Call after render to override the `@testing-library/user-event` stub
        stubClipboard();

        const sourceCell = getCell(0, 1);
        const targetCell = getCell(1, 1);
        await waitFor(() => expect(targetCell.textContent).not.to.equal(sourceCell.textContent));

        await copyCell(sourceCell, user);
        await pasteIntoCell(targetCell, user);

        await waitFor(() => expect(targetCell.textContent).to.equal(sourceCell.textContent));
      });
    });

    it('should use `splitClipboardPastedText` prop to parse the clipboard string', async () => {
      const cellDelimiter = ',';
      const rowDelimiter = ';\n';

      const splitClipboardText = (text: string) =>
        text.split(rowDelimiter).map((row) => row.split(cellDelimiter));

      const { user } = render(
        <Test rowLength={5} colLength={5} splitClipboardPastedText={splitClipboardText} />,
      );

      const cell = getCell(0, 1);
      await act(() => cell.focus());
      await user.click(cell);

      fireEvent.keyDown(cell, { key: 'Shift' });
      fireEvent.click(getCell(2, 2), { shiftKey: true });

      const clipboardData = [
        ['01', '02'],
        ['11', '12'],
        ['21', '22'],
      ]
        .map((row) => row.join(cellDelimiter))
        .join(rowDelimiter);
      paste(cell, clipboardData);

      // selected cells should be updated
      await waitFor(() => {
        expect(getCell(0, 1)).to.have.text('01');
      });
      expect(getCell(0, 2)).to.have.text('02');
      expect(getCell(1, 1)).to.have.text('11');
      expect(getCell(1, 2)).to.have.text('12');
      expect(getCell(2, 1)).to.have.text('21');
      expect(getCell(2, 2)).to.have.text('22');
    });

    it('should remove the last line break when pasting', async () => {
      const { user } = render(<Test rowLength={5} colLength={5} />);

      const cell = getCell(0, 1);
      await act(() => cell.focus());
      await user.click(cell);

      let clipboardData = ['01', '11'].join('\n');
      // Add newline at the end
      clipboardData += '\n';

      paste(cell, clipboardData);

      await waitFor(() => {
        expect(getCell(0, 1)).to.have.text('01');
      });
      expect(getCell(1, 1)).to.have.text('11');
      // Should not be empty
      expect(getCell(2, 1)).to.have.text('GBPEUR');
    });

    // https://github.com/mui/mui-x/issues/21891
    it.skipIf(isJSDOM)(
      'should not intercept paste shortcuts from portaled elements inside a cell',
      async () => {
        function PortalCell() {
          return (
            <Portal>
              <input type="text" name="portal-input" />
            </Portal>
          );
        }

        const columns: GridColDef[] = [
          { field: 'id', renderCell: () => <PortalCell />, editable: true },
          { field: 'name', editable: true },
        ];
        const rows = [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' },
        ];

        const { user } = render(
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={columns}
              rows={rows}
              cellSelection
              disableRowSelectionOnClick
            />
          </div>,
        );

        const portalInput = document.querySelector(
          'input[name="portal-input"]',
        ) as HTMLInputElement;

        // First click on a cell to establish grid focus, then focus the portal input
        const cell = getCell(0, 0);
        await user.click(cell);
        await act(() => portalInput.focus());
        expect(portalInput).toHaveFocus();

        // Simulate Ctrl+V on the portal input — the grid should ignore this.
        // fireEvent is used because isPasteShortcut() requires keyCode (deprecated),
        // which user.keyboard does not set.
        fireEvent.keyDown(portalInput, { key: 'v', keyCode: 86, ctrlKey: true });

        // Without the fix, getTextFromClipboard() creates a hidden <input> inside the grid
        // root element and steals focus from the portal input.
        // With the fix, the portal input retains focus.
        expect(portalInput).toHaveFocus();
      },
    );

    // https://github.com/mui/mui-x/issues/24092
    it('should not intercept paste shortcuts from a text field rendered inside a cell', async () => {
      const handleBlur = vi.fn();
      const handlePasteStart = vi.fn();
      const columns: GridColDef[] = [
        {
          field: 'name',
          editable: true,
          renderCell: () => <input type="text" name="cell-input" onBlur={handleBlur} />,
        },
      ];
      const rows = [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
      ];

      function TestCase() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              columns={columns}
              rows={rows}
              disableRowSelectionOnClick
              onClipboardPasteStart={handlePasteStart}
            />
          </div>
        );
      }

      const { user } = render(<TestCase />);

      const cellInput = document.querySelector<HTMLInputElement>('input[name="cell-input"]')!;
      await user.click(cellInput);
      expect(cellInput).toHaveFocus();

      paste(cellInput, 'pasted');

      // The grid must not move the focus to its hidden input to read the clipboard
      expect(cellInput).toHaveFocus();
      expect(handleBlur.mock.calls.length).to.equal(0);
      expect(handlePasteStart.mock.calls.length).to.equal(0);
      expect(apiRef.current?.getRow(1).name).to.equal('Alice');
    });

    (['input', 'textarea'] as const).forEach((Field) => {
      it(`should paste into the row from a read-only ${Field} rendered inside a cell`, async () => {
        const columns: GridColDef[] = [
          {
            field: 'name',
            editable: true,
            renderCell: () => <Field readOnly name="cell-field" />,
          },
        ];
        const rows = [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' },
        ];

        function TestCase() {
          apiRef = useGridApiRef();
          return (
            <div style={{ width: 300, height: 300 }}>
              <DataGridPremium
                apiRef={apiRef}
                columns={columns}
                rows={rows}
                disableRowSelectionOnClick
              />
            </div>
          );
        }

        const { user } = render(<TestCase />);

        const cellField = document.querySelector<HTMLElement>('[name="cell-field"]')!;
        await user.click(cellField);

        paste(cellField, 'pasted');

        await waitFor(() => {
          expect(apiRef.current?.getRow(1).name).to.equal('pasted');
        });
      });
    });

    it('should wire pasted csv through pastedValueParser into a multiSelect array', async () => {
      const columns: GridColDef[] = [
        {
          field: 'tags',
          type: 'multiSelect',
          editable: true,
          width: 280,
          valueOptions: ['React', 'TypeScript', 'Node.js'],
        },
      ];
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGridPremium apiRef={apiRef} columns={columns} rows={[{ id: 0, tags: ['React'] }]} />
        </div>,
      );

      const cell = getCell(0, 0);
      await user.click(cell);

      paste(cell, 'React, TypeScript');

      await waitFor(() => {
        expect(apiRef.current!.getRow(0).tags).to.deep.equal(['React', 'TypeScript']);
      });
    });

    describe('clipboardPasteOptions.createRows', () => {
      const createNewRows = ({ count }: { count: number }) =>
        Array.from({ length: count }, (_, index) => ({ id: `new-${index}` }));

      const getCellByRowId = (rowId: string | number, field: string) =>
        document.querySelector<HTMLElement>(
          `[role="row"][data-id="${rowId}"] [role="gridcell"][data-field="${field}"]`,
        )!;

      async function pasteIntoCell(
        user: ReturnType<typeof render>['user'],
        cell: HTMLElement,
        text: string,
      ) {
        await act(() => cell.focus());
        await user.click(cell);
        paste(cell, text);
      }

      const clipboardData = ['A\t1', 'B\t2', 'C\t3'].join('\n');

      it('should add rows for the pasted data that goes past the last row', async () => {
        const createRows = vi.fn(createNewRows);
        const onClipboardPasteEnd = vi.fn();
        const { user } = render(
          <Test clipboardPasteOptions={{ createRows }} onClipboardPasteEnd={onClipboardPasteEnd} />,
        );
        const originalValues = getColumnValues(1);

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(getColumnValues(1)).to.deep.equal([...originalValues.slice(0, 3), 'A', 'B', 'C']);
        });
        expect(getColumnValues(2).slice(3)).to.deep.equal(['1', '2', '3']);
        expect(createRows.mock.calls).to.have.length(1);
        expect(createRows.mock.calls[0][0]).to.deep.equal({
          count: 2,
          data: [
            ['B', '2'],
            ['C', '3'],
          ],
        });

        expect(onClipboardPasteEnd.mock.calls).to.have.length(1);
        const { newRows, createdRows } = onClipboardPasteEnd.mock.calls[0][0];
        expect(Array.from(newRows.keys())).to.deep.equal([3]);
        expect(Array.from(createdRows.keys())).to.deep.equal(['new-0', 'new-1']);
        expect(createdRows.get('new-0')).to.deep.equal({
          id: 'new-0',
          currencyPair: 'B',
          price1M: '2',
        });
      });

      it('should not add rows when the pasted data fits in the grid', async () => {
        const createRows = vi.fn(createNewRows);
        const { user } = render(<Test clipboardPasteOptions={{ createRows }} />);

        await pasteIntoCell(user, getCell(1, 1), clipboardData);

        await waitFor(() => {
          expect(getCell(3, 1)).to.have.text('C');
        });
        expect(createRows.mock.calls).to.have.length(0);
        expect(apiRef.current!.getRowsCount()).to.equal(4);
      });

      it('should not add rows when the paste targets a cell range', async () => {
        const createRows = vi.fn(createNewRows);
        const { user } = render(<Test clipboardPasteOptions={{ createRows }} />);

        const cell = getCell(2, 1);
        await act(() => cell.focus());
        await user.click(cell);
        fireEvent.keyDown(cell, { key: 'Shift' });
        fireEvent.click(getCell(3, 2), { shiftKey: true });
        paste(cell, clipboardData);

        await waitFor(() => {
          expect(getCell(3, 1)).to.have.text('B');
        });
        expect(createRows.mock.calls).to.have.length(0);
        expect(apiRef.current!.getRowsCount()).to.equal(4);
      });

      it('should paste only into the rows that `createRows()` returns', async () => {
        const { user } = render(
          <Test clipboardPasteOptions={{ createRows: () => [{ id: 'new-0' }] }} />,
        );

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(getColumnValues(1).slice(3)).to.deep.equal(['A', 'B']);
        });
        expect(apiRef.current!.getRowsCount()).to.equal(5);
      });

      it('should paste into the existing rows when `createRows()` rejects', async () => {
        const { user } = render(
          <Test
            clipboardPasteOptions={{
              createRows: () => Promise.reject(new Error('No rows')),
            }}
          />,
        );

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(getCell(3, 1)).to.have.text('A');
        });
        expect(apiRef.current!.getRowsCount()).to.equal(4);
      });

      it('should wait for an async `createRows()`', async () => {
        const { user } = render(
          <Test
            clipboardPasteOptions={{
              createRows: async (params) => {
                await sleep(10);
                return createNewRows(params);
              },
            }}
          />,
        );

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(getColumnValues(1).slice(3)).to.deep.equal(['A', 'B', 'C']);
        });
      });

      it('should call `processRowUpdate()` with the created row and use the row it returns', async () => {
        const processRowUpdate = vi.fn<NonNullable<DataGridPremiumProps['processRowUpdate']>>(
          (newRow, oldRow) => {
            if (newRow.currencyPair === 'C') {
              throw new Error('Rejected');
            }
            // The server gives the final id to the new rows
            return oldRow.isNew ? { ...newRow, id: `server-${newRow.id}`, isNew: false } : newRow;
          },
        );
        const { user } = render(
          <Test
            processRowUpdate={processRowUpdate}
            onProcessRowUpdateError={() => {}}
            clipboardPasteOptions={{
              createRows: ({ count }) =>
                Array.from({ length: count }, (_, index) => ({ id: `new-${index}`, isNew: true })),
            }}
          />,
        );

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(getColumnValues(1).slice(3)).to.deep.equal(['A', 'B']);
        });
        expect(processRowUpdate.mock.calls).to.have.length(3);
        const createdRowCall = processRowUpdate.mock.calls.find(([, oldRow]) => oldRow.isNew)!;
        expect(createdRowCall[1]).to.deep.equal({ id: 'new-0', isNew: true });
        expect(createdRowCall[2]).to.deep.equal({ rowId: 'new-0' });
        expect(apiRef.current!.getRow('server-new-0')).to.deep.equal({
          id: 'server-new-0',
          isNew: false,
          currencyPair: 'B',
          price1M: '2',
        });
        expect(apiRef.current!.getRow('new-1')).to.equal(null);
      });

      it('should respect `isCellEditable` for the created rows', async () => {
        const { user } = render(
          <Test
            isCellEditable={(params) => params.field !== 'price1M' || !params.row.isNew}
            clipboardPasteOptions={{
              createRows: ({ count }) =>
                Array.from({ length: count }, (_, index) => ({ id: `new-${index}`, isNew: true })),
            }}
          />,
        );

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(getColumnValues(1).slice(3)).to.deep.equal(['A', 'B', 'C']);
        });
        expect(getCell(3, 2)).to.have.text('1');
        expect(apiRef.current!.getRow('new-0').price1M).to.equal(undefined);
      });

      it('should keep the values of the created rows when the grid is sorted', async () => {
        const { user } = render(
          <Test
            clipboardPasteOptions={{ createRows: createNewRows }}
            initialState={{ sorting: { sortModel: [{ field: 'currencyPair', sort: 'desc' }] } }}
          />,
        );
        const lastRowId = apiRef.current!.getRowIdFromRowIndex(3);

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(apiRef.current!.getRowsCount()).to.equal(6);
        });
        expect(apiRef.current!.getRow(lastRowId).currencyPair).to.equal('A');
        expect(apiRef.current!.getRow('new-0').currencyPair).to.equal('B');
        expect(apiRef.current!.getRow('new-1').currencyPair).to.equal('C');
      });

      it('should keep the created rows when the filters hide them', async () => {
        const { user } = render(
          <Test
            clipboardPasteOptions={{ createRows: createNewRows }}
            initialState={{
              filter: {
                filterModel: {
                  items: [{ field: 'price1M', operator: 'doesNotEqual', value: '2' }],
                },
              },
            }}
          />,
        );

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(apiRef.current!.getRowsCount()).to.equal(6);
        });
        expect(apiRef.current!.getRow('new-0')).to.deep.equal({
          id: 'new-0',
          currencyPair: 'B',
          price1M: '2',
        });
        expect(getColumnValues(1).slice(3)).to.deep.equal(['A', 'C']);
      });

      it('should add rows only from the last page', async () => {
        const createRows = vi.fn(createNewRows);
        const { user } = render(
          <Test
            clipboardPasteOptions={{ createRows }}
            pagination
            pageSizeOptions={[2]}
            initialState={{ pagination: { paginationModel: { page: 0, pageSize: 2 } } }}
          />,
        );

        // The paste stops at the end of the page, as the next page has rows
        await pasteIntoCell(user, getCellByRowId(1, 'currencyPair'), clipboardData);
        await waitFor(() => {
          expect(apiRef.current!.getRow(1).currencyPair).to.equal('A');
        });
        expect(createRows.mock.calls).to.have.length(0);
        expect(apiRef.current!.getRow(2).currencyPair).not.to.equal('B');

        await act(() => apiRef.current!.setPage(1));

        await pasteIntoCell(user, getCellByRowId(3, 'currencyPair'), clipboardData);
        await waitFor(() => {
          expect(apiRef.current!.getRowsCount()).to.equal(6);
        });
        expect(createRows.mock.calls).to.have.length(1);
        expect(apiRef.current!.getRow(3).currencyPair).to.equal('A');
        expect(apiRef.current!.getRow('new-0').currencyPair).to.equal('B');
        expect(apiRef.current!.getRow('new-1').currencyPair).to.equal('C');
      });

      it('should not add rows twice when a paste starts before the previous paste ends', async () => {
        const { user } = render(
          <Test
            processRowUpdate={async (newRow) => {
              await sleep(100);
              return newRow;
            }}
            clipboardPasteOptions={{
              createRows: ({ count }) =>
                Array.from({ length: count }, () => ({ id: `new-${Math.random()}` })),
            }}
          />,
        );

        const cell = getCell(3, 1);
        await pasteIntoCell(user, cell, clipboardData);
        paste(cell, clipboardData);
        await act(() => sleep(500));

        // The second paste overwrites the rows that the first paste added
        expect(getColumnValues(1).slice(3)).to.deep.equal(['A', 'B', 'C']);
        expect(apiRef.current!.getRowsCount()).to.equal(6);
      });

      it('should paste into the cell that had the focus when the paste started', async () => {
        const { user } = render(
          <Test
            clipboardPasteOptions={{
              createRows: async (params) => {
                await sleep(100);
                return createNewRows(params);
              },
            }}
          />,
        );
        const originalValues = getColumnValues(1);

        await pasteIntoCell(user, getCell(3, 1), clipboardData);
        // Move the focus while `createRows()` runs
        await user.click(getCell(0, 1));
        await act(() => sleep(300));

        expect(getColumnValues(1)).to.deep.equal([...originalValues.slice(0, 3), 'A', 'B', 'C']);
      });

      it('should not add the rows that `processRowUpdate()` deletes', async () => {
        const onClipboardPasteEnd = vi.fn();
        const { user } = render(
          <Test
            processRowUpdate={(newRow, oldRow) =>
              oldRow.isNew ? { ...newRow, _action: 'delete' } : newRow
            }
            onClipboardPasteEnd={onClipboardPasteEnd}
            clipboardPasteOptions={{
              createRows: ({ count }) =>
                Array.from({ length: count }, (_, index) => ({ id: `new-${index}`, isNew: true })),
            }}
          />,
        );

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(onClipboardPasteEnd.mock.calls).to.have.length(1);
        });
        expect(onClipboardPasteEnd.mock.calls[0][0].createdRows.size).to.equal(0);
        expect(apiRef.current!.getRowsCount()).to.equal(4);
        expect(getCell(3, 1)).to.have.text('A');
      });

      it('should fire `clipboardPasteEnd` after the rows are in the state when `throttleRowsMs` is set', async () => {
        const rowsInStateOnPasteEnd: unknown[] = [];
        const { user } = render(
          <Test
            throttleRowsMs={100}
            onClipboardPasteEnd={() => {
              rowsInStateOnPasteEnd.push(
                apiRef.current!.getRow(3)?.currencyPair,
                apiRef.current!.getRow('new-1')?.currencyPair,
              );
            }}
            clipboardPasteOptions={{ createRows: createNewRows }}
          />,
        );

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(rowsInStateOnPasteEnd).to.deep.equal(['A', 'C']);
        });
      });

      describe('when live updates arrive during a throttled paste', () => {
        clock.withFakeTimers();

        it.each(['throttle timeout', 'rows prop change'] as const)(
          'should report surviving created rows when a %s ends the batch',
          async (flush) => {
            const onClipboardPasteEnd = vi.fn();
            const { setProps } = render(
              <Test
                throttleRowsMs={100}
                clipboardPasteOptions={{ createRows: createNewRows }}
                onClipboardPasteEnd={onClipboardPasteEnd}
              />,
            );
            const cell = getCell(3, 1);
            await act(() => cell.focus());
            fireEvent.click(cell);
            paste(cell, clipboardData);
            await clock.tickAsync(0);
            expect(onClipboardPasteEnd.mock.calls).to.have.length(0);

            act(() =>
              apiRef.current!.updateRows([
                { id: 'new-0', _action: 'delete' },
                { id: 'new-1', currencyPair: 'UPDATED' },
              ]),
            );
            if (flush === 'rows prop change') {
              await act(() => setProps({ rows: getBasicGridData(4, 3).rows }));
            } else {
              await clock.tickAsync(100);
            }

            expect(onClipboardPasteEnd.mock.calls).to.have.length(1);
            const { createdRows } = onClipboardPasteEnd.mock.calls[0][0];
            expect(Array.from(createdRows.values())).to.deep.equal([
              { id: 'new-1', currencyPair: 'UPDATED', price1M: '3' },
            ]);
          },
        );
      });

      it('should keep the class of the rows that `createRows()` returns', async () => {
        class Product {
          id: string;

          currencyPair?: string;

          constructor(id: string) {
            this.id = id;
          }

          get label() {
            return `Product ${this.currencyPair}`;
          }
        }

        const { user } = render(
          <Test
            clipboardPasteOptions={{
              createRows: ({ count }) =>
                Array.from({ length: count }, (_, index) => new Product(`new-${index}`)),
            }}
          />,
        );

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(apiRef.current!.getRowsCount()).to.equal(6);
        });
        const row = apiRef.current!.getRow('new-0');
        expect(row).to.be.instanceOf(Product);
        expect(row.label).to.equal('Product B');
      });

      it('should show the updated rows before the slowest `processRowUpdate()` resolves', async () => {
        const { user } = render(
          <Test
            processRowUpdate={async (newRow) => {
              await sleep(newRow.id === 2 ? 400 : 10);
              return newRow;
            }}
          />,
        );

        await pasteIntoCell(user, getCell(1, 1), ['A', 'B'].join('\n'));
        await act(() => sleep(150));
        expect(getCell(1, 1)).to.have.text('A');
        expect(getCell(2, 1)).not.to.have.text('B');

        await act(() => sleep(400));
        expect(getCell(2, 1)).to.have.text('B');
      });

      it('should apply the other rows when one row of the paste fails', async () => {
        const onClipboardPasteEnd = vi.fn();
        const { user } = render(
          <Test
            // `undefined` is not a valid row
            processRowUpdate={(newRow) => (newRow.id === 'new-0' ? undefined! : newRow)}
            onClipboardPasteEnd={onClipboardPasteEnd}
            clipboardPasteOptions={{ createRows: createNewRows }}
          />,
        );

        await expect(async () => {
          await pasteIntoCell(user, getCell(3, 1), clipboardData);
          await waitFor(() => {
            expect(onClipboardPasteEnd.mock.calls).to.have.length(1);
          });
        }).toErrorDev('MUI X: The paste skipped the row with id "new-0"');

        expect(getCell(3, 1)).to.have.text('A');
        expect(apiRef.current!.getRow('new-0')).to.equal(null);
        expect(apiRef.current!.getRow('new-1').currencyPair).to.equal('C');
      });

      it('should keep the pasted data of each row when `createRows()` returns a row with a used id', async () => {
        const { user } = render(
          <Test
            clipboardPasteOptions={{
              // The id `0` is used by another row
              createRows: () => [{ id: 0 }, { id: 'new-1' }],
            }}
          />,
        );

        await expect(async () => {
          await pasteIntoCell(user, getCell(3, 1), clipboardData);
          await waitFor(() => {
            expect(apiRef.current!.getRowsCount()).to.equal(5);
          });
        }).toWarnDev('MUI X: The row with id "0" returned by `clipboardPasteOptions.createRows()`');

        // `B` was for the ignored row, so `new-1` gets `C`
        expect(apiRef.current!.getRow('new-1').currencyPair).to.equal('C');
      });

      it('should add rows on the next paste when `createRows()` returns a row without an id', async () => {
        const createRows = vi
          .fn(createNewRows)
          .mockImplementationOnce(() => [{} as { id: string }, { id: 'new-1' }])
          .mockImplementationOnce(({ count }) =>
            Array.from({ length: count }, (_, index) => ({ id: `next-${index}` })),
          );
        const { user } = render(<Test clipboardPasteOptions={{ createRows }} />);

        await expect(async () => {
          await pasteIntoCell(user, getCell(3, 1), clipboardData);
          await waitFor(() => {
            expect(apiRef.current!.getRowsCount()).to.equal(5);
          });
        }).toWarnDev(
          'MUI X: The row with id "undefined" returned by `clipboardPasteOptions.createRows()` was ignored, because its id is missing or not unique.',
        );
        expect(apiRef.current!.getRow('new-1').currencyPair).to.equal('C');

        // The id-less row of the first paste must not block the rows of the next paste
        await pasteIntoCell(user, getCellByRowId('new-1', 'currencyPair'), clipboardData);

        await waitFor(() => {
          expect(apiRef.current!.getRowsCount()).to.equal(7);
        });
        expect(createRows.mock.calls).to.have.length(2);
      });

      it('should not keep the fields of a class row that `processRowUpdate()` removed', async () => {
        class Product {
          id: string;

          isNew = true;

          currencyPair?: string;

          constructor(id: string) {
            this.id = id;
          }
        }

        const { user } = render(
          <Test
            processRowUpdate={(newRow) => {
              const { isNew, ...row } = newRow;
              return row;
            }}
            clipboardPasteOptions={{
              createRows: ({ count }) =>
                Array.from({ length: count }, (_, index) => new Product(`new-${index}`)),
            }}
          />,
        );

        await pasteIntoCell(user, getCell(3, 1), clipboardData);

        await waitFor(() => {
          expect(apiRef.current!.getRowsCount()).to.equal(6);
        });
        const row = apiRef.current!.getRow('new-0');
        expect(row).to.be.instanceOf(Product);
        expect(Object.keys(row)).not.to.include('isNew');
      });

      it('should not add rows with row grouping', async () => {
        const createRows = vi.fn(createNewRows);
        const { user } = render(
          <Test
            clipboardPasteOptions={{ createRows }}
            initialState={{ rowGrouping: { model: ['price1M'] } }}
            defaultGroupingExpansionDepth={-1}
          />,
        );

        const lastRowId = apiRef.current!.getSortedRowIds().at(-1)!;
        await expect(async () => {
          await pasteIntoCell(user, getCellByRowId(lastRowId, 'currencyPair'), clipboardData);
          await waitFor(() => {
            expect(apiRef.current!.getRow(lastRowId).currencyPair).to.equal('A');
          });
        }).toWarnDev(
          'MUI X: The paste did not add rows, because `clipboardPasteOptions.createRows()` is not supported with tree data or row grouping.',
        );
        expect(createRows.mock.calls).to.have.length(0);
      });
    });
  });
});
