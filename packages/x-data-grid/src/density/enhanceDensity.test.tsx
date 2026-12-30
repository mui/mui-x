import * as React from 'react';
import { createRenderer, screen } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import type { ThemeOptions } from '@mui/material/styles';
import { DataGrid, GridPanelContent, GridPreferencePanelsValue } from '@mui/x-data-grid';
import type { DataGridProps } from '@mui/x-data-grid';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { enhanceDensity } from './enhanceDensity';

const enhancedTheme = (components = {}) => enhanceMaterial(createTheme({ components }));

describe('enhanceDensity', () => {
  it('throws when the theme carries no density scale', () => {
    expect(() => enhanceDensity(createTheme())).toThrow(/unstable_densityScale/);
  });

  it("keeps the theme's own overrides as the last layer", () => {
    const own = { '& .MuiDataGrid-cell': { paddingInline: 32 } };
    const theme = enhanceDensity(enhancedTheme({ MuiDataGrid: { styleOverrides: { root: own } } }));
    const root = theme.components.MuiDataGrid?.styleOverrides?.root as unknown[];
    expect(root).toHaveLength(2);
    expect(root[1]).toEqual(own);
  });

  it("keeps the theme's own defaultProps, adding only the keys it leaves out", () => {
    const theme = enhanceDensity(
      enhancedTheme({
        MuiDataGrid: { defaultProps: { rowHeight: 30, checkboxColDef: { width: 60 } } },
      }),
    );
    const defaultProps = theme.components.MuiDataGrid?.defaultProps as {
      rowHeight: number;
      checkboxColDef: { width: number; minWidth: number };
    };
    expect(defaultProps.rowHeight).toBe(30);
    expect(defaultProps.checkboxColDef.width).toBe(60);
    expect(defaultProps.checkboxColDef.minWidth).toBe(40);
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

    const cellPadding = (components = {}) => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme({ components })))}>
          <div style={{ width: 300, height: 300 }}>
            <DataGrid columns={[{ field: 'name' }]} rows={[{ id: 1, name: 'a' }]} />
          </div>
        </ThemeProvider>,
      );
      const cell = document.querySelector('.MuiDataGrid-cell[data-field="name"]')!;
      return getComputedStyle(cell).paddingLeft;
    };

    it('sizes the rows, column headers and checkbox column from touchTarget + 2 * xxSmall', () => {
      render(
        <ThemeProvider
          theme={enhanceDensity(
            enhanceMaterial(createTheme(), { touchTarget: 44, spacing: { xxSmall: 8 } }),
          )}
        >
          <div style={{ width: 300, height: 300 }}>
            <DataGrid
              columns={[{ field: 'name' }]}
              rows={[{ id: 1, name: 'a' }]}
              checkboxSelection
            />
          </div>
        </ThemeProvider>,
      );
      const height = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect().height;
      expect(height('.MuiDataGrid-row')).to.equal(60);
      expect(height('.MuiDataGrid-columnHeader[data-field="name"]')).to.equal(60);
      expect(
        document
          .querySelector('.MuiDataGrid-columnHeader[data-field="__check__"]')!
          .getBoundingClientRect().width,
      ).to.equal(60);
    });

    it('applies the cell inset from the scale', () => {
      expect(cellPadding()).to.equal('8px');
    });

    it("lets the theme's own slot override win", () => {
      expect(
        cellPadding({ MuiDataGrid: { styleOverrides: { cell: { paddingInline: 24 } } } }),
      ).to.equal('24px');
    });

    async function filterPanel(
      components: ThemeOptions['components'] = {},
      slots: DataGridProps['slots'] = {},
    ) {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme({ components })))}>
          <div style={{ width: 600, height: 400 }}>
            <DataGrid
              columns={[{ field: 'name' }]}
              rows={[{ id: 1, name: 'a' }]}
              slots={slots}
              initialState={{
                preferencePanel: {
                  open: true,
                  openedPanelValue: GridPreferencePanelsValue.filters,
                },
              }}
            />
          </div>
        </ThemeProvider>,
      );
      const content = getComputedStyle(
        (await screen.findByRole('dialog')).querySelector('.MuiDataGrid-panelContent')!,
      );
      const paper = getComputedStyle(document.querySelector('.MuiDataGrid-paper')!);
      return { content, paper };
    }

    it('puts the density inset on the filter content and keeps the panel paper unpadded', async () => {
      const { content, paper } = await filterPanel();
      expect(content.padding).to.equal('24px 12px 16px 8px');
      expect(paper.padding).to.equal('0px');
    });

    it('puts the density inset on filter content rendered without the panel wrapper', async () => {
      function ContentOnlyFilterPanel() {
        return <GridPanelContent>Filters</GridPanelContent>;
      }
      const { content } = await filterPanel({}, { filterPanel: ContentOnlyFilterPanel });
      expect(content.padding).to.equal('24px 12px 16px 8px');
      expect(content.rowGap).to.equal('24px');
    });

    it("lets the theme's own panelContent override win on the filter content and the panel paper", async () => {
      const { content, paper } = await filterPanel({
        MuiDataGrid: { styleOverrides: { panelContent: { padding: 8, gap: 4 } } },
      });
      expect(content.padding).to.equal('8px');
      expect(content.rowGap).to.equal('4px');
      expect(paper.padding).to.equal('8px');
      expect(paper.rowGap).to.equal('4px');
    });

    it('lets a theme override nested under root win', () => {
      expect(
        cellPadding({
          MuiDataGrid: {
            styleOverrides: { root: { '& .MuiDataGrid-cell': { paddingInline: 32 } } },
          },
        }),
      ).to.equal('32px');
    });
  });
});
