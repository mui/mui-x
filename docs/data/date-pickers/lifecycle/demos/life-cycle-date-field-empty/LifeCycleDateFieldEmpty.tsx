import * as React from 'react';
import type { Dayjs } from 'dayjs';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DateField } from '@mui/x-date-pickers/DateField';

export default function LifeCycleDateFieldEmpty() {
  const [value, setValue] = React.useState<Dayjs | null>(null);

  return (
    <Stack spacing={2}>
      {/* @focus-start */}
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <DateField value={value} onChange={setValue} />
      </LocalizationProvider>
      <Typography>Value: {value == null ? 'null' : value.format('L')}</Typography>
      {/* @focus-end */}
    </Stack>
  );
}
