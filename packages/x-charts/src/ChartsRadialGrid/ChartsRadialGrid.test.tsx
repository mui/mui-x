import { createRenderer } from '@mui/internal-test-utils/createRenderer';
import {
  chartsRadialGridClasses,
  Unstable_ChartsRadialGrid as ChartsRadialGrid,
} from '@mui/x-charts/ChartsRadialGrid';
import type { ChartsRadialGridProps } from '@mui/x-charts/ChartsRadialGrid';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { Unstable_ChartsRadialDataProvider } from '../ChartsRadialDataProvider';
import type { RadiusAxis, RotationAxis } from '../models';

describe('<ChartsRadialGrid />', () => {
  const { render } = createRenderer();

  it('should apply className to root element', () => {
    const { container } = testRadialGrid(render, { radialGrid: { className: 'custom-grid' } });

    const root = container.querySelector(`.${chartsRadialGridClasses.root}.custom-grid`);
    expect(root).not.to.equal(null);
  });

  it('should not render rotation lines when rotation prop is not set', () => {
    const { getRadiusLinesCount, getRotationLinesCount } = testRadialGrid(render, {
      radialGrid: { radius: true },
    });

    expect(getRotationLinesCount()).to.equal(0);
    expect(getRadiusLinesCount()).to.be.greaterThan(0);
  });

  it('should not render radius lines when radius prop is not set', () => {
    const { getRadiusLinesCount, getRotationLinesCount } = testRadialGrid(render, {
      radialGrid: { rotation: true },
    });

    expect(getRotationLinesCount()).to.be.greaterThan(0);
    expect(getRadiusLinesCount()).to.equal(0);
  });

  it('should use the rotation axis tickNumber to control the number of rotation lines', () => {
    const { getRotationLinesCount } = testRadialGrid(render, {
      radialGrid: { rotation: true },
      rotationAxis: { tickNumber: 10 },
    });

    expect(getRotationLinesCount()).to.equal(10);
  });

  it('should use the radius axis tickNumber to control the number of radius lines', () => {
    const { getRadiusLinesCount } = testRadialGrid(render, {
      radialGrid: { radius: true },
      radiusAxis: { tickNumber: 10 },
    });

    expect(getRadiusLinesCount()).to.equal(10);
  });

  it('should render full circles with rotation scaleType set to point', () => {
    const { getRadiusLinesCount } = testRadialGrid(render, {
      radialGrid: { radius: true },
      rotationAxis: { scaleType: 'point', data: ['A', 'B', 'C', 'D', 'E'] },
    });

    expect(getRadiusLinesCount('circle')).to.equal(2);
    expect(getRadiusLinesCount('path')).to.equal(0);
  });

  it('should render paths when rotation scaleType is set to point, but have different start/end angles', () => {
    const { getRadiusLinesCount } = testRadialGrid(render, {
      radialGrid: { radius: true },
      rotationAxis: {
        scaleType: 'point',
        data: ['A', 'B', 'C', 'D', 'E'],
        startAngle: 0,
        endAngle: Math.PI,
      },
    });

    expect(getRadiusLinesCount('circle')).to.equal(0);
    expect(getRadiusLinesCount('path')).to.equal(2);
  });

  it.skipIf(isJSDOM)('should apply the line style overrides from the theme', () => {
    const theme = createTheme({
      components: {
        MuiChartsRadialGrid: {
          styleOverrides: {
            line: { strokeDashoffset: 10 },
          },
        },
      },
    });

    const { container } = render(
      <ThemeProvider theme={theme}>
        <Unstable_ChartsRadialDataProvider
          width={400}
          height={300}
          rotationAxis={[{ min: 0, max: 200 }]}
          radiusAxis={[{ min: 0, max: 100 }]}
        >
          <svg>
            <ChartsRadialGrid rotation radius />
          </svg>
        </Unstable_ChartsRadialDataProvider>
      </ThemeProvider>,
    );

    const lines = container.querySelectorAll(`.${chartsRadialGridClasses.line}`);
    expect(lines.length).to.be.greaterThan(0);
    lines.forEach((line) => {
      expect(line).toHaveComputedStyle({ strokeDashoffset: '10px' });
    });
  });
});

/**
 * Helper function to test the radial grid with different props and return useful queries.
 */
function testRadialGrid(
  render: ReturnType<typeof createRenderer>['render'],
  props: Partial<{
    radialGrid: Partial<ChartsRadialGridProps>;
    rotationAxis: Partial<RotationAxis>;
    radiusAxis: Partial<RadiusAxis>;
  }>,
) {
  const { container } = render(
    <Unstable_ChartsRadialDataProvider
      width={400}
      height={300}
      rotationAxis={[{ min: 0, max: 200, ...props.rotationAxis }]}
      radiusAxis={[{ min: 0, max: 100, ...props.radiusAxis }]}
    >
      <svg>
        <ChartsRadialGrid {...props.radialGrid} />
      </svg>
    </Unstable_ChartsRadialDataProvider>,
  );

  const getRadiusLinesCount = (elementType?: 'path' | 'circle') =>
    container.querySelectorAll(`${elementType ?? ''}.${chartsRadialGridClasses.radiusLine}`).length;
  const getRotationLinesCount = () =>
    container.querySelectorAll(`.${chartsRadialGridClasses.rotationLine}`).length;

  return { container, getRadiusLinesCount, getRotationLinesCount };
}
