import axe from 'axe-core';
import { DataGridPro } from '@mui/x-data-grid-pro';
import type { DataGridProProps } from '@mui/x-data-grid-pro';
import { useBasicDemoData } from '@mui/x-data-grid-generator';
import { createRenderer } from '@mui/internal-test-utils';
import { describe, it, expect } from 'vitest';

function logViolations(violations: any) {
  if (violations.length !== 0) {
    violations.forEach((violation: any) => {
      // eslint-disable-next-line no-console
      console.log(JSON.stringify(violation, null, 4));
    });
  }
}

// Only run accessibility tests in Chrome, since it should behave the same in all browsers
describe.skipIf(!/chrome/i.test(window.navigator.userAgent))(
  '<DataGridPro /> - Accessibility',
  () => {
    const { render } = createRenderer();

    it('pinned columns should pass `aria-required-parent` rule', async () => {
      function TestCase() {
        const data = useBasicDemoData(1, 3);
        return (
          <div style={{ width: 302, height: 300 }}>
            <DataGridPro
              {...data}
              columns={[{ field: 'id' }, { field: 'currencyPair' }, { field: 'price1M' }]}
              pinnedColumns={{ left: ['id'], right: ['currencyPair'] }}
            />
          </div>
        );
      }

      render(<TestCase />);

      axe.configure({
        rules: [{ id: 'aria-required-parent', enabled: true }],
        disableOtherRules: true,
      });

      const results = await axe.run();

      logViolations(results.violations);
      expect(results.violations.length).to.equal(0);
    });

    // See https://github.com/mui/mui-x/issues/24660
    it.each<[string, Partial<DataGridProProps>]>([
      ['the default props', {}],
      ['header filters', { headerFilters: true }],
      ['the column selector disabled', { disableColumnSelector: true }],
      ['no rows while loading', { rows: [], loading: true }],
      [
        'no filter results',
        { filterModel: { items: [{ field: 'id', operator: '=', value: '99' }] } },
      ],
    ])('should have valid roles without visible columns and %s', async (_, props) => {
      const { container } = render(
        <div style={{ width: 300, height: 300 }}>
          <DataGridPro
            columns={[{ field: 'id', type: 'number' }]}
            rows={[{ id: 0 }]}
            columnVisibilityModel={{ id: false }}
            {...props}
          />
        </div>,
      );

      const results = await axe.run(container, {
        runOnly: {
          type: 'rule',
          values: ['aria-required-children', 'aria-required-parent', 'aria-allowed-attr'],
        },
      });

      logViolations(results.violations);
      expect(results.violations.length).to.equal(0);
    });
  },
);
