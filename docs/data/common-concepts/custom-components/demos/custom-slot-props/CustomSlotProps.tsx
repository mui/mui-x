import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';

export default function CustomSlotProps() {
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      {/* @focus-start */}
      <DatePicker
        slotProps={{
          openPickerIcon: {
            color: 'primary',
          },
        }}
      />
      {/* @focus-end */}
    </LocalizationProvider>
  );
}
