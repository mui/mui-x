import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import { createRenderer, act } from '@mui/internal-test-utils';
import { getCell, microtasks } from 'test/utils/helperFn';
import { describe, it, expect, vi } from 'vitest';
import { isJSDOM } from 'test/utils/skipIf';
import { DataGridPremium, useGridApiRef } from '@mui/x-data-grid-premium';
import type {
  DataGridPremiumProps,
  GridApi,
  GridConditionalFormattingHighlightRule,
  GridConditionalFormattingModel,
} from '@mui/x-data-grid-premium';
import { formulaFeature } from '@mui/x-data-grid-premium/formula';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { unwrapPrivateAPI } from '@mui/x-data-grid/internals';
import type { GridPrivateApiPremium } from '../models/gridApiPremium';

const rows = [
  { id: 0, item: 'Apple', price: 2, quantity: 3 },
  { id: 1, item: 'Banana', price: 10, quantity: 5 },
  { id: 2, item: 'Cherry', price: 30, quantity: 4 },
];

const columns = [
  { field: 'item' },
  { field: 'price', type: 'number' as const },
  { field: 'quantity', type: 'number' as const },
];

const expensive: GridConditionalFormattingHighlightRule[] = [
  {
    type: 'highlight',
    fields: ['price'],
    condition: { type: 'cell', operator: 'greaterThan', value: 5 },
    style: { color: '#ff0000', fontWeight: 'bold' },
  },
];

/**
 * The indexes of the rules that match the cell.
 */
const getRuleIndexes = (row: number, column: number) =>
  Array.from(getCell(row, column).classList)
    .map((className) => /^MuiDataGrid-conditionalFormatting-\d+-(\d+)$/.exec(className)?.[1])
    .filter((index) => index !== undefined)
    .map(Number);

describe('<DataGridPremium /> - Conditional formatting', () => {
  const { render } = createRenderer();

  let apiRef: RefObject<GridApi | null>;

  function Test(props: Partial<DataGridPremiumProps>) {
    apiRef = useGridApiRef();
    return (
      <div style={{ width: 400, height: 300 }}>
        <DataGridPremium
          apiRef={apiRef}
          rows={rows}
          columns={columns}
          autoHeight={isJSDOM}
          disableVirtualization
          {...props}
        />
      </div>
    );
  }

  it('applies the rules to the matching cells of their columns', () => {
    render(
      <Test
        conditionalFormatting={[
          ...expensive,
          {
            type: 'highlight',
            fields: ['item', 'quantity'],
            condition: { type: 'text', operator: 'contains', value: 'an' },
            style: { backgroundColor: '#00ff00' },
          },
        ]}
      />,
    );

    expect(getRuleIndexes(0, 1)).to.deep.equal([]);
    expect(getRuleIndexes(1, 1)).to.deep.equal([0]);
    expect(getRuleIndexes(2, 1)).to.deep.equal([0]);
    expect(getRuleIndexes(1, 0)).to.deep.equal([1]);
    expect(getRuleIndexes(0, 0)).to.deep.equal([]);
    expect(getRuleIndexes(1, 2)).to.deep.equal([]);
  });

  it.skipIf(isJSDOM)('styles the matching cells', () => {
    render(<Test conditionalFormatting={expensive} />);

    expect(getComputedStyle(getCell(1, 1)).color).to.equal('rgb(255, 0, 0)');
    expect(getComputedStyle(getCell(1, 1)).fontWeight).to.equal('700');
    expect(getComputedStyle(getCell(0, 1)).color).not.to.equal('rgb(255, 0, 0)');
  });

  it('updates the cells when a value or the rules change', () => {
    const onConditionalFormattingChange = vi.fn();
    render(
      <Test
        initialState={{ conditionalFormatting: { model: expensive } }}
        onConditionalFormattingChange={onConditionalFormattingChange}
      />,
    );

    act(() => apiRef.current?.updateRows([{ id: 0, price: 6 }]));
    expect(getRuleIndexes(0, 1)).to.deep.equal([0]);

    const cheap: GridConditionalFormattingModel = [
      { ...expensive[0], condition: { type: 'cell', operator: 'lessThanOrEqual', value: 10 } },
    ];
    act(() => apiRef.current?.setConditionalFormatting(cheap));
    expect(onConditionalFormattingChange.mock.calls[0][0]).to.equal(cheap);
    expect(getRuleIndexes(0, 1)).to.deep.equal([0]);
    expect(getRuleIndexes(2, 1)).to.deep.equal([]);
  });

  it('keeps date rules working through a JSON round trip of the state', () => {
    render(
      <Test
        rows={[{ id: 0, day: new Date(2023, 5, 1) }]}
        columns={[{ field: 'day', type: 'date' }]}
        initialState={{
          conditionalFormatting: {
            model: [
              {
                type: 'highlight',
                fields: ['day'],
                condition: { type: 'cell', operator: 'lessThan', value: new Date(2024, 0, 1) },
                style: { color: '#000000' },
              },
            ],
          },
        }}
      />,
    );
    expect(getRuleIndexes(0, 0)).to.deep.equal([0]);

    const saved = JSON.parse(JSON.stringify(apiRef.current?.exportState()));
    act(() => apiRef.current?.setConditionalFormatting([]));
    expect(getRuleIndexes(0, 0)).to.deep.equal([]);
    act(() => apiRef.current?.restoreState(saved));
    expect(getRuleIndexes(0, 0)).to.deep.equal([0]);
  });

  it('ignores a restored model that is not an array', async () => {
    render(<Test />);
    act(() => apiRef.current?.restoreState({ conditionalFormatting: { model: {} as any } }));
    expect(getRuleIndexes(1, 1)).to.deep.equal([]);
    expect(await act(() => apiRef.current?.getDataAsExcel())).not.to.equal(null);
  });

  it('formats the parent rows of tree data', () => {
    render(
      <Test
        treeData
        getTreeDataPath={(row) => row.path}
        rows={[
          { id: 0, path: ['a'], price: 50 },
          { id: 1, path: ['a', 'b'], price: 60 },
        ]}
        columns={[{ field: 'price', type: 'number' }]}
        defaultGroupingExpansionDepth={-1}
        conditionalFormatting={expensive}
      />,
    );
    const getPriceCell = (id: number) =>
      document.querySelector(`[data-id="${id}"] [data-field="price"]`)!;

    expect(getPriceCell(0).className).to.match(/MuiDataGrid-conditionalFormatting-\d+-0/);
    expect(getPriceCell(1).className).to.match(/MuiDataGrid-conditionalFormatting-\d+-0/);
  });

  it('follows the aggregated value of a tree data parent', async () => {
    render(
      <Test
        treeData
        getTreeDataPath={(row) => row.path}
        rows={[
          { id: 0, path: ['a'] },
          { id: 1, path: ['a', 'b'], price: 60 },
          { id: 2, path: ['a', 'c'], price: 30 },
        ]}
        columns={[{ field: 'price', type: 'number' }]}
        aggregationModel={{ price: 'sum' }}
        defaultGroupingExpansionDepth={-1}
        conditionalFormatting={[
          { ...expensive[0], condition: { type: 'cell', operator: 'greaterThan', value: 100 } },
        ]}
      />,
    );
    const getParentClassName = () =>
      document.querySelector('[data-id="0"] [data-field="price"]')?.className ?? '';
    expect(getParentClassName()).not.to.match(/MuiDataGrid-conditionalFormatting/);

    await act(async () => apiRef.current?.updateRows([{ id: 1, price: 80 }]));
    expect(getParentClassName()).to.match(/MuiDataGrid-conditionalFormatting-\d+-0/);
  });

  it('adds the class names of the rules to the matching cells', () => {
    render(
      <Test
        conditionalFormatting={[
          {
            type: 'highlight',
            fields: ['price'],
            condition: { type: 'cell', operator: 'greaterThan', value: 5 },
            className: 'low-stock  warn a{b}',
          },
        ]}
      />,
    );

    expect(getCell(1, 1).classList.contains('low-stock')).to.equal(true);
    expect(getCell(1, 1).classList.contains('warn')).to.equal(true);
    expect(getCell(1, 1).className).not.to.include('a{b}');
    expect(getCell(0, 1).classList.contains('low-stock')).to.equal(false);
  });

  it('exports and restores the rules with the state', () => {
    render(<Test />);
    expect(
      apiRef.current?.exportState({ exportOnlyDirtyModels: true }).conditionalFormatting,
    ).to.equal(undefined);

    act(() => apiRef.current?.restoreState({ conditionalFormatting: { model: expensive } }));
    expect(getRuleIndexes(1, 1)).to.deep.equal([0]);
    expect(apiRef.current?.exportState().conditionalFormatting).to.deep.equal({ model: expensive });
  });

  it('formats pinned rows, but not group and aggregation rows', async () => {
    render(
      <Test
        conditionalFormatting={expensive}
        pinnedRows={{ top: [{ id: 'pinned', item: 'Pinned', price: 9, quantity: 1 }] }}
        rowGroupingModel={['item']}
        aggregationModel={{ price: 'sum' }}
        defaultGroupingExpansionDepth={-1}
      />,
    );
    await microtasks();
    const getPriceCell = (id: string) =>
      document.querySelector(`[data-id="${id}"] [data-field="price"]`)!;

    expect(getPriceCell('pinned').className).to.match(/MuiDataGrid-conditionalFormatting-\d+-0/);
    expect(getPriceCell('auto-generated-row-item/Banana').className).not.to.match(
      /MuiDataGrid-conditionalFormatting/,
    );
    expect(getPriceCell('1').className).to.match(/MuiDataGrid-conditionalFormatting-\d+-0/);
    expect(getPriceCell('auto-generated-group-footer-root').className).not.to.match(
      /MuiDataGrid-conditionalFormatting/,
    );
  });

  it('matches the text the export writes for single select columns', () => {
    render(
      <Test
        rows={[{ id: 0, status: 'd' }]}
        columns={[
          {
            field: 'status',
            type: 'singleSelect',
            valueOptions: [{ value: 'd', label: 'Discontinued' }],
          },
        ]}
        conditionalFormatting={[
          {
            type: 'highlight',
            fields: ['status'],
            condition: { type: 'text', operator: 'contains', value: 'disc' },
            style: { color: '#000000' },
          },
        ]}
      />,
    );

    expect(getRuleIndexes(0, 0)).to.deep.equal([0]);
  });

  it('updates the cells when the columns or the controlled rules change', () => {
    const { setProps } = render(<Test conditionalFormatting={expensive} />);
    expect(getRuleIndexes(0, 1)).to.deep.equal([]);

    setProps({
      columns: [
        columns[0],
        { ...columns[1], valueGetter: (value: number) => value * 10 },
        columns[2],
      ],
    });
    expect(getRuleIndexes(0, 1)).to.deep.equal([0]);

    setProps({
      conditionalFormatting: [
        { ...expensive[0], condition: { type: 'cell', operator: 'greaterThan', value: 1000 } },
      ],
    });
    expect(getRuleIndexes(0, 1)).to.deep.equal([]);
  });

  it.skipIf(isJSDOM)('gives background-only rules a readable text color in dark mode', () => {
    render(
      <ThemeProvider theme={createTheme({ palette: { mode: 'dark' } })}>
        <Test
          conditionalFormatting={[
            { ...expensive[0], style: { backgroundColor: '#c8e6c9' } },
            {
              type: 'highlight',
              fields: ['price'],
              condition: { type: 'cell', operator: 'greaterThan', value: 20 },
              style: { color: '#ff0000' },
            },
          ]}
        />
      </ThemeProvider>,
    );

    expect(getComputedStyle(getCell(1, 1)).color).to.equal('rgb(0, 0, 0)');
    // A lower-priority rule that sets a text color still wins over the automatic one.
    expect(getComputedStyle(getCell(2, 1)).color).to.equal('rgb(255, 0, 0)');
  });

  it.skipIf(isJSDOM)('keeps the selection background of selected rows', () => {
    render(
      <Test
        conditionalFormatting={[{ ...expensive[0], style: { backgroundColor: '#ff0000' } }]}
        rowSelectionModel={{ type: 'include', ids: new Set([1]) }}
      />,
    );

    expect(getComputedStyle(getCell(1, 1)).backgroundColor).not.to.equal('rgb(255, 0, 0)');
    expect(getComputedStyle(getCell(2, 1)).backgroundColor).to.equal('rgb(255, 0, 0)');
  });

  describe('formula conditions', () => {
    const formulaRule: GridConditionalFormattingHighlightRule[] = [
      {
        type: 'highlight',
        fields: ['item', 'price'],
        condition: { type: 'formula', formula: '=price * quantity > 40' },
        style: { backgroundColor: '#ffff00' },
      },
    ];

    it('applies the rule to the rows where the formula is true', () => {
      render(
        <Test
          featureDependencies={{ formula: formulaFeature }}
          conditionalFormatting={formulaRule}
        />,
      );

      expect(getRuleIndexes(0, 0)).to.deep.equal([]);
      expect(getRuleIndexes(1, 0)).to.deep.equal([0]);
      expect(getRuleIndexes(2, 1)).to.deep.equal([0]);
      expect(getRuleIndexes(2, 2)).to.deep.equal([]);
    });

    it('reads computed columns', () => {
      render(
        <Test
          featureDependencies={{ formula: formulaFeature }}
          computedColumns={[
            { field: 'total', headerName: 'Total', formula: '=price * quantity', type: 'number' },
          ]}
          conditionalFormatting={[
            {
              type: 'highlight',
              fields: ['total'],
              condition: { type: 'cell', operator: 'greaterThan', value: 40 },
              style: { color: '#000000' },
            },
            { ...formulaRule[0], condition: { type: 'formula', formula: '=total < 10' } },
          ]}
        />,
      );

      expect(getRuleIndexes(0, 0)).to.deep.equal([1]);
      expect(getRuleIndexes(1, 3)).to.deep.equal([0]);
      expect(getRuleIndexes(0, 3)).to.deep.equal([]);
    });

    it('does not match formulas that reference other rows', () => {
      render(
        <Test
          featureDependencies={{ formula: formulaFeature }}
          conditionalFormatting={[
            {
              ...formulaRule[0],
              condition: { type: 'formula', formula: '=SUM(COLUMN_VALUES("price")) > 0' },
            },
          ]}
        />,
      );

      expect(getRuleIndexes(0, 0)).to.deep.equal([]);
    });

    it('has no effect with disableFormulas', () => {
      render(
        <Test
          featureDependencies={{ formula: formulaFeature }}
          disableFormulas
          conditionalFormatting={formulaRule}
        />,
      );

      expect(getRuleIndexes(1, 0)).to.deep.equal([]);
    });

    it('warns without the formula feature', () => {
      expect(() => {
        render(<Test conditionalFormatting={formulaRule} />);
      }).toWarnDev(['MUI X Data Grid: Conditional formatting rules with a `formula` condition']);
      expect(getRuleIndexes(1, 0)).to.deep.equal([]);
    });
  });

  describe('Excel export', () => {
    it('starts the formats below the column group headers and covers pinned rows', async () => {
      render(
        <Test
          conditionalFormatting={expensive}
          pinnedRows={{ top: [{ id: 'pinned', item: 'Pinned', price: 9, quantity: 1 }] }}
          columnGroupingModel={[{ groupId: 'Prices', children: [{ field: 'price' }] }]}
        />,
      );

      const workbook = await act(() =>
        apiRef.current?.getDataAsExcel({ includeColumnGroupsHeaders: true }),
      );
      const worksheet = workbook!.worksheets[0] as unknown as {
        conditionalFormattings: { ref: string }[];
        getCell: (address: string) => { value: unknown };
      };
      const [{ ref }] = worksheet.conditionalFormattings;
      expect(ref).to.equal('B3:B6');
      expect(worksheet.getCell('B3').value).to.equal(9);
    });

    it('sends the web worker the same conditional formats as the main thread export', async () => {
      render(
        <Test
          conditionalFormatting={expensive}
          pinnedRows={{ top: [{ id: 'pinned', item: 'Pinned', price: 9, quantity: 1 }] }}
          columnGroupingModel={[{ groupId: 'Prices', children: [{ field: 'price' }] }]}
        />,
      );
      const workerMock = { postMessage: vi.fn() };

      await act(() =>
        apiRef.current?.exportDataAsExcel({
          includeColumnGroupsHeaders: true,
          worker: () => workerMock as any,
        }),
      );
      const workbook = await act(() =>
        apiRef.current?.getDataAsExcel({ includeColumnGroupsHeaders: true }),
      );
      const worksheet = workbook?.worksheets[0] as unknown as {
        conditionalFormattings: unknown[];
      };

      const sent = workerMock.postMessage.mock.lastCall?.[0].conditionalFormatting;
      expect(sent).to.have.length(1);
      expect(sent).to.deep.equal(worksheet.conditionalFormattings);
    });

    it('exports FORMATTED() conditions only where Excel reads the formatted text', async () => {
      render(
        <Test
          featureDependencies={{ formula: formulaFeature }}
          rows={[{ id: 0, status: 'd', price: 1650 }]}
          columns={[
            {
              field: 'status',
              type: 'singleSelect',
              valueOptions: [{ value: 'd', label: 'Discontinued' }],
            },
            { field: 'price', type: 'number' },
          ]}
          conditionalFormatting={[
            {
              type: 'highlight',
              fields: ['status'],
              condition: { type: 'formula', formula: '=FORMATTED(status) = "Discontinued"' },
              style: { color: '#000000' },
            },
            {
              type: 'highlight',
              fields: ['price'],
              condition: { type: 'formula', formula: '=FORMATTED(price) = "1,650"' },
              style: { color: '#000000' },
            },
          ]}
        />,
      );
      expect(getRuleIndexes(0, 0)).to.deep.equal([0]);

      const workbook = await act(() => apiRef.current?.getDataAsExcel());
      const worksheet = workbook?.worksheets[0] as unknown as {
        conditionalFormattings: { ref: string; rules: { formulae: string[] }[] }[];
      };
      expect(
        worksheet.conditionalFormattings.map(({ ref, rules: [rule] }) => [ref, rule.formulae[0]]),
      ).to.deep.equal([['A2:A2', 'A2="Discontinued"']]);
    });

    it('does not export class names', async () => {
      render(
        <Test
          conditionalFormatting={[
            {
              type: 'highlight',
              fields: ['price'],
              condition: { type: 'cell', operator: 'greaterThan', value: 5 },
              className: 'low-stock',
            },
            {
              type: 'highlight',
              fields: ['price'],
              condition: { type: 'cell', operator: 'greaterThan', value: 20 },
              className: 'high',
              style: { color: '#ff0000' },
            },
          ]}
        />,
      );

      const workbook = await act(() => apiRef.current?.getDataAsExcel());
      const worksheet = workbook?.worksheets[0] as unknown as {
        conditionalFormattings: { rules: { priority: number }[] }[];
      };
      expect(
        worksheet.conditionalFormattings.map(({ rules: [rule] }) => rule.priority),
      ).to.deep.equal([2]);
    });

    it('exports the rules as conditional formats', async () => {
      render(
        <Test
          featureDependencies={{ formula: formulaFeature }}
          conditionalFormatting={[
            ...expensive,
            {
              type: 'highlight',
              fields: ['item'],
              condition: { type: 'formula', formula: '=price > quantity' },
              style: { backgroundColor: '#ffff00' },
            },
            {
              type: 'highlight',
              fields: ['item'],
              condition: { type: 'formula', formula: '=WEBSERVICE("https://example.com")' },
              style: { backgroundColor: '#ffff00' },
            },
          ]}
        />,
      );

      const workbook = await act(() => apiRef.current?.getDataAsExcel());
      const worksheet = workbook!.worksheets[0] as unknown as {
        conditionalFormattings: {
          ref: string;
          rules: { formulae: string[]; priority: number }[];
        }[];
      };
      expect(
        worksheet.conditionalFormattings.map(({ ref, rules: [rule] }) => [
          ref,
          rule.formulae[0],
          rule.priority,
        ]),
      ).to.deep.equal([
        ['B2:B4', 'AND(ISNUMBER(B2),B2>5)', 1],
        ['A2:A4', 'B2>C2', 2],
      ]);
    });

    it('skips group and aggregation rows', async () => {
      render(
        <Test
          rows={[
            { id: 0, item: 'a', price: 3, quantity: 1 },
            { id: 1, item: 'a', price: 4, quantity: 1 },
          ]}
          conditionalFormatting={[
            { ...expensive[0], condition: { type: 'cell', operator: 'greaterThan', value: 2 } },
          ]}
          rowGroupingModel={['item']}
          aggregationModel={{ price: 'sum' }}
          defaultGroupingExpansionDepth={-1}
        />,
      );

      const workbook = await act(() => apiRef.current?.getDataAsExcel());
      const worksheet = workbook!.worksheets[0];
      const formattedValues = (
        worksheet as unknown as { conditionalFormattings: { ref: string }[] }
      ).conditionalFormattings.flatMap(({ ref }) => {
        const [, letter, first, last] = /^([A-Z]+)(\d+):[A-Z]+(\d+)$/.exec(ref)!;
        const values = [];
        for (let rowNumber = Number(first); rowNumber <= Number(last); rowNumber += 1) {
          values.push(worksheet.getCell(`${letter}${rowNumber}`).value);
        }
        return values;
      });
      expect(formattedValues).to.deep.equal([3, 4]);
    });
  });

  describe('statistic conditions', () => {
    it('reads all the cells of the rule and follows edits of other rows', () => {
      render(
        <Test
          conditionalFormatting={[
            {
              type: 'highlight',
              fields: ['price', 'quantity'],
              condition: { type: 'rank', operator: 'top', value: 2 },
              style: { color: '#ff0000' },
            },
          ]}
        />,
      );
      expect([getRuleIndexes(1, 1), getRuleIndexes(2, 1), getRuleIndexes(1, 2)]).to.deep.equal([
        [0],
        [0],
        [],
      ]);

      act(() => apiRef.current?.updateRows([{ id: 0, quantity: 50 }]));
      expect([getRuleIndexes(0, 2), getRuleIndexes(1, 1), getRuleIndexes(2, 1)]).to.deep.equal([
        [0],
        [],
        [0],
      ]);
    });

    it('only reads the rows that pass the filter', () => {
      render(
        <Test
          conditionalFormatting={[
            {
              type: 'highlight',
              fields: ['price'],
              condition: { type: 'average', operator: 'above' },
              style: { color: '#ff0000' },
            },
          ]}
        />,
      );
      expect([getRuleIndexes(1, 1), getRuleIndexes(2, 1)]).to.deep.equal([[], [0]]);

      act(() =>
        apiRef.current?.setFilterModel({
          items: [{ field: 'price', operator: '<', value: 20 }],
        }),
      );
      expect([getRuleIndexes(0, 1), getRuleIndexes(1, 1)]).to.deep.equal([[], [0]]);
    });

    it('keeps the statistics when sorting and reads a repeated field once', () => {
      render(
        <Test
          conditionalFormatting={[
            {
              type: 'highlight',
              fields: ['price', 'price'],
              condition: { type: 'duplicate', operator: 'unique' },
              style: { color: '#ff0000' },
            },
          ]}
        />,
      );
      expect([getRuleIndexes(0, 1), getRuleIndexes(1, 1), getRuleIndexes(2, 1)]).to.deep.equal([
        [0],
        [0],
        [0],
      ]);
      const getMatchers = () =>
        unwrapPrivateAPI<GridPrivateApiPremium, GridApi>(apiRef.current!).caches
          .conditionalFormatting.statisticMatchers;
      const matchers = getMatchers();
      act(() => apiRef.current?.sortColumn('price', 'desc'));
      expect(getRuleIndexes(0, 1)).to.deep.equal([0]);
      expect(getMatchers()).to.equal(matchers);
    });

    it('finds duplicates by the text the export writes', () => {
      render(
        <Test
          rows={[
            { id: 0, status: 'a' },
            { id: 1, status: 'b' },
            { id: 2, status: 'c' },
          ]}
          columns={[
            {
              field: 'status',
              type: 'singleSelect',
              valueOptions: [
                { value: 'a', label: 'Open' },
                { value: 'b', label: 'open' },
                { value: 'c', label: 'Closed' },
              ],
            },
          ]}
          conditionalFormatting={[
            {
              type: 'highlight',
              fields: ['status'],
              condition: { type: 'duplicate', operator: 'duplicate' },
              style: { color: '#ff0000' },
            },
          ]}
        />,
      );
      expect([getRuleIndexes(0, 0), getRuleIndexes(1, 0), getRuleIndexes(2, 0)]).to.deep.equal([
        [0],
        [0],
        [],
      ]);
    });

    it('exports expressions that read all the cells of the rule', async () => {
      render(
        <Test
          conditionalFormatting={[
            {
              type: 'highlight',
              fields: ['price', 'quantity'],
              condition: { type: 'rank', operator: 'top', value: 2 },
              style: { color: '#ff0000' },
            },
          ]}
        />,
      );
      const workerMock = { postMessage: vi.fn() };
      await act(() => apiRef.current?.exportDataAsExcel({ worker: () => workerMock as any }));
      const workbook = await act(() => apiRef.current?.getDataAsExcel());
      const worksheet = workbook!.worksheets[0] as unknown as {
        conditionalFormattings: { ref: string; rules: { type: string; formulae: string[] }[] }[];
      };
      const beyond = (cell: string) =>
        `SUMPRODUCT(ISNUMBER($B$2:$B$4)*($B$2:$B$4>${cell}))+SUMPRODUCT(ISNUMBER($C$2:$C$4)*($C$2:$C$4>${cell}))`;
      expect(
        worksheet.conditionalFormattings.map(({ ref, rules: [rule] }) => [
          ref,
          rule.type,
          rule.formulae[0],
        ]),
      ).to.deep.equal([
        ['B2:B4', 'expression', `AND(ISNUMBER(B2),${beyond('B2')}<2)`],
        ['C2:C4', 'expression', `AND(ISNUMBER(C2),${beyond('C2')}<2)`],
      ]);
      expect(workerMock.postMessage.mock.lastCall?.[0].conditionalFormatting).to.deep.equal(
        worksheet.conditionalFormattings,
      );
    });
  });

  describe('scale rules', () => {
    const getSteps = (column: number) =>
      [0, 1, 2].map(
        (row) =>
          Array.from(getCell(row, column).classList)
            .map(
              (className) => /^MuiDataGrid-conditionalFormatting-\d+-0-(\d+)$/.exec(className)?.[1],
            )
            .find((step) => step !== undefined) ?? null,
      );

    it('gives each cell the step of its value and follows edits of other rows', () => {
      render(
        <Test conditionalFormatting={[{ type: 'dataBar', fields: ['price'], color: '#638ec6' }]} />,
      );
      expect(getSteps(1)).to.deep.equal(['0', '29', '100']);
      expect(getSteps(0)).to.deep.equal([null, null, null]);

      act(() => apiRef.current?.updateRows([{ id: 2, price: 18 }]));
      expect(getSteps(1)).to.deep.equal(['0', '50', '100']);
    });

    it('scales over all the fields of the rule', () => {
      render(
        <Test
          conditionalFormatting={[
            { type: 'iconSet', fields: ['price', 'quantity'], iconSet: '3Arrows' },
          ]}
        />,
      );
      // From 2 to 30: the middle icon from 11.24, the top one from 20.76.
      expect(getSteps(1)).to.deep.equal(['0', '0', '2']);
      expect(getSteps(2)).to.deep.equal(['0', '0', '0']);
    });

    it('exports native rules over the whole range', async () => {
      render(
        <Test
          conditionalFormatting={[
            { type: 'colorScale', fields: ['price', 'quantity'], colors: ['#ff0000', '#00ff00'] },
          ]}
        />,
      );
      const workerMock = { postMessage: vi.fn() };
      await act(() => apiRef.current?.exportDataAsExcel({ worker: () => workerMock as any }));
      const workbook = await act(() => apiRef.current?.getDataAsExcel());
      const worksheet = workbook!.worksheets[0] as unknown as {
        conditionalFormattings: { ref: string; rules: { type: string }[] }[];
      };
      expect(
        worksheet.conditionalFormattings.map(({ ref, rules: [rule] }) => [ref, rule.type]),
      ).to.deep.equal([['B2:B4 C2:C4', 'colorScale']]);
      expect(workerMock.postMessage.mock.lastCall?.[0].conditionalFormatting).to.deep.equal(
        worksheet.conditionalFormattings,
      );
    });
  });

  it('follows the day of date period conditions', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2026, 2, 10, 23, 0));
      render(
        <Test
          rows={[{ id: 0, day: new Date(2026, 2, 10) }]}
          columns={[{ field: 'day', type: 'date' }]}
          conditionalFormatting={[
            {
              type: 'highlight',
              fields: ['day'],
              condition: { type: 'datePeriod', period: 'today' },
              style: { color: '#ff0000' },
            },
          ]}
        />,
      );
      expect(getRuleIndexes(0, 0)).to.deep.equal([0]);

      vi.setSystemTime(new Date(2026, 2, 11, 1, 0));
      // Any state change runs the cell class name pipe again.
      act(() => apiRef.current?.selectRow(0));
      expect(getRuleIndexes(0, 0)).to.deep.equal([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('matches the date period of date cells', () => {
    const today = new Date();
    render(
      <Test
        rows={[
          { id: 0, day: today },
          { id: 1, day: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1) },
        ]}
        columns={[{ field: 'day', type: 'dateTime' }]}
        conditionalFormatting={[
          {
            type: 'highlight',
            fields: ['day'],
            condition: { type: 'datePeriod', period: 'yesterday' },
            style: { color: '#ff0000' },
          },
        ]}
      />,
    );
    expect([getRuleIndexes(0, 0), getRuleIndexes(1, 0)]).to.deep.equal([[], [0]]);
  });
});
