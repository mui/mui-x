import { TimeClock } from '@mui/x-date-pickers/TimeClock';
import { createPickerRenderer } from 'test/utils/pickers';
import { screen } from '@mui/internal-test-utils';
import moment from 'moment';
import 'moment/locale/ar';
import { afterAll, describe, it, expect } from 'vitest';

describe('<TimeClock /> - localization', () => {
  afterAll(() => {
    moment.locale('en');
  });

  describe('with Arabic-Indic digits', () => {
    // The moment 'ar' locale formats numbers with Arabic-Indic digits.
    const { render } = createPickerRenderer({ adapterName: 'moment', locale: { code: 'ar' } });

    it('should use the count to select the plural form of the hour option names', () => {
      render(<TimeClock ampm={false} view="hours" />);

      const options = screen.getAllByRole('option');

      expect(options[1]).to.have.text('١');
      expect(options[1]).toHaveAccessibleName('١ hour');
      expect(options[2]).toHaveAccessibleName('٢ hours');
    });

    it('should use the locale digits in the minute option names', () => {
      render(<TimeClock view="minutes" />);

      const options = screen.getAllByRole('option');

      expect(options[0]).to.have.text('٠٥');
      expect(options[0]).toHaveAccessibleName('٠٥ minutes');
    });
  });
});
