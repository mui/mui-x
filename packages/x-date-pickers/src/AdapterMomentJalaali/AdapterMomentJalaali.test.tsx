import moment from 'moment';
import type { Moment } from 'moment-jalaali';
import jMoment from 'moment-jalaali';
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
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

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
  });
});
