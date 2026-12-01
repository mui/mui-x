import * as React from 'react';
import { isJSDOM } from 'test/utils/skipIf';
import { getCenter } from 'test/utils/charts/getCenter';
import { createRenderer, screen } from '@mui/internal-test-utils';
import { BarChart, barClasses } from '@mui/x-charts/BarChart';
import { chartsSvgLayerClasses } from '@mui/x-charts/ChartsSvgLayer';
import { describe, it, expect } from 'vitest';

describe('<ChartsAccessibilityProxy />', () => {
  const { render } = createRenderer();

  const PROXY_SELECTOR = 'div[role="img"][aria-labelledby^="voiceover-"]';

  it('should set aria-hidden="true" on proxy divs before keyboard focus', async () => {
    const { container } = render(
      <BarChart
        height={100}
        width={100}
        skipAnimation
        margin={0}
        series={[{ id: 'A', data: [50, 100] }]}
      />,
    );

    const proxyDivs = container.querySelectorAll<HTMLElement>(PROXY_SELECTOR);
    expect(proxyDivs.length).to.equal(2);

    for (const div of proxyDivs) {
      expect(div.getAttribute('aria-hidden')).to.equal('true');
    }
  });

  it.skipIf(isJSDOM)(
    'should set aria-hidden="false" on the active proxy div after keyboard focus',
    async () => {
      const { container, user } = render(
        <BarChart
          height={100}
          width={100}
          skipAnimation
          margin={0}
          series={[{ id: 'A', data: [50, 100] }]}
        />,
      );

      await user.keyboard('{Tab}');
      await user.keyboard('[ArrowRight]');

      const proxyDivs = container.querySelectorAll<HTMLElement>(PROXY_SELECTOR);

      const ariaHiddenValues = Array.from(proxyDivs).map((div) => div.getAttribute('aria-hidden'));

      // One proxy should be visible (active), one hidden (inactive)
      expect(ariaHiddenValues).to.include('false');
      expect(ariaHiddenValues).to.include('true');
    },
  );

  describe.skipIf(isJSDOM)('when the data changes while the focus is outside the chart', () => {
    function FilteredChart() {
      const [filter, setFilter] = React.useState('');
      return (
        <div>
          <input
            aria-label="Filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <BarChart
            height={100}
            width={100}
            skipAnimation
            margin={0}
            series={[{ id: 'A', data: [10 + filter.length, 20] }]}
          />
        </div>
      );
    }

    it('keeps the focus on the input after a keyboard focus', async () => {
      const { user } = render(<FilteredChart />);
      const input = screen.getByRole('textbox');

      await user.click(input);
      await user.keyboard('{Tab}');
      await user.keyboard('[ArrowRight]');
      await user.keyboard('{Shift>}{Tab}{/Shift}');
      expect(document.activeElement).to.equal(input);

      await user.keyboard('ab');

      expect(document.activeElement).to.equal(input);
      expect(input).to.have.property('value', 'ab');
    });

    it('keeps the focus on the input after a click focus', async () => {
      const { container, user } = render(<FilteredChart />);
      const input = screen.getByRole('textbox');
      const layerContainer = container.querySelector<HTMLElement>(
        `.${chartsSvgLayerClasses.root}`,
      )!.parentElement!;
      const bar = container.querySelector<SVGElement>(`.${barClasses.series} rect`)!;

      await user.pointer([{ keys: '[MouseLeft]', target: layerContainer, coords: getCenter(bar) }]);
      await user.click(input);
      await user.keyboard('ab');

      expect(document.activeElement).to.equal(input);
      expect(input).to.have.property('value', 'ab');
    });
  });
});
