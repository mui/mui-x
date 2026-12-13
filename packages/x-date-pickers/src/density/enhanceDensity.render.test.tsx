import * as React from 'react';
import dayjs from 'dayjs';
import { createRenderer } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';
import { enhanceDensity } from './enhanceDensity';

describe.skipIf(isJSDOM)('enhanceDensity rendered', () => {
  const { render } = createRenderer();

  const headerPadding = (components = {}) => {
    render(
      <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme({ components })))}>
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <DateCalendar referenceDate={dayjs('2026-04-17')} />
        </LocalizationProvider>
      </ThemeProvider>,
    );
    return getComputedStyle(document.querySelector('.MuiPickersCalendarHeader-root')!).paddingLeft;
  };

  it('applies the calendar header inset from the scale', () => {
    expect(headerPadding()).to.equal('24px');
  });

  it("lets the theme's own override win", () => {
    expect(
      headerPadding({
        MuiPickersCalendarHeader: { styleOverrides: { root: { paddingLeft: 40 } } },
      }),
    ).to.equal('40px');
  });
});
