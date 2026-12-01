import * as React from 'react';
import { isJSDOM } from 'test/utils/skipIf';
import { createRenderer, screen } from '@mui/internal-test-utils';
import { BarChart } from '@mui/x-charts/BarChart';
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

  function ChartWithInput({ data }: { data: number[] }) {
    return (
      <React.Fragment>
        <input data-testid="input" />
        <BarChart height={100} width={100} skipAnimation margin={0} series={[{ id: 'A', data }]} />
      </React.Fragment>
    );
  }

  it.skipIf(isJSDOM)(
    'should keep the focus on the chart when the description changes while it is focused',
    async () => {
      const { container, user, setProps } = render(<ChartWithInput data={[50, 100]} />);

      await user.click(screen.getByTestId('input'));
      await user.keyboard('{Tab}');
      await user.keyboard('[ArrowRight]');

      setProps({ data: [60, 100] });

      expect(document.activeElement?.getAttribute('aria-hidden')).to.equal('false');
      expect(container.querySelector(PROXY_SELECTOR)?.parentElement).to.contain(
        document.activeElement,
      );
    },
  );

  it.skipIf(isJSDOM)(
    'should not take the focus when the description changes while the chart is not focused',
    async () => {
      const { container, user, setProps } = render(<ChartWithInput data={[50, 100]} />);
      const input = screen.getByTestId('input');

      await user.click(input);
      await user.keyboard('{Tab}');
      await user.keyboard('[ArrowRight]');
      expect(container.querySelector(PROXY_SELECTOR)?.parentElement).to.contain(
        document.activeElement,
      );

      await user.keyboard('{Shift>}{Tab}{/Shift}');
      expect(document.activeElement).to.equal(input);

      setProps({ data: [60, 100] });

      expect(document.activeElement).to.equal(input);
    },
  );
});
