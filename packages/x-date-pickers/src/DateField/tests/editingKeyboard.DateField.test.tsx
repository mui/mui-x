import { DateField } from '@mui/x-date-pickers/DateField';
import { buildFieldInteractions, createPickerRenderer, expectFieldValue } from 'test/utils/pickers';
import { describeAdapters } from 'test/utils/pickers/describeAdapters';
import { vi, describe, it, expect } from 'vitest';

describe('<DateField /> - Editing Keyboard', () => {
  describeAdapters('key: ArrowDown', DateField, ({ adapter, testFieldKeyPress }) => {
    it("should set the year to today's value when no value is provided (ArrowDown)", async () => {
      await testFieldKeyPress({
        format: adapter.formats.year,
        key: 'ArrowDown',
        expectedValue: '2022',
      });
    });

    it('should decrement the year when a value is provided', async () => {
      await testFieldKeyPress({
        format: adapter.formats.year,
        defaultValue: adapter.date(),
        key: 'ArrowDown',
        expectedValue: '2021',
      });
    });

    it('should set the month to December when no value is provided', async () => {
      await testFieldKeyPress({
        format: adapter.formats.month,
        key: 'ArrowDown',
        expectedValue: 'December',
      });
    });

    it('should decrement the month when a value is provided', async () => {
      await testFieldKeyPress({
        format: adapter.formats.month,
        defaultValue: adapter.date(),
        key: 'ArrowDown',
        expectedValue: 'May',
      });
    });

    it('should go to the last month of the current year when a value in January is provided', async () => {
      await testFieldKeyPress({
        format: `${adapter.formats.month} ${adapter.formats.year}`,
        defaultValue: adapter.date('2022-01-15'),
        key: 'ArrowDown',
        expectedValue: 'December 2022',
      });
    });

    it('should set the day to 31 when no value is provided', async () => {
      await testFieldKeyPress({
        format: adapter.formats.dayOfMonth,
        key: 'ArrowDown',
        expectedValue: '31',
      });
    });

    it('should decrement the day when a value is provided', async () => {
      await testFieldKeyPress({
        format: adapter.formats.dayOfMonth,
        defaultValue: adapter.date(),
        key: 'ArrowDown',
        expectedValue: '14',
      });
    });

    it('should decrement the month and keep the day when the new month has fewer days', async () => {
      await testFieldKeyPress({
        format: `${adapter.formats.month} ${adapter.formats.dayOfMonth}`,
        defaultValue: adapter.date('2022-05-31'),
        key: 'ArrowDown',
        expectedValue: 'April 31',
      });
    });

    it('should go to the last day of the current month when a value in the first day of the month is provided', async () => {
      await testFieldKeyPress({
        format: `${adapter.formats.month} ${adapter.formats.dayOfMonth}`,
        defaultValue: adapter.date('2022-06-01'),
        key: 'ArrowDown',
        expectedValue: 'June 30',
        selectedSection: 'day',
      });
    });

    it('should not edit the value when props.readOnly = true and no value is provided (ArrowDown)', async () => {
      await testFieldKeyPress({
        format: adapter.formats.year,
        readOnly: true,
        key: 'ArrowDown',
        expectedValue: 'YYYY',
      });
    });

    it('should not edit the value when props.readOnly = true and a value is provided (ArrowDown)', async () => {
      await testFieldKeyPress({
        format: adapter.formats.year,
        defaultValue: adapter.date(),
        readOnly: true,
        key: 'ArrowDown',
        expectedValue: '2022',
      });
    });
  });

  describeAdapters('key: ArrowUp', DateField, ({ adapter, testFieldKeyPress }) => {
    it("should set the year to today's value when no value is provided (ArrowUp)", async () => {
      await testFieldKeyPress({
        format: adapter.formats.year,
        key: 'ArrowUp',
        expectedValue: '2022',
      });
    });

    it('should increment the year when a value is provided', async () => {
      await testFieldKeyPress({
        format: adapter.formats.year,
        defaultValue: adapter.date(),
        key: 'ArrowUp',
        expectedValue: '2023',
      });
    });

    it('should set the month to January when no value is provided', async () => {
      await testFieldKeyPress({
        format: adapter.formats.month,
        key: 'ArrowUp',
        expectedValue: 'January',
      });
    });

    it('should increment the month when a value is provided', async () => {
      await testFieldKeyPress({
        format: adapter.formats.month,
        defaultValue: adapter.date(),
        key: 'ArrowUp',
        expectedValue: 'July',
      });
    });

    it('should go to the first month of the current year when a value in December is provided', async () => {
      await testFieldKeyPress({
        format: `${adapter.formats.month} ${adapter.formats.year}`,
        defaultValue: adapter.date('2022-12-15'),
        key: 'ArrowUp',
        expectedValue: 'January 2022',
      });
    });

    it('should set the day 1 when no value is provided', async () => {
      await testFieldKeyPress({
        format: adapter.formats.dayOfMonth,
        key: 'ArrowUp',
        expectedValue: '01',
      });
    });

    it('should increment the day when a value is provided', async () => {
      await testFieldKeyPress({
        format: adapter.formats.dayOfMonth,
        defaultValue: adapter.date(),
        key: 'ArrowUp',
        expectedValue: '16',
      });
    });

    it('should increment the month and keep the day when the new month has fewer days', async () => {
      await testFieldKeyPress({
        format: `${adapter.formats.month} ${adapter.formats.dayOfMonth}`,
        defaultValue: adapter.date('2022-05-31'),
        key: 'ArrowUp',
        expectedValue: 'June 31',
      });
    });

    it('should go to the first day of the current month when a value in the last day of the month is provided', async () => {
      await testFieldKeyPress({
        format: `${adapter.formats.month} ${adapter.formats.dayOfMonth}`,
        defaultValue: adapter.date('2022-06-30'),
        key: 'ArrowUp',
        expectedValue: 'June 01',
        selectedSection: 'day',
      });
    });

    it('should move the date to the next week day when the format has a day', async () => {
      await testFieldKeyPress({
        format: `${adapter.formats.weekday} ${adapter.formats.dayOfMonth} ${adapter.formats.month} ${adapter.formats.year}`,
        defaultValue: adapter.date('2022-06-15'),
        key: 'ArrowUp',
        expectedValue: 'Thursday 16 June 2022',
        selectedSection: 'weekDay',
      });
    });

    it('should not edit the value when props.readOnly = true and no value is provided (ArrowUp)', async () => {
      await testFieldKeyPress({
        format: adapter.formats.year,
        readOnly: true,
        key: 'ArrowUp',
        expectedValue: 'YYYY',
      });
    });

    it('should not edit the value when props.readOnly = true and a value is provided (ArrowUp)', async () => {
      await testFieldKeyPress({
        format: adapter.formats.year,
        defaultValue: adapter.date(),
        readOnly: true,
        key: 'ArrowUp',
        expectedValue: '2022',
      });
    });
  });

  describeAdapters('key: Delete', DateField, ({ adapter, testFieldKeyPress, renderWithProps }) => {
    it('should clear the selected section when only this section is completed', async () => {
      const view = renderWithProps({
        format: `${adapter.formats.month} ${adapter.formats.year}`,
      });

      await view.selectSection('month');

      // Set a value for the "month" section
      await view.pressKey('j');
      expectFieldValue(view.getSectionsContainer(), 'January YYYY');

      await view.user.keyboard('{Delete}');
      expectFieldValue(view.getSectionsContainer(), 'MMMM YYYY');
    });

    it('should clear the selected section when all sections are completed', async () => {
      await testFieldKeyPress({
        format: `${adapter.formats.month} ${adapter.formats.year}`,
        defaultValue: adapter.date(),
        key: 'Delete',
        expectedValue: 'MMMM 2022',
      });
    });

    it('should clear all the sections when all sections are selected and all sections are completed', async () => {
      const view = renderWithProps({
        format: `${adapter.formats.month} ${adapter.formats.year}`,
        defaultValue: adapter.date(),
      });

      await view.selectSection('month');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      await view.user.keyboard('{Delete}');
      expectFieldValue(view.getSectionsContainer(), 'MMMM YYYY');
    });

    it('should clear all the sections when all sections are selected and not all sections are completed', async () => {
      const view = renderWithProps({
        format: `${adapter.formats.month} ${adapter.formats.year}`,
      });

      await view.selectSection('month');

      // Set a value for the "month" section
      await view.pressKey('j');
      expectFieldValue(view.getSectionsContainer(), 'January YYYY');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      await view.user.keyboard('{Delete}');
      expectFieldValue(view.getSectionsContainer(), 'MMMM YYYY');
    });

    it('should not keep query after typing again on a cleared section', async () => {
      const view = renderWithProps({
        format: adapter.formats.year,
      });

      await view.selectSection('year');

      await view.pressKey('2');
      expectFieldValue(view.getSectionsContainer(), '0002');

      await view.user.keyboard('[Delete]');
      expectFieldValue(view.getSectionsContainer(), 'YYYY');

      await view.pressKey('2');
      expectFieldValue(view.getSectionsContainer(), '0002');
    });

    it('should not clear the sections when props.readOnly = true', async () => {
      await testFieldKeyPress({
        format: adapter.formats.year,
        defaultValue: adapter.date(),
        readOnly: true,
        key: 'Delete',
        expectedValue: '2022',
      });
    });

    it('should not call `onChange` when clearing all sections and both dates are already empty', async () => {
      const onChange = vi.fn();

      const view = renderWithProps({
        format: `${adapter.formats.month} ${adapter.formats.year}`,
        onChange,
      });

      await view.selectSection('month');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      await view.user.keyboard('{Delete}');
      expect(onChange.mock.calls.length).to.equal(0);
    });

    it('should call `onChange` when clearing the first section', async () => {
      const onChange = vi.fn();

      const view = renderWithProps({
        format: `${adapter.formats.month} ${adapter.formats.year}`,
        defaultValue: adapter.date(),
        onChange,
      });

      await view.selectSection('month');

      await view.user.keyboard('[Delete]');
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).to.equal(null);

      await view.user.keyboard('[ArrowRight][Delete]');

      expect(onChange.mock.calls.length).to.equal(1);
    });

    it('should not call `onChange` if the section is already empty', async () => {
      const onChange = vi.fn();

      const view = renderWithProps({
        format: `${adapter.formats.month} ${adapter.formats.year}`,
        defaultValue: adapter.date(),
        onChange,
      });

      await view.selectSection('month');

      await view.user.keyboard('[Delete]');
      expect(onChange.mock.calls.length).to.equal(1);

      await view.user.keyboard('[Delete]');
      expect(onChange.mock.calls.length).to.equal(1);
    });
  });

  describeAdapters('key: PageUp', DateField, ({ adapter, testFieldKeyPress }) => {
    describe('day section (PageUp)', () => {
      it('should set day to minimal when no value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.dayOfMonth,
          key: 'PageUp',
          expectedValue: '01',
        });
      });

      it('should increment day by 5 when value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.dayOfMonth,
          defaultValue: adapter.date('2022-01-15'),
          key: 'PageUp',
          expectedValue: '20',
        });
      });

      it('should flip day field when value is higher than 27', async () => {
        await testFieldKeyPress({
          format: adapter.formats.dayOfMonth,
          defaultValue: adapter.date('2022-01-28'),
          key: 'PageUp',
          expectedValue: '02',
        });
      });
    });

    describe('weekday section (PageUp)', () => {
      it('should set weekday to Sunday when no value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.weekday,
          key: 'PageUp',
          expectedValue: 'Sunday',
        });
      });

      it('should increment weekday by 5 when value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.weekday,
          defaultValue: adapter.date('2024-06-03'),
          key: 'PageUp',
          expectedValue: 'Saturday',
        });
      });

      it('should flip weekday field when value is higher than 3', async () => {
        await testFieldKeyPress({
          format: adapter.formats.weekday,
          defaultValue: adapter.date('2024-06-07'),
          key: 'PageUp',
          expectedValue: 'Wednesday',
        });
      });
    });

    describe('month section (PageUp)', () => {
      it('should set month to January when no value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.month,
          key: 'PageUp',
          expectedValue: 'January',
        });
      });

      it('should increment month by 5 when value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.month,
          defaultValue: adapter.date('2022-01-15'),
          key: 'PageUp',
          expectedValue: 'June',
        });
      });

      it('should flip month field when value is higher than 7', async () => {
        await testFieldKeyPress({
          format: adapter.formats.month,
          defaultValue: adapter.date('2022-08-15'),
          key: 'PageUp',
          expectedValue: 'January',
        });
      });
    });

    describe('year section (PageUp)', () => {
      it('should set year to current year when no value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.year,
          key: 'PageUp',
          expectedValue: new Date().getFullYear().toString(),
        });
      });

      it('should increment year by 5 when value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.year,
          defaultValue: adapter.date('2022-01-15'),
          key: 'PageUp',
          expectedValue: '2027',
        });
      });

      it('should flip year field when value is higher than 9995', async () => {
        await testFieldKeyPress({
          format: adapter.formats.year,
          defaultValue: adapter.date('9996-01-15'),
          key: 'PageUp',
          expectedValue: '0001',
        });
      });
    });
  });

  describeAdapters('key: PageDown', DateField, ({ adapter, testFieldKeyPress }) => {
    describe('day section (PageDown)', () => {
      it('should set day to maximal when no value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.dayOfMonth,
          key: 'PageDown',
          expectedValue: '31',
        });
      });

      it('should decrement day by 5 when value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.dayOfMonth,
          defaultValue: adapter.date('2022-01-15'),
          key: 'PageDown',
          expectedValue: '10',
        });
      });

      it('should flip day field when value is lower than 5', async () => {
        await testFieldKeyPress({
          format: adapter.formats.dayOfMonth,
          defaultValue: adapter.date('2022-01-04'),
          key: 'PageDown',
          expectedValue: '30',
        });
      });
    });

    describe('weekday section (PageDown)', () => {
      it('should set weekday to Saturday when no value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.weekday,
          key: 'PageDown',
          expectedValue: 'Saturday',
        });
      });

      it('should decrement weekday by 5 when value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.weekday,
          defaultValue: adapter.date('2024-06-22'),
          key: 'PageDown',
          expectedValue: 'Monday',
        });
      });

      it('should flip weekday field when value is lower than 5', async () => {
        await testFieldKeyPress({
          format: adapter.formats.weekday,
          defaultValue: adapter.date('2024-06-23'),
          key: 'PageDown',
          expectedValue: 'Tuesday',
        });
      });
    });

    describe('month section (PageDown)', () => {
      it('should set month to December when no value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.month,
          key: 'PageDown',
          expectedValue: 'December',
        });
      });

      it('should decrement month by 5 when value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.month,
          defaultValue: adapter.date('2022-10-15'),
          key: 'PageDown',
          expectedValue: 'May',
        });
      });

      it('should flip month field when value is lower than 5', async () => {
        await testFieldKeyPress({
          format: adapter.formats.month,
          defaultValue: adapter.date('2022-04-15'),
          key: 'PageDown',
          expectedValue: 'November',
        });
      });
    });

    describe('year section (PageDown)', () => {
      it('should set year to current year when no value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.year,
          key: 'PageDown',
          expectedValue: new Date().getFullYear().toString(),
        });
      });

      it('should decrement year by 5 when value is provided', async () => {
        await testFieldKeyPress({
          format: adapter.formats.year,
          defaultValue: adapter.date('2022-01-15'),
          key: 'PageDown',
          expectedValue: '2017',
        });
      });

      it('should flip year field when value is lower than 5', async () => {
        await testFieldKeyPress({
          format: adapter.formats.year,
          defaultValue: adapter.date('0003-01-15'),
          key: 'PageDown',
          expectedValue: adapter.lib === 'dayjs' ? '1898' : '9998',
        });
      });
    });
  });

  describe('Dates predating the timezone standardization - Dayjs', () => {
    const { render, adapter } = createPickerRenderer({ adapterName: 'dayjs' });
    const { renderWithProps } = buildFieldInteractions({ render, Component: DateField });

    // `getDaysInMonth` used to return `1` on those dates, which is the maximum the day section is
    // clamped to when editing it with the arrows. The day was stuck on `01`.
    // See https://github.com/mui/mui-x/issues/23301
    it('should increment the day of the month with the arrows', async () => {
      const view = renderWithProps({
        defaultValue: adapter.setYear(adapter.date('2026-08-15T12:30:00', 'Asia/Kolkata')!, 1883),
        format: 'MM/DD/YYYY',
        timezone: 'Asia/Kolkata',
      });

      await view.selectSection('day');

      await view.user.keyboard('{ArrowUp}');
      expectFieldValue(view.getSectionsContainer(), '08/16/1883');

      await view.user.keyboard('{ArrowUp}');
      expectFieldValue(view.getSectionsContainer(), '08/17/1883');
    });
  });
});
