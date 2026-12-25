import { DateTime, Settings } from 'luxon';
import { DateField } from '@mui/x-date-pickers/DateField';
import { DateTimeField } from '@mui/x-date-pickers/DateTimeField';
import { TimeField } from '@mui/x-date-pickers/TimeField';
import { AdapterLuxon } from '@mui/x-date-pickers/AdapterLuxon';
import type { AdapterFormats } from '@mui/x-date-pickers/models';
import {
  cleanText,
  createPickerRenderer,
  expectFieldValue,
  describeGregorianAdapter,
  TEST_DATE_ISO_STRING,
  buildFieldInteractions,
} from 'test/utils/pickers';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

describe('<AdapterLuxon />', () => {
  describeGregorianAdapter(AdapterLuxon, {
    formatDateTime: 'yyyy-MM-dd HH:mm:ss',
    setDefaultTimezone: (timezone) => {
      Settings.defaultZone = timezone ?? 'system';
    },
    getLocaleFromDate: (value) => (value as DateTime).locale!,
    frenchLocale: 'fr',
  });

  describe('Adapter localization', () => {
    describe('English', () => {
      const adapter = new AdapterLuxon({ locale: 'en-US' });

      it('is12HourCycleInCurrentLocale: should have meridiem', () => {
        expect(adapter.is12HourCycleInCurrentLocale()).to.equal(true);
      });
    });

    describe('Russian', () => {
      const adapter = new AdapterLuxon({ locale: 'ru' });

      it('getWeekArray: should start on Monday', () => {
        const date = adapter.date(TEST_DATE_ISO_STRING) as DateTime;
        const result = adapter.getWeekArray(date);
        expect(result[0][0].toFormat('ccc')).to.equal('пн');
      });

      it('is12HourCycleInCurrentLocale: should not have meridiem', () => {
        expect(adapter.is12HourCycleInCurrentLocale()).to.equal(false);
      });

      it('getCurrentLocaleCode: should return locale code', () => {
        expect(adapter.getCurrentLocaleCode()).to.equal('ru');
      });
    });

    describe('Arabic', () => {
      it('formatNumber: should use the digits of the formatted dates', () => {
        // CLDR uses Arabic-Indic digits for `ar-SA`. The digits of `ar` depend on the CLDR version.
        const adapterSA = new AdapterLuxon({ locale: 'ar-SA' });
        const adapterAr = new AdapterLuxon({ locale: 'ar' });
        const date = adapterSA.date('2020-02-12T23:44:00.000Z') as DateTime;

        expect(adapterSA.format(date, 'dayOfMonth')).to.equal('١٢');
        expect(adapterSA.formatNumber('12')).to.equal('١٢');
        expect(adapterAr.formatNumber('12')).to.equal(adapterAr.format(date, 'dayOfMonth'));
      });
    });

    it('Formatting', () => {
      const adapter = new AdapterLuxon({ locale: 'en-US' });
      const adapterRu = new AdapterLuxon({ locale: 'ru' });

      const expectDate = (
        format: keyof AdapterFormats,
        expectedWithEn: string,
        expectedWithRu: string,
      ) => {
        const date = adapter.date('2020-02-01T23:44:00.000Z') as DateTime;

        expect(cleanText(adapter.format(date, format))).to.equal(expectedWithEn);
        expect(cleanText(adapterRu.format(date, format))).to.equal(expectedWithRu);
      };

      expectDate('fullDate', 'Feb 1, 2020', '1 февр. 2020 г.');
      expectDate('keyboardDate', '2/1/2020', '01.02.2020');
      expectDate('keyboardDateTime12h', '2/1/2020 11:44 PM', '01.02.2020 11:44 PM');
      expectDate('keyboardDateTime24h', '2/1/2020 23:44', '01.02.2020 23:44');
    });

    describe('Explicit output calendar', () => {
      const { defaultOutputCalendar } = Settings;

      afterEach(() => {
        Settings.defaultOutputCalendar = defaultOutputCalendar;
      });

      const formatDate = (locale: string) => {
        const adapter = new AdapterLuxon({ locale });
        const date = adapter.date('2022-12-01T00:00:00') as DateTime;
        return adapter.formatByString(date, 'd LLLL yyyy');
      };

      it('should keep the calendar of the locale', () => {
        expect(formatDate('en-u-ca-buddhist')).to.equal('1 December 2565');
        // The Persian calendar also has other months and days.
        expect(formatDate('fa-u-ca-persian')).to.equal('۱۰ آذر ۱۴۰۱');
      });

      it('should keep the calendar of `Settings.defaultOutputCalendar`', () => {
        Settings.defaultOutputCalendar = 'buddhist';

        expect(formatDate('en-US')).to.equal('1 December 2565');
      });

      // The ISO calendar has the Gregorian dates, but another date format.
      it('should keep the date format of the ISO calendar', () => {
        const locale = 'en-u-ca-iso8601';
        const adapter = new AdapterLuxon({ locale });
        const luxonFormat = DateTime.expandFormat('D', { locale });

        expect(adapter.expandFormat('D')).to.equal(luxonFormat.replace('yyyyy', 'yyyy'));
      });

      it.each(['en-u-ca-iso8601', 'ja-JP-u-ca-japanese', 'zh-TW-u-ca-roc'])(
        'should parse the Gregorian months and days of %s',
        (locale) => {
          const adapter = new AdapterLuxon({ locale });
          const date = adapter.parse('15/05', 'dd/MM')!;

          expect([adapter.getMonth(date), adapter.getDate(date)]).to.deep.equal([4, 15]);
        },
      );
    });
  });

  describe('Field editing with Arabic-Indic digits', () => {
    // `createPickerRenderer` keeps only the language of a locale, and `ar` can use Latin digits.
    class AdapterLuxonArEG extends AdapterLuxon {
      constructor() {
        super({ locale: 'ar-EG' });
      }
    }

    const { render, adapter } = createPickerRenderer({ Adapter: AdapterLuxonArEG });
    const { renderWithProps } = buildFieldInteractions({ render, Component: TimeField });
    const { renderWithProps: renderDateField } = buildFieldInteractions({
      render,
      Component: DateField,
    });

    // Luxon formats the digits of `ar-EG`, but it parses only Latin digits.
    it('should publish the typed minutes', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        defaultValue: adapter.date('2018-05-15T21:35:00'),
        format: 'HH:mm',
        onChange,
      });

      await view.selectSection('minutes');
      await view.user.keyboard('42');

      expectFieldValue(view.getSectionsContainer(), '٢١:٤٢');
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-15T21:42:00');
    });

    it('should publish the pasted minutes', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        defaultValue: adapter.date('2018-05-15T21:35:00'),
        format: 'H:mm',
        onChange,
      });

      await view.selectSection('minutes');
      await view.user.paste('42');

      expectFieldValue(view.getSectionsContainer(), '٢١:٤٢');
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-15T21:42:00');
    });

    // An empty section must not become `0`, because `0` is a valid hour.
    it('should keep a cleared hour empty until the user enters an hour', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        defaultValue: adapter.date('2018-05-15T21:35:00'),
        format: 'H:mm',
        onChange,
      });

      await view.selectSection('hours');
      await view.user.keyboard('{Delete}');
      await view.selectSection('minutes');
      await view.user.keyboard('{ArrowUp}');

      expectFieldValue(view.getSectionsContainer(), 'hh:٣٦');
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).to.equal(null);

      await view.selectSection('hours');
      await view.user.keyboard('00');

      expectFieldValue(view.getSectionsContainer(), '٠٠:٣٦');
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-15T00:36:00');
    });

    it('should wait for the hour when the minutes are entered first', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({ format: 'H:mm', onChange });

      await view.selectSection('minutes');
      await view.user.keyboard('42');

      expectFieldValue(view.getSectionsContainer(), 'hh:٤٢');
      expect(onChange.mock.calls.length).to.equal(0);
    });

    it('should publish a valid date with a two-digit year', async () => {
      const onChange = vi.fn();
      const view = renderDateField({
        defaultValue: adapter.date('2005-05-15T00:00:00'),
        format: 'dd/MM/yy',
        onChange,
      });

      await view.selectSection('day');
      await view.user.keyboard('{ArrowUp}');

      expectFieldValue(view.getSectionsContainer(), '١٦/٠٥/٠٥');
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2005-05-16T00:00:00');
    });
  });

  // `Intl` gives the `fa` month names in the Persian calendar, but the adapter uses Gregorian dates.
  describe('Field editing with the month names of fa', () => {
    const { render, adapter } = createPickerRenderer({
      adapterName: 'luxon',
      locale: { code: 'fa' },
    });
    const { renderWithProps } = buildFieldInteractions({ render, Component: DateField });

    it('should publish the pasted value', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        defaultValue: adapter.date('2026-12-01T00:00:00'),
        format: 'dd MMMM yyyy',
        onChange,
      });

      // December 1 and December 29 are in different Persian months.
      expect(view.getSection(1)).to.have.text('دسامبر');

      await view.selectSection('day');
      await view.user.keyboard('{Control>}a{/Control}');
      await view.user.paste(
        adapter.formatByString(adapter.date('2026-12-29T00:00:00'), 'dd MMMM yyyy'),
      );

      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2026-12-29T00:00:00');
    });

    it('should select the next month with ArrowUp', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        defaultValue: adapter.date('2018-03-25T00:00:00'),
        format: 'dd MMMM yyyy',
        onChange,
      });

      await view.selectSection('month');
      await view.user.keyboard('{ArrowUp}');

      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-04-25T00:00:00');
    });
  });

  // `Intl` gives the patterns of the default calendar of a locale, but the adapter uses Gregorian dates.
  describe('Field paste with the default format of th', () => {
    const { render, adapter } = createPickerRenderer({
      adapterName: 'luxon',
      locale: { code: 'th' },
    });
    const { renderWithProps } = buildFieldInteractions({ render, Component: DateTimeField });

    // The Gregorian time pattern of `th` ends with `น.`, but the Buddhist one does not.
    it('should publish a pasted copy of the displayed value', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({ defaultValue: adapter.date('2018-03-25T21:35:00'), onChange });

      await view.selectSection('day');
      await view.user.keyboard('{Control>}a{/Control}');
      await view.user.paste(view.getSectionsContainer().textContent!);

      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-03-25T21:35:00');
    });
  });

  describe('Field paste with the default format of fa-AF', () => {
    // `createPickerRenderer` keeps only the language of a locale.
    class AdapterLuxonFaAF extends AdapterLuxon {
      constructor() {
        super({ locale: 'fa-AF' });
      }
    }

    const { render, adapter } = createPickerRenderer({ Adapter: AdapterLuxonFaAF });
    const { renderWithProps } = buildFieldInteractions({ render, Component: DateField });

    // The Gregorian and the Persian date patterns of `fa-AF` have a different order.
    it('should publish a pasted copy of the displayed value', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({ defaultValue: adapter.date('2018-03-25T00:00:00'), onChange });

      await view.selectSection('day');
      await view.user.keyboard('{Control>}a{/Control}');
      await view.user.paste(view.getSectionsContainer().textContent!);

      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-03-25T00:00:00');
    });
  });

  // Luxon formats the dates in the output calendar, but it parses only Gregorian dates.
  describe('Field editing with an explicit output calendar', () => {
    const { defaultOutputCalendar } = Settings;

    afterEach(() => {
      Settings.defaultOutputCalendar = defaultOutputCalendar;
    });

    describe.each([
      { locale: 'th-u-ca-buddhist', outputCalendar: defaultOutputCalendar },
      { locale: 'en-US', outputCalendar: 'buddhist' },
    ] as const)('Buddhist calendar with $locale', ({ locale, outputCalendar }) => {
      class AdapterLuxonBuddhist extends AdapterLuxon {
        constructor() {
          super({ locale });
        }
      }

      const { render, adapter } = createPickerRenderer({ Adapter: AdapterLuxonBuddhist });
      const { renderWithProps } = buildFieldInteractions({ render, Component: DateField });
      const { renderWithProps: renderTimeField } = buildFieldInteractions({
        render,
        Component: TimeField,
      });

      beforeEach(() => {
        Settings.defaultOutputCalendar = outputCalendar;
      });

      it('should publish the edited year', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2022-02-01T00:00:00'),
          format: 'dd/MM/yyyy',
          onChange,
        });

        await view.selectSection('year');
        await view.user.keyboard('{ArrowUp}');

        expectFieldValue(view.getSectionsContainer(), '01/02/2566');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2023-02-01T00:00:00');
      });

      // The Buddhist year 2567 is the leap year 2024, but the Gregorian year 2567 is not a leap year.
      it('should publish a typed leap day', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({ format: 'dd/MM/yyyy', onChange });

        await view.selectSection('day');
        await view.user.keyboard('29022567');

        expectFieldValue(view.getSectionsContainer(), '29/02/2567');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2024-02-29T00:00:00');
      });

      it('should publish a pasted copy of the displayed value', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2022-02-01T00:00:00'),
          onChange,
        });

        await view.selectSection('day');
        await view.user.keyboard('{Control>}a{/Control}');
        await view.user.paste(view.getSectionsContainer().textContent!);

        expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2022-02-01T00:00:00');
      });

      // Without separators, the first four digits are not always the year.
      it('should publish a pasted date without separators', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({ format: 'ddMMyyyy', onChange });

        await view.selectSection('day');
        await view.user.keyboard('{Control>}a{/Control}');
        await view.user.paste('29022567');

        expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2024-02-29T00:00:00');
      });

      it('should publish a pasted time without separators', async () => {
        const onChange = vi.fn();
        const view = renderTimeField({
          defaultValue: adapter.date('2022-02-01T10:20:00'),
          format: 'HHmm',
          onChange,
        });

        await view.selectSection('hours');
        await view.user.keyboard('{Control>}a{/Control}');
        await view.user.paste('1745');

        expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2022-02-01T17:45:00');
      });
    });

    // Luxon uses the default calendar of a locale when the locale has only a digit system.
    describe.each(['fa-u-ca-persian', 'fa-u-nu-latn'])('Persian calendar with %s', (locale) => {
      class AdapterLuxonPersian extends AdapterLuxon {
        constructor() {
          super({ locale });
        }
      }

      const { render, adapter } = createPickerRenderer({ Adapter: AdapterLuxonPersian });
      const { renderWithProps } = buildFieldInteractions({ render, Component: DateField });
      const { renderWithProps: renderTimeField } = buildFieldInteractions({
        render,
        Component: TimeField,
      });

      // The Persian date 1400-11-13 is the Gregorian date 2022-02-02.
      it('should not publish the edited day as a Gregorian day', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2022-02-01T00:00:00'),
          format: 'dd/MM/yyyy',
          onChange,
        });

        await view.selectSection('day');
        await view.user.keyboard('{ArrowUp}');

        expectFieldValue(view.getSectionsContainer(), adapter.formatNumber('13/11/1400'));
        expect(onChange.mock.lastCall?.[1].validationError).to.equal('invalidDate');
      });

      it('should not publish a pasted date as a Gregorian date', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2022-02-01T00:00:00'),
          onChange,
        });

        await view.selectSection('day');
        await view.user.keyboard('{Control>}a{/Control}');
        await view.user.paste(view.getSectionsContainer().textContent!);

        expect(onChange.mock.lastCall?.[0]).to.equal(null);
      });

      it('should publish the edited hour of a time', async () => {
        const onChange = vi.fn();
        const view = renderTimeField({
          defaultValue: adapter.date('2022-02-01T10:20:00'),
          format: 'HH:mm',
          onChange,
        });

        await view.selectSection('hours');
        await view.user.keyboard('{ArrowUp}');

        expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2022-02-01T11:20:00');
      });

      it('should select a month when the first letter of its name is typed', async () => {
        const view = renderWithProps({
          defaultValue: adapter.date('2022-02-01T00:00:00'),
          format: 'dd/MM/yyyy',
        });

        await view.selectSection('month');
        await view.user.keyboard('د');

        expectFieldValue(view.getSectionsContainer(), adapter.formatNumber('12/10/1400'));
      });

      it('should expose the name of the month', () => {
        const view = renderWithProps({
          defaultValue: adapter.date('2022-02-01T00:00:00'),
          format: 'dd MMMM yyyy',
        });

        const monthSection = view.getSection(1);
        expect(monthSection.getAttribute('aria-valuetext')).to.equal('بهمن');
        expect(monthSection.getAttribute('aria-valuenow')).to.equal(null);
      });
    });
  });

  describe('Picker localization', () => {
    const testDate = '2018-05-15T09:35:00';
    const localizedTexts = {
      undefined: {
        placeholder: 'MM/DD/YYYY hh:mm aa',
        value: '05/15/2018 09:35 AM',
      },
      fr: {
        placeholder: 'DD/MM/YYYY hh:mm',
        value: '15/05/2018 09:35',
      },
      de: {
        placeholder: 'DD.MM.YYYY hh:mm',
        value: '15.05.2018 09:35',
      },
    };

    Object.keys(localizedTexts).forEach((localeKey) => {
      const localeName = localeKey === 'undefined' ? 'default' : `"${localeKey}"`;
      const localeObject = localeKey === 'undefined' ? undefined : { code: localeKey };

      describe(`test with the ${localeName} locale`, () => {
        const { render, adapter } = createPickerRenderer({
          adapterName: 'luxon',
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
      });
    });
  });

  describe('Picker token "DD" expansion', () => {
    const testDate = '2018-05-15T09:35:00';
    const localizedTexts = {
      undefined: {
        placeholder: 'MMMM DD, YYYY',
        value: 'May 15, 2018',
      },
      fr: {
        placeholder: 'DD MMMM YYYY',
        value: '15 mai 2018',
      },
      de: {
        placeholder: 'DD. MMMM YYYY',
        value: '15. Mai 2018',
      },
      'pt-BR': {
        placeholder: 'DD de MMMM de YYYY',
        value: '15 de mai. de 2018',
      },
    };

    Object.keys(localizedTexts).forEach((localeKey) => {
      const localeName = localeKey === 'undefined' ? 'default' : `"${localeKey}"`;
      const localeObject = localeKey === 'undefined' ? undefined : { code: localeKey };

      describe(`test with the ${localeName} locale`, () => {
        const { render, adapter } = createPickerRenderer({
          adapterName: 'luxon',
          locale: localeObject,
        });

        const { renderWithProps } = buildFieldInteractions({
          render,
          Component: DateTimeField,
        });

        it('should have correct placeholder', () => {
          const view = renderWithProps({
            format: 'DD',
          });

          expectFieldValue(view.getSectionsContainer(), localizedTexts[localeKey].placeholder);
        });

        it('should have well formatted value', () => {
          const view = renderWithProps({
            value: adapter.date(testDate),
            format: 'DD',
          });

          expectFieldValue(view.getSectionsContainer(), localizedTexts[localeKey].value);
        });
      });
    });
  });
});
