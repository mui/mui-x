import * as React from 'react';
import type { Moment } from 'moment-hijri';
import moment from 'moment-hijri';
import { screen } from '@mui/internal-test-utils';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DateField } from '@mui/x-date-pickers/DateField';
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
import { vi, onTestFinished, beforeAll, beforeEach, afterEach, describe, it, expect } from 'vitest';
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
        meridiemParse: /ص|م/,
        isPM: (input) => input === 'م',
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

    it('Parsing', () => {
      const adapter = new AdapterMomentHijri();

      const date = adapter.parse('1441/05/06 11:44 م', adapter.formats.keyboardDateTime12h)!;
      const partialDate = adapter.parse('1441/05/06 11:44', adapter.formats.keyboardDateTime12h);

      expect(adapter.getHours(date)).to.equal(23);
      expect(adapter.isValid(partialDate)).to.equal(false);
    });

    it('should parse the month names', () => {
      const adapter = new AdapterMomentHijri();
      // The long (`iMMMM`) and short (`iMMM`) names of the Hijri months, in order.
      const monthNames = [
        ['محرم', 'محرم'],
        ['صفر', 'صفر'],
        ['ربيع الأول', 'ربيع ١'],
        ['ربيع الثاني', 'ربيع ٢'],
        ['جمادى الأولى', 'جمادى ١'],
        ['جمادى الآخرة', 'جمادى ٢'],
        ['رجب', 'رجب'],
        ['شعبان', 'شعبان'],
        ['رمضان', 'رمضان'],
        ['شوال', 'شوال'],
        ['ذو القعدة', 'ذو القعدة'],
        ['ذو الحجة', 'ذو الحجة'],
      ];
      const getHijriDate = (date: Moment) => [
        adapter.getYear(date),
        adapter.getMonth(date),
        adapter.getDate(date),
      ];

      monthNames.forEach(([name, shortName], month) => {
        const date = adapter.parse(`06 ${name} 1441`, 'iDD iMMMM iYYYY')!;
        const shortDate = adapter.parse(`06 ${shortName} 1441`, 'iDD iMMM iYYYY')!;

        expect(getHijriDate(date)).to.deep.equal([1441, month, 6]);
        expect(getHijriDate(shortDate)).to.deep.equal([1441, month, 6]);
      });
      // "السبت" (Saturday) is not a month name.
      expect(adapter.isValid(adapter.parse('06 السبت 1441', 'iDD iMMMM iYYYY'))).to.equal(false);
    });

    it('should use the current year when the format has no year', () => {
      const adapter = new AdapterMomentHijri();
      const currentYear = moment().iYear();

      [
        ['رمضان', 'iMMMM'],
        ['09', 'iMM'],
      ].forEach(([value, format]) => {
        const date = adapter.parse(value, format)!;

        expect([adapter.getYear(date), adapter.getMonth(date)]).to.deep.equal([currentYear, 8]);
      });
    });

    it('should not parse a day past the end of the month', () => {
      const adapter = new AdapterMomentHijri();
      const { keyboardDate, keyboardDateTime24h, keyboardDateTime12h } = adapter.formats;
      const isValid = (value: string, format: string) =>
        adapter.isValid(adapter.parse(value, format));

      // Safar 1441 has 29 days.
      expect(isValid('1441/02/29', keyboardDate)).to.equal(true);
      expect(isValid('1441/02/29 23:44', keyboardDateTime24h)).to.equal(true);
      expect(isValid('1441/02/29 11:44 م', keyboardDateTime12h)).to.equal(true);
      expect(isValid('1441/02/30', keyboardDate)).to.equal(false);
      expect(isValid('1441/02/30 23:44', keyboardDateTime24h)).to.equal(false);
      expect(isValid('1441/02/30 11:44 م', keyboardDateTime12h)).to.equal(false);
    });

    it('should not parse a partial date or a zero day', () => {
      const adapter = new AdapterMomentHijri();
      const isValid = (value: string) =>
        adapter.isValid(adapter.parse(value, adapter.formats.keyboardDate));

      // moment-hijri uses Muharram for a missing month, and the day 1 for a missing or zero day.
      expect(isValid('1441/MM/DD')).to.equal(false);
      expect(isValid('1441/02/DD')).to.equal(false);
      expect(isValid('1441/02/00')).to.equal(false);
    });

    // `ar-sa` formats a comma as `،`.
    it('should parse a date with an Arabic comma', () => {
      const adapter = new AdapterMomentHijri();
      const date = adapter.date('2025-02-01T00:00:00') as Moment;

      [adapter.formats.fullDate, 'iDD iMMMM، iYYYY'].forEach((format) => {
        expect(adapter.parse(adapter.formatByString(date, format), format)).toEqualDateTime(date);
      });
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

        const { renderWithProps: renderDateFieldWithProps } = buildFieldInteractions({
          render,
          Component: DateField,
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

        it('should render a value with a 12-hour format', () => {
          const view = renderWithProps({ value: adapter.date('2018-05-15T21:35:00'), ampm: true });

          expectFieldValue(view.getSectionsContainer(), '١٤٣٩/٠٨/٢٩ ٠٩:٣٥ م');
          // The meridiem section reads its `aria-valuenow` from `adapter.parse`.
          expect(view.getSection(5).getAttribute('aria-valuenow')).to.equal('1');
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

        it('should announce the day 30 when the current year starts with a month of 29 days', () => {
          // In 1448, Muharram has 29 days and Safar has 30 days.
          vi.setSystemTime(new Date('2026-08-13T12:00:00'));
          onTestFinished(() => {
            vi.useRealTimers();
          });

          const view = renderWithProps({ value: adapter.date('2026-08-13T12:00:00') });

          const daySection = view.getSection(2);
          expect(daySection.getAttribute('aria-valuenow')).to.equal('30');
          expect(daySection.getAttribute('aria-valuetext')).to.equal('٣٠');
        });

        it('should keep day 30 when a month edit makes the new year valid', async () => {
          const onChange = vi.fn();
          const view = renderDateFieldWithProps({
            defaultValue: adapter.date('2025-09-22T17:23:00'),
            onChange,
          });

          // The third month has 30 days in 1447, but only 29 in 1448.
          expectFieldValue(view.getSectionsContainer(), '١٤٤٧/٠٣/٣٠');
          await view.selectSection('year');
          await view.user.keyboard('{ArrowUp}');
          expect(onChange.mock.lastCall?.[1].validationError).to.equal('invalidDate');

          // Safar 1448 has 30 days. Changing the month must preserve the untouched day.
          await view.selectSection('month');
          await view.user.keyboard('{ArrowDown}');
          expectFieldValue(view.getSectionsContainer(), '١٤٤٨/٠٢/٣٠');
          expect(onChange.mock.lastCall?.[1].validationError).to.equal(null);
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2026-08-13T17:23:00');
        });

        // The sections hold localized digits, but moment-hijri only parses Latin digits.
        it('should publish a valid date when a section is edited with the keyboard', async () => {
          const onChange = vi.fn();
          const view = renderWithProps({
            defaultValue: adapter.date('2018-05-15T21:35:00'),
            ampm: false,
            onChange,
          });

          await view.selectSection('day');
          await view.user.keyboard('{ArrowDown}');

          expectFieldValue(view.getSectionsContainer(), '١٤٣٩/٠٨/٢٨ ٢١:٣٥');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-14T21:35:00');
        });

        it('should publish a valid date when the meridiem is edited with the keyboard', async () => {
          const onChange = vi.fn();
          const view = renderWithProps({
            defaultValue: adapter.date('2018-05-15T21:35:00'),
            ampm: true,
            onChange,
          });

          await view.selectSection('meridiem');
          await view.user.keyboard('{ArrowUp}');

          expectFieldValue(view.getSectionsContainer(), '١٤٣٩/٠٨/٢٩ ٠٩:٣٥ ص');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-15T09:35:00');
        });

        // Regression test for https://github.com/mui/mui-x/issues/16165.
        it('should fill an empty field with the keyboard', async () => {
          const onChange = vi.fn();
          const view = renderWithProps({ ampm: false, onChange });

          await view.selectSection('year');
          await view.user.keyboard('143908152135');

          expectFieldValue(view.getSectionsContainer(), '١٤٣٩/٠٨/١٥ ٢١:٣٥');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-01T21:35:00');
        });

        it('should publish a value only when all the sections are filled', async () => {
          const onChange = vi.fn();
          const view = renderDateFieldWithProps({
            referenceDate: adapter.date('2020-01-01T00:00:00'),
            onChange,
          });

          await view.selectSection('year');
          await view.user.keyboard('143908');

          expect(onChange.mock.calls.length).to.equal(0);
          expectFieldValue(view.getSectionsContainer(), '١٤٣٩/٠٨/DD');

          await view.user.keyboard('15');

          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-01T00:00:00');
        });

        it('should publish a valid date in a field without leading zeros', async () => {
          const onChange = vi.fn();
          const view = renderDateFieldWithProps({
            defaultValue: adapter.date(testDate),
            format: 'iYYYY/iM/iD',
            onChange,
          });

          await view.selectSection('day');
          await view.user.keyboard('{ArrowDown}');

          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-14T09:35:00');
        });

        it('should select a month name when its number or its first letter is typed', async () => {
          const onChange = vi.fn();
          const view = renderWithProps({
            defaultValue: adapter.date(testDate),
            format: 'iDD iMMMM iYYYY',
            onChange,
          });

          await view.selectSection('month');
          await view.user.keyboard('5');

          expect(view.getSection(1)).to.have.text('جمادى الأولى');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-02-15T09:35:00');

          await view.selectSection('month');
          // "صفر" (Safar) is the only month name that starts with "ص".
          await view.user.keyboard('ص');

          expect(view.getSection(1)).to.have.text('صفر');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2017-11-18T09:35:00');
        });

        it('should paste a month name that has a space', async () => {
          const onChange = vi.fn();
          const view = renderWithProps({
            defaultValue: adapter.date(testDate),
            format: 'iDD iMMMM iYYYY',
            onChange,
          });

          await view.selectSection('month');
          await view.user.paste('ربيع الأول');

          expect(view.getSection(1)).to.have.text('ربيع الأول');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2017-12-17T09:35:00');
        });

        // The short names of the months 3 to 6 end with a digit, for example "ربيع ٢".
        it('should select a short month name that ends with a digit', async () => {
          const onChange = vi.fn();
          const view = renderDateFieldWithProps({
            defaultValue: adapter.date(testDate),
            format: 'iDD iMMM iYYYY',
            onChange,
          });

          await view.selectSection('month');
          await view.user.keyboard('ربيع ٢');

          expect(view.getSection(1)).to.have.text('ربيع ٢');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-01-16T09:35:00');

          await view.selectSection('month');
          await view.user.keyboard('جمادى 1');

          expect(view.getSection(1)).to.have.text('جمادى ١');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-02-15T09:35:00');
        });

        it('should paste a short month name with a Latin digit', async () => {
          const onChange = vi.fn();
          const view = renderDateFieldWithProps({
            defaultValue: adapter.date(testDate),
            format: 'iDD iMMM iYYYY',
            onChange,
          });

          await view.selectSection('month');
          await view.user.paste('ربيع 2');

          expect(view.getSection(1)).to.have.text('ربيع ٢');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-01-16T09:35:00');
        });

        // Chromium types a space as U+00A0 in an editable section.
        it('should select a short month name when a space is typed as U+00A0', async () => {
          const onChange = vi.fn();
          const view = renderDateFieldWithProps({
            defaultValue: adapter.date(testDate),
            format: 'iDD iMMM iYYYY',
            onChange,
          });

          await view.selectSection('month');
          await view.user.keyboard('ربيع\u00A0٢');

          expect(view.getSection(1)).to.have.text('ربيع ٢');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-01-16T09:35:00');
        });

        // Vite does not load `moment/locale/ar-sa`, so the numbers use Latin digits.
        // The short month names of moment-hijri keep their Arabic-Indic digits.
        describe('with Latin digits', () => {
          beforeEach(() => {
            const locale = moment.localeData('ar-sa');
            vi.spyOn(locale, 'postformat').mockImplementation((input) => input);
            vi.spyOn(locale, 'preparse').mockImplementation((input) => input);
          });

          afterEach(() => {
            vi.restoreAllMocks();
          });

          it('should select a short month name when its digit is typed as a Latin digit', async () => {
            const onChange = vi.fn();
            const view = renderDateFieldWithProps({
              defaultValue: adapter.date(testDate),
              format: 'iDD iMMM iYYYY',
              onChange,
            });

            await view.selectSection('month');
            await view.user.keyboard('ربيع 2');

            expect(view.getSection(1)).to.have.text('ربيع ٢');
            expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-01-16T09:35:00');
          });

          it('should paste a short month name with a Latin digit', async () => {
            const onChange = vi.fn();
            const view = renderDateFieldWithProps({
              defaultValue: adapter.date(testDate),
              format: 'iDD iMMM iYYYY',
              onChange,
            });

            await view.selectSection('month');
            await view.user.paste('جمادى 1');

            expect(view.getSection(1)).to.have.text('جمادى ١');
            expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-02-15T09:35:00');
          });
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
