import * as React from 'react';
import { createRenderer, screen, act } from '@mui/internal-test-utils';
import { getColumnHeadersTextContent } from 'test/utils/helperFn';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { iconButtonClasses } from '@mui/material/IconButton';
import { svgIconClasses } from '@mui/material/SvgIcon';
import { DataGrid, Toolbar, ToolbarButton, ToolbarRoot } from '@mui/x-data-grid';
import type { GridColumnsManagementProps } from '@mui/x-data-grid';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';

declare module '@mui/x-data-grid' {
  interface GridToolbarProps {
    items: string[];
    disabledItems?: string[];
  }
}

function CustomToolbar({ items = ['Item 1', 'Item 2', 'Item 3'] }: { items: string[] }) {
  return (
    <Toolbar>
      {items.map((item) => (
        <ToolbarButton key={item}>{item}</ToolbarButton>
      ))}
    </Toolbar>
  );
}

function DisableableToolbar({ disabledItems = [] }: { disabledItems?: string[] }) {
  return (
    <Toolbar>
      {['Item 1', 'Item 2', 'Item 3'].map((item) => (
        <ToolbarButton key={item} disabled={disabledItems.includes(item)}>
          {item}
        </ToolbarButton>
      ))}
    </Toolbar>
  );
}

function AriaDisableableToolbar({ disabledItems = [] }: { disabledItems?: string[] }) {
  return (
    <Toolbar>
      {['Item 1', 'Item 2', 'Item 3'].map((item) => (
        <ToolbarButton key={item} aria-disabled={disabledItems.includes(item) || undefined}>
          {item}
        </ToolbarButton>
      ))}
    </Toolbar>
  );
}

describe('<DataGrid /> - Toolbar', () => {
  const { render } = createRenderer();

  const baselineProps = {
    autoHeight: isJSDOM,
    rows: [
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
    ],
    columns: [
      {
        field: 'id',
      },
      {
        field: 'brand',
      },
    ],
  };

  describe('component', () => {
    it('should move focus to the next item when pressing ArrowRight', async () => {
      const { user } = render(
        <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();

      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Item 2' })).toHaveFocus();

      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();
    });

    it('should move focus to the previous item when pressing ArrowLeft', async () => {
      const { user } = render(
        <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 3' }).focus());
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Item 2' })).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();
    });

    it('should focus on the first item when pressing Home key', async () => {
      const { user } = render(
        <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
      await user.keyboard('{Home}');
      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();
    });

    it('should focus on the last item when pressing End key', async () => {
      const { user } = render(
        <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 3' }).focus());
      await user.keyboard('{End}');
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();
    });

    it('should wrap to first item when pressing ArrowRight on last item', async () => {
      const { user } = render(
        <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 3' }).focus());
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();
    });

    it('should wrap to last item when pressing ArrowLeft on first item', async () => {
      const { user } = render(
        <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();
    });

    it('should maintain focus position when an item is removed', async () => {
      const { setProps } = render(
        <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 2' }).focus());
      await act(async () => {
        setProps({
          slotProps: {
            toolbar: { items: ['Item 1', 'Item 3'] },
          },
        });
      });
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();
    });

    it('should maintain focus on the last item when the last item is removed', async () => {
      const { setProps } = render(
        <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 3' }).focus());
      await act(async () => {
        setProps({
          slotProps: {
            toolbar: { items: ['Item 1', 'Item 2'] },
          },
        });
      });
      expect(screen.getByRole('button', { name: 'Item 2' })).toHaveFocus();
    });

    it('should preserve arrow key navigation after item removal', async () => {
      const { user, setProps } = render(
        <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
      await act(async () => {
        setProps({
          slotProps: {
            toolbar: { items: ['Item 1', 'Item 3'] },
          },
        });
      });
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();
    });

    describe('initial tab stop', () => {
      it('should skip items that mount disabled when assigning the initial tab stop', async () => {
        render(
          <DataGrid
            {...baselineProps}
            slots={{ toolbar: DisableableToolbar }}
            slotProps={{ toolbar: { disabledItems: ['Item 1'] } }}
            showToolbar
          />,
        );

        expect(screen.getByRole('button', { name: 'Item 2' })).to.have.attribute('tabindex', '0');
      });

      it('should skip items that mount aria-disabled when assigning the initial tab stop', async () => {
        render(
          <DataGrid
            {...baselineProps}
            slots={{ toolbar: AriaDisableableToolbar }}
            slotProps={{ toolbar: { disabledItems: ['Item 1'] } }}
            showToolbar
          />,
        );

        expect(screen.getByRole('button', { name: 'Item 2' })).to.have.attribute('tabindex', '0');
      });

      it('should fall back to the first item when every item mounts disabled', async () => {
        // `aria-disabled` keeps the rendered `tabIndex`, unlike `disabled` which
        // the underlying button always renders as `-1`
        render(
          <DataGrid
            {...baselineProps}
            slots={{ toolbar: AriaDisableableToolbar }}
            slotProps={{ toolbar: { disabledItems: ['Item 1', 'Item 2', 'Item 3'] } }}
            showToolbar
          />,
        );

        expect(screen.getByRole('button', { name: 'Item 1' })).to.have.attribute('tabindex', '0');
      });
    });

    // https://github.com/mui/mui-x/issues/23035
    describe('focus management when items become disabled', () => {
      it('should not move focus when an item becomes disabled and focus is outside the toolbar', async () => {
        const { setProps } = render(
          <DataGrid
            {...baselineProps}
            slots={{ toolbar: DisableableToolbar }}
            slotProps={{ toolbar: { disabledItems: ['Item 2'] } }}
            showToolbar
          />,
        );

        expect(document.body).toHaveFocus();

        await act(async () => {
          setProps({
            slotProps: {
              toolbar: { disabledItems: ['Item 1', 'Item 2'] },
            },
          });
        });

        expect(document.body).toHaveFocus();
        // The disabled item was the tab stop, so the tab stop should move to an
        // enabled item without moving focus
        expect(screen.getByRole('button', { name: 'Item 3' })).to.have.attribute('tabindex', '0');
      });

      it('should move focus to the next enabled item when the focused item becomes disabled', async () => {
        const { setProps } = render(
          <DataGrid
            {...baselineProps}
            slots={{ toolbar: DisableableToolbar }}
            slotProps={{ toolbar: { disabledItems: [] } }}
            showToolbar
          />,
        );

        await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
        await act(async () => {
          setProps({
            slotProps: {
              toolbar: { disabledItems: ['Item 1'] },
            },
          });
        });

        expect(screen.getByRole('button', { name: 'Item 2' })).toHaveFocus();
      });

      it('should skip disabled items when moving focus away from the focused item that becomes disabled', async () => {
        const { setProps } = render(
          <DataGrid
            {...baselineProps}
            slots={{ toolbar: DisableableToolbar }}
            slotProps={{ toolbar: { disabledItems: ['Item 2'] } }}
            showToolbar
          />,
        );

        await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
        await act(async () => {
          setProps({
            slotProps: {
              toolbar: { disabledItems: ['Item 1', 'Item 2'] },
            },
          });
        });

        expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();
      });

      it('should not move focus or the tab stop when a non-tab-stop item becomes disabled', async () => {
        const { setProps } = render(
          <DataGrid
            {...baselineProps}
            slots={{ toolbar: DisableableToolbar }}
            slotProps={{ toolbar: { disabledItems: [] } }}
            showToolbar
          />,
        );

        await act(async () => {
          setProps({
            slotProps: {
              toolbar: { disabledItems: ['Item 2'] },
            },
          });
        });

        expect(document.body).toHaveFocus();
        expect(screen.getByRole('button', { name: 'Item 1' })).to.have.attribute('tabindex', '0');
      });

      it('should keep focus on the focused item when it becomes aria-disabled', async () => {
        // `aria-disabled` items remain focusable, so focus should not move,
        // but the tab stop should move to an enabled item
        const { setProps } = render(
          <DataGrid
            {...baselineProps}
            slots={{ toolbar: AriaDisableableToolbar }}
            slotProps={{ toolbar: { disabledItems: [] } }}
            showToolbar
          />,
        );

        await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
        await act(async () => {
          setProps({
            slotProps: {
              toolbar: { disabledItems: ['Item 1'] },
            },
          });
        });

        expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();
        expect(screen.getByRole('button', { name: 'Item 2' })).to.have.attribute('tabindex', '0');
      });

      it('should not move focus when the focused item is re-enabled after being disabled', async () => {
        const { setProps } = render(
          <DataGrid
            {...baselineProps}
            slots={{ toolbar: DisableableToolbar }}
            slotProps={{ toolbar: { disabledItems: [] } }}
            showToolbar
          />,
        );

        await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
        await act(async () => {
          setProps({
            slotProps: {
              toolbar: { disabledItems: ['Item 1'] },
            },
          });
        });
        expect(screen.getByRole('button', { name: 'Item 2' })).toHaveFocus();

        await act(async () => {
          setProps({
            slotProps: {
              toolbar: { disabledItems: [] },
            },
          });
        });
        expect(screen.getByRole('button', { name: 'Item 2' })).toHaveFocus();
      });
    });

    it('should not move focus when an item is removed and focus is outside the toolbar', async () => {
      const { setProps } = render(
        <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      expect(document.body).toHaveFocus();

      await act(async () => {
        setProps({
          slotProps: {
            toolbar: { items: ['Item 2', 'Item 3'] },
          },
        });
      });

      expect(document.body).toHaveFocus();
      // The removed item was the tab stop, so the tab stop should move to
      // another item without moving focus
      expect(screen.getByRole('button', { name: 'Item 3' })).to.have.attribute('tabindex', '0');
    });
  });

  describe('ToolbarRoot', () => {
    it('should render a div with the toolbar styles outside of the Data Grid', () => {
      render(<ToolbarRoot data-testid="custom-header">Header</ToolbarRoot>);

      const element = screen.getByTestId('custom-header');
      expect(element.tagName).to.equal('DIV');
      expect(element).toHaveComputedStyle({
        display: 'flex',
        alignItems: 'center',
        minHeight: '52px',
      });
    });

    it('should apply the same styles as the element rendered by Toolbar', () => {
      render(
        <React.Fragment>
          <ToolbarRoot data-testid="custom-header" />
          <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />
        </React.Fragment>,
      );

      const toolbarClasses = new Set(screen.getByRole('toolbar').classList);
      const rootClasses = Array.from(screen.getByTestId('custom-header').classList);
      // The styled component class is shared between both elements.
      expect(rootClasses.some((className) => toolbarClasses.has(className))).to.equal(true);
    });

    // The CSS variable fallbacks are resolved by the browser, jsdom keeps them unresolved.
    it.skipIf(isJSDOM)(
      'should fall back to the theme values for the variables the Data Grid defines',
      () => {
        render(
          <React.Fragment>
            <ToolbarRoot data-testid="custom-header" />
            <DataGrid {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />
          </React.Fragment>,
        );

        const toolbarStyle = getComputedStyle(screen.getByRole('toolbar'));
        const rootStyle = getComputedStyle(screen.getByTestId('custom-header'));

        expect(rootStyle.padding).not.to.equal('0px');
        expect(rootStyle.padding).to.equal(toolbarStyle.padding);
        expect(rootStyle.borderBottomColor).to.equal(toolbarStyle.borderBottomColor);
        expect(rootStyle.borderBottomWidth).to.equal(toolbarStyle.borderBottomWidth);
        expect(rootStyle.backgroundColor).to.equal(toolbarStyle.backgroundColor);
        expect(rootStyle.color).to.equal(toolbarStyle.color);
        expect(rootStyle.font).to.equal(toolbarStyle.font);
      },
    );

    // The CSS variable fallbacks are resolved by the browser, jsdom keeps them unresolved.
    it.skipIf(isJSDOM)('should prefer the Data Grid variables over the fallbacks', () => {
      render(
        <div style={{ '--DataGrid-t-spacing-unit': '20px' } as React.CSSProperties}>
          <ToolbarRoot data-testid="custom-header" />
        </div>,
      );

      // 20 * 0.75 = 15px, coming from the inherited variable rather than from the fallback.
      expect(getComputedStyle(screen.getByTestId('custom-header')).padding).to.equal('15px');
    });
  });

  describe('column selector', () => {
    it('should hide "id" column when hiding it from the column selector', async () => {
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...baselineProps} showToolbar />
        </div>,
      );

      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'brand']);

      await user.click(screen.getByLabelText('Columns'));
      await user.click(document.querySelector('[role="dialog"] [name="id"]')!);

      expect(getColumnHeadersTextContent()).to.deep.equal(['brand']);
    });

    it('should show and hide all columns when clicking "Show/Hide All" checkbox from the column selector', async () => {
      const customColumns = [
        {
          field: 'id',
        },
        {
          field: 'brand',
        },
      ];

      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            {...baselineProps}
            columns={customColumns}
            showToolbar
            initialState={{
              columns: {
                columnVisibilityModel: { id: false, brand: false },
              },
            }}
          />
        </div>,
      );

      await user.click(screen.getByLabelText('Columns'));
      const showHideAllCheckbox = screen.getByRole('checkbox', { name: 'Show/Hide All' });
      await user.click(showHideAllCheckbox);
      expect(getColumnHeadersTextContent()).to.deep.equal(['id', 'brand']);
      await user.click(showHideAllCheckbox);
      expect(getColumnHeadersTextContent()).to.deep.equal([]);
    });

    it('should keep the focus on the switch after toggling a column', async () => {
      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...baselineProps} showToolbar />
        </div>,
      );

      const button = screen.getByRole('button', { name: 'Columns' });
      await user.click(button);

      const column: HTMLElement = document.querySelector('[role="dialog"] [name="id"]')!;
      await user.click(column);

      expect(column).toHaveFocus();
    });

    it('should allow to override search predicate function', async () => {
      const customColumns = [
        {
          field: 'id',
          description: 'test',
        },
        {
          field: 'brand',
        },
      ];

      const columnSearchPredicate: GridColumnsManagementProps['searchPredicate'] = (
        column,
        searchValue,
      ) => {
        return (
          (column.headerName || column.field).toLowerCase().indexOf(searchValue) > -1 ||
          (column.description || '').toLowerCase().indexOf(searchValue) > -1
        );
      };

      const { user } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid
            {...baselineProps}
            columns={customColumns}
            showToolbar
            slotProps={{
              columnsManagement: {
                searchPredicate: columnSearchPredicate,
              },
            }}
          />
        </div>,
      );

      await user.click(screen.getByLabelText('Columns'));

      const searchInput = document.querySelector('input[type="search"]')!;
      await user.type(searchInput, 'test');

      expect(document.querySelector('[role="dialog"] [name="id"]')).not.to.equal(null);
    });
  });

  describe('icon size', () => {
    const buttonNames = ['Columns', 'Filters', 'Export', 'Search'];

    it('should render small icons in the toolbar buttons by default', () => {
      render(
        <div style={{ width: 300, height: 300 }}>
          <DataGrid {...baselineProps} showToolbar />
        </div>,
      );

      buttonNames.forEach((name) => {
        const icon = screen.getByRole('button', { name }).querySelector('svg');
        expect(icon).to.have.class(svgIconClasses.fontSizeSmall);
      });
    });

    it('should size the toolbar icons from the theme icon button size', () => {
      const theme = createTheme({
        components: {
          MuiDataGrid: {
            defaultProps: { slotProps: { baseIconButton: { size: 'medium' } } },
          },
        },
      });

      render(
        <ThemeProvider theme={theme}>
          <div style={{ width: 300, height: 300 }}>
            <DataGrid {...baselineProps} showToolbar />
          </div>
        </ThemeProvider>,
      );

      buttonNames.forEach((name) => {
        const button = screen.getByRole('button', { name });
        expect(button).to.have.class(iconButtonClasses.sizeMedium);
        expect(button.querySelector('svg')).to.have.class(svgIconClasses.fontSizeMedium);
      });
    });
  });
});
