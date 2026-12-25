import { createRenderer, reactMajor, screen, waitFor } from '@mui/internal-test-utils';
import type { GridChartsConfigurationOptions } from '@mui/x-internals/types';
import {
  DataGridPremium,
  GridChartsIcon,
  GridChartsIntegrationContextProvider,
  GridChartsPanel,
  GridChartsRendererProxy,
  GridSidebarValue,
} from '@mui/x-data-grid-premium';
import { describe, it, expect } from 'vitest';

const rows = [
  { id: 0, brand: 'Nike', price: 10 },
  { id: 1, brand: 'Adidas', price: 20 },
];
const columns = [{ field: 'brand' }, { field: 'price', type: 'number' as const }];
const baseIconProps = { baseIcon: { 'data-base-icon': '' } };

const chartsSchema: GridChartsConfigurationOptions = {
  bar: {
    label: 'Bar',
    icon: GridChartsIcon,
    dimensionsLabel: 'Categories',
    valuesLabel: 'Series',
    customization: [],
  },
};

function expectEveryIconToHaveBaseIcon() {
  const iconsWithoutBaseIcon = Array.from(document.querySelectorAll('svg'))
    .filter(
      (icon) =>
        !icon.closest('.MuiSelect-icon, .MuiCheckbox-root, .MuiDataGrid-chartTypeSelectorButton'),
    )
    .filter((icon) => !icon.hasAttribute('data-base-icon'))
    .map((icon) => icon.getAttribute('data-testid'));
  expect(document.querySelectorAll('svg[data-base-icon]').length).to.be.greaterThan(0);
  expect(iconsWithoutBaseIcon).to.deep.equal([]);
}

function NullRenderer() {
  return null;
}

describe('<DataGridPremium /> - baseIcon', () => {
  const { render } = createRenderer({ strictEffects: reactMajor >= 19 });

  it('should pass slotProps.baseIcon to the row grouping, toolbar and column menu icons', async () => {
    const { user } = render(
      <div style={{ width: 600, height: 300 }}>
        <DataGridPremium
          rows={rows}
          columns={columns}
          initialState={{ rowGrouping: { model: ['brand'] } }}
          showToolbar
          disableVirtualization
          hideFooter
          slotProps={baseIconProps}
        />
      </div>,
    );
    await user.click(screen.getByLabelText('price column menu'));

    expectEveryIconToHaveBaseIcon();
  });

  it('should pass slotProps.baseIcon to the pivot panel icons', async () => {
    const { user } = render(
      <div style={{ width: 800, height: 500 }}>
        <DataGridPremium
          rows={rows}
          columns={columns}
          showToolbar
          disableVirtualization
          hideFooter
          slotProps={baseIconProps}
        />
      </div>,
    );
    await user.click(screen.getByRole('button', { name: 'Pivot' }));
    await waitFor(() => {
      screen.getByRole('switch', { name: 'Pivot' });
    });

    expectEveryIconToHaveBaseIcon();
  });

  it('should pass slotProps.baseIcon to the charts panel icons', async () => {
    const { user } = render(
      <GridChartsIntegrationContextProvider>
        <div style={{ width: 800, height: 500 }}>
          <DataGridPremium
            rows={rows}
            columns={columns}
            chartsIntegration
            showToolbar
            disableVirtualization
            hideFooter
            slots={{ chartsPanel: GridChartsPanel }}
            slotProps={{ ...baseIconProps, chartsPanel: { schema: chartsSchema } }}
            initialState={{
              sidebar: { open: true, value: GridSidebarValue.Charts },
              chartsIntegration: {
                charts: { test: { chartType: 'bar', dimensions: ['brand'], values: ['price'] } },
              },
            }}
          />
        </div>
        <GridChartsRendererProxy id="test" renderer={NullRenderer} />
      </GridChartsIntegrationContextProvider>,
    );

    expectEveryIconToHaveBaseIcon();

    await user.click(screen.getAllByRole('tab')[1]);
    expectEveryIconToHaveBaseIcon();
  });
});
