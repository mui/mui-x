import { DemoContainer, DemoItem } from '@mui/x-date-pickers/internals/demo';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DigitalClock } from '@mui/x-date-pickers/DigitalClock';
import { MultiSectionDigitalClock } from '@mui/x-date-pickers/MultiSectionDigitalClock';

export default function DigitalClockBasic() {
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <DemoContainer components={['DigitalClock', 'MultiSectionDigitalClock']}>
        {/* @focus-start */}
        <DemoItem label="Digital clock">
          <DigitalClock />
        </DemoItem>
        <DemoItem label="Multi section digital clock">
          <MultiSectionDigitalClock />
        </DemoItem>
        {/* @focus-end */}
      </DemoContainer>
    </LocalizationProvider>
  );
}
