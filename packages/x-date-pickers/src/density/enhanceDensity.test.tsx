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

const enhancedTheme = (components = {}, options = {}) =>
  enhanceMaterial(createTheme({ components, ...options }));

describe('enhanceDensity', () => {
  it('throws when the theme carries no density scale', () => {
    expect(() => enhanceDensity(createTheme())).toThrow(/unstable_densityScale/);
  });

  it('mirrors the inline label offset on a right-to-left theme', () => {
    const theme = enhanceDensity(enhancedTheme({}, { direction: 'rtl' }));
    const outlined = theme.components.MuiPickersOutlinedInput?.styleOverrides?.root as any;
    expect(outlined['.MuiInputLabel-root:has(~ &)']['--_inlinePad']).toBe('calc(-1 * 12px)');
  });

  it("keeps the theme's own overrides as the last layer", () => {
    const own = { '--PickerDay-size': '40px' };
    const theme = enhanceDensity(
      enhancedTheme({ MuiPickerDay: { styleOverrides: { root: own } } }),
    );
    const root = theme.components.MuiPickerDay?.styleOverrides?.root as any[];
    expect(root[1]).toEqual(own);
  });

  it('does not mutate the input theme', () => {
    const input = enhancedTheme();
    const before = JSON.stringify(input.components);
    const output = enhanceDensity(input);
    expect(output).not.toBe(input);
    expect(JSON.stringify(input.components)).toBe(before);
  });

  it("relies only on private variables that material's enhancer reads", () => {
    const material = JSON.stringify(enhancedTheme().components);
    [
      '--_restY',
      '--_shrinkY',
      '--_inlinePad',
      '--_filledInputPadTop',
      '--_filledInputPadBottom',
    ].forEach((name) => {
      expect(material).toContain(`var(${name}`);
    });
  });

  describe.skipIf(isJSDOM)('rendered', () => {
    const { render } = createRenderer();

    const headerPadding = (components = {}) => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme({ components })))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DateCalendar referenceDate={dayjs('2026-04-17')} />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      return getComputedStyle(document.querySelector('.MuiPickersCalendarHeader-root')!)
        .paddingLeft;
    };

    it('applies the calendar header inset from the scale', () => {
      expect(headerPadding()).to.equal('36px');
    });

    it("lets the theme's own override win", () => {
      expect(
        headerPadding({
          MuiPickersCalendarHeader: { styleOverrides: { root: { paddingLeft: 40 } } },
        }),
      ).to.equal('40px');
    });
  });
});
