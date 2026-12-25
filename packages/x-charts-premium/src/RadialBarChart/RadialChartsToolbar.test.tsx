import type * as React from 'react';
import { createRenderer, screen } from '@mui/internal-test-utils';
import { Toolbar, ToolbarButton } from '@mui/x-charts/Toolbar';
import { RadialBarChart } from '@mui/x-charts-premium/RadialBarChart';
import { RadialLineChart } from '@mui/x-charts-premium/RadialLineChart';
import { describe, it, expect } from 'vitest';

describe('Radial charts toolbar - slotProps from the chart', () => {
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
    RadialBarChart: <RadialBarChart {...toolbarProps} series={[{ data: [1, 3, 2] }]} />,
    RadialLineChart: <RadialLineChart {...toolbarProps} series={[{ data: [1, 3, 2] }]} />,
  };

  Object.entries(charts).forEach(([name, chart]) => {
    it(`should pass slotProps from ${name} to a custom toolbar`, () => {
      render(chart);

      expect(screen.getByRole('button', { name: 'A' })).to.have.attribute('data-from-chart');
    });
  });
});
