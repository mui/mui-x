import { MultiSectionDigitalClock } from '@mui/x-date-pickers/MultiSectionDigitalClock';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { createPickerRenderer } from 'test/utils/pickers';
import { createRenderer, screen, within } from '@mui/internal-test-utils';
import moment from 'moment';
import 'moment/locale/ar';
import { afterAll, describe, it, expect } from 'vitest';

const getHourOptions = () =>
  within(screen.getByRole('listbox', { name: 'Select hours' })).getAllByRole('option');

const getMinuteOptions = () =>
  within(screen.getByRole('listbox', { name: 'Select minutes' })).getAllByRole('option');

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const toArabicIndicDigits = (text: string) =>
  text.replace(/\d/g, (digit) => ARABIC_INDIC_DIGITS[Number(digit)]);

describe('<MultiSectionDigitalClock /> - localization', () => {
  afterAll(() => {
    moment.locale('en');
  });

  describe('with Arabic-Indic digits', () => {
    // The moment 'ar' locale formats hours with Arabic-Indic digits.
    const { render } = createPickerRenderer({ adapterName: 'moment', locale: { code: 'ar' } });

    it('should use the count for the plural form of the hour option names with 12h format', () => {
      render(<MultiSectionDigitalClock ampm />);

      const hourOptions = getHourOptions();

      expect(hourOptions[5]).to.have.text('٠٥');
      expect(hourOptions.map((option) => option.getAttribute('aria-label'))).to.deep.equal(
        [
          '12 hours',
          '1 hour',
          '2 hours',
          '3 hours',
          '4 hours',
          '5 hours',
          '6 hours',
          '7 hours',
          '8 hours',
          '9 hours',
          '10 hours',
          '11 hours',
        ].map(toArabicIndicDigits),
      );
    });

    it('should use the count for the plural form of the hour option names with 24h format', () => {
      render(<MultiSectionDigitalClock ampm={false} />);

      const hourOptions = getHourOptions();

      expect(hourOptions[5]).to.have.text('٠٥');
      expect(hourOptions.map((option) => option.getAttribute('aria-label'))).to.deep.equal(
        Array.from({ length: 24 }, (_, hour) =>
          toArabicIndicDigits(`${hour} ${hour === 1 ? 'hour' : 'hours'}`),
        ),
      );
    });

    it('should use the locale digits in the minute option names', () => {
      render(<MultiSectionDigitalClock />);

      const minuteOptions = getMinuteOptions();

      expect(minuteOptions[1]).to.have.text('٠٥');
      expect(minuteOptions[1]).to.have.attribute('aria-label', '٥ minutes');
    });
  });

  describe('with custom hour formats', () => {
    const { render } = createRenderer();

    it('should use the formatted hour in the option name with the 24h `kk` format', () => {
      render(
        <LocalizationProvider dateAdapter={AdapterDateFns} dateFormats={{ hours24h: 'kk' }}>
          <MultiSectionDigitalClock ampm={false} />
        </LocalizationProvider>,
      );

      const midnightOption = getHourOptions()[0];

      expect(midnightOption).to.have.text('24');
      expect(midnightOption).to.have.attribute('aria-label', '24 hours');
    });

    it('should use the formatted hour in the option name with the 12h `K` format', () => {
      render(
        <LocalizationProvider dateAdapter={AdapterDateFns} dateFormats={{ hours12h: 'K' }}>
          <MultiSectionDigitalClock ampm />
        </LocalizationProvider>,
      );

      const midnightOption = getHourOptions()[0];

      expect(midnightOption).to.have.text('0');
      expect(midnightOption).to.have.attribute('aria-label', '0 hours');
    });
  });
});
