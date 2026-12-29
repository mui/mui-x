import { createRenderer, screen } from '@mui/internal-test-utils';
import { describeConformance } from 'test/utils/charts/describeConformance';
import { describe, it, expect } from 'vitest';
import { SankeyChart } from './SankeyChart';

const series = {
  data: {
    links: [
      { source: 'a', target: 'b', value: 5 },
      { source: 'b', target: 'c', value: 5 },
    ],
  },
};

describe('<SankeyChart />', () => {
  const { render } = createRenderer();

  describeConformance(<SankeyChart height={100} width={100} series={series} />, () => ({
    classes: {} as any,
    inheritComponent: 'div',
    render,
    muiName: 'MuiSankeyChart',
    testComponentPropWith: 'div',
    refInstanceof: window.HTMLDivElement,
  }));

  describe('keyboard navigation', () => {
    it('should move the focus out of the chart with Tab', async () => {
      const { user } = render(
        <div>
          <SankeyChart height={100} width={100} margin={0} series={series} />
          <button type="button">After</button>
        </div>,
      );

      await user.keyboard('{Tab}');
      await user.keyboard('[ArrowDown]');
      await user.keyboard('{Tab}');

      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });
  });
});
