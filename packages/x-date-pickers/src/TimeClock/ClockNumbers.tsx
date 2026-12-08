import type * as React from 'react';
import { ClockNumber } from './ClockNumber';
import type { MuiPickersAdapter, PickerValidDate } from '../models';
import type { PickerSelectionState } from '../internals/hooks/usePicker';

interface GetHourNumbersOptions {
  ampm: boolean;
  value: PickerValidDate | null;
  getClockNumberText: (hour: string) => string;
  isDisabled: (value: number) => boolean;
  onChange: (value: number, isFinish?: PickerSelectionState) => void;
  /**
   * DOM id that the selected option should have
   * Should only be `undefined` on the server
   */
  selectedId: string | undefined;
  adapter: MuiPickersAdapter;
}

// The clock number translations get Latin digits to select the plural form.
// Then only the numbers in the result get the locale digits.
const localizeNumbers = (adapter: MuiPickersAdapter, text: string) =>
  text.replace(/\d+/g, (number) => adapter.formatNumber(number));

/**
 * @ignore - internal component.
 */
export const getHourNumbers = ({
  ampm,
  value,
  getClockNumberText,
  isDisabled,
  selectedId,
  adapter,
}: GetHourNumbersOptions) => {
  const currentHours = value ? adapter.getHours(value) : null;

  const hourNumbers: React.JSX.Element[] = [];
  const startHour = ampm ? 1 : 0;
  const endHour = ampm ? 12 : 23;

  const isSelected = (hour: number) => {
    if (currentHours === null) {
      return false;
    }

    if (ampm) {
      if (hour === 12) {
        return currentHours === 12 || currentHours === 0;
      }

      return currentHours === hour || currentHours - 12 === hour;
    }

    return currentHours === hour;
  };

  for (let hour = startHour; hour <= endHour; hour += 1) {
    let label = hour.toString();

    if (hour === 0) {
      label = '00';
    }

    const inner = !ampm && (hour === 0 || hour > 12);

    const selected = isSelected(hour);

    hourNumbers.push(
      <ClockNumber
        key={hour}
        id={selected ? selectedId : undefined}
        index={hour}
        inner={inner}
        selected={selected}
        disabled={isDisabled(hour)}
        label={adapter.formatNumber(label)}
        aria-label={localizeNumbers(adapter, getClockNumberText(label))}
      />,
    );
  }

  return hourNumbers;
};

export const getMinutesNumbers = ({
  adapter,
  value,
  isDisabled,
  getClockNumberText,
  selectedId,
}: Omit<GetHourNumbersOptions, 'ampm' | 'value'> & { value: number }) => {
  return (
    [
      [5, '05'],
      [10, '10'],
      [15, '15'],
      [20, '20'],
      [25, '25'],
      [30, '30'],
      [35, '35'],
      [40, '40'],
      [45, '45'],
      [50, '50'],
      [55, '55'],
      [0, '00'],
    ] as const
  ).map(([numberValue, label], index) => {
    const selected = numberValue === value;
    return (
      <ClockNumber
        key={numberValue}
        label={adapter.formatNumber(label)}
        id={selected ? selectedId : undefined}
        index={index + 1}
        inner={false}
        disabled={isDisabled(numberValue)}
        selected={selected}
        aria-label={localizeNumbers(adapter, getClockNumberText(label))}
      />
    );
  });
};
