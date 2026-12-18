import * as React from 'react';
import dayjs from 'dayjs';
import { describe, it, expect } from 'vitest';
import { createRenderer } from '@mui/internal-test-utils';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterial,
} from '@mui/material/styles';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { unstable_enhanceDensity as enhanceCommunityDensity } from '@mui/x-date-pickers/density';
import { DateRangeCalendar } from '@mui/x-date-pickers-pro/DateRangeCalendar';
import { SingleInputDateRangeField } from '@mui/x-date-pickers-pro/SingleInputDateRangeField';
import { SingleInputDateTimeRangeField } from '@mui/x-date-pickers-pro/SingleInputDateTimeRangeField';
import { SingleInputTimeRangeField } from '@mui/x-date-pickers-pro/SingleInputTimeRangeField';
import { isJSDOM } from 'test/utils/skipIf';
import { enhanceDensity } from './enhanceDensity';

const lowScale = {
  touchTarget: 44,
  iconSize: 24,
  spacing: { xxSmall: 8, xSmall: 12, small: 16, medium: 24, large: 32, xLarge: 48, xxLarge: 64 },
};

describe('enhanceDensity', () => {
  it('applies the community enhancer underneath', () => {
    const input = enhanceMaterial(createTheme());
    expect(enhanceDensity(input).components.MuiPickerDay).toEqual(
      enhanceCommunityDensity(input).components.MuiPickerDay,
    );
  });

  describe.skipIf(isJSDOM)('rendered', () => {
    const { render } = createRenderer();

    it.each([
      ['with week numbers at the default scale', undefined, undefined, true, 32],
      ['at a low density scale', lowScale, undefined, false, 44],
      ['in a container narrower than the month', lowScale, 160, true, 24],
    ] as const)(
      'keeps the days under the weekday labels %s',
      (_, scale, containerWidth, displayWeekNumber, dayWidth) => {
        render(
          <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme(), scale))}>
            <LocalizationProvider dateAdapter={AdapterDayjs}>
              <div style={{ width: containerWidth }}>
                <DateRangeCalendar
                  calendars={1}
                  displayWeekNumber={displayWeekNumber}
                  referenceDate={dayjs('2026-04-17')}
                />
              </div>
            </LocalizationProvider>
          </ThemeProvider>,
        );
        const centers = (cells: Element[]) =>
          cells.map((cell) => {
            const { left, width } = cell.getBoundingClientRect();
            return left + width / 2;
          });
        const week = document.querySelectorAll('.MuiDayCalendar-weekContainer')[1];
        const labels = Array.from(document.querySelector('.MuiDayCalendar-header')!.children);
        centers(Array.from(week.children)).forEach((center, index) => {
          expect(center).to.be.closeTo(centers(labels)[index], 0.5);
        });
        expect(week.querySelector('button')!.getBoundingClientRect().width).to.be.closeTo(
          dayWidth,
          0.5,
        );
      },
    );

    it.each([
      ['SingleInputDateRangeField', SingleInputDateRangeField],
      ['SingleInputTimeRangeField', SingleInputTimeRangeField],
      ['SingleInputDateTimeRangeField', SingleInputDateTimeRangeField],
    ] as const)('sizes the %s clear icon from the icon size', (_, Field) => {
      const day = dayjs('2026-04-17T09:30');
      render(
        <ThemeProvider theme={enhanceDensity(enhanceMaterial(createTheme(), lowScale))}>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Field defaultValue={[day, day]} clearable />
          </LocalizationProvider>
        </ThemeProvider>,
      );
      expect(document.querySelector('.clearButton svg')!.getBoundingClientRect().height).to.equal(
        lowScale.iconSize,
      );
    });
  });
});
