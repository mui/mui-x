import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import type { DensityScaleOverrides } from '@mui/material/styles';
import type { RichTreeViewProps } from '@mui/x-tree-view/RichTreeView';
import { RichTreeView } from '@mui/x-tree-view/RichTreeView';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { enhanceDensity } from './enhanceDensity';

const enhancedTheme = (components = {}, scale?: DensityScaleOverrides) =>
  enhanceMaterial(createTheme({ components }), scale);

describe('enhanceDensity', () => {
  it('throws when the theme carries no density scale', () => {
    expect(() => enhanceDensity(createTheme())).toThrow(/unstable_densityScale/);
  });

  it('emits the indentation from the scale as defaultProps', () => {
    const theme = enhanceDensity(enhancedTheme({}, { spacing: { small: 20 } }));
    expect([
      theme.components.MuiRichTreeView?.defaultProps,
      theme.components.MuiSimpleTreeView?.defaultProps,
    ]).toEqual([{ itemChildrenIndentation: 20 }, { itemChildrenIndentation: 20 }]);
  });

  it("lets the theme's own defaultProps win", () => {
    const theme = enhanceDensity(
      enhancedTheme({ MuiRichTreeView: { defaultProps: { itemChildrenIndentation: '2rem' } } }),
    );
    expect(theme.components.MuiRichTreeView?.defaultProps).toEqual({
      itemChildrenIndentation: '2rem',
    });
  });

  it('does not mutate the input theme', () => {
    const input = enhancedTheme();
    const before = JSON.stringify(input.components);
    const output = enhanceDensity(input);
    expect(output).not.toBe(input);
    expect(JSON.stringify(input.components)).toBe(before);
  });

  describe.skipIf(isJSDOM)('rendered', () => {
    const { render } = createRenderer();

    const itemContentOf = ({
      components,
      scale,
      ...props
    }: Partial<RichTreeViewProps<any, any>> & {
      components?: object;
      scale?: DensityScaleOverrides;
    }) => {
      render(
        <ThemeProvider theme={enhanceDensity(enhancedTheme(components, scale))}>
          <RichTreeView items={[{ id: 'a', label: 'A' }]} {...props} />
        </ThemeProvider>,
      );
      return document.querySelector<HTMLElement>('.MuiTreeItem-content')!;
    };

    it('puts the item row on the touch target', () => {
      const content = itemContentOf({ scale: { touchTarget: 44 } });
      expect(content.getBoundingClientRect().height).to.equal(44);
    });

    it('keeps the row height set through the itemHeight prop', () => {
      const content = itemContentOf({ itemHeight: 20 });
      expect(content.getBoundingClientRect().height).to.equal(20);
    });

    it('applies the item inset from the scale', () => {
      const content = itemContentOf({ scale: { spacing: { xSmall: 10 } } });
      expect(getComputedStyle(content).paddingRight).to.equal('10px');
    });

    it("lets the theme's own override win", () => {
      const content = itemContentOf({
        components: { MuiTreeItem: { styleOverrides: { content: { paddingRight: 30 } } } },
      });
      expect(getComputedStyle(content).paddingRight).to.equal('30px');
    });
  });
});
