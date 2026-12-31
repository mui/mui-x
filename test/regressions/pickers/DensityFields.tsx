import * as React from 'react';
import dayjs from 'dayjs';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import TextField from '@mui/material/TextField';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DateField } from '@mui/x-date-pickers/DateField';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { unstable_enhanceDensity as enhancePickersDensity } from '@mui/x-date-pickers/density';

const theme = enhancePickersDensity(enhanceMaterialDensity(createTheme()));
const value = dayjs('2026-04-17');

export default function DensityFields() {
  return (
    <ThemeProvider theme={theme}>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 200px)', gap: 16 }}>
          {(['outlined', 'filled', 'standard'] as const).map((variant) =>
            (['medium', 'small'] as const).map((size) => (
              <React.Fragment key={`${variant}-${size}`}>
                <DateField label="Date field" defaultValue={value} variant={variant} size={size} />
                <TextField
                  label="Text field"
                  defaultValue="04/17/2026"
                  variant={variant}
                  size={size}
                />
                <DateField label="Empty" variant={variant} size={size} />
                <DatePicker
                  label="Date picker"
                  defaultValue={value}
                  slotProps={{ textField: { variant, size } }}
                />
              </React.Fragment>
            )),
          )}
        </div>
      </LocalizationProvider>
    </ThemeProvider>
  );
}
