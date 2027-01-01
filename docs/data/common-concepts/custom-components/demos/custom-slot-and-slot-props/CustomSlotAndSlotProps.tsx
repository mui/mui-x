import FlightTakeoffIcon from '@mui/icons-material/FlightTakeoff';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';

export default function CustomSlotAndSlotProps() {
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      {/* @focus-start */}
      <DatePicker
        slots={{ openPickerIcon: FlightTakeoffIcon }}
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
