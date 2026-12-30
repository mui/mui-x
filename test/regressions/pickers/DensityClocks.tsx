import * as React from 'react';
import dayjs from 'dayjs';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DigitalClock } from '@mui/x-date-pickers/DigitalClock';
import { MultiSectionDigitalClock } from '@mui/x-date-pickers/MultiSectionDigitalClock';
import { TimeClock } from '@mui/x-date-pickers/TimeClock';
import { StaticDateTimePicker } from '@mui/x-date-pickers/StaticDateTimePicker';
import { unstable_enhanceDensity as enhancePickersDensity } from '@mui/x-date-pickers/density';

const theme = enhancePickersDensity(enhanceMaterialDensity(createTheme()));
const value = dayjs('2026-04-17T10:30');

export default function DensityClocks() {
  return (
    <ThemeProvider theme={theme}>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <div
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 16 }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, max-content)', gap: 16 }}>
            <DigitalClock defaultValue={value} />
            <MultiSectionDigitalClock defaultValue={value} ampm />
            <TimeClock defaultValue={value} ampm ampmInClock />
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
            <StaticDateTimePicker defaultValue={value} ampm />
            <StaticDateTimePicker defaultValue={value} ampm orientation="landscape" />
          </div>
          <StaticDateTimePicker
            defaultValue={value}
            ampm
            displayStaticWrapperAs="desktop"
            slotProps={{ toolbar: { hidden: false } }}
          />
        </div>
      </LocalizationProvider>
    </ThemeProvider>
  );
}
