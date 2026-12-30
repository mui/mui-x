import * as React from 'react';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DateRangeCalendar } from '@mui/x-date-pickers-pro/DateRangeCalendar';
import { MultiInputDateRangeField } from '@mui/x-date-pickers-pro/MultiInputDateRangeField';
import { unstable_enhanceDensity as enhancePickersDensity } from '@mui/x-date-pickers-pro/density';

const theme = enhancePickersDensity(enhanceMaterialDensity(createTheme()));
const value: [Dayjs, Dayjs] = [dayjs('2026-04-14'), dayjs('2026-04-22')];
const referenceDate = dayjs('2026-04-14');

export default function DensityRangeCalendars() {
  return (
    <ThemeProvider theme={theme}>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, max-content)', gap: 16 }}>
          <DateRangeCalendar calendars={2} defaultValue={value} referenceDate={referenceDate} />
          <DateRangeCalendar calendars={1} defaultValue={value} referenceDate={referenceDate} />
          <MultiInputDateRangeField defaultValue={value} />
        </div>
      </LocalizationProvider>
    </ThemeProvider>
  );
}
