import { createRenderer } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { DataGridPro, gridClasses } from '@mui/x-data-grid-pro';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, expect, it } from 'vitest';

const ringTheme = createTheme({ focusVisible: true });

const ringStyleOf = (element: Element) => {
  const layer = getComputedStyle(element, '::before');
  return layer.content === 'none' ? 'none' : layer.outlineStyle;
};

describe.skipIf(isJSDOM)('<DataGridPro /> - theme.focusVisible', () => {
  const { render } = createRenderer();

  it('leaves the focus cue of a header filter to its input once the input has focus', async () => {
    const { user } = render(
      <ThemeProvider theme={ringTheme}>
        <div style={{ width: 400, height: 300 }}>
          <DataGridPro
            rows={[{ id: 1, name: 'Ada' }]}
            columns={[{ field: 'name' }]}
            headerFilters
            hideFooter
          />
        </div>
      </ThemeProvider>,
    );
    const filterCell = document.querySelector(
      `.${gridClasses['columnHeader--filter']}[data-field="name"]`,
    )!;

    await user.keyboard('{Tab}');
    await user.keyboard('{ArrowDown}');
    expect(ringStyleOf(filterCell)).to.equal('solid');

    await user.keyboard('{Enter}');
    expect(document.activeElement).to.equal(filterCell.querySelector('input'));
    expect(ringStyleOf(filterCell)).to.equal('none');
    expect(filterCell).to.have.style('outline-style', 'none');
  });
});
