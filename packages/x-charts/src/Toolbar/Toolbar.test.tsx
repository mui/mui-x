import { createRenderer, screen, act } from '@mui/internal-test-utils';
import type * as React from 'react';
import { BarChart } from '@mui/x-charts/BarChart';
import { LineChart } from '@mui/x-charts/LineChart';
import { PieChart } from '@mui/x-charts/PieChart';
import { RadarChart } from '@mui/x-charts/RadarChart';
import { ScatterChart } from '@mui/x-charts/ScatterChart';
import { Toolbar, ToolbarButton } from '@mui/x-charts/Toolbar';
import { describe, it, expect } from 'vitest';

declare module '@mui/x-charts' {
  interface ChartsToolbarProps {
    items?: string[];
    disabledItems?: string[];
    ariaDisabledItems?: string[];
  }
}

type CustomToolbarProps = {
  items?: string[];
  disabledItems?: string[];
  ariaDisabledItems?: string[];
};

function CustomToolbar({ items = ['Item 1', 'Item 2', 'Item 3'] }: CustomToolbarProps) {
  return (
    <Toolbar>
      {items.map((item) => (
        <ToolbarButton key={item}>{item}</ToolbarButton>
      ))}
    </Toolbar>
  );
}

function DisableableToolbar({
  items = ['Item 1', 'Item 2', 'Item 3'],
  disabledItems = [],
  ariaDisabledItems = [],
}: CustomToolbarProps) {
  return (
    <Toolbar>
      {items.map((item) => (
        <ToolbarButton
          key={item}
          disabled={disabledItems.includes(item)}
          aria-disabled={ariaDisabledItems.includes(item) || undefined}
        >
          {item}
        </ToolbarButton>
      ))}
    </Toolbar>
  );
}

describe('Charts Toolbar', () => {
  const { render } = createRenderer();

  const baselineProps = {
    height: 300,
    xAxis: [{ data: [1, 2] }],
    series: [{ data: [2, 4] }],
  };

  describe('Accessibility', () => {
    it('should move focus to the next item when pressing ArrowRight', async () => {
      const { user } = render(
        <LineChart {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();

      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Item 2' })).toHaveFocus();

      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();
    });

    it('should move focus to the previous item when pressing ArrowLeft', async () => {
      const { user } = render(
        <LineChart {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 3' }).focus());
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Item 2' })).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();
    });

    it('should focus on the first item when pressing Home key', async () => {
      const { user } = render(
        <LineChart {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
      await user.keyboard('{Home}');
      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();
    });

    it('should focus on the last item when pressing End key', async () => {
      const { user } = render(
        <LineChart {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 3' }).focus());
      await user.keyboard('{End}');
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();
    });

    it('should wrap to first item when pressing ArrowRight on last item', async () => {
      const { user } = render(
        <LineChart {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 3' }).focus());
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();
    });

    it('should wrap to last item when pressing ArrowLeft on first item', async () => {
      const { user } = render(
        <LineChart {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();
    });

    it('should maintain focus position when an item is removed', async () => {
      const { setProps } = render(
        <LineChart {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 2' }).focus());
      await act(async () =>
        setProps({
          slotProps: {
            toolbar: { items: ['Item 1', 'Item 3'] },
          },
        }),
      );
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();
    });

    it('should maintain focus on the last item when the last item is removed', async () => {
      const { setProps } = render(
        <LineChart {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 3' }).focus());
      await act(async () =>
        setProps({
          slotProps: {
            toolbar: { items: ['Item 1', 'Item 2'] },
          },
        }),
      );
      expect(screen.getByRole('button', { name: 'Item 2' })).toHaveFocus();
    });

    it('should preserve arrow key navigation after item removal', async () => {
      const { user, setProps } = render(
        <LineChart {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
      await act(async () =>
        setProps({
          slotProps: {
            toolbar: { items: ['Item 1', 'Item 3'] },
          },
        }),
      );
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('button', { name: 'Item 3' })).toHaveFocus();

      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();
    });
  });

  // https://github.com/mui/mui-x/issues/23035
  describe('Focus management', () => {
    it('should not move focus when an item becomes disabled and focus is outside the toolbar', async () => {
      const { setProps } = render(
        <LineChart {...baselineProps} slots={{ toolbar: DisableableToolbar }} showToolbar />,
      );

      expect(document.body).toHaveFocus();

      await act(async () =>
        setProps({
          slotProps: {
            toolbar: { disabledItems: ['Item 1'] },
          },
        }),
      );

      expect(document.body).toHaveFocus();
      // The disabled item was the tab stop, so only the tab stop moves
      expect(screen.getByRole('button', { name: 'Item 2' })).to.have.attribute('tabindex', '0');
    });

    it('should not move focus or the tab stop when a non-tab-stop item becomes disabled', async () => {
      const { setProps } = render(
        <LineChart {...baselineProps} slots={{ toolbar: DisableableToolbar }} showToolbar />,
      );

      await act(async () =>
        setProps({
          slotProps: {
            toolbar: { disabledItems: ['Item 2'] },
          },
        }),
      );

      expect(document.body).toHaveFocus();
      expect(screen.getByRole('button', { name: 'Item 1' })).to.have.attribute('tabindex', '0');
    });

    it('should move focus to the next enabled item when the focused item becomes disabled', async () => {
      const { setProps } = render(
        <LineChart {...baselineProps} slots={{ toolbar: DisableableToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
      await act(async () =>
        setProps({
          slotProps: {
            toolbar: { disabledItems: ['Item 1'] },
          },
        }),
      );

      expect(screen.getByRole('button', { name: 'Item 2' })).toHaveFocus();
    });

    it('should keep focus on the focused item when it becomes aria-disabled', async () => {
      const { setProps } = render(
        <LineChart {...baselineProps} slots={{ toolbar: DisableableToolbar }} showToolbar />,
      );

      await act(async () => screen.getByRole('button', { name: 'Item 1' }).focus());
      await act(async () =>
        setProps({
          slotProps: {
            toolbar: { ariaDisabledItems: ['Item 1'] },
          },
        }),
      );

      expect(screen.getByRole('button', { name: 'Item 1' })).toHaveFocus();
      expect(screen.getByRole('button', { name: 'Item 2' })).to.have.attribute('tabindex', '0');
    });

    it('should not move focus when an item is removed and focus is outside the toolbar', async () => {
      const { setProps } = render(
        <LineChart {...baselineProps} slots={{ toolbar: CustomToolbar }} showToolbar />,
      );

      expect(document.body).toHaveFocus();

      await act(async () =>
        setProps({
          slotProps: {
            toolbar: { items: ['Item 2', 'Item 3'] },
          },
        }),
      );

      expect(document.body).toHaveFocus();
      expect(screen.getByRole('button', { name: 'Item 3' })).to.have.attribute('tabindex', '0');
    });
  });
});

describe('Charts Toolbar - slotProps from the chart', () => {
  const { render } = createRenderer();

  function CustomToolbar() {
    return (
      <Toolbar>
        <ToolbarButton>A</ToolbarButton>
      </Toolbar>
    );
  }

  const toolbarProps = {
    width: 300,
    height: 200,
    showToolbar: true,
    slots: { toolbar: CustomToolbar },
    slotProps: { baseIconButton: { 'data-from-chart': '' } },
  } as const;

  const charts: Record<string, React.JSX.Element> = {
    BarChart: (
      <BarChart
        {...toolbarProps}
        series={[{ data: [1, 2] }]}
        xAxis={[{ scaleType: 'band', data: ['A', 'B'] }]}
      />
    ),
    LineChart: (
      <LineChart {...toolbarProps} series={[{ data: [1, 2] }]} xAxis={[{ data: [1, 2] }]} />
    ),
    ScatterChart: <ScatterChart {...toolbarProps} series={[{ data: [{ x: 1, y: 1 }] }]} />,
    PieChart: <PieChart {...toolbarProps} series={[{ data: [{ id: 0, value: 1 }] }]} />,
    RadarChart: (
      <RadarChart
        {...toolbarProps}
        radar={{ max: 4, metrics: ['a', 'b', 'c'] }}
        series={[{ data: [1, 3, 2] }]}
      />
    ),
  };

  Object.entries(charts).forEach(([name, chart]) => {
    it(`should pass slotProps from ${name} to a custom toolbar`, () => {
      render(chart);

      expect(screen.getByRole('button', { name: 'A' })).to.have.attribute('data-from-chart');
    });
  });
});
