import * as React from 'react';
import dayjs from 'dayjs';
import { act, createRenderer, fireEvent } from '@mui/internal-test-utils';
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

    it.each([
      ['month', '.MuiMonthCalendar-button'],
      ['year', '.MuiYearCalendar-button'],
    ] as const)("keeps the theme's subtitle1 on the %s buttons", (view, selector) => {
      const typography = { subtitle1: { fontWeight: 700, fontFamily: 'monospace' } };
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme({ typography })))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DateCalendar defaultValue={dayjs('2020-06-15')} views={[view, 'day']} openTo={view} />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const button = getComputedStyle(document.querySelector(selector)!);
      expect(button.fontWeight).to.equal('700');
      expect(button.fontFamily).to.equal('monospace');
    });

    const highScale = {
      touchTarget: 24,
      iconSize: 12,
      spacing: { xxSmall: 2, xSmall: 4, small: 8, medium: 12, large: 16, xLarge: 24, xxLarge: 32 },
    };

    it.each([
      [
        'years at the high scale',
        { views: ['year', 'day'], openTo: 'year', yearsPerRow: 4 },
        highScale,
        '2024',
      ],
      [
        'months at the default scale',
        { views: ['month', 'day'], openTo: 'month', monthsPerRow: 4 },
        undefined,
        'Oct',
      ],
    ] as const)('moves ArrowDown to the button directly below: %s', (_, props, scale, to) => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme(), scale))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DateCalendar defaultValue={dayjs('2020-06-15')} {...props} />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const start = document.querySelector('button[aria-checked="true"]') as HTMLElement;
      act(() => start.focus());
      fireEvent.keyDown(start, { key: 'ArrowDown' });
      const next = document.activeElement as HTMLElement;
      expect(next.textContent).to.equal(to);
      const center = (el: HTMLElement) => el.getBoundingClientRect().left + el.offsetWidth / 2;
      expect(center(next)).to.be.closeTo(center(start), 1);
      expect(next.getBoundingClientRect().top).to.be.greaterThan(start.getBoundingClientRect().top);
    });
  });
});
