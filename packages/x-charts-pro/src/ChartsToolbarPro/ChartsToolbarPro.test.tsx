import { createRenderer, screen, within } from '@mui/internal-test-utils';
import { describe, it, expect } from 'vitest';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { iconButtonClasses } from '@mui/material/IconButton';
import { svgIconClasses } from '@mui/material/SvgIcon';
import { BarChartPro } from '../BarChartPro';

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
  });

  describe('icon size', () => {
    const zoomProps = {
      ...baselineProps,
      xAxis: [{ scaleType: 'band', data: ['A', 'B', 'C', 'D'], zoom: true }],
    } as const;
    const getToolbarButtons = () => within(screen.getByRole('toolbar')).getAllByRole('button');

    it('should render small buttons and icons by default', () => {
      render(<BarChartPro {...zoomProps} />);

      const buttons = getToolbarButtons();
      expect(buttons).to.have.length(3);
      buttons.forEach((button) => {
        expect(button).to.have.class(iconButtonClasses.sizeSmall);
        expect(button.querySelector('svg')).to.have.class(svgIconClasses.fontSizeSmall);
      });
    });

    it('should size the buttons and icons from the theme', () => {
      const theme = createTheme({
        components: {
          MuiChartsDataProvider: {
            defaultProps: { slotProps: { baseIconButton: { size: 'medium' } } },
          },
        },
      });

      render(
        <ThemeProvider theme={theme}>
          <BarChartPro {...zoomProps} />
        </ThemeProvider>,
      );

      const buttons = getToolbarButtons();
      expect(buttons).to.have.length(3);
      buttons.forEach((button) => {
        expect(button).to.have.class(iconButtonClasses.sizeMedium);
        expect(button.querySelector('svg')).to.have.class(svgIconClasses.fontSizeMedium);
      });
    });
  });
});
