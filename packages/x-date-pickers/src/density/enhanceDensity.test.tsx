import * as React from 'react';
import Badge from '@mui/material/Badge';
import dayjs from 'dayjs';
import { act, createRenderer, fireEvent } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { DateField } from '@mui/x-date-pickers/DateField';
import { PickerDay } from '@mui/x-date-pickers/PickerDay';
import type { PickerDayProps } from '@mui/x-date-pickers/PickerDay';
import { DateTimeField } from '@mui/x-date-pickers/DateTimeField';
import { DayCalendarSkeleton } from '@mui/x-date-pickers/DayCalendarSkeleton';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { MultiSectionDigitalClock } from '@mui/x-date-pickers/MultiSectionDigitalClock';
import { StaticDateTimePicker } from '@mui/x-date-pickers/StaticDateTimePicker';
import { TimeField } from '@mui/x-date-pickers/TimeField';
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

    it('lines the calendar header up with the day grid', () => {
      headerPadding();
      const label = document
        .querySelector('.MuiPickersCalendarHeader-labelContainer')!
        .getBoundingClientRect();
      const next = document
        .querySelector('.MuiPickersArrowSwitcher-nextIconButton')!
        .getBoundingClientRect();
      const weekdays = Array.from(document.querySelectorAll('.MuiDayCalendar-weekDayLabel')).map(
        (weekday) => weekday.getBoundingClientRect(),
      );
      expect(label.left).to.equal(weekdays[0].left);
      expect(next.right).to.equal(weekdays[weekdays.length - 1].right);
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
    const lowScale = {
      touchTarget: 44,
      iconSize: 24,
      spacing: {
        xxSmall: 8,
        xSmall: 12,
        small: 16,
        medium: 24,
        large: 32,
        xLarge: 48,
        xxLarge: 64,
      },
    };

    it('puts the loading skeleton cells under the weekday labels', () => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme()))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DateCalendar loading renderLoading={() => <DayCalendarSkeleton />} />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const centers = (selector: string) =>
        Array.from(document.querySelectorAll(selector))
          .slice(0, 7)
          .map((element) => {
            const { left, width } = element.getBoundingClientRect();
            return left + width / 2;
          });
      expect(centers('.MuiDayCalendarSkeleton-week:nth-child(2) > *')).to.deep.equal(
        centers('.MuiDayCalendar-weekDayLabel'),
      );
    });

    it('fits a long month label in the header at a dense scale', () => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme(), highScale))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DateCalendar defaultValue={dayjs('2020-09-15')} />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const label = document.querySelector('.MuiPickersCalendarHeader-label') as HTMLElement;
      const switchView = document
        .querySelector('.MuiPickersCalendarHeader-switchViewButton')!
        .getBoundingClientRect();
      const previous = document
        .querySelector('.MuiPickersArrowSwitcher-previousIconButton')!
        .getBoundingClientRect();
      expect(label.getBoundingClientRect().height).to.be.below(
        parseFloat(getComputedStyle(label).lineHeight) * 1.5,
      );
      expect(switchView.width).to.be.greaterThan(0);
      expect(switchView.right).to.be.at.most(previous.left);
    });

    it('shrinks the days to 24px when the container is narrower than the calendar', () => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme(), lowScale))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <div style={{ width: 160 }}>
              <DateCalendar displayWeekNumber referenceDate={dayjs('2026-04-17')} />
            </div>
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const dayWidths = Array.from(
        document.querySelectorAll('.MuiDayCalendar-weekContainer button'),
      ).map((day) => day.getBoundingClientRect().width);
      expect(Math.min(...dayWidths)).to.be.closeTo(24, 0.5);
    });

    function BadgeDay(props: PickerDayProps) {
      return (
        <Badge overlap="circular" badgeContent="1">
          <PickerDay {...props} />
        </Badge>
      );
    }

    it('keeps days wrapped in a badge square', () => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme()))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DateCalendar referenceDate={dayjs('2026-04-17')} slots={{ day: BadgeDay }} />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const { width, height } = document
        .querySelector('.MuiBadge-root .MuiPickerDay-root')!
        .getBoundingClientRect();
      expect(width).to.equal(height);
    });

    it('keeps days wrapped in a badge under the weekday labels in a narrow panel', () => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme(), lowScale))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <div style={{ width: 320 }}>
              <DateCalendar
                referenceDate={dayjs('2026-04-17')}
                displayWeekNumber
                slots={{ day: BadgeDay }}
              />
            </div>
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const center = (element: Element) => {
        const { left, width } = element.getBoundingClientRect();
        return left + width / 2;
      };
      const labels = Array.from(document.querySelector('.MuiDayCalendar-header')!.children);
      const days = document
        .querySelectorAll('.MuiDayCalendar-weekContainer')[2]
        .querySelectorAll('.MuiPickerDay-root');
      days.forEach((day, index) => {
        expect(center(day)).to.be.closeTo(center(labels[index + 1]), 0.5);
      });
    });

    it('keeps customized day sizes under the weekday labels at the high scale', () => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme(), highScale))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DateCalendar
              referenceDate={dayjs('2026-04-17')}
              slotProps={{
                day: { sx: { '--PickerDay-horizontalMargin': '8px', '--PickerDay-size': '24px' } },
              }}
            />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const centers = (elements: Element[]) =>
        elements.map((element) => {
          const { left, width } = element.getBoundingClientRect();
          return Math.round(left + width / 2);
        });
      const week = document.querySelectorAll('.MuiDayCalendar-weekContainer')[2];
      expect(centers(Array.from(week.children))).to.deep.equal(
        centers(Array.from(document.querySelectorAll('.MuiDayCalendar-weekDayLabel'))),
      );
    });

    it('keeps the day square when the margin is a unitless zero', () => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme()))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <DateCalendar
              referenceDate={dayjs('2026-04-17')}
              slotProps={{ day: { sx: { '--PickerDay-horizontalMargin': 0 } } }}
            />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const day = Array.from(document.querySelectorAll('.MuiPickerDay-root')).find(
        (element) => element.textContent === '15',
      )!;
      const { width, height } = day.getBoundingClientRect();
      expect(width).to.equal(height);
    });

    it.each([
      ['default', undefined, '40px', 32],
      ['high', highScale, '32px', 24],
    ] as const)(
      'caps a day size larger than the touch target at the %s scale so the six-week month fits',
      (_, scale, size, touchTarget) => {
        const components = {
          MuiPickerDay: { styleOverrides: { root: { '--PickerDay-size': size } } },
        };
        render(
          <ThemeProvider
            theme={enhanceDensity(enhanceMaterial(createTheme({ components }), scale))}
          >
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <DateCalendar referenceDate={dayjs('2026-05-01')} />
            </LocalizationProvider>
          </ThemeProvider>,
        );
        const weeks = document.querySelectorAll('.MuiDayCalendar-weekContainer');
        const lastDay = weeks[weeks.length - 1]
          .querySelector('.MuiPickerDay-root')!
          .getBoundingClientRect();
        const calendar = document.querySelector('.MuiDateCalendar-root')!.getBoundingClientRect();
        expect(weeks.length).to.equal(6);
        expect(lastDay.bottom).to.be.at.most(calendar.bottom);
        expect([lastDay.width, lastDay.height]).to.deep.equal([touchTarget, touchTarget]);
      },
    );

    it.each([
      ['high', highScale],
      ['low', lowScale],
    ] as const)('centers the time section items at the %s scale', (_, scale) => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme(), scale))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <MultiSectionDigitalClock />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const section = document
        .querySelector('.MuiMultiSectionDigitalClockSection-root')!
        .getBoundingClientRect();
      const item = document
        .querySelector('.MuiMultiSectionDigitalClockSection-item')!
        .getBoundingClientRect();
      expect(item.left - section.left).to.equal(section.right - item.right);
    });

    it('fits the date time picker time sections in a narrow panel at the low scale', () => {
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme(), lowScale))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <div style={{ width: 320 }}>
              <StaticDateTimePicker openTo="hours" />
            </div>
          </LocalizationProvider>
        </ThemeProvider>,
      );
      const sections = document.querySelectorAll('.MuiMultiSectionDigitalClockSection-root');
      const last = sections[sections.length - 1].getBoundingClientRect();
      expect(last.right).to.be.at.most(
        document.querySelector('.MuiPickersLayout-contentWrapper')!.getBoundingClientRect().right,
      );
    });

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

    const clearIconHeight = (Field: React.ElementType, components = {}) => {
      render(
        <ThemeProvider
          theme={enhanceDensity(enhanceMaterial(createTheme({ components }), lowScale))}
        >
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Field defaultValue={dayjs('2026-04-17T09:30')} clearable />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      return document.querySelector('.clearButton svg')!.getBoundingClientRect().height;
    };

    it.each([
      ['DateField', DateField],
      ['TimeField', TimeField],
      ['DateTimeField', DateTimeField],
    ] as const)('sizes the %s clear icon from the icon size', (_, Field) => {
      expect(clearIconHeight(Field)).to.equal(lowScale.iconSize);
    });

    it("lets the theme's own clear icon props win", () => {
      expect(
        clearIconHeight(DateField, {
          MuiDateField: { defaultProps: { slotProps: { clearIcon: { fontSize: 'small' } } } },
        }),
      ).to.be.lessThan(lowScale.iconSize);
    });
  });
});
