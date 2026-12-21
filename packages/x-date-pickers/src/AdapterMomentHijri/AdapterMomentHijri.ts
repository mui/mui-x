/* v8 ignore next */
import type { Moment } from 'moment-hijri';
import defaultHMoment from 'moment-hijri';
import type { LongDateFormatKey } from 'moment';
import { AdapterMoment } from '../AdapterMoment';
import type {
  AdapterFormats,
  AdapterOptions,
  DateBuilderReturnType,
  FieldFormatTokenMap,
  MuiPickersAdapter,
} from '../models';

// From https://momentjs.com/docs/#/displaying/format/
const formatTokenMap: FieldFormatTokenMap = {
  // Year
  iY: { sectionType: 'year', contentType: 'digit', maxLength: 4 },
  iYY: { sectionType: 'year', contentType: 'digit', maxLength: 2 },
  iYYYY: { sectionType: 'year', contentType: 'digit', maxLength: 4 },

  // Month
  iM: { sectionType: 'month', contentType: 'digit', maxLength: 2 },
  iMM: 'month',
  iMMM: { sectionType: 'month', contentType: 'letter' },
  iMMMM: { sectionType: 'month', contentType: 'letter' },

  // Day of the month
  iD: { sectionType: 'day', contentType: 'digit', maxLength: 2 },
  iDD: 'day',

  // Meridiem
  A: 'meridiem',
  a: 'meridiem',

  // Hours
  H: { sectionType: 'hours', contentType: 'digit', maxLength: 2 },
  HH: 'hours',
  h: { sectionType: 'hours', contentType: 'digit', maxLength: 2 },
  hh: 'hours',

  // Minutes
  m: { sectionType: 'minutes', contentType: 'digit', maxLength: 2 },
  mm: 'minutes',

  // Seconds
  s: { sectionType: 'seconds', contentType: 'digit', maxLength: 2 },
  ss: 'seconds',
};

const defaultFormats: AdapterFormats = {
  year: 'iYYYY',
  month: 'iMMMM',
  monthShort: 'iMMM',
  dayOfMonth: 'iD',
  // Full day of the month format (i.e. 3rd) is not supported
  // Falling back to regular format
  dayOfMonthFull: 'iD',
  weekday: 'dddd',
  weekdayShort: 'ddd',
  hours24h: 'HH',
  hours12h: 'hh',
  meridiem: 'A',
  minutes: 'mm',
  seconds: 'ss',

  fullDate: 'iYYYY, iMMMM iD',
  shortDate: 'iD iMMM',
  normalDate: 'dddd, iD iMMM',
  normalDateWithWeekday: 'ddd, iD iMMMM',

  fullTime12h: 'hh:mm A',
  fullTime24h: 'HH:mm',

  keyboardDate: 'iYYYY/iMM/iDD',
  keyboardDateTime12h: 'iYYYY/iMM/iDD hh:mm A',
  keyboardDateTime24h: 'iYYYY/iMM/iDD HH:mm',
};

const NUMBER_SYMBOL_MAP = {
  '1': '١',
  '2': '٢',
  '3': '٣',
  '4': '٤',
  '5': '٥',
  '6': '٦',
  '7': '٧',
  '8': '٨',
  '9': '٩',
  '0': '٠',
};

const MONTH_NAME_TOKEN_REGEX = /iMMMM?/;

// moment-hijri parses its `i*` tokens with `\d`, so it only reads Latin digits.
const toLatinDigits = (value: string) =>
  value.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));

// The `ar-SA` locale formats `,` as `،`, and moment-hijri reads `1441/2/9` with `iYYYY/iMM/iDD`.
const toComparableText = (value: string) =>
  toLatinDigits(value)
    .replace(/،/g, ',')
    .replace(/\d+/g, (digits) => String(Number(digits)));

declare module '@mui/x-date-pickers/models' {
  interface PickerValidDateLookup {
    'moment-hijri': Moment;
  }
}

/**
 * Based on `@date-io/hijri`
 *
 * MIT License
 *
 * Copyright (c) 2017 Dmitriy Kovalenko
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
export class AdapterMomentHijri extends AdapterMoment implements MuiPickersAdapter<string> {
  public lib = 'moment-hijri';

  declare public moment: typeof defaultHMoment;

  public isTimezoneCompatible = false;

  public formatTokenMap = formatTokenMap;

  constructor({ formats, instance }: AdapterOptions<string, typeof defaultHMoment> = {}) {
    super({ locale: 'ar-SA', instance });

    this.moment = instance || defaultHMoment;
    this.locale = 'ar-SA';
    this.formats = { ...defaultFormats, ...formats };
  }

  public date = <T extends string | null | undefined>(value?: T): DateBuilderReturnType<T> => {
    type R = DateBuilderReturnType<T>;
    if (value === null) {
      return null as unknown as R;
    }

    return this.moment(value).locale('ar-SA') as unknown as R;
  };

  /* v8 ignore next 3 */
  public getTimezone = (): string => {
    return 'default';
  };

  /* v8 ignore next 3 */
  public setTimezone = (value: Moment): Moment => {
    return value;
  };

  public parse = (value: string, format: string) => {
    if (value === '') {
      return null;
    }

    // `ar-sa` formats a comma as `،`, but moment-hijri needs the same comma in the value and in the format.
    let latinValue = toLatinDigits(value).replace(/،/g, ',');
    let hijriFormat = format.replace(/،/g, ',');

    // moment-hijri parses a month name as the next month: https://github.com/xsoh/moment-hijri/issues/60
    // So replace the month name with its number.
    if (MONTH_NAME_TOKEN_REGEX.test(hijriFormat)) {
      // @ts-expect-error moment-hijri does not declare the month names of the locale.
      const { _iMonths: longNames, _iMonthsShort: shortNames } = this.moment.localeData('ar-SA');
      const monthNames = [...longNames, ...shortNames].map(toLatinDigits);
      const nameIndex = monthNames.findIndex((name) => latinValue.includes(name));
      if (nameIndex === -1) {
        return this.getInvalidDate();
      }

      const month = String((nameIndex % 12) + 1).padStart(2, '0');
      latinValue = latinValue.replace(monthNames[nameIndex], month);
      hijriFormat = hijriFormat.replace(MONTH_NAME_TOKEN_REGEX, 'iMM');
    }

    // moment-hijri uses the year 0 when the format has no year: https://github.com/xsoh/moment-hijri/issues/83
    // So use the current year, as moment does.
    if (/i[MD]/.test(hijriFormat) && !/iY/.test(hijriFormat)) {
      latinValue = `${latinValue} ${this.moment().iYear()}`;
      hijriFormat = `${hijriFormat} iYYYY`;
    }

    // moment-hijri reads the third argument as the locale, so it has no strict mode.
    const date = this.moment(latinValue, hijriFormat, 'ar-SA');

    // moment-hijri fills a missing month or day, and moves a day past the end of the month to the next month.
    // So the date must format back to the input.
    if (toComparableText(date.format(hijriFormat)) !== toComparableText(latinValue)) {
      return this.getInvalidDate();
    }

    // Parse again in strict mode the Gregorian string that moment-hijri gave to moment.
    // moment-hijri replaces `moment()` and `moment.utc()`, but not `moment.parseZone()`.
    const { input, format: momentFormat } = date.creationData();
    const strictDate = this.moment.parseZone(input, momentFormat, 'ar-SA', true);

    return strictDate.isValid() ? date : this.moment(strictDate);
  };

  // `ar-SA` uses a 24-hour clock. In some bundles (for example Vite), the `ar-sa` locale
  // on the moment copy of moment-hijri has the 12-hour default `LT` and `LTS`.
  protected getLongDateFormat = (token: LongDateFormatKey) => {
    if (token === 'LT') {
      return 'HH:mm';
    }
    if (token === 'LTS') {
      return 'HH:mm:ss';
    }
    return this.moment.localeData('ar-SA').longDateFormat(token);
  };

  public formatNumber = (numberToFormat: string) => {
    return numberToFormat
      .replace(/\d/g, (match) => NUMBER_SYMBOL_MAP[match as keyof typeof NUMBER_SYMBOL_MAP])
      .replace(/,/g, '،');
  };

  public startOfYear = (value: Moment) => {
    return value.clone().startOf('iYear');
  };

  public startOfMonth = (value: Moment) => {
    return value.clone().startOf('iMonth');
  };

  public endOfYear = (value: Moment) => {
    return value.clone().endOf('iYear');
  };

  public endOfMonth = (value: Moment) => {
    return value.clone().endOf('iMonth');
  };

  public addYears = (value: Moment, amount: number) => {
    return amount < 0
      ? value.clone().subtract(Math.abs(amount), 'iYear')
      : value.clone().add(amount, 'iYear');
  };

  public addMonths = (value: Moment, amount: number) => {
    return amount < 0
      ? value.clone().subtract(Math.abs(amount), 'iMonth')
      : value.clone().add(amount, 'iMonth');
  };

  public getYear = (value: Moment) => {
    return value.iYear();
  };

  public getMonth = (value: Moment) => {
    return value.iMonth();
  };

  public getDate = (value: Moment) => {
    return value.iDate();
  };

  public getDaysInMonth = (value: Moment) => {
    return this.moment.iDaysInMonth(value.iYear(), value.iMonth());
  };

  public setYear = (value: Moment, year: number) => {
    return value.clone().iYear(year);
  };

  public setMonth = (value: Moment, month: number) => {
    return value.clone().iMonth(month);
  };

  public setDate = (value: Moment, date: number) => {
    return value.clone().iDate(date);
  };

  public getWeekNumber = (value: Moment) => {
    return value.iWeek();
  };

  public getYearRange = ([start, end]: [Moment, Moment]) => {
    // moment-hijri only supports dates between 1356-01-01 H and 1499-12-29 H
    // We need to throw if outside min/max bounds, otherwise the while loop below will be infinite.
    if (start.isBefore('1937-03-14')) {
      throw new Error('MUI X: min date must be on or after 1356-01-01 H (1937-03-14)');
    }
    if (end.isAfter('2076-11-26')) {
      throw new Error('MUI X: max date must be on or before 1499-12-29 H (2076-11-26)');
    }

    return super.getYearRange([start, end]);
  };
}
