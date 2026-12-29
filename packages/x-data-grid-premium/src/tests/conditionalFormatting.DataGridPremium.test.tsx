import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import { createRenderer, act, waitFor } from '@mui/internal-test-utils';
import { getCell, microtasks } from 'test/utils/helperFn';
import { describe, it, expect, vi } from 'vitest';
import { isJSDOM } from 'test/utils/skipIf';
import { DataGridPremium, useGridApiRef } from '@mui/x-data-grid-premium';
import type {
  DataGridPremiumProps,
  GridApi,
  GridConditionalFormattingModel,
} from '@mui/x-data-grid-premium';
import { formulaFeature } from '@mui/x-data-grid-premium/formula';
import { createTheme, ThemeProvider } from '@mui/material/styles';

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

const expensive: GridConditionalFormattingModel = [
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

  it('follows a `valueGetter` that reads the other rows', async () => {
    render(
      <Test
        columns={[
          { field: 'price', type: 'number' },
          {
            field: 'share',
            type: 'number',
            valueGetter: (_value, row, _column, gridApiRef) => {
              const total = gridApiRef.current
                .getAllRowIds()
                .reduce((sum: number, id) => sum + gridApiRef.current.getRow(id)!.price, 0);
              return (row.price / total) * 100;
            },
          },
        ]}
        conditionalFormatting={[
          {
            ...expensive[0],
            fields: ['share'],
            condition: { type: 'cell', operator: 'greaterThan', value: 50 },
          },
        ]}
      />,
    );
    expect(getRuleIndexes(2, 1)).to.deep.equal([0]);

    await act(async () => apiRef.current?.updateRows([{ id: 0, price: 100 }]));
    // Mounts the cell again.
    await act(async () =>
      apiRef.current?.setFilterModel({ items: [{ field: 'price', operator: '>', value: '50' }] }),
    );
    await act(async () => apiRef.current?.setFilterModel({ items: [] }));
    expect(getRuleIndexes(2, 1)).to.deep.equal([]);
    expect(getRuleIndexes(0, 1)).to.deep.equal([0]);
  });

  it('adds the class names of the rules to the matching cells', () => {
    render(
      <Test
        conditionalFormatting={[
          {
            type: 'highlight',
            fields: ['price'],
            condition: { type: 'cell', operator: 'greaterThan', value: 5 },
            className: 'low-stock  warn',
          },
        ]}
      />,
    );

    expect(getCell(1, 1).classList.contains('low-stock')).to.equal(true);
    expect(getCell(1, 1).classList.contains('warn')).to.equal(true);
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

  it.skipIf(isJSDOM)('lets a class name set the text color of a background-only rule', () => {
    render(
      <Test
        conditionalFormatting={[
          { ...expensive[0], style: { backgroundColor: '#ffff00' }, className: 'expensive' },
        ]}
        sx={{ '& .expensive': { color: '#e53935' } }}
      />,
    );

    expect(getComputedStyle(getCell(1, 1)).color).to.equal('rgb(229, 57, 53)');
  });

  it('formats the data rows of a grouped data source, but not its groups', async () => {
    const cache = { get: () => undefined, set: () => {}, clear: () => {} };
    render(
      <Test
        rowGroupingModel={['item']}
        defaultGroupingExpansionDepth={-1}
        dataSourceCache={cache}
        dataSource={{
          getRows: async ({ groupKeys }) => ({
            rows:
              groupKeys!.length === 0
                ? [{ id: 'group', item: 'Apple', price: 10, count: 1 }]
                : [{ id: 'leaf', item: 'Apple', price: 10 }],
            rowCount: 1,
          }),
          getGroupKey: (row) => row.item,
          getChildrenCount: (row) => row.count,
        }}
        conditionalFormatting={expensive}
      />,
    );
    await waitFor(() => expect(document.querySelector('[data-id="leaf"]')).not.to.equal(null));

    const getPriceClassName = (id: string) =>
      document.querySelector(`[data-id="${id}"] [data-field="price"]`)?.className;
    expect(getPriceClassName('leaf')).to.match(/MuiDataGrid-conditionalFormatting-\d+-0/);
    expect(getPriceClassName('group')).not.to.match(/MuiDataGrid-conditionalFormatting/);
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

  it.skipIf(isJSDOM)('drops the text color that goes with a background on selected rows', () => {
    render(
      <Test
        conditionalFormatting={[
          {
            ...expensive[0],
            style: { backgroundColor: '#b71c1c', color: '#ffffff', fontWeight: 'bold' },
          },
        ]}
        rowSelectionModel={{ type: 'include', ids: new Set([1]) }}
      />,
    );

    expect(getComputedStyle(getCell(1, 1)).color).not.to.equal('rgb(255, 255, 255)');
    expect(getComputedStyle(getCell(1, 1)).fontWeight).to.equal('700');
    expect(getComputedStyle(getCell(2, 1)).color).to.equal('rgb(255, 255, 255)');
  });

  it.skipIf(isJSDOM)('does not style a cell in edit mode', () => {
    render(
      <Test
        columns={columns.map((column) => ({ ...column, editable: true }))}
        conditionalFormatting={[{ ...expensive[0], style: { backgroundColor: '#1b5e20' } }]}
      />,
    );
    expect(getComputedStyle(getCell(1, 1)).backgroundColor).to.equal('rgb(27, 94, 32)');

    act(() => apiRef.current?.startCellEditMode({ id: 1, field: 'price' }));
    expect(getComputedStyle(getCell(1, 1)).backgroundColor).not.to.equal('rgb(27, 94, 32)');
  });

  it.skipIf(isJSDOM)('styles pinned cells with modularCssLayers', () => {
    render(
      <ThemeProvider theme={createTheme({ modularCssLayers: true })}>
        <Test
          initialState={{ pinnedColumns: { left: ['price'] } }}
          conditionalFormatting={[{ ...expensive[0], style: { backgroundColor: '#1b5e20' } }]}
        />
      </ThemeProvider>,
    );
    expect(getComputedStyle(getCell(1, 0)).backgroundColor).to.equal('rgb(27, 94, 32)');
  });

  it('passes the nonce to the styles', () => {
    render(<Test nonce="abc" conditionalFormatting={expensive} />);
    const style = Array.from(document.querySelectorAll('style')).find((element) =>
      element.textContent?.includes('MuiDataGrid-conditionalFormatting-'),
    );
    expect(style?.nonce).to.equal('abc');
  });

  it('keeps the rules changed while pivoting', async () => {
    const onConditionalFormattingChange = vi.fn();
    const { setProps } = render(
      <Test
        initialState={{ conditionalFormatting: { model: expensive } }}
        onConditionalFormattingChange={onConditionalFormattingChange}
        pivotModel={{ rows: [{ field: 'item' }], columns: [], values: [] }}
        pivotActive
      />,
    );
    await microtasks();
    const changed: GridConditionalFormattingModel = [
      { ...expensive[0], style: { color: '#00ff00' } },
    ];
    act(() => apiRef.current?.setConditionalFormatting(changed));
    setProps({ pivotActive: false });
    await microtasks();

    expect(apiRef.current?.exportState().conditionalFormatting?.model).to.equal(changed);
    expect(onConditionalFormattingChange.mock.calls.length).to.equal(1);
  });

  describe('formula conditions', () => {
    const formulaRule: GridConditionalFormattingModel = [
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

    it('reads the aggregated value of a tree data parent, as the export does', async () => {
      render(
        <Test
          treeData
          getTreeDataPath={(row) => row.path}
          rows={[
            { id: 0, path: ['a'], price: 1 },
            { id: 1, path: ['a', 'b'], price: 60 },
            { id: 2, path: ['a', 'c'], price: 50 },
          ]}
          columns={[{ field: 'price', type: 'number' }]}
          aggregationModel={{ price: 'sum' }}
          defaultGroupingExpansionDepth={-1}
          featureDependencies={{ formula: formulaFeature }}
          conditionalFormatting={[
            {
              ...expensive[0],
              condition: { type: 'formula', formula: '=price > 100' },
            },
          ]}
        />,
      );
      await microtasks();
      const getPriceClassName = (id: number) =>
        document.querySelector(`[data-id="${id}"] [data-field="price"]`)?.className;
      expect(getPriceClassName(0)).to.match(/MuiDataGrid-conditionalFormatting-\d+-0/);
      expect(getPriceClassName(1)).not.to.match(/MuiDataGrid-conditionalFormatting/);
    });

    it('warns about the formulas it cannot evaluate, and does not match', () => {
      const formulas = ['=SUM(COLUMN_VALUES("price")) > 0', '=price >', '=NOPE(price)'];
      expect(() => {
        render(
          <Test
            featureDependencies={{ formula: formulaFeature }}
            conditionalFormatting={formulas.map((formula) => ({
              ...formulaRule[0],
              condition: { type: 'formula', formula },
            }))}
          />,
        );
      }).toWarnDev([
        'references cells outside of the row',
        'has a syntax error',
        'calls the unknown function "NOPE"',
      ]);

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
      const renderGrid = () =>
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
      expect(renderGrid).toWarnDev('calls the unknown function "WEBSERVICE"');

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

    it('writes one conditional format over the rows of every group', async () => {
      render(
        <Test
          rows={[
            { id: 0, item: 'a', price: 3, quantity: 1 },
            { id: 1, item: 'a', price: 4, quantity: 1 },
            { id: 2, item: 'b', price: 5, quantity: 1 },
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
      const { conditionalFormattings } = worksheet as unknown as {
        conditionalFormattings: { ref: string }[];
      };
      expect(conditionalFormattings).to.have.length(1);
      const formattedValues = conditionalFormattings[0].ref.split(' ').flatMap((range) => {
        const [, letter, first, last] = /^([A-Z]+)(\d+):[A-Z]+(\d+)$/.exec(range)!;
        const values = [];
        for (let rowNumber = Number(first); rowNumber <= Number(last); rowNumber += 1) {
          values.push(worksheet.getCell(`${letter}${rowNumber}`).value);
        }
        return values;
      });
      expect(formattedValues).to.deep.equal([3, 4, 5]);
    });
  });
});
