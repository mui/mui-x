import { describe, it, expect } from 'vitest';
import { createTheme, unstable_enhanceDensity as enhanceMaterial } from '@mui/material/styles';
import { enhanceDensity } from './enhanceDensity';

const enhancedTheme = (components = {}, options = {}) =>
  enhanceMaterial(createTheme({ components, ...options }));

describe('enhanceDensity', () => {
  it('applies the community enhancer underneath', () => {
    const input = enhancedTheme();
    const theme = enhanceDensity(input);
    expect(theme).not.toBe(input);
    expect(theme.components.MuiPickerDay?.styleOverrides?.root).toEqual({
      '--PickerDay-size': '32px',
      '--PickerDay-horizontalMargin': 'calc(4px / 2)',
    });
  });

  it('sizes the range day like the community day', () => {
    const theme = enhanceDensity(enhancedTheme());
    expect(theme.components.MuiDateRangePickerDay?.styleOverrides?.root).toEqual({
      '--PickerDay-size': '32px',
      '--PickerDay-horizontalMargin': 'calc(4px / 2)',
    });
  });

  it('nests the internal month header and day calendar under the month column', () => {
    const theme = enhanceDensity(enhancedTheme());
    expect(theme.components.MuiDateRangeCalendar?.styleOverrides?.monthContainer).toEqual({
      '--DateCalendar-dayGridInset': 'calc((100% - calc(32px + 4px) * 7) / 2 + calc(4px / 2))',
      '& .MuiDayCalendar-root': { minHeight: 'calc(calc(32px + 4px) * 6)' },
      '& .MuiDayCalendar-slideTransition': { minHeight: 'calc(calc(32px + 4px) * 6)' },
      '& > .MuiPickersArrowSwitcher-root': {
        paddingBlock: '12px 4px',
        paddingInline: 'var(--DateCalendar-dayGridInset)',
      },
    });
    const [rangeLayout] = theme.components.MuiPickersLayout?.styleOverrides?.root as any[];
    expect(rangeLayout).toEqual({
      '&:has(.MuiDateRangeCalendar-root)': {
        '& .MuiMultiSectionDigitalClock-root, & .MuiMultiSectionDigitalClockSection-root, & .MuiDigitalClock-root':
          { maxHeight: 'max(360px, calc(12px + 32px + 4px + calc(32px + 4px) * 7))' },
      },
    });
  });

  it('pads the time range toolbar by the scale', () => {
    const { components } = enhanceDensity(enhancedTheme());
    expect(components.MuiTimeRangePickerToolbar?.styleOverrides?.root).toEqual({
      paddingTop: '12px',
      paddingBottom: '8px',
      '& .MuiPickersToolbar-title': { paddingLeft: '12px' },
    });
  });

  it('spaces the multi-input range fields by the medium step, a theme spacing winning', () => {
    const theme = enhanceDensity(
      enhanceMaterial(
        createTheme({
          components: { MuiMultiInputTimeRangeField: { defaultProps: { spacing: 1 } } },
        }),
      ),
    );
    expect(theme.components.MuiMultiInputDateRangeField?.defaultProps).toEqual({ spacing: '16px' });
    expect(theme.components.MuiMultiInputDateTimeRangeField?.defaultProps).toEqual({
      spacing: '16px',
    });
    expect(theme.components.MuiMultiInputTimeRangeField?.defaultProps).toEqual({ spacing: 1 });
  });
  it('puts the range tab strips on the touch target', () => {
    const components = enhanceDensity(enhancedTheme()).components as Record<
      string,
      { styleOverrides?: Record<string, unknown> }
    >;
    expect(components.MuiDateTimeRangePickerTabs.styleOverrides).toEqual({
      root: { minHeight: 'calc(32px + 12px)' },
      filler: { width: '32px' },
    });
    expect(components.MuiTimeRangePickerTabs.styleOverrides).toEqual({
      tab: { minHeight: '32px', gap: '8px' },
    });
  });
});
