import type { Moment } from 'moment';
import moment from 'moment';
import momentTZ from 'moment-timezone';
import { DateTimeField } from '@mui/x-date-pickers/DateTimeField';
import { AdapterMoment } from '@mui/x-date-pickers/AdapterMoment';
import type { AdapterFormats, PickerValidDate } from '@mui/x-date-pickers/models';
import {
  createPickerRenderer,
  expectFieldValue,
  describeGregorianAdapter,
  TEST_DATE_ISO_STRING,
  buildFieldInteractions,
} from 'test/utils/pickers';
import 'moment/locale/ar';
import 'moment/locale/de';
import 'moment/locale/fr';
import 'moment/locale/ko';
import 'moment/locale/ru';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

describe('<AdapterMoment />', () => {
  const commonParams = {
    formatDateTime: 'YYYY-MM-DD HH:mm:ss',
    dateLibInstanceWithTimezoneSupport: momentTZ,
    setDefaultTimezone: momentTZ.tz.setDefault,
    getLocaleFromDate: (value: PickerValidDate) => (value as Moment).locale(),
    frenchLocale: 'fr',
  };

  moment.locale('en');

  describeGregorianAdapter(AdapterMoment, commonParams);

  moment.locale('en');

  // Makes sure that all the tests that do not use timezones works fine when dayjs do not support UTC / timezone.
  describeGregorianAdapter(AdapterMoment, {
    ...commonParams,
    prepareAdapter: (adapter) => {
      // @ts-expect-error Override the private timezone plugin probe to simulate Moment without the plugin.
      adapter.hasTimezonePlugin = () => false;
      // Makes sure that we don't run timezone related tests, that would not work.
      adapter.isTimezoneCompatible = false;
    },
  });

  describe('Adapter localization', () => {
    describe('English', () => {
      const adapter = new AdapterMoment({ locale: 'en' });
      const date = adapter.date(TEST_DATE_ISO_STRING) as Moment;

      it('getWeekArray: week should start on Monday', () => {
        const result = adapter.getWeekArray(date);
        expect(result[0][0].format('dd')).to.equal('Su');
      });

      it('is12HourCycleInCurrentLocale: should have meridiem', () => {
        expect(adapter.is12HourCycleInCurrentLocale()).to.equal(true);
      });

      it('parse: should have the right locale', () => {
        expect(adapter.parse('01/01/2020', 'MM/DD/YYYY')!.locale()).to.equal('en');
      });
    });

    describe('Russian', () => {
      const adapter = new AdapterMoment({ locale: 'ru' });
      const date = adapter.date(TEST_DATE_ISO_STRING) as Moment;

      beforeEach(() => {
        moment.locale('ru');
      });

      afterEach(() => {
        moment.locale('en');
      });

      it('getWeekArray: week should start on Monday', () => {
        const result = adapter.getWeekArray(date);
        expect(result[0][0].format('dd')).to.equal('пн');
      });

      it('is12HourCycleInCurrentLocale: should not have meridiem', () => {
        expect(adapter.is12HourCycleInCurrentLocale()).to.equal(false);
      });

      it('getCurrentLocaleCode: should return locale code', () => {
        expect(adapter.getCurrentLocaleCode()).to.equal('ru');
      });

      it('parse: should have the right locale', () => {
        expect(adapter.parse('01/01/2020', 'MM/DD/YYYY')!.locale()).to.equal('ru');
      });
    });

    describe('Korean', () => {
      const adapter = new AdapterMoment({ locale: 'ko' });

      beforeEach(() => {
        moment.locale('ko');
      });

      afterEach(() => {
        moment.locale('en');
      });

      it('parse: should have the right locale', () => {
        expect(adapter.parse('01/01/2020', 'MM/DD/YYYY')!.locale()).to.equal('ko');
      });
    });

    describe('Arabic', () => {
      const adapter = new AdapterMoment({ locale: 'ar' });

      it('formatNumber: should use the digits of the formatted dates', () => {
        const date = adapter.date('2020-02-12T23:44:00.000Z') as Moment;

        expect(adapter.format(date, 'dayOfMonth')).to.equal('١٢');
        expect(adapter.formatNumber('12')).to.equal('١٢');
      });
    });

    it('Formatting', () => {
      const adapter = new AdapterMoment({ locale: 'en' });
      const adapterRu = new AdapterMoment({ locale: 'ru' });

      const expectDate = (
        format: keyof AdapterFormats,
        expectedWithEn: string,
        expectedWithRu: string,
      ) => {
        const date = adapter.date('2020-02-01T23:44:00.000Z') as Moment;

        expect(adapter.format(date, format)).to.equal(expectedWithEn);
        expect(adapterRu.format(date, format)).to.equal(expectedWithRu);
      };

      expectDate('fullDate', 'Feb 1, 2020', '1 февр. 2020 г.');
      expectDate('keyboardDate', '02/01/2020', '01.02.2020');
      expectDate('keyboardDateTime12h', '02/01/2020 11:44 PM', '01.02.2020 11:44 вечера');
      expectDate('keyboardDateTime24h', '02/01/2020 23:44', '01.02.2020 23:44');
    });
  });

  describe('Picker localization', () => {
    const testDate = '2018-05-15T09:35:00';

    const localizedTexts = {
      en: {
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
      const localeObject = { code: localeKey };

      describe(`test with the locale "${localeKey}"`, () => {
        const { render, adapter } = createPickerRenderer({
          adapterName: 'moment',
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

    describe('test with the localized digits of the locale "ar"', () => {
      const { render, adapter } = createPickerRenderer({
        adapterName: 'moment',
        locale: { code: 'ar' },
      });

      const { renderWithProps } = buildFieldInteractions({
        render,
        Component: DateTimeField,
      });

      it('should keep a typed localized digit', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2018-05-15T21:35'),
          ampm: false,
          onChange,
        });

        await view.selectSection('minutes');
        await view.user.keyboard('٥');

        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 4, 15, 21, 5));
      });

      it('should select a month when the first letter of its name is typed', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2018-05-15T21:35'),
          format: 'DD MMMM YYYY',
          onChange,
        });

        await view.selectSection('month');
        // "سبتمبر" (September) is the only month name that starts with "س".
        await view.user.keyboard('س');

        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 8, 15, 21, 35));
      });

      it('should paste Latin and localized digits in a digit section', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2018-05-15T21:35'),
          ampm: false,
          onChange,
        });

        await view.selectSection('year');
        await view.user.paste('٢٠٢٠');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2020, 4, 15, 21, 35));

        await view.selectSection('year');
        await view.user.paste('2021');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2021, 4, 15, 21, 35));
        expect(view.getSection(2)).to.have.text('٢٠٢١');
      });

      it('should respect the leading zeros of a typed year', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2018-05-15T21:35'),
          format: 'DD/MM/YYYY',
          shouldRespectLeadingZeros: true,
          onChange,
        });

        await view.selectSection('year');
        await view.user.keyboard('2');

        expect(view.getSection(2)).to.have.text('٠٠٠٢');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime('0002-05-15T21:35:00');
      });

      it('should select a week day when its number is typed', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2018-05-15'),
          format: 'dddd DD/MM/YYYY',
          onChange,
        });

        await view.selectSection('weekDay');
        // The week of "ar" starts on Saturday, so the third day is Monday.
        await view.user.keyboard('3');

        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 4, 14));
      });

      it('should paste a month name in a month name section', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2018-05-15T21:35'),
          format: 'DD MMMM YYYY',
          onChange,
        });

        await view.selectSection('month');
        await view.user.paste('سبتمبر');

        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 8, 15, 21, 35));
      });
    });
  });

  it('should use moment custom instance if provided', () => {
    const spiedInstance = vi.fn(moment);

    const adapter = new AdapterMoment({ instance: spiedInstance as unknown as typeof moment });
    adapter.date()!;
    expect(spiedInstance.mock.calls.length).to.equal(1);
  });

  describe('custom instance locale', () => {
    // Mimics a second moment copy (e.g. moment-jalaali in a Vite build) with its own locales.
    const instance = Object.assign(vi.fn(moment), {
      locale: () => 'ru',
      localeData: () => moment.localeData('ru'),
    }) as unknown as typeof moment;

    it('getCurrentLocaleCode: should read the global locale from the instance', () => {
      const adapter = new AdapterMoment({ instance });
      expect(adapter.getCurrentLocaleCode()).to.equal('ru');
    });

    it('is12HourCycleInCurrentLocale and expandFormat: should read the locale data from the instance', () => {
      const adapter = new AdapterMoment({ locale: 'en', instance });
      expect(adapter.is12HourCycleInCurrentLocale()).to.equal(false);
      expect(adapter.expandFormat('LT')).to.equal('H:mm');
    });

    it('should read the locale from the moment import when the instance has no locale methods', () => {
      // The v6 docs passed `moment.utc` as the instance to use UTC dates.
      const adapter = new AdapterMoment({ instance: moment.utc as unknown as typeof moment });
      expect(adapter.getCurrentLocaleCode()).to.equal(moment.locale());
      expect(adapter.expandFormat('LT')).to.equal(moment.localeData().longDateFormat('LT'));
      expect(adapter.formatNumber('12')).to.equal(moment.localeData().postformat('12'));
    });
  });
});
