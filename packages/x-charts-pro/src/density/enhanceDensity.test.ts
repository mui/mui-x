import { describe, it, expect } from 'vitest';
import { createTheme, unstable_enhanceDensity as enhanceMaterial } from '@mui/material/styles';
import { unstable_enhanceDensity as enhanceCommunityDensity } from '@mui/x-charts/density';
import { enhanceDensity } from './enhanceDensity';

describe('enhanceDensity', () => {
  it('runs the community enhancer', () => {
    const input = enhanceMaterial(createTheme());
    expect(enhanceDensity(input).components.MuiChartsLegend).toEqual(
      enhanceCommunityDensity(input).components.MuiChartsLegend,
    );
  });
});
