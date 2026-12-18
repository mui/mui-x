import * as React from 'react';
import { act, createRenderer, screen } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import InputBase from '@mui/material/InputBase';
import { DataGrid, gridClasses } from '@mui/x-data-grid';
import type { DataGridProps, GridColDef } from '@mui/x-data-grid';
import { getCell, getColumnHeaderCell } from 'test/utils/helperFn';
import { isJSDOM } from 'test/utils/skipIf';
import { afterEach, describe, expect, it } from 'vitest';
import type { userEvent as BrowserUserEvent } from 'vitest/browser';

const columns: GridColDef[] = [
  { field: 'name', editable: true },
  { field: 'age', type: 'number' },
];
const rows = [
  { id: 1, name: 'Ada', age: 36 },
  { id: 2, name: 'Grace', age: 45 },
];

const ringTheme = createTheme({ focusVisible: { outlineColor: 'rgb(1, 2, 3)' } });

const ringOf = (element: Element) => {
  const layer = getComputedStyle(element, '::before');
  return {
    style: layer.content === 'none' ? 'none' : layer.outlineStyle,
    color: layer.outlineColor,
    offset: layer.outlineOffset,
  };
};

describe.skipIf(isJSDOM)('<DataGrid /> - theme.focusVisible', () => {
  const { render } = createRenderer();

  function Grid(props: Partial<DataGridProps>) {
    return (
      <div style={{ width: 400, height: 300 }}>
        <DataGrid rows={rows} columns={columns} checkboxSelection hideFooter {...props} />
      </div>
    );
  }

  it('draws the theme ring inside the column header and the cell reached with the keyboard', async () => {
    const { user } = render(
      <ThemeProvider theme={ringTheme}>
        <Grid />
      </ThemeProvider>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('{ArrowRight}');
    const header = getColumnHeaderCell(1);
    expect(ringOf(header)).to.deep.equal({ style: 'solid', color: 'rgb(1, 2, 3)', offset: '-2px' });
    expect(header).to.have.style('outline-style', 'none');

    await user.keyboard('{ArrowDown}');
    const cell = getCell(0, 1);
    expect(ringOf(cell)).to.deep.equal({ style: 'solid', color: 'rgb(1, 2, 3)', offset: '-2px' });
    expect(cell).to.have.style('outline-style', 'none');
  });

  it('lets a focused checkbox draw the only ring in its cell', async () => {
    const { user } = render(
      <ThemeProvider theme={ringTheme}>
        <Grid />
      </ThemeProvider>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('{ArrowDown}');
    const cell = getCell(0, 0);
    expect(cell.querySelector('.Mui-focusVisible')).not.to.equal(null);
    expect(ringOf(cell).style).to.equal('none');
    expect(cell).to.have.style('outline-style', 'none');
  });

  it.each([{ imeFastEdit: false }, { imeFastEdit: true }])(
    'draws the theme ring on the editing cell instead of the clipped input ring with imeFastEdit: $imeFastEdit',
    async ({ imeFastEdit }) => {
      const { user } = render(
        <ThemeProvider theme={ringTheme}>
          <Grid experimentalFeatures={{ imeFastEdit }} />
        </ThemeProvider>,
      );

      await user.keyboard('{Tab}');
      await user.keyboard('{ArrowRight}');
      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');

      const cell = getCell(0, 1);
      expect(cell).to.have.class(gridClasses['cell--editing']);
      expect(ringOf(cell)).to.deep.equal({ style: 'solid', color: 'rgb(1, 2, 3)', offset: '-2px' });
      expect(cell.querySelector('.MuiInputBase-root')).to.have.style('outline-style', 'none');
    },
  );

  it.each(
    [
      {
        layout: 'a wrapper',
        editCell: () => (
          <div>
            <InputBase defaultValue="500" />
            <InputBase defaultValue="g" />
          </div>
        ),
      },
      {
        layout: 'a fragment',
        editCell: () => (
          <React.Fragment>
            <InputBase defaultValue="500" />
            <InputBase defaultValue="g" />
          </React.Fragment>
        ),
      },
    ].flatMap((testCase) => [false, true].map((imeFastEdit) => ({ ...testCase, imeFastEdit }))),
  )(
    'leaves the ring to the focused input of an edit cell with several inputs in $layout with imeFastEdit: $imeFastEdit',
    async ({ editCell, imeFastEdit }) => {
      const { user } = render(
        <ThemeProvider theme={ringTheme}>
          <Grid
            columns={[{ field: 'name', editable: true, renderEditCell: editCell }]}
            checkboxSelection={false}
            experimentalFeatures={{ imeFastEdit }}
          />
        </ThemeProvider>,
      );

      await user.keyboard('{Tab}');
      await user.keyboard('{ArrowDown}');
      await user.keyboard('{Enter}');
      const cell = getCell(0, 0);
      const [, unitInput] = cell.querySelectorAll('input');
      await act(async () => unitInput.focus());

      expect(ringOf(cell).style).to.equal('none');
      expect(unitInput.closest('.MuiInputBase-root')).to.have.style('outline-style', 'solid');
    },
  );

  it('leaves room for the ring of a control in a custom header', () => {
    render(
      <ThemeProvider theme={ringTheme}>
        <Grid
          columns={[
            {
              field: 'name',
              sortable: false,
              disableColumnMenu: true,
              renderHeader: () => <button type="button">Expand all</button>,
            },
          ]}
          checkboxSelection={false}
        />
      </ThemeProvider>,
    );

    const button = screen.getByRole('button', { name: 'Expand all' }).getBoundingClientRect();
    const content = document
      .querySelector(`.${gridClasses.columnHeaderTitleContainerContent}`)!
      .getBoundingClientRect();
    const container = document
      .querySelector(`.${gridClasses.columnHeaderTitleContainer}`)!
      .getBoundingClientRect();
    expect(button.left - content.left).to.be.at.least(4);
    expect(content.right - button.right).to.be.at.least(4);
    expect(button.top - content.top).to.be.at.least(4);
    expect(content.bottom - button.bottom).to.be.at.least(4);
    expect(button.left - container.left).to.be.at.least(4);
    expect(container.right - button.right).to.be.at.least(4);
  });

  it('draws the theme ring on the long text editor and keeps its elevation', async () => {
    const { user } = render(
      <ThemeProvider theme={ringTheme}>
        <Grid
          columns={[{ field: 'name', type: 'longText', editable: true }]}
          checkboxSelection={false}
        />
      </ThemeProvider>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Enter}');

    const editor = document.querySelector(`.${gridClasses.editLongTextCellPopperContent}`)!;
    expect(editor.contains(document.activeElement)).to.equal(true);
    expect(editor).to.have.style('outline-style', 'solid');
    expect(editor).to.have.style('outline-color', 'rgb(1, 2, 3)');
    expect(getComputedStyle(editor).boxShadow).to.match(/0px 2px 4px -1px/);
  });

  it('keeps the default cell outline without the option', async () => {
    const { user } = render(<Grid />);

    await user.keyboard('{Tab}');
    await user.keyboard('{ArrowRight}');
    await user.keyboard('{ArrowDown}');

    const cell = getCell(0, 1);
    expect(ringOf(cell).style).to.equal('none');
    expect(cell).to.have.style('outline-style', 'solid');
    expect(cell).to.have.style('outline-width', '1px');
  });

  describe('after a real mouse click', () => {
    const sendRealInput = async (send: (input: typeof BrowserUserEvent) => Promise<void>) => {
      const { userEvent } = await import('vitest/browser');
      await act(() => send(userEvent));
    };

    afterEach(() => sendRealInput((input) => input.keyboard('{Tab}')));

    it('keeps the default cell outline as the cursor', async () => {
      render(
        <ThemeProvider theme={ringTheme}>
          <Grid />
        </ThemeProvider>,
      );

      const cell = getCell(0, 1);
      await sendRealInput((input) => input.click(cell));

      expect(ringOf(cell).style).to.equal('none');
      expect(cell).to.have.style('outline-style', 'solid');
      expect(cell).to.have.style('outline-width', '1px');
    });
  });
});
