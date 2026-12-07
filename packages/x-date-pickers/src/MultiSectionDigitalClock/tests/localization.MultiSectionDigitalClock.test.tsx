import { MultiSectionDigitalClock } from '@mui/x-date-pickers/MultiSectionDigitalClock';
import { createPickerRenderer } from 'test/utils/pickers';
import { screen, within } from '@mui/internal-test-utils';
import moment from 'moment';
import 'moment/locale/ar';
import { afterAll, describe, it, expect } from 'vitest';

describe('<MultiSectionDigitalClock /> - localization', () => {
  // The moment 'ar' locale formats hours with Arabic-Indic digits.
  const { render } = createPickerRenderer({ adapterName: 'moment', locale: { code: 'ar' } });

  afterAll(() => {
    moment.locale('en');
  });

  const getHourOptions = () =>
    within(screen.getByRole('listbox', { name: 'Select hours' })).getAllByRole('option');

  it('should use Latin digits in the hour option names with 12h format', () => {
    render(<MultiSectionDigitalClock ampm />);

    const hourOptions = getHourOptions();

    expect(hourOptions[5]).to.have.text('٠٥');
    expect(hourOptions.map((option) => option.getAttribute('aria-label'))).to.deep.equal([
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
    ]);
  });

  it('should use Latin digits in the hour option names with 24h format', () => {
    render(<MultiSectionDigitalClock ampm={false} />);

    const hourOptions = getHourOptions();

    expect(hourOptions[5]).to.have.text('٠٥');
    expect(hourOptions.map((option) => option.getAttribute('aria-label'))).to.deep.equal(
      Array.from({ length: 24 }, (_, hour) => `${hour} ${hour === 1 ? 'hour' : 'hours'}`),
    );
  });
});
