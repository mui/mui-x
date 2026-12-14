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

const enhancedTheme = (components = {}, options = {}) =>
  enhanceMaterial(createTheme({ components, ...options }));

describe('enhanceDensity', () => {
  it('throws when the theme carries no density scale', () => {
    expect(() => enhanceDensity(createTheme())).toThrow(/unstable_densityScale/);
  });

  it('emits the indentation from the scale as defaultProps', () => {
    const theme = enhanceDensity(enhancedTheme());
    expect(theme.components.MuiRichTreeView?.defaultProps).toEqual({ itemChildrenIndentation: 12 });
    expect(theme.components.MuiSimpleTreeView?.defaultProps).toEqual({
      itemChildrenIndentation: 12,
    });
  });

  it('sizes the item loading icon like a small icon, through defaultProps', () => {
    const theme = enhanceDensity(enhancedTheme());
    expect(theme.components.MuiTreeItem?.defaultProps).toEqual({
      slotProps: { loadingIcon: { size: 'calc(16px - 4px)' } },
    });
  });

  it('puts the item row on the touch target, keeping the item height and indentation', () => {
    const theme = enhanceDensity(enhancedTheme({}, { cssVariables: true }));
    expect(theme.components.MuiTreeItem?.styleOverrides?.content).toEqual({
      minHeight: 'var(--TreeView-itemHeight, var(--mui-touchTarget, 32px))',
      paddingBlock: 0,
      paddingRight: 'var(--mui-spacing-xSmall, 8px)',
      paddingLeft:
        'calc(var(--mui-spacing-xSmall, 8px) + var(--TreeView-itemChildrenIndentation) * var(--TreeView-itemDepth, 0))',
      gap: 'var(--mui-spacing-xSmall, 8px)',
    });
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
  it('sizes the icon, checkbox and label of an item, and the loader row', () => {
    const components = enhanceDensity(enhancedTheme()).components as Record<
      string,
      { styleOverrides?: Record<string, unknown> }
    >;
    const target = { width: 'max(100%, 24px)', height: 'max(100%, 24px)' };
    const centered = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
    expect(components.MuiTreeItem.styleOverrides?.iconContainer).toEqual({
      width: '16px',
      '& svg': { fontSize: '16px' },
      '&::before': { content: '""', position: 'absolute', ...target, ...centered },
    });
    expect(components.MuiTreeItem.styleOverrides?.checkbox).toEqual({
      width: '16px',
      height: '16px',
      '& input': { ...target, ...centered },
    });
    expect(components.MuiTreeItem.styleOverrides?.label).toEqual({
      variants: [{ props: { editable: true }, style: { paddingLeft: 'calc(4px / 2)' } }],
    });
    expect(components.MuiTreeItem.styleOverrides?.labelInput).toEqual({
      paddingInline: 'calc(4px / 2)',
    });
    expect(components.MuiTreeItemLoader.styleOverrides?.root).toEqual({
      minHeight: 'var(--TreeView-itemHeight, 32px)',
      paddingBlock: 0,
      paddingRight: '8px',
      paddingLeft:
        'calc(8px + var(--TreeView-itemChildrenIndentation) * var(--TreeView-itemDepth, 0))',
      gap: '8px',
      '& .MuiTreeItemLoader-iconContainer': { width: '16px' },
    });
  });

  describe.skipIf(isJSDOM)('rendered', () => {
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
});
