import { eu } from 'date-fns/locale/eu';
import moment from 'moment';
import { DateField } from '@mui/x-date-pickers/DateField';
import type { DateFieldProps } from '@mui/x-date-pickers/DateField';
import { AdapterLuxon } from '@mui/x-date-pickers/AdapterLuxon';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { act, fireEvent, waitFor } from '@mui/internal-test-utils';
import {
  buildFieldInteractions,
  createPickerRenderer,
  expectFieldValue,
  getCleanedSelectedContent,
} from 'test/utils/pickers';
import { describeAdapters } from 'test/utils/pickers/describeAdapters';
import { vi, describe, it, expect, afterAll } from 'vitest';
import 'moment/locale/ar';

const firePasteEvent = async (element: HTMLElement, pastedValue: string) => {
  const clipboardEvent = new window.Event('paste', {
    bubbles: true,
    cancelable: true,
    composed: true,
  });

  // @ts-expect-error The synthetic Event supplies clipboardData, which only ClipboardEvent declares.
  clipboardEvent.clipboardData = {
    getData: () => pastedValue,
  };
  let canContinue = true;
  await act(() => {
    // canContinue is `false` if default have been prevented
    canContinue = element.dispatchEvent(clipboardEvent);
  });
  if (!canContinue) {
    return;
  }

  fireEvent.input(element, { target: { textContent: pastedValue } });
};

describe('<DateField /> - Editing', () => {
  describeAdapters(
    'value props (value, defaultValue, onChange)',
    DateField,
    ({ adapter, renderWithProps }) => {
      it('should call the onChange callback when the value is updated but should not change the displayed value if the value is controlled', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          value: adapter.date('2022-06-04'),
          onChange,
        });

        await view.selectSection('year');

        await view.pressKey('ArrowUp');
        expectFieldValue(view.getSectionsContainer(), '06/04/2022');

        expect(onChange.mock.calls.length).to.equal(1);
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2023, 5, 4));
      });

      it('should call the onChange callback when the value is updated and should change the displayed value if the value is not controlled', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2022-06-04'),
          onChange,
        });

        await view.selectSection('year');

        await view.pressKey('ArrowUp');
        expectFieldValue(view.getSectionsContainer(), '06/04/2023');

        expect(onChange.mock.calls.length).to.equal(1);
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2023, 5, 4));
      });

      it('should not call the onChange callback before filling the last section when starting from a null value', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          value: null,
          onChange,
          format: `${adapter.formats.dayOfMonth} ${adapter.formats.monthShort}`,
        });

        await view.selectSection('day');

        await view.pressKey('4');
        expect(onChange.mock.calls.length).to.equal(0);
        expectFieldValue(view.getSectionsContainer(), '04 MMMM');

        await view.pressKey('S');
        // // We reset the value displayed because the `onChange` callback did not update the controlled value.
        expect(onChange.mock.calls.length).to.equal(1);
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 8, 4));
        await waitFor(() => {
          expectFieldValue(view.getSectionsContainer(), 'DD MMMM');
        });
      });
    },
  );

  describeAdapters('Disabled field', DateField, ({ renderWithProps }) => {
    it('should not allow key editing on disabled field', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        onChange,
        disabled: true,
      });

      const keys = [
        'ArrowUp',
        'ArrowDown',
        'PageUp',
        'PageDown',
        'Home',
        'End',
        'Delete',
        'ArrowLeft',
        'ArrowRight',
      ];

      await view.selectSection('month');

      for (const key of keys) {
        // eslint-disable-next-line no-await-in-loop
        await view.pressKey(key);
        expectFieldValue(view.getSectionsContainer(), 'MM/DD/YYYY');
        expect(onChange.mock.calls.length).to.equal(0);
      }

      // digit key press
      await view.user.keyboard('2');
      expectFieldValue(view.getSectionsContainer(), 'MM/DD/YYYY');
    });
  });

  describeAdapters('Digit editing', DateField, ({ adapter, testFieldChange, renderWithProps }) => {
    it('should set the day to the digit pressed when no digit no value is provided', async () => {
      await testFieldChange({
        format: adapter.formats.dayOfMonth,
        keyStrokes: [{ value: '1', expected: '01' }],
      });
    });

    it('should concatenate the digit pressed to the current section value if the output is valid (digit format)', async () => {
      await testFieldChange({
        format: adapter.formats.dayOfMonth,
        defaultValue: adapter.date('2022-06-01'),
        keyStrokes: [
          { value: '1', expected: '01' },
          { value: '1', expected: '11' },
        ],
      });
    });

    it('should set the day to the digit pressed if the concatenated value exceeds the maximum value for the section when a value is provided (digit format)', async () => {
      await testFieldChange({
        format: adapter.formats.dayOfMonth,
        defaultValue: adapter.date('2022-06-04'),
        keyStrokes: [{ value: '1', expected: '01' }],
      });
    });

    it('should concatenate the digit pressed to the current section value if the output is valid (letter format)', async () => {
      await testFieldChange({
        format: adapter.formats.month,
        defaultValue: adapter.date('2022-02-01'),
        keyStrokes: [
          { value: '1', expected: 'January' },
          { value: '1', expected: 'November' },
        ],
      });
    });

    it('should set the day to the digit pressed if the concatenated value exceeds the maximum value for the section when a value is provided (letter format)', async () => {
      await testFieldChange({
        format: adapter.formats.month,
        defaultValue: adapter.date('2022-06-01'),
        keyStrokes: [{ value: '1', expected: 'January' }],
      });
    });

    it('should support 2-digits year format', async () => {
      await testFieldChange({
        // This format is not present in any of the adapter formats
        format: adapter.lib.includes('moment') || adapter.lib.includes('dayjs') ? 'YY' : 'yy',
        keyStrokes: [
          // 1st year: 22
          { value: '2', expected: '02' },
          { value: '2', expected: '22' },
          // 2nd year: 32
          { value: '3', expected: '03' },
          { value: '2', expected: '32' },
          // 3rd year: 00
          { value: '0', expected: '00' },
        ],
      });
    });

    it('should support 2-digits year format when a value is provided', async () => {
      await testFieldChange({
        // This format is not present in any of the adapter formats
        format: adapter.lib.includes('moment') || adapter.lib.includes('dayjs') ? 'YY' : 'yy',
        defaultValue: adapter.date('2022-06-04'),
        keyStrokes: [
          { value: '2', expected: '02' },
          { value: '2', expected: '22' },
          { value: '3', expected: '03' },
        ],
      });
    });

    it('should support 4-digits year format', async () => {
      await testFieldChange({
        format: adapter.formats.year,
        keyStrokes: [
          { value: '2', expected: '0002' },
          { value: '0', expected: '0020' },
          { value: '2', expected: '0202' },
          { value: '2', expected: '2022' },
          { value: '2', expected: '0002' },
          { value: '0', expected: '0020' },
          { value: '2', expected: '0202' },
          { value: '3', expected: '2023' },
        ],
      });
    });

    it('should support 4-digits year format when a value is provided', async () => {
      await testFieldChange({
        format: adapter.formats.year,
        defaultValue: adapter.date('2022-06-04'),
        keyStrokes: [
          { value: '2', expected: '0002' },
          { value: '0', expected: '0020' },
          { value: '2', expected: '0202' },
          { value: '2', expected: '2022' },
          { value: '2', expected: '0002' },
          { value: '0', expected: '0020' },
          { value: '2', expected: '0202' },
          { value: '3', expected: '2023' },
        ],
      });
    });

    it('should support month without trailing zeros format', async () => {
      await testFieldChange({
        format: 'M', // This format is not present in any of the adapter formats
        keyStrokes: [
          { value: '1', expected: '1' },
          { value: '1', expected: '11' },
          { value: '2', expected: '2' },
        ],
        shouldRespectLeadingZeros: true,
      });
    });

    // Luxon doesn't have any day format with a letter suffix
    it.skipIf(adapter.lib === 'luxon')('should support day with letter suffix', async () => {
      await testFieldChange({
        format: adapter.lib === 'date-fns' ? 'do' : 'Do',
        keyStrokes: [
          { value: '1', expected: '1st' },
          { value: '2', expected: '12th' },
          { value: '2', expected: '2nd' },
        ],
      });
    });

    it('should respect leading zeros when shouldRespectLeadingZeros = true', async () => {
      await testFieldChange({
        format: ['luxon', 'date-fns'].includes(adapter.lib) ? 'd' : 'D',
        shouldRespectLeadingZeros: true,
        keyStrokes: [
          { value: '1', expected: '1' },
          { value: '2', expected: '12' },
          { value: '2', expected: '2' },
        ],
      });
    });

    it('should not respect leading zeros when shouldRespectLeadingZeros = false', async () => {
      await testFieldChange({
        format: ['luxon', 'date-fns'].includes(adapter.lib) ? 'd' : 'D',
        shouldRespectLeadingZeros: false,
        keyStrokes: [
          { value: '1', expected: '01' },
          { value: '2', expected: '12' },
          { value: '2', expected: '02' },
        ],
      });
    });

    it('should preserve the day when changing the year and then the month of a leap day', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        defaultValue: adapter.date('2024-02-29T17:23:00'),
        onChange,
      });

      await view.selectSection('year');
      await view.user.keyboard('{ArrowUp}');
      expect(onChange.mock.lastCall?.[1].validationError).to.equal('invalidDate');

      await view.selectSection('month');
      await view.user.keyboard('{ArrowUp}');
      expectFieldValue(view.getSectionsContainer(), '03/29/2025');
      expect(onChange.mock.lastCall?.[1].validationError).to.equal(null);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime('2025-03-29T17:23:00');
    });

    it('should allow to type the date 29th of February for leap years', async () => {
      const view = renderWithProps({
        format: adapter.formats.keyboardDate,
      });

      await view.selectSection('month');

      await view.user.keyboard('2');
      expectFieldValue(view.getSectionsContainer(), '02/DD/YYYY');

      await view.user.keyboard('2');
      expectFieldValue(view.getSectionsContainer(), '02/02/YYYY');

      await view.user.keyboard('9');
      expectFieldValue(view.getSectionsContainer(), '02/29/YYYY');

      await view.user.keyboard('1');
      expectFieldValue(view.getSectionsContainer(), '02/29/0001');

      await view.user.keyboard('9');
      expectFieldValue(view.getSectionsContainer(), '02/29/0019');

      await view.user.keyboard('8');
      expectFieldValue(view.getSectionsContainer(), '02/29/0198');

      await view.user.keyboard('8');
      expectFieldValue(view.getSectionsContainer(), '02/29/1988');
    });

    it('should not edit when props.readOnly = true and no value is provided', async () => {
      await testFieldChange({
        format: adapter.formats.year,
        readOnly: true,
        keyStrokes: [{ value: '1', expected: 'YYYY' }],
      });
    });

    it('should not edit value when props.readOnly = true and a value is provided', async () => {
      await testFieldChange({
        format: adapter.formats.year,
        defaultValue: adapter.date(),
        readOnly: true,
        keyStrokes: [{ value: '1', expected: '2022' }],
      });
    });

    it('should reset the select "all" state when typing a digit', async () => {
      const view = renderWithProps({});

      await view.selectSection('month');
      // select all sections
      await view.user.keyboard('{Control>}a{/Control}');
      expect(getCleanedSelectedContent()).to.equal('MM/DD/YYYY');

      await view.user.keyboard('1');
      expect(getCleanedSelectedContent()).to.equal('01');
    });

    it('should be editable after reenabling field', async () => {
      const view = renderWithProps({
        disabled: true,
      });

      view.setProps({
        disabled: false,
      });

      await act(async () => {
        view.getSection(2).focus();
      });

      await view.user.keyboard('2');
      expectFieldValue(view.getSectionsContainer(), 'MM/DD/0002');
    });
  });

  describeAdapters(
    'Letter editing',
    DateField,
    ({ adapter, testFieldChange, testFieldKeyPress, renderWithProps }) => {
      it('should select the first matching month with no previous query and no value is provided (letter format)', async () => {
        await testFieldChange({
          format: adapter.formats.month,
          keyStrokes: [{ value: 'm', expected: 'March' }],
        });
      });

      it('should select the first matching month with no previous query and a value is provided (letter format)', async () => {
        await testFieldChange({
          format: adapter.formats.month,
          defaultValue: adapter.date(),
          keyStrokes: [{ value: 'm', expected: 'March' }],
        });
      });

      it('should use the previously typed letters as long as it matches at least one month (letter format)', async () => {
        await testFieldChange({
          format: adapter.formats.month,
          keyStrokes: [
            // Current query: "J" => 3 matches
            { value: 'j', expected: 'January' },
            // Current query: "JU" => 2 matches
            { value: 'u', expected: 'June' },
            // Current query: "JUL" => 1 match
            { value: 'l', expected: 'July' },
            // Current query: "JULO" => 0 match => fallback set the query to "O"
            { value: 'o', expected: 'October' },
          ],
        });
      });

      it('should select the first matching month with no previous query and no value is provided (digit format)', async () => {
        await testFieldChange({
          format: 'MM', // This format is not present in any of the adapter formats
          keyStrokes: [{ value: 'm', expected: '03' }],
        });
      });

      it('should select the first matching month with no previous query and a value is provided (digit format)', async () => {
        await testFieldChange({
          format: 'MM', // This format is not present in any of the adapter formats
          defaultValue: adapter.date(),
          keyStrokes: [{ value: 'm', expected: '03' }],
        });
      });

      it('should use the previously typed letters as long as it matches at least one month (digit format)', async () => {
        await testFieldChange({
          format: 'MM', // This format is not present in any of the adapter formats
          keyStrokes: [
            // Current query: "J" => 3 matches
            { value: 'j', expected: '01' },
            // Current query: "JU" => 2 matches
            { value: 'u', expected: '06' },
            // Current query: "JUL" => 1 match
            { value: 'l', expected: '07' },
            // Current query: "JULO" => 0 match => fallback set the query to "O"
            { value: 'o', expected: '10' },
          ],
        });
      });

      it.skipIf(adapter.lib !== 'date-fns')(
        'should select the first matching week day (digit format)',
        async () => {
          await testFieldChange({
            // Sunday is "1" in this format, so Friday is "6"
            format: 'e',
            keyStrokes: [{ value: 'f', expected: '6' }],
          });
        },
      );

      it('should not edit when props.readOnly = true and no value is provided (letter)', async () => {
        await testFieldKeyPress({
          format: adapter.formats.month,
          readOnly: true,
          key: '1',
          expectedValue: 'MMMM',
        });
      });

      it('should not edit value when props.readOnly = true and a value is provided (letter)', async () => {
        await testFieldKeyPress({
          format: adapter.formats.month,
          defaultValue: adapter.date(),
          readOnly: true,
          key: 'd',
          expectedValue: 'June',
        });
      });

      it('should reset the select "all" state when typing a letter', async () => {
        const view = renderWithProps({});

        await view.selectSection('month');
        // select all sections
        await view.user.keyboard('{Control>}a{/Control}');
        expect(getCleanedSelectedContent()).to.equal('MM/DD/YYYY');

        await view.user.keyboard('j');
        expect(getCleanedSelectedContent()).to.equal(adapter.lib === 'luxon' ? '1' : '01');
      });
    },
  );

  describeAdapters(
    `Backspace editing`,
    DateField,
    ({ adapter, renderWithProps, testFieldChange }) => {
      it('should clear the selected section when only this section is completed (Backspace)', async () => {
        const view = renderWithProps({
          format: `${adapter.formats.month} ${adapter.formats.year}`,
        });

        await view.selectSection('month');
        await view.user.keyboard('j');
        expectFieldValue(view.getSectionsContainer(), 'January YYYY');

        await view.user.keyboard('[Backspace]');
        expectFieldValue(view.getSectionsContainer(), 'MMMM YYYY');
      });

      it('should clear the selected section when all sections are completed (Backspace)', async () => {
        const view = renderWithProps({
          format: `${adapter.formats.month} ${adapter.formats.year}`,
          defaultValue: adapter.date(),
        });

        await view.selectSection('month');

        await view.user.keyboard('[Backspace]');
        expectFieldValue(view.getSectionsContainer(), 'MMMM 2022');
      });

      it('should clear all the sections when all sections are selected and all sections are completed (Backspace)', async () => {
        const view = renderWithProps({
          format: `${adapter.formats.month} ${adapter.formats.year}`,
          defaultValue: adapter.date(),
        });

        await view.selectSection('month');

        // Select all sections
        await view.user.keyboard('{Control>}a{/Control}');

        await view.user.keyboard('{Backspace}');
        expectFieldValue(view.getSectionsContainer(), 'MMMM YYYY');
      });

      it('should clear all the sections when all sections are selected and not all sections are completed (Backspace)', async () => {
        const view = renderWithProps({
          format: `${adapter.formats.month} ${adapter.formats.year}`,
        });

        await view.selectSection('month');
        await view.user.keyboard('j');
        expectFieldValue(view.getSectionsContainer(), 'January YYYY');

        // Select all sections
        await view.user.keyboard('{Control>}a{/Control}');

        await view.user.keyboard('[Backspace]');
        expectFieldValue(view.getSectionsContainer(), 'MMMM YYYY');
      });

      it('should not keep query after typing again on a cleared section (Backspace)', async () => {
        await testFieldChange({
          format: adapter.formats.year,
          keyStrokes: [
            { value: '2', expected: '0002' },
            { value: '', expected: 'YYYY' },
            { value: '2', expected: '0002' },
          ],
        });
      });

      it('should not clear the sections when props.readOnly = true (Backspace)', async () => {
        await testFieldChange({
          format: adapter.formats.year,
          defaultValue: adapter.date(),
          readOnly: true,
          keyStrokes: [{ value: '', expected: '2022' }],
        });
      });

      it('should not call `onChange` when clearing all sections and both dates are already empty (Backspace)', async () => {
        const onChange = vi.fn();

        await testFieldChange({
          format: adapter.formats.year,
          onChange,
          keyStrokes: [{ value: '', expected: 'YYYY' }],
        });

        expect(onChange.mock.calls.length).to.equal(0);
      });

      it('should call `onChange` when clearing the first section (Backspace)', async () => {
        const onChange = vi.fn();

        const view = renderWithProps({
          format: `${adapter.formats.month} ${adapter.formats.year}`,
          defaultValue: adapter.date(),
          onChange,
        });

        await view.selectSection('month');
        await view.pressKey('');
        expect(onChange.mock.calls.length).to.equal(1);
        expect(onChange.mock.lastCall?.[0]).to.equal(null);

        await view.selectSection('year');
        await view.pressKey('');
        expect(onChange.mock.calls.length).to.equal(1);
      });

      it('should not call `onChange` if the section is already empty (Backspace)', async () => {
        const onChange = vi.fn();

        await testFieldChange({
          format: adapter.formats.year,
          defaultValue: adapter.date(),
          keyStrokes: [
            { value: '', expected: 'YYYY' },
            { value: '', expected: 'YYYY' },
          ],
          onChange,
        });

        expect(onChange.mock.calls.length).to.equal(1);
      });
    },
  );

  describeAdapters('Pasting', DateField, ({ adapter, renderWithProps }) => {
    it('should set the date when all sections are selected, the pasted value is valid and a value is provided', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        defaultValue: adapter.date(),
        onChange,
      });
      await view.selectSection('month');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      await firePasteEvent(view.getSectionsContainer(), '09/16/2022');

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 8, 16));
    });

    it('should set the date when all sections are selected, the pasted value is valid and no value is provided', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        onChange,
      });
      await view.selectSection('month');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      await firePasteEvent(view.getSectionsContainer(), '09/16/2022');

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 8, 16));
    });

    it('should not set the date when all sections are selected and the pasted value is not valid', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        onChange,
      });
      await view.selectSection('month');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      await firePasteEvent(view.getSectionsContainer(), 'Some invalid content');
      expectFieldValue(view.getSectionsContainer(), 'MM/DD/YYYY');
    });

    it('should set the date when all sections are selected and the format contains escaped characters', async () => {
      const { start: startChar, end: endChar } = adapter.escapedCharacters;

      const onChange = vi.fn();
      const view = renderWithProps({
        onChange,
        format: `${startChar}Escaped${endChar} ${adapter.formats.year}`,
      });

      await view.selectSection('year');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      await firePasteEvent(view.getSectionsContainer(), `Escaped 2014`);
      expect(onChange.mock.calls.length).to.equal(1);
      expect(adapter.getYear(onChange.mock.lastCall?.[0])).to.equal(2014);
    });

    it('should not set the date when all sections are selected and props.readOnly = true', async () => {
      const onChange = vi.fn();

      const view = renderWithProps({
        onChange,
        readOnly: true,
      });

      await view.selectSection('month');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      await firePasteEvent(view.getSectionsContainer(), '09/16/2022');
      expect(onChange.mock.calls.length).to.equal(0);
    });

    it('should set the section when one section is selected, the pasted value has the correct type and no value is provided', async () => {
      const onChange = vi.fn();

      const view = renderWithProps({
        onChange,
      });

      await view.selectSection('month');

      expectFieldValue(view.getSectionsContainer(), 'MM/DD/YYYY');
      await firePasteEvent(view.getActiveSection(0), '12');

      expect(onChange.mock.calls.length).to.equal(0);
      expectFieldValue(view.getSectionsContainer(), '12/DD/YYYY');
    });

    it('should set the section when one section is selected, the pasted value has the correct type and value is provided', async () => {
      const onChange = vi.fn();

      const view = renderWithProps({
        defaultValue: adapter.date('2018-01-13'),
        onChange,
      });

      await view.selectSection('month');

      expectFieldValue(view.getSectionsContainer(), '01/13/2018');
      await firePasteEvent(view.getActiveSection(0), '12');
      expectFieldValue(view.getSectionsContainer(), '12/13/2018');
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 11, 13));
    });

    it.skipIf(adapter.lib !== 'dayjs' && adapter.lib !== 'luxon')(
      'should set the week day when the pasted value has no leading zeros',
      async () => {
        const onChange = vi.fn();

        const view = renderWithProps({
          format: adapter.lib === 'dayjs' ? 'd YYYY-MM-DD' : 'E yyyy-MM-dd',
          // Thursday
          defaultValue: adapter.date('2010-04-08'),
          onChange,
        });

        await view.selectSection('weekDay');
        // Friday
        await firePasteEvent(view.getActiveSection(0), '5');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 9));
      },
    );

    it.skipIf(adapter.lib !== 'date-fns')(
      'should keep the pasted date when the narrow week day names are not unique',
      async () => {
        const onChange = vi.fn();

        const view = renderWithProps({
          format: 'EEEEE yyyy-MM-dd',
          defaultValue: adapter.date('2010-04-08'),
          onChange,
        });

        await view.selectSection('weekDay');
        await view.user.keyboard('{Control>}a{/Control}');
        // Thursday, the narrow name "T" is the same as Tuesday
        await firePasteEvent(view.getSectionsContainer(), 'T 2010-04-15');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 15));
      },
    );

    it('should not update the section when one section is selected and the pasted value has incorrect type', async () => {
      const onChange = vi.fn();

      const view = renderWithProps({
        defaultValue: adapter.date('2018-01-13'),
        onChange,
      });

      await view.selectSection('month');

      expectFieldValue(view.getSectionsContainer(), '01/13/2018');
      await firePasteEvent(view.getActiveSection(0), 'Jun');
      expectFieldValue(view.getSectionsContainer(), '01/13/2018');
      expect(onChange.mock.calls.length).to.equal(0);
    });

    it('should reset sections internal state when pasting', async () => {
      const view = renderWithProps({
        defaultValue: adapter.date('2018-12-05'),
      });

      await view.selectSection('day');

      await view.pressKey('2');
      expectFieldValue(view.getSectionsContainer(), '12/02/2018');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      await firePasteEvent(view.getSectionsContainer(), '09/16/2022');
      expectFieldValue(view.getSectionsContainer(), '09/16/2022');

      await view.selectSection('day');

      await view.pressKey('2'); // Press 2
      expectFieldValue(view.getSectionsContainer(), '09/02/2022'); // If internal state is not reset it would be 22 instead of 02
    });

    it('should allow pasting a section', async () => {
      const view = renderWithProps({
        defaultValue: adapter.date('2018-12-05'),
      });

      await view.selectSection('month');

      await view.pressKey('1'); // Press 1
      expectFieldValue(view.getSectionsContainer(), '01/05/2018');

      await firePasteEvent(view.getActiveSection(0), '05');
      expectFieldValue(view.getSectionsContainer(), '05/05/2018');

      await view.selectSection('month'); // move back to month section
      await view.pressKey('2'); // check that the search query has been cleared after pasting
      expectFieldValue(view.getSectionsContainer(), '02/05/2018'); // If internal state is not reset it would be 12 instead of 02
    });

    it('should not allow pasting on disabled field', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        onChange,
        disabled: true,
      });

      await view.selectSection('month');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      await firePasteEvent(view.getSectionsContainer(), '09/16/2022');
      expect(onChange.mock.calls.length).to.equal(0);
      expectFieldValue(view.getSectionsContainer(), 'MM/DD/YYYY');
    });
  });

  describeAdapters(
    'Do not loose missing section values ',
    DateField,
    ({ adapter, renderWithProps }) => {
      it('should not loose time information when a value is provided', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          defaultValue: adapter.date('2010-04-03T03:03:03'),
          onChange,
        });
        await view.selectSection('year');
        await view.user.keyboard('{ArrowDown}');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2009, 3, 3, 3, 3, 3));
      });

      it('should not loose time information when cleaning the date then filling it again', async () => {
        const onChange = vi.fn();

        const view = renderWithProps({
          defaultValue: adapter.date('2010-04-03T03:03:03'),
          onChange,
        });

        await view.selectSection('month');
        await view.user.keyboard('{Control>}a{/Control}');
        await view.user.keyboard('[Backspace]');
        expectFieldValue(view.getSectionsContainer(), 'MM/DD/YYYY');
        await view.selectSection('month');

        await view.user.keyboard('1');
        expectFieldValue(view.getSectionsContainer(), '01/DD/YYYY');

        await view.user.keyboard('1');
        expectFieldValue(view.getSectionsContainer(), '11/DD/YYYY');

        await view.user.keyboard('25');
        expectFieldValue(view.getSectionsContainer(), '11/25/YYYY');

        await view.user.keyboard('2009');
        expectFieldValue(view.getSectionsContainer(), '11/25/2009');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2009, 10, 25, 3, 3, 3));
      });

      it('should not loose date information when using the year format and value is provided', async () => {
        const onChange = vi.fn();

        const view = renderWithProps({
          format: adapter.formats.year,
          defaultValue: adapter.date('2010-04-03T03:03:03'),
          onChange,
        });

        await view.selectSection('year');
        await view.user.keyboard('{ArrowDown}');

        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2009, 3, 3, 3, 3, 3));
      });

      it('should not loose date information when using the month format and value is provided', async () => {
        const onChange = vi.fn();

        const view = renderWithProps({
          format: adapter.formats.month,
          defaultValue: adapter.date('2010-04-03T03:03:03'),
          onChange,
        });

        await view.selectSection('month');
        await view.user.keyboard('{ArrowDown}');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 2, 3, 3, 3, 3));
      });

      // dayjs can't parse a date from a week day only
      it.skipIf(adapter.lib === 'dayjs')(
        'should not loose date information when using the weekday format and value is provided',
        async () => {
          const onChange = vi.fn();

          const view = renderWithProps({
            format: adapter.formats.weekday,
            defaultValue: adapter.date('2010-04-03T03:03:03'),
            onChange,
          });

          await view.selectSection('weekDay');
          await view.user.keyboard('{ArrowDown}');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 2, 3, 3, 3));
        },
      );

      it('should not loose time information when editing the weekday and value is provided', async () => {
        const onChange = vi.fn();

        const view = renderWithProps({
          format: `${adapter.formats.weekday} ${adapter.formats.keyboardDate}`,
          defaultValue: adapter.date('2010-04-03T03:03:03'),
          onChange,
        });

        await view.selectSection('weekDay');
        await view.user.keyboard('{ArrowDown}');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 2, 3, 3, 3));
      });

      // dayjs can't parse a date from a week day only
      it.skipIf(adapter.lib === 'dayjs')(
        'should select a week day in the current week when using the weekday format and no value is provided',
        async () => {
          const onChange = vi.fn();

          const view = renderWithProps({
            format: adapter.formats.weekday,
            onChange,
          });

          await view.selectSection('weekDay');
          // Selects the last day of the week
          await view.user.keyboard('{ArrowDown}');
          const today = adapter.date('2022-06-15');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime(
            adapter.startOfDay(adapter.endOfWeek(today)),
          );
        },
      );

      it.skipIf(adapter.lib !== 'luxon')(
        'should keep the week when typing a week day with a leading zero',
        async () => {
          const onChange = vi.fn();

          const view = renderWithProps({
            format: 'yyyy-MM-dd E',
            // Thursday
            defaultValue: adapter.date('2010-04-08'),
            onChange,
          });

          await view.selectSection('weekDay');
          // Friday
          await view.user.keyboard('05');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 9));
        },
      );

      it.skipIf(adapter.lib !== 'date-fns')(
        'should not use the cleared week day when editing the day',
        async () => {
          const onChange = vi.fn();

          const view = renderWithProps({
            format: 'EEEE yyyy-MM-dd',
            // Thursday
            defaultValue: adapter.date('2010-04-08'),
            onChange,
          });

          await view.selectSection('weekDay');
          await view.user.keyboard('{Backspace}');
          await view.selectSection('day');
          await view.user.keyboard('{ArrowUp}');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 9));
        },
      );

      it.skipIf(adapter.lib !== 'date-fns')(
        'should select the right week day when the narrow week day names are not unique',
        async () => {
          const onChange = vi.fn();

          const view = renderWithProps({
            format: 'EEEEE',
            // Thursday, the narrow name "T" is the same as Tuesday
            defaultValue: adapter.date('2010-04-08T03:03:03'),
            onChange,
          });

          await view.selectSection('weekDay');
          await view.user.keyboard('f');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 9, 3, 3, 3));
        },
      );
    },
  );

  describeAdapters(
    'Imperative change (without any section selected)',
    DateField,
    ({ adapter, renderWithProps }) => {
      it('should set the date when the change value is valid and no value is provided', () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          onChange,
        });
        fireEvent.change(view.getHiddenInput(), { target: { value: '09/16/2022' } });

        expect(onChange.mock.calls.length).to.equal(1);
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 8, 16));
      });

      it('should set the date when the change value is valid and a value is provided', () => {
        const onChange = vi.fn();

        const view = renderWithProps({
          defaultValue: adapter.date('2010-04-03T03:03:03'),
          onChange,
        });

        fireEvent.change(view.getHiddenInput(), { target: { value: '09/16/2022' } });

        expect(onChange.mock.calls.length).to.equal(1);
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 8, 16, 3, 3, 3));
      });
    },
  );

  describeAdapters('Editing from the outside', DateField, ({ adapter, renderWithProps }) => {
    it('should be able to reset the value from the outside', async () => {
      const view = renderWithProps({
        value: adapter.date('2022-11-23'),
      });
      expectFieldValue(view.getSectionsContainer(), '11/23/2022');

      view.setProps({ value: null });

      await view.selectSection('month');
      expectFieldValue(view.getSectionsContainer(), 'MM/DD/YYYY');
    });

    it.skipIf(adapter.lib !== 'dayjs')(
      'should reset the input query state on an unfocused field',
      async () => {
        const view = renderWithProps({ value: null });

        await view.selectSection('month');

        await view.user.keyboard('1');
        expectFieldValue(view.getSectionsContainer(), '01/DD/YYYY');

        await view.user.keyboard('1');
        expectFieldValue(view.getSectionsContainer(), '11/DD/YYYY');

        await view.user.keyboard('1');
        expectFieldValue(view.getSectionsContainer(), '11/01/YYYY');

        await act(async () => {
          view.getSectionsContainer().blur();
        });

        view.setProps({ value: adapter.date('2022-11-23') });
        view.setProps({ value: null });

        await view.selectSection('month');

        await view.user.keyboard('1');
        expectFieldValue(view.getSectionsContainer(), '01/DD/YYYY');

        await view.user.keyboard('1');
        expectFieldValue(view.getSectionsContainer(), '11/DD/YYYY');

        await view.user.keyboard('1');
        expectFieldValue(view.getSectionsContainer(), '11/01/YYYY');
      },
    );
  });

  describeAdapters('Select all', DateField, ({ renderWithProps }) => {
    it('should edit the 1st section when all sections are selected', async () => {
      const view = renderWithProps({});
      await view.selectSection('month');

      // Select all sections
      await view.user.keyboard('{Control>}a{/Control}');

      // When all sections are selected, the value only contains the key pressed
      await view.user.keyboard('9');

      expectFieldValue(view.getSectionsContainer(), '09/DD/YYYY');
    });
  });

  describe('Week day pasting with duplicate names', () => {
    const { render, adapter } = createPickerRenderer({
      adapterName: 'date-fns',
      locale: eu,
    });
    const { renderWithProps } = buildFieldInteractions({ render, Component: DateField });

    it('should keep the pasted date when several week days have the same short name', async () => {
      const onChange = vi.fn();
      const view = renderWithProps({
        format: 'EEE yyyy-MM-dd',
        defaultValue: adapter.date('2010-04-08'),
        onChange,
      });

      await view.selectSection('weekDay');
      await view.user.keyboard('{Control>}a{/Control}');
      // Wednesday, Monday and Tuesday are also "ast"
      await firePasteEvent(view.getSectionsContainer(), 'ast 2010-04-14');
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 14));
    });
  });

  describe('Week day editing with localized digits', () => {
    describe('adapter: moment, locale: ar', () => {
      afterAll(() => {
        moment.locale('en');
      });

      const { render, adapter } = createPickerRenderer({
        adapterName: 'moment',
        locale: { code: 'ar' },
      });
      const { renderWithProps } = buildFieldInteractions({ render, Component: DateField });

      it('should select the next week day with ArrowUp', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          format: 'E',
          // Thursday
          defaultValue: adapter.date('2010-04-08'),
          onChange,
        });

        await view.selectSection('weekDay');
        await view.user.keyboard('{ArrowUp}');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 9));
      });

      it('should go from the last to the first week day with ArrowUp', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          format: 'E YYYY-MM-DD',
          // Sunday
          defaultValue: adapter.date('2010-04-04'),
          onChange,
        });

        await view.selectSection('weekDay');
        await view.user.keyboard('{ArrowUp}');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 5));
      });

      it('should select the typed week day', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          format: 'E',
          // Thursday
          defaultValue: adapter.date('2010-04-08'),
          onChange,
        });

        await view.selectSection('weekDay');
        // Friday
        await view.user.keyboard('5');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 9));
      });

      it('should select the week day when the first letters of its name are typed', async () => {
        const onChange = vi.fn();
        const view = renderWithProps({
          format: 'd YYYY-MM-DD',
          // Thursday
          defaultValue: adapter.date('2010-04-08'),
          onChange,
        });

        await view.selectSection('weekDay');
        // "الجمعة" (Friday) is the only week day name that starts with "الج"
        await view.user.keyboard('الج');
        expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 9));
      });

      ['3', '٣'].forEach((pastedValue) => {
        it(`should select the pasted week day "${pastedValue}"`, async () => {
          const onChange = vi.fn();
          const view = renderWithProps({
            // "0" is a week day (Sunday) in this format
            format: 'd YYYY-MM-DD',
            // Thursday
            defaultValue: adapter.date('2010-04-08'),
            onChange,
          });

          await view.selectSection('weekDay');
          // Wednesday
          await firePasteEvent(view.getActiveSection(0), pastedValue);
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 7));
        });
      });
    });

    describe('adapter: luxon, locale: ar-EG', () => {
      const { render, adapter } = createPickerRenderer({ adapterName: 'luxon' });

      function ArabicEgyptDateField(props: DateFieldProps) {
        return (
          <LocalizationProvider dateAdapter={AdapterLuxon} adapterLocale="ar-EG">
            <DateField {...props} />
          </LocalizationProvider>
        );
      }

      const { renderWithProps } = buildFieldInteractions({
        render,
        Component: ArabicEgyptDateField,
      });

      ['E', 'c'].forEach((format) => {
        it(`should select the next week day with ArrowUp using the "${format}" format`, async () => {
          const onChange = vi.fn();
          const view = renderWithProps({
            format,
            // Thursday
            defaultValue: adapter.date('2010-04-08'),
            onChange,
          });

          await view.selectSection('weekDay');
          await view.user.keyboard('{ArrowUp}');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 9));
        });

        it(`should select the pasted week day using the "${format}" format`, async () => {
          const onChange = vi.fn();
          const view = renderWithProps({
            format,
            // Thursday
            defaultValue: adapter.date('2010-04-08'),
            onChange,
          });

          await view.selectSection('weekDay');
          // Friday
          await firePasteEvent(view.getActiveSection(0), '5');
          expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2010, 3, 9));
        });
      });
    });
  });
});
