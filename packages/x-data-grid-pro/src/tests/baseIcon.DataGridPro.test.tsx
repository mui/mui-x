import { createRenderer, screen } from '@mui/internal-test-utils';
import { DataGridPro } from '@mui/x-data-grid-pro';
import type { DataGridProProps } from '@mui/x-data-grid-pro';
import { describe, it, expect } from 'vitest';

describe('<DataGridPro /> - baseIcon', () => {
  const { render } = createRenderer();

  function getIconsWithoutBaseIcon() {
    return Array.from(document.querySelectorAll('svg'))
      .filter((icon) => !icon.hasAttribute('data-base-icon'))
      .map((icon) => icon.getAttribute('data-testid'));
  }

  function TestCase(props: Partial<DataGridProProps>) {
    return (
      <div style={{ width: 500, height: 300 }}>
        <DataGridPro
          rows={[
            { id: 0, name: 'A', path: ['A'] },
            { id: 1, name: 'B', path: ['A', 'B'] },
          ]}
          columns={[{ field: 'name' }]}
          disableVirtualization
          hideFooter
          slotProps={{ baseIcon: { 'data-base-icon': '' } }}
          {...props}
        />
      </div>
    );
  }

  it('should pass slotProps.baseIcon to the tree data, row reorder and column pinning icons', async () => {
    const { user } = render(
      <TestCase treeData getTreeDataPath={(row) => row.path} rowReordering />,
    );
    await user.click(screen.getByLabelText('name column menu'));

    expect(document.querySelectorAll('svg[data-base-icon]').length).to.be.greaterThan(0);
    expect(getIconsWithoutBaseIcon()).to.deep.equal([]);
  });

  it('should pass slotProps.baseIcon to the detail panel toggle icon', () => {
    render(<TestCase getDetailPanelContent={() => <div />} />);

    expect(document.querySelectorAll('svg[data-base-icon]').length).to.be.greaterThan(0);
    expect(getIconsWithoutBaseIcon()).to.deep.equal([]);
  });

  it('should pass slotProps.baseIcon to the header filter icons', () => {
    render(<TestCase headerFilters />);

    expect(document.querySelectorAll('svg[data-base-icon]').length).to.be.greaterThan(0);
    expect(getIconsWithoutBaseIcon()).to.deep.equal([]);
  });
});
