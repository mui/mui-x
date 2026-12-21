import * as React from 'react';
import { platform } from '@base-ui/utils/platform';
import type { RefObject } from '@mui/x-internals/types';
import { createRenderer, fireEvent, act, screen, waitFor, within } from '@mui/internal-test-utils';
import { getCell, getColumnHeadersTextContent, microtasks } from 'test/utils/helperFn';
import {
  DataGridPremium,
  useGridApiRef,
  gridClasses,
  gridColumnFieldsSelector,
  gridSidebarStateSelector,
  GridSidebarValue,
} from '@mui/x-data-grid-premium';
import { GRID_FORMULA_FUNCTIONS, formulaFeature } from '@mui/x-data-grid-premium/formula';
import type {
  DataGridPremiumProps,
  GridApi,
  GridComputedColumnDefinition,
  GridComputedColumnsModel,
} from '@mui/x-data-grid-premium';
import { unwrapPrivateAPI } from '@mui/x-data-grid/internals';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { GridPrivateApiPremium } from '../models/gridApiPremium';
import { setCaretOffset } from '../components/formulaEditorCaret';

const define = (
  field: string,
  formula: string,
  other: Partial<GridComputedColumnDefinition> = {},
): GridComputedColumnDefinition => ({
  field,
  headerName: field,
  formula,
  type: 'number',
  ...other,
});

const total = define('total', '=price * quantity', { headerName: 'Total' });

const baselineProps: DataGridPremiumProps = {
  autoHeight: isJSDOM,
  disableVirtualization: true,
  featureDependencies: { formula: formulaFeature },
  rows: [
    { id: 0, item: 'Apple', price: 2, quantity: 3 },
    { id: 1, item: 'Banana', price: 10, quantity: 5 },
    { id: 2, item: 'Cherry', price: 4, quantity: 2 },
  ],
  columns: [
    { field: 'item' },
    { field: 'price', type: 'number' },
    { field: 'quantity', type: 'number' },
  ],
};

const PANEL_SELECTOR = `.${gridClasses.computedColumnsPanel}`;
const PREVIEW_SELECTOR = `.${gridClasses.computedColumnsPanelPreview}`;
const VALIDATION_SELECTOR = `.${gridClasses.computedColumnsPanelValidation}`;
// The debounce of the preview in the editor.
const PREVIEW_DEBOUNCE_MS = 150;

describe('<DataGridPremium /> - Computed columns panel', () => {
  const { render: originalRender } = createRenderer();

  const render = async (...args: Parameters<typeof originalRender>) => {
    const utils = originalRender(...args);
    await microtasks();
    return utils;
  };

  let apiRef: RefObject<GridApi | null>;

  function Test(props: Partial<DataGridPremiumProps>) {
    apiRef = useGridApiRef();
    return (
      <div style={{ width: 900, height: 500 }}>
        <DataGridPremium {...baselineProps} apiRef={apiRef} {...props} />
      </div>
    );
  }

  const getPrivateApi = () => unwrapPrivateAPI<GridPrivateApiPremium, GridApi>(apiRef.current!);
  const getFields = () => gridColumnFieldsSelector(apiRef as RefObject<GridApi>);
  const getModel = () => apiRef.current!.state.computedColumns.model;
  const getSidebar = () => gridSidebarStateSelector(apiRef as RefObject<GridApi>);
  const getPanel = () => document.querySelector<HTMLElement>(PANEL_SELECTOR);
  const getNameInput = () => screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
  const getFieldInput = () => screen.getByRole('textbox', { name: 'Field' }) as HTMLInputElement;
  const getFormulaEditable = () =>
    getPanel()!.querySelector<HTMLDivElement>(
      '[role="combobox"][aria-label="Formula"], [role="textbox"][aria-label="Formula"]',
    )!;
  const getTypeSelect = () => screen.getByRole('combobox', { name: 'Result type' });
  const getButton = (name: string) => screen.getByRole('button', { name });
  const getPreviewText = () =>
    getPanel()!.querySelector(PREVIEW_SELECTOR)!.lastElementChild!.textContent;
  const getPreviewRowLabel = () =>
    getPanel()!.querySelector(PREVIEW_SELECTOR)!.firstElementChild!.textContent;
  const focusCell = async (id: number, field: string) => {
    await act(async () => apiRef.current!.setCellFocus(id, field));
  };
  // Places the caret at the end of the editable (jsdom leaves the selection at the start).
  const placeCaretAtEnd = () => {
    const editable = getFormulaEditable();
    const range = document.createRange();
    range.selectNodeContents(editable);
    range.collapse(false);
    const selection = document.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  };
  const getValidationMessages = () =>
    Array.from(getPanel()?.querySelectorAll(`${VALIDATION_SELECTOR} li`) ?? []).map(
      (node) => node.textContent,
    );

  const openEditor = async (
    field: string | null = null,
    options?: { sampleRowId?: number; columnIndex?: number },
  ) => {
    await act(async () => apiRef.current!.showComputedColumnEditor(field, options));
  };

  const typeName = (value: string) => {
    fireEvent.change(getNameInput(), { target: { value } });
  };

  const typeFormula = (value: string) => {
    const editable = getFormulaEditable();
    editable.textContent = value;
    fireEvent.input(editable);
  };

  // A keydown that belongs to an IME composition (Enter confirming a candidate, Escape cancelling it).
  const composingKeyDown = (element: HTMLElement, key: string) => {
    fireEvent.keyDown(element, { key, keyCode: 229, isComposing: true });
  };

  // Picks an option of a select without the timers of `user` (fake timers stay usable).
  const selectOption = (selectName: string, optionName: string) => {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: selectName }));
    fireEvent.click(within(screen.getByRole('listbox')).getByRole('option', { name: optionName }));
  };

  // Freezes `setTimeout`: the debounced preview (and the exit transition of a menu) runs only when
  // the clock is advanced. A test that calls it doesn't use `waitFor` or the `user` of the
  // renderer: both would hang on the frozen clock. The fake `clearTimeout` also cancels a timer
  // scheduled before.
  const fakePreviewTimers = () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldClearNativeTimers: true });
  };

  // Runs the debounced preview that is pending.
  const advancePreview = async () => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS);
    });
  };

  describe('column menu', () => {
    it('renders "Add computed column" on a data column and inserts after it', async () => {
      await render(<Test />);
      await act(async () => apiRef.current!.showColumnMenu('price'));

      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'Edit computed column' })).to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'Remove computed column' })).to.equal(null);

      fireEvent.click(screen.getByRole('menuitem', { name: 'Add computed column' }));
      await microtasks();

      expect(getSidebar()).to.include({ open: true, value: GridSidebarValue.ComputedColumns });
      expect(getPanel()).not.to.equal(null);
      expect(within(getPanel()!).getByText('New computed column')).not.to.equal(null);
      expect(document.activeElement).to.equal(getNameInput());

      typeName('Total price');
      typeFormula('=price * quantity');
      expect(getFieldInput().value).to.equal('totalPrice');
      fireEvent.click(getButton('Add column'));
      await microtasks();

      expect(getFields()).to.deep.equal(['item', 'price', 'totalPrice', 'quantity']);
      expect(getModel()).to.deep.equal([
        {
          field: 'totalPrice',
          headerName: 'Total price',
          formula: '=price * quantity',
          type: 'number',
        },
      ]);
      expect(getSidebar().open).to.equal(false);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'item',
        'price',
        'ƒxTotal price',
        'quantity',
      ]);
    });

    it('renders "Edit" and "Remove" on a computed column', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await act(async () => apiRef.current!.showColumnMenu('total'));

      expect(screen.queryByRole('menuitem', { name: 'Edit computed column' })).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).not.to.equal(null);

      fireEvent.click(screen.getByRole('menuitem', { name: 'Remove computed column' }));
      await microtasks();

      expect(getModel()).to.deep.equal([]);
      expect(getFields()).to.deep.equal(['item', 'price', 'quantity']);
    });

    it('opens the editor seeded with the column from "Edit computed column"', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await act(async () => apiRef.current!.showColumnMenu('total'));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Edit computed column' }));
      await microtasks();

      expect(within(getPanel()!).getByText('Edit computed column')).not.to.equal(null);
      expect(getNameInput().value).to.equal('Total');
      expect(getFieldInput().value).to.equal('total');
      expect(getFieldInput().disabled).to.equal(true);
      expect(getFormulaEditable().textContent).to.equal('=price * quantity');
      expect(document.activeElement).to.equal(getFormulaEditable());
    });

    it('hides the items on grouping and actions columns', async () => {
      await render(
        <Test
          columns={[
            ...baselineProps.columns,
            { field: 'actions', type: 'actions', getActions: () => [] },
          ]}
          initialState={{ rowGrouping: { model: ['item'] } }}
        />,
      );
      await act(async () => apiRef.current!.showColumnMenu('actions'));
      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).to.equal(null);
      await act(async () => apiRef.current!.hideColumnMenu());

      await act(async () => apiRef.current!.showColumnMenu('__row_group_by_columns_group__'));
      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).to.equal(null);
    });

    it('hides the item without the feature', async () => {
      await render(<Test featureDependencies={undefined} />);
      await act(async () => apiRef.current!.showColumnMenu('price'));
      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).to.equal(null);
    });

    it('follows disableComputedColumns', async () => {
      const { setProps } = await render(<Test disableComputedColumns />);
      await act(async () => apiRef.current!.showColumnMenu('price'));
      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).to.equal(null);
      await act(async () => apiRef.current!.hideColumnMenu());

      setProps({ disableComputedColumns: false });
      await act(async () => apiRef.current!.showColumnMenu('price'));
      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).not.to.equal(null);
    });

    it('hides the item with disableFormulas', async () => {
      await render(<Test disableFormulas />);
      await act(async () => apiRef.current!.showColumnMenu('price'));
      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).to.equal(null);
    });

    it('hides the item while pivoting is active', async () => {
      await render(
        <Test
          initialState={{
            pivoting: {
              enabled: true,
              model: { rows: [{ field: 'item' }], columns: [], values: [] },
            },
          }}
        />,
      );
      await act(async () => apiRef.current!.showColumnMenu('price'));
      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).to.equal(null);
    });
  });

  describe('editor', () => {
    beforeEach(() => {
      fakePreviewTimers();
    });

    it('opens a new-column editor from showComputedColumnEditor(null) and appends the column', async () => {
      await render(<Test />);
      await openEditor(null);

      expect(within(getPanel()!).getByText('New computed column')).not.to.equal(null);
      expect(getFieldInput().disabled).to.equal(false);
      expect(getFormulaEditable().textContent).to.equal('=');
      expect(getButton('Add column')).to.have.property('disabled', true);
      // Nothing typed yet: no validation noise.
      expect(getValidationMessages()).to.deep.equal([]);

      typeName('Double');
      typeFormula('=price * 2');
      fireEvent.click(getButton('Add column'));
      await microtasks();

      expect(getFields()).to.deep.equal(['item', 'price', 'quantity', 'double']);
    });

    it('lets the user override the derived field of a new column', async () => {
      await render(<Test />);
      await openEditor(null);

      typeName('Total price');
      expect(getFieldInput().value).to.equal('totalPrice');
      fireEvent.change(getFieldInput(), { target: { value: 'tp' } });
      typeName('Total price 2');
      expect(getFieldInput().value).to.equal('tp');
    });

    it('avoids the fields of existing columns when deriving the field', async () => {
      await render(<Test />);
      await openEditor(null);

      typeName('Price');
      expect(getFieldInput().value).to.equal('price2');
    });

    it('avoids the members of `Object.prototype` when deriving the field and rejects them when typed', async () => {
      await render(<Test />);
      await openEditor(null);

      typeName('Constructor');
      expect(getFieldInput().value).to.equal('constructor2');
      fireEvent.change(getFieldInput(), { target: { value: 'constructor' } });
      expect(getValidationMessages()).to.include(
        'Use letters, digits and underscores, starting with a letter or an underscore.',
      );
    });

    it('applies a formula edit of a stored column whose field the shape rules reject', async () => {
      const unitPrice = { ...total, field: 'unit-price', headerName: 'Unit price' };
      await render(<Test initialState={{ computedColumns: { model: [unitPrice] } }} />);
      expect(getFields()).to.include('unit-price');
      await openEditor('unit-price');

      // The shape issue is reported, but the field is locked: it must not block the edit.
      expect(getFieldInput().disabled).to.equal(true);
      expect(getValidationMessages()).to.deep.equal([
        'Use letters, digits and underscores, starting with a letter or an underscore.',
      ]);
      expect(getButton('Apply')).to.have.property('disabled', false);

      typeFormula('=price * 3');
      fireEvent.click(getButton('Apply'));
      await microtasks();
      expect(getModel()).to.deep.equal([{ ...unitPrice, formula: '=price * 3' }]);
      expect(getSidebar().open).to.equal(false);
    });

    it('applies a formula edit of a stored column whose field reads as a cell address', async () => {
      const q1 = { ...total, field: 'q1', headerName: 'Q1' };
      await render(<Test formulaA1Notation initialState={{ computedColumns: { model: [q1] } }} />);
      await openEditor('q1');
      expect(getValidationMessages()).to.deep.equal([
        'This field name reads as a cell address. Choose a longer name.',
      ]);
      expect(getButton('Apply')).to.have.property('disabled', false);
      typeFormula('=price * 3');
      fireEvent.click(getButton('Apply'));
      await microtasks();
      expect(getModel()[0].formula).to.equal('=price * 3');
    });

    it('keeps blocking a stored column whose field a data column already uses', async () => {
      const collision = { ...total, field: 'price', headerName: 'Price twice' };
      expect(() => {
        originalRender(<Test initialState={{ computedColumns: { model: [collision] } }} />);
      }).toWarnDev([
        'MUI X Data Grid: The computed column "price" uses the field of an existing column',
      ]);
      await microtasks();
      await openEditor('price');
      expect(getValidationMessages()).to.include('A column with the field "price" already exists.');
      expect(getButton('Apply')).to.have.property('disabled', true);
      typeFormula('=quantity * 3');
      expect(getValidationMessages()).to.deep.equal([
        'A column with the field "price" already exists.',
      ]);
      expect(getButton('Apply')).to.have.property('disabled', true);
    });

    it('applies the edited definition and keeps the field', async () => {
      const onComputedColumnsChange = vi.fn();
      await render(
        <Test
          initialState={{ computedColumns: { model: [total] } }}
          onComputedColumnsChange={onComputedColumnsChange}
        />,
      );
      await openEditor('total');

      typeName('Grand total');
      typeFormula('=price * quantity * 2');
      fireEvent.click(getButton('Apply'));
      await microtasks();

      expect(getModel()).to.deep.equal([
        {
          field: 'total',
          headerName: 'Grand total',
          formula: '=price * quantity * 2',
          type: 'number',
        },
      ]);
      expect(onComputedColumnsChange.mock.calls.length).to.equal(1);
      expect(getSidebar().open).to.equal(false);
      expect(getColumnHeadersTextContent()).to.deep.equal([
        'item',
        'price',
        'quantity',
        'ƒxGrand total',
      ]);
    });

    it('resets the filter items of a column whose new type does not have their operator', async () => {
      await render(
        <Test
          initialState={{
            computedColumns: { model: [total] },
            filter: { filterModel: { items: [{ field: 'total', operator: '>', value: 7 }] } },
          }}
        />,
      );
      await openEditor('total');

      typeFormula('=item & "!"');
      selectOption('Result type', 'Text');
      expect(() => fireEvent.click(getButton('Apply'))).not.toWarnDev();
      await microtasks();

      expect(getModel()).to.deep.equal([{ ...total, formula: '=item & "!"', type: 'string' }]);
      const [item] = apiRef.current!.state.filter.filterModel.items;
      expect([item.field, item.operator, item.value]).to.deep.equal([
        'total',
        'contains',
        undefined,
      ]);
      // The value-less item filters nothing, and the next filtering doesn't throw.
      expect(() => act(() => apiRef.current!.updateRows([{ id: 0, price: 3 }]))).not.to.throw();
      expect(getCell(0, 3).textContent).to.equal('Apple!');
      // The columns are still hydrated: the update did not throw inside the hydration.
      act(() => apiRef.current!.setFilterModel({ items: [] }));
      act(() => apiRef.current!.addComputedColumn(define('half', '=price / 2')));
      expect(getFields()).to.include('half');
    });

    it('applies a type change while the grid is grouped by another computed column', async () => {
      const label = define('label', '=item', { type: 'string' });
      await render(
        <Test
          initialState={{
            computedColumns: { model: [label, total] },
            rowGrouping: { model: ['label'] },
            filter: { filterModel: { items: [{ field: 'total', operator: '>', value: 0 }] } },
          }}
        />,
      );
      await openEditor('total');

      typeFormula('=item & "!"');
      selectOption('Result type', 'Text');
      expect(() => fireEvent.click(getButton('Apply'))).not.toWarnDev();
      await microtasks();

      expect(getModel()).to.deep.equal([
        label,
        { ...total, formula: '=item & "!"', type: 'string' },
      ]);
      expect(getSidebar().open).to.equal(false);
      // The regroup did not throw inside the hydration of the columns.
      act(() => apiRef.current!.setFilterModel({ items: [] }));
      act(() => apiRef.current!.addComputedColumn(define('half', '=price / 2')));
      expect(getFields()).to.include('half');
    });

    it('deletes the column from the editor', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');

      fireEvent.click(getButton('Delete column'));
      await microtasks();

      expect(getModel()).to.deep.equal([]);
      expect(getSidebar().open).to.equal(false);
    });

    it('discards the draft on Cancel and on close', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      typeName('Changed');
      fireEvent.click(getButton('Cancel'));
      await microtasks();

      expect(getModel()).to.deep.equal([total]);
      expect(getSidebar().open).to.equal(false);

      await openEditor('total');
      expect(getNameInput().value).to.equal('Total');
      typeName('Changed again');
      fireEvent.click(getButton('Close computed columns panel'));
      await microtasks();

      expect(getModel()).to.deep.equal([total]);
      expect(getSidebar().open).to.equal(false);
    });

    it('disables Apply and shows the issues of an invalid draft once it is dirty', async () => {
      await render(<Test />);
      await openEditor(null);

      typeName('Broken');
      typeFormula('=price * nope');
      expect(getButton('Add column')).to.have.property('disabled', true);
      expect(getValidationMessages()).to.deep.equal(['Column "nope" does not exist.']);

      typeFormula('=price * (');
      expect(getValidationMessages()[0]).to.match(/^Formula error: /);

      typeFormula('');
      expect(getValidationMessages()).to.deep.equal(['Enter a formula.']);

      typeFormula('=price');
      expect(getValidationMessages()).to.deep.equal([]);
      expect(getButton('Add column')).to.have.property('disabled', false);
    });

    it('disables Apply for a draft closing a cycle with the field a stored column waits for', async () => {
      await render(
        <Test initialState={{ computedColumns: { model: [define('ratio', '=future + 1')] } }} />,
      );
      await openEditor(null);

      typeName('Future');
      typeFormula('=ratio + 1');
      expect(getFieldInput().value).to.equal('future');
      expect(getValidationMessages()).to.deep.equal([
        'Circular reference: future → ratio → future.',
      ]);
      expect(getButton('Add column')).to.have.property('disabled', true);

      typeFormula('=price * 2');
      expect(getValidationMessages()).to.deep.equal([]);
      expect(getButton('Add column')).to.have.property('disabled', false);
    });

    it('shows the issues of a stored invalid definition right away', async () => {
      await render(
        <Test initialState={{ computedColumns: { model: [define('bad', '=price * nope')] } }} />,
      );
      await openEditor('bad');

      expect(getValidationMessages()).to.deep.equal(['Column "nope" does not exist.']);
      expect(getButton('Apply')).to.have.property('disabled', true);
    });

    it('normalizes a missing "=" on Apply', async () => {
      await render(<Test />);
      await openEditor(null);

      typeName('Total');
      typeFormula('price * quantity');
      fireEvent.click(getButton('Add column'));
      await microtasks();

      expect(getModel()[0].formula).to.equal('=price * quantity');
    });

    it('previews the formatted result of the preview row and error codes', async () => {
      await render(<Test />);
      await openEditor(null, { sampleRowId: 1 });

      expect(getPanel()!.querySelector(PREVIEW_SELECTOR)!.textContent).to.include('Row 2');
      expect(getPreviewText()).to.equal('');

      typeFormula('=price * quantity');
      await advancePreview();
      expect(getPreviewText()).to.equal('50');

      typeFormula('=price / 0');
      await advancePreview();
      expect(getPreviewText()).to.equal('#DIV/0!');

      typeFormula('=');
      expect(getPreviewText()).to.equal('');
    });

    it('previews the error of a computed column the way the cell will', async () => {
      await render(
        <Test
          rows={[{ id: 0, item: 'Apple', price: 4, quantity: 0 }]}
          initialState={{ computedColumns: { model: [define('ratio', '=price / quantity')] } }}
        />,
      );
      await openEditor(null, { sampleRowId: 0 });

      typeFormula('=IFERROR(ratio, 0)');
      await advancePreview();
      expect(getPreviewText()).to.equal('0');

      typeFormula('=ratio * 2');
      await advancePreview();
      expect(getPreviewText()).to.equal('#DIV/0!');
    });

    it('previews with the number format of the draft', async () => {
      await render(<Test />);
      await openEditor(null, { sampleRowId: 1 });
      typeFormula('=price * quantity');

      selectOption('Format', 'Currency');
      fireEvent.change(screen.getByRole('textbox', { name: 'Currency code' }), {
        target: { value: 'eur' },
      });
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Decimals' }), {
        target: { value: '2' },
      });

      await advancePreview();
      expect(getPreviewText()).to.equal('€50.00');

      typeName('Total');
      fireEvent.click(getButton('Add column'));
      await microtasks();

      expect(getModel()[0].numberFormat).to.deep.equal({
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      expect(getCell(1, 3).textContent).to.equal('€50.00');
    });

    it('previews an empty boolean result like the cell', async () => {
      await render(
        <Test
          rows={[{ id: 0, item: 'Apple', price: 2, quantity: 3, active: null }]}
          columns={[...baselineProps.columns, { field: 'active', type: 'boolean' }]}
          initialState={{
            computedColumns: { model: [define('flag', '=active', { type: 'boolean' })] },
          }}
        />,
      );
      expect(apiRef.current!.getCellParams(0, 'flag').formattedValue).to.equal('no');

      await openEditor('flag', { sampleRowId: 0 });
      await advancePreview();
      expect(getPreviewText()).to.equal('no');
    });

    describe('with computedColDef', () => {
      const usd = (value: number) => `USD ${value.toFixed(2)}`;
      const quoted = (value: string) => `«${value}»`;

      it('previews with the valueFormatter of computedColDef, like the cells', async () => {
        await render(
          <Test
            initialState={{ computedColumns: { model: [define('double', '=price * 2')] } }}
            computedColDef={{ valueFormatter: usd }}
          />,
        );
        expect(getCell(0, 3).textContent).to.equal('USD 4.00');

        await openEditor('double', { sampleRowId: 0 });
        await advancePreview();
        expect(getPreviewText()).to.equal('USD 4.00');

        typeFormula('=price * 3');
        await advancePreview();
        expect(getPreviewText()).to.equal('USD 6.00');
        fireEvent.click(getButton('Apply'));
        await microtasks();
        expect(getCell(0, 3).textContent).to.equal('USD 6.00');
      });

      it('resolves a computedColDef function for the draft', async () => {
        const computedColDef = (definition: GridComputedColumnDefinition) =>
          definition.type === 'number' ? { valueFormatter: usd } : { valueFormatter: quoted };
        await render(<Test computedColDef={computedColDef} />);
        await openEditor(null, { sampleRowId: 0 });

        typeFormula('=price * 2');
        await advancePreview();
        expect(getPreviewText()).to.equal('USD 4.00');

        // The result type follows the preview: the draft becomes a text column.
        typeFormula('=item & "!"');
        await advancePreview();
        expect(getPreviewText()).to.equal('«Apple!»');
        expect(getTypeSelect().textContent).to.equal('Text');
      });

      it('passes the lock of the stored column to a computedColDef function', async () => {
        const computedColDef = (definition: GridComputedColumnDefinition) =>
          definition.editable === false
            ? { valueFormatter: (value: number) => `locked ${value}` }
            : {};
        await render(
          <Test
            initialState={{
              computedColumns: { model: [define('double', '=price * 2', { editable: false })] },
            }}
            computedColDef={computedColDef}
          />,
        );
        expect(getCell(0, 3).textContent).to.equal('locked 4');

        await openEditor('double', { sampleRowId: 0 });
        await advancePreview();
        expect(getPreviewText()).to.equal('locked 4');
      });

      it('falls back to the base formatting when computedColDef or its formatter throws', async () => {
        const computedColDef = (definition: GridComputedColumnDefinition) => {
          if (definition.type === 'boolean') {
            throw new Error('No overrides for boolean columns');
          }
          // Written for numbers only: throws on the text of a string column.
          return { valueFormatter: (value: number) => value.toFixed(2) };
        };
        await render(<Test computedColDef={computedColDef} />);
        await openEditor(null, { sampleRowId: 0 });

        typeFormula('=price * 2');
        await advancePreview();
        expect(getPreviewText()).to.equal('4.00');

        typeFormula('=item & "!"');
        await advancePreview();
        expect(getPreviewText()).to.equal('Apple!');

        typeFormula('=price > 1');
        await advancePreview();
        expect(getTypeSelect().textContent).to.equal('Boolean');
        // The base formatting of a boolean value, as without `computedColDef`.
        expect(getPreviewText()).to.equal('yes');
      });

      it('never formats an error result, and formats a text that reads like an error code', async () => {
        const valueFormatter = vi.fn(quoted);
        await render(<Test computedColDef={{ valueFormatter }} />);
        await openEditor(null, { sampleRowId: 0 });

        typeFormula('=item & "!"');
        await advancePreview();
        expect(getPreviewText()).to.equal('«Apple!»');

        typeFormula('=price / 0');
        await advancePreview();
        expect(getPreviewText()).to.equal('#DIV/0!');
        expect(valueFormatter.mock.calls.map(([value]) => value)).not.to.include('#DIV/0!');

        // A text result is formatted like the cell of a row whose result is not an error.
        typeFormula('="#REF!"');
        await advancePreview();
        expect(getPreviewText()).to.equal('«#REF!»');
        typeName('Code');
        fireEvent.click(getButton('Add column'));
        await microtasks();
        expect(getCell(0, 3).textContent).to.equal('«#REF!»');
      });

      it('prefers the computedColDef formatter over the number format, like the cells', async () => {
        await render(
          <Test
            initialState={{
              computedColumns: {
                model: [
                  define('double', '=price * 2', {
                    numberFormat: { style: 'currency', currency: 'EUR' },
                  }),
                ],
              },
            }}
            computedColDef={{ valueFormatter: usd }}
          />,
        );
        await openEditor('double', { sampleRowId: 0 });

        await advancePreview();
        expect(getPreviewText()).to.equal('USD 4.00');
        expect(apiRef.current!.getCellParams(0, 'double').formattedValue).to.equal('USD 4.00');
      });

      it('follows a change of the computedColDef prop', async () => {
        const { setProps } = await render(<Test computedColDef={{ valueFormatter: usd }} />);
        await openEditor(null, { sampleRowId: 0 });
        typeFormula('=price * 2');
        await advancePreview();
        expect(getPreviewText()).to.equal('USD 4.00');

        setProps({ computedColDef: { valueFormatter: (value: number) => `${value} units` } });
        expect(getPreviewText()).to.equal('4 units');
      });

      it('resolves a computedColDef function for the draft type of a stored column', async () => {
        const computedColDef = (definition: GridComputedColumnDefinition) =>
          definition.type === 'number' ? { valueFormatter: usd } : { valueFormatter: quoted };
        await render(
          <Test
            initialState={{ computedColumns: { model: [define('double', '=price * 2')] } }}
            computedColDef={computedColDef}
          />,
        );
        await openEditor('double', { sampleRowId: 0 });
        await advancePreview();
        expect(getPreviewText()).to.equal('USD 4.00');

        typeFormula('=item & "!"');
        selectOption('Result type', 'Text');
        await advancePreview();
        expect(getPreviewText()).to.equal('«Apple!»');
        fireEvent.click(getButton('Apply'));
        await microtasks();
        expect(getCell(0, 3).textContent).to.equal('«Apple!»');
      });

      it('uses the base formatter of the draft type when the computedColDef formatter throws', async () => {
        // Written for numbers only: `toFixed` is not a function of a boolean.
        await render(
          <Test computedColDef={{ valueFormatter: (value: number) => value.toFixed(2) }} />,
        );
        await openEditor(null, { sampleRowId: 0 });

        typeFormula('=price > 1');
        await advancePreview();
        expect(getTypeSelect().textContent).to.equal('Boolean');
        expect(getPreviewText()).to.equal('yes');
      });

      it('passes the field of the draft to a computedColDef function, empty until the column has a name', async () => {
        const fields: string[] = [];
        const computedColDef = (definition: GridComputedColumnDefinition) => {
          fields.push(definition.field);
          return {
            valueFormatter: (value: number) => `${definition.field || 'unnamed'}: ${value}`,
          };
        };
        await render(<Test computedColDef={computedColDef} />);
        await openEditor(null, { sampleRowId: 0 });

        typeFormula('=price * 2');
        await advancePreview();
        expect(getPreviewText()).to.equal('unnamed: 4');
        typeName('Total');
        expect(getPreviewText()).to.equal('total: 4');
        fireEvent.click(getButton('Add column'));
        await microtasks();

        expect(getCell(0, 3).textContent).to.equal('total: 4');
        expect(fields).not.to.include('__computed_draft__');
      });

      it('formats an empty result, like the cells', async () => {
        await render(
          <Test
            rows={[{ id: 0, item: 'Apple', price: null, quantity: 3 }]}
            initialState={{ computedColumns: { model: [define('cost', '=price')] } }}
            computedColDef={{
              valueFormatter: (value: number | null) => (value == null ? 'n/a' : usd(value)),
            }}
          />,
        );
        expect(getCell(0, 3).textContent).to.equal('n/a');

        await openEditor('cost', { sampleRowId: 0 });
        await advancePreview();
        expect(getPreviewText()).to.equal('n/a');
      });

      it('previews the value when the computedColDef formatter returns nothing, like the cells', async () => {
        const valueFormatter = (value: number) => (value > 5 ? `big ${value}` : undefined);
        await render(
          <Test
            initialState={{ computedColumns: { model: [define('double', '=price * 2')] } }}
            computedColDef={{ valueFormatter }}
          />,
        );
        expect(getCell(0, 3).textContent).to.equal('4');

        await openEditor('double', { sampleRowId: 0 });
        await advancePreview();
        expect(getPreviewText()).to.equal('4');
        typeFormula('=price * 3');
        await advancePreview();
        expect(getPreviewText()).to.equal('big 6');
      });

      it('previews the raw value when computedColDef unsets the valueFormatter, like the cells', async () => {
        await render(
          <Test
            initialState={{
              computedColumns: {
                model: [
                  define('double', '=price * 2', {
                    numberFormat: { style: 'currency', currency: 'EUR' },
                  }),
                ],
              },
            }}
            computedColDef={{ valueFormatter: undefined }}
          />,
        );
        expect(getCell(0, 3).textContent).to.equal('4');

        await openEditor('double', { sampleRowId: 0 });
        await advancePreview();
        expect(getPreviewText()).to.equal('4');
      });
    });

    it('disables Apply while the currency code is invalid', async () => {
      await render(<Test />);
      await openEditor(null);
      typeName('Total');
      typeFormula('=price * quantity');
      expect(getButton('Add column')).to.have.property('disabled', false);

      selectOption('Format', 'Currency');
      fireEvent.change(screen.getByRole('textbox', { name: 'Currency code' }), {
        target: { value: 'E' },
      });
      expect(getButton('Add column')).to.have.property('disabled', true);
      expect(getValidationMessages()).to.deep.equal([]);
    });

    it('stores no number format when the format is the default', async () => {
      await render(<Test />);
      await openEditor(null);
      typeName('Total');
      typeFormula('=price * quantity');
      fireEvent.click(getButton('Add column'));
      await microtasks();

      expect(getModel()[0]).not.to.have.property('numberFormat');
    });

    it('selects the result type from the preview until the user picks one', async () => {
      await render(<Test />);
      await openEditor(null);
      expect(getTypeSelect().textContent).to.equal('Number');

      typeFormula('=item & "!"');
      await advancePreview();
      expect(getTypeSelect().textContent).to.equal('Text');
      typeFormula('=price > 5');
      await advancePreview();
      expect(getTypeSelect().textContent).to.equal('Boolean');

      selectOption('Result type', 'Number');
      typeFormula('=item');
      await advancePreview();
      expect(getPreviewText()).to.equal('#VALUE!');
      expect(getTypeSelect().textContent).to.equal('Number');
    });

    it('does not auto-select the type of an existing column', async () => {
      await render(
        <Test
          initialState={{
            computedColumns: { model: [define('flag', '=price > 5', { type: 'boolean' })] },
          }}
        />,
      );
      await openEditor('flag');
      typeFormula('=price');
      await advancePreview();
      expect(getPreviewText()).to.equal('#VALUE!');
      expect(getTypeSelect().textContent).to.equal('Boolean');
    });

    it('seeds the format row from the stored format and clears it when reset', async () => {
      await render(
        <Test
          initialState={{
            computedColumns: {
              model: [
                define('total', '=price * quantity', {
                  numberFormat: { style: 'percent', useGrouping: false, notation: 'compact' },
                }),
              ],
            },
          }}
        />,
      );
      await openEditor('total');
      expect(screen.getByRole('combobox', { name: 'Format' }).textContent).to.equal('Percent');
      expect(screen.getByRole('switch', { name: 'Thousands separator' })).to.have.property(
        'checked',
        false,
      );
      fireEvent.click(getButton('Apply'));
      await microtasks();
      // Untouched: the stored format (unmanaged keys included) is kept as is.
      expect(getModel()[0].numberFormat).to.deep.equal({
        style: 'percent',
        useGrouping: false,
        notation: 'compact',
      });

      await openEditor('total');
      selectOption('Format', 'Number');
      fireEvent.click(screen.getByRole('switch', { name: 'Thousands separator' }));
      fireEvent.click(getButton('Apply'));
      await microtasks();
      expect(getModel()[0].numberFormat).to.deep.equal({ notation: 'compact' });

      await openEditor('total');
      typeName('Total');
      fireEvent.click(getButton('Apply'));
      await microtasks();
      expect(getModel()[0].numberFormat).to.deep.equal({ notation: 'compact' });
    });

    it('removes the number format property when the format is back to the default', async () => {
      await render(
        <Test
          initialState={{
            computedColumns: {
              model: [define('total', '=price * quantity', { numberFormat: { style: 'percent' } })],
            },
          }}
        />,
      );
      await openEditor('total');
      selectOption('Format', 'Number');
      fireEvent.click(getButton('Apply'));
      await microtasks();
      expect(getModel()[0]).not.to.have.property('numberFormat');
    });

    it('applies on Enter in the formula and in the name field', async () => {
      await render(<Test />);
      await openEditor(null);
      typeName('Total');
      typeFormula('=price * quantity');
      await act(async () => getFormulaEditable().focus());
      fireEvent.keyDown(getFormulaEditable(), { key: 'Enter' });
      await microtasks();
      expect(getModel().map((definition) => definition.field)).to.deep.equal(['total']);

      await openEditor(null);
      typeName('Double');
      typeFormula('=price * 2');
      await act(async () => getNameInput().focus());
      fireEvent.keyDown(getNameInput(), { key: 'Enter' });
      await microtasks();
      expect(getModel().map((definition) => definition.field)).to.deep.equal(['total', 'double']);
    });

    it('does nothing on Enter while the draft is invalid', async () => {
      await render(<Test />);
      await openEditor(null);
      typeFormula('=price *');
      await act(async () => getFormulaEditable().focus());
      fireEvent.keyDown(getFormulaEditable(), { key: 'Enter' });
      await microtasks();
      expect(getModel()).to.deep.equal([]);
      expect(getSidebar().open).to.equal(true);
    });

    it('replaces the draft when a new request arrives while the panel is open', async () => {
      await render(
        <Test
          initialState={{
            computedColumns: {
              model: [total, define('double', '=price * 2', { headerName: 'Double' })],
            },
          }}
        />,
      );
      await openEditor('total');
      typeName('Changed');

      await openEditor('double', { sampleRowId: 2 });
      expect(getNameInput().value).to.equal('Double');
      expect(getPanel()!.querySelector(PREVIEW_SELECTOR)!.textContent).to.include('Row 3');
      expect(getModel()[0].headerName).to.equal('Total');
    });

    it('opens the list when the sidebar is shown without a request', async () => {
      await render(<Test />);
      await act(async () => apiRef.current!.showSidebar(GridSidebarValue.ComputedColumns));
      expect(within(getPanel()!).getByText('Computed columns')).not.to.equal(null);
      expect(within(getPanel()!).getByText('No computed columns yet')).not.to.equal(null);
      expect(within(getPanel()!).queryByText('New computed column')).to.equal(null);
      expect(getPrivateApi().caches.computedColumns.editorRequest).to.equal(null);
    });

    it('does not render the panel when computed columns are disabled', async () => {
      await render(<Test disableComputedColumns />);
      await act(async () => apiRef.current!.showSidebar(GridSidebarValue.ComputedColumns));
      expect(getPanel()).to.equal(null);
    });

    it('focuses the header of the applied column', async () => {
      await render(<Test />);
      await openEditor(null);
      typeName('Total');
      typeFormula('=price * quantity');
      fireEvent.click(getButton('Add column'));
      await microtasks();

      expect(apiRef.current!.state.focus.columnHeader).to.deep.equal({ field: 'total' });
    });

    it('keeps the request index when the model is controlled', async () => {
      function ControlledTest() {
        const [model, setModel] = React.useState<GridComputedColumnsModel>([]);
        return <Test computedColumns={model} onComputedColumnsChange={setModel} />;
      }
      await render(<ControlledTest />);
      await openEditor(null, { columnIndex: 1 });
      typeName('Total');
      typeFormula('=price * quantity');
      fireEvent.click(getButton('Add column'));
      await microtasks();

      expect(getFields()).to.deep.equal(['item', 'total', 'price', 'quantity']);
    });
  });

  describe('cell gestures', () => {
    beforeEach(() => {
      fakePreviewTimers();
    });

    it('opens the editor on double-click with the row as preview row', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      fireEvent.doubleClick(getCell(2, 3));
      await microtasks();

      expect(within(getPanel()!).getByText('Edit computed column')).not.to.equal(null);
      expect(getNameInput().value).to.equal('Total');
      expect(getPanel()!.querySelector(PREVIEW_SELECTOR)!.textContent).to.include('Row 3');
      await advancePreview();
      expect(getPreviewText()).to.equal('8');
    });

    it('opens the editor on Enter and ignores printable keys', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      const cell = getCell(1, 3);
      fireEvent.mouseUp(cell);
      fireEvent.click(cell);
      await act(async () => cell.focus());

      fireEvent.keyDown(cell, { key: 'a' });
      await microtasks();
      expect(getSidebar().open).to.equal(false);
      expect(apiRef.current!.getCellMode(1, 'total')).to.equal('view');

      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      act(() => {
        cell.dispatchEvent(event);
      });
      await microtasks();
      expect(event.defaultPrevented).to.equal(true);
      expect(getSidebar()).to.include({ open: true, value: GridSidebarValue.ComputedColumns });
      expect(getPanel()!.querySelector(PREVIEW_SELECTOR)!.textContent).to.include('Row 2');
    });

    it('does not open the editor on Enter with a modifier', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      const cell = getCell(1, 3);
      fireEvent.mouseUp(cell);
      fireEvent.click(cell);
      await act(async () => cell.focus());

      fireEvent.keyDown(cell, { key: 'Enter', shiftKey: true });
      await microtasks();
      expect(getSidebar().open).to.equal(false);
    });

    it('does not open the editor when the `onCellDoubleClick` or `onCellKeyDown` prop prevents it', async () => {
      const onCellDoubleClick = vi.fn((params, event) => {
        event.defaultMuiPrevented = true;
      });
      const onCellKeyDown = vi.fn((params, event) => {
        event.defaultMuiPrevented = true;
      });
      await render(
        <Test
          initialState={{ computedColumns: { model: [total] } }}
          onCellDoubleClick={onCellDoubleClick}
          onCellKeyDown={onCellKeyDown}
        />,
      );
      fireEvent.doubleClick(getCell(1, 3));
      await microtasks();
      expect(onCellDoubleClick).toHaveBeenCalled();
      expect(getSidebar().open).to.equal(false);

      const cell = getCell(1, 3);
      await act(async () => apiRef.current!.setCellFocus(1, 'total'));
      await act(async () => cell.focus());
      fireEvent.keyDown(cell, { key: 'Enter' });
      await microtasks();
      expect(onCellKeyDown).toHaveBeenCalled();
      expect(getSidebar().open).to.equal(false);
    });

    it('ignores the gestures on data cells', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      fireEvent.doubleClick(getCell(1, 1));
      await microtasks();
      expect(getSidebar().open).to.equal(false);
    });
  });

  describe('list view', () => {
    const openList = async () => {
      await act(async () => apiRef.current!.showSidebar(GridSidebarValue.ComputedColumns));
    };
    const getListItems = () =>
      Array.from(getPanel()!.querySelectorAll(`.${gridClasses.computedColumnsPanelListItem}`));
    const getItemButton = (name: string) =>
      within(getPanel()!).getByRole('button', { name: new RegExp(name) });

    it('lists the definitions in model order with their formula and flags invalid ones', async () => {
      const broken = define('broken', '=nope * 2', { headerName: 'Broken' });
      await render(<Test initialState={{ computedColumns: { model: [total, broken] } }} />);
      await openList();

      const items = getListItems();
      expect(items.map((item) => item.textContent)).to.deep.equal([
        'ƒxTotal=price * quantity',
        'ƒxBroken=nope * 2',
      ]);
      const badges = items.map((item) => item.querySelector('[role="img"]')!);
      expect(badges[0].getAttribute('aria-label')).to.equal('Computed column');
      expect(badges[1].getAttribute('aria-label')).to.equal(
        'Computed column with an invalid formula',
      );
      expect(badges[1].getAttribute('title')).to.equal('Column "nope" does not exist.');
      expect(within(getPanel()!).queryByText('No computed columns yet')).to.equal(null);
    });

    it('adds a column from the list and returns to it with the new item focused', async () => {
      await render(<Test />);
      await openList();
      fireEvent.click(getButton('Add computed column'));
      await microtasks();

      expect(within(getPanel()!).getByText('New computed column')).not.to.equal(null);
      expect(document.activeElement).to.equal(getNameInput());
      typeName('Total');
      typeFormula('=price * quantity');
      fireEvent.click(getButton('Add column'));
      await microtasks();

      expect(getFields()).to.deep.equal(['item', 'price', 'quantity', 'total']);
      expect(getSidebar().open).to.equal(true);
      expect(within(getPanel()!).getByText('Computed columns')).not.to.equal(null);
      expect(getListItems()).to.have.length(1);
      expect(document.activeElement).to.equal(getItemButton('Total'));
      expect(apiRef.current!.state.focus.columnHeader).to.equal(null);
    });

    it('edits a column from its row and returns to the list on Cancel and on Apply', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openList();
      fireEvent.click(getItemButton('Total'));
      await microtasks();

      expect(within(getPanel()!).getByText('Edit computed column')).not.to.equal(null);
      expect(getNameInput().value).to.equal('Total');
      typeName('Changed');
      fireEvent.click(getButton('Cancel'));
      await microtasks();

      expect(getModel()).to.deep.equal([total]);
      expect(getSidebar().open).to.equal(true);
      expect(getListItems()).to.have.length(1);
      expect(document.activeElement).to.equal(getItemButton('Total'));

      fireEvent.click(getItemButton('Total'));
      await microtasks();
      typeName('Amount');
      fireEvent.click(getButton('Apply'));
      await microtasks();

      expect(getModel()[0].headerName).to.equal('Amount');
      expect(getSidebar().open).to.equal(true);
      expect(getListItems()[0].textContent).to.equal('ƒxAmount=price * quantity');
    });

    it('edits and removes a column from the item menu', async () => {
      const tax = define('tax', '=price * 0.2', { headerName: 'Tax' });
      await render(<Test initialState={{ computedColumns: { model: [total, tax] } }} />);
      await openList();
      const menuButtons = within(getPanel()!).getAllByRole('button', {
        name: 'Computed column actions',
      });
      expect(menuButtons).to.have.length(2);

      fireEvent.click(menuButtons[0]);
      fireEvent.click(screen.getByRole('menuitem', { name: 'Edit computed column' }));
      await microtasks();
      expect(within(getPanel()!).getByText('Edit computed column')).not.to.equal(null);
      expect(getNameInput().value).to.equal('Total');

      fireEvent.click(getButton('Back to the list'));
      await microtasks();
      expect(within(getPanel()!).getByText('Computed columns')).not.to.equal(null);

      fireEvent.click(
        within(getPanel()!).getAllByRole('button', { name: 'Computed column actions' })[0],
      );
      fireEvent.click(screen.getByRole('menuitem', { name: 'Remove computed column' }));
      await microtasks();

      expect(getModel()).to.deep.equal([tax]);
      expect(getFields()).to.deep.equal(['item', 'price', 'quantity', 'tax']);
      expect(getListItems()).to.have.length(1);
      expect(document.activeElement).to.equal(getItemButton('Tax'));
    });

    it('goes back to the list from a request-opened editor and discards the draft', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      typeName('Changed');
      fireEvent.click(getButton('Back to the list'));
      await microtasks();

      expect(getModel()).to.deep.equal([total]);
      expect(getSidebar().open).to.equal(true);
      expect(within(getPanel()!).getByText('Computed columns')).not.to.equal(null);
      expect(within(getPanel()!).queryByRole('button', { name: 'Back to the list' })).to.equal(
        null,
      );
    });

    it('closes the panel from a request-opened editor on Apply, Delete and Cancel', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      fireEvent.click(getButton('Apply'));
      await microtasks();
      expect(getSidebar().open).to.equal(false);

      await openEditor('total');
      fireEvent.click(getButton('Delete column'));
      await microtasks();
      expect(getSidebar().open).to.equal(false);
      expect(getModel()).to.deep.equal([]);
    });
  });

  describe('editable: false', () => {
    const locked = define('total', '=price * quantity', { headerName: 'Total', editable: false });
    const tax = define('tax', '=price * 0.2', { headerName: 'Tax' });
    const openList = async () => {
      await act(async () => apiRef.current!.showSidebar(GridSidebarValue.ComputedColumns));
    };
    const getListItems = () =>
      Array.from(getPanel()!.querySelectorAll(`.${gridClasses.computedColumnsPanelListItem}`));
    const getItemButton = (name: string) =>
      within(getPanel()!).getByRole('button', { name: new RegExp(name) });
    const queryPanelButton = (name: string) => within(getPanel()!).queryByRole('button', { name });

    // The editor of a locked definition: everything shown, nothing editable.
    const expectReadOnlyEditor = () => {
      const panel = within(getPanel()!);
      expect(panel.getByText('View computed column')).not.to.equal(null);
      expect(panel.getByText('This computed column cannot be edited.')).not.to.equal(null);
      expect(getNameInput().value).to.equal('Total');
      expect(getNameInput().readOnly).to.equal(true);
      expect(getFieldInput().value).to.equal('total');
      const formula = getFormulaEditable();
      expect(formula.textContent).to.equal('=price * quantity');
      expect(formula.getAttribute('contenteditable')).to.equal('false');
      expect(formula.getAttribute('aria-readonly')).to.equal('true');
      expect(formula.getAttribute('role')).to.equal('textbox');
      expect(getTypeSelect().getAttribute('aria-disabled')).to.equal('true');
      expect(panel.queryByText('Insert')).to.equal(null);
      expect(queryPanelButton('Close')).not.to.equal(null);
      expect(queryPanelButton('Cancel')).to.equal(null);
      expect(queryPanelButton('Apply')).to.equal(null);
      expect(queryPanelButton('Delete column')).to.equal(null);
    };

    it('shows "View computed column" without "Remove" in the column menu, and opens the read-only editor', async () => {
      fakePreviewTimers();
      await render(<Test initialState={{ computedColumns: { model: [locked] } }} />);
      await act(async () => apiRef.current!.showColumnMenu('total'));

      expect(screen.queryByRole('menuitem', { name: 'Edit computed column' })).to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'Remove computed column' })).to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).not.to.equal(null);

      fireEvent.click(screen.getByRole('menuitem', { name: 'View computed column' }));
      await microtasks();
      expectReadOnlyEditor();
      // The read-only formula cannot take the focus: the name does.
      expect(document.activeElement).to.equal(getNameInput());
      await advancePreview();
      expect(getPreviewText()).to.equal('6');
    });

    it('treats an absent flag and `editable: true` as editable', async () => {
      const unlocked = { ...tax, editable: true };
      fakePreviewTimers();
      await render(<Test initialState={{ computedColumns: { model: [total, unlocked] } }} />);
      const expectEditableMenu = async (field: string) => {
        await act(async () => apiRef.current!.showColumnMenu(field));
        expect(screen.queryByRole('menuitem', { name: 'Edit computed column' })).not.to.equal(null);
        expect(screen.queryByRole('menuitem', { name: 'Remove computed column' })).not.to.equal(
          null,
        );
        expect(screen.queryByRole('menuitem', { name: 'View computed column' })).to.equal(null);
        await act(async () => apiRef.current!.hideColumnMenu());
        // The closing menu stays in the DOM until the timer of its exit transition fires.
        await act(async () => {
          await vi.runOnlyPendingTimersAsync();
        });
        expect(screen.queryByRole('menu')).to.equal(null);
      };
      await expectEditableMenu('total');
      await expectEditableMenu('tax');

      await openEditor('tax');
      expect(within(getPanel()!).getByText('Edit computed column')).not.to.equal(null);
      expect(getNameInput().readOnly).to.equal(false);
      expect(getFormulaEditable().getAttribute('contenteditable')).to.equal('true');
      expect(queryPanelButton('Apply')).not.to.equal(null);
      expect(queryPanelButton('Delete column')).not.to.equal(null);
    });

    it('opens the read-only editor from a double-click and from Enter on a cell', async () => {
      await render(<Test initialState={{ computedColumns: { model: [locked] } }} />);
      fireEvent.doubleClick(getCell(2, 3));
      await microtasks();
      expectReadOnlyEditor();
      expect(getPanel()!.querySelector(PREVIEW_SELECTOR)!.textContent).to.include('Row 3');

      fireEvent.click(getButton('Close'));
      await microtasks();
      expect(getSidebar().open).to.equal(false);

      const cell = getCell(1, 3);
      await act(async () => apiRef.current!.setCellFocus(1, 'total'));
      await act(async () => cell.focus());
      fireEvent.keyDown(cell, { key: 'Enter' });
      await microtasks();
      expectReadOnlyEditor();
    });

    it('opens the read-only editor from `showComputedColumnEditor()` without a warning', async () => {
      await render(<Test initialState={{ computedColumns: { model: [locked] } }} />);
      await openEditor('total');
      expectReadOnlyEditor();
    });

    it('marks a locked item in the list without its menu and opens it read-only', async () => {
      await render(<Test initialState={{ computedColumns: { model: [locked, tax] } }} />);
      await openList();

      const items = getListItems();
      const readOnlyMarks = items.map((item) =>
        item.querySelector('[role="img"][aria-label="Read-only"]'),
      );
      expect(readOnlyMarks[0]).not.to.equal(null);
      expect(readOnlyMarks[1]).to.equal(null);
      expect(
        within(items[0] as HTMLElement).queryByRole('button', { name: 'Computed column actions' }),
      ).to.equal(null);
      expect(
        within(items[1] as HTMLElement).queryByRole('button', { name: 'Computed column actions' }),
      ).not.to.equal(null);

      fireEvent.click(getItemButton('Total'));
      await microtasks();
      expectReadOnlyEditor();

      fireEvent.click(getButton('Close'));
      await microtasks();
      expect(getSidebar().open).to.equal(true);
      expect(getListItems()).to.have.length(2);
      expect(document.activeElement).to.equal(getItemButton('Total'));
    });

    it('applies nothing on Enter or Ctrl+Enter, and closes on Escape', async () => {
      const onComputedColumnsChange = vi.fn();
      await render(
        <Test
          initialState={{ computedColumns: { model: [locked] } }}
          onComputedColumnsChange={onComputedColumnsChange}
        />,
      );
      await openEditor('total');
      // A read-only input still receives the keys (the editor does not change it).
      fireEvent.change(getNameInput(), { target: { value: 'Changed' } });
      fireEvent.keyDown(getNameInput(), { key: 'Enter' });
      await microtasks();
      fireEvent.keyDown(getNameInput(), { key: 'Enter', ctrlKey: true });
      await microtasks();
      fireEvent.keyDown(getNameInput(), { key: 'Enter', metaKey: true });
      await microtasks();

      expect(onComputedColumnsChange).not.toHaveBeenCalled();
      expect(getModel()).to.deep.equal([locked]);
      expect(getSidebar().open).to.equal(true);

      fireEvent.keyDown(getNameInput(), { key: 'Escape' });
      await microtasks();
      expect(getSidebar().open).to.equal(false);
      expect(getModel()).to.deep.equal([locked]);
    });

    it('leaves no way to change the model with the read-only recipe', async () => {
      const lockedTax = { ...tax, editable: false };
      await render(
        <Test
          showToolbar
          initialState={{ computedColumns: { model: [locked, lockedTax] } }}
          slotProps={{
            toolbar: { showComputedColumnsButton: false },
            columnMenu: { slots: { columnMenuComputedColumnItem: null } },
          }}
          onCellDoubleClick={(params, event) => {
            if (params.colDef.computed) {
              event.defaultMuiPrevented = true;
            }
          }}
          onCellKeyDown={(params, event) => {
            if (params.colDef.computed && event.key === 'Enter') {
              event.defaultMuiPrevented = true;
            }
          }}
        />,
      );
      expect(screen.queryByRole('button', { name: 'Computed columns' })).to.equal(null);
      await act(async () => apiRef.current!.showColumnMenu('price'));
      expect(screen.queryByRole('menuitem', { name: 'Add computed column' })).to.equal(null);
      await act(async () => apiRef.current!.showColumnMenu('total'));
      expect(screen.queryByRole('menuitem', { name: 'View computed column' })).to.equal(null);
      await act(async () => apiRef.current!.hideColumnMenu());

      fireEvent.doubleClick(getCell(1, 3));
      await microtasks();
      const cell = getCell(1, 3);
      await act(async () => apiRef.current!.setCellFocus(1, 'total'));
      await act(async () => cell.focus());
      fireEvent.keyDown(cell, { key: 'Enter' });
      await microtasks();
      expect(getSidebar().open).to.equal(false);
      expect(getModel()).to.deep.equal([locked, lockedTax]);
    });

    it('keeps the API working on a locked definition', async () => {
      await render(<Test initialState={{ computedColumns: { model: [locked, tax] } }} />);
      await act(async () =>
        apiRef.current!.updateComputedColumn('total', { formula: '=price + quantity' }),
      );
      expect(getModel()[0]).to.deep.equal({ ...locked, formula: '=price + quantity' });
      expect([0, 1, 2].map((id) => apiRef.current!.getCellValue(id, 'total'))).to.deep.equal([
        5, 15, 6,
      ]);

      await act(async () => apiRef.current!.removeComputedColumn('total'));
      expect(getModel()).to.deep.equal([tax]);
      expect(getFields()).to.deep.equal(['item', 'price', 'quantity', 'tax']);
    });

    it('keeps the flag of every definition through a user edit', async () => {
      const unlocked = { ...tax, editable: true };
      const other = define('other', '=quantity * 2', { headerName: 'Other', editable: false });
      await render(
        <Test initialState={{ computedColumns: { model: [unlocked, total, other] } }} />,
      );
      await openEditor('tax');
      typeFormula('=price * 0.3');
      fireEvent.click(getButton('Apply'));
      await microtasks();
      await openEditor('total');
      typeName('Amount');
      fireEvent.click(getButton('Apply'));
      await microtasks();

      expect(getModel()).to.deep.equal([
        { ...unlocked, formula: '=price * 0.3' },
        { ...total, headerName: 'Amount' },
        other,
      ]);
    });

    it('keeps the flag through `exportState()` and `restoreState()`', async () => {
      await render(<Test initialState={{ computedColumns: { model: [locked, tax] } }} />);
      const exported = apiRef.current!.exportState();
      expect(exported.computedColumns!.model).to.deep.equal([locked, tax]);

      await act(async () => apiRef.current!.setComputedColumns([]));
      await act(async () => apiRef.current!.restoreState(exported));
      expect(getModel()).to.deep.equal([locked, tax]);

      await openEditor('total');
      expectReadOnlyEditor();
    });

    it('switches an open editor to read-only and drops the draft when the column is locked', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      typeName('Draft name');
      // The formula takes the focus on open, and cannot keep it once read-only.
      expect(document.activeElement).to.equal(getFormulaEditable());

      await act(async () => apiRef.current!.updateComputedColumn('total', { editable: false }));
      await microtasks();
      expectReadOnlyEditor();
      // The focus stays in the panel.
      expect(document.activeElement).to.equal(getButton('Close'));

      // A locked definition changed from code shows as it is now.
      await act(async () =>
        apiRef.current!.updateComputedColumn('total', { formula: '=price + quantity' }),
      );
      await microtasks();
      expect(getFormulaEditable().textContent).to.equal('=price + quantity');

      // Unlocked again: the editor starts from the current definition.
      await act(async () => apiRef.current!.updateComputedColumn('total', { editable: undefined }));
      await microtasks();
      expect(within(getPanel()!).getByText('Edit computed column')).not.to.equal(null);
      expect(getNameInput().readOnly).to.equal(false);
      expect(getFormulaEditable().textContent).to.equal('=price + quantity');
      typeName('Amount');
      fireEvent.click(getButton('Apply'));
      await microtasks();
      expect(getModel()).to.deep.equal([
        { ...total, headerName: 'Amount', formula: '=price + quantity' },
      ]);
    });

    it('keeps the focus in the panel when a lock removes the focused control', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      await act(async () => getButton('Apply').focus());
      expect(document.activeElement).to.equal(getButton('Apply'));

      await act(async () => apiRef.current!.updateComputedColumn('total', { editable: false }));
      await microtasks();
      expectReadOnlyEditor();
      expect(document.activeElement).to.equal(getButton('Close'));
    });

    it('does not move the focus into the panel on a lock when the editor does not have it', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      await act(async () => (document.activeElement as HTMLElement).blur());
      expect(document.activeElement).to.equal(document.body);

      await act(async () => apiRef.current!.updateComputedColumn('total', { editable: false }));
      await microtasks();
      expectReadOnlyEditor();
      expect(document.activeElement).to.equal(document.body);
    });

    it('leaves the focus alone when a locked definition changes', async () => {
      await render(<Test initialState={{ computedColumns: { model: [locked] } }} />);
      await openEditor('total');
      expect(document.activeElement).to.equal(getNameInput());
      expect(getNameInput().getAttribute('aria-describedby')).to.equal(
        within(getPanel()!).getByText('This computed column cannot be edited.').id,
      );

      await act(async () =>
        apiRef.current!.updateComputedColumn('total', { formula: '=price + quantity' }),
      );
      await microtasks();
      expect(getFormulaEditable().textContent).to.equal('=price + quantity');
      expect(document.activeElement).to.equal(getNameInput());
    });

    it('updates the open column menu when the column is locked or unlocked', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await act(async () => apiRef.current!.showColumnMenu('total'));
      expect(screen.queryByRole('menuitem', { name: 'Remove computed column' })).not.to.equal(null);

      await act(async () => apiRef.current!.updateComputedColumn('total', { editable: false }));
      expect(screen.queryByRole('menuitem', { name: 'Remove computed column' })).to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'View computed column' })).not.to.equal(null);

      await act(async () => apiRef.current!.updateComputedColumn('total', { editable: true }));
      expect(screen.queryByRole('menuitem', { name: 'Remove computed column' })).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: 'Edit computed column' })).not.to.equal(null);
    });
  });

  describe('toolbar trigger', () => {
    const getTrigger = () => screen.queryByRole('button', { name: 'Computed columns' });
    const expectControlsSidebar = (trigger: HTMLElement) => {
      const sidebar = document.querySelector<HTMLElement>(`.${gridClasses.sidebar}`)!;
      expect(trigger.getAttribute('aria-expanded')).to.equal('true');
      expect(sidebar.id).not.to.equal('');
      expect(trigger.getAttribute('aria-controls')).to.equal(sidebar.id);
      expect(document.getElementById(sidebar.id)).to.equal(sidebar);
    };

    it('toggles the panel and reports aria-expanded/aria-controls', async () => {
      await render(<Test showToolbar />);
      const trigger = getTrigger()!;
      expect(trigger).not.to.equal(null);
      expect(trigger.getAttribute('aria-expanded')).to.equal(null);

      fireEvent.click(trigger);
      await microtasks();
      expect(getSidebar().open).to.equal(true);
      expect(getSidebar().value).to.equal(GridSidebarValue.ComputedColumns);
      expect(within(getPanel()!).getByText('No computed columns yet')).not.to.equal(null);
      expect(trigger.getAttribute('aria-expanded')).to.equal('true');
      const sidebar = document.querySelector<HTMLElement>(`.${gridClasses.sidebar}`)!;
      expect(trigger.getAttribute('aria-controls')).to.equal(sidebar.id);
      expect(sidebar.getAttribute('aria-labelledby')).to.equal(trigger.id);

      fireEvent.click(trigger);
      await microtasks();
      expect(getSidebar().open).to.equal(false);
      expect(trigger.getAttribute('aria-expanded')).to.equal(null);
    });

    it('keeps the ids of the sidebar when the panel is shown again from the API', async () => {
      await render(<Test showToolbar initialState={{ computedColumns: { model: [total] } }} />);
      const trigger = getTrigger()!;
      fireEvent.click(trigger);
      await microtasks();
      const sidebar = document.querySelector<HTMLElement>(`.${gridClasses.sidebar}`)!;
      expect(trigger.getAttribute('aria-controls')).to.equal(sidebar.id);

      // The column menu's "Edit computed column" opens the editor through the API.
      await openEditor('total');
      expect(getSidebar().open).to.equal(true);
      expect(getNameInput().value).to.equal('Total');
      expect(sidebar.id).to.equal(trigger.getAttribute('aria-controls'));
      expect(document.getElementById(trigger.getAttribute('aria-controls')!)).to.equal(sidebar);
      expect(sidebar.getAttribute('aria-labelledby')).to.equal(trigger.id);
    });

    it('points at the panel opened through the API before the trigger is used', async () => {
      await render(<Test showToolbar initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      expect(getNameInput().value).to.equal('Total');
      expectControlsSidebar(getTrigger()!);
    });

    it('points at the panel opened from the column menu or a cell', async () => {
      await render(<Test showToolbar initialState={{ computedColumns: { model: [total] } }} />);
      await act(async () => apiRef.current!.showColumnMenu('total'));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Edit computed column' }));
      await microtasks();
      expect(getNameInput().value).to.equal('Total');
      expectControlsSidebar(getTrigger()!);

      fireEvent.click(getButton('Close computed columns panel'));
      await microtasks();
      expect(getSidebar().open).to.equal(false);

      fireEvent.doubleClick(getCell(1, 3));
      await microtasks();
      expect(getNameInput().value).to.equal('Total');
      expectControlsSidebar(getTrigger()!);
    });

    it('points at the panel reopened through the API after the trigger closed it', async () => {
      await render(<Test showToolbar initialState={{ computedColumns: { model: [total] } }} />);
      const trigger = getTrigger()!;
      fireEvent.click(trigger);
      await microtasks();
      expectControlsSidebar(trigger);
      fireEvent.click(trigger);
      await microtasks();
      expect(getSidebar().open).to.equal(false);

      await openEditor('total');
      expectControlsSidebar(trigger);
      // Not labelled by the trigger: closing the panel focuses what opened it this time.
      expect(getSidebar().labelId).to.equal(undefined);
    });

    it('points at the panel that replaced the pivot panel', async () => {
      await render(<Test showToolbar initialState={{ computedColumns: { model: [total] } }} />);
      const pivotTrigger = screen.getByRole('button', { name: 'Pivot' });
      fireEvent.click(pivotTrigger);
      await microtasks();
      expect(getSidebar().value).to.equal(GridSidebarValue.Pivot);
      // The open sidebar has an id, but it is not the computed columns panel.
      expect(getTrigger()!.getAttribute('aria-controls')).to.equal(null);

      await openEditor('total');
      expect(getSidebar().value).to.equal(GridSidebarValue.ComputedColumns);
      expectControlsSidebar(getTrigger()!);
      expect(pivotTrigger.getAttribute('aria-expanded')).to.equal(null);
      expect(pivotTrigger.getAttribute('aria-controls')).to.equal(null);
    });

    it('keeps the ids of a custom trigger when the panel is shown again', async () => {
      await render(<Test showToolbar initialState={{ computedColumns: { model: [total] } }} />);
      await act(async () =>
        apiRef.current!.showSidebar(
          GridSidebarValue.ComputedColumns,
          'custom-panel',
          'custom-trigger',
        ),
      );
      await openEditor('total');
      expect(getSidebar().sidebarId).to.equal('custom-panel');
      expect(getSidebar().labelId).to.equal('custom-trigger');
      expectControlsSidebar(getTrigger()!);
    });

    it('leaves aria-controls out when the panel was opened without an id', async () => {
      await render(<Test showToolbar />);
      await act(async () => apiRef.current!.showSidebar(GridSidebarValue.ComputedColumns));
      const trigger = getTrigger()!;
      expect(trigger.getAttribute('aria-expanded')).to.equal('true');
      expect(trigger.getAttribute('aria-controls')).to.equal(null);
    });

    it('gives each grid its own panel id', async () => {
      let otherApiRef: RefObject<GridApi | null> = { current: null };
      function Other() {
        otherApiRef = useGridApiRef();
        return (
          <div style={{ width: 900, height: 500 }}>
            <DataGridPremium {...baselineProps} apiRef={otherApiRef} showToolbar />
          </div>
        );
      }
      await render(
        <React.Fragment>
          <Test showToolbar />
          <Other />
        </React.Fragment>,
      );
      await openEditor(null);
      await act(async () => otherApiRef.current!.showComputedColumnEditor(null));
      const [trigger, otherTrigger] = screen.getAllByRole('button', { name: 'Computed columns' });
      const [sidebar, otherSidebar] = Array.from(
        document.querySelectorAll<HTMLElement>(`.${gridClasses.sidebar}`),
      );
      expect(sidebar.id).not.to.equal(otherSidebar.id);
      expect(trigger.getAttribute('aria-controls')).to.equal(sidebar.id);
      expect(otherTrigger.getAttribute('aria-controls')).to.equal(otherSidebar.id);
    });

    it('exports the sidebar without the ids of its elements', async () => {
      await render(<Test showToolbar initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      expect(getSidebar().sidebarId).not.to.equal(undefined);
      expect(apiRef.current!.exportState().sidebar).to.deep.equal({
        open: true,
        value: GridSidebarValue.ComputedColumns,
      });

      fireEvent.click(getButton('Close computed columns panel'));
      await microtasks();
      fireEvent.click(getTrigger()!);
      await microtasks();
      expect(getSidebar().labelId).to.equal(getTrigger()!.id);
      expect(apiRef.current!.exportState().sidebar).to.deep.equal({
        open: true,
        value: GridSidebarValue.ComputedColumns,
      });
    });

    it('drops the ids of a panel restored closed', async () => {
      await render(<Test showToolbar initialState={{ computedColumns: { model: [total] } }} />);
      fireEvent.click(getTrigger()!);
      await microtasks();
      await act(async () =>
        apiRef.current!.restoreState({
          sidebar: { open: false, value: GridSidebarValue.ComputedColumns },
        }),
      );
      expect(getSidebar().sidebarId).to.equal(undefined);
      expect(getSidebar().labelId).to.equal(undefined);

      // Opened from the API, the panel is not labelled by the trigger, which it would focus on close.
      await openEditor('total');
      expectControlsSidebar(getTrigger()!);
      expect(getSidebar().labelId).to.equal(undefined);
    });

    it('keeps the ids of the open panel when the grid restores its own state', async () => {
      await render(<Test showToolbar initialState={{ computedColumns: { model: [total] } }} />);
      const trigger = getTrigger()!;
      fireEvent.click(trigger);
      await microtasks();
      const sidebar = document.querySelector<HTMLElement>(`.${gridClasses.sidebar}`)!;

      await act(async () => apiRef.current!.restoreState(apiRef.current!.exportState()));
      expectControlsSidebar(trigger);
      expect(sidebar.getAttribute('aria-labelledby')).to.equal(trigger.id);

      // Turning pivoting off restores the state exported when it was turned on.
      expect(() => {
        act(() => apiRef.current!.setPivotActive(true));
      }).toWarnDev([
        'MUI X Data Grid: Computed columns are not supported while pivoting is active.',
      ]);
      await microtasks();
      await act(async () => apiRef.current!.setPivotActive(false));
      expect(getSidebar().value).to.equal(GridSidebarValue.ComputedColumns);
      expectControlsSidebar(getTrigger()!);
      expect(
        document
          .querySelector<HTMLElement>(`.${gridClasses.sidebar}`)!
          .getAttribute('aria-labelledby'),
      ).to.equal(getTrigger()!.id);
    });

    it('is hidden while pivoting is active and the editor cannot be opened', async () => {
      expect(() => {
        originalRender(
          <Test
            showToolbar
            initialState={{
              computedColumns: { model: [total] },
              pivoting: {
                enabled: true,
                model: { rows: [{ field: 'item' }], columns: [], values: [] },
              },
            }}
          />,
        );
      }).toWarnDev([
        'MUI X Data Grid: Computed columns are not supported while pivoting is active.',
      ]);
      await microtasks();
      expect(getTrigger()).to.equal(null);
      expect(() => {
        act(() => apiRef.current!.showComputedColumnEditor('total'));
      }).toWarnDev([
        'MUI X Data Grid: `showComputedColumnEditor()` was called while pivoting is active',
      ]);
      expect(getSidebar().open).to.equal(false);

      await act(async () => apiRef.current!.setPivotActive(false));
      expect(getTrigger()).not.to.equal(null);
      await openEditor('total');
      expect(getSidebar().open).to.equal(true);
    });

    it('is hidden when computed columns are not available', async () => {
      const { unmount } = await render(<Test showToolbar featureDependencies={undefined} />);
      expect(getTrigger()).to.equal(null);
      unmount();

      const view = await render(<Test showToolbar disableComputedColumns />);
      expect(getTrigger()).to.equal(null);
      view.unmount();

      await render(<Test showToolbar disableFormulas />);
      expect(getTrigger()).to.equal(null);
    });

    it('is hidden with `slotProps.toolbar.showComputedColumnsButton: false` while the column menu and the cells still open the panel', async () => {
      await render(
        <Test
          showToolbar
          slotProps={{ toolbar: { showComputedColumnsButton: false } }}
          initialState={{ computedColumns: { model: [total] } }}
        />,
      );
      expect(getTrigger()).to.equal(null);
      expect(screen.queryByRole('button', { name: 'Columns' })).not.to.equal(null);

      await act(async () => apiRef.current!.showColumnMenu('total'));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Edit computed column' }));
      await microtasks();
      expect(getSidebar().open).to.equal(true);
      expect(getNameInput().value).to.equal('Total');
      expect(getTrigger()).to.equal(null);

      fireEvent.click(getButton('Close computed columns panel'));
      await microtasks();
      expect(getSidebar().open).to.equal(false);

      fireEvent.doubleClick(getCell(1, 3));
      await microtasks();
      expect(getSidebar().open).to.equal(true);
      expect(getNameInput().value).to.equal('Total');
    });

    it('is shown when `showComputedColumnsButton` is `true` or not set', async () => {
      const { setProps } = await render(
        <Test showToolbar slotProps={{ toolbar: { showComputedColumnsButton: false } }} />,
      );
      expect(getTrigger()).to.equal(null);

      setProps({ slotProps: { toolbar: { showComputedColumnsButton: true } } });
      await microtasks();
      expect(getTrigger()).not.to.equal(null);

      setProps({ slotProps: { toolbar: { showComputedColumnsButton: false } } });
      await microtasks();
      expect(getTrigger()).to.equal(null);

      setProps({ slotProps: { toolbar: {} } });
      await microtasks();
      expect(getTrigger()).not.to.equal(null);
    });

    it('returns the focus to the trigger when the panel closes', async () => {
      await render(<Test showToolbar />);
      const trigger = getTrigger()!;
      await act(async () => trigger.focus());
      fireEvent.click(trigger);
      await microtasks();
      fireEvent.click(getButton('Add computed column'));
      await microtasks();
      expect(document.activeElement).to.equal(getNameInput());

      fireEvent.click(getButton('Close computed columns panel'));
      await microtasks();
      expect(getSidebar().open).to.equal(false);
      expect(document.activeElement).to.equal(trigger);
    });
  });

  describe('focus return', () => {
    it('focuses the column header again when a menu-opened editor is cancelled', async () => {
      await render(<Test />);
      await act(async () => apiRef.current!.showColumnMenu('price'));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Add computed column' }));
      await microtasks();
      expect(document.activeElement).to.equal(getNameInput());

      fireEvent.click(getButton('Cancel'));
      await microtasks();
      expect(getSidebar().open).to.equal(false);
      expect(apiRef.current!.state.focus.columnHeader).to.deep.equal({ field: 'price' });
      expect(document.activeElement!.closest(`.${gridClasses.columnHeader}`)).not.to.equal(null);
      expect(document.activeElement!.closest('[data-field]')!.getAttribute('data-field')).to.equal(
        'price',
      );
    });

    it('focuses the cell again when a gesture-opened editor is closed', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      const cell = getCell(1, 3);
      fireEvent.mouseUp(cell);
      fireEvent.click(cell);
      await act(async () => cell.focus());
      fireEvent.doubleClick(cell);
      await microtasks();
      expect(document.activeElement).to.equal(getFormulaEditable());

      fireEvent.click(getButton('Close computed columns panel'));
      await microtasks();
      expect(getSidebar().open).to.equal(false);
      expect(apiRef.current!.state.focus.cell).to.deep.equal({ id: 1, field: 'total' });
      expect(document.activeElement).to.equal(getCell(1, 3));
    });
  });

  describe('preview row', () => {
    beforeEach(() => {
      fakePreviewTimers();
    });

    it('follows the focused cell and keeps the last row when focus leaves the cells', async () => {
      await render(<Test />);
      await openEditor(null);
      typeFormula('=price * quantity');
      expect(getPreviewRowLabel()).to.equal('Row 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('6');

      await focusCell(2, 'price');
      expect(getPreviewRowLabel()).to.equal('Row 3');
      await advancePreview();
      expect(getPreviewText()).to.equal('8');

      await act(async () => getNameInput().focus());
      expect(getPreviewRowLabel()).to.equal('Row 3');
      expect(apiRef.current!.state.focus.cell).to.deep.equal({ id: 2, field: 'price' });
    });

    it('keeps the sample row of the request over a cell focused before', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await focusCell(0, 'price');
      await openEditor('total', { sampleRowId: 2 });
      expect(getPreviewRowLabel()).to.equal('Row 3');
    });

    it('acquires a preview row when rows arrive in an initially empty grid', async () => {
      const { setProps } = await render(
        <Test rows={[]} initialState={{ computedColumns: { model: [total] } }} />,
      );
      await openEditor('total');
      expect(getPreviewRowLabel()).to.equal('No rows to preview');

      setProps({ rows: baselineProps.rows });
      await microtasks();
      expect(getPreviewRowLabel()).to.equal('Row 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('6');
    });

    it('acquires a preview row again after the grid was emptied', async () => {
      const { setProps } = await render(
        <Test initialState={{ computedColumns: { model: [total] } }} />,
      );
      await openEditor('total', { sampleRowId: 1 });
      await advancePreview();
      expect(getPreviewText()).to.equal('50');

      setProps({ rows: [] });
      await microtasks();
      expect(getPreviewRowLabel()).to.equal('No rows to preview');
      expect(getPreviewText()).to.equal('');

      setProps({ rows: baselineProps.rows });
      await microtasks();
      expect(getPreviewRowLabel()).to.equal('Row 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('6');
    });

    it('falls back to the first data row when the preview row is removed', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total', { sampleRowId: 0 });
      await advancePreview();
      expect(getPreviewText()).to.equal('6');

      await act(async () => apiRef.current!.updateRows([{ id: 0, _action: 'delete' }]));
      expect(getPreviewRowLabel()).to.equal('Row 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('50');
    });
  });

  describe('preview invalidation', () => {
    beforeEach(() => {
      fakePreviewTimers();
    });

    const createProbe = () => {
      const apply = vi.fn((args: any[]) => args[0]);
      const PROBE = { name: 'PROBE', minArgs: 1, maxArgs: 1, apply };
      return { apply, PROBE, functions: () => ({ ...GRID_FORMULA_FUNCTIONS, PROBE }) as any };
    };

    const formulaColumns: DataGridPremiumProps['columns'] = [
      { field: 'price', type: 'number' },
      { field: 'net', type: 'number', allowFormulas: true, editable: true },
    ];

    it('follows the data of the preview row updated through `updateRows`', async () => {
      await render(<Test />);
      await openEditor(null);
      typeFormula('=price * quantity');
      await advancePreview();
      expect(getPreviewText()).to.equal('6');

      await act(async () => apiRef.current!.updateRows([{ id: 0, quantity: 7 }]));
      await advancePreview();
      expect(getPreviewText()).to.equal('14');
    });

    it('follows a `rows` prop replaced with the same row id', async () => {
      const { setProps } = await render(<Test />);
      await openEditor(null);
      typeFormula('=price * quantity');
      await advancePreview();
      expect(getPreviewText()).to.equal('6');

      setProps({
        rows: baselineProps.rows!.map((row) => (row.id === 0 ? { ...row, quantity: 7 } : row)),
      });
      await advancePreview();
      expect(getPreviewText()).to.equal('14');
    });

    it('follows a referenced computed column whose formula changes through the API', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor(null);
      typeFormula('=total + 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('7');

      await act(async () =>
        apiRef.current!.updateComputedColumn('total', { formula: '=price + quantity' }),
      );
      await advancePreview();
      expect(getPreviewText()).to.equal('6');
    });

    it('follows a referenced formula cell re-evaluated without a change of the preview row', async () => {
      await render(
        <Test
          columns={formulaColumns}
          rows={[
            { id: 0, price: 2, net: '=price + 1' },
            { id: 1, price: 10, net: '=REF(COLUMN("net"), ROW(0)) * 2' },
          ]}
        />,
      );
      await openEditor(null, { sampleRowId: 1 });
      typeFormula('=net * 2');
      await advancePreview();
      expect(getPreviewText()).to.equal('12');

      // Row 1 is not updated: its formula cell changes through its dependency on row 0,
      // and no stored computed column references `net`.
      const previewRow = apiRef.current!.getRow(1);
      await act(async () => apiRef.current!.updateRows([{ id: 0, price: 4 }]));
      expect(apiRef.current!.getRow(1)).to.equal(previewRow);
      await advancePreview();
      expect(getPreviewText()).to.equal('20');
    });

    it('follows a function of the registry that is replaced', async () => {
      const boost = (factor: number) => ({
        ...GRID_FORMULA_FUNCTIONS,
        BOOST: {
          name: 'BOOST',
          minArgs: 1,
          maxArgs: 1,
          apply: (args: any[]) => (args[0] as number) * factor,
        },
      });
      const { setProps } = await render(<Test formulaFunctions={boost(2) as any} />);
      await openEditor(null);
      typeFormula('=BOOST(price)');
      await advancePreview();
      expect(getPreviewText()).to.equal('4');

      setProps({ formulaFunctions: boost(3) });
      await advancePreview();
      expect(getPreviewText()).to.equal('6');
    });

    it('follows a referenced column whose `valueGetter` is replaced before any computed column exists', async () => {
      const { setProps } = await render(<Test />);
      await openEditor(null);
      typeFormula('=price * 2');
      await advancePreview();
      expect(getPreviewText()).to.equal('4');

      setProps({
        columns: [
          { field: 'item' },
          { field: 'price', type: 'number', valueGetter: (value: number) => value * 10 },
          { field: 'quantity', type: 'number' },
        ],
      });
      await advancePreview();
      expect(getPreviewText()).to.equal('40');
    });

    it('does not evaluate again when an equivalent inline `formulaFunctions` map is passed', async () => {
      const probe = createProbe();
      const { setProps } = await render(<Test formulaFunctions={probe.functions()} />);
      await openEditor(null);
      typeFormula('=PROBE(price)');
      await advancePreview();
      expect(getPreviewText()).to.equal('2');
      const calls = probe.apply.mock.calls.length;

      setProps({ formulaFunctions: probe.functions() });
      // Right after the change, an evaluation it scheduled would not have run yet.
      await advancePreview();
      expect(probe.apply.mock.calls.length).to.equal(calls);
    });

    it('does not evaluate again when another row is updated', async () => {
      const probe = createProbe();
      await render(<Test formulaFunctions={probe.functions()} />);
      await openEditor(null);
      typeFormula('=PROBE(price)');
      await advancePreview();
      expect(getPreviewText()).to.equal('2');
      const calls = probe.apply.mock.calls.length;

      await act(async () => apiRef.current!.updateRows([{ id: 1, price: 11 }]));
      await advancePreview();
      expect(probe.apply.mock.calls.length).to.equal(calls);
    });

    it('does not evaluate again when a formula cell of another row is re-evaluated', async () => {
      const probe = createProbe();
      await render(
        <Test
          formulaFunctions={probe.functions()}
          columns={formulaColumns}
          rows={[
            { id: 0, price: 2, net: '=price + 1' },
            { id: 1, price: 10, net: '=price + 1' },
          ]}
        />,
      );
      await openEditor(null, { sampleRowId: 0 });
      typeFormula('=PROBE(net)');
      await advancePreview();
      expect(getPreviewText()).to.equal('3');
      const calls = probe.apply.mock.calls.length;

      await act(async () => apiRef.current!.updateRows([{ id: 1, price: 11 }]));
      expect(getCell(1, 1).textContent).to.equal('12');
      await advancePreview();
      expect(probe.apply.mock.calls.length).to.equal(calls);
    });
  });

  describe('preview of the applied draft', () => {
    beforeEach(() => {
      fakePreviewTimers();
    });

    const cycleProps: Partial<DataGridPremiumProps> = {
      columns: [
        { field: 'price', type: 'number' },
        { field: 'qty', type: 'number', allowFormulas: true, editable: true },
      ],
      rows: [
        { id: 1, price: 10, qty: '=total' },
        { id: 2, price: 5, qty: 3 },
      ],
      initialState: {
        computedColumns: {
          model: [define('total', '=price * 2'), define('double', '=total * 2')],
        },
      },
    };

    it('shows #CYCLE! for a draft reading a computed column that depends on the edited one', async () => {
      await render(<Test {...cycleProps} />);
      await openEditor('total', { sampleRowId: 2 });
      typeFormula('=double + 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('#CYCLE!');
      expect(getValidationMessages()).to.deep.equal([
        'Circular reference: total → double → total.',
      ]);
    });

    it('shows #REF! for a positional reference', async () => {
      await render(<Test {...cycleProps} />);
      await openEditor('total', { sampleRowId: 2 });
      typeFormula('=SUM(COLUMN_VALUES("price"))');
      await advancePreview();
      expect(getPreviewText()).to.equal('#REF!');
    });

    it('reports a cycle closed through a cell formula and shows #CYCLE! in its row only', async () => {
      await render(<Test {...cycleProps} />);
      await openEditor('total', { sampleRowId: 1 });
      typeFormula('=qty + 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('#CYCLE!');
      expect(getValidationMessages()).to.deep.equal(['Circular reference: total → qty → total.']);
      expect(getButton('Apply')).to.have.property('disabled', true);

      await focusCell(2, 'price');
      await advancePreview();
      expect(getPreviewText()).to.equal('4');
    });

    it('follows a cycle through a computed column with a static result', async () => {
      await render(
        <Test
          {...cycleProps}
          initialState={{
            computedColumns: {
              model: [
                define('total', '=price * 2'),
                define('bad', '=qty + SUM(COLUMN_VALUES("price"))'),
              ],
            },
          }}
        />,
      );
      await openEditor('total', { sampleRowId: 1 });
      typeFormula('=bad + 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('#CYCLE!');
      expect(getValidationMessages()).to.deep.equal(['Circular reference: total → qty → total.']);
    });

    it('reports a cycle closed through a range over the edited column', async () => {
      await render(
        <Test
          {...cycleProps}
          rows={[
            { id: 1, price: 10, qty: '=SUM(COLUMN_VALUES("total"))' },
            { id: 2, price: 5, qty: 3 },
          ]}
        />,
      );
      await openEditor('total', { sampleRowId: 1 });
      typeFormula('=qty + 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('#CYCLE!');
      expect(getValidationMessages()).to.deep.equal(['Circular reference: total → qty → total.']);

      await focusCell(2, 'price');
      await advancePreview();
      expect(getPreviewText()).to.equal('4');
    });

    it('does not block an edit that keeps a cycle the cells already show', async () => {
      await render(
        <Test
          {...cycleProps}
          initialState={{ computedColumns: { model: [define('total', '=qty + 1 ')] } }}
        />,
      );
      await openEditor('total', { sampleRowId: 2 });
      typeName('Renamed');
      expect(getValidationMessages()).to.deep.equal([]);
      expect(getButton('Apply')).to.have.property('disabled', false);

      typeFormula('=qty * price');
      expect(getValidationMessages()).to.deep.equal([]);
      expect(getButton('Apply')).to.have.property('disabled', false);
    });

    it('follows the cell formulas edited while the editor is open', async () => {
      await render(
        <Test
          {...cycleProps}
          rows={[
            { id: 1, price: 10, qty: 4 },
            { id: 2, price: 5, qty: 3 },
          ]}
        />,
      );
      await openEditor('total', { sampleRowId: 1 });
      typeFormula('=qty + 1');
      expect(getButton('Apply')).to.have.property('disabled', false);

      await act(async () => apiRef.current!.updateRows([{ id: 1, qty: '=total' }]));
      await microtasks();
      expect(getValidationMessages()).to.deep.equal(['Circular reference: total → qty → total.']);
      expect(getButton('Apply')).to.have.property('disabled', true);
      await advancePreview();
      expect(getPreviewText()).to.equal('#CYCLE!');

      await act(async () => apiRef.current!.updateRows([{ id: 1, qty: '=price * 2' }]));
      await microtasks();
      expect(getValidationMessages()).to.deep.equal([]);
      expect(getButton('Apply')).to.have.property('disabled', false);
    });

    it('reports no cell cycle for a field a data column already uses', async () => {
      await render(
        <Test
          columns={[
            { field: 'price', type: 'number' },
            { field: 'qty', type: 'number', allowFormulas: true },
            { field: 'other', type: 'number', allowFormulas: true },
          ]}
          rows={[{ id: 1, price: 10, qty: 3, other: '=qty' }]}
        />,
      );
      await openEditor(null, { sampleRowId: 1 });
      typeName('Copy');
      fireEvent.change(getFieldInput(), { target: { value: 'qty' } });
      typeFormula('=other');
      await advancePreview();
      expect(getValidationMessages()).to.deep.equal([
        'A column with the field "qty" already exists.',
      ]);
      expect(getPreviewText()).to.equal('3');
    });

    it('previews a field that reads as a cell address as written in A1 notation', async () => {
      await render(
        <Test
          formulaA1Notation
          columns={[{ field: 'q1', type: 'number' }]}
          rows={[{ id: 0, q1: 3 }]}
        />,
      );
      await openEditor(null, { sampleRowId: 0 });
      typeName('Next');
      typeFormula('=q1 * 2');
      await advancePreview();
      expect(getPreviewText()).to.equal('6');
    });

    it.each([
      {
        name: 'a cell formula reading the edited column of another row',
        qty: '=REF(COLUMN("total"), ROW(1))',
        model: [define('total', '=price * 2')],
        formula: '=qty + 1',
        expected: 6,
      },
      {
        name: 'a cell formula reading a computed column that reads the edited one',
        qty: '=REF(COLUMN("double"), ROW(1))',
        model: [define('total', '=price * 2'), define('double', '=total * 2')],
        formula: '=qty + 1',
        expected: 11,
      },
      {
        name: 'a computed column reading a cell formula that reads the edited column',
        qty: '=REF(COLUMN("total"), ROW(1))',
        model: [define('total', '=price * 2'), define('copy', '=qty')],
        formula: '=copy + 1',
        expected: 6,
      },
      {
        name: 'a computed column on a cycle that the draft breaks',
        qty: '=REF(COLUMN("copy"), ROW(1))',
        model: [define('total', '=copy'), define('copy', '=total + 1')],
        formula: '=qty + 1',
        expected: 7,
      },
      {
        name: 'a cell formula reading a draft cell of another row of another type',
        qty: '=IFERROR(REF(COLUMN("total"), ROW(1)), 99)',
        model: [define('total', '=price * 2')],
        formula: '=IF(price = 10, "a", qty + 1)',
        expected: 100,
      },
    ])('previews the applied result through $name', async ({ qty, model, formula, expected }) => {
      await render(
        <Test
          {...cycleProps}
          rows={[
            { id: 1, price: 10, qty: 4 },
            { id: 2, price: 5, qty },
          ]}
          initialState={{ computedColumns: { model } }}
        />,
      );
      await openEditor('total', { sampleRowId: 2 });
      typeFormula(formula);
      await advancePreview();
      expect(getPreviewText()).to.equal(String(expected));

      fireEvent.click(getButton('Apply'));
      await microtasks();
      expect(apiRef.current!.getCellValue(2, 'total')).to.equal(expected);
    });

    it('previews a long chain of cell formulas across the rows', async () => {
      const length = 2000;
      await render(
        <Test
          {...cycleProps}
          autoHeight={false}
          disableVirtualization={false}
          rows={Array.from({ length }, (_, index) => ({
            id: index + 1,
            price: 1,
            qty: index === 0 ? 1 : `=REF(COLUMN("total"), ROW(${index}))`,
          }))}
          initialState={{ computedColumns: { model: [define('total', '=qty + 1')] } }}
        />,
      );
      await openEditor('total', { sampleRowId: length });
      typeFormula('=qty + 2');
      await advancePreview();
      expect(getPreviewText()).to.equal('4,001');
    });

    const readerRows = [
      { id: 1, price: 10, qty: 4 },
      { id: 2, price: 5, qty: '=REF(COLUMN("total"), ROW(1))' },
    ];

    it('follows the edits of the other rows the draft is evaluated on', async () => {
      await render(
        <Test
          {...cycleProps}
          rows={readerRows}
          initialState={{ computedColumns: { model: [define('total', '=price * 2')] } }}
        />,
      );
      await openEditor('total', { sampleRowId: 2 });
      typeFormula('=qty + 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('6');

      await act(async () => apiRef.current!.updateRows([{ id: 1, qty: 9 }]));
      await microtasks();
      await advancePreview();
      expect(getPreviewText()).to.equal('11');
    });

    it('follows the other rows while they update faster than the preview delay', async () => {
      await render(
        <Test
          {...cycleProps}
          rows={readerRows}
          initialState={{ computedColumns: { model: [define('total', '=price * 2')] } }}
        />,
      );
      await openEditor('total', { sampleRowId: 2 });
      typeFormula('=qty + 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('6');

      const updateBeforeTheDelay = (qty: number) =>
        act(async () => {
          apiRef.current!.updateRows([{ id: 1, qty }]);
          await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS - 50);
        });
      for (let qty = 10; qty < 14; qty += 1) {
        // eslint-disable-next-line no-await-in-loop
        await updateBeforeTheDelay(qty);
      }
      expect(getPreviewText()).not.to.equal('6');
    });

    it('recovers from a cycle through another row once that row breaks it', async () => {
      await render(
        <Test
          {...cycleProps}
          rows={[
            { id: 1, price: 10, qty: '=REF(COLUMN("total"), ROW(2))' },
            { id: 2, price: 5, qty: '=REF(COLUMN("total"), ROW(1))' },
          ]}
          initialState={{ computedColumns: { model: [define('total', '=price * 2')] } }}
        />,
      );
      await openEditor('total', { sampleRowId: 2 });
      typeFormula('=qty + 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('#CYCLE!');

      await act(async () => apiRef.current!.updateRows([{ id: 1, qty: 5 }]));
      await microtasks();
      await advancePreview();
      expect(getPreviewText()).to.equal('7');
    });

    it('previews a new column that a stored computed column already reads', async () => {
      await render(
        <Test
          {...cycleProps}
          rows={[
            { id: 1, price: 10, qty: 4 },
            { id: 2, price: 5, qty: '=REF(COLUMN("double"), ROW(1))' },
          ]}
          initialState={{ computedColumns: { model: [define('double', '=total * 2')] } }}
        />,
      );
      await openEditor(null, { sampleRowId: 2 });
      typeName('Total');
      fireEvent.change(getFieldInput(), { target: { value: 'total' } });
      typeFormula('=qty + 1');
      await advancePreview();
      expect(getPreviewText()).to.equal('11');

      fireEvent.click(getButton('Add column'));
      await microtasks();
      expect(apiRef.current!.getCellValue(2, 'total')).to.equal(11);
    });

    it('previews the draft cells of the other rows with the type Apply infers, without flipping it', async () => {
      await render(
        <Test
          {...cycleProps}
          rows={readerRows}
          initialState={{ computedColumns: { model: [] } }}
        />,
      );
      await openEditor(null, { sampleRowId: 2 });
      typeName('Total');
      fireEvent.change(getFieldInput(), { target: { value: 'total' } });
      typeFormula('=IF(price = 10, "a", IFERROR(LEN(qty), "b"))');
      await advancePreview();
      await advancePreview();
      const states: string[] = [];
      for (let tick = 0; tick < 2; tick += 1) {
        // eslint-disable-next-line no-await-in-loop
        await advancePreview();
        states.push(`${getTypeSelect().textContent} ${getPreviewText()}`);
      }
      expect(states).to.deep.equal(['Number #VALUE!', 'Number #VALUE!']);

      fireEvent.click(getButton('Add column'));
      await microtasks();
      expect(apiRef.current!.getCellValue(2, 'total')).to.equal('#VALUE!');
    });
  });

  describe('number format preservation', () => {
    const renderWithFormat = (numberFormat: Intl.NumberFormatOptions) =>
      render(
        <Test
          initialState={{
            computedColumns: { model: [define('total', '=price * quantity', { numberFormat })] },
          }}
        />,
      );
    const apply = async () => {
      fireEvent.click(getButton('Apply'));
      await microtasks();
    };
    const typeDecimals = (value: string) => {
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Decimals' }), { target: { value } });
    };

    it('keeps distinct fraction bounds when only the name changes', async () => {
      await renderWithFormat({ minimumFractionDigits: 0, maximumFractionDigits: 2 });
      await openEditor('total');
      typeName('Renamed');
      await apply();
      expect(getModel()[0].headerName).to.equal('Renamed');
      expect(getModel()[0].numberFormat).to.deep.equal({
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
    });

    it('keeps the stored format on an Apply without any change', async () => {
      await renderWithFormat({ minimumFractionDigits: 0, maximumFractionDigits: 2 });
      await openEditor('total');
      await apply();
      expect(getModel()[0].numberFormat).to.deep.equal({
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
    });

    it('keeps a format with only one fraction bound, or none', async () => {
      await renderWithFormat({ maximumFractionDigits: 2 });
      await openEditor('total');
      typeName('Max only');
      await apply();
      expect(getModel()[0].numberFormat).to.deep.equal({ maximumFractionDigits: 2 });

      await act(async () =>
        apiRef.current!.updateComputedColumn('total', {
          numberFormat: { minimumFractionDigits: 1 },
        }),
      );
      await openEditor('total');
      typeName('Min only');
      await apply();
      expect(getModel()[0].numberFormat).to.deep.equal({ minimumFractionDigits: 1 });

      await act(async () =>
        apiRef.current!.updateComputedColumn('total', { numberFormat: { style: 'percent' } }),
      );
      await openEditor('total');
      typeName('Unset');
      await apply();
      expect(getModel()[0].numberFormat).to.deep.equal({ style: 'percent' });
    });

    it('writes both fraction bounds once the decimals are edited', async () => {
      await renderWithFormat({ minimumFractionDigits: 0, maximumFractionDigits: 2 });
      await openEditor('total');
      typeDecimals('3');
      await apply();
      expect(getModel()[0].numberFormat).to.deep.equal({
        minimumFractionDigits: 3,
        maximumFractionDigits: 3,
      });
    });

    it('keeps the stored bounds when the decimals are back to their initial value', async () => {
      await renderWithFormat({ minimumFractionDigits: 0, maximumFractionDigits: 2 });
      await openEditor('total');
      typeDecimals('3');
      typeDecimals('2');
      await apply();
      expect(getModel()[0].numberFormat).to.deep.equal({
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
    });

    it('keeps the fraction bounds when only the thousands separator is toggled', async () => {
      await renderWithFormat({
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
      await openEditor('total');
      fireEvent.click(screen.getByRole('switch', { name: 'Thousands separator' }));
      await apply();
      expect(getModel()[0].numberFormat).to.deep.equal({
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
        useGrouping: false,
      });
    });

    it('keeps the fraction bounds when only the style changes', async () => {
      await renderWithFormat({
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
      await openEditor('total');
      selectOption('Format', 'Percent');
      await apply();
      expect(getModel()[0].numberFormat).to.deep.equal({
        style: 'percent',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
    });

    it('keeps the options the editor does not manage next to an edited group', async () => {
      await renderWithFormat({
        notation: 'compact',
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });
      await openEditor('total');
      typeDecimals('1');
      await apply();
      expect(getModel()[0].numberFormat).to.deep.equal({
        notation: 'compact',
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
    });
  });

  describe('result type on Apply', () => {
    const dateProps: Partial<DataGridPremiumProps> = {
      rows: [{ id: 0, item: 'Apple', price: 2, quantity: 3, day: new Date(2024, 0, 15) }],
      columns: [...baselineProps.columns, { field: 'day', type: 'date' }],
    };
    const pressEnterInFormula = async () => {
      await act(async () => getFormulaEditable().focus());
      fireEvent.keyDown(getFormulaEditable(), { key: 'Enter' });
      await microtasks();
    };

    // The clock of the preview is frozen: the debounced preview can't run between the last formula
    // change and the Apply. Where the inferred type differs, the type shown right before the Apply
    // proves it.
    beforeEach(() => {
      fakePreviewTimers();
    });

    it('infers a text result when Enter comes before the debounced preview', async () => {
      await render(<Test />);
      await openEditor(null);
      typeName('Greeting');
      typeFormula('="hello"');
      expect(getTypeSelect().textContent).to.equal('Number');
      await pressEnterInFormula();
      expect(getModel()[0].type).to.equal('string');
      expect(apiRef.current!.getCellValue(0, 'greeting')).to.equal('hello');
    });

    it('infers boolean and date results', async () => {
      await render(<Test {...dateProps} />);
      await openEditor(null);
      typeName('Flag');
      typeFormula('=price > 1');
      expect(getTypeSelect().textContent).to.equal('Number');
      await pressEnterInFormula();
      expect(getModel()[0].type).to.equal('boolean');
      expect(apiRef.current!.getCellValue(0, 'flag')).to.equal(true);

      await openEditor(null);
      typeName('When');
      typeFormula('=day');
      expect(getTypeSelect().textContent).to.equal('Number');
      await pressEnterInFormula();
      expect(getModel()[1].type).to.equal('date');
      expect(apiRef.current!.getCellValue(0, 'when')).to.deep.equal(new Date(2024, 0, 15));
    });

    it('follows a type flip made right before Enter and drops the format with it', async () => {
      await render(<Test />);
      await openEditor(null);
      typeName('Flip');
      typeFormula('=item & "!"');
      await advancePreview();
      expect(getTypeSelect().textContent).to.equal('Text');
      typeFormula('=price * 2');
      expect(getTypeSelect().textContent).to.equal('Text');
      await pressEnterInFormula();
      expect(getModel()[0].type).to.equal('number');
      expect(apiRef.current!.getCellValue(1, 'flip')).to.equal(20);

      await openEditor(null);
      typeName('Flop');
      typeFormula('=price');
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Decimals' }), {
        target: { value: '2' },
      });
      typeFormula('=item');
      expect(getTypeSelect().textContent).to.equal('Number');
      await pressEnterInFormula();
      expect(getModel()[1].type).to.equal('string');
      expect(getModel()[1]).not.to.have.property('numberFormat');
    });

    it('infers the type from Ctrl+Enter and from the button', async () => {
      await render(<Test />);
      await openEditor(null);
      typeName('First');
      typeFormula('=item');
      expect(getTypeSelect().textContent).to.equal('Number');
      await act(async () => getNameInput().focus());
      fireEvent.keyDown(getNameInput(), { key: 'Enter', ctrlKey: true });
      await microtasks();
      expect(getModel()[0].type).to.equal('string');

      await openEditor(null);
      typeName('Second');
      typeFormula('=item');
      expect(getTypeSelect().textContent).to.equal('Number');
      fireEvent.click(getButton('Add column'));
      await microtasks();
      expect(getModel()[1].type).to.equal('string');
    });

    it('keeps the type the user picked', async () => {
      await render(<Test />);
      await openEditor(null);
      typeName('Picked');
      selectOption('Result type', 'Boolean');
      typeFormula('=item');
      await pressEnterInFormula();
      expect(getModel()[0].type).to.equal('boolean');
    });

    it('keeps the default type without a preview row or with an error result', async () => {
      await render(<Test rows={[]} />);
      await openEditor(null);
      typeName('Greeting');
      typeFormula('="hello"');
      await pressEnterInFormula();
      expect(getModel()[0].type).to.equal('number');

      await act(async () => apiRef.current!.updateRows([{ id: 0, price: 1, quantity: 0 }]));
      await openEditor(null);
      typeName('Ratio');
      typeFormula('=price / quantity');
      await pressEnterInFormula();
      expect(getModel()[1].type).to.equal('number');
    });

    it('shows a hidden invalid format instead of applying it with the inferred type', async () => {
      await render(<Test />);
      await openEditor(null);
      typeName('Amount');
      typeFormula('=price');
      selectOption('Format', 'Currency');
      fireEvent.change(screen.getByRole('textbox', { name: 'Currency code' }), {
        target: { value: 'U' },
      });
      typeFormula('=item');
      await advancePreview();
      expect(getTypeSelect().textContent).to.equal('Text');
      expect(getButton('Add column')).to.have.property('disabled', false);

      typeFormula('=price * 2');
      expect(getTypeSelect().textContent).to.equal('Text');
      await pressEnterInFormula();
      expect(getModel()).to.deep.equal([]);
      expect(getSidebar().open).to.equal(true);
      expect(getTypeSelect().textContent).to.equal('Number');
      expect(screen.getByRole('textbox', { name: 'Currency code' })).not.to.equal(null);
      expect(getButton('Add column')).to.have.property('disabled', true);
    });
  });

  describe('IME composition', () => {
    const currencyTotal = define('total', '=price * quantity', {
      headerName: 'Total',
      numberFormat: { style: 'currency', currency: 'EUR' },
    });

    it('does not apply when Enter confirms a composition in a text field', async () => {
      await render(<Test initialState={{ computedColumns: { model: [currencyTotal] } }} />);
      await openEditor('total');
      typeName('Changed');
      const inputs = [
        getNameInput(),
        screen.getByRole('textbox', { name: 'Currency code' }),
        screen.getByRole('spinbutton', { name: 'Decimals' }),
      ];
      for (let index = 0; index < inputs.length; index += 1) {
        const input = inputs[index];
        // eslint-disable-next-line no-await-in-loop
        await act(async () => input.focus());
        fireEvent.compositionStart(input);
        composingKeyDown(input, 'Enter');
      }
      await microtasks();
      expect(getSidebar().open).to.equal(true);
      expect(getModel()).to.deep.equal([currencyTotal]);
    });

    it('does not apply when Enter confirms a composition in the formula', async () => {
      await render(<Test initialState={{ computedColumns: { model: [currencyTotal] } }} />);
      await openEditor('total');
      typeName('Changed');
      await act(async () => getFormulaEditable().focus());
      fireEvent.compositionStart(getFormulaEditable());
      composingKeyDown(getFormulaEditable(), 'Enter');
      await microtasks();
      expect(getSidebar().open).to.equal(true);
      expect(getModel()).to.deep.equal([currencyTotal]);
    });

    it('does not apply on Ctrl+Enter during a composition', async () => {
      await render(<Test initialState={{ computedColumns: { model: [currencyTotal] } }} />);
      await openEditor('total');
      typeName('Changed');
      await act(async () => getNameInput().focus());
      fireEvent.compositionStart(getNameInput());
      fireEvent.keyDown(getNameInput(), {
        key: 'Enter',
        ctrlKey: true,
        keyCode: 229,
        isComposing: true,
      });
      await microtasks();
      expect(getSidebar().open).to.equal(true);
      expect(getModel()).to.deep.equal([currencyTotal]);
    });

    it('applies on a plain Enter once the composition ended', async () => {
      await render(<Test initialState={{ computedColumns: { model: [currencyTotal] } }} />);
      await openEditor('total');
      typeName('Changed');
      await act(async () => getNameInput().focus());
      fireEvent.compositionStart(getNameInput());
      composingKeyDown(getNameInput(), 'Enter');
      fireEvent.compositionEnd(getNameInput());
      fireEvent.keyDown(getNameInput(), { key: 'Enter' });
      await microtasks();
      expect(getModel()[0].headerName).to.equal('Changed');
    });

    it('does not cancel when Escape cancels a composition', async () => {
      await render(<Test initialState={{ computedColumns: { model: [currencyTotal] } }} />);
      await openEditor('total');
      await act(async () => getNameInput().focus());
      fireEvent.compositionStart(getNameInput());
      composingKeyDown(getNameInput(), 'Escape');
      await microtasks();
      expect(getSidebar().open).to.equal(true);

      await act(async () => getFormulaEditable().focus());
      fireEvent.compositionStart(getFormulaEditable());
      composingKeyDown(getFormulaEditable(), 'Escape');
      await microtasks();
      expect(getSidebar().open).to.equal(true);
    });
  });

  describe('outlines', () => {
    const getActiveEdit = () => apiRef.current!.state.formula.activeEdit;

    it('publishes the draft for the preview row, follows it and clears it on close', async () => {
      await render(<Test />);
      await openEditor(null);
      expect(getActiveEdit()).to.deep.equal({ id: 0, field: '__computed_draft__', draft: '=' });

      typeName('Total');
      typeFormula('=price * quantity');
      expect(getActiveEdit()).to.deep.equal({
        id: 0,
        field: 'total',
        draft: '=price * quantity',
      });

      await focusCell(2, 'price');
      expect(getActiveEdit()).to.deep.equal({
        id: 2,
        field: 'total',
        draft: '=price * quantity',
      });

      fireEvent.click(getButton('Cancel'));
      await microtasks();
      expect(getActiveEdit()).to.equal(null);
    });

    it('reclaims the highlight after another owner cleared it', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      expect(getActiveEdit()).to.deep.equal({ id: 0, field: 'total', draft: '=price * quantity' });

      // The formula bar clears any draft on a cell focus move, `cellEditStop` unconditionally.
      await act(async () => getPrivateApi().setFormulaActiveEdit!(null));
      await microtasks();
      expect(getActiveEdit()).to.deep.equal({ id: 0, field: 'total', draft: '=price * quantity' });

      // A cell editor owns the highlight while a cell is edited.
      await act(async () => getPrivateApi().setFormulaActiveEdit!({ id: 1, field: 'price' }));
      await microtasks();
      expect(getActiveEdit()).to.deep.equal({ id: 1, field: 'price' });
      typeFormula('=price');
      expect(getActiveEdit()).to.deep.equal({ id: 1, field: 'price' });
      await act(async () => getPrivateApi().setFormulaActiveEdit!(null));
      await microtasks();
      expect(getActiveEdit()).to.deep.equal({ id: 0, field: 'total', draft: '=price' });
    });

    it.skipIf(isJSDOM)('outlines the referenced cells of the preview row', async () => {
      await render(<Test />);
      await openEditor(null);
      typeFormula('=price * quantity');
      const getRects = () => document.querySelectorAll('.MuiDataGrid-formulaReferenceHighlight');
      await microtasks();
      expect(getRects()).to.have.length(2);

      fireEvent.click(getButton('Cancel'));
      await microtasks();
      expect(getRects()).to.have.length(0);
    });

    it.skipIf(isJSDOM)(
      'keeps the outlines on their cells and under the pinned columns',
      async () => {
        await render(
          <Test
            disableVirtualization={false}
            rows={Array.from({ length: 100 }, (_, id) => ({ id, item: `Item ${id}`, price: id }))}
            columns={[
              { field: 'item', width: 300 },
              { field: 'price', type: 'number', width: 300 },
              { field: 'quantity', type: 'number', width: 300 },
            ]}
            initialState={{
              computedColumns: { model: [total] },
              pinnedColumns: { right: ['total'] },
            }}
          />,
        );
        await openEditor('total', { sampleRowId: 60 });
        await act(async () => apiRef.current!.scrollToIndexes({ rowIndex: 60 }));
        // Real layout: the browser fires the scroll event, then the rows move.
        await waitFor(() => {
          expect(
            apiRef.current!.state.virtualization.renderContext.firstRowIndex,
          ).to.be.greaterThan(0);
        });

        // The outlines move in the render that moves the rows.
        const priceCell = getCell(60, 1).getBoundingClientRect();
        const outline = Array.from(
          document.querySelectorAll('.MuiDataGrid-formulaReferenceHighlight'),
          (node) => node.getBoundingClientRect(),
        ).find((rect) => Math.abs(rect.left - priceCell.left) < 2);
        expect(outline).not.to.equal(undefined);
        expect(Math.abs(outline!.top - priceCell.top)).to.be.lessThan(2);
        expect(Math.abs(outline!.height - priceCell.height)).to.be.lessThan(2);

        // The hit testing follows the paint order once the outlines take the pointer.
        const style = document.createElement('style');
        style.textContent =
          '.MuiDataGrid-formulaReferenceOverlay, .MuiDataGrid-formulaReferenceHighlight { pointer-events: auto !important; }';
        document.head.appendChild(style);
        try {
          const pinnedCell = getCell(60, 3).getBoundingClientRect();
          expect(pinnedCell.left).to.be.lessThan(priceCell.right);
          const y = priceCell.top + priceCell.height / 2;
          expect(
            document
              .elementFromPoint(pinnedCell.left + 10, y)!
              .closest(`.${gridClasses['cell--pinnedRight']}`),
          ).not.to.equal(null);
          expect(
            document
              .elementFromPoint(priceCell.left + 10, y)!
              .classList.contains('MuiDataGrid-formulaReferenceHighlight'),
          ).to.equal(true);
        } finally {
          style.remove();
        }
      },
    );
  });

  describe('reference pane', () => {
    const getReferencePane = () =>
      getPanel()!.querySelector<HTMLElement>(`.${gridClasses.computedColumnsPanelReference}`)!;
    const getReferenceItems = () =>
      within(getReferencePane())
        .getAllByRole('listitem')
        .map((node) => node.textContent);
    const getSearch = () => within(getReferencePane()).getByRole('searchbox') as HTMLInputElement;

    it('lists the columns and functions, filtered by the search', async () => {
      await render(
        <Test
          columns={[
            { field: 'item', headerName: 'Item' },
            { field: 'price', type: 'number' },
            { field: 'unit price', type: 'number', headerName: 'Unit price' },
          ]}
          initialState={{ computedColumns: { model: [total] } }}
        />,
      );
      await openEditor('total');
      const items = getReferenceItems();
      expect(items.slice(0, 3)).to.deep.equal([
        'itemItem',
        'price',
        'FIELD("unit price")Unit price',
      ]);
      expect(items.some((item) => item.startsWith('SUM(value1'))).to.equal(true);
      expect(items.some((item) => item.startsWith('total'))).to.equal(false);

      fireEvent.change(getSearch(), { target: { value: 'unit' } });
      expect(getReferenceItems()).to.deep.equal(['FIELD("unit price")Unit price']);

      fireEvent.change(getSearch(), { target: { value: 'zzz' } });
      expect(within(getReferencePane()).getByText('No matches')).not.to.equal(null);

      await act(async () => getSearch().focus());
      fireEvent.keyDown(getSearch(), { key: 'Escape' });
      expect(getSearch().value).to.equal('');
      expect(getSidebar().open).to.equal(true);
      expect(within(getPanel()!).getByText('Edit computed column')).not.to.equal(null);
    });

    it('inserts a column reference and a function call into the formula', async () => {
      await render(<Test />);
      await openEditor(null);
      fireEvent.click(within(getReferencePane()).getByRole('button', { name: /^price$/ }));
      await microtasks();
      expect(getFormulaEditable().textContent).to.equal('=price');
      expect(document.activeElement).to.equal(getFormulaEditable());

      typeFormula('=price * ');
      placeCaretAtEnd();
      fireEvent.click(within(getReferencePane()).getByRole('button', { name: /^SUM\(/ }));
      await microtasks();
      expect(getFormulaEditable().textContent).to.equal('=price * SUM(');

      typeFormula('');
      fireEvent.click(within(getReferencePane()).getByRole('button', { name: /^quantity$/ }));
      await microtasks();
      expect(getFormulaEditable().textContent).to.equal('=quantity');
    });

    describe('function registry', () => {
      const custom = (name: string, description: string) => ({
        name,
        minArgs: 1,
        maxArgs: 1,
        signature: `${name}(amount)`,
        description,
        apply: (args: any[]) => args[0],
      });
      const withFunctions = (...definitions: ReturnType<typeof custom>[]) => {
        const functions: Record<string, unknown> = { ...GRID_FORMULA_FUNCTIONS };
        definitions.forEach((definition) => {
          functions[definition.name] = definition;
        });
        return functions as any;
      };
      const getFunctionItems = (name: string) =>
        getReferenceItems().filter((item) => item !== null && item.startsWith(`${name}(`));

      it('lists a function added while the pane is open and inserts it', async () => {
        const { setProps } = await render(<Test />);
        await openEditor(null);
        expect(getFunctionItems('VAT')).to.deep.equal([]);

        setProps({ formulaFunctions: withFunctions(custom('VAT', 'Adds the tax.')) });
        await microtasks();
        expect(getFunctionItems('VAT')).to.deep.equal(['VAT(amount)Adds the tax.']);

        fireEvent.click(within(getReferencePane()).getByRole('button', { name: /^VAT\(/ }));
        await microtasks();
        expect(getFormulaEditable().textContent).to.equal('=VAT(');
      });

      it('removes a function removed while the pane is open', async () => {
        const { setProps } = await render(
          <Test formulaFunctions={withFunctions(custom('VAT', 'Adds the tax.'))} />,
        );
        await openEditor(null);
        expect(getFunctionItems('VAT')).to.have.length(1);

        setProps({ formulaFunctions: withFunctions() });
        await microtasks();
        expect(getFunctionItems('VAT')).to.deep.equal([]);
      });

      it('follows a replaced function under an active search query', async () => {
        const { setProps } = await render(
          <Test formulaFunctions={withFunctions(custom('VAT', 'Adds the tax.'))} />,
        );
        await openEditor(null);
        fireEvent.change(getSearch(), { target: { value: 'vat' } });
        expect(getReferenceItems()).to.deep.equal(['VAT(amount)Adds the tax.']);

        setProps({ formulaFunctions: withFunctions(custom('VAT', 'Adds the reduced tax.')) });
        await microtasks();
        expect(getReferenceItems()).to.deep.equal(['VAT(amount)Adds the reduced tax.']);

        setProps({
          formulaFunctions: withFunctions(custom('DISCOUNT', 'Applies the VAT-free price.')),
        });
        await microtasks();
        expect(getReferenceItems()).to.deep.equal(['DISCOUNT(amount)Applies the VAT-free price.']);
      });
    });

    it.skipIf(isJSDOM)('inserts at the caret and places the caret after the token', async () => {
      const { user } = await render(<Test />);
      await openEditor(null);
      const editable = getFormulaEditable();
      await act(async () => editable.focus());
      editable.textContent = '=1 * 2';
      // The caret before `* 2`.
      setCaretOffset(editable, 3);
      fireEvent.input(editable);
      // The pointer sequence of `user` starts with a mousedown, which must not take the caret away.
      await user.click(within(getReferencePane()).getByRole('button', { name: /^price$/ }));

      expect(editable.textContent).to.equal('=1 price* 2');
      expect(document.activeElement).to.equal(editable);
      const selection = document.getSelection()!;
      expect(selection.isCollapsed).to.equal(true);
      const range = selection.getRangeAt(0);
      const preRange = document.createRange();
      preRange.selectNodeContents(editable);
      preRange.setEnd(range.startContainer, range.startOffset);
      expect(preRange.toString().length).to.equal('=1 price'.length);
    });
  });

  describe('keyboard', () => {
    it('cancels on Escape from any field', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      typeName('Changed');
      await act(async () => getNameInput().focus());
      fireEvent.keyDown(getNameInput(), { key: 'Escape' });
      await microtasks();
      expect(getSidebar().open).to.equal(false);
      expect(getModel()).to.deep.equal([total]);

      await act(async () => apiRef.current!.showSidebar(GridSidebarValue.ComputedColumns));
      fireEvent.click(within(getPanel()!).getByRole('button', { name: /Total/ }));
      await microtasks();
      await act(async () => getFormulaEditable().focus());
      fireEvent.keyDown(getFormulaEditable(), { key: 'Escape' });
      await microtasks();
      expect(getSidebar().open).to.equal(true);
      expect(within(getPanel()!).getByText('Computed columns')).not.to.equal(null);
    });

    it('closes the signature help on Escape and keeps the draft', async () => {
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      typeName('Renamed');
      const editable = getFormulaEditable();
      await act(async () => editable.focus());
      editable.textContent = '=ROUND(';
      placeCaretAtEnd();
      fireEvent.input(editable);
      // The reference pane lists the same signature: probe the popup, portaled
      // next to the grid, not inside it.
      const gridRoot = document.querySelector(`.${gridClasses.root}`)!;
      const getPopupText = () =>
        Array.from(document.body.children)
          .filter((node) => !node.contains(gridRoot))
          .map((node) => node.textContent)
          .join('');
      expect(getPopupText()).to.contain('ROUND(value, [digits])');

      fireEvent.keyDown(editable, { key: 'Escape' });
      expect(getPopupText()).not.to.contain('ROUND(value, [digits])');
      expect(getSidebar().open).to.equal(true);
      expect(getNameInput().value).to.equal('Renamed');
      expect(getFormulaEditable().textContent).to.equal('=ROUND(');

      // The second Escape cancels the draft.
      fireEvent.keyDown(getFormulaEditable(), { key: 'Escape' });
      await microtasks();
      expect(getSidebar().open).to.equal(false);
      expect(getModel()).to.deep.equal([total]);
    });

    it('applies on Ctrl/Cmd+Enter from any field', async () => {
      await render(<Test />);
      await openEditor(null);
      typeName('Total');
      typeFormula('=price * quantity');
      await act(async () => getTypeSelect().focus());
      fireEvent.keyDown(getTypeSelect(), { key: 'Enter', ctrlKey: true });
      await microtasks();
      expect(getFields()).to.deep.equal(['item', 'price', 'quantity', 'total']);
      expect(getSidebar().open).to.equal(false);

      await openEditor('total');
      typeName('Amount');
      await act(async () => getNameInput().focus());
      fireEvent.keyDown(getNameInput(), { key: 'Enter', metaKey: true });
      await microtasks();
      expect(getModel()[0].headerName).to.equal('Amount');
    });

    it('swallows End/Home when the caret is already at that edge of the formula', async () => {
      // Chromium would otherwise scroll the panel body away from the formula.
      await render(<Test initialState={{ computedColumns: { model: [total] } }} />);
      await openEditor('total');
      const editable = getFormulaEditable();
      placeCaretAtEnd();
      const atEnd = new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true });
      act(() => {
        editable.dispatchEvent(atEnd);
      });
      expect(atEnd.defaultPrevented).to.equal(true);
      const homeFromEnd = new KeyboardEvent('keydown', {
        key: 'Home',
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        editable.dispatchEvent(homeFromEnd);
      });
      expect(homeFromEnd.defaultPrevented).to.equal(false);
      expect(getSidebar().open).to.equal(true);
    });

    it('underlines the span of a parse error once the draft is dirty', async () => {
      await render(<Test />);
      await openEditor(null);
      typeFormula('=price *');
      const getErrorTokens = () =>
        Array.from(getFormulaEditable().querySelectorAll('.MuiDataGrid-formulaErrorToken')).map(
          (node) => node.textContent,
        );
      expect(
        getValidationMessages().some((message) => message!.startsWith('Formula error')),
      ).to.equal(true);
      expect(getErrorTokens()).to.have.length.greaterThan(0);

      typeFormula('=price * quantity');
      expect(getErrorTokens()).to.deep.equal([]);
    });
  });

  describe('autocomplete', () => {
    it.skipIf(isJSDOM)(
      'suggests fields inside the panel and splices the accepted one',
      async () => {
        const { user } = await render(<Test />);
        await openEditor(null);
        const editable = getFormulaEditable();
        await act(async () => editable.focus());
        placeCaretAtEnd();
        // `user` types key by key (keydown, beforeinput, input) and clicks the option with a
        // mousedown first, which must keep the focus in the formula.
        await user.keyboard('pr');
        await user.click(screen.getByRole('option', { name: /price/ }));

        expect(editable.textContent).to.equal('=price');
        expect(getSidebar().open).to.equal(true);
      },
    );

    it.skipIf(isJSDOM)(
      'hides the suggestions while the formula is scrolled out of the panel',
      async () => {
        await render(<Test />);
        await openEditor(null);
        const editable = getFormulaEditable();
        await act(async () => editable.focus());
        editable.textContent = '=1 + ';
        placeCaretAtEnd();
        fireEvent.input(editable);

        let body = editable.parentElement!;
        while (getComputedStyle(body).overflowY !== 'auto') {
          body = body.parentElement!;
        }
        body.scrollTop +=
          editable.getBoundingClientRect().bottom - body.getBoundingClientRect().top + 1;
        expect(editable.getBoundingClientRect().bottom).to.be.lessThan(
          body.getBoundingClientRect().top,
        );

        // The insert keeps the focus in the formula, which suggests the inserted field.
        fireEvent.click(
          within(
            getPanel()!.querySelector<HTMLElement>(
              `.${gridClasses.computedColumnsPanelReference}`,
            )!,
          ).getByRole('button', { name: /^price$/ }),
        );
        await microtasks();
        expect(editable.textContent).to.equal('=1 + price');
        // popper.js hides the list of a formula scrolled out of the panel.
        expect(screen.queryByRole('listbox')).to.equal(null);

        body.scrollTop = 0;
        // Real layout: the browser fires the scroll event, then popper.js shows the list again.
        expect(await screen.findByRole('option', { name: /price/ })).not.to.equal(null);
      },
    );
  });

  describe('reference picking', () => {
    const getRoot = () => document.querySelector<HTMLElement>(`.${gridClasses.root}`)!;
    const isPicking = () =>
      getRoot().classList.contains(gridClasses['root--formulaReferencePicking']);
    const cellOf = (id: number, field: string) => apiRef.current!.getCellElement(id, field)!;
    const getFocusedCell = () => apiRef.current!.state.focus.cell;
    const getPendingPick = () => getPrivateApi().caches.formula!.referencePick.pending;
    const getPendingReference = () => apiRef.current!.state.formula.activeEdit?.pendingReference;
    // The click that adds a reference: Cmd on macOS, Ctrl elsewhere.
    const APPEND_KEY = platform.os.mac ? { metaKey: true } : { ctrlKey: true };

    // The pointer events of a click, one by one: the mousedown is the one that picks.
    const clickCell = (target: Element, init?: MouseEventInit) => {
      fireEvent.mouseDown(target, init);
      fireEvent.mouseUp(target, init);
      fireEvent.click(target, init);
    };

    // Sets the text of the formula, which has the focus, and puts the caret at `caret`.
    const typeAt = (text: string, caret = text.length) => {
      const editable = getFormulaEditable();
      typeFormula(text);
      act(() => setCaretOffset(editable, caret));
      // Typing ends with the release of the key, which is when the editable reads the caret.
      fireEvent.keyUp(editable, { key: text.slice(-1) });
    };

    function PickingTest(props: Partial<DataGridPremiumProps>) {
      return (
        <Test
          formulaReferencePicking
          initialState={{ computedColumns: { model: [total] } }}
          {...props}
        />
      );
    }

    describe.each([
      { dialect: 'A1 notation', a1Notation: true },
      { dialect: 'canonical', a1Notation: false },
    ])('$dialect', ({ a1Notation }) => {
      beforeEach(() => {
        fakePreviewTimers();
      });

      const setup = async (props: Partial<DataGridPremiumProps> = {}) => {
        await render(<PickingTest formulaA1Notation={a1Notation} {...props} />);
        // The formula of a stored column takes the focus when its editor opens.
        await openEditor('total');
        expect(document.activeElement).to.equal(getFormulaEditable());
      };

      it('writes the name of the clicked column, whatever the row', async () => {
        await setup();
        typeAt('=price * ');
        expect(isPicking()).to.equal(true);

        clickCell(cellOf(2, 'quantity'));
        expect(getFormulaEditable().textContent).to.equal('=price * quantity');
        // The click did nothing else: no focus move, no selection, and the preview row stays.
        expect(document.activeElement).to.equal(getFormulaEditable());
        expect(getFocusedCell()).to.equal(null);
        expect(apiRef.current!.getSelectedRows().size).to.equal(0);
        expect(getPreviewRowLabel()).to.include('Row 1');
        expect(getPanel()).not.to.equal(null);
      });

      it('shows the pending reference on the preview row', async () => {
        await setup();
        typeAt('=price * ');
        clickCell(cellOf(2, 'quantity'));
        expect(getPendingReference()).to.deep.equal({ kind: 'cell', field: 'quantity', rowId: 0 });
        expect(isPicking()).to.equal(true);
      });

      it('replaces the pending reference with the next click, until something is typed', async () => {
        await setup();
        typeAt('=');
        clickCell(cellOf(1, 'price'));
        expect(getFormulaEditable().textContent).to.equal('=price');
        clickCell(cellOf(0, 'quantity'));
        expect(getFormulaEditable().textContent).to.equal('=quantity');

        // No reference fits after a number: the click moves the focus of the grid, as before.
        typeAt('=quantity + 1');
        expect(isPicking()).to.equal(false);
        clickCell(cellOf(1, 'price'));
        expect(getFormulaEditable().textContent).to.equal('=quantity + 1');
        expect(getFocusedCell()).to.deep.equal({ id: 1, field: 'price' });
        expect(getPanel()).not.to.equal(null);
      });

      it('replaces the reference at the caret only when it was written in this edit', async () => {
        await setup();
        // The editor opened with `=price * quantity`.
        typeAt('=price * quantity + price');
        clickCell(cellOf(1, 'item'));
        expect(getFormulaEditable().textContent).to.equal('=price * quantity + item');

        // The caret on the first `price`: the click moves the focus of the grid, as before.
        typeAt('=price * quantity + item', 3);
        expect(isPicking()).to.equal(false);
        clickCell(cellOf(1, 'item'));
        expect(getFormulaEditable().textContent).to.equal('=price * quantity + item');
        expect(getFocusedCell()).to.deep.equal({ id: 1, field: 'item' });
      });

      it('adds a reference with Ctrl/Cmd+click inside a function call only', async () => {
        await setup();
        typeAt('=SUM(');
        clickCell(cellOf(1, 'price'));
        clickCell(cellOf(2, 'quantity'), APPEND_KEY);
        expect(getFormulaEditable().textContent).to.equal('=SUM(price, quantity');
        // The added reference is the pending one.
        clickCell(cellOf(2, 'item'));
        expect(getFormulaEditable().textContent).to.equal('=SUM(price, item');

        typeAt('=');
        clickCell(cellOf(1, 'price'));
        clickCell(cellOf(2, 'quantity'), APPEND_KEY);
        expect(getFormulaEditable().textContent).to.equal('=quantity');
      });

      it('builds no range: Shift+click and a drag are plain picks', async () => {
        await setup();
        typeAt('=');
        clickCell(cellOf(0, 'price'));
        clickCell(cellOf(2, 'quantity'), { shiftKey: true });
        expect(getFormulaEditable().textContent).to.equal('=quantity');

        typeAt('=');
        fireEvent.mouseDown(cellOf(0, 'price'));
        fireEvent.mouseOver(cellOf(2, 'quantity'));
        expect(getFormulaEditable().textContent).to.equal('=price');
        fireEvent.mouseUp(cellOf(2, 'quantity'));
        expect(getFormulaEditable().textContent).to.equal('=price');
        expect(getFocusedCell()).to.equal(null);
      });

      it('gives a cleared formula its "=" back', async () => {
        await setup();
        typeAt('');
        expect(isPicking()).to.equal(true);
        clickCell(cellOf(1, 'price'));
        expect(getFormulaEditable().textContent).to.equal('=price');
        clickCell(cellOf(1, 'quantity'));
        expect(getFormulaEditable().textContent).to.equal('=quantity');
      });

      it('does not pick a utility column or the edited column', async () => {
        await setup({ checkboxSelection: true });
        typeAt('=');
        clickCell(cellOf(1, '__check__'));
        expect(getFormulaEditable().textContent).to.equal('=');

        typeAt('=');
        clickCell(cellOf(1, 'total'));
        expect(getFormulaEditable().textContent).to.equal('=');
        expect(getFocusedCell()).to.deep.equal({ id: 1, field: 'total' });
      });

      it('applies the picked formula', async () => {
        await setup();
        typeAt('=quantity + ');
        clickCell(cellOf(2, 'price'));
        fireEvent.click(getButton('Apply'));
        await microtasks();
        expect(getModel()[0].formula).to.equal('=quantity + price');
      });

      it('ends the session when the editor closes', async () => {
        await setup();
        typeAt('=');
        clickCell(cellOf(1, 'price'));
        expect(getPendingPick()).not.to.equal(null);

        fireEvent.click(getButton('Cancel'));
        await microtasks();
        expect(getPendingPick()).to.equal(null);
        expect(isPicking()).to.equal(false);
        // The next click is a regular one.
        clickCell(cellOf(1, 'price'));
        expect(getFocusedCell()).to.deep.equal({ id: 1, field: 'price' });
      });

      it('does not skip a click without a mousedown after the editor closes', async () => {
        await setup();
        typeAt('=');
        clickCell(cellOf(1, 'price'));
        expect(getPrivateApi().caches.formula!.referencePick.gesture).to.equal('up');

        fireEvent.click(getButton('Cancel'));
        await microtasks();
        expect(getPrivateApi().caches.formula!.referencePick.gesture).to.equal(null);
        // A click from the keyboard or from code has no mousedown to reset the gesture.
        fireEvent.click(cellOf(2, 'price'));
        expect(apiRef.current!.isRowSelected(2)).to.equal(true);
      });
    });

    describe('gates', () => {
      beforeEach(() => {
        fakePreviewTimers();
      });

      it('escapes a field that reads as a cell address in A1 notation', async () => {
        await render(
          <PickingTest
            formulaA1Notation
            columns={[...baselineProps.columns, { field: 'q1', type: 'number' }]}
          />,
        );
        await openEditor('total');
        typeAt('=');
        clickCell(cellOf(1, 'q1'));
        expect(getFormulaEditable().textContent).to.equal('=FIELD("q1")');
      });

      it('picks into the formula of a new column once it has the focus', async () => {
        await render(<PickingTest />);
        await openEditor(null);
        // The name of a new column has the focus: the click is a regular one.
        clickCell(cellOf(1, 'price'));
        expect(getFormulaEditable().textContent).to.equal('=');
        expect(getFocusedCell()).to.deep.equal({ id: 1, field: 'price' });

        act(() => getFormulaEditable().focus());
        typeAt('=');
        clickCell(cellOf(2, 'quantity'));
        expect(getFormulaEditable().textContent).to.equal('=quantity');
        // A stored computed column is a column like the others.
        typeAt('=quantity + ');
        clickCell(cellOf(2, 'total'));
        expect(getFormulaEditable().textContent).to.equal('=quantity + total');
      });

      it('does not pick without the prop', async () => {
        await render(<PickingTest formulaReferencePicking={false} />);
        await openEditor('total');
        typeAt('=');
        expect(isPicking()).to.equal(false);
        clickCell(cellOf(1, 'price'));
        expect(getFormulaEditable().textContent).to.equal('=');
        expect(getFocusedCell()).to.deep.equal({ id: 1, field: 'price' });
      });

      it('does not pick into a read-only editor', async () => {
        const locked = define('total', '=price * quantity', {
          headerName: 'Total',
          editable: false,
        });
        await render(<PickingTest initialState={{ computedColumns: { model: [locked] } }} />);
        await openEditor('total');
        expect(isPicking()).to.equal(false);
        clickCell(cellOf(1, 'price'));
        expect(getFormulaEditable().textContent).to.equal('=price * quantity');
        expect(getFocusedCell()).to.deep.equal({ id: 1, field: 'price' });
      });
    });

    // A real pointer: the browser moves the focus on mousedown unless the grid prevents it.
    it.skipIf(isJSDOM)(
      'keeps the DOM focus and the caret in the formula after a pick',
      async () => {
        const { userEvent } = await import('vitest/browser');
        await render(<PickingTest />);
        await openEditor('total');
        typeAt('=price * ');
        const previousActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
        globalThis.IS_REACT_ACT_ENVIRONMENT = false;
        try {
          await userEvent.click(cellOf(2, 'quantity'));
        } finally {
          globalThis.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
        }
        await waitFor(() => {
          expect(getFormulaEditable().textContent).to.equal('=price * quantity');
        });
        expect(document.activeElement).to.equal(getFormulaEditable());
        expect(getFocusedCell()).to.equal(null);
      },
    );
  });
});
