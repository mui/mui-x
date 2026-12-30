import type { RefObject } from '@mui/x-internals/types';
import { useGridApiRef, DataGrid, renderEditLongTextCell } from '@mui/x-data-grid';
import type { GridApi, DataGridProps } from '@mui/x-data-grid';
import { act, createRenderer, screen, within } from '@mui/internal-test-utils';
import { getCell, openLongTextEditPopup, spyApi } from 'test/utils/helperFn';
import { vi, describe, it, expect, beforeEach } from 'vitest';

describe('<DataGrid /> - Edit components', () => {
  const { render } = createRenderer();

  let apiRef: RefObject<GridApi | null>;

  const defaultData: Pick<DataGridProps, 'rows' | 'columns'> = { columns: [], rows: [] };

  function TestCase(props: Partial<DataGridProps>) {
    apiRef = useGridApiRef();
    return (
      <div style={{ width: 300, height: 300 }}>
        <DataGrid apiRef={apiRef} {...defaultData} {...props} />
      </div>
    );
  }

  describe('column type: longText', () => {
    beforeEach(() => {
      defaultData.rows = [{ id: 0, bio: 'This is a long text\nwith multiple lines' }];
      defaultData.columns = [{ field: 'bio', type: 'longText', editable: true }];
    });

    it('should render textarea in popup on edit mode', async () => {
      const { user } = render(<TestCase />);

      const cell = getCell(0, 0);
      await openLongTextEditPopup(cell, user);

      const textarea = screen.getByRole<HTMLTextAreaElement>('textbox');
      expect(textarea.tagName).to.equal('TEXTAREA');
      expect(textarea.value).to.equal('This is a long text\nwith multiple lines');
    });

    it('should call setEditCellValue with debounce', async () => {
      const { user } = render(<TestCase />);
      const spiedSetEditCellValue = spyApi(apiRef.current!, 'setEditCellValue');

      const cell = getCell(0, 0);
      await openLongTextEditPopup(cell, user);

      const textarea = screen.getByRole<HTMLTextAreaElement>('textbox');
      await user.clear(textarea);
      await user.type(textarea, 'New text');

      expect(spiedSetEditCellValue.mock.lastCall?.[0]).to.deep.equal({
        id: 0,
        field: 'bio',
        value: 'New text',
        debounceMs: 200,
        unstable_skipValueParser: true,
      });
    });

    it('should pass the value prop to the textarea', async () => {
      defaultData.columns[0].valueParser = (value) => (value as string).toUpperCase();
      const { user } = render(<TestCase />);

      const cell = getCell(0, 0);
      await openLongTextEditPopup(cell, user);

      const textarea = screen.getByRole<HTMLTextAreaElement>('textbox');
      await user.clear(textarea);
      await user.type(textarea, 'hello');
      expect(textarea.value).to.equal('HELLO');
    });

    it('should insert newline on Shift+Enter', async () => {
      const { user } = render(<TestCase />);

      const cell = getCell(0, 0);
      await openLongTextEditPopup(cell, user);

      const textarea = screen.getByRole<HTMLTextAreaElement>('textbox');
      await user.clear(textarea);
      await user.type(textarea, 'Line 1{Shift>}{Enter}{/Shift}Line 2');

      expect(textarea.value).to.equal('Line 1\nLine 2');
      // Should still be in edit mode
      expect(cell).to.have.class('MuiDataGrid-cell--editing');
    });

    it('should cancel editing on Escape', async () => {
      const { user } = render(<TestCase />);

      const cell = getCell(0, 0);
      await openLongTextEditPopup(cell, user);

      expect(cell).to.have.class('MuiDataGrid-cell--editing');

      const textarea = screen.getByRole<HTMLTextAreaElement>('textbox');
      await user.type(textarea, '{Escape}');

      expect(cell).not.to.have.class('MuiDataGrid-cell--editing');
    });

    it('should call onValueChange if defined', async () => {
      const onValueChange = vi.fn();

      defaultData.columns[0].renderEditCell = (params) =>
        renderEditLongTextCell({ ...params, onValueChange });

      const { user } = render(<TestCase />);

      const cell = getCell(0, 0);
      await openLongTextEditPopup(cell, user);

      const textarea = screen.getByRole<HTMLTextAreaElement>('textbox');
      await user.clear(textarea);
      await user.type(textarea, 'New');

      expect(onValueChange.mock.calls.length).to.be.greaterThan(0);
      expect(onValueChange.mock.lastCall?.[1]).to.equal('New');
    });

    it('should focus textarea when edit mode starts', async () => {
      const { user } = render(<TestCase />);

      const cell = getCell(0, 0);
      await openLongTextEditPopup(cell, user);

      const textarea = screen.getByRole<HTMLTextAreaElement>('textbox');
      expect(document.activeElement).to.equal(textarea);
    });

    it('should render popup with role="dialog"', async () => {
      const { user } = render(<TestCase />);

      const cell = getCell(0, 0);
      await openLongTextEditPopup(cell, user);

      const popup = screen.getByRole('dialog');
      expect(popup).not.to.equal(null);
      expect(popup).to.have.attribute('aria-label', 'bio');
    });
  });

  describe('column type: singleSelect', () => {
    beforeEach(() => {
      defaultData.rows = [{ id: 0, name: 'Alice', department: 'Market' }];
      defaultData.columns = [
        { field: 'name', editable: true },
        {
          field: 'department',
          type: 'singleSelect',
          valueOptions: ['Market', 'Finance', 'Development'],
          editable: true,
        },
      ];
    });

    // https://github.com/mui/mui-x/issues/16873
    it('should support the keyboard in a menu opened by clicking the select while another cell of the row has focus', async () => {
      const { user } = render(<TestCase editMode="row" />);

      await user.dblClick(getCell(0, 0));
      await user.click(within(getCell(0, 1)).getByRole('combobox'));
      expect(screen.getByRole('option', { name: 'Market' })).toHaveFocus();

      await user.keyboard('d');
      expect(screen.getByRole('option', { name: 'Development' })).toHaveFocus();

      await user.keyboard('{Enter}');
      expect(getCell(0, 1)).to.have.text('Development');
    });

    it('should focus the select when it receives the cell focus with the menu closed', async () => {
      const { user } = render(<TestCase editMode="row" />);

      await user.dblClick(getCell(0, 0));
      await act(async () => apiRef.current?.setCellFocus(0, 'department'));
      expect(within(getCell(0, 1)).getByRole('combobox')).toHaveFocus();
    });
  });
});
