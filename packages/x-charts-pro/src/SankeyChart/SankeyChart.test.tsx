import { createRenderer, screen } from '@mui/internal-test-utils';
import { describe, it, expect } from 'vitest';
import { SankeyChart } from './SankeyChart';

describe('<SankeyChart /> - keyboard navigation', () => {
  const { render } = createRenderer();

  it('should move the focus out of the chart with Tab', async () => {
    const { user } = render(
      <div>
        <SankeyChart
          height={100}
          width={100}
          margin={0}
          series={{
            data: {
              links: [
                { source: 'a', target: 'b', value: 5 },
                { source: 'b', target: 'c', value: 5 },
              ],
            },
          }}
        />
        <button type="button">After</button>
      </div>,
    );

    await user.keyboard('{Tab}');
    await user.keyboard('[ArrowDown]');
    await user.keyboard('{Tab}');

    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
  });
});
