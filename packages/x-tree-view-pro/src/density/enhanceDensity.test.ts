import { describe, it, expect } from 'vitest';
import { createTheme, unstable_enhanceDensity as enhanceMaterial } from '@mui/material/styles';
import { unstable_enhanceDensity as enhanceCommunityDensity } from '@mui/x-tree-view/density';
import { enhanceDensity } from './enhanceDensity';

describe('enhanceDensity', () => {
  it('sizes the virtualized rows off the touch target', () => {
    const theme = enhanceDensity(enhanceMaterial(createTheme(), { touchTarget: 44 }));
    expect(theme.components.MuiRichTreeViewPro?.defaultProps).to.have.property('itemHeight', 44);
  });

  it('runs the community enhancer', () => {
    const input = enhanceMaterial(createTheme());
    expect(enhanceDensity(input).components.MuiTreeItem).toEqual(
      enhanceCommunityDensity(input).components.MuiTreeItem,
    );
  });
});
