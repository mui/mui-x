import type { PickersLocaleText } from './utils/pickersLocaleTextApi';
import { getPickersLocalization } from './utils/getPickersLocalization';
import type { TimeViewWithMeridiem } from '../internals/models';

// Accusative forms, used as the object of "حدد" (select)
const timeViews: Record<TimeViewWithMeridiem, string> = {
  hours: 'الساعات',
  minutes: 'الدقائق',
  seconds: 'الثواني',
  meridiem: 'الفترة',
};

// The formatted value can use Arabic-Indic digits (e.g. with an Arabic date adapter locale)
function parseCount(formattedValue: string) {
  return Number(
    formattedValue.replace(/[٠-٩۰-۹]/g, (digit) => String((digit.charCodeAt(0) % 16) % 10)),
  );
}

// Arabic has 6 count-based forms (CLDR): zero, one, two, few (3-10), many (11-99) and other (100+)
function getPluralForm(
  count: number,
  forms: { zero: string; one: string; two: string; few: string; many: string; other: string },
) {
  if (count === 0) {
    return forms.zero;
  }
  if (count === 1) {
    return forms.one;
  }
  if (count === 2) {
    return forms.two;
  }
  const lastTwoDigits = count % 100;
  if (lastTwoDigits >= 3 && lastTwoDigits <= 10) {
    return forms.few;
  }
  if (lastTwoDigits >= 11) {
    return forms.many;
  }
  return forms.other;
}

const arPickers: Partial<PickersLocaleText> = {
  // Calendar navigation
  previousMonth: 'الشهر السابق',
  nextMonth: 'الشهر التالي',

  // View navigation
  openPreviousView: 'فتح العرض السابق',
  openNextView: 'فتح العرض التالي',
  calendarViewSwitchingButtonAriaLabel: (view) =>
    view === 'year'
      ? 'عرض السنوات مفتوح، التبديل إلى عرض التقويم'
      : 'عرض التقويم مفتوح، التبديل إلى عرض السنوات',

  // DateRange labels
  start: 'البدء',
  end: 'الانتهاء',
  startDate: 'تاريخ البدء',
  startTime: 'وقت البدء',
  endDate: 'تاريخ الانتهاء',
  endTime: 'وقت الانتهاء',

  // Action bar
  cancelButtonLabel: 'إلغاء',
  clearButtonLabel: 'مسح',
  okButtonLabel: 'موافق',
  todayButtonLabel: 'اليوم',
  nextStepButtonLabel: 'التالي',

  // Toolbar titles
  datePickerToolbarTitle: 'تحديد التاريخ',
  dateTimePickerToolbarTitle: 'تحديد التاريخ والوقت',
  timePickerToolbarTitle: 'تحديد الوقت',
  dateRangePickerToolbarTitle: 'تحديد نطاق التاريخ',
  timeRangePickerToolbarTitle: 'تحديد نطاق الوقت',

  // Clock labels
  clockLabelText: (view, formattedTime) =>
    `حدد ${timeViews[view]}. ${!formattedTime ? 'لم يتم تحديد وقت' : `الوقت المحدد هو ${formattedTime}`}`,
  hoursClockNumberText: (hours) =>
    getPluralForm(parseCount(hours), {
      zero: `${hours} ساعة`,
      one: 'ساعة واحدة',
      two: 'ساعتان',
      few: `${hours} ساعات`,
      many: `${hours} ساعةً`,
      other: `${hours} ساعة`,
    }),
  minutesClockNumberText: (minutes) =>
    getPluralForm(parseCount(minutes), {
      zero: `${minutes} دقيقة`,
      one: 'دقيقة واحدة',
      two: 'دقيقتان',
      few: `${minutes} دقائق`,
      many: `${minutes} دقيقةً`,
      other: `${minutes} دقيقة`,
    }),
  secondsClockNumberText: (seconds) =>
    getPluralForm(parseCount(seconds), {
      zero: `${seconds} ثانية`,
      one: 'ثانية واحدة',
      two: 'ثانيتان',
      few: `${seconds} ثوانٍ`,
      many: `${seconds} ثانيةً`,
      other: `${seconds} ثانية`,
    }),

  // Digital clock labels
  selectViewText: (view) => `تحديد ${timeViews[view]}`,

  // Calendar labels
  calendarWeekNumberHeaderLabel: 'رقم الأسبوع',
  calendarWeekNumberHeaderText: '#',
  calendarWeekNumberAriaLabelText: (weekNumber) => `الأسبوع ${weekNumber}`,
  calendarWeekNumberText: (weekNumber) => `${weekNumber}`,

  // Open Picker labels
  openDatePickerDialogue: (formattedDate) =>
    formattedDate ? `اختيار التاريخ، التاريخ المحدد هو ${formattedDate}` : 'اختيار التاريخ',
  openTimePickerDialogue: (formattedTime) =>
    formattedTime ? `اختيار الوقت، الوقت المحدد هو ${formattedTime}` : 'اختيار الوقت',
  openRangePickerDialogue: (formattedRange) =>
    formattedRange ? `اختيار النطاق، النطاق المحدد هو ${formattedRange}` : 'اختيار النطاق',
  fieldClearLabel: 'مسح',

  // Table labels
  timeTableLabel: 'اختيار الوقت',
  dateTableLabel: 'اختيار التاريخ',

  // Field section placeholders
  fieldYearPlaceholder: (params) => 'Y'.repeat(params.digitAmount),
  fieldMonthPlaceholder: (params) => (params.contentType === 'letter' ? 'MMMM' : 'MM'),
  fieldDayPlaceholder: () => 'DD',
  fieldWeekDayPlaceholder: (params) => (params.contentType === 'letter' ? 'EEEE' : 'EE'),
  fieldHoursPlaceholder: () => 'hh',
  fieldMinutesPlaceholder: () => 'mm',
  fieldSecondsPlaceholder: () => 'ss',
  fieldMeridiemPlaceholder: () => 'aa',

  // View names
  year: 'السنة',
  month: 'الشهر',
  day: 'اليوم',
  weekDay: 'يوم الأسبوع',
  hours: 'الساعات',
  minutes: 'الدقائق',
  seconds: 'الثواني',
  meridiem: 'الفترة (ص/م)',

  // Common
  empty: 'فارغ',
};

export const ar = getPickersLocalization(arPickers);
