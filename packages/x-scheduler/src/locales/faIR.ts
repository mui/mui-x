import { getSchedulerLocalization } from '../utils/getSchedulerLocalization';
import type {
  SchedulerLocalization,
  SchedulerDialogTranslations,
  SchedulerEventTranslations,
  SchedulerCalendarTranslations,
  SchedulerTimelineTranslations,
} from '../utils/getSchedulerLocalization';

const colorNames: Record<string, string> = {
  red: 'قرمز',
  pink: 'صورتی',
  purple: 'بنفش',
  indigo: 'نیلی',
  blue: 'آبی',
  teal: 'سبزآبی',
  green: 'سبز',
  lime: 'لیمویی',
  amber: 'کهربایی',
  orange: 'نارنجی',
  grey: 'خاکستری',
};

const viewNames: Record<string, string> = {
  day: 'روز',
  week: 'هفته',
  month: 'ماه',
  agenda: 'برنامه',
};

const lagUnitNames: Record<string, string> = {
  minute: 'دقیقه',
  hour: 'ساعت',
  day: 'روز',
  week: 'هفته',
};

const ordinals: Record<number, string> = {
  1: 'اولین',
  2: 'دومین',
  3: 'سومین',
  4: 'چهارمین',
};

const faIRDialog: SchedulerDialogTranslations = {
  // EventDialog
  colorPickerLabel: 'رنگ رویداد',
  colorSectionLabel: 'رنگ',
  dateTimeSectionLabel: 'تاریخ و زمان',
  resourceColorSectionLabel: 'منبع و رنگ',
  allDayLabel: 'تمام روز',
  closeButtonAriaLabel: 'بستن',
  closeButtonLabel: 'بستن',
  editEventButtonAriaLabel: 'ویرایش رویداد',
  deleteEventButtonAriaLabel: 'حذف رویداد',
  eventActionsToolbarAriaLabel: 'عملیات رویداد',
  deleteEvent: 'حذف رویداد',
  deleteConfirmationTitle: 'این رویداد حذف شود؟',
  deleteConfirmationMessage: 'این کار قابل بازگشت نیست. آیا از ادامه مطمئن هستید؟',
  cancel: 'لغو',
  editEvent: 'ویرایش رویداد',
  showEventDetails: 'نمایش جزئیات',
  duplicateEvent: 'تکثیر',
  copyEvent: 'کپی',
  cutEvent: 'برش',
  eventContextMenuAriaLabel: 'عملیات رویداد',
  gridContextMenuAriaLabel: 'عملیات جدول',
  newEvent: 'رویداد جدید',
  pasteEvent: 'چسباندن',
  descriptionLabel: 'توضیحات',
  endDateLabel: 'تاریخ پایان',
  endTimeLabel: 'ساعت پایان',
  eventTitleAriaLabel: 'عنوان رویداد',
  newEventDialogLabel: (date) => `رویداد جدید، ${date}`,
  generalTabLabel: 'عمومی',
  labelNoResource: 'بدون منبع',
  labelInvalidResource: 'منبع نامعتبر',
  recurrenceLabel: 'تکرار',
  recurrenceNoRepeat: 'بدون تکرار',
  recurrenceCustomRepeat: 'تکرار سفارشی',
  recurrenceDailyPresetLabel: 'هر روز تکرار می‌شود',
  recurrenceDailyFrequencyLabel: 'روز',
  recurrenceEndsLabel: 'پایان تکرار',
  recurrenceEndsAfterLabel: 'پس از',
  recurrenceEndsNeverLabel: 'هرگز',
  recurrenceEndsUntilLabel: 'تا تاریخ',
  recurrenceEndsTimesLabel: 'بار',
  recurrenceEveryLabel: 'هر',
  recurrenceRepeatLabel: 'تکرار',
  recurrenceTabLabel: 'تکرار',
  recurrenceTimezoneLabel: (timezone) => `منطقه زمانی: ${timezone}`,
  recurrenceLabelTimezoneSuffix: (timezone) => `(${timezone})`,
  recurrenceMainSelectCustomLabel: 'تکرار',
  recurrenceWeeklyFrequencyLabel: 'هفته',
  recurrenceWeeklyPresetLabel: ({ weekdayName }) => `هر هفته ${weekdayName}‌ها تکرار می‌شود`,
  recurrenceMonthlyFrequencyLabel: 'ماه',
  recurrenceMonthlyDayOfMonthLabel: (dayNumber) => `روز ${dayNumber}`,
  recurrenceMonthlyLastWeekAriaLabel: ({ weekdayName }) => `آخرین ${weekdayName} ماه`,
  recurrenceMonthlyLastWeekLabel: ({ weekdayName }) => `آخرین ${weekdayName}`,
  recurrenceMonthlyPresetLabel: (dayNumber) => `هر ماه در روز ${dayNumber} تکرار می‌شود`,
  recurrenceMonthlyWeekNumberAriaLabel: ({ ord, weekdayName }) =>
    `${ordinals[ord] ?? ord} ${weekdayName} ماه`,
  recurrenceMonthlyWeekNumberLabel: ({ ord, weekdayName }) =>
    `${ordinals[ord] ?? ord} ${weekdayName}`,
  recurrenceWeeklyMonthlySpecificInputsLabel: 'در',
  recurrenceYearlyFrequencyLabel: 'سال',
  recurrenceYearlyPresetLabel: (date) => `هر سال در ${date} تکرار می‌شود`,
  noResourceAriaLabel: 'بدون منبع مشخص',
  selectColorAriaLabel: (color) => `انتخاب رنگ ${colorNames[color] ?? color} برای رویداد`,
  resourceLabel: 'منبع',
  invalidDateError: 'یک تاریخ معتبر وارد کنید.',
  invalidTimeError: 'یک ساعت معتبر وارد کنید.',
  requiredResourceError: 'انتخاب منبع الزامی است.',
  saveChanges: 'ذخیره',
  startDateAfterEndDateError: 'تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.',
  startDateLabel: 'تاریخ شروع',
  startTimeAfterEndTimeError: 'ساعت پایان باید بعد از ساعت شروع باشد.',
  startTimeLabel: 'ساعت شروع',

  // RecurringScopeDialog
  all: 'همه رویدادها',
  confirm: 'تأیید',
  onlyThis: 'فقط این رویداد',
  radioGroupAriaLabel: 'محدوده ویرایش رویدادهای تکرارشونده',
  thisAndFollowing: 'این رویداد و رویدادهای بعدی',
  title: 'این تغییر اعمال شود روی:',

  // Errors
  somethingWentWrongError: 'مشکلی پیش آمد. دوباره تلاش کنید.',
  eventNotLoadedError:
    'این رویداد هنوز در حال ذخیره شدن است و تغییر اعمال نشد. پس از ذخیره شدن دوباره تلاش کنید.',
  eventChangedWhileConfirmingError:
    'این رویداد هنگام باز بودن پنجره تأیید حذف تغییر کرد و حذف انجام نشد. دوباره آن را حذف کنید.',
  datesNotWritableError: 'این تاریخ قابل تغییر نیست و تغییر اعمال نشد.',
  recurrenceNotWritableError: 'این تغییر به ویرایش تنظیمات تکرار نیاز دارد که فقط خواندنی است.',
  eventNotCreatableError: 'این مورد را نمی‌توان به‌عنوان رویداد جدید ذخیره کرد و تغییر اعمال نشد.',
  readOnlyEventMovedError: (title) =>
    `این تغییر رویداد فقط خواندنی «${title}» را جابه‌جا می‌کرد و اعمال نشد.`,
  unwritableEventMovedError: (title) =>
    `این تغییر رویداد «${title}» را جابه‌جا می‌کرد که تاریخ آن قابل تغییر نیست و اعمال نشد.`,
  dependencyCascadeBlockedError: 'این وابستگی یک رویداد فقط خواندنی را جابه‌جا می‌کرد و ایجاد نشد.',
  dependencyDatesNotWritableError:
    'این وابستگی رویدادی را جابه‌جا می‌کرد که تاریخ آن قابل تغییر نیست و ایجاد نشد.',
  dependencyCycleError: 'این وابستگی بین رویدادها یک چرخه ایجاد می‌کند.',
  dependencyDuplicateError: 'وابستگی دیگری از همین نوع بین این دو رویداد وجود دارد.',
  dependencyRecurringEventError: 'رویدادهای تکرارشونده نمی‌توانند وابستگی داشته باشند.',
  dependencyReadOnlyError: 'وقتی زمان‌بندی فقط خواندنی است، وابستگی‌ها قابل تغییر نیستند.',
  dependencyUnknownEventError:
    'این وابستگی ایجاد نمی‌شود، چون یکی از رویدادهای آن دیگر وجود ندارد.',
};

const faIREvent: SchedulerEventTranslations = {
  // Event accessible name
  eventAriaLabelTimeRange: (start, end) => `${start} تا ${end}`,
  eventAriaLabelDateRange: (start, end) => `از ${start} تا ${end}`,
  eventAriaLabelAllDay: 'تمام روز',
  eventAriaLabelRecurring: 'تکرارشونده',
  resourceAriaLabel: (resourceName, position) => {
    if (position === 'following') {
      return resourceName;
    }
    return `${position === 'first' ? 'منابع' : 'منبع'}: ${resourceName}`;
  },
  eventAriaLabel: ({ title, when, date, resource, recurring }) =>
    [title, when, date, resource, recurring].filter(Boolean).join('، '),
};

const faIRCalendar: SchedulerCalendarTranslations = {
  // ResourcesTree
  resourcesLabel: 'منابع',

  // ViewSwitcher
  agenda: 'برنامه',
  day: 'روز',
  month: 'ماه',
  other: 'سایر',
  today: 'امروز',
  week: 'هفته',
  time: 'زمان',
  days: 'روزها',
  months: 'ماه‌ها',
  weeks: 'هفته‌ها',
  years: 'سال‌ها',
  viewSwitcherAriaLabel: 'نماها',

  // DateNavigator
  closeSidePanel: 'بستن پنل کناری',
  openSidePanel: 'باز کردن پنل کناری',

  // SidePanelDrawer (small screens)
  openMenu: 'باز کردن منو',

  // Preferences menu
  amPm12h: '12 ساعته (1:00PM)',
  hour24h: '24 ساعته (13:00)',
  preferencesMenu: 'تنظیمات',
  showWeekends: 'نمایش آخر هفته',
  showEmptyDaysInAgenda: 'نمایش روزهای خالی',
  showWeekNumber: 'نمایش شماره هفته',
  timeFormat: 'قالب ساعت',
  viewSpecificOptions: (view) => `گزینه‌های نمای ${viewNames[view] ?? view}`,
  startWeekOn: 'شروع هفته از',
  weekdaySunday: 'یکشنبه',
  weekdayMonday: 'دوشنبه',
  weekdaySaturday: 'شنبه',

  // Grid cells
  calendarGridAriaLabel: (range) => `${range}، تقویم رویدادها`,
  gridCellAriaLabel: (date, eventCount) =>
    eventCount === 0 ? `${date}، بدون رویداد` : `${date}، ${eventCount} رویداد`,

  // WeekView
  allDay: 'تمام روز',
  dayGridLabel: 'رویدادهای تمام روز و چندروزه',
  timeGridLabel: 'رویدادهای ساعت‌دار',
  gridHeaderRowLabel: 'روزها',

  // MonthView
  goToDay: (date) => `رفتن به ${date}`,
  hiddenEvents: (hiddenEventsCount) => `${hiddenEventsCount} مورد دیگر…`,
  nextTimeSpan: (view) => (view === 'agenda' ? 'دوره بعد' : `${viewNames[view] ?? view} بعد`),
  previousTimeSpan: (view) => (view === 'agenda' ? 'دوره قبل' : `${viewNames[view] ?? view} قبل`),
  weekAbbreviation: 'ه',
  weekNumberAriaLabel: (weekNumber) => `هفته ${weekNumber}`,

  // AgendaView
  agendaViewEmptyStateLabel: 'رویدادی در پیش نیست',

  // EventItem
  eventItemMultiDayLabel: (endDate) => `پایان: ${endDate}`,
  eventItemEndTimeLabel: (endTime) => `تا ${endTime}`,

  // MiniCalendar
  miniCalendarLabel: 'تقویم',
  miniCalendarGoToPreviousMonth: 'نمایش ماه قبل در تقویم',
  miniCalendarGoToNextMonth: 'نمایش ماه بعد در تقویم',

  // Main calendar region
  calendarContentAriaLabel: 'محتوای تقویم',
  visibleRangeAnnouncement: (view, range) => `نمای ${view}، ${range}`,

  // Timeline title sub grid
  timelineResourceTitleHeader: 'عنوان منبع',
};

const faIRTimeline: SchedulerTimelineTranslations = {
  // Timeline title sub grid
  timelineResourceTitleHeader: 'عنوان منبع',
  timelineResourceExpand: 'باز کردن منبع',
  timelineResourceCollapse: 'بستن منبع',

  // Dependency dialog
  dependencyEditTitle: 'ویرایش وابستگی',
  dependencyDetailsTitle: 'جزئیات وابستگی',
  dependencySourceLabel: 'از',
  dependencyTargetLabel: 'به',
  dependencyTypeLabel: 'نوع',
  dependencyLagLabel: 'تأخیر',
  dependencyLagUnitAriaLabel: 'واحد تأخیر',
  dependencyNoLag: 'بدون تأخیر',
  dependencyInvalidLagError: 'یک عدد صحیح 0 یا بزرگ‌تر وارد کنید.',
  dependencyAllDayLagIgnored:
    'رویداد تمام روز فقط می‌تواند به اندازه روزهای کامل منتظر بماند، پس این تأخیر اثری ندارد.',
  dependencyAllDayLagRounded: (lag) =>
    `رویداد تمام روز فقط می‌تواند به اندازه روزهای کامل منتظر بماند: ${lag}.`,
  dependencyUpdateCascadeBlockedError:
    'این تغییر یک رویداد فقط خواندنی را جابه‌جا می‌کرد و اعمال نشد.',
  dependencyUpdateDatesNotWritableError:
    'این تغییر رویدادی را جابه‌جا می‌کرد که تاریخ آن قابل تغییر نیست و اعمال نشد.',
  dependencyUpdateNotFoundError: 'این وابستگی دیگر وجود ندارد.',
  dependencyTypeFinishToStart: 'پایان به شروع',
  dependencyTypeStartToStart: 'شروع به شروع',
  dependencyTypeFinishToFinish: 'پایان به پایان',
  dependencyTypeStartToFinish: 'شروع به پایان',
  dependencyLagUnitMinutes: 'دقیقه',
  dependencyLagUnitHours: 'ساعت',
  dependencyLagUnitDays: 'روز',
  dependencyLagUnitWeeks: 'هفته',
  dependencyLag: (amount, unit) => `${amount} ${lagUnitNames[unit] ?? unit}`,

  // Dependency context menu and dialog actions
  dependencyActionsAriaLabel: 'عملیات وابستگی',
  editDependency: 'ویرایش وابستگی',
  showDependencyDetails: 'نمایش جزئیات',
  deleteDependency: 'حذف',

  // Accessible description of an event that waits on dependencies
  dependencyFinishToStartDescription: ({ title, lag }) =>
    lag === null
      ? `تا «${title}» تمام نشود، این رویداد نمی‌تواند شروع شود.`
      : `تا ${lag} پس از پایان «${title}»، این رویداد نمی‌تواند شروع شود.`,
  dependencyStartToStartDescription: ({ title, lag }) =>
    lag === null
      ? `تا «${title}» شروع نشود، این رویداد نمی‌تواند شروع شود.`
      : `تا ${lag} پس از شروع «${title}»، این رویداد نمی‌تواند شروع شود.`,
  dependencyFinishToFinishDescription: ({ title, lag }) =>
    lag === null
      ? `تا «${title}» تمام نشود، این رویداد نمی‌تواند تمام شود.`
      : `تا ${lag} پس از پایان «${title}»، این رویداد نمی‌تواند تمام شود.`,
  dependencyStartToFinishDescription: ({ title, lag }) =>
    lag === null
      ? `تا «${title}» شروع نشود، این رویداد نمی‌تواند تمام شود.`
      : `تا ${lag} پس از شروع «${title}»، این رویداد نمی‌تواند تمام شود.`,
};

export const faIR: SchedulerLocalization = getSchedulerLocalization({
  dialog: faIRDialog,
  event: faIREvent,
  calendar: faIRCalendar,
  timeline: faIRTimeline,
});
