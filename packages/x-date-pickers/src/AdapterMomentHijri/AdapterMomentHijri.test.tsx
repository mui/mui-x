import * as React from 'react';
import type { Moment } from 'moment-hijri';
import moment from 'moment-hijri';
import { screen } from '@mui/internal-test-utils';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DateTimeField } from '@mui/x-date-pickers/DateTimeField';
import { AdapterMomentHijri } from '@mui/x-date-pickers/AdapterMomentHijri';
import type { AdapterFormats } from '@mui/x-date-pickers/models';
import {
  createPickerRenderer,
  expectFieldValue,
  describeHijriAdapter,
  buildFieldInteractions,
} from 'test/utils/pickers';
import 'moment/locale/ar-sa';
import { vi, beforeAll, describe, it, expect } from 'vitest';
import { isJSDOM } from 'test/utils/skipIf';

describe('<AdapterMomentHijri />', () => {
  beforeAll(() => {
    if (!isJSDOM) {
      // Vitest browser mode does not correctly load the locale
      // This is the minimal amount of locale data needed to run the tests
      moment.updateLocale('ar-sa', {
        weekdays: 'الأحد_الإثنين_الثلاثاء_الأربعاء_الخميس_الجمعة_السبت'.split('_'),
        weekdaysShort: 'أحد_إثنين_ثلاثاء_أربعاء_خميس_جمعة_سبت'.split('_'),
        meridiem: (hour) => (hour < 12 ? 'ص' : 'م'),
        postformat: (input) =>
          input.replace(/\d/g, (match) => '٠١٢٣٤٥٦٧٨٩'[match]).replace(/,/g, '،'),
      });
    }
  });

  describeHijriAdapter(AdapterMomentHijri, {
    before: () => {
      moment.locale('ar-sa');
    },
    after: () => {
      moment.locale('en');
    },
  });

  describe('Adapter localization', () => {
    it('Formatting', () => {
      const adapter = new AdapterMomentHijri();

      const expectDate = (format: keyof AdapterFormats, expectedWithArSA: string) => {
        const date = adapter.date('2020-01-01T23:44:00.000Z') as Moment;

        expect(adapter.format(date, format)).to.equal(expectedWithArSA);
      };

      expectDate('keyboardDate', '١٤٤١/٠٥/٠٦');
      expectDate('fullDate', '١٤٤١، جمادى الأولى ٦');
      expectDate('normalDate', 'الأربعاء، ٦ جمادى ١');
      expectDate('normalDateWithWeekday', 'أربعاء، ٦ جمادى الأولى');
      expectDate('shortDate', '٦ جمادى ١');
      expectDate('year', '١٤٤١');
      expectDate('month', 'جمادى الأولى');
      expectDate('weekday', 'الأربعاء');
      expectDate('weekdayShort', 'أربعاء');
      expectDate('dayOfMonth', '٦');
      expectDate('fullTime12h', '١١:٤٤ م');
      expectDate('fullTime24h', '٢٣:٤٤');
      expectDate('hours12h', '١١');
      expectDate('hours24h', '٢٣');
      expectDate('minutes', '٤٤');
      expectDate('seconds', '٠٠');
    });

    it('should use the 24-hour time formats of ar-SA', () => {
      // Mimics the `ar-sa` locale of moment-hijri when the full locale is on another moment copy.
      const instance = Object.assign(vi.fn(moment), {
        localeData: () => moment.localeData('en'),
      }) as unknown as typeof moment;
      const adapter = new AdapterMomentHijri({ instance });

      expect(adapter.is12HourCycleInCurrentLocale()).to.equal(false);
      expect(adapter.expandFormat('LT')).to.equal('HH:mm');
      expect(adapter.expandFormat('LTS')).to.equal('HH:mm:ss');
    });
  });

  describe('Picker localization', () => {
    const testDate = '2018-05-15T09:35:00';
    const localizedTexts = {
      ar: {
        placeholder: 'YYYY/MM/DD hh:mm',
        value: '١٤٣٩/٠٨/٢٩ ٠٩:٣٥',
      },
    };

    Object.keys(localizedTexts).forEach((localeKey) => {
      const localeObject = { code: localeKey };

      describe(`test with the locale "${localeKey}"`, () => {
        const { render, adapter } = createPickerRenderer({
          adapterName: 'moment-hijri',
          Adapter: AdapterMomentHijri,
          locale: localeObject,
        });

        const { renderWithProps } = buildFieldInteractions({
          render,
          Component: DateTimeField,
        });

        it('should have correct placeholder', () => {
          const view = renderWithProps({});

          expectFieldValue(view.getSectionsContainer(), localizedTexts[localeKey].placeholder);
        });

        it('should have well formatted value', () => {
          const view = renderWithProps({
            value: adapter.date(testDate),
          });

          expectFieldValue(view.getSectionsContainer(), localizedTexts[localeKey].value);
        });

        // The day value is rendered with localized (Arabic-Indic) digits.
        // `Number('٢٩')` returns `NaN`, so the digits must be converted back to
        // Latin digits before computing the `aria-*` attributes.
        // Regression test for https://github.com/mui/mui-x/issues/20355.
        it('should expose valid aria attributes with localized digits', () => {
          const view = renderWithProps({
            value: adapter.date(testDate),
          });

          // The day section ("٢٩").
          const daySection = view.getSection(2);
          expect(daySection.getAttribute('aria-valuenow')).to.equal('29');
          expect(daySection.getAttribute('aria-valuetext')).to.equal('٢٩');
        });

        // The week numbers must use the same digits as the day numbers.
        it('should render the week numbers with localized digits', () => {
          render(<DateCalendar displayWeekNumber referenceDate={adapter.date(testDate)} />);

          expect(screen.getByRole('gridcell', { name: '١' })).not.to.equal(null);
          const firstWeekNumber = screen.getAllByRole('rowheader')[0];
          expect(firstWeekNumber).to.have.text('٣١');
          expect(firstWeekNumber).to.have.attribute('aria-label', 'Week ٣١');
        });

        it('should keep the custom week number text around the localized digits', () => {
          render(
            <LocalizationProvider
              localeText={{
                calendarWeekNumberText: (weekNumber) => `W${weekNumber}`,
                calendarWeekNumberAriaLabelText: (weekNumber) => `Week ${weekNumber}, custom`,
              }}
            >
              <DateCalendar displayWeekNumber referenceDate={adapter.date(testDate)} />
            </LocalizationProvider>,
          );

          const firstWeekNumber = screen.getAllByRole('rowheader')[0];
          expect(firstWeekNumber).to.have.text('W٣١');
          expect(firstWeekNumber).to.have.attribute('aria-label', 'Week ٣١, custom');
        });
      });
    });
  });
});
