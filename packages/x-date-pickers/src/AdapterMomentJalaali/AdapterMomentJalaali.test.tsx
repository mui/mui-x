import moment from 'moment';
import type { Moment } from 'moment-jalaali';
import jMoment from 'moment-jalaali';
import { DateField } from '@mui/x-date-pickers/DateField';
import { DateTimeField } from '@mui/x-date-pickers/DateTimeField';
import { AdapterMomentJalaali } from '@mui/x-date-pickers/AdapterMomentJalaali';
import {
  createPickerRenderer,
  expectFieldValue,
  describeJalaliAdapter,
  buildFieldInteractions,
} from 'test/utils/pickers';
import type { AdapterFormats } from '@mui/x-date-pickers/models';
import 'moment/locale/fa';
import { vi, describe, it, expect, beforeAll, afterAll } from 'vitest';

describe('<AdapterMomentJalaali />', () => {
  describeJalaliAdapter(AdapterMomentJalaali, {
    before: () => {
      jMoment.loadPersian({ dialect: 'persian-modern', usePersianDigits: true });
    },
    after: () => {
      moment.locale('en');
    },
  });

  describe('Adapter localization', () => {
    beforeAll(() => {
      jMoment.loadPersian({ dialect: 'persian-modern', usePersianDigits: true });
    });

    afterAll(() => {
      moment.locale('en');
    });

    it('Formatting', () => {
      const adapter = new AdapterMomentJalaali();

      const expectDate = (format: keyof AdapterFormats, expectedWithFaIR: string) => {
        const date = adapter.date('2020-02-01T23:44:00.000Z') as Moment;

        expect(adapter.format(date, format)).to.equal(expectedWithFaIR);
      };

      expectDate('fullDate', '۱۳۹۸، بهمن ۱۲');
      expectDate('normalDateWithWeekday', 'شنبه، ۱۲ بهمن');
      expectDate('keyboardDate', '۱۳۹۸/۱۱/۱۲');
      expectDate('keyboardDateTime12h', '۱۳۹۸/۱۱/۱۲ ۱۱:۴۴ ب.ظ');
      expectDate('keyboardDateTime24h', '۱۳۹۸/۱۱/۱۲ ۲۳:۴۴');
    });

    it('formatNumber: should use Persian digits with `usePersianDigits`', () => {
      const adapter = new AdapterMomentJalaali();

      expect(adapter.formatNumber('12')).to.equal('۱۲');
    });

    it('should use the 24-hour time formats of fa', () => {
      // Mimics a moment copy without the full `fa` locale, which has the 12-hour default `LT` and `LTS`.
      const instance = Object.assign(vi.fn(jMoment), {
        localeData: () => moment.localeData('en'),
      }) as unknown as typeof jMoment;
      const adapter = new AdapterMomentJalaali({ instance });

      expect(adapter.is12HourCycleInCurrentLocale()).to.equal(false);
      expect(adapter.expandFormat('LT')).to.equal('HH:mm');
      expect(adapter.expandFormat('LTS')).to.equal('HH:mm:ss');
    });
  });

  describe('Adapter localization without `usePersianDigits`', () => {
    beforeAll(() => {
      jMoment.loadPersian();
    });

    afterAll(() => {
      moment.locale('en');
    });

    it('formatNumber: should use the digits of the formatted dates', () => {
      const adapter = new AdapterMomentJalaali();
      const date = adapter.date('2020-02-01T23:44:00.000Z') as Moment;

      expect(adapter.format(date, 'dayOfMonth')).to.equal('12');
      expect(adapter.formatNumber('12')).to.equal('12');
    });

    // moment-jalaali throws in the leap-year check of Esfand when the year is out of its range.
    it('parse: should return an invalid date when the year is out of the moment-jalaali range', () => {
      const adapter = new AdapterMomentJalaali();

      expect(adapter.isValid(adapter.parse('9999/12/14', 'jYYYY/jMM/jDD'))).to.equal(false);
    });
  });

  describe('Adapter localization with another global locale', () => {
    afterAll(() => {
      moment.locale('en');
    });

    // The adapter formats with `fa`, so it must also parse with `fa`.
    it('parse: should not use the global locale', () => {
      const format = 'jDD jMMMM jYYYY';

      jMoment.loadPersian();
      moment.locale('en');
      expect(new AdapterMomentJalaali().parse('25 فروردین 1397', format)).toEqualDateTime(
        '2018-04-14T00:00:00',
      );

      jMoment.loadPersian({ usePersianDigits: true });
      moment.locale('en');
      const adapter = new AdapterMomentJalaali();
      expect(adapter.parse('25 فروردین 1397', format)).toEqualDateTime('2018-04-14T00:00:00');
      expect(adapter.parse('۲۵ فروردین ۱۳۹۷', format)).toEqualDateTime('2018-04-14T00:00:00');
    });
  });

  describe('Picker localization', () => {
    beforeAll(() => {
      jMoment.loadPersian();
    });

    afterAll(() => {
      moment.locale('en');
    });

    const testDate = '2018-05-15T09:35:00';
    const localizedTexts = {
      fa: {
        placeholder: 'YYYY/MM/DD hh:mm',
        value: '1397/02/25 09:35',
      },
    };

    Object.keys(localizedTexts).forEach((localeKey) => {
      const localeObject = { code: localeKey };

      describe(`test with the locale "${localeKey}"`, () => {
        const { render, adapter } = createPickerRenderer({
          adapterName: 'moment-jalaali',
          Adapter: AdapterMomentJalaali,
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

        it('should select a month name when the month number is typed', async () => {
          const onChange = vi.fn();
          const view = renderWithProps({
            defaultValue: adapter.date(testDate),
            format: 'jDD jMMMM jYYYY',
            onChange,
          });

          await view.selectSection('month');
          await view.user.keyboard('5');

          // "امرداد" is the fifth Jalaali month.
          expect(view.getSection(1)).to.have.text('امرداد');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 7, 16, 9, 35));
        });
      });
    });
  });

  describe('Field editing with Persian digits', () => {
    beforeAll(() => {
      jMoment.loadPersian({ dialect: 'persian-modern', usePersianDigits: true });
    });

    afterAll(() => {
      moment.locale('en');
    });

    const { render, adapter } = createPickerRenderer({
      adapterName: 'moment-jalaali',
      Adapter: AdapterMomentJalaali,
    });

    const { renderWithProps } = buildFieldInteractions({ render, Component: DateTimeField });
    const { renderWithProps: renderDateField } = buildFieldInteractions({
      render,
      Component: DateField,
    });

    // The sections hold Persian digits, but moment-jalaali only parses Latin digits.
    it('should publish a valid date when a section is edited with the keyboard', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        defaultValue: adapter.date('2018-05-15T21:35:00'),
        ampm: false,
        onChange,
      });

      await view.selectSection('day');
      await view.user.keyboard('{ArrowDown}');

      expectFieldValue(view.getSectionsContainer(), '۱۳۹۷/۰۲/۲۴ ۲۱:۳۵');
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-14T21:35:00');
    });

    it('should publish the typed Persian digits', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        defaultValue: adapter.date('2018-05-15T21:35:00'),
        ampm: false,
        onChange,
      });

      await view.selectSection('minutes');
      await view.user.keyboard('۴۲');

      expectFieldValue(view.getSectionsContainer(), '۱۳۹۷/۰۲/۲۵ ۲۱:۴۲');
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-15T21:42:00');
    });

    // The field gives `parse` Latin digits for the year and for the sections without leading zeros in the format.
    it('should publish a valid date in a year-only field', async () => {
      const onChange = vi.fn();
      const view = renderDateField({
        defaultValue: adapter.date('2018-05-15T00:00:00'),
        format: 'jYYYY',
        onChange,
      });

      await view.selectSection('year');
      await view.user.keyboard('{ArrowUp}');

      expectFieldValue(view.getSectionsContainer(), '۱۳۹۸');
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2019-05-15T00:00:00');
    });

    it('should publish a valid date in a field without leading zeros', async () => {
      const onChange = vi.fn();
      const view = renderDateField({
        defaultValue: adapter.date('2018-05-15T00:00:00'),
        format: 'jYYYY/jM/jD',
        onChange,
      });

      await view.selectSection('day');
      await view.user.keyboard('{ArrowDown}');

      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2018-05-14T00:00:00');
    });

    it('should publish an invalid date when the year is out of the moment-jalaali range', async () => {
      const onChange = vi.fn();
      // 1402/12/14, an Esfand date.
      const view = renderDateField({
        defaultValue: adapter.date('2024-03-04T00:00:00'),
        onChange,
      });

      await view.selectSection('year');
      await view.user.keyboard('{End}');

      expectFieldValue(view.getSectionsContainer(), '۹۹۹۹/۱۲/۱۴');
      expect(onChange.mock.lastCall?.[1].validationError).to.equal('invalidDate');
    });
  });
});
