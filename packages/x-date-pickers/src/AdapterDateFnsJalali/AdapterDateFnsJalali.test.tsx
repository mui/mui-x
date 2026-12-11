import * as React from 'react';
import { screen } from '@mui/internal-test-utils';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { DateTimeField } from '@mui/x-date-pickers/DateTimeField';
import { AdapterDateFnsJalali } from '@mui/x-date-pickers/AdapterDateFnsJalali';
import {
  createPickerRenderer,
  expectFieldValue,
  describeJalaliAdapter,
  buildFieldInteractions,
} from 'test/utils/pickers';
import { enUS } from 'date-fns/locale';
import { faIR } from 'date-fns-jalali/locale/fa-IR';
import type { AdapterFormats } from '@mui/x-date-pickers/models';
import { describe, it, expect } from 'vitest';

describe('<AdapterDateFnsJalali />', () => {
  describeJalaliAdapter(AdapterDateFnsJalali, {});

  describe('Adapter localization', () => {
    it('getCurrentLocaleCode: should return locale code', () => {
      const adapter = new AdapterDateFnsJalali({ locale: enUS });

      expect(adapter.getCurrentLocaleCode()).to.equal('en-US');
    });

    it('Formatting', () => {
      const adapter = new AdapterDateFnsJalali();

      const expectDate = (format: keyof AdapterFormats, expectedWithFaIR: string) => {
        const date = adapter.date('2020-02-01T23:44:00.000Z') as Date;

        expect(adapter.format(date, format)).to.equal(expectedWithFaIR);
      };

      expectDate('fullDate', '12-ام بهمن 1398');
      expectDate('keyboardDate', '1398/11/12');
      expectDate('keyboardDateTime12h', '1398/11/12 11:44 ب.ظ.');
      expectDate('keyboardDateTime24h', '1398/11/12 23:44');
    });

    it('formatNumber: should use the Latin digits of the formatted dates', () => {
      const adapter = new AdapterDateFnsJalali();

      expect(adapter.formatNumber('12')).to.equal('12');
    });
  });

  describe('Picker localization', () => {
    const testDate = '2018-05-15T09:35:00';
    const localizedTexts = {
      enUS: {
        placeholder: 'MM/DD/YYYY hh:mm aa',
        value: '02/25/1397 09:35 AM',
      },
      faIR: {
        placeholder: 'YYYY/MM/DD hh:mm aa',
        value: '1397/02/25 09:35 ق.ظ.',
      },
    };

    Object.keys(localizedTexts).forEach((localeKey) => {
      const localeObject = {
        faIR,
        enUS,
      }[localeKey];

      describe(`test with the "${localeKey}" locale`, () => {
        const { render, adapter } = createPickerRenderer({
          adapterName: 'date-fns-jalali',
          Adapter: AdapterDateFnsJalali,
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

    describe('week numbers', () => {
      const { render, adapter } = createPickerRenderer({
        adapterName: 'date-fns-jalali',
        Adapter: AdapterDateFnsJalali,
        locale: faIR,
      });

      // The day numbers use Latin digits, so the week numbers must use them too.
      it('should render the week numbers with the digits of the day numbers', () => {
        render(<DateCalendar displayWeekNumber referenceDate={adapter.date(testDate)} />);

        expect(screen.getByRole('gridcell', { name: '1' })).not.to.equal(null);
        const firstWeekNumber = screen.getAllByRole('rowheader')[0];
        expect(firstWeekNumber).to.have.text('6');
        expect(firstWeekNumber).to.have.attribute('aria-label', 'Week 6');
      });
    });
  });
});
