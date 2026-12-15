import { describe, it, expect } from 'vitest';
import { createTheme, unstable_enhanceDensity as enhanceMaterial } from '@mui/material/styles';
import { unstable_enhanceDensity as enhanceCommunityDensity } from '@mui/x-date-pickers/density';
import { enhanceDensity } from './enhanceDensity';

describe('enhanceDensity', () => {
  it('applies the community enhancer underneath', () => {
    const input = enhanceMaterial(createTheme());
    expect(enhanceDensity(input).components.MuiPickerDay).toEqual(
      enhanceCommunityDensity(input).components.MuiPickerDay,
    );
  });
});
