import * as React from 'react';
import dayjs from 'dayjs';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { DayCalendarSkeleton } from '@mui/x-date-pickers/DayCalendarSkeleton';
import { unstable_enhanceDensity as enhancePickersDensity } from '@mui/x-date-pickers/density';

const theme = enhancePickersDensity(enhanceMaterialDensity(createTheme()));
const value = dayjs('2026-04-17');

export default function DensityCalendars() {
  return (
    <ThemeProvider theme={theme}>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, max-content)', gap: 16 }}>
          <DateCalendar defaultValue={value} />
          <DateCalendar defaultValue={value} displayWeekNumber showDaysOutsideCurrentMonth />
          <DateCalendar
            referenceDate={value}
            loading
            renderLoading={() => <DayCalendarSkeleton />}
          />
          <DateCalendar defaultValue={value} openTo="year" />
          <DateCalendar defaultValue={value} openTo="year" displayWeekNumber />
          <DateCalendar defaultValue={value} openTo="year" yearsPerRow={4} />
          <DateCalendar defaultValue={value} views={['month', 'year']} openTo="month" />
        </div>
      </LocalizationProvider>
    </ThemeProvider>
  );
}
