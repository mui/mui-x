import * as React from 'react';
import { createRenderer } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import { DataGrid } from '@mui/x-data-grid';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { enhanceDensity } from './enhanceDensity';

describe.skipIf(isJSDOM)('enhanceDensity rendered', () => {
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

  it('applies the cell inset from the scale', () => {
    expect(cellPadding()).to.equal('8px');
  });

  it("lets the theme's own slot override win", () => {
    expect(
      cellPadding({ MuiDataGrid: { styleOverrides: { cell: { paddingInline: 24 } } } }),
    ).to.equal('24px');
  });

  it('lets a theme override nested under root win', () => {
    expect(
      cellPadding({
        MuiDataGrid: { styleOverrides: { root: { '& .MuiDataGrid-cell': { paddingInline: 32 } } } },
      }),
    ).to.equal('32px');
  });
});
