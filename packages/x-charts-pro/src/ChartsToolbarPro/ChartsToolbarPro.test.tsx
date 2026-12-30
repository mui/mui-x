import * as React from 'react';
import { createRenderer, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import type {} from '@mui/x-charts-pro/themeAugmentation';
import { describe, it, expect, vi } from 'vitest';
import { BarChartPro } from '../BarChartPro';
import { ScatterChartPro } from '../ScatterChartPro';
import { LineChartPro } from '../LineChartPro';
import { PieChartPro } from '../PieChartPro';
import { Heatmap } from '../Heatmap';
import { RadarChartPro } from '../RadarChartPro';

describe('<ChartsToolbarPro />', () => {
  const { render } = createRenderer();

  const baselineProps = {
    series: [{ data: [10, 20, 30, 40] }],
    xAxis: [{ scaleType: 'band', data: ['A', 'B', 'C', 'D'] }],
    width: 200,
    height: 130,
    showToolbar: true,
  } as const;

  describe('export menu', () => {
    it('should not use role="tooltip" on the export menu popper', async () => {
      const { user } = render(<BarChartPro {...baselineProps} />);

      await user.click(screen.getByRole('button', { name: 'Export' }));

      expect(screen.getByRole('menu')).not.to.equal(null);
      expect(screen.queryByRole('tooltip')).to.equal(null);
    });

    const scatterProps = {
      series: [{ data: [{ x: 1, y: 1 }] }],
      width: 200,
      height: 130,
      showToolbar: true,
    } as const;

    it('should accept slotProps.basePopper without open', async () => {
      const { user } = render(
        <BarChartPro
          {...baselineProps}
          slotProps={{ basePopper: { placement: 'bottom-start' } }}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Export' }));

      expect(screen.getByRole('menu')).not.to.equal(null);
    });

    it('should close the export menu on click away when slotProps.basePopper sets onClickAway', async () => {
      const onClickAway = vi.fn();
      const { user } = render(
        <div>
          <button type="button">Outside</button>
          <BarChartPro {...baselineProps} slotProps={{ basePopper: { onClickAway } }} />
        </div>,
      );

      await user.click(screen.getByRole('button', { name: 'Export' }));
      fireEvent.mouseDown(screen.getByRole('button', { name: 'Outside' }));

      expect(onClickAway).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.queryByRole('menu')).to.equal(null));
    });

    it('should close the export menu on Escape when slotProps.baseMenuList sets onKeyDown', async () => {
      const onKeyDown = vi.fn((event: React.KeyboardEvent) => event.stopPropagation());
      const { user } = render(
        <BarChartPro {...baselineProps} slotProps={{ baseMenuList: { onKeyDown } }} />,
      );

      await user.click(screen.getByRole('button', { name: 'Export' }));
      await user.keyboard('{Escape}');

      expect(onKeyDown).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.queryByRole('menu')).to.equal(null));
    });

    it('should open the export menu of ScatterChartPro when slotProps.basePopper sets open', async () => {
      const { user } = render(
        <ScatterChartPro
          {...scatterProps}
          slotProps={{ basePopper: { placement: 'bottom-start', open: false } }}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Export' }));

      expect(screen.getByRole('menu')).not.to.equal(null);
    });
  });

  describe('slots', () => {
    it('should keep the default slot of ScatterChartPro when a slot is undefined', () => {
      render(
        <ScatterChartPro
          series={[{ data: [{ x: 1, y: 1 }] }]}
          width={200}
          height={130}
          showToolbar
          slots={{ baseTooltip: undefined }}
        />,
      );

      expect(screen.getByRole('button', { name: 'Export' })).not.to.equal(null);
    });
  });

  describe('baseIcon', () => {
    const zoomProps = {
      series: [
        {
          data: [
            { x: 1, y: 1 },
            { x: 2, y: 2 },
          ],
        },
      ],
      xAxis: [{ zoom: true }],
      width: 200,
      height: 130,
      showToolbar: true,
    } as const;

    function getToolbarIcon(name: string) {
      return screen.getByLabelText(name).querySelector('svg')!;
    }

    it('should render the toolbar icons unchanged when baseIcon is not set', () => {
      render(<ScatterChartPro {...zoomProps} />);

      expect(getToolbarIcon('Zoom in')).to.have.class('MuiSvgIcon-fontSizeSmall');
      expect(getToolbarIcon('Zoom out')).to.have.class('MuiSvgIcon-fontSizeSmall');
      expect(getToolbarIcon('Export')).to.have.class('MuiSvgIcon-fontSizeSmall');
    });

    it('should apply slotProps.baseIcon to the toolbar icons', () => {
      render(<ScatterChartPro {...zoomProps} slotProps={{ baseIcon: { fontSize: 'medium' } }} />);

      expect(getToolbarIcon('Zoom in')).to.have.class('MuiSvgIcon-fontSizeMedium');
      expect(getToolbarIcon('Zoom out')).to.have.class('MuiSvgIcon-fontSizeMedium');
      expect(getToolbarIcon('Export')).to.have.class('MuiSvgIcon-fontSizeMedium');
    });

    it('should let the slot props of a specific icon win over slotProps.baseIcon', () => {
      render(
        <ScatterChartPro
          {...zoomProps}
          slotProps={{ baseIcon: { fontSize: 'medium' }, zoomInIcon: { fontSize: 'large' } }}
        />,
      );

      expect(getToolbarIcon('Zoom in')).to.have.class('MuiSvgIcon-fontSizeLarge');
      expect(getToolbarIcon('Zoom out')).to.have.class('MuiSvgIcon-fontSizeMedium');
    });

    it('should apply slotProps.exportIcon over slotProps.baseIcon', () => {
      render(
        <ScatterChartPro
          {...zoomProps}
          slotProps={{ baseIcon: { fontSize: 'medium' }, exportIcon: { fontSize: 'large' } }}
        />,
      );

      expect(getToolbarIcon('Export')).to.have.class('MuiSvgIcon-fontSizeLarge');
    });

    it('should join the className of slotProps.baseIcon and of a specific icon', () => {
      render(
        <ScatterChartPro
          {...zoomProps}
          slotProps={{
            baseIcon: { className: 'base-icon' },
            zoomInIcon: { className: 'zoom-in-icon' },
            exportIcon: { className: 'export-icon' },
          }}
        />,
      );

      expect(getToolbarIcon('Zoom in')).to.have.class('base-icon');
      expect(getToolbarIcon('Zoom in')).to.have.class('zoom-in-icon');
      expect(getToolbarIcon('Zoom out')).to.have.class('base-icon');
      expect(getToolbarIcon('Export')).to.have.class('base-icon');
      expect(getToolbarIcon('Export')).to.have.class('export-icon');
    });

    it('should keep the MuiSvgIcon className from the theme when no icon class is set', () => {
      const theme = createTheme({
        components: { MuiSvgIcon: { defaultProps: { className: 'theme-icon' } } },
      });
      render(
        <ThemeProvider theme={theme}>
          <ScatterChartPro {...zoomProps} />
        </ThemeProvider>,
      );

      expect(getToolbarIcon('Zoom in')).to.have.class('theme-icon');
      expect(getToolbarIcon('Zoom out')).to.have.class('theme-icon');
      expect(getToolbarIcon('Export')).to.have.class('theme-icon');
    });

    it('should merge the style of slotProps.baseIcon and of a specific icon', () => {
      render(
        <ScatterChartPro
          {...zoomProps}
          slotProps={{
            baseIcon: { style: { color: 'red', opacity: 0.5 } },
            exportIcon: { style: { color: 'blue' } },
          }}
        />,
      );

      expect(getToolbarIcon('Export').style.color).to.equal('blue');
      expect(getToolbarIcon('Export').style.opacity).to.equal('0.5');
      expect(getToolbarIcon('Zoom in').style.color).to.equal('red');
    });

    it('should apply slotProps.baseIcon from the theme', () => {
      const theme = createTheme({
        components: {
          MuiScatterChartPro: { defaultProps: { slotProps: { baseIcon: { fontSize: 'medium' } } } },
        },
      });
      render(
        <ThemeProvider theme={theme}>
          <ScatterChartPro {...zoomProps} />
        </ThemeProvider>,
      );

      expect(getToolbarIcon('Zoom in')).to.have.class('MuiSvgIcon-fontSizeMedium');
    });

    it('should render the default icons with slots.baseIcon', () => {
      function CustomIcon(props: { children?: React.ReactNode; fontSize?: string }) {
        return (
          <svg data-testid="custom-base-icon" data-font-size={props.fontSize}>
            {props.children}
          </svg>
        );
      }
      render(<ScatterChartPro {...zoomProps} slots={{ baseIcon: CustomIcon }} />);

      const zoomInIcon = getToolbarIcon('Zoom in');
      expect(zoomInIcon).to.have.attribute('data-testid', 'custom-base-icon');
      expect(zoomInIcon).to.have.attribute('data-font-size', 'small');
      expect(zoomInIcon.querySelector('path')).not.to.equal(null);
    });
  });
});

describe('<ChartsToolbarPro /> - slotProps from the chart', () => {
  const { render } = createRenderer();

  const toolbarProps = {
    width: 300,
    height: 200,
    showToolbar: true,
    slotProps: { baseIcon: { fontSize: 'medium' } },
  } as const;

  const charts: Record<string, React.JSX.Element> = {
    BarChartPro: (
      <BarChartPro
        {...toolbarProps}
        series={[{ data: [1, 2] }]}
        xAxis={[{ scaleType: 'band', data: ['A', 'B'] }]}
      />
    ),
    LineChartPro: (
      <LineChartPro {...toolbarProps} series={[{ data: [1, 2] }]} xAxis={[{ data: [1, 2] }]} />
    ),
    PieChartPro: <PieChartPro {...toolbarProps} series={[{ data: [{ id: 0, value: 1 }] }]} />,
    Heatmap: (
      <Heatmap
        {...toolbarProps}
        series={[{ data: [[0, 0, 1]] }]}
        xAxis={[{ data: [1] }]}
        yAxis={[{ data: [1] }]}
      />
    ),
    RadarChartPro: (
      <RadarChartPro
        {...toolbarProps}
        radar={{ max: 4, metrics: ['a', 'b', 'c'] }}
        series={[{ data: [1, 3, 2] }]}
      />
    ),
  };

  it('should apply slotProps.baseIcon from the MuiChartsDataProvider theme to every chart', () => {
    const theme = createTheme({
      components: {
        MuiChartsDataProvider: {
          defaultProps: { slotProps: { baseIcon: { fontSize: 'medium' } } },
        },
      },
    });
    render(
      <ThemeProvider theme={theme}>
        <BarChartPro
          width={300}
          height={200}
          showToolbar
          series={[{ data: [1, 2] }]}
          xAxis={[{ scaleType: 'band', data: ['A', 'B'] }]}
        />
        <ScatterChartPro
          width={300}
          height={200}
          showToolbar
          series={[{ data: [{ x: 1, y: 1 }] }]}
          slotProps={{ exportIcon: { className: 'export-icon' } }}
        />
        <RadarChartPro
          width={300}
          height={200}
          showToolbar
          radar={{ max: 4, metrics: ['a', 'b', 'c'] }}
          series={[{ data: [1, 3, 2] }]}
        />
      </ThemeProvider>,
    );

    const [barExport, scatterExport, radarExport] = screen
      .getAllByLabelText('Export')
      .map((button) => button.querySelector('svg'));
    expect(barExport).to.have.class('MuiSvgIcon-fontSizeMedium');
    expect(scatterExport).to.have.class('MuiSvgIcon-fontSizeMedium');
    expect(scatterExport).to.have.class('export-icon');
    expect(radarExport).to.have.class('MuiSvgIcon-fontSizeMedium');
  });

  Object.entries(charts).forEach(([name, chart]) => {
    it(`should pass slotProps.baseIcon from ${name} to the toolbar icons`, () => {
      render(chart);

      expect(screen.getByLabelText('Export').querySelector('svg')).to.have.class(
        'MuiSvgIcon-fontSizeMedium',
      );
    });
  });
});
