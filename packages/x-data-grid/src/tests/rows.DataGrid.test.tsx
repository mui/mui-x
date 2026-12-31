import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import {
  createRenderer,
  screen,
  act,
  ErrorBoundary,
  reactMajor,
  waitFor,
  fireEvent,
} from '@mui/internal-test-utils';
import clsx from 'clsx';
import { iconButtonClasses } from '@mui/material/IconButton';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import Portal from '@mui/material/Portal';
import SvgIcon, { svgIconClasses } from '@mui/material/SvgIcon';
import {
  DataGrid,
  GridActionsCellItem,
  useGridApiRef,
  gridClasses,
  GridActionsCell,
  gridRowsMetaSelector,
  gridRowPositionSelector,
} from '@mui/x-data-grid';
import type {
  DataGridProps,
  GridRowIdGetter,
  GridRowHeightParams,
  GridRowClassNameParams,
  GridRowModel,
  GridRenderCellParams,
  GridApi,
} from '@mui/x-data-grid';
import { unwrapPrivateAPI } from '@mui/x-data-grid/internals';
import { getBasicGridData } from '@mui/x-data-grid-generator';
import {
  grid,
  gridOffsetTop,
  getColumnValues,
  getRow,
  getActiveCell,
  getCell,
  $$,
} from 'test/utils/helperFn';
import Dialog from '@mui/material/Dialog';
import { isJSDOM } from 'test/utils/skipIf';

import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { COMPACT_DENSITY_FACTOR } from '../hooks/features/density/densitySelector';
import type { GridApiCommunity } from '../models/api/gridApiCommunity';

describe('<DataGrid /> - Rows', () => {
  const { render } = createRenderer();

  let apiRef: RefObject<GridApi | null>;

  const baselineProps = {
    autoHeight: isJSDOM,
    rows: [
      {
        clientId: 'c1',
        first: 'Mike',
        age: 11,
      },
      {
        clientId: 'c2',
        first: 'Jack',
        age: 11,
      },
      {
        clientId: 'c3',
        first: 'Mike',
        age: 20,
      },
    ],
    columns: [{ field: 'clientId' }, { field: 'first' }, { field: 'age' }],
  };

  describe('prop: getRowId', () => {
    it('should allow to select a field as id', () => {
      const getRowId: GridRowIdGetter = (row) => `${row.clientId}`;
      render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...baselineProps} getRowId={getRowId} />
        </div>,
      );
      expect(getColumnValues(0)).to.deep.equal(['c1', 'c2', 'c3']);
    });
  });

  describe('prop: rows', () => {
    it('should support new dataset', () => {
      const { rows, columns } = getBasicGridData(5, 2);

      function Test(props: Pick<DataGridProps, 'rows'>) {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...props} columns={columns} disableVirtualization />
          </div>
        );
      }

      const { setProps } = render(<Test rows={rows.slice(0, 2)} />);
      expect(getColumnValues(0)).to.deep.equal(['0', '1']);
      setProps({ rows });
      expect(getColumnValues(0)).to.deep.equal(['0', '1', '2', '3', '4']);
    });

    // https://github.com/mui/mui-x/issues/20699
    it('should not keep the cached heights of the rows that are no longer in the grid', async () => {
      function Test(props: Pick<DataGridProps, 'rows'>) {
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...props} apiRef={apiRef} columns={[{ field: 'id' }]} />
          </div>
        );
      }

      const { setProps } = render(<Test rows={[{ id: 1 }, { id: 2 }, { id: 3 }]} />);
      const { rowHeights } = unwrapPrivateAPI(apiRef.current!).virtualizer.store.state;
      expect(Array.from(rowHeights.keys())).to.deep.equal([1, 2, 3]);

      setProps({ rows: [{ id: 3 }, { id: 4 }] });
      expect(Array.from(rowHeights.keys())).to.deep.equal([3, 4]);

      await act(async () => apiRef.current?.updateRows([{ id: 4, _action: 'delete' }]));
      expect(Array.from(rowHeights.keys())).to.deep.equal([3]);
    });
  });

  it('should ignore events coming from a portal in the cell', async () => {
    const handleRowClick = vi.fn();
    function InputCell() {
      return <input type="text" name="input" />;
    }
    function PortalCell() {
      return (
        <Portal>
          <input type="text" name="portal-input" />
        </Portal>
      );
    }

    const { user } = render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          rows={[{ id: '1' }]}
          onRowClick={handleRowClick}
          columns={[
            {
              field: 'id',
              renderCell: () => <PortalCell />,
            },
            {
              field: 'input',
              renderCell: () => <InputCell />,
            },
          ]}
        />
      </div>,
    );
    await user.click(document.querySelector('input[name="portal-input"]')!);
    expect(handleRowClick.mock.calls.length).to.equal(0);
    await user.click(document.querySelector('input[name="input"]')!);
    expect(handleRowClick.mock.calls.length).to.equal(1);
  });

  // https://github.com/mui/mui-x/issues/21063
  it('should not steal focus from input elements in Dialog', async () => {
    function DialogCell() {
      const [open, setOpen] = React.useState(false);
      return (
        <div>
          <button onClick={() => setOpen(true)} data-testid="open-dialog">
            Open
          </button>
          <Dialog open={open} onClose={() => setOpen(false)}>
            <input type="text" data-testid="dialog-input" />
          </Dialog>
        </div>
      );
    }

    const { user } = render(
      <div style={{ width: 300, height: 300 }}>
        <DataGrid
          rows={[{ id: 1 }]}
          columns={[{ field: 'id', renderCell: () => <DialogCell /> }]}
        />
      </div>,
    );

    // Open the dialog
    await user.click(screen.getByTestId('open-dialog'));

    // Focus the input in the dialog
    const dialogInput = screen.getByTestId('dialog-input');
    dialogInput.focus();
    expect(dialogInput).toHaveFocus();

    // Simulate typing - this should NOT cause focus loss
    fireEvent.keyDown(dialogInput, { key: 'a' });
    expect(dialogInput).toHaveFocus();

    fireEvent.keyDown(dialogInput, { key: 'b' });
    expect(dialogInput).toHaveFocus();
  });

  // https://github.com/mui/mui-x/issues/8042
  it('should not throw when clicking the cell in the nested grid in a portal', () => {
    const rows = [
      { id: 1, firstName: 'Jon', age: 35 },
      { id: 2, firstName: 'Cersei', age: 42 },
      { id: 3, firstName: 'Jaime', age: 45 },
    ];

    function NestedGridDialog() {
      return (
        <Dialog open>
          <div style={{ height: 300, width: '100%' }}>
            <DataGrid rows={rows} columns={[{ field: 'id' }, { field: 'age' }]} />
          </div>
        </Dialog>
      );
    }

    expect(async () => {
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            columns={[
              { field: 'id' },
              { field: 'firstName', renderCell: () => <NestedGridDialog /> },
            ]}
            rows={rows}
          />
        </div>,
      );

      // click on the cell in the nested grid in the column that is not defined in the parent grid
      const cell = document.querySelector(
        '[data-rowindex="0"] [role="gridcell"][data-field="age"]',
      )!;
      await user.click(cell);
    }).not.toErrorDev();
  });

  describe('prop: getRowClassName', () => {
    it('should apply the CSS class returned by getRowClassName', () => {
      const getRowId: GridRowIdGetter = (row) => `${row.clientId}`;
      const handleRowClassName: DataGridProps['getRowClassName'] = (params) =>
        params.row.age < 20 ? 'under-age' : '';
      render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid getRowClassName={handleRowClassName} getRowId={getRowId} {...baselineProps} />
        </div>,
      );
      expect(getRow(0)).to.have.class('under-age');
      expect(getRow(1)).to.have.class('under-age');
      expect(getRow(2)).not.to.have.class('under-age');
    });

    it('should call with isFirstVisible=true in the first row and isLastVisible=true in the last', async () => {
      const { rows, columns } = getBasicGridData(4, 2);

      const getRowClassName = (params: GridRowClassNameParams) =>
        clsx({ first: params.isFirstVisible, last: params.isLastVisible });
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            rows={rows}
            columns={columns}
            getRowClassName={getRowClassName}
            initialState={{ pagination: { paginationModel: { pageSize: 3, page: 0 } } }}
            pageSizeOptions={[3]}
          />
        </div>,
      );
      expect(getRow(0)).to.have.class('first');
      expect(getRow(1)).not.to.have.class('first');
      expect(getRow(1)).not.to.have.class('last');
      expect(getRow(2)).to.have.class('last');
      await user.click(screen.getByRole('button', { name: /next page/i }));
      expect(getRow(3)).to.have.class('first');
      expect(getRow(3)).to.have.class('last');
    });
  });

  describe('columnType: actions', () => {
    describe('getActions', () => {
      function TestCase({
        getActions,
        ...other
      }: { getActions?: () => React.JSX.Element[] } & Partial<DataGridProps>) {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid
              {...baselineProps}
              rows={[{ id: 1 }]}
              columns={[
                {
                  field: 'id',
                },
                {
                  field: 'actions',
                  type: 'actions',
                  getActions,
                },
              ]}
              {...other}
            />
          </div>
        );
      }

      it('should throw an error if getActions is missing', () => {
        expect(() => {
          render(
            <ErrorBoundary>
              <TestCase />
            </ErrorBoundary>,
          );
        }).toErrorDev([
          reactMajor >= 19 && 'Missing the `getActions` property in the `GridColDef`.',
          reactMajor < 19 && 'The above error occurred in the <GridActionsCellWrapper> component',
        ]);
      });

      it('should call getActions with the row params', () => {
        const getActions = vi.fn().mockReturnValue([]);
        render(<TestCase getActions={getActions} />);
        expect(getActions.mock.calls[0][0].id).to.equal(1);
        expect(getActions.mock.calls[0][0].row).to.deep.equal({ id: 1 });
      });

      it('should always show the actions not marked as showInMenu', () => {
        render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="delete" />,
              <GridActionsCellItem key={2} label="print" showInMenu />,
            ]}
          />,
        );
        expect(screen.queryByRole('button', { name: 'delete' })).not.to.equal(null);
        expect(screen.queryByText('print')).to.equal(null);
      });

      it('should not apply menu roles to always-visible actions', () => {
        render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="delete" />,
              <GridActionsCellItem key={2} icon={<span />} label="print" />,
            ]}
          />,
        );
        expect(screen.queryByRole('menu')).to.equal(null);
        expect(screen.queryByRole('menuitem')).to.equal(null);
        expect(screen.queryByRole('button', { name: 'delete' })).not.to.equal(null);
        expect(screen.queryByRole('button', { name: 'print' })).not.to.equal(null);
      });

      it('should apply menu roles only to the opened menu', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="delete" />,
              <GridActionsCellItem key={2} label="print" showInMenu />,
            ]}
          />,
        );
        expect(screen.queryByRole('menu')).to.equal(null);
        expect(screen.queryByRole('menuitem')).to.equal(null);

        const moreButton = screen.getByRole('button', { name: 'more' });
        expect(moreButton).to.have.attribute('aria-haspopup', 'menu');
        expect(moreButton).to.have.attribute('aria-expanded', 'false');

        await user.click(moreButton);
        expect(moreButton).to.have.attribute('aria-expanded', 'true');
        expect(screen.queryByRole('menu')).not.to.equal(null);
        expect(screen.queryByRole('menuitem', { name: 'print' })).not.to.equal(null);
      });

      it('should let the icon inherit the action button size', () => {
        render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem
                key={1}
                icon={<SvgIcon data-testid="delete-icon" />}
                label="delete"
                size="large"
              />,
            ]}
          />,
        );

        const actionButton = screen.getByRole('button', { name: 'delete' });
        const icon = screen.getByTestId('delete-icon');

        expect(actionButton).to.have.class(iconButtonClasses.sizeLarge);
        expect(icon).to.have.class(svgIconClasses.fontSizeInherit);
      });

      it('should render an anchor tag when href is set', () => {
        render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="details" href="/details/1" />,
            ]}
          />,
        );
        const actionLink = screen.getByRole('link', { name: 'details' });
        expect(actionLink.tagName).to.equal('A');
        expect(actionLink).to.have.attribute('href', '/details/1');
      });

      it('should render an anchor tag in the menu when href is set', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} label="details" href="/details/1" showInMenu />,
            ]}
          />,
        );
        await user.click(screen.getByRole('button', { name: 'more' }));
        const actionLink = screen.getByRole('menuitem', { name: 'details' });
        expect(actionLink.tagName).to.equal('A');
        expect(actionLink).to.have.attribute('href', '/details/1');
      });

      it('should not override an explicit component when href is set', () => {
        render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem
                key={1}
                icon={<span />}
                label="details"
                href="/details/1"
                component="span"
              />,
            ]}
          />,
        );
        expect(screen.queryByRole('link', { name: 'details' })).to.equal(null);
        expect(screen.getByLabelText('details').tagName).to.equal('SPAN');
      });

      it('should respect a themed LinkComponent when href is set', () => {
        const LinkComponent = React.forwardRef<HTMLAnchorElement, any>((props, ref) => (
          <a {...props} ref={ref} data-testid="themed-link" aria-label="themed link" />
        ));
        const theme = createTheme({
          components: {
            MuiButtonBase: {
              defaultProps: {
                LinkComponent,
              },
            },
          },
        });
        render(
          <ThemeProvider theme={theme}>
            <TestCase
              getActions={() => [
                <GridActionsCellItem key={1} icon={<span />} label="details" href="/details/1" />,
              ]}
            />
          </ThemeProvider>,
        );
        expect(screen.getByTestId('themed-link')).to.have.attribute('href', '/details/1');
      });

      it('should show in a menu the actions marked as showInMenu', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [<GridActionsCellItem key={1} label="print" showInMenu />]}
          />,
        );
        expect(screen.queryByText('print')).to.equal(null);
        await user.click(screen.getByRole('button', { name: 'more' }));
        expect(screen.queryByText('print')).not.to.equal(null);
      });

      it('should not select the row when clicking in an action', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [<GridActionsCellItem key={1} icon={<span />} label="print" />]}
          />,
        );
        expect(getRow(0)).not.to.have.class('Mui-selected');
        await user.click(screen.getByRole('button', { name: 'print' }));
        expect(getRow(0)).not.to.have.class('Mui-selected');
      });

      it('should not select the row when clicking in a menu action', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="print" showInMenu />,
            ]}
          />,
        );
        expect(getRow(0)).not.to.have.class('Mui-selected');
        await user.click(screen.getByRole('button', { name: 'more' }));
        expect(screen.queryByText('print')).not.to.equal(null);

        await user.click(screen.getByText('print'));
        expect(getRow(0)).not.to.have.class('Mui-selected');
      });

      it('should not select the row when opening the menu', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [<GridActionsCellItem key={1} label="print" showInMenu />]}
          />,
        );
        expect(getRow(0)).not.to.have.class('Mui-selected');
        await user.click(screen.getByRole('button', { name: 'more' }));
        expect(getRow(0)).not.to.have.class('Mui-selected');
      });

      it('should close other menus before opening a new one', async () => {
        const { user } = render(
          <TestCase
            rows={[{ id: 1 }, { id: 2 }]}
            getActions={() => [<GridActionsCellItem key={1} label="print" showInMenu />]}
          />,
        );
        expect(screen.queryAllByRole('menu')).to.have.length(0);

        const more1 = screen.getAllByRole('button', { name: 'more' })[0];
        await user.click(more1);
        await waitFor(() => {
          expect(screen.queryAllByRole('menu')).to.have.length(1);
        });

        const more2 = screen.getAllByRole('button', { name: 'more' })[1];
        await user.click(more2);
        await waitFor(() => {
          expect(screen.queryAllByRole('menu')).to.have.length(1);
        });
      });

      it('should allow to move focus to another cell with the arrow keys', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [<GridActionsCellItem key={1} icon={<span />} label="print" />]}
          />,
        );
        await user.click(getCell(0, 0));
        expect(getActiveCell()).to.equal('0-0');

        await user.keyboard('{ArrowRight}');
        const printButton = screen.getByRole('button', { name: 'print' });
        expect(printButton).toHaveFocus();

        await user.keyboard('{ArrowLeft}');
        expect(getActiveCell()).to.equal('0-0');
      });

      it('should focus the first item when opening the menu', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="print" showInMenu />,
              <GridActionsCellItem key={2} icon={<span />} label="delete" showInMenu />,
            ]}
          />,
        );
        const moreButton = screen.getByRole('button', { name: 'more' });
        await user.click(moreButton);

        const printButton = screen.queryByRole('menuitem', { name: 'print' });
        expect(printButton).toHaveFocus();
      });

      it('should allow to navigate between actions using the arrow keys', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="print" />,
              <GridActionsCellItem key={2} icon={<span />} label="delete" />,
            ]}
          />,
        );
        const firstCell = getCell(0, 0);
        await user.click(firstCell);
        expect(getActiveCell()).to.equal('0-0');

        await user.keyboard('{ArrowRight}');
        const printButton = screen.getByRole('button', { name: 'print' });
        expect(printButton).toHaveFocus();

        await user.keyboard('{ArrowRight}');
        const deleteButton = screen.getByRole('button', { name: 'delete' });
        expect(deleteButton).toHaveFocus();

        await user.keyboard('{ArrowLeft}');
        expect(printButton).toHaveFocus();

        await user.keyboard('{ArrowLeft}');
        expect(firstCell).toHaveFocus();
      });

      it('should allow to navigate between actions that do not forward their props', async () => {
        function CustomAction() {
          return <button type="button">custom</button>;
        }

        const { user } = render(
          <TestCase
            getActions={() => [
              <CustomAction key={1} />,
              <GridActionsCellItem key={2} icon={<span />} label="delete" />,
            ]}
          />,
        );
        await user.click(getCell(0, 0));
        expect(getActiveCell()).to.equal('0-0');

        await user.keyboard('{ArrowRight}');
        const customButton = screen.getByRole('button', { name: 'custom' });
        expect(customButton).toHaveFocus();

        await user.keyboard('{ArrowRight}');
        expect(screen.getByRole('button', { name: 'delete' })).toHaveFocus();

        await user.keyboard('{ArrowLeft}');
        expect(customButton).toHaveFocus();
      });

      it('should not move the focus out of the open menu with the arrow keys', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="print" />,
              <GridActionsCellItem key={2} icon={<span />} label="delete" />,
              <GridActionsCellItem key={3} label="copy" showInMenu />,
            ]}
          />,
        );
        await user.click(screen.getByRole('button', { name: 'more' }));

        const copyItem = screen.getByRole('menuitem', { name: 'copy' });
        expect(copyItem).toHaveFocus();

        await user.keyboard('{ArrowLeft}');
        expect(copyItem).toHaveFocus();
        expect(screen.queryByRole('menu')).not.to.equal(null);
      });

      it('should not move focus to first item when clicking in another item', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="print" />,
              <GridActionsCellItem key={2} icon={<span />} label="delete" />,
            ]}
          />,
        );
        const deleteButton = screen.getByRole('button', { name: 'delete' });
        await user.click(deleteButton);
        expect(deleteButton).toHaveFocus();
      });

      it('should set the correct tabIndex to the focused button', async () => {
        const { user } = render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="print" />,
              <GridActionsCellItem key={2} icon={<span />} label="delete" showInMenu />,
            ]}
          />,
        );
        const firstCell = getCell(0, 0);
        const secondCell = getCell(0, 1);
        await user.click(firstCell);

        await user.keyboard('{ArrowRight}');
        expect(secondCell).to.have.property('tabIndex', -1);

        const printButton = screen.getByRole('button', { name: 'print' });
        const menuButton = screen.getByRole('button', { name: 'more' });
        expect(printButton).to.have.property('tabIndex', 0);
        expect(menuButton).to.have.property('tabIndex', -1);

        await user.click(printButton);
        await user.keyboard('{ArrowRight}');
        expect(printButton).to.have.property('tabIndex', -1);
        expect(menuButton).to.have.property('tabIndex', 0);
      });

      it('should focus the last button if the clicked button removes itself', async () => {
        function Test() {
          const [canDelete, setCanDelete] = React.useState(true);

          return (
            <TestCase
              getActions={() =>
                canDelete
                  ? [
                      <GridActionsCellItem key={1} icon={<span />} label="print" />,
                      <GridActionsCellItem
                        key={2}
                        icon={<span />}
                        label="delete"
                        onClick={() => {
                          setCanDelete(false);
                        }}
                      />,
                    ]
                  : [<GridActionsCellItem key={1} icon={<span />} label="print" />]
              }
            />
          );
        }
        const { user } = render(<Test />);
        await user.click(screen.getByRole('button', { name: 'delete' }));
        expect(screen.getByRole('button', { name: 'print' })).toHaveFocus();
      });

      it('should focus the last button if the currently focused button is removed', async () => {
        const { setProps, user } = render(
          <TestCase
            getActions={() => [
              <GridActionsCellItem key={1} icon={<span />} label="print" />,
              <GridActionsCellItem key={2} icon={<span />} label="delete" />,
            ]}
          />,
        );
        await user.click(screen.getByRole('button', { name: 'delete' })); // Sets focusedButtonIndex=1
        expect(screen.getByRole('button', { name: 'delete' })).toHaveFocus();
        await act(async () => {
          setProps({
            getActions: () => [<GridActionsCellItem key={1} icon={<span />} label="print" />],
          }); // Sets focusedButtonIndex=0
        });
        expect(screen.getByRole('button', { name: 'print' })).toHaveFocus();
      });
    });

    describe('renderCell', () => {
      function TestCase({
        renderCell,
        ...other
      }: {
        renderCell?: (params: GridRenderCellParams) => React.JSX.Element;
      } & Partial<DataGridProps>) {
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid
              {...baselineProps}
              rows={[{ id: 1 }]}
              columns={[{ field: 'id' }, { field: 'actions', type: 'actions', renderCell }]}
              {...other}
            />
          </div>
        );
      }

      it('should always show the actions not marked as showInMenu', () => {
        render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="delete" />
                <GridActionsCellItem label="print" showInMenu />
              </GridActionsCell>
            )}
          />,
        );
        expect(screen.queryByRole('button', { name: 'delete' })).not.to.equal(null);
        expect(screen.queryByText('print')).to.equal(null);
      });

      it('should not apply menu roles to always-visible actions', () => {
        render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="delete" />
                <GridActionsCellItem icon={<span />} label="print" />
              </GridActionsCell>
            )}
          />,
        );
        expect(screen.queryByRole('menu')).to.equal(null);
        expect(screen.queryByRole('menuitem')).to.equal(null);
        expect(screen.queryByRole('button', { name: 'delete' })).not.to.equal(null);
        expect(screen.queryByRole('button', { name: 'print' })).not.to.equal(null);
      });

      it('should apply menu roles only to the opened menu', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="delete" />
                <GridActionsCellItem label="print" showInMenu />
              </GridActionsCell>
            )}
          />,
        );
        expect(screen.queryByRole('menu')).to.equal(null);
        expect(screen.queryByRole('menuitem')).to.equal(null);

        const moreButton = screen.getByRole('button', { name: 'more' });
        expect(moreButton).to.have.attribute('aria-haspopup', 'menu');
        expect(moreButton).to.have.attribute('aria-expanded', 'false');

        await user.click(moreButton);
        expect(moreButton).to.have.attribute('aria-expanded', 'true');
        expect(screen.queryByRole('menu')).not.to.equal(null);
        expect(screen.queryByRole('menuitem', { name: 'print' })).not.to.equal(null);
      });

      it('should show in a menu the actions marked as showInMenu', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem label="print" showInMenu />
              </GridActionsCell>
            )}
          />,
        );
        expect(screen.queryByText('print')).to.equal(null);
        await user.click(screen.getByRole('button', { name: 'more' }));
        expect(screen.queryByText('print')).not.to.equal(null);
      });

      it('should not select the row when clicking in an action', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="print" />
              </GridActionsCell>
            )}
          />,
        );
        expect(getRow(0)).not.to.have.class('Mui-selected');
        await user.click(screen.getByRole('button', { name: 'print' }));
        expect(getRow(0)).not.to.have.class('Mui-selected');
      });

      it('should not select the row when clicking in a menu action', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="print" showInMenu />
              </GridActionsCell>
            )}
          />,
        );
        expect(getRow(0)).not.to.have.class('Mui-selected');
        await user.click(screen.getByRole('button', { name: 'more' }));
        expect(screen.queryByText('print')).not.to.equal(null);

        await user.click(screen.getByText('print'));
        expect(getRow(0)).not.to.have.class('Mui-selected');
      });

      it('should not select the row when opening the menu', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem label="print" showInMenu />
              </GridActionsCell>
            )}
          />,
        );
        expect(getRow(0)).not.to.have.class('Mui-selected');
        await user.click(screen.getByRole('button', { name: 'more' }));
        expect(getRow(0)).not.to.have.class('Mui-selected');
      });

      it('should close other menus before opening a new one', async () => {
        const { user } = render(
          <TestCase
            rows={[{ id: 1 }, { id: 2 }]}
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem label="print" showInMenu />
              </GridActionsCell>
            )}
          />,
        );
        expect(screen.queryAllByRole('menu')).to.have.length(0);

        const more1 = screen.getAllByRole('button', { name: 'more' })[0];
        await user.click(more1);
        await waitFor(() => {
          expect(screen.queryAllByRole('menu')).to.have.length(1);
        });

        const more2 = screen.getAllByRole('button', { name: 'more' })[1];
        await user.click(more2);
        await waitFor(() => {
          expect(screen.queryAllByRole('menu')).to.have.length(1);
        });
      });

      it('should allow to move focus to another cell with the arrow keys', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="print" />
              </GridActionsCell>
            )}
          />,
        );
        await user.click(getCell(0, 0));
        expect(getActiveCell()).to.equal('0-0');

        await user.keyboard('{ArrowRight}');
        const printButton = screen.getByRole('button', { name: 'print' });
        expect(printButton).toHaveFocus();

        await user.keyboard('{ArrowLeft}');
        expect(getActiveCell()).to.equal('0-0');
      });

      it('should focus the first item when opening the menu', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="print" showInMenu />
                <GridActionsCellItem icon={<span />} label="delete" showInMenu />
              </GridActionsCell>
            )}
          />,
        );
        const moreButton = screen.getByRole('button', { name: 'more' });
        await user.click(moreButton);

        const printButton = screen.queryByRole('menuitem', { name: 'print' });
        expect(printButton).toHaveFocus();
      });

      it('should allow to navigate between actions using the arrow keys', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="print" />
                <GridActionsCellItem icon={<span />} label="delete" />
              </GridActionsCell>
            )}
          />,
        );
        const firstCell = getCell(0, 0);
        await user.click(firstCell);
        expect(getActiveCell()).to.equal('0-0');

        await user.keyboard('{ArrowRight}');
        const printButton = screen.getByRole('button', { name: 'print' });
        expect(printButton).toHaveFocus();

        await user.keyboard('{ArrowRight}');
        const deleteButton = screen.getByRole('button', { name: 'delete' });
        expect(deleteButton).toHaveFocus();

        await user.keyboard('{ArrowLeft}');
        expect(printButton).toHaveFocus();

        await user.keyboard('{ArrowLeft}');
        expect(firstCell).toHaveFocus();
      });

      it('should allow to navigate between actions that do not forward their props', async () => {
        function CustomAction() {
          return <button type="button">custom</button>;
        }

        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params} suppressChildrenValidation>
                <CustomAction />
                <GridActionsCellItem icon={<span />} label="delete" />
              </GridActionsCell>
            )}
          />,
        );
        await user.click(getCell(0, 0));
        expect(getActiveCell()).to.equal('0-0');

        await user.keyboard('{ArrowRight}');
        const customButton = screen.getByRole('button', { name: 'custom' });
        expect(customButton).toHaveFocus();

        await user.keyboard('{ArrowRight}');
        expect(screen.getByRole('button', { name: 'delete' })).toHaveFocus();

        await user.keyboard('{ArrowLeft}');
        expect(customButton).toHaveFocus();
      });

      it('should not move the focus out of the open menu with the arrow keys', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="print" />
                <GridActionsCellItem icon={<span />} label="delete" />
                <GridActionsCellItem label="copy" showInMenu />
              </GridActionsCell>
            )}
          />,
        );
        await user.click(screen.getByRole('button', { name: 'more' }));

        const copyItem = screen.getByRole('menuitem', { name: 'copy' });
        expect(copyItem).toHaveFocus();

        await user.keyboard('{ArrowLeft}');
        expect(copyItem).toHaveFocus();
        expect(screen.queryByRole('menu')).not.to.equal(null);
      });

      it('should not move focus to first item when clicking in another item', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="print" />
                <GridActionsCellItem icon={<span />} label="delete" />
              </GridActionsCell>
            )}
          />,
        );
        const deleteButton = screen.getByRole('button', { name: 'delete' });
        await user.click(deleteButton);
        expect(deleteButton).toHaveFocus();
      });

      it('should set the correct tabIndex to the focused button', async () => {
        const { user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="print" />
                <GridActionsCellItem icon={<span />} label="delete" showInMenu />
              </GridActionsCell>
            )}
          />,
        );
        const firstCell = getCell(0, 0);
        const secondCell = getCell(0, 1);
        await user.click(firstCell);

        await user.keyboard('{ArrowRight}');
        expect(secondCell).to.have.property('tabIndex', -1);

        const printButton = screen.getByRole('button', { name: 'print' });
        const menuButton = screen.getByRole('button', { name: 'more' });
        expect(printButton).to.have.property('tabIndex', 0);
        expect(menuButton).to.have.property('tabIndex', -1);

        await user.click(printButton);
        await user.keyboard('{ArrowRight}');
        expect(printButton).to.have.property('tabIndex', -1);
        expect(menuButton).to.have.property('tabIndex', 0);
      });

      it('should focus the last button if the clicked button removes itself', async () => {
        function Test() {
          const [canDelete, setCanDelete] = React.useState(true);

          return (
            <TestCase
              renderCell={(params) => (
                <GridActionsCell {...params}>
                  <GridActionsCellItem icon={<span />} label="print" />
                  {canDelete && (
                    <GridActionsCellItem
                      icon={<span />}
                      label="delete"
                      onClick={() => {
                        setCanDelete(false);
                      }}
                    />
                  )}
                </GridActionsCell>
              )}
            />
          );
        }
        const { user } = render(<Test />);
        await user.click(screen.getByRole('button', { name: 'delete' }));
        expect(screen.getByRole('button', { name: 'print' })).toHaveFocus();
      });

      it('should focus the last button if the currently focused button is removed', async () => {
        const { setProps, user } = render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="print" />
                <GridActionsCellItem icon={<span />} label="delete" />
              </GridActionsCell>
            )}
          />,
        );
        await user.click(screen.getByRole('button', { name: 'delete' })); // Sets focusedButtonIndex=1
        expect(screen.getByRole('button', { name: 'delete' })).toHaveFocus();
        await act(async () => {
          setProps({
            renderCell: (params: GridRenderCellParams) => (
              <GridActionsCell {...params}>
                <GridActionsCellItem icon={<span />} label="print" />
              </GridActionsCell>
            ),
          }); // Sets focusedButtonIndex=0
        });
        expect(screen.getByRole('button', { name: 'print' })).toHaveFocus();
      });

      it('should show a warning when using invalid child types without `suppressChildrenValidation`', () => {
        function CustomComponent() {
          return <div>Custom</div>;
        }

        expect(() => {
          render(
            <TestCase
              renderCell={(params) => (
                <GridActionsCell {...params}>
                  <CustomComponent />
                </GridActionsCell>
              )}
            />,
          );
        }).toErrorDev(
          'MUI X: Invalid child type in `GridActionsCell`. Expected `GridActionsCellItem` or `React.Fragment`, got `CustomComponent`.',
        );
      });

      it('should allow custom components when `suppressChildrenValidation` is true', () => {
        function CustomComponent() {
          return <button type="button">Custom Action</button>;
        }

        render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params} suppressChildrenValidation>
                <CustomComponent />
                <GridActionsCellItem icon={<span />} label="print" />
              </GridActionsCell>
            )}
          />,
        );
        expect(screen.queryByText('Custom Action')).not.to.equal(null);
        expect(screen.queryByRole('button', { name: 'print' })).not.to.equal(null);
      });

      it('should allow mixing custom elements with GridActionsCellItem when `suppressChildrenValidation` is true', () => {
        function CustomIcon() {
          return <span>O</span>;
        }

        function CustomElement() {
          return <div>Custom</div>;
        }

        render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params} suppressChildrenValidation>
                <CustomIcon />
                <CustomElement />
                <GridActionsCellItem icon={<span />} label="delete" />
                <GridActionsCellItem label="print" showInMenu />
              </GridActionsCell>
            )}
          />,
        );
        expect(screen.queryByText('O')).not.to.equal(null);
        expect(screen.queryByText('Custom')).not.to.equal(null);
        expect(screen.queryByRole('button', { name: 'delete' })).not.to.equal(null);
        expect(screen.queryByRole('button', { name: 'more' })).not.to.equal(null);
      });

      it('should allow React.Fragment as children', () => {
        render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <React.Fragment>
                  <GridActionsCellItem icon={<span />} label="print" />
                  <GridActionsCellItem icon={<span />} label="delete" />
                </React.Fragment>
              </GridActionsCell>
            )}
          />,
        );
        expect(screen.queryByRole('button', { name: 'print' })).not.to.equal(null);
        expect(screen.queryByRole('button', { name: 'delete' })).not.to.equal(null);
      });

      it('should allow nested React.Fragment as children', () => {
        render(
          <TestCase
            renderCell={(params) => (
              <GridActionsCell {...params}>
                <React.Fragment>
                  <GridActionsCellItem icon={<span />} label="print" />
                  <React.Fragment>
                    <GridActionsCellItem icon={<span />} label="delete" />
                    <GridActionsCellItem icon={<span />} label="copy" />
                  </React.Fragment>
                </React.Fragment>
              </GridActionsCell>
            )}
          />,
        );
        expect(screen.queryByRole('button', { name: 'print' })).not.to.equal(null);
        expect(screen.queryByRole('button', { name: 'delete' })).not.to.equal(null);
        expect(screen.queryByRole('button', { name: 'copy' })).not.to.equal(null);
      });
    });
  });

  // Need layouting
  describe.skipIf(isJSDOM)('prop: getRowHeight', () => {
    describe('static row height', () => {
      const ROW_HEIGHT = 52;
      function TestCase(props: Partial<DataGridProps>) {
        const getRowId: GridRowIdGetter = (row) => `${row.clientId}`;
        apiRef = useGridApiRef();
        return (
          <div style={{ width: 300, height: 300 }}>
            <DataGrid apiRef={apiRef} {...baselineProps} {...props} getRowId={getRowId} />
          </div>
        );
      }

      it('should set each row height whe rowHeight prop is used', () => {
        const { setProps } = render(<TestCase />);

        expect(getRow(0).clientHeight).to.equal(ROW_HEIGHT);
        expect(getRow(1).clientHeight).to.equal(ROW_HEIGHT);
        expect(getRow(2).clientHeight).to.equal(ROW_HEIGHT);

        setProps({ rowHeight: 30 });

        expect(getRow(0).clientHeight).to.equal(30);
        expect(getRow(1).clientHeight).to.equal(30);
        expect(getRow(2).clientHeight).to.equal(30);
      });

      it('should only build the row positions once the rows have different heights', () => {
        const { setProps } = render(<TestCase />);

        expect(gridRowsMetaSelector(apiRef).hasUniformRowHeight).to.equal(true);
        expect(gridRowPositionSelector(apiRef, 2)).to.equal(2 * ROW_HEIGHT);
        expect(gridRowsMetaSelector(apiRef).positions).to.deep.equal([
          0,
          ROW_HEIGHT,
          2 * ROW_HEIGHT,
        ]);

        setProps({
          getRowHeight: ({ id }: GridRowHeightParams) => (id === 'c2' ? 100 : null),
        });

        expect(gridRowsMetaSelector(apiRef).hasUniformRowHeight).to.equal(false);
        expect(gridRowsMetaSelector(apiRef).positions).to.deep.equal([
          0,
          ROW_HEIGHT,
          ROW_HEIGHT + 100,
        ]);
        expect(gridRowPositionSelector(apiRef, 2)).to.equal(ROW_HEIGHT + 100);
      });

      it('should set the second row to have a different row height than the others', () => {
        render(<TestCase getRowHeight={({ id }) => (id === 'c2' ? 100 : null)} />);

        expect(getRow(0).clientHeight).to.equal(ROW_HEIGHT);
        expect(getRow(1).clientHeight).to.equal(100);
        expect(getRow(2).clientHeight).to.equal(ROW_HEIGHT);
      });

      it('should set density to all but the row with variable row height', () => {
        const { setProps } = render(
          <TestCase getRowHeight={({ id }) => (id === 'c2' ? 100 : null)} />,
        );

        expect(getRow(0).clientHeight).to.equal(ROW_HEIGHT);
        expect(getRow(1).clientHeight).to.equal(100);
        expect(getRow(2).clientHeight).to.equal(ROW_HEIGHT);

        setProps({ density: 'compact' });

        expect(getRow(0).clientHeight).to.equal(Math.floor(ROW_HEIGHT * COMPACT_DENSITY_FACTOR));
        expect(getRow(1).clientHeight).to.equal(100);
        expect(getRow(2).clientHeight).to.equal(Math.floor(ROW_HEIGHT * COMPACT_DENSITY_FACTOR));
      });

      it('should set the correct rowHeight and variable row height', () => {
        const { setProps } = render(
          <TestCase getRowHeight={({ id }) => (id === 'c2' ? 100 : null)} />,
        );

        expect(getRow(0).clientHeight).to.equal(ROW_HEIGHT);
        expect(getRow(1).clientHeight).to.equal(100);
        expect(getRow(2).clientHeight).to.equal(ROW_HEIGHT);

        setProps({ rowHeight: 30 });

        expect(getRow(0).clientHeight).to.equal(30);
        expect(getRow(1).clientHeight).to.equal(100);
        expect(getRow(2).clientHeight).to.equal(30);
      });
    });

    describe('dynamic row height', () => {
      function ResizeObserverMock(
        callback: (entries: { borderBoxSize: [{ blockSize: number }] }[]) => void,
      ) {
        let timeout: ReturnType<typeof setTimeout>;

        return {
          observe: (element: HTMLElement) => {
            // Simulates the async behavior of the native ResizeObserver
            timeout = setTimeout(() => {
              callback([{ borderBoxSize: [{ blockSize: element.clientHeight }] }]);
            });
          },
          disconnect: () => {
            clearTimeout(timeout);
          },
        };
      }

      const originalResizeObserver = window.ResizeObserver;

      beforeEach(() => {
        const { userAgent } = window.navigator;

        if (userAgent.includes('Chrome') && !userAgent.includes('Headless')) {
          // Only use the mock in non-headless Chrome
          window.ResizeObserver = ResizeObserverMock as any;
        }
      });

      afterEach(() => {
        window.ResizeObserver = originalResizeObserver;
      });

      function TestCase(
        props: Partial<DataGridProps> & {
          getBioContentHeight: (row: GridRowModel) => number;
          height?: number;
          width?: number;
        },
      ) {
        const { getBioContentHeight, width = 300, height = 300, ...other } = props;

        const customCellRenderer = React.useCallback(
          ({ row }: GridRenderCellParams) => (
            <div style={{ width: 100, height: getBioContentHeight(row) }} />
          ),
          [getBioContentHeight],
        );

        const columns = React.useMemo(
          () => [{ field: 'clientId' }, { field: 'bio', renderCell: customCellRenderer }],
          [customCellRenderer],
        );

        return (
          <div style={{ width, height }}>
            <DataGrid
              {...baselineProps}
              columns={columns}
              getRowId={(row) => `${row.clientId}`}
              hideFooter
              {...other}
            />
          </div>
        );
      }

      it('should restore the default row height when getRowHeight is removed', () => {
        const { setProps } = render(
          <TestCase getBioContentHeight={() => 100} getRowHeight={() => 'auto'} />,
        );
        expect(getRow(0).clientHeight).to.be.greaterThan(52);

        setProps({ getRowHeight: undefined });

        expect(getRow(0).clientHeight).to.equal(52);

        setProps({ getRowHeight: () => 'auto' });

        expect(getRow(0).clientHeight).to.be.greaterThan(52);
      });

      it('should pass auto height to a custom row slot on a new page', () => {
        const { setProps } = render(
          <TestCase
            getBioContentHeight={() => 100}
            getRowHeight={() => 'auto'}
            paginationModel={{ page: 0, pageSize: 1 }}
            pageSizeOptions={[1]}
            slots={{
              row: ({ rowId, rowHeight }) => (
                <div style={{ height: rowHeight }}>
                  <div style={{ height: 100 }}>{rowId}</div>
                </div>
              ),
            }}
          />,
        );
        expect(screen.getByText('c1').parentElement!.clientHeight).to.equal(100);

        setProps({ paginationModel: { page: 1, pageSize: 1 } });

        expect(screen.getByText('c2').parentElement!.clientHeight).to.equal(100);
      });

      it('should measure all rows and update the content size', async () => {
        const border = 1;
        const contentHeight = 100;
        render(<TestCase getBioContentHeight={() => contentHeight} getRowHeight={() => 'auto'} />);
        const element = document.querySelector('.MuiDataGrid-virtualScrollerRenderZone');
        const expectedHeight = baselineProps.rows.length * (contentHeight + border);

        await waitFor(() => {
          expect(element).toHaveComputedStyle({ height: `${expectedHeight}px` });
        });
      });

      it('should use the default row height to calculate the content size when the row has not been measured yet', async () => {
        const columnHeaderHeight = 50;
        const border = 1;
        const defaultRowHeight = 52;
        const measuredRowHeight = 101;
        // The virtualizer renders one extra row past the visible viewport (see
        // `getIndexesToRender`), so a single-row viewport measures the first
        // two rows; the rest are left at the default height.
        const measuredRowCount = 2;
        render(
          <TestCase
            columnHeaderHeight={columnHeaderHeight}
            height={columnHeaderHeight + 20 + border * 2}
            getBioContentHeight={() => measuredRowHeight}
            getRowHeight={() => 'auto'}
            rowBufferPx={0}
          />,
        );
        const element = document.querySelector('.MuiDataGrid-contentFiller');
        const expectedHeight =
          measuredRowCount * (measuredRowHeight + border) + // Measured rows also include the border
          (baselineProps.rows.length - measuredRowCount) * defaultRowHeight;

        await waitFor(() => {
          expect(element).toHaveComputedStyle({ height: `${expectedHeight}px` });
        });
      });

      it('should use the value from getEstimatedRowHeight to estimate the content size', async () => {
        const columnHeaderHeight = 50;
        const border = 1;
        const measuredRowHeight = 100;
        const estimatedRowHeight = 90;
        // See `getIndexesToRender` — a single-row viewport still measures the
        // first two rows because of the trailing render-context safety row.
        const measuredRowCount = 2;
        render(
          <TestCase
            columnHeaderHeight={columnHeaderHeight}
            height={columnHeaderHeight + 20 + border * 2}
            getBioContentHeight={() => measuredRowHeight}
            getEstimatedRowHeight={() => estimatedRowHeight}
            getRowHeight={() => 'auto'}
            rowBufferPx={0}
          />,
        );
        const element = document.querySelector('.MuiDataGrid-contentFiller');
        const measuredHeight = measuredRowHeight + border; // Measured rows also include the border
        const expectedHeight =
          measuredRowCount * measuredHeight +
          (baselineProps.rows.length - measuredRowCount) * estimatedRowHeight;

        await waitFor(() => {
          expect(element).toHaveComputedStyle({ height: `${expectedHeight}px` });
        });
      });

      it('should recalculate the content size when the rows prop changes', async () => {
        const { setProps } = render(
          <TestCase
            getBioContentHeight={(row) => (row.expanded ? 200 : 100)}
            rows={[{ clientId: 'c1', expanded: false }]}
            getRowHeight={() => 'auto'}
            rowBufferPx={0}
          />,
        );
        const element = document.querySelector('.MuiDataGrid-virtualScrollerRenderZone');

        await waitFor(() => {
          expect(element).toHaveComputedStyle({ height: '101px' });
        });
        setProps({ rows: [{ clientId: 'c1', expanded: true }] });

        await waitFor(() => {
          expect(element).toHaveComputedStyle({ height: '201px' });
        });
      });

      it('should set minHeight to "auto" in all rows with dynamic row height', () => {
        render(
          <TestCase
            getBioContentHeight={() => 50}
            getRowHeight={({ id }) => (id === 'c3' ? 100 : 'auto')}
            rowBufferPx={0}
          />,
        );
        expect(getRow(0)).toHaveInlineStyle({ minHeight: 'auto' });
        expect(getRow(1)).toHaveInlineStyle({ minHeight: 'auto' });
        expect(getRow(2)).toHaveInlineStyle({ minHeight: '100px' });
      });

      it('should not virtualize columns if a row has auto height', async () => {
        render(
          <TestCase
            rows={baselineProps.rows.slice(0, 1)}
            getBioContentHeight={() => 100}
            getRowHeight={() => 'auto'}
            columnBufferPx={0}
            width={100}
          />,
        );
        await waitFor(() => {
          expect($$(`.${gridClasses.cell}:not(.${gridClasses.cellEmpty})`)).to.have.length(2);
        });
      });

      it('should measure rows while scrolling', async () => {
        const columnHeaderHeight = 50;
        const border = 1;
        const cellHeight = columnHeaderHeight + border * 2;
        render(
          <TestCase
            getBioContentHeight={() => 100}
            getRowHeight={() => 'auto'}
            rowBufferPx={0}
            columnHeaderHeight={columnHeaderHeight}
            height={cellHeight * 2}
          />,
        );
        const virtualScroller = grid('virtualScroller')!;

        // With one row of viewport, `getIndexesToRender` still renders (and
        // therefore measures) the next row past the visible area, so the first
        // two rows are measured before any scroll happens.
        await waitFor(() => {
          expect(virtualScroller.scrollHeight).to.equal(columnHeaderHeight + 101 + 101 + 52);
        });

        // It calculates the entire height of the scrollbar whenever the scroll event happens
        // https://stackblitz.com/edit/react-kejzfzfx?file=Demo.tsx%3AL26
        // Scroll to measure all cells
        await act(async () => virtualScroller.scrollTo({ top: 1, behavior: 'instant' }));
        await waitFor(() =>
          expect(virtualScroller.scrollHeight).to.equal(columnHeaderHeight + 101 + 101 + 101),
        );
      });

      it('should allow to mix rows with dynamic row height and default row height', async () => {
        const columnHeaderHeight = 50;
        const densityFactor = 1.3;
        const rowHeight = 52;
        const border = 1;
        const measuredRowHeight = 100;
        const expectedHeight = measuredRowHeight + border + rowHeight * densityFactor;
        render(
          <TestCase
            getBioContentHeight={({ clientId }) => (clientId === 'c1' ? measuredRowHeight : 0)}
            getRowHeight={({ id }) => (id === 'c1' ? 'auto' : null)}
            density="comfortable"
            rows={baselineProps.rows.slice(0, 2)}
            rowBufferPx={0}
            columnHeaderHeight={columnHeaderHeight}
          />,
        );
        const element = document.querySelector('.MuiDataGrid-virtualScrollerRenderZone')!;

        await waitFor(() => {
          expect(element).toHaveComputedStyle({
            height: `${Math.floor(expectedHeight)}px`,
          });
        });
      });

      const { userAgent } = window.navigator;
      it.skipIf(!userAgent.includes('Headless') || /edg/i.test(userAgent))(
        'should position correctly the render zone when the 2nd page has less rows than the 1st page',
        async () => {
          const data = getBasicGridData(120, 3);
          const columnHeaderHeight = 50;
          const measuredRowHeight = 100;
          const { user } = render(
            <TestCase
              getBioContentHeight={() => measuredRowHeight}
              getRowHeight={() => 'auto'}
              rowBufferPx={0}
              columnHeaderHeight={columnHeaderHeight}
              getRowId={(row) => row.id}
              hideFooter={false}
              {...data}
            />,
          );
          const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
          await act(async () => virtualScroller.scrollTo({ top: 1000, behavior: 'instant' }));
          await waitFor(() => {
            expect(gridOffsetTop()).not.to.equal(0);
          });

          await user.click(screen.getByRole('button', { name: /next page/i }));

          await waitFor(() => {
            expect(gridOffsetTop()).to.equal(columnHeaderHeight);
          });
        },
      );

      it('should position correctly the render zone when changing pageSize to a lower value', async () => {
        const data = getBasicGridData(120, 3);
        const columnHeaderHeight = 50;
        const measuredRowHeight = 100;
        const apiRefPage = React.createRef<GridApiCommunity>();

        render(
          <TestCase
            getBioContentHeight={() => measuredRowHeight}
            getRowHeight={() => 'auto'}
            rowBufferPx={0}
            columnHeaderHeight={columnHeaderHeight}
            getRowId={(row) => row.id}
            hideFooter={false}
            initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
            pageSizeOptions={[5, 10]}
            height={columnHeaderHeight + 10 * measuredRowHeight}
            apiRef={apiRefPage}
            {...data}
          />,
        );
        expect(gridOffsetTop()).to.equal(columnHeaderHeight);
        await act(async () => apiRefPage.current?.setPageSize(5));
        expect(gridOffsetTop()).to.equal(columnHeaderHeight);
      });

      // In Chrome non-headless and Edge this test is flaky
      it.skipIf(!isJSDOM || !userAgent.includes('Headless') || /edg/i.test(userAgent))(
        'should position correctly the render zone when changing pageSize to a lower value and moving to next page',
        {
          // Retry the test because it is flaky
          retry: 3,
        },
        async () => {
          const data = getBasicGridData(120, 3);
          const columnHeaderHeight = 50;
          const measuredRowHeight = 100;
          const apiRefPage = React.createRef<GridApiCommunity>();

          const { user } = render(
            <TestCase
              getBioContentHeight={() => measuredRowHeight}
              getRowHeight={() => 'auto'}
              rowBufferPx={0}
              columnHeaderHeight={columnHeaderHeight}
              getRowId={(row) => row.id}
              hideFooter={false}
              initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
              pageSizeOptions={[10, 25]}
              height={columnHeaderHeight + 10 * measuredRowHeight}
              apiRef={apiRefPage}
              {...data}
            />,
          );

          expect(gridOffsetTop()).to.equal(columnHeaderHeight);

          const virtualScroller = grid('virtualScroller')!;
          // Scroll to measure all cells
          await act(async () => virtualScroller.scrollTo({ top: 1000, behavior: 'instant' }));
          await waitFor(() => {
            expect(gridOffsetTop()).not.to.equal(0);
          });

          await act(async () => {
            apiRefPage.current?.setPageSize(10);
          });

          await user.click(screen.getByRole('button', { name: /next page/i }));

          await waitFor(() => {
            expect(gridOffsetTop()).to.equal(columnHeaderHeight);
          });
        },
      );
    });
  });

  describe('prop: getRowSpacing', () => {
    const { rows, columns } = getBasicGridData(4, 2);

    function TestCase(props: Partial<DataGridProps>) {
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid rows={rows} columns={columns} {...props} />
        </div>
      );
    }

    it('should be called with the correct params', async () => {
      const getRowSpacing = vi.fn().mockReturnValue({});
      const { user } = render(
        <TestCase
          getRowSpacing={getRowSpacing}
          initialState={{ pagination: { paginationModel: { pageSize: 2, page: 0 } } }}
          pageSizeOptions={[2]}
        />,
      );
      expect(getRowSpacing.mock.calls[0][0]).to.deep.equal({
        isFirstVisible: true,
        isLastVisible: false,
        indexRelativeToCurrentPage: 0,
        id: 0,
        model: rows[0],
      });
      expect(getRowSpacing.mock.calls[1][0]).to.deep.equal({
        isFirstVisible: false,
        isLastVisible: true,
        indexRelativeToCurrentPage: 1,
        id: 1,
        model: rows[1],
      });

      getRowSpacing.mockClear();
      await user.click(screen.getByRole('button', { name: /next page/i }));

      expect(getRowSpacing.mock.calls[0][0]).to.deep.equal({
        isFirstVisible: true,
        isLastVisible: false,
        indexRelativeToCurrentPage: 0,
        id: 2,
        model: rows[2],
      });
      expect(getRowSpacing.mock.calls[1][0]).to.deep.equal({
        isFirstVisible: false,
        isLastVisible: true,
        indexRelativeToCurrentPage: 1,
        id: 3,
        model: rows[3],
      });
    });

    // Needs layout
    it.skipIf(isJSDOM)('should consider the spacing when computing the content size', () => {
      const spacingTop = 5;
      const spacingBottom = 10;
      const rowHeight = 50;
      render(
        <TestCase
          rowHeight={rowHeight}
          getRowSpacing={() => ({ top: spacingTop, bottom: spacingBottom })}
          disableVirtualization
        />,
      );
      const element = document.querySelector('.MuiDataGrid-virtualScrollerRenderZone');
      const expectedHeight = rows.length * (rowHeight + spacingTop + spacingBottom);
      expect(element).toHaveComputedStyle({ height: `${expectedHeight}px` });
    });

    // Needs layout
    it.skipIf(isJSDOM)('should update the content size when getRowSpacing is removed', () => {
      const spacingTop = 5;
      const spacingBottom = 10;
      const rowHeight = 50;
      const { setProps } = render(
        <TestCase
          rowHeight={rowHeight}
          getRowSpacing={() => ({ top: spacingTop, bottom: spacingBottom })}
          disableVirtualization
        />,
      );
      const element = document.querySelector('.MuiDataGrid-virtualScrollerRenderZone');
      const expectedHeight = rows.length * (rowHeight + spacingTop + spacingBottom);
      expect(element).toHaveComputedStyle({ height: `${expectedHeight}px` });
      setProps({ getRowSpacing: null });
      expect(element).toHaveComputedStyle({
        height: `${rows.length * rowHeight}px`,
      });
    });

    it('should set the row margin to the value returned by getRowSpacing if rowSpacingType is not defined', () => {
      const spacingTop = 5;
      const spacingBottom = 10;
      render(
        <TestCase
          getRowSpacing={() => ({ top: spacingTop, bottom: spacingBottom })}
          disableVirtualization
        />,
      );
      expect(getRow(0)).toHaveInlineStyle({
        marginTop: `${spacingTop}px`,
        marginBottom: `${spacingBottom}px`,
      });
    });

    it('should set the row border to the value returned by getRowSpacing if rowSpacingType=border', () => {
      const borderTop = 5;
      const borderBottom = 10;
      render(
        <TestCase
          rowSpacingType="border"
          getRowSpacing={() => ({ top: borderTop, bottom: borderBottom })}
          disableVirtualization
        />,
      );
      expect(getRow(0)).toHaveInlineStyle({
        borderTopWidth: `${borderTop}px`,
        borderBottomWidth: `${borderBottom}px`,
      });
    });
  });

  describe('apiRef: updateRows', () => {
    const rows = [
      { id: 0, brand: 'Nike' },
      { id: 1, brand: 'Adidas' },
      { id: 2, brand: 'Puma' },
    ];
    const columns = [{ field: 'brand', headerName: 'Brand' }];

    function TestCase(props: Partial<DataGridProps>) {
      apiRef = useGridApiRef();
      return (
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            autoHeight={isJSDOM}
            apiRef={apiRef}
            rows={rows}
            columns={columns}
            {...props}
            disableVirtualization
          />
        </div>
      );
    }

    it('should throw when updating more than one row at once', () => {
      render(<TestCase />);
      expect(() =>
        apiRef.current?.updateRows([
          { id: 1, brand: 'Fila' },
          { id: 0, brand: 'Pata' },
          { id: 2, brand: 'Pum' },
          { id: 3, brand: 'Jordan' },
        ]),
      ).to.throw(/You cannot update several rows at once/);
    });

    it('should allow to update one row at the time', async () => {
      render(<TestCase />);
      await act(async () => apiRef.current?.updateRows([{ id: 1, brand: 'Fila' }]));
      await act(async () => apiRef.current?.updateRows([{ id: 0, brand: 'Pata' }]));
      await act(async () => apiRef.current?.updateRows([{ id: 2, brand: 'Pum' }]));
      expect(getColumnValues(0)).to.deep.equal(['Pata', 'Fila', 'Pum']);
    });

    it('should allow adding rows', async () => {
      render(<TestCase />);
      await act(async () => apiRef.current?.updateRows([{ id: 1, brand: 'Fila' }]));
      await act(async () => apiRef.current?.updateRows([{ id: 0, brand: 'Pata' }]));
      await act(async () => apiRef.current?.updateRows([{ id: 2, brand: 'Pum' }]));
      await act(async () => apiRef.current?.updateRows([{ id: 3, brand: 'Jordan' }]));
      expect(getColumnValues(0)).to.deep.equal(['Pata', 'Fila', 'Pum', 'Jordan']);
    });

    it('should allow to delete rows', async () => {
      render(<TestCase />);
      await act(async () => apiRef.current?.updateRows([{ id: 1, _action: 'delete' }]));
      await act(async () => apiRef.current?.updateRows([{ id: 0, brand: 'Apple' }]));
      await act(async () => apiRef.current?.updateRows([{ id: 2, _action: 'delete' }]));
      await act(async () => apiRef.current?.updateRows([{ id: 5, brand: 'Atari' }]));
      expect(getColumnValues(0)).to.deep.equal(['Apple', 'Atari']);
    });

    // https://github.com/mui/mui-x/issues/23886
    it('should not move the DOM focus into the grid when the focused row is deleted while focus is outside', async () => {
      const { user } = render(
        <React.Fragment>
          <TestCase />
          <button type="button">Delete</button>
        </React.Fragment>,
      );
      await user.click(getCell(1, 0));
      expect(getCell(1, 0)).toHaveFocus();

      const button = screen.getByRole('button', { name: 'Delete' });
      act(() => button.focus());
      expect(button).toHaveFocus();

      await act(async () => apiRef.current?.updateRows([{ id: 1, _action: 'delete' }]));
      // Only the tab index moves to another row, the focus stays outside the grid
      await waitFor(() => {
        expect(apiRef.current?.state.tabIndex.cell?.id).to.be.oneOf([0, 2]);
      });
      expect(apiRef.current?.state.focus.cell).to.equal(null);
      expect(button).toHaveFocus();
    });

    it('should move the DOM focus to the next row when the focused row is deleted while focus is inside', async () => {
      const { user } = render(<TestCase />);
      await user.click(getCell(1, 0));
      expect(getCell(1, 0)).toHaveFocus();

      await act(async () => apiRef.current?.updateRows([{ id: 1, _action: 'delete' }]));
      await waitFor(() => {
        expect(apiRef.current?.state.focus.cell?.id).to.be.oneOf([0, 2]);
      });
      const { id, field } = apiRef.current!.state.focus.cell!;
      await waitFor(() => {
        expect(apiRef.current!.getCellElement(id, field)).toHaveFocus();
      });
    });

    it('should throw a console error if autoPageSize is used with autoHeight', () => {
      expect(() => {
        render(<TestCase autoPageSize autoHeight />);
      }).toErrorDev(
        [
          'MUI X: `<DataGrid autoPageSize={true} autoHeight={true} />` are not valid props.',
          'You cannot use both the `autoPageSize` and `autoHeight` props at the same time because `autoHeight` scales the height of the Data Grid according to the `pageSize`.',
          '',
          'Please remove one of these two props.',
        ].join('\n'),
      );
    });

    it('should throw a console error if height is used with autoHeight', () => {
      expect(() => {
        render(<TestCase height={300} autoHeight />);
      }).toErrorDev(
        [
          'MUI X: `<DataGrid height={...} autoHeight={true} />` are not valid props.',
          'You cannot use both the `height` and `autoHeight` props at the same time because `autoHeight` scales the height of the Data Grid according to its content.',
          '',
          'Please remove one of these two props.',
        ].join('\n'),
      );
    });

    describe('prototype preservation on updateRows', () => {
      it('should preserve the prototype of a class instance when updated with a plain-object partial', async () => {
        class BrandRow {
          id: number;
          brand: string;
          constructor(id: number, brand: string) {
            this.id = id;
            this.brand = brand;
          }
          getBrand() {
            return this.brand;
          }
        }

        const classRows = [
          new BrandRow(0, 'Nike'),
          new BrandRow(1, 'Adidas'),
          new BrandRow(2, 'Puma'),
        ];
        const { rerender } = render(<TestCase rows={classRows} />);
        // Plain-object partial update — oldRow is a class instance, partialRow is plain
        await act(async () => apiRef.current?.updateRows([{ id: 1, brand: 'Fila' }]));

        const updatedRow = apiRef.current?.getRow(1) as BrandRow;
        expect(updatedRow instanceof BrandRow).to.equal(true);
        expect(typeof updatedRow.getBrand).to.equal('function');
        expect(updatedRow.getBrand()).to.equal('Fila');
        rerender(<TestCase rows={classRows} />);
      });

      it('should use the partialRow prototype when partialRow is a class instance', async () => {
        class BrandRow {
          id: number;
          brand: string;
          constructor(id: number, brand: string) {
            this.id = id;
            this.brand = brand;
          }
          getBrand() {
            return this.brand;
          }
        }

        const plainRows = [
          { id: 0, brand: 'Nike' },
          { id: 1, brand: 'Adidas' },
          { id: 2, brand: 'Puma' },
        ];
        const { rerender } = render(<TestCase rows={plainRows} />);
        // Class-instance partial update — oldRow is plain, partialRow is a class instance
        await act(async () => apiRef.current?.updateRows([new BrandRow(1, 'Fila')]));

        const updatedRow = apiRef.current?.getRow(1) as BrandRow;
        expect(updatedRow instanceof BrandRow).to.equal(true);
        expect(typeof updatedRow.getBrand).to.equal('function');
        expect(updatedRow.getBrand()).to.equal('Fila');
        rerender(<TestCase rows={plainRows} />);
      });

      it('should produce a plain object when both oldRow and partialRow are plain objects', async () => {
        render(<TestCase />);
        await act(async () => apiRef.current?.updateRows([{ id: 1, brand: 'Fila' }]));

        const updatedRow = apiRef.current?.getRow(1);
        expect(Object.getPrototypeOf(updatedRow)).to.equal(Object.prototype);
        expect((updatedRow as any).brand).to.equal('Fila');
      });
    });

    describe('_action: "replace" on updateRows', () => {
      it('should store the row as-is, bypassing the Object.assign merge', async () => {
        class Person {
          id: number;
          firstName: string;
          #salary: number;
          constructor(id: number, firstName: string, salary: number) {
            this.id = id;
            this.firstName = firstName;
            this.#salary = salary;
          }
          get salaryBand() {
            return this.#salary > 100_000 ? 'senior' : 'junior';
          }
        }

        const rows = [new Person(0, 'Grace', 90_000), new Person(1, 'Ada', 80_000)];
        render(<TestCase rows={rows} />);

        const replacement = new Person(1, 'Ada', 120_000);
        await act(async () =>
          apiRef.current?.updateRows([{ _action: 'replace', row: replacement }]),
        );

        const updatedRow = apiRef.current?.getRow(1) as Person;
        // Reference identity is preserved: it's literally the same instance, not a copy.
        expect(updatedRow).to.equal(replacement);
        // Reading a #private field would throw a brand-check TypeError on a merged copy.
        expect(updatedRow.salaryBand).to.equal('senior');
        // The marker lives on the envelope, the instance itself is never touched.
        expect('_action' in replacement).to.equal(false);
      });

      it('should insert a new row as-is when the id does not exist yet', async () => {
        class BrandRow {
          id: number;
          brand: string;
          constructor(id: number, brand: string) {
            this.id = id;
            this.brand = brand;
          }
        }

        render(<TestCase />);
        const newRow = new BrandRow(99, 'Salomon');
        await act(async () => apiRef.current?.updateRows([{ _action: 'replace', row: newRow }]));

        expect(apiRef.current?.getRow(99)).to.equal(newRow);
      });

      it('should preserve identity when processRowUpdate returns a replace update after an edit', async () => {
        class BrandRow {
          id: number;
          brand: string;
          #revision: number;
          constructor(id: number, brand: string, revision = 0) {
            this.id = id;
            this.brand = brand;
            this.#revision = revision;
          }
          withBrand(brand: string) {
            return new BrandRow(this.id, brand, this.#revision + 1);
          }
          get revision() {
            return this.#revision;
          }
        }

        const classRows = [new BrandRow(0, 'Nike'), new BrandRow(1, 'Adidas')];
        let replacement: BrandRow | undefined;
        render(
          <TestCase
            rows={classRows}
            columns={[{ field: 'brand', editable: true }]}
            processRowUpdate={(newRow, oldRow: BrandRow) => {
              // The draft `newRow` is a plain object, so rebuild a proper instance from it.
              replacement = oldRow.withBrand(newRow.brand);
              return { _action: 'replace', row: replacement };
            }}
          />,
        );

        await act(async () => apiRef.current?.startCellEditMode({ id: 1, field: 'brand' }));
        await act(async () =>
          apiRef.current?.setEditCellValue({ id: 1, field: 'brand', value: 'Fila' }),
        );
        await act(async () => apiRef.current?.stopCellEditMode({ id: 1, field: 'brand' }));

        await waitFor(() => {
          // The instance returned in the envelope is stored verbatim.
          expect(apiRef.current?.getRow(1)).to.equal(replacement);
        });
        const updatedRow = apiRef.current?.getRow(1) as BrandRow;
        expect(updatedRow.brand).to.equal('Fila');
        // #private state survives the edit because the stored row is the instance itself.
        expect(updatedRow.revision).to.equal(1);
      });
    });
  });

  // https://github.com/mui/mui-x/issues/10373
  // needs virtualization
  it.skipIf(isJSDOM)(
    'should set proper `data-rowindex` and `aria-rowindex` when focused row is out of the viewport',
    async () => {
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            columns={[{ field: 'id' }]}
            rows={[
              { id: 0 },
              { id: 1 },
              { id: 2 },
              { id: 3 },
              { id: 4 },
              { id: 5 },
              { id: 6 },
              { id: 7 },
              { id: 8 },
              { id: 9 },
            ]}
          />
        </div>,
      );

      const cell = getCell(0, 0);
      await user.click(cell);

      const virtualScroller = document.querySelector('.MuiDataGrid-virtualScroller')!;
      await act(async () => virtualScroller.scrollTo({ top: 1000, behavior: 'instant' }));

      const focusedRow = getRow(0);
      expect(focusedRow.getAttribute('data-id')).to.equal('0');
      expect(focusedRow.getAttribute('data-rowindex')).to.equal('0');
      expect(focusedRow.getAttribute('aria-rowindex')).to.equal('2'); // 1-based, 1 is the header

      const lastRow = 9;
      await waitFor(async () => {
        expect(getRow(lastRow).getAttribute('data-id')).to.equal('9');
      });
      expect(getRow(lastRow).getAttribute('data-rowindex')).to.equal('9');
      expect(getRow(lastRow).getAttribute('aria-rowindex')).to.equal('11'); // 1-based, 1 is the header
    },
  );
});
