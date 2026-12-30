import * as React from 'react';
import {
  DataGrid,
  GridFilterInputValue,
  GridPreferencePanelsValue,
  getGridStringOperators,
  getGridSingleSelectOperators,
} from '@mui/x-data-grid';
import type {
  DataGridProps,
  GridFilterFormColumnInputProps,
  GridFilterInputValueProps,
  GridFilterOperator,
} from '@mui/x-data-grid';
import { act, createRenderer, fireEvent, screen, waitFor, within } from '@mui/internal-test-utils';
import { getColumnHeaderCell, getColumnValues, getSelectByName } from 'test/utils/helperFn';
import { vi, describe, it, expect } from 'vitest';

function setColumnValue(columnValue: string) {
  fireEvent.change(getSelectByName('Column'), {
    target: { value: columnValue },
  });
}

function setOperatorValue(operator: string) {
  fireEvent.change(getSelectByName('Operator'), {
    target: { value: operator },
  });
}

function deleteFilterForm() {
  fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
}

function CustomInputValue(props: GridFilterInputValueProps) {
  const { item, applyValue } = props;

  const handleFilterChange: React.ChangeEventHandler<HTMLInputElement> = (event) => {
    applyValue({ ...item, value: event.target.value });
  };

  return (
    <input
      name="custom-filter-operator"
      placeholder="Filter value"
      value={item.value}
      onChange={handleFilterChange}
      data-testid="customInput"
    />
  );
}

const isJSDOM = /jsdom/.test(window.navigator.userAgent);

describe('<DataGrid /> - Filter panel', () => {
  const { render } = createRenderer();

  const baselineProps: DataGridProps = {
    autoHeight: isJSDOM,
    disableVirtualization: true,
    rows: [
      {
        id: 0,
        brand: 'Nike',
        slogan: 'just do it',
        isPublished: false,
        country: 'United States',
        status: 0,
      },
      {
        id: 1,
        brand: 'Adidas',
        slogan: 'is all in',
        isPublished: true,
        country: 'Germany',
        status: 0,
      },
      {
        id: 2,
        brand: 'Puma',
        slogan: 'Forever Faster',
        isPublished: true,
        country: 'Germany',
        status: 2,
      },
    ],
    columns: [
      { field: 'brand' },
      {
        field: 'slogan',
        filterOperators: [
          {
            label: 'From',
            value: 'from',
            getApplyFilterFn: () => {
              return () => false;
            },
            InputComponent: CustomInputValue,
          },
          {
            value: 'equals',
            getApplyFilterFn: (filterItem) => {
              if (!filterItem.value) {
                return null;
              }
              const collator = new Intl.Collator(undefined, {
                sensitivity: 'base',
                usage: 'search',
              });
              return (value) => {
                return collator.compare(filterItem.value, (value && value.toString()) || '') === 0;
              };
            },
            InputComponent: GridFilterInputValue,
          },
        ] as GridFilterOperator<any, string>[],
      },
      { field: 'isPublished', type: 'boolean' },
      {
        field: 'country',
        type: 'singleSelect',
        valueOptions: ['United States', 'Germany', 'France'],
      },
      {
        field: 'status',
        type: 'singleSelect',
        valueOptions: [
          { value: 0, label: 'Payment Pending' },
          { value: 1, label: 'Shipped' },
          { value: 2, label: 'Delivered' },
        ],
      },
    ],
  };

  function TestCase(props: Partial<DataGridProps>) {
    return (
      <div style={{ width: 300, height: 300 }}>
        <DataGrid {...baselineProps} {...props} />
      </div>
    );
  }

  // See https://github.com/mui/mui-x/issues/21899
  it('should open a lazy filter panel with a Suspense boundary around the grid', async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const LazyFilterPanel = React.lazy(async () => {
      await promise;
      return { default: () => <button>Custom filter</button> };
    });

    const { user } = render(
      <React.Suspense fallback={<div>Loading filters</div>}>
        <TestCase showToolbar slots={{ filterPanel: LazyFilterPanel }} />
      </React.Suspense>,
    );

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.getByText('Loading filters')).toBeVisible();

    await act(async () => resolve());

    const dialog = screen.getByRole('dialog', { name: 'Filters' });
    expect(within(dialog).getByRole('button', { name: 'Custom filter' })).toBeVisible();
  });

  it('should show an empty string as the default filter input value', () => {
    render(
      <TestCase
        initialState={{
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
        filterModel={{ items: [{ field: 'brand', operator: 'contains' }] }}
      />,
    );
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' }).value).to.equal('');
  });

  it('should keep the boolean selection in sync with a controlled filter model', () => {
    const onFilterModelChange = vi.fn();
    const item = { field: 'isPublished', operator: 'is', value: true };
    const { setProps } = render(
      <TestCase
        initialState={{
          preferencePanel: { open: true, openedPanelValue: GridPreferencePanelsValue.filters },
        }}
        filterModel={{ items: [item] }}
        onFilterModelChange={onFilterModelChange}
      />,
    );

    fireEvent.change(getSelectByName('Value'), { target: { value: 'false' } });

    expect(onFilterModelChange.mock.lastCall?.[0].items[0].value).to.equal(false);
    expect(getSelectByName('Value').value).to.equal('true');

    setProps({ filterModel: { items: [{ ...item, value: false }] } });
    expect(getSelectByName('Value').value).to.equal('false');
  });

  it('should keep numeric isAnyOf chips until the controlled filter model changes', async () => {
    const onFilterModelChange = vi.fn();
    const item = { field: 'id', operator: 'isAnyOf', value: [0, 99] };
    const { setProps, user } = render(
      <TestCase
        columns={[{ field: 'id', type: 'number' }]}
        initialState={{
          preferencePanel: { open: true, openedPanelValue: GridPreferencePanelsValue.filters },
        }}
        filterModel={{ items: [item] }}
        onFilterModelChange={onFilterModelChange}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Value' }));
    await user.keyboard('{Backspace}');

    expect(onFilterModelChange.mock.lastCall?.[0].items[0].value).to.deep.equal([0]);
    expect(screen.queryByText('99')).not.to.equal(null);

    setProps({ filterModel: { items: [{ ...item, value: [0] }] } });
    expect(screen.queryByText('99')).to.equal(null);
  });

  it('should treat a non-array isAnyOf value as an empty selection', async () => {
    const onFilterModelChange = vi.fn();
    const { user } = render(
      <TestCase
        initialState={{
          preferencePanel: { open: true, openedPanelValue: GridPreferencePanelsValue.filters },
        }}
        filterModel={{ items: [{ field: 'brand', operator: 'isAnyOf', value: 'abc' }] }}
        onFilterModelChange={onFilterModelChange}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Value' }));
    await user.keyboard('Nike{Enter}');

    expect(onFilterModelChange.mock.lastCall?.[0].items[0].value).to.deep.equal(['Nike']);
  });

  it('should keep filter operator and value if available', () => {
    render(
      <TestCase
        initialState={{
          filter: {
            filterModel: {
              items: [
                {
                  field: 'brand',
                  value: 'Puma',
                  operator: 'equals',
                },
              ],
            },
          },
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
      />,
    );
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' }).value).to.equal('Puma');
    expect(getSelectByName('Operator').value).to.equal('equals');
    expect(getColumnValues(0)).to.deep.equal(['Puma']);

    setColumnValue('slogan');

    expect(getColumnValues(0)).to.deep.equal([]);
    expect(getSelectByName('Operator').value).to.equal('equals');
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' }).value).to.equal('Puma');
  });

  it('should reset value if operator is not available for the new column', () => {
    render(
      <TestCase
        initialState={{
          filter: {
            filterModel: {
              items: [
                {
                  field: 'brand',
                  operator: 'contains',
                  value: 'Pu',
                },
              ],
            },
          },
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
      />,
    );
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' }).value).to.equal('Pu');
    expect(getSelectByName('Operator').value).to.equal('contains');
    expect(getColumnValues(0)).to.deep.equal(['Puma']);

    setColumnValue('slogan');

    expect(getColumnValues(0)).to.deep.equal([]);
    expect(getSelectByName('Operator').value).to.equal('from');
    expect(screen.getByTestId<HTMLInputElement>('customInput').value).to.equal('');
  });

  it('should reset value if the new operator has no input component', () => {
    const onFilterModelChange = vi.fn();

    render(
      <TestCase
        initialState={{
          filter: {
            filterModel: {
              items: [
                {
                  field: 'brand',
                  operator: 'contains',
                  value: 'Pu',
                },
              ],
            },
          },
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
        onFilterModelChange={onFilterModelChange}
      />,
    );
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' }).value).to.equal('Pu');
    expect(getSelectByName('Operator').value).to.equal('contains');
    expect(getColumnValues(0)).to.deep.equal(['Puma']);

    expect(onFilterModelChange.mock.calls.length).to.equal(0);

    setOperatorValue('isEmpty');

    expect(onFilterModelChange.mock.calls.length).to.equal(1);
    expect(onFilterModelChange.mock.lastCall?.[0].items[0].value).to.equal(undefined);

    expect(getSelectByName('Operator').value).to.equal('isEmpty');
  });

  it('should reset filter value if not available in the new valueOptions', () => {
    render(
      <TestCase
        rows={[
          { id: 1, reference: 'REF_1', origin: 'Italy', destination: 'Germany' },
          { id: 2, reference: 'REF_2', origin: 'Germany', destination: 'UK' },
          { id: 3, reference: 'REF_3', origin: 'Germany', destination: 'Italy' },
        ]}
        columns={[
          { field: 'reference' },
          { field: 'origin', type: 'singleSelect', valueOptions: ['Italy', 'Germany'] },
          {
            field: 'destination',
            type: 'singleSelect',
            valueOptions: ['Italy', 'Germany', 'UK'],
          },
        ]}
        initialState={{
          filter: {
            filterModel: {
              items: [{ field: 'destination', operator: 'is', value: 'UK' }],
            },
          },
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
      />,
    );
    expect(getColumnValues(0)).to.deep.equal(['REF_2']);

    setColumnValue('origin');

    expect(getColumnValues(0)).to.deep.equal(['REF_1', 'REF_2', 'REF_3']);
  });

  it('should keep the value if available in the new valueOptions', () => {
    const IT = { value: 'IT', label: 'Italy' };
    const GE = { value: 'GE', label: 'Germany' };

    render(
      <TestCase
        rows={[
          { id: 1, reference: 'REF_1', origin: 'IT', destination: 'GE' },
          { id: 2, reference: 'REF_2', origin: 'GE', destination: 'UK' },
          { id: 3, reference: 'REF_3', origin: 'GE', destination: 'IT' },
        ]}
        columns={[
          { field: 'reference' },
          { field: 'origin', type: 'singleSelect', valueOptions: [IT, GE] },
          { field: 'destination', type: 'singleSelect', valueOptions: ['IT', 'GE', 'UK'] },
        ]}
        initialState={{
          filter: {
            filterModel: {
              items: [{ field: 'destination', operator: 'is', value: 'GE' }],
            },
          },
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
      />,
    );

    expect(getColumnValues(0)).to.deep.equal(['REF_1']);

    setColumnValue('origin');

    expect(getColumnValues(0)).to.deep.equal(['REF_2', 'REF_3']);
  });

  it('should reset filter value if not available in the new valueOptions with operator "isAnyOf"', () => {
    render(
      <TestCase
        rows={[
          { id: 1, reference: 'REF_1', origin: 'Italy', destination: 'Germany' },
          { id: 2, reference: 'REF_2', origin: 'Germany', destination: 'UK' },
          { id: 3, reference: 'REF_3', origin: 'Germany', destination: 'Italy' },
        ]}
        columns={[
          { field: 'reference' },
          { field: 'origin', type: 'singleSelect', valueOptions: ['Italy', 'Germany'] },
          {
            field: 'destination',
            type: 'singleSelect',
            valueOptions: ['Italy', 'Germany', 'UK'],
          },
        ]}
        initialState={{
          filter: {
            filterModel: {
              items: [{ field: 'destination', operator: 'isAnyOf', value: ['UK'] }],
            },
          },
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
      />,
    );

    expect(getColumnValues(0)).to.deep.equal(['REF_2']);
    setColumnValue('origin');
    expect(getColumnValues(0)).to.deep.equal(['REF_1', 'REF_2', 'REF_3']);
  });

  it('should keep the value if available in the new valueOptions with operator "isAnyOf"', () => {
    const IT = { value: 'IT', label: 'Italy' };
    const GE = { value: 'GE', label: 'Germany' };

    render(
      <TestCase
        rows={[
          { id: 1, reference: 'REF_1', origin: 'IT', destination: 'GE' },
          { id: 2, reference: 'REF_2', origin: 'GE', destination: 'UK' },
          { id: 3, reference: 'REF_3', origin: 'GE', destination: 'IT' },
        ]}
        columns={[
          { field: 'reference' },
          { field: 'origin', type: 'singleSelect', valueOptions: [IT, GE] },
          { field: 'destination', type: 'singleSelect', valueOptions: ['IT', 'GE', 'UK'] },
        ]}
        initialState={{
          filter: {
            filterModel: {
              items: [{ field: 'destination', operator: 'isAnyOf', value: ['GE'] }],
            },
          },
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
      />,
    );

    expect(getColumnValues(0)).to.deep.equal(['REF_1']);
    setColumnValue('origin');
    expect(getColumnValues(0)).to.deep.equal(['REF_2', 'REF_3']);
  });

  it('should reset filter value if moving from multiple to single value operator', () => {
    render(
      <TestCase
        rows={[
          { id: 1, reference: 'REF_1', origin: 'Italy', destination: 'Germany' },
          { id: 2, reference: 'REF_2', origin: 'Germany', destination: 'UK' },
          { id: 3, reference: 'REF_3', origin: 'Germany', destination: 'Italy' },
        ]}
        columns={[
          { field: 'reference' },
          { field: 'origin', type: 'singleSelect', valueOptions: ['Italy', 'Germany'] },
          {
            field: 'destination',
            type: 'singleSelect',
            valueOptions: ['Italy', 'Germany', 'UK'],
          },
        ]}
        initialState={{
          filter: {
            filterModel: {
              items: [{ field: 'destination', operator: 'isAnyOf', value: ['UK'] }],
            },
          },
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
      />,
    );
    expect(getColumnValues(0)).to.deep.equal(['REF_2']);

    setOperatorValue('is');

    expect(getColumnValues(0)).to.deep.equal(['REF_1', 'REF_2', 'REF_3']);
  });

  it('should close filter panel when removing the last filter', async () => {
    const onFilterModelChange = vi.fn();

    render(
      <TestCase
        rows={[
          { id: 1, val: 'VAL_1' },
          { id: 2, val: 'VAL_2' },
          { id: 3, val: 'VAL_3' },
        ]}
        columns={[{ field: 'id' }, { field: 'val' }]}
        initialState={{
          filter: {
            filterModel: {
              items: [{ field: 'val', operator: 'contains', value: 'UK' }],
            },
          },
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
        onFilterModelChange={onFilterModelChange}
      />,
    );
    expect(screen.queryAllByRole('dialog').length).to.deep.equal(1);

    deleteFilterForm();

    expect(screen.queryAllByRole('dialog').length).to.deep.equal(0);
  });

  // See https://github.com/mui/mui-x/issues/24012
  it('should focus the column input when the panel opens', () => {
    render(
      <TestCase
        initialState={{
          preferencePanel: {
            open: true,
            openedPanelValue: GridPreferencePanelsValue.filters,
          },
        }}
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Column' })).toHaveFocus();
  });

  // See https://github.com/mui/mui-x/issues/5402
  it('should not remove `isEmpty` filter from model when filter panel is opened through column menu', () => {
    render(
      <TestCase
        initialState={{
          filter: {
            filterModel: {
              items: [{ field: 'brand', operator: 'isEmpty' }],
            },
          },
        }}
      />,
    );

    // open filter panel
    const columnCell = getColumnHeaderCell(0);
    const menuIconButton = columnCell.querySelector('button[aria-label="brand column menu"]')!;
    fireEvent.click(menuIconButton);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Filter' }));

    // check that the filter is still in the model
    expect(getSelectByName('Column').value).to.equal('brand');
    expect(getSelectByName('Operator').value).to.equal('isEmpty');
  });

  // See https://github.com/mui/mui-x/issues/21404
  (['string', 'singleSelect'] as const).forEach((type) => {
    it(`should forward InputComponentProps for ${type} isAnyOf operator`, () => {
      const operators =
        type === 'string' ? getGridStringOperators() : getGridSingleSelectOperators();
      render(
        <TestCase
          columns={[
            {
              field: 'brand',
              type,
              ...(type === 'singleSelect' && { valueOptions: ['Nike', 'Adidas', 'Puma'] }),
              filterOperators: operators.map((op) =>
                op.value === 'isAnyOf'
                  ? { ...op, InputComponentProps: { 'data-testid': 'custom-autocomplete' } }
                  : op,
              ),
            },
          ]}
          initialState={{
            filter: {
              filterModel: {
                items: [{ field: 'brand', operator: 'isAnyOf' }],
              },
            },
            preferencePanel: {
              open: true,
              openedPanelValue: GridPreferencePanelsValue.filters,
            },
          }}
        />,
      );
      expect(screen.getByTestId('custom-autocomplete')).to.not.equal(null);
    });
  });

  // See https://github.com/mui/mui-x/issues/7901#issuecomment-1427058922
  it('should remove `isAnyOf` filter from the model when filter panel is opened through column menu', () => {
    render(
      <TestCase
        initialState={{
          filter: {
            filterModel: {
              items: [{ field: 'country', operator: 'isAnyOf', value: [] }],
            },
          },
        }}
      />,
    );

    // open filter panel
    const columnCell = getColumnHeaderCell(3);
    const menuIconButton = columnCell.querySelector('button[aria-label="country column menu"]')!;
    fireEvent.click(menuIconButton);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Filter' }));

    // check that the filter is changed to default one (`is`)
    expect(getSelectByName('Column').value).to.equal('country');
    expect(getSelectByName('Operator').value).to.equal('is');
  });

  // See https://github.com/mui/mui-x/issues/20106
  describe('value input with a controlled filterModel', () => {
    const controlledProps: Partial<DataGridProps> = {
      filterModel: { items: [{ id: 1, field: 'brand', operator: 'contains', value: 'a' }] },
      initialState: {
        preferencePanel: {
          open: true,
          openedPanelValue: GridPreferencePanelsValue.filters,
        },
      },
    };

    it('should keep the value typed after a clear when the cleared model comes back late', async () => {
      const onFilterModelChange = vi.fn();
      const { setProps } = render(
        <TestCase {...controlledProps} onFilterModelChange={onFilterModelChange} />,
      );
      const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' });

      fireEvent.change(input, { target: { value: '' } });
      await waitFor(() => {
        expect(onFilterModelChange.mock.calls.length).to.equal(1);
      });
      const clearedModel = onFilterModelChange.mock.lastCall?.[0];

      // Typed before the cleared model is passed back to the grid
      fireEvent.change(input, { target: { value: 'Puma' } });
      setProps({ filterModel: clearedModel });
      expect(input.value).to.equal('Puma');

      await waitFor(() => {
        expect(onFilterModelChange.mock.lastCall?.[0].items[0].value).to.equal('Puma');
      });
    });

    it('should keep the value typed after a clear when the cleared model comes back after that value is applied', async () => {
      const onFilterModelChange = vi.fn();
      const { setProps } = render(
        <TestCase {...controlledProps} onFilterModelChange={onFilterModelChange} />,
      );
      const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' });

      fireEvent.change(input, { target: { value: '' } });
      await waitFor(() => {
        expect(onFilterModelChange.mock.calls.length).to.equal(1);
      });
      const clearedModel = onFilterModelChange.mock.lastCall?.[0];

      fireEvent.change(input, { target: { value: 'Puma' } });
      await waitFor(() => {
        expect(onFilterModelChange.mock.calls.length).to.equal(2);
      });
      const newModel = onFilterModelChange.mock.lastCall?.[0];

      setProps({ filterModel: clearedModel });
      expect(input.value).to.equal('Puma');
      setProps({ filterModel: newModel });
      expect(input.value).to.equal('Puma');
    });

    it('should keep the value typed after two clears when the models come back late', async () => {
      const onFilterModelChange = vi.fn();
      const { setProps } = render(
        <TestCase {...controlledProps} onFilterModelChange={onFilterModelChange} />,
      );
      const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' });

      fireEvent.change(input, { target: { value: '' } });
      await waitFor(() => {
        expect(onFilterModelChange.mock.calls.length).to.equal(1);
      });
      fireEvent.change(input, { target: { value: 'P' } });
      await waitFor(() => {
        expect(onFilterModelChange.mock.calls.length).to.equal(2);
      });
      fireEvent.change(input, { target: { value: '' } });
      await waitFor(() => {
        expect(onFilterModelChange.mock.calls.length).to.equal(3);
      });
      const [firstClearModel, typedModel, secondClearModel] = onFilterModelChange.mock.calls.map(
        (call) => call[0],
      );

      // Typed before any of the models is passed back to the grid
      fireEvent.change(input, { target: { value: 'Puma' } });
      setProps({ filterModel: firstClearModel });
      expect(input.value).to.equal('Puma');
      setProps({ filterModel: typedModel });
      expect(input.value).to.equal('Puma');
      setProps({ filterModel: secondClearModel });
      expect(input.value).to.equal('Puma');

      await waitFor(() => {
        expect(onFilterModelChange.mock.lastCall?.[0].items[0].value).to.equal('Puma');
      });
    });

    it('should clear the input when the value is removed from outside', async () => {
      const onFilterModelChange = vi.fn();
      const { setProps } = render(
        <TestCase {...controlledProps} onFilterModelChange={onFilterModelChange} />,
      );
      const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Value' });

      // A clear from the input that is never passed back to the grid
      fireEvent.change(input, { target: { value: '' } });
      await waitFor(() => {
        expect(onFilterModelChange.mock.calls.length).to.equal(1);
      });

      fireEvent.change(input, { target: { value: 'Puma' } });
      await waitFor(() => {
        expect(onFilterModelChange.mock.calls.length).to.equal(2);
      });
      const model = onFilterModelChange.mock.lastCall?.[0];
      setProps({ filterModel: model });
      expect(input.value).to.equal('Puma');

      // Spreading the item keeps the tag that the input added to it
      setProps({ filterModel: { items: [{ ...model.items[0], value: undefined }] } });
      expect(input.value).to.equal('');

      setProps({
        filterModel: { items: [{ id: 1, field: 'brand', operator: 'contains', value: 'Nike' }] },
      });
      expect(input.value).to.equal('Nike');
      setProps({
        filterModel: { items: [{ id: 1, field: 'brand', operator: 'contains', value: null }] },
      });
      expect(input.value).to.equal('');
    });
  });

  describe('slot: filterFormColumnInput', () => {
    function CustomColumnInput(props: GridFilterFormColumnInputProps & { testId?: string }) {
      const { columns, value, onChange, disabled, className, testId } = props;
      return (
        <div className={className} data-testid={testId}>
          {columns.map((col) => (
            <button
              key={col.field}
              type="button"
              aria-pressed={col.field === value}
              disabled={disabled}
              onClick={() => onChange(col.field)}
            >
              {col.headerName ?? col.field}
            </button>
          ))}
        </div>
      );
    }

    it('should render the custom column input with the filterable columns', () => {
      render(
        <TestCase
          slots={{ filterFormColumnInput: CustomColumnInput }}
          slotProps={{ filterFormColumnInput: { testId: 'custom-column-input' } as any }}
          initialState={{
            preferencePanel: {
              open: true,
              openedPanelValue: GridPreferencePanelsValue.filters,
            },
          }}
          filterModel={{ items: [{ field: 'brand', operator: 'contains' }] }}
        />,
      );

      const input = screen.getByTestId('custom-column-input');
      expect(input).to.have.class('MuiDataGrid-filterFormColumnInput');
      expect(
        within(input)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).to.deep.equal(['brand', 'slogan', 'isPublished', 'country', 'status']);
      expect(within(input).getByRole('button', { name: 'brand' })).to.have.attribute(
        'aria-pressed',
        'true',
      );
      expect(within(input).getByRole('button', { name: 'brand' })).toHaveFocus();
    });

    it('should update the filter item when the custom column input calls onChange', () => {
      const onFilterModelChange = vi.fn();
      render(
        <TestCase
          slots={{ filterFormColumnInput: CustomColumnInput }}
          initialState={{
            preferencePanel: {
              open: true,
              openedPanelValue: GridPreferencePanelsValue.filters,
            },
          }}
          filterModel={{ items: [{ id: 1, field: 'brand', operator: 'equals', value: 'Puma' }] }}
          onFilterModelChange={onFilterModelChange}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'slogan' }));

      expect(onFilterModelChange.mock.lastCall![0].items).to.deep.equal([
        { id: 1, field: 'slogan', operator: 'equals', value: 'Puma' },
      ]);
    });

    it('should pass `columnInputProps` to the column input slot', () => {
      render(
        <TestCase
          slots={{ filterFormColumnInput: CustomColumnInput }}
          slotProps={{
            filterPanel: { filterFormProps: { columnInputProps: { testId: 'from-form-props' } } },
          }}
          initialState={{
            preferencePanel: {
              open: true,
              openedPanelValue: GridPreferencePanelsValue.filters,
            },
          }}
          filterModel={{ items: [{ field: 'brand', operator: 'contains' }] }}
        />,
      );

      expect(screen.queryByTestId('from-form-props')).not.to.equal(null);
    });
  });

  describe('singleSelect blank option', () => {
    const openValueOptions = async (user: ReturnType<typeof render>['user']) => {
      await user.click(screen.getByRole('combobox', { name: 'Value' }));
      return screen.findByRole('listbox');
    };

    it('should label the blank option instead of rendering it as an empty row', async () => {
      const { user } = render(
        <TestCase
          initialState={{
            preferencePanel: {
              open: true,
              openedPanelValue: GridPreferencePanelsValue.filters,
            },
          }}
          filterModel={{ items: [{ field: 'country', operator: 'is' }] }}
        />,
      );

      const listbox = await openValueOptions(user);
      expect(
        within(listbox)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).to.deep.equal(['any', 'United States', 'Germany', 'France']);
    });

    // See https://github.com/mui/mui-x/issues/5996
    it('should not prepend a blank option when `valueOptions` already declares one', async () => {
      const { user } = render(
        <TestCase
          columns={[
            {
              field: 'country',
              type: 'singleSelect',
              valueOptions: [
                { value: '', label: 'None' },
                { value: 'US', label: 'United States' },
              ],
            },
          ]}
          initialState={{
            preferencePanel: {
              open: true,
              openedPanelValue: GridPreferencePanelsValue.filters,
            },
          }}
          filterModel={{ items: [{ field: 'country', operator: 'is' }] }}
        />,
      );

      const listbox = await openValueOptions(user);
      expect(
        within(listbox)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).to.deep.equal(['None', 'United States']);
    });

    it('should reset the filter value when picking the blank option', async () => {
      const onFilterModelChange = vi.fn();
      const { user } = render(
        <TestCase
          initialState={{
            preferencePanel: {
              open: true,
              openedPanelValue: GridPreferencePanelsValue.filters,
            },
          }}
          filterModel={{ items: [{ id: 1, field: 'country', operator: 'is', value: 'Germany' }] }}
          onFilterModelChange={onFilterModelChange}
        />,
      );

      const listbox = await openValueOptions(user);
      await user.click(within(listbox).getByRole('option', { name: 'any' }));

      expect(onFilterModelChange.mock.lastCall?.[0].items).to.deep.equal([
        { id: 1, field: 'country', operator: 'is', value: undefined },
      ]);
    });
  });
});
