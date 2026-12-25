import * as React from 'react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { createRenderer, fireEvent, screen } from '@mui/internal-test-utils';
import { DataGrid } from '@mui/x-data-grid';
import type { DataGridProps, GridColDef, GridFilterModel } from '@mui/x-data-grid';
import { describe, it, expect, vi } from 'vitest';
import materialSlots from '../material';

describe('<DataGrid /> - Material Slots', () => {
  const { render } = createRenderer();

  const baselineProps: DataGridProps = {
    rows: [
      { id: 0, brand: 'Nike' },
      { id: 1, brand: 'Adidas' },
    ],
    columns: [{ field: 'brand' }] as GridColDef[],
  };

  function TestDataGrid(props: Partial<DataGridProps>) {
    return (
      <div style={{ width: 300, height: 500 }}>
        <DataGrid {...baselineProps} {...props} />
      </div>
    );
  }

  const filterModelEmpty: GridFilterModel = {
    items: [{ field: 'brand', operator: 'contains' }],
  };

  describe('BaseTextField', () => {
    it('resolves theme defaults and gives explicit material props priority', () => {
      const Field = materialSlots.baseTextField;
      const theme = createTheme({
        components: { MuiTextField: { defaultProps: { variant: 'filled', size: 'small' } } },
      });
      render(
        <ThemeProvider theme={theme}>
          <Field label="Default" />
          <Field label="Override" size="small" material={{ variant: 'standard', size: 'medium' }} />
        </ThemeProvider>,
      );

      const defaultInput = screen.getByRole('textbox', { name: 'Default' });
      expect(defaultInput.closest('.MuiFilledInput-root')).not.to.equal(null);
      expect(defaultInput.closest('.MuiInputBase-sizeSmall')).not.to.equal(null);
      const overridden = screen.getByRole('textbox', { name: 'Override' });
      expect(overridden.closest('.MuiInput-root')).not.to.equal(null);
      expect(overridden.closest('.MuiInputBase-sizeSmall')).to.equal(null);
    });

    it('should forward slotProps.htmlInput to the native input', () => {
      render(
        <TestDataGrid
          filterModel={filterModelEmpty}
          slotProps={{
            panel: { open: true },
            baseTextField: {
              slotProps: {
                htmlInput: { 'data-testid': 'html-input-from-slotProps' } as any,
              },
            },
          }}
        />,
      );
      expect(screen.getByTestId('html-input-from-slotProps')).not.to.equal(null);
    });

    it('should forward slotProps.input to the Input component', () => {
      render(
        <TestDataGrid
          filterModel={filterModelEmpty}
          slotProps={{
            panel: { open: true },
            baseTextField: {
              slotProps: {
                input: { className: 'custom-input-class' },
              },
            },
          }}
        />,
      );
      const input = document.querySelector('.custom-input-class');
      expect(input).not.to.equal(null);
    });

    it('should forward material prop to MUITextField', () => {
      render(
        <TestDataGrid
          filterModel={filterModelEmpty}
          slotProps={{
            panel: { open: true },
            baseTextField: {
              material: { 'data-testid': 'material-textfield' } as any,
            },
          }}
        />,
      );
      expect(screen.getByTestId('material-textfield')).not.to.equal(null);
    });

    it('material should not override slotProps', () => {
      render(
        <TestDataGrid
          filterModel={filterModelEmpty}
          slotProps={{
            panel: { open: true },
            baseTextField: {
              slotProps: { htmlInput: { 'data-testid': 'from-slotProps' } as any },
              material: {
                slotProps: { htmlInput: { 'data-testid': 'from-material' } },
              } as any,
            },
          }}
        />,
      );
      expect(screen.getByTestId('from-slotProps')).not.to.equal(null);
    });
  });

  describe('BaseSelect', () => {
    const Select = materialSlots.baseSelect;
    const Option = materialSlots.baseSelectOption;

    it('keeps the label associated with a native select', () => {
      render(
        <Select
          native
          id="brand"
          labelId="brand-label"
          label="Brand"
          value="nike"
          onChange={vi.fn()}
        >
          <Option native value="nike">
            Nike
          </Option>
        </Select>,
      );
      const select = screen.getByRole('combobox', { name: 'Brand' });
      expect(select.tagName).to.equal('SELECT');
      expect(select.getAttribute('id')).to.equal('brand');
    });

    it('forwards multiple values and custom rendering to the non-native select', () => {
      const onOpen = vi.fn();
      render(
        <Select
          id="brands"
          labelId="brands-label"
          label="Brands"
          multiple
          onOpen={onOpen}
          value={['nike', 'adidas']}
          renderValue={(values) => values.join(' / ')}
        >
          <Option native={false} value="nike">
            Nike
          </Option>
          <Option native={false} value="adidas">
            Adidas
          </Option>
        </Select>,
      );
      const select = screen.getByRole('combobox', { name: /Brands/ });
      expect(select.textContent).to.equal('nike / adidas');
      fireEvent.mouseDown(select, { button: 0 });
      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('listbox')).not.to.equal(null);
    });
  });

  describe('BaseCheckbox', () => {
    it('should forward slotProps.htmlInput to the checkbox input element', () => {
      render(
        <TestDataGrid
          checkboxSelection
          slotProps={{
            baseCheckbox: {
              slotProps: {
                htmlInput: { 'data-testid': 'checkbox-html-input' } as any,
              },
            },
          }}
        />,
      );
      expect(screen.getAllByTestId('checkbox-html-input').length).not.to.equal(0);
    });

    it('should forward material prop to MUI Checkbox', () => {
      render(
        <TestDataGrid
          checkboxSelection
          slotProps={{
            baseCheckbox: {
              material: { color: 'secondary' } as any,
            },
          }}
        />,
      );
      const checkbox = document.querySelector('.MuiCheckbox-colorSecondary');
      expect(checkbox).not.to.equal(null);
    });

    it('should merge material.slotProps.input with slotProps.htmlInput', () => {
      render(
        <TestDataGrid
          checkboxSelection
          slotProps={{
            baseCheckbox: {
              slotProps: {
                htmlInput: { 'data-testid': 'from-slotProps' } as any,
              },
              material: {
                slotProps: { input: { 'data-from-material': 'true' } },
              } as any,
            },
          }}
        />,
      );
      const input = screen.getAllByTestId('from-slotProps')[0];
      expect(input).not.to.equal(null);
      expect(input.getAttribute('data-from-material')).to.equal('true');
    });

    it('should combine inputRef, slotProps.htmlInput.ref, and material.slotProps.input.ref via useForkRef', () => {
      const BaseCheckbox = materialSlots.baseCheckbox;
      const inputRef = React.createRef<HTMLInputElement>();
      const htmlInputRef = React.createRef<HTMLInputElement>();
      const materialInputRef = React.createRef<HTMLInputElement>();

      render(
        <BaseCheckbox
          inputRef={inputRef}
          slotProps={{
            htmlInput: { ref: htmlInputRef } as any,
          }}
          material={
            {
              slotProps: { input: { ref: materialInputRef } },
            } as any
          }
        />,
      );

      expect(inputRef.current).not.to.equal(null);
      expect(inputRef.current!.tagName).to.equal('INPUT');
      expect(htmlInputRef.current).to.equal(inputRef.current);
      expect(materialInputRef.current).to.equal(inputRef.current);
    });
  });

  describe('BaseAutocomplete', () => {
    const multiSelectColumns: GridColDef[] = [
      {
        field: 'brand',
        type: 'singleSelect',
        valueOptions: ['Nike', 'Adidas', 'Puma'],
      },
    ];

    const multiSelectFilterModel: GridFilterModel = {
      items: [{ field: 'brand', operator: 'isAnyOf' }],
    };

    it('uses the column label for selected object options', () => {
      render(
        <TestDataGrid
          columns={[
            {
              field: 'brand',
              type: 'singleSelect',
              valueOptions: [{ value: 'nk', label: 'Nike' }],
              getOptionLabel: (option) =>
                typeof option === 'object' ? `Brand ${option.label}` : String(option),
            },
          ]}
          filterModel={{ items: [{ field: 'brand', operator: 'isAnyOf', value: ['nk'] }] }}
          slotProps={{ panel: { open: true } }}
        />,
      );

      expect(screen.getByText('Brand Nike').closest('.MuiChip-root')).not.to.equal(null);
    });

    it('rootProps.slotProps.baseTextField should apply to Autocomplete inner TextField', () => {
      render(
        <TestDataGrid
          columns={multiSelectColumns}
          filterModel={multiSelectFilterModel}
          slotProps={{
            panel: { open: true },
            baseTextField: { 'data-testid': 'base-textfield-override' } as any,
          }}
        />,
      );
      expect(screen.getByTestId('base-textfield-override')).not.to.equal(null);
    });

    it('rootProps.slotProps.baseTextField.slotProps should apply to Autocomplete inner TextField', () => {
      render(
        <TestDataGrid
          columns={multiSelectColumns}
          filterModel={multiSelectFilterModel}
          slotProps={{
            panel: { open: true },
            baseTextField: {
              slotProps: {
                htmlInput: { 'data-testid': 'ac-html-input' } as any,
                input: { className: 'ac-custom-input' },
                inputLabel: { className: 'ac-custom-input-label' },
              },
            },
          }}
        />,
      );
      expect(screen.getByTestId('ac-html-input')).not.to.equal(null);
      expect(document.querySelector('.ac-custom-input')).not.to.equal(null);
      expect(document.querySelector('.ac-custom-input-label')).not.to.equal(null);
    });
  });
});
