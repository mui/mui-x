import { createRenderer, screen } from '@mui/internal-test-utils';
import { DataGridPremium } from '@mui/x-data-grid-premium';
import { describe, it, expect } from 'vitest';

describe('<DataGridPremium /> - baseIcon', () => {
  const { render } = createRenderer();

  it('should pass slotProps.baseIcon to the row grouping, toolbar and column menu icons', async () => {
    const { user } = render(
      <div style={{ width: 600, height: 300 }}>
        <DataGridPremium
          rows={[
            { id: 0, brand: 'Nike', price: 10 },
            { id: 1, brand: 'Adidas', price: 20 },
          ]}
          columns={[{ field: 'brand' }, { field: 'price', type: 'number' }]}
          initialState={{ rowGrouping: { model: ['brand'] } }}
          showToolbar
          disableVirtualization
          hideFooter
          slotProps={{ baseIcon: { 'data-base-icon': '' } }}
        />
      </div>,
    );
    await user.click(screen.getByLabelText('price column menu'));

    const iconsWithoutBaseIcon = Array.from(document.querySelectorAll('svg'))
      .filter((icon) => !icon.classList.contains('MuiSelect-icon'))
      .filter((icon) => !icon.hasAttribute('data-base-icon'))
      .map((icon) => icon.getAttribute('data-testid'));
    expect(document.querySelectorAll('svg[data-base-icon]').length).to.be.greaterThan(0);
    expect(iconsWithoutBaseIcon).to.deep.equal([]);
  });
});
