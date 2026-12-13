import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import { RichTreeView } from '@mui/x-tree-view/RichTreeView';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { enhanceDensity } from './enhanceDensity';

describe.skipIf(isJSDOM)('enhanceDensity rendered', () => {
  const { render } = createRenderer();

  const contentPadding = (components = {}) => {
    render(
      <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme({ components })))}>
        <RichTreeView items={[{ id: 'a', label: 'A' }]} />
      </ThemeProvider>,
    );
    return getComputedStyle(document.querySelector('.MuiTreeItem-content')!).paddingRight;
  };

  it('applies the item inset from the scale', () => {
    expect(contentPadding()).to.equal('8px');
  });

  it("lets the theme's own override win", () => {
    expect(
      contentPadding({ MuiTreeItem: { styleOverrides: { content: { paddingRight: 30 } } } }),
    ).to.equal('30px');
  });
});
