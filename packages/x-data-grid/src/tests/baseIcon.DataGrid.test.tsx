import type * as React from 'react';
import { createRenderer, screen, within } from '@mui/internal-test-utils';
import { ThemeProvider, createTheme, styled } from '@mui/material/styles';
import SvgIcon from '@mui/material/SvgIcon';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import type {} from '@mui/x-data-grid/themeAugmentation';
import {
  DataGrid,
  GridActionsCellItem,
  GridAddIcon,
  GridSeparatorIcon,
  gridClasses,
} from '@mui/x-data-grid';
import type { DataGridProps } from '@mui/x-data-grid';
import { getCell, getColumnHeaderCell } from 'test/utils/helperFn';
import { describe, it, expect } from 'vitest';

describe('<DataGrid /> - baseIcon', () => {
  const { render } = createRenderer();

  const baselineProps: DataGridProps = {
    rows: [
      { id: 0, brand: 'Nike', isAdmin: true },
      { id: 1, brand: 'Adidas', isAdmin: false },
    ],
    columns: [{ field: 'brand' }, { field: 'isAdmin', type: 'boolean' }],
    sortModel: [{ field: 'brand', sort: 'asc' }],
    disableVirtualization: true,
    hideFooter: true,
  };

  function TestCase(props: Partial<DataGridProps>) {
    return (
      <div style={{ width: 400, height: 300 }}>
        <DataGrid {...baselineProps} {...props} />
      </div>
    );
  }

  function getSortIcon() {
    return document.querySelector(`.${gridClasses.sortIcon}`)!;
  }

  function getColumnMenuIcon() {
    return document.querySelector(`.${gridClasses.menuIconButton} svg`)!;
  }

  it('should render the default icons unchanged when baseIcon is not set', () => {
    render(<TestCase />);

    expect(getSortIcon()).to.have.class('MuiSvgIcon-fontSizeSmall');
    expect(getSortIcon()).to.have.attribute('data-testid', 'ArrowUpwardIcon');
    expect(getColumnMenuIcon()).to.have.class('MuiSvgIcon-fontSizeInherit');
  });

  it('should apply slotProps.baseIcon over the default size and keep a required inherit size', () => {
    render(<TestCase slotProps={{ baseIcon: { fontSize: 'medium' } }} />);

    expect(getSortIcon()).to.have.class('MuiSvgIcon-fontSizeMedium');
    expect(getColumnMenuIcon()).to.have.class('MuiSvgIcon-fontSizeInherit');
  });

  it('should merge slotProps.baseIcon from the prop over the theme one key at a time', () => {
    const theme = createTheme({
      components: {
        MuiDataGrid: {
          defaultProps: {
            slotProps: { baseIcon: { fontSize: 'medium', className: 'theme-icon' } },
          },
        },
      },
    });
    render(
      <ThemeProvider theme={theme}>
        <TestCase slotProps={{ baseIcon: { fontSize: 'large' } }} />
      </ThemeProvider>,
    );

    expect(getSortIcon()).to.have.class('MuiSvgIcon-fontSizeLarge');
    expect(getSortIcon()).to.have.class('theme-icon');
  });

  it('should keep the size of the column separator', () => {
    render(<TestCase slotProps={{ baseIcon: { fontSize: 'small', className: 'custom-icon' } }} />);

    const separator = document.querySelector(`.${gridClasses.iconSeparator}`)!;
    expect(separator).to.have.class('MuiSvgIcon-fontSizeMedium');
    expect(separator).to.have.class('custom-icon');
  });

  it('should keep the size of a custom column separator', () => {
    function LargeSeparatorIcon(props: React.ComponentProps<typeof GridSeparatorIcon>) {
      return <GridSeparatorIcon fontSize="large" {...props} />;
    }
    render(<TestCase slots={{ columnResizeIcon: LargeSeparatorIcon }} />);

    const separator = document.querySelector(`.${gridClasses.iconSeparator}`)!;
    expect(separator).to.have.class('MuiSvgIcon-fontSizeLarge');
  });

  it('should keep the props an icon requires', () => {
    render(<TestCase slotProps={{ baseIcon: { titleAccess: 'theme title' } }} />);

    expect(getCell(0, 1).querySelector('svg title')).to.have.text('no');
    expect(getCell(1, 1).querySelector('svg title')).to.have.text('yes');
  });

  it('should join slotProps.baseIcon.className with the icon class', () => {
    render(
      <TestCase
        filterModel={{ items: [{ field: 'brand', operator: 'contains', value: 'i' }] }}
        slotProps={{ baseIcon: { className: 'custom-icon' } }}
      />,
    );

    const filterIcon = document.querySelector(`.${gridClasses.filterIcon}`)!;
    expect(filterIcon).to.have.class('custom-icon');
    expect(getSortIcon()).to.have.class(gridClasses.sortIcon);
    expect(getSortIcon()).to.have.class('custom-icon');
  });

  it('should render the default icons with slots.baseIcon', () => {
    function CustomIcon(props: {
      children?: React.ReactNode;
      fontSize?: string;
      className?: string;
    }) {
      return (
        <svg
          data-testid="custom-base-icon"
          data-font-size={props.fontSize}
          className={props.className}
        >
          {props.children}
        </svg>
      );
    }
    render(<TestCase slots={{ baseIcon: CustomIcon }} />);

    const sortIcon = getSortIcon();
    expect(sortIcon).to.have.attribute('data-testid', 'custom-base-icon');
    expect(sortIcon).to.have.attribute('data-font-size', 'small');
    expect(sortIcon.querySelector('path')).not.to.equal(null);
  });

  it('should accept Material UI SvgIcon components in slots.baseIcon', () => {
    const StyledIcon = styled(SvgIcon)({});
    function WrappedIcon(props: SvgIconProps) {
      return <SvgIcon {...props} data-testid="wrapped-base-icon" />;
    }

    const styledSlots: DataGridProps['slots'] = { baseIcon: StyledIcon };
    const wrappedSlots: DataGridProps['slots'] = { baseIcon: WrappedIcon };
    const svgIconSlots: DataGridProps['slots'] = { baseIcon: SvgIcon };

    const { setProps } = render(<TestCase slots={styledSlots} />);
    expect(getSortIcon()).to.have.class('MuiSvgIcon-fontSizeSmall');

    setProps({ slots: wrappedSlots });
    expect(getSortIcon()).to.have.attribute('data-testid', 'wrapped-base-icon');

    setProps({ slots: svgIconSlots });
    expect(getSortIcon()).to.have.attribute('data-testid', 'ArrowUpwardIcon');
  });

  it('should pass the default size and slotProps.baseIcon to a replaced icon slot', () => {
    function ReplacedIcon(props: { fontSize?: string }) {
      return <span data-testid="replaced-icon" data-font-size={props.fontSize} />;
    }
    const { setProps } = render(<TestCase slots={{ columnSortedAscendingIcon: ReplacedIcon }} />);

    screen.getAllByTestId('replaced-icon').forEach((icon) => {
      expect(icon).to.have.attribute('data-font-size', 'small');
    });

    setProps({ slotProps: { baseIcon: { fontSize: 'medium' } } });

    screen.getAllByTestId('replaced-icon').forEach((icon) => {
      expect(icon).to.have.attribute('data-font-size', 'medium');
    });
  });

  it('should pass slotProps.baseIcon to every built-in icon', async () => {
    const { user } = render(
      <TestCase
        showToolbar
        columns={[
          { field: 'brand' },
          { field: 'isAdmin', type: 'boolean' },
          { field: 'notes', type: 'longText' },
          {
            field: 'actions',
            type: 'actions',
            getActions: () => [<GridActionsCellItem key="delete" label="Delete" showInMenu />],
          },
        ]}
        rows={[
          { id: 0, brand: 'Nike', isAdmin: true, notes: 'Long note' },
          { id: 1, brand: 'Adidas', isAdmin: false, notes: 'Short note' },
        ]}
        filterModel={{ items: [{ field: 'brand', operator: 'contains', value: 'i' }] }}
        slotProps={{ baseIcon: { 'data-base-icon': '' } }}
      />,
    );

    function expectEveryIconToHaveBaseIcon() {
      const iconsWithoutBaseIcon = Array.from(document.querySelectorAll('svg'))
        .filter((icon) => !icon.closest('.MuiSelect-icon, .MuiCheckbox-root'))
        .filter((icon) => !icon.hasAttribute('data-base-icon'))
        .map((icon) => icon.getAttribute('data-testid'));
      expect(document.querySelectorAll('svg[data-base-icon]').length).to.be.greaterThan(0);
      expect(iconsWithoutBaseIcon).to.deep.equal([]);
    }

    expectEveryIconToHaveBaseIcon();

    await user.click(within(getColumnHeaderCell(0)).getByLabelText('brand column menu'));
    expectEveryIconToHaveBaseIcon();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Filters' }));
    expectEveryIconToHaveBaseIcon();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'Columns' }));
    expectEveryIconToHaveBaseIcon();
    await user.keyboard('{Escape}');

    await user.click(screen.getAllByLabelText('more')[0]);
    expectEveryIconToHaveBaseIcon();
  });

  it('should render an exported icon outside a grid', () => {
    render(<GridAddIcon />);

    expect(screen.getByTestId('AddIcon')).to.have.class('MuiSvgIcon-fontSizeMedium');
  });
});
