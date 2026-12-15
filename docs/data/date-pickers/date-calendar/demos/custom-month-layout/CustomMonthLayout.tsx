import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';

export default function CustomMonthLayout() {
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      {/* @focus-start */}
      <DateCalendar showDaysOutsideCurrentMonth fixedWeekNumber={6} />
      {/* @focus-end */}
    </LocalizationProvider>
  );
}
