import type { RefObject } from '@mui/x-internals/types';
import { useGridApiRef, DataGridPremium, GridActionsCellItem } from '@mui/x-data-grid-premium';
import { GRID_FORMULA_FUNCTIONS, formulaFeature } from '@mui/x-data-grid-premium/formula';
import type {
  GridColDef,
  GridApi,
  DataGridPremiumProps,
  GridFormulaFunctionDefinition,
} from '@mui/x-data-grid-premium';
import { createRenderer, screen, act } from '@mui/internal-test-utils';
import Excel from '@mui/x-internal-exceljs-fork';
import { spyApi } from 'test/utils/helperFn';
import { vi, describe, it, expect, beforeEach, onTestFinished } from 'vitest';
import type { Mock } from 'vitest';

const isJSDOM = /jsdom/.test(window.navigator.userAgent);

describe('<DataGridPremium /> - Export Excel', () => {
  const { render } = createRenderer();

  let apiRef: RefObject<GridApi | null>;

  const columns: GridColDef[] = [{ field: 'id' }, { field: 'brand', headerName: 'Brand' }];
  const rows = [
    {
      id: 0,
      brand: 'Nike',
    },
    {
      id: 1,
      brand: 'Adidas',
    },
    {
      id: 2,
      brand: 'Puma',
    },
  ];
  const baselineProps = {
    columns,
    rows,
    autoHeight: isJSDOM,
  };

  function TestCaseExcelExport(props: Partial<DataGridPremiumProps>) {
    apiRef = useGridApiRef();
    return (
      <div style={{ width: 300, height: 300 }}>
        <DataGridPremium {...baselineProps} apiRef={apiRef} {...props} />
      </div>
    );
  }

  describe('export interface', () => {
    it('should generate a file', async () => {
      render(<TestCaseExcelExport />);
      expect(await act(() => apiRef.current?.getDataAsExcel())).not.to.equal(null);
    });

    it('should display export option', async () => {
      const { user } = render(<TestCaseExcelExport showToolbar />);

      await user.click(screen.getByRole('button', { name: 'Export' }));
      expect(screen.queryByRole('menu')).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'Download as Excel' })).not.to.equal(null);
    });
  });

  describe('generated file', () => {
    it(`should export column with correct type`, async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={[
                { field: 'str' },
                { field: 'nb', type: 'number' },
                { field: 'day', type: 'date' },
                { field: 'hour', type: 'dateTime' },
                { field: 'bool', type: 'boolean' },
                { field: 'option', type: 'singleSelect', valueOptions: ['Yes', 'No'] },
              ]}
              rows={[
                {
                  id: 1,
                  str: 'test',
                  nb: 5,
                  day: new Date('01-01-2022'),
                  hour: new Date('01-01-2022'),
                  bool: false,
                  option: 'Yes',
                },
              ]}
              apiRef={apiRef}
            />
          </div>
        );
      }
      render(<Test />);

      const workbook = await apiRef.current?.getDataAsExcel();
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('A1').value).to.equal('str');
      expect(typeof worksheet.getCell('A2').value).to.equal('string');

      expect(worksheet.getCell('B1').value).to.equal('nb');
      expect(typeof worksheet.getCell('B2').value).to.equal('number');

      expect(worksheet.getCell('C1').value).to.equal('day');
      expect(typeof worksheet.getCell('C2').value).to.equal('object');
      expect(worksheet.getCell('C2').value instanceof Date).to.equal(true);

      expect(worksheet.getCell('D1').value).to.equal('hour');
      expect(typeof worksheet.getCell('D2').value).to.equal('object');
      expect(worksheet.getCell('D2').value instanceof Date).to.equal(true);

      expect(worksheet.getCell('E1').value).to.equal('bool');
      expect(typeof worksheet.getCell('E2').value).to.equal('boolean');

      expect(worksheet.getCell('F1').value).to.equal('option');
      expect(typeof worksheet.getCell('F2').value).to.equal('string');
    });

    it(`should export singleSelect options`, async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={[{ field: 'option', type: 'singleSelect', valueOptions: ['Yes', 'No'] }]}
              rows={[
                {
                  id: 1,
                  option: 'Yes',
                },
              ]}
              apiRef={apiRef}
            />
          </div>
        );
      }
      render(<Test />);

      const workbook = await apiRef.current?.getDataAsExcel();
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('A1').value).to.equal('option');
      expect(worksheet.getCell('A2').value).to.equal('Yes');
      expect(worksheet.getCell('A2').dataValidation.formulae).to.deep.equal(['Options!$A$2:$A$3']);
    });

    it(`should escape singleSelect formula values when escapeFormulas is enabled`, async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={[
                {
                  field: 'option',
                  type: 'singleSelect',
                  valueOptions: [{ value: 'a', label: '=HYPERLINK("http://evil","x")' }],
                },
              ]}
              rows={[{ id: 1, option: 'a' }]}
              apiRef={apiRef}
            />
          </div>
        );
      }
      render(<Test />);

      const workbook = await apiRef.current?.getDataAsExcel();
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('A2').value).to.equal(`'=HYPERLINK("http://evil","x")`);
    });

    it(`should not escape singleSelect formula values when escapeFormulas is disabled`, async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={[
                {
                  field: 'option',
                  type: 'singleSelect',
                  valueOptions: [{ value: 'a', label: '=HYPERLINK("http://evil","x")' }],
                },
              ]}
              rows={[{ id: 1, option: 'a' }]}
              apiRef={apiRef}
            />
          </div>
        );
      }
      render(<Test />);

      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('A2').value).to.equal('=HYPERLINK("http://evil","x")');
    });

    it(`should not export actions columns`, async () => {
      function Icon() {
        return <span>i</span>;
      }
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={[
                { field: 'str' },
                {
                  field: 'actions',
                  type: 'actions',
                  getActions: () => [
                    <GridActionsCellItem
                      key={1}
                      icon={<Icon />}
                      onClick={undefined}
                      label="Delete"
                    />,
                  ],
                },
              ]}
              rows={[
                {
                  id: 1,
                  str: 'test',
                },
              ]}
              apiRef={apiRef}
            />
          </div>
        );
      }
      render(<Test />);

      const workbook = await apiRef.current?.getDataAsExcel();
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('A1').value).to.equal('str');
      expect(worksheet.getCell('A2').value).to.equal('test');
      expect(worksheet.getCell('B1').value).to.equal(null);
      expect(worksheet.getCell('B2').value).to.equal(null);
    });

    it('should merge cells with `colSpan`', async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 200 }}>
            <DataGridPremium
              columns={[
                { field: 'id' },
                { field: 'col1', colSpan: 2 },
                { field: 'col2' },
                { field: 'col3', colSpan: 3 },
                { field: 'col4' },
                { field: 'col5' },
              ]}
              rows={[
                { id: 1, col1: '1-1', col2: '1-2', col3: '1-3', col4: '1-4', col5: '1-5' },
                { id: 2, col1: '2-1', col2: '2-2', col3: '2-3', col4: '2-4', col5: '2-5' },
                { id: 3, col1: '3-1', col2: '3-2', col3: '3-3', col4: '3-4', col5: '3-5' },
                { id: 4, col1: '4-1', col2: '4-2', col3: '4-3', col4: '4-4', col5: '4-5' },
                { id: 5, col1: '5-1', col2: '5-2', col3: '5-3', col4: '5-4', col5: '5-5' },
                { id: 6, col1: '6-1', col2: '6-2', col3: '6-3', col4: '6-4', col5: '6-5' },
              ]}
              apiRef={apiRef}
            />
          </div>
        );
      }
      render(<Test />);

      let workbook: Excel.Workbook | null | undefined = null;
      await act(async () => {
        workbook = await apiRef.current?.getDataAsExcel();
      });
      const worksheet = workbook!.worksheets[0];

      // 1-based index + 1 for column header row
      const firstRow = worksheet.getRow(2);
      expect(firstRow.getCell(2).value).to.equal('1-1');
      expect(firstRow.getCell(2).type).to.equal(Excel.ValueType.String);
      expect(firstRow.getCell(3).type).to.equal(Excel.ValueType.Merge);
      expect(firstRow.getCell(4).value).to.equal('1-3');
      expect(firstRow.getCell(4).type).to.equal(Excel.ValueType.String);
      expect(firstRow.getCell(5).type).to.equal(Excel.ValueType.Merge);
      expect(firstRow.getCell(6).type).to.equal(Excel.ValueType.Merge);

      const lastRow = worksheet.getRow(worksheet.rowCount);
      expect(lastRow.getCell(2).value).to.equal('6-1');
      expect(lastRow.getCell(2).type).to.equal(Excel.ValueType.String);
      expect(lastRow.getCell(3).type).to.equal(Excel.ValueType.Merge);
      expect(lastRow.getCell(4).value).to.equal('6-3');
      expect(lastRow.getCell(4).type).to.equal(Excel.ValueType.String);
      expect(lastRow.getCell(5).type).to.equal(Excel.ValueType.Merge);
      expect(lastRow.getCell(6).type).to.equal(Excel.ValueType.Merge);
    });

    it('should export hidden columns when `allColumns=true`', async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 200 }}>
            <DataGridPremium
              columns={[{ field: 'id' }, { field: 'col1' }, { field: 'col2' }, { field: 'col3' }]}
              rows={[
                { id: 1, col1: '1-1', col2: '1-2', col3: '1-3' },
                { id: 2, col1: '2-1', col2: '2-2', col3: '2-3' },
                { id: 3, col1: '3-1', col2: '3-2', col3: '3-3' },
                { id: 4, col1: '4-1', col2: '4-2', col3: '4-3' },
                { id: 5, col1: '5-1', col2: '5-2', col3: '5-3' },
                { id: 6, col1: '6-1', col2: '6-2', col3: '6-3' },
              ]}
              apiRef={apiRef}
              initialState={{
                columns: {
                  columnVisibilityModel: {
                    col2: false,
                    col3: false,
                  },
                },
              }}
            />
          </div>
        );
      }
      render(<Test />);

      const workbook = await apiRef.current?.getDataAsExcel({
        allColumns: true,
      });
      const worksheet = workbook!.worksheets[0];

      const headerRow = worksheet.getRow(1);
      expect(headerRow.getCell(1).value).to.equal('id');
      expect(headerRow.getCell(2).value).to.equal('col1');
      expect(headerRow.getCell(3).value).to.equal('col2');
      expect(headerRow.getCell(4).value).to.equal('col3');
    });

    it(`should export column grouping`, async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              columns={[{ field: 'col1' }, { field: 'col2' }, { field: 'col3' }]}
              rows={[
                {
                  id: 1,
                  col1: 1,
                  col2: 2,
                  col3: 3,
                },
              ]}
              columnGroupingModel={[
                { groupId: 'group1', children: [{ field: 'col1' }] },
                {
                  groupId: 'group23',
                  children: [
                    { field: 'col2' },
                    {
                      groupId: 'group3',
                      headerName: 'special col3',
                      children: [{ field: 'col3' }],
                    },
                  ],
                },
              ]}
              apiRef={apiRef}
            />
          </div>
        );
      }
      render(<Test />);

      const workbook = await apiRef.current?.getDataAsExcel();
      const worksheet = workbook!.worksheets[0];

      // line 1: | group1 | group23 |
      expect(worksheet.getCell('A1').value).to.equal('group1');
      expect(worksheet.getCell('B1').value).to.equal('group23');

      expect(worksheet.getCell('A1').type).to.equal(Excel.ValueType.String);
      expect(worksheet.getCell('B1').type).to.equal(Excel.ValueType.String);
      expect(worksheet.getCell('C1').type).to.equal(Excel.ValueType.Merge);

      // line 2: |  |  | special col3 |

      expect(worksheet.getCell('A2').value).to.equal(null);
      expect(worksheet.getCell('B2').value).to.equal(null);
      expect(worksheet.getCell('C2').value).to.equal('special col3');

      expect(worksheet.getCell('A2').type).to.equal(Excel.ValueType.Null);
      expect(worksheet.getCell('B2').type).to.equal(Excel.ValueType.Null);
      expect(worksheet.getCell('C2').type).to.equal(Excel.ValueType.String);
      // line 3: | col1 | col2 | col3 |

      expect(worksheet.getCell('A3').value).to.equal('col1');
      expect(worksheet.getCell('B3').value).to.equal('col2');
      expect(worksheet.getCell('C3').value).to.equal('col3');

      expect(worksheet.getCell('A3').type).to.equal(Excel.ValueType.String);
      expect(worksheet.getCell('B3').type).to.equal(Excel.ValueType.String);
      expect(worksheet.getCell('C3').type).to.equal(Excel.ValueType.String);
    });

    it('should escape formulas in the cells', async () => {
      function Test() {
        apiRef = useGridApiRef();

        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              columns={[{ field: 'name' }]}
              rows={[
                { id: 0, name: '=1+1' },
                { id: 1, name: '+1+1' },
                { id: 2, name: '-1+1' },
                { id: 3, name: '@1+1' },
                { id: 4, name: '\t1+1' },
                { id: 5, name: '\r1+1' },
                { id: 6, name: ',=1+1' },
                { id: 7, name: 'value,=1+1' },
              ]}
            />
          </div>
        );
      }

      render(<Test />);

      const workbook = await apiRef.current?.getDataAsExcel();
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('A1').value).to.equal('name');
      expect(worksheet.getCell('A2').value).to.equal("'=1+1");
      expect(worksheet.getCell('A3').value).to.equal("'+1+1");
      expect(worksheet.getCell('A4').value).to.equal("'-1+1");
      expect(worksheet.getCell('A5').value).to.equal("'@1+1");
      expect(worksheet.getCell('A6').value).to.equal("'\t1+1");
      expect(worksheet.getCell('A7').value).to.equal("'\r1+1");
      expect(worksheet.getCell('A8').value).to.equal(',=1+1');
      expect(worksheet.getCell('A9').value).to.equal('value,=1+1');
    });
  });

  describe('formula export', () => {
    function FormulaTest(props: Partial<DataGridPremiumProps>) {
      apiRef = useGridApiRef();
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGridPremium
            apiRef={apiRef}
            featureDependencies={{ formula: formulaFeature }}
            columns={[
              { field: 'price', type: 'number' },
              { field: 'qty', type: 'number' },
              { field: 'total', type: 'number', allowFormulas: true },
            ]}
            rows={[
              { id: 0, price: 10, qty: 2, total: '=price*qty' },
              { id: 1, price: 20, qty: 3, total: '=price*qty' },
              { id: 2, price: 30, qty: 4, total: '=price*qty' },
            ]}
            autoHeight={isJSDOM}
            {...props}
          />
        </div>
      );
    }

    it('exports live formulas as real Excel formulas when escapeFormulas is false', async () => {
      render(<FormulaTest />);
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('C2').type).to.equal(Excel.ValueType.Formula);
      expect((worksheet.getCell('C2').value as any).formula).to.equal('A2*B2');
      expect((worksheet.getCell('C2').value as any).result).to.equal(20);
      expect((worksheet.getCell('C3').value as any).formula).to.equal('A3*B3');
      expect((worksheet.getCell('C4').value as any).formula).to.equal('A4*B4');
      expect((worksheet.getCell('C4').value as any).result).to.equal(120);
    });

    it('exports evaluated values (no formulas) by default', async () => {
      render(<FormulaTest />);
      const workbook = await apiRef.current?.getDataAsExcel();
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('C2').type).to.equal(Excel.ValueType.Number);
      expect(worksheet.getCell('C2').value).to.equal(20);
      expect(worksheet.getCell('C4').value).to.equal(120);
    });

    it('honors the export row order (sorting) for references', async () => {
      render(
        <FormulaTest
          initialState={{ sorting: { sortModel: [{ field: 'price', sort: 'desc' }] } }}
        />,
      );
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook!.worksheets[0];

      // Sorted desc: id 2 (price 30) is the first exported row → Excel row 2.
      expect((worksheet.getCell('C2').value as any).formula).to.equal('A2*B2');
      expect((worksheet.getCell('C2').value as any).result).to.equal(120);
    });

    it('shifts references for column-group header rows', async () => {
      render(
        <FormulaTest
          columnGroupingModel={[
            {
              groupId: 'group',
              children: [{ field: 'price' }, { field: 'qty' }, { field: 'total' }],
            },
          ]}
        />,
      );
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook!.worksheets[0];

      // 1 group-header row + 1 column-header row → first data row is Excel row 3.
      expect((worksheet.getCell('C3').value as any).formula).to.equal('A3*B3');
      expect((worksheet.getCell('C3').value as any).result).to.equal(20);
    });

    it('bakes #REF! for references to columns outside the export', async () => {
      render(<FormulaTest />);
      // Export only the formula column: price/qty are not in the sheet.
      const workbook = await apiRef.current?.getDataAsExcel({
        escapeFormulas: false,
        fields: ['total'],
      });
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('A2').type).to.equal(Excel.ValueType.Formula);
      expect((worksheet.getCell('A2').value as any).formula).to.contain('#REF!');
      expect((worksheet.getCell('A2').value as any).result).to.deep.equal({ error: '#REF!' });
    });

    it('exports FORMATTED() as a plain reference to the exported label', async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              featureDependencies={{ formula: formulaFeature }}
              columns={[
                {
                  field: 'status',
                  type: 'singleSelect',
                  valueOptions: [{ value: 'd', label: 'Discontinued' }],
                },
                { field: 'label', allowFormulas: true },
              ]}
              rows={[{ id: 0, status: 'd', label: '=FORMATTED(status)' }]}
              autoHeight={isJSDOM}
            />
          </div>
        );
      }
      render(<Test />);
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook?.worksheets[0];
      if (worksheet === undefined) {
        throw new Error('The export produced no worksheet.');
      }

      expect(worksheet.getCell('A2').value).to.equal('Discontinued');
      expect(worksheet.getCell('B2').type).to.equal(Excel.ValueType.Formula);
      expect((worksheet.getCell('B2').value as any).formula).to.equal('A2');
      expect((worksheet.getCell('B2').value as any).result).to.equal('Discontinued');
    });

    it('exports the evaluated value of FORMATTED() on a number column', async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              featureDependencies={{ formula: formulaFeature }}
              columns={[
                {
                  field: 'price',
                  type: 'number',
                  valueFormatter: (value: number) => `${value} USD`,
                },
                { field: 'label', allowFormulas: true },
                { field: 'raw', type: 'number', allowFormulas: true },
              ]}
              rows={[{ id: 0, price: 5, label: '=FORMATTED(price)', raw: '=price' }]}
              autoHeight={isJSDOM}
            />
          </div>
        );
      }
      render(<Test />);
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook?.worksheets[0];
      if (worksheet === undefined) {
        throw new Error('The export produced no worksheet.');
      }

      // The number cell exports 5, so a live `A2` would not read "5 USD".
      expect(worksheet.getCell('A2').value).to.equal(5);
      expect(worksheet.getCell('B2').type).to.equal(Excel.ValueType.String);
      expect(worksheet.getCell('B2').value).to.equal('5 USD');
      expect((worksheet.getCell('C2').value as any).formula).to.equal('A2');
    });

    it('exports the evaluated value of FORMATTED() on a formatted formula cell', async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              featureDependencies={{ formula: formulaFeature }}
              columns={[
                {
                  field: 'total',
                  allowFormulas: true,
                  valueFormatter: (value: number) => `${value} USD`,
                },
                { field: 'label', allowFormulas: true },
                { field: 'other', allowFormulas: true },
              ]}
              rows={[
                {
                  id: 0,
                  total: '=2*3',
                  label: '=FORMATTED(total)',
                  other: '=FORMATTED(REF(COLUMN_POSITION(1), ROW_POSITION(1)))',
                },
              ]}
              autoHeight={isJSDOM}
            />
          </div>
        );
      }
      render(<Test />);
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook?.worksheets[0];
      if (worksheet === undefined) {
        throw new Error('The export produced no worksheet.');
      }

      // The live `2*3` makes Excel read 6, not "6 USD".
      expect((worksheet.getCell('A2').value as any).formula).to.equal('2*3');
      expect(worksheet.getCell('B2').value).to.equal('6 USD');
      expect(worksheet.getCell('C2').value).to.equal('6 USD');
    });

    it('exports an evaluation error as a formula with an error result', async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              featureDependencies={{ formula: formulaFeature }}
              columns={[
                { field: 'price', type: 'number' },
                { field: 'ratio', type: 'number', allowFormulas: true },
              ]}
              rows={[{ id: 0, price: 10, ratio: '=price / 0' }]}
              autoHeight={isJSDOM}
            />
          </div>
        );
      }
      render(<Test />);
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('B2').type).to.equal(Excel.ValueType.Formula);
      expect((worksheet.getCell('B2').value as any).formula).to.equal('A2/0');
      expect((worksheet.getCell('B2').value as any).result).to.deep.equal({ error: '#DIV/0!' });
    });

    it('does not export a live formula for a call to an unregistered function', async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              featureDependencies={{ formula: formulaFeature }}
              columns={[
                { field: 'price', type: 'number' },
                { field: 'out', type: 'number', allowFormulas: true },
              ]}
              rows={[
                // Unknown to the grid but live in Excel: exporting it verbatim
                // would turn untrusted row data into an evaluated formula.
                { id: 0, price: 10, out: '=WEBSERVICE("https://example.com")' },
              ]}
              autoHeight={isJSDOM}
            />
          </div>
        );
      }
      render(<Test />);
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('B2').type).to.not.equal(Excel.ValueType.Formula);
      expect(worksheet.getCell('B2').value).to.equal('#NAME?');
    });

    it('exports a live formula for a registered custom function', async () => {
      const DOUBLE: GridFormulaFunctionDefinition = {
        name: 'DOUBLE',
        minArgs: 1,
        maxArgs: 1,
        apply: ([first]) => (typeof first === 'number' ? first * 2 : 0),
      };
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              featureDependencies={{ formula: formulaFeature }}
              columns={[
                { field: 'price', type: 'number' },
                { field: 'out', type: 'number', allowFormulas: true },
              ]}
              rows={[{ id: 0, price: 10, out: '=DOUBLE(price)' }]}
              formulaFunctions={{ ...GRID_FORMULA_FUNCTIONS, DOUBLE }}
              autoHeight={isJSDOM}
            />
          </div>
        );
      }
      render(<Test />);
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook!.worksheets[0];

      expect(worksheet.getCell('B2').type).to.equal(Excel.ValueType.Formula);
      expect((worksheet.getCell('B2').value as any).formula).to.equal('DOUBLE(A2)');
      expect((worksheet.getCell('B2').value as any).result).to.equal(20);
    });

    it('does not promote a literal = string in a non-formula column to a formula', async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              featureDependencies={{ formula: formulaFeature }}
              columns={[{ field: 'note' }, { field: 'total', type: 'number', allowFormulas: true }]}
              rows={[{ id: 0, note: '=1+1', total: 5 }]}
              autoHeight={isJSDOM}
            />
          </div>
        );
      }
      render(<Test />);
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook!.worksheets[0];

      // `note` is not an allowFormulas column, so its `=1+1` is never written as a formula.
      expect(worksheet.getCell('A2').type).not.to.equal(Excel.ValueType.Formula);
      expect(worksheet.getCell('A2').value).to.equal('=1+1');
    });

    it('exports a date-valued formula consistently with a plain date column', async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              featureDependencies={{ formula: formulaFeature }}
              columns={[
                { field: 'start', type: 'date' },
                { field: 'copy', type: 'date', allowFormulas: true },
              ]}
              rows={[{ id: 0, start: new Date(2022, 0, 15), copy: '=start' }]}
              autoHeight={isJSDOM}
            />
          </div>
        );
      }
      render(<Test />);
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false });
      const worksheet = workbook!.worksheets[0];

      // The formula's cached date result gets the same UTC reconstruction as the
      // plain date column, so both cells hold the same serial.
      const start = worksheet.getCell('A2').value as Date;
      const copy = (worksheet.getCell('B2').value as any).result as Date;
      expect(worksheet.getCell('B2').type).to.equal(Excel.ValueType.Formula);
      expect(copy).to.be.instanceOf(Date);
      expect(copy.getTime()).to.equal(start.getTime());
    });
  });

  describe('formula export of cells the sheet holds differently', () => {
    async function exportSheet(
      props: Pick<DataGridPremiumProps, 'columns' | 'rows'> & Partial<DataGridPremiumProps>,
      options: Parameters<GridApi['getDataAsExcel']>[0] = {},
    ) {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              featureDependencies={{ formula: formulaFeature }}
              autoHeight={isJSDOM}
              {...props}
            />
          </div>
        );
      }
      render(<Test />);
      const workbook = await apiRef.current?.getDataAsExcel({ escapeFormulas: false, ...options });
      const worksheet = workbook?.worksheets[0];
      if (worksheet === undefined) {
        throw new Error('The export produced no worksheet.');
      }
      return worksheet;
    }

    const isLive = (cell: Excel.Cell) => cell.type === Excel.ValueType.Formula;

    const statusColumn: GridColDef = {
      field: 'status',
      type: 'singleSelect',
      valueOptions: [
        { value: 'd', label: 'Discontinued' },
        { value: 'a', label: 'Active' },
      ],
    };
    const amountColumn: GridColDef = {
      field: 'amount',
      valueFormatter: (value: number) => `${value} USD`,
    };

    it('exports the value of a comparison against a single select label', async () => {
      const worksheet = await exportSheet({
        columns: [statusColumn, { field: 'check', allowFormulas: true }],
        rows: [{ id: 0, status: 'd', check: '=status = "d"' }],
      });
      expect(worksheet.getCell('A2').value).to.equal('Discontinued');
      expect(isLive(worksheet.getCell('B2'))).to.equal(false);
      expect(worksheet.getCell('B2').value).to.equal(true);
    });

    it('keeps a single select live when its labels are its values', async () => {
      const worksheet = await exportSheet({
        columns: [
          { field: 'size', type: 'singleSelect', valueOptions: ['S', 'M', 'L'] },
          { field: 'check', allowFormulas: true },
        ],
        rows: [{ id: 0, size: 'M', check: '=size = "M"' }],
      });
      expect((worksheet.getCell('B2').value as any).formula).to.equal('A2="M"');
    });

    it('exports the value of arithmetic over formatted text', async () => {
      const worksheet = await exportSheet({
        columns: [amountColumn, { field: 'double', type: 'number', allowFormulas: true }],
        rows: [{ id: 0, amount: 10, double: '=amount * 2' }],
      });
      expect(worksheet.getCell('A2').value).to.equal('10 USD');
      expect(isLive(worksheet.getCell('B2'))).to.equal(false);
      expect(worksheet.getCell('B2').value).to.equal(20);
    });

    it('exports the value of COLUMN_VALUES() and RANGE_REF() over formatted text', async () => {
      const worksheet = await exportSheet({
        columns: [
          amountColumn,
          { field: 'total', type: 'number', allowFormulas: true },
          { field: 'window', type: 'number', allowFormulas: true },
        ],
        rows: [
          {
            id: 0,
            amount: 10,
            total: '=SUM(COLUMN_VALUES("amount"))',
            window: '=SUM(RANGE_REF(COLUMN_FROM(1), ROW_FROM(1), COLUMN_TO(1), ROW_TO(2)))',
          },
          { id: 1, amount: 5, total: null, window: null },
        ],
      });
      expect(isLive(worksheet.getCell('B2'))).to.equal(false);
      expect(worksheet.getCell('B2').value).to.equal(15);
      expect(isLive(worksheet.getCell('C2'))).to.equal(false);
      expect(worksheet.getCell('C2').value).to.equal(15);
    });

    it('keeps ranges live over a number column styled with numFmt', async () => {
      const worksheet = await exportSheet(
        {
          columns: [
            { field: 'amount', type: 'number' },
            { field: 'double', type: 'number', allowFormulas: true },
            { field: 'total', type: 'number', allowFormulas: true },
          ],
          rows: [
            { id: 0, amount: 10, double: '=amount * 2', total: '=SUM(COLUMN_VALUES("amount"))' },
            { id: 1, amount: 5, double: null, total: null },
          ],
        },
        { columnsStyles: { amount: { numFmt: '0 "USD"' } } },
      );
      expect(worksheet.getCell('A2').numFmt).to.equal('0 "USD"');
      expect((worksheet.getCell('B2').value as any).formula).to.equal('A2*2');
      expect((worksheet.getCell('C2').value as any).formula).to.equal('SUM(A2:A3)');
    });

    it('keeps a plain string column live', async () => {
      const worksheet = await exportSheet({
        columns: [{ field: 'name' }, { field: 'greeting', allowFormulas: true }],
        rows: [{ id: 0, name: 'Ada', greeting: '="Hi " & name' }],
      });
      expect((worksheet.getCell('B2').value as any).formula).to.equal('"Hi "&A2');
    });

    it('exports the value of a formula reading a formula cell exported as another value', async () => {
      const worksheet = await exportSheet({
        columns: [
          statusColumn,
          {
            field: 'isOld',
            allowFormulas: true,
            valueFormatter: (value: boolean) => (value ? 'Yes' : 'No'),
          },
          { field: 'note', allowFormulas: true },
          { field: 'raw', allowFormulas: true },
          { field: 'echo', allowFormulas: true },
        ],
        rows: [
          {
            id: 0,
            status: 'd',
            isOld: '=status = "d"',
            note: '=IF(isOld, "gone", "ok")',
            raw: '=1 + 1',
            echo: '=raw * 2',
          },
        ],
      });
      // `isOld` falls back to its formatted value "Yes", which `note` cannot read as TRUE.
      expect(worksheet.getCell('B2').value).to.equal('Yes');
      expect(isLive(worksheet.getCell('C2'))).to.equal(false);
      expect(worksheet.getCell('C2').value).to.equal('gone');
      // A live formula cell holds its raw result, so the chain stays live.
      expect((worksheet.getCell('E2').value as any).formula).to.equal('D2*2');
    });

    it('exports a reference cycle as values', async () => {
      const worksheet = await exportSheet({
        columns: [
          { field: 'a', allowFormulas: true },
          { field: 'b', allowFormulas: true },
        ],
        rows: [{ id: 0, a: '=b + 1', b: '=a + 1' }],
      });
      expect(isLive(worksheet.getCell('A2'))).to.equal(false);
      expect(isLive(worksheet.getCell('B2'))).to.equal(false);
      expect(worksheet.getCell('A2').value).to.equal('#CYCLE!');
    });

    it('exports a column that reads its own whole column as values', async () => {
      const count = 30;
      const worksheet = await exportSheet({
        columns: [
          { field: 'amount', type: 'number' },
          { field: 'pct', allowFormulas: true },
        ],
        rows: Array.from({ length: count }, (_, index) => ({
          id: index,
          amount: index + 1,
          pct: '=amount / SUM(COLUMN_VALUES("pct"))',
        })),
      });
      for (let rowNumber = 2; rowNumber <= count + 1; rowNumber += 1) {
        expect(isLive(worksheet.getCell(`B${rowNumber}`))).to.equal(false);
      }
    });

    it('exports a long cycle as values', async () => {
      const count = 5000;
      const worksheet = await exportSheet({
        columns: [{ field: 'v', type: 'number', allowFormulas: true }],
        rows: Array.from({ length: count }, (_, index) => ({
          id: index,
          v: `=REF(COLUMN("v"), ROW(${(index + count - 1) % count})) + 1`,
        })),
        autoHeight: false,
      });
      expect(isLive(worksheet.getCell('A2'))).to.equal(false);
      expect(isLive(worksheet.getCell(`A${count + 1}`))).to.equal(false);
    });

    describe('windows over a chain column', () => {
      const chainColumns: GridColDef[] = [
        { field: 'x', type: 'number' },
        { field: 'bal', type: 'number', allowFormulas: true },
        { field: 'sum3', type: 'number', allowFormulas: true },
      ];
      const chainRows = Array.from({ length: 6 }, (_, index) => ({
        id: index,
        x: index + 1,
        bal: index === 0 ? 1 : `=REF(COLUMN("bal"), ROW(${index - 1})) + x`,
        sum3:
          index < 2
            ? null
            : '=SUM(RANGE_REF(COLUMN_FROM(2), ROW_FROM(ANCHOR(-2)), COLUMN_TO(2), ROW_TO(ANCHOR(0))))',
      }));

      it('keeps every window live', async () => {
        const worksheet = await exportSheet({ columns: chainColumns, rows: chainRows });
        expect(
          [4, 5, 6, 7].map(
            (rowNumber) => (worksheet.getCell(`C${rowNumber}`).value as any).formula,
          ),
        ).to.deep.equal(['SUM(B2:B4)', 'SUM(B3:B5)', 'SUM(B4:B6)', 'SUM(B5:B7)']);
      });

      it('exports the value of the windows over a row left out of the export', async () => {
        const worksheet = await exportSheet(
          { columns: chainColumns, rows: chainRows },
          { getRowsToExport: () => [0, 2, 3, 4, 5] },
        );
        expect(
          [3, 4, 5, 6].map((rowNumber) => isLive(worksheet.getCell(`C${rowNumber}`))),
        ).to.deep.equal([false, false, true, true]);
      });
    });

    it('keeps a long reverse chain live', async () => {
      const count = 3000;
      const rows = Array.from({ length: count }, (_, index) => ({
        id: index,
        v: index === count - 1 ? 1 : `=REF(COLUMN("v"), ROW(${index + 1})) + 1`,
      }));
      const worksheet = await exportSheet({
        columns: [{ field: 'v', type: 'number', allowFormulas: true }],
        rows,
        autoHeight: false,
      });
      const valueRows: number[] = [];
      for (let rowNumber = 2; rowNumber <= count; rowNumber += 1) {
        if (!isLive(worksheet.getCell(`A${rowNumber}`))) {
          valueRows.push(rowNumber);
        }
      }
      expect(valueRows).to.deep.equal([]);
      expect((worksheet.getCell('A2').value as any).formula).to.equal('A3+1');
    });

    const scanColumns: GridColDef[] = [
      { field: 'cost', type: 'number' },
      { field: 'price', allowFormulas: true, valueFormatter: (value: number) => `${value} EUR` },
      { field: 'maxp', type: 'number', allowFormulas: true },
    ];
    const scanRows = (maxInFirstRow: boolean) => [
      {
        id: 0,
        cost: 10,
        price: '=cost * 2',
        maxp: maxInFirstRow ? '=MAX(COLUMN_VALUES("price"))' : null,
      },
      { id: 1, cost: 20, price: '=cost * 2', maxp: null },
      {
        id: 2,
        cost: null,
        price: '=SUM(RANGE_REF(COLUMN_FROM(2), ROW_FROM(1), COLUMN_TO(2), ROW_TO(2)))',
        maxp: '=MAX(COLUMN_VALUES("price"))',
      },
    ];

    it('keeps a whole-column read live whatever the row order', async () => {
      for (const maxInFirstRow of [false, true]) {
        // eslint-disable-next-line no-await-in-loop
        const worksheet = await exportSheet({
          columns: scanColumns,
          rows: scanRows(maxInFirstRow),
        });
        for (const address of ['B2', 'B3', 'B4', 'C4']) {
          expect(isLive(worksheet.getCell(address)), address).to.equal(true);
        }
        expect((worksheet.getCell('C4').value as any).formula).to.equal('MAX(B2:B4)');
      }
    });

    it('exports the value of a formula catching a computed column error', async () => {
      const worksheet = await exportSheet({
        columns: [
          { field: 'price', type: 'number' },
          { field: 'quantity', type: 'number' },
          { field: 'safe', type: 'number', allowFormulas: true },
        ],
        computedColumns: [
          { field: 'ratio', headerName: 'Ratio', formula: '=price / quantity', type: 'number' },
        ],
        rows: [{ id: 0, price: 2, quantity: 0, safe: '=IFERROR(ratio, -1)' }],
      });
      expect(isLive(worksheet.getCell('C2'))).to.equal(false);
      expect(worksheet.getCell('C2').value).to.equal(-1);
    });

    it('keeps IFERROR live only over a live error', async () => {
      const worksheet = await exportSheet({
        columns: [
          { field: 'e1', type: 'number', allowFormulas: true },
          { field: 'e2', type: 'number', allowFormulas: true },
          { field: 'r1', type: 'number', allowFormulas: true },
          { field: 'r2', type: 'number', allowFormulas: true },
        ],
        rows: [{ id: 0, e1: '=1/0', e2: '=NOPE()', r1: '=IFERROR(e1, 0)', r2: '=IFERROR(e2, 0)' }],
      });
      expect((worksheet.getCell('C2').value as any).formula).to.equal('IFERROR(A2,0)');
      // `NOPE()` exports as the text `#NAME?`, which IFERROR does not catch.
      expect(isLive(worksheet.getCell('D2'))).to.equal(false);
      expect(worksheet.getCell('D2').value).to.equal(0);
    });

    it('exports the value of a range over rows left out of the export', async () => {
      const worksheet = await exportSheet(
        {
          columns: [
            { field: 'n', type: 'number' },
            { field: 't', type: 'number', allowFormulas: true },
          ],
          rows: [
            { id: 0, n: 1, t: '=SUM(COLUMN_VALUES("n"))' },
            { id: 1, n: 10, t: null },
            { id: 2, n: 100, t: null },
          ],
        },
        { getRowsToExport: () => [0, 2] },
      );
      expect(isLive(worksheet.getCell('B2'))).to.equal(false);
      expect(worksheet.getCell('B2').value).to.equal(111);
    });

    it('reads pinned rows through ranges like the other rows', async () => {
      const pinnedTotal = '=SUM(RANGE_REF(COLUMN_FROM(1), ROW_FROM(1), COLUMN_TO(1), ROW_TO(2)))';
      for (const formatted of [false, true]) {
        // eslint-disable-next-line no-await-in-loop
        const worksheet = await exportSheet({
          columns: [
            formatted
              ? { field: 'n', valueFormatter: (value: number) => `${value} USD` }
              : { field: 'n', type: 'number' },
            { field: 't', type: 'number', allowFormulas: true },
          ],
          rows: [
            { id: 0, n: 1, t: null },
            { id: 1, n: 10, t: null },
          ],
          pinnedRows: { bottom: [{ id: 'total', n: null, t: pinnedTotal }] },
        });
        expect(isLive(worksheet.getCell('B4')), String(formatted)).to.equal(!formatted);
        expect(worksheet.getCell('B4').value).to.deep.equal(
          formatted ? 11 : { formula: 'SUM(A2:A3)', result: 11 },
        );
      }
    });

    it('keeps date reads live under a non-UTC timezone', async () => {
      const timezone = process.env.TZ;
      process.env.TZ = 'America/New_York';
      onTestFinished(() => {
        process.env.TZ = timezone;
      });
      if (new Date(2024, 0, 15).getTimezoneOffset() === 0) {
        // The runtime does not apply a TZ change in-process: nothing to check.
        return;
      }
      const worksheet = await exportSheet({
        columns: [
          { field: 'd', type: 'date' },
          { field: 'dt', type: 'dateTime' },
          { field: 'd1', type: 'date', allowFormulas: true },
          { field: 'dt1', type: 'dateTime', allowFormulas: true },
        ],
        rows: [
          {
            id: 0,
            d: new Date(2024, 0, 15),
            dt: new Date(2024, 0, 15, 23, 30),
            d1: '=d',
            dt1: '=dt',
          },
        ],
      });
      expect((worksheet.getCell('C2').value as any).formula).to.equal('A2');
      expect((worksheet.getCell('D2').value as any).formula).to.equal('B2');
    });
  });

  describe('web worker', () => {
    let workerMock: { postMessage: Mock };

    beforeEach(() => {
      workerMock = {
        postMessage: vi.fn(),
      };
    });

    it('should not call getDataAsExcel', async () => {
      render(<TestCaseExcelExport />);
      const getDataAsExcelSpy = spyApi(apiRef.current!, 'getDataAsExcel');
      await act(() => apiRef.current?.exportDataAsExcel({ worker: () => workerMock as any }));
      expect(getDataAsExcelSpy.mock.calls.length).to.equal(0);
    });

    it('should post a message to the web worker with the serialized columns', async () => {
      render(<TestCaseExcelExport />);
      await act(() => apiRef.current?.exportDataAsExcel({ worker: () => workerMock as any }));
      expect(workerMock.postMessage.mock.lastCall?.[0].serializedColumns).to.deep.equal([
        { key: 'id', headerText: 'id', style: {}, width: 100 / 7.5 },
        { key: 'brand', headerText: 'Brand', style: {}, width: 100 / 7.5 },
      ]);
    });

    it('should post a message to the web worker with the serialized rows', async () => {
      render(<TestCaseExcelExport />);
      await act(() => apiRef.current?.exportDataAsExcel({ worker: () => workerMock as any }));
      expect(workerMock.postMessage.mock.lastCall?.[0].serializedRows).to.deep.equal([
        {
          dataValidation: {},
          mergedCells: [],
          outlineLevel: 0,
          row: baselineProps.rows[0],
        },
        {
          dataValidation: {},
          mergedCells: [],
          outlineLevel: 0,
          row: baselineProps.rows[1],
        },
        {
          dataValidation: {},
          mergedCells: [],
          outlineLevel: 0,
          row: baselineProps.rows[2],
        },
      ]);
    });

    it('includes formula descriptors in the serialized rows when escapeFormulas is false', async () => {
      function Test() {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGridPremium
              apiRef={apiRef}
              featureDependencies={{ formula: formulaFeature }}
              columns={[
                { field: 'price', type: 'number' },
                { field: 'qty', type: 'number' },
                { field: 'total', type: 'number', allowFormulas: true },
              ]}
              rows={[{ id: 0, price: 10, qty: 2, total: '=price*qty' }]}
              autoHeight={isJSDOM}
            />
          </div>
        );
      }
      render(<Test />);
      await act(() =>
        apiRef.current?.exportDataAsExcel({
          worker: () => workerMock as any,
          escapeFormulas: false,
        }),
      );
      expect(workerMock.postMessage.mock.calls.length).to.equal(1);
      const { serializedRows } = workerMock.postMessage.mock.lastCall?.[0] ?? {};
      expect(serializedRows[0].formulas).to.deep.equal({
        total: { formula: 'A2*B2', result: 20 },
      });
    });
  });
});
