import { getSchedulerLocalization } from '../utils/getSchedulerLocalization';
import type {
  SchedulerLocalization,
  SchedulerDialogTranslations,
  SchedulerEventTranslations,
  SchedulerCalendarTranslations,
  SchedulerTimelineTranslations,
} from '../utils/getSchedulerLocalization';

const colorNames: Record<string, string> = {
  red: 'الأحمر',
  pink: 'الوردي',
  purple: 'البنفسجي',
  indigo: 'النيلي',
  blue: 'الأزرق',
  teal: 'الأزرق المخضر',
  green: 'الأخضر',
  lime: 'الليموني',
  amber: 'الكهرماني',
  orange: 'البرتقالي',
  grey: 'الرمادي',
};

const viewNames: Record<string, string> = {
  day: 'اليوم',
  week: 'الأسبوع',
  month: 'الشهر',
  agenda: 'جدول الأعمال',
};

// Singular (zero/one/other), dual (two), plural (few), and singular accusative (many) forms for each lag unit.
const lagUnitNames: Record<string, [string, string, string, string]> = {
  minute: ['دقيقة', 'دقيقتان', 'دقائق', 'دقيقة'],
  hour: ['ساعة', 'ساعتان', 'ساعات', 'ساعة'],
  day: ['يوم', 'يومان', 'أيام', 'يومًا'],
  week: ['أسبوع', 'أسبوعان', 'أسابيع', 'أسبوعًا'],
};

const arPluralRules = new Intl.PluralRules('ar');

const afterLag = (lag: string | null) => (lag === null ? '' : ` بمقدار ${lag}`);

const arDialog: SchedulerDialogTranslations = {
  // EventDialog
  colorPickerLabel: 'لون الحدث',
  colorSectionLabel: 'اللون',
  dateTimeSectionLabel: 'التاريخ والوقت',
  resourceColorSectionLabel: 'المورد واللون',
  allDayLabel: 'طوال اليوم',
  closeButtonAriaLabel: 'إغلاق',
  closeButtonLabel: 'إغلاق',
  editEventButtonAriaLabel: 'تعديل الحدث',
  deleteEventButtonAriaLabel: 'حذف الحدث',
  eventActionsToolbarAriaLabel: 'إجراءات الحدث',
  deleteEvent: 'حذف الحدث',
  deleteConfirmationTitle: 'حذف هذا الحدث؟',
  deleteConfirmationMessage: 'لا يمكن التراجع عن هذا الإجراء. هل أنت متأكد من أنك تريد المتابعة؟',
  cancel: 'إلغاء',
  editEvent: 'تعديل الحدث',
  showEventDetails: 'إظهار التفاصيل',
  duplicateEvent: 'تكرار',
  copyEvent: 'نسخ',
  cutEvent: 'قص',
  eventContextMenuAriaLabel: 'إجراءات الحدث',
  gridContextMenuAriaLabel: 'إجراءات الشبكة',
  newEvent: 'حدث جديد',
  pasteEvent: 'لصق',
  descriptionLabel: 'الوصف',
  endDateLabel: 'تاريخ الانتهاء',
  endTimeLabel: 'وقت الانتهاء',
  eventTitleAriaLabel: 'عنوان الحدث',
  newEventDialogLabel: (date) => `حدث جديد، ${date}`,
  generalTabLabel: 'عام',
  labelNoResource: 'بدون مورد',
  labelInvalidResource: 'مورد غير صالح',
  recurrenceLabel: 'التكرار',
  recurrenceNoRepeat: 'لا يتكرر',
  recurrenceCustomRepeat: 'قاعدة تكرار مخصصة',
  recurrenceDailyPresetLabel: 'يتكرر يوميًا',
  recurrenceDailyFrequencyLabel: 'أيام',
  recurrenceEndsLabel: 'الانتهاء',
  recurrenceEndsAfterLabel: 'بعد',
  recurrenceEndsNeverLabel: 'لا ينتهي',
  recurrenceEndsUntilLabel: 'حتى',
  recurrenceEndsTimesLabel: 'مرات',
  recurrenceEveryLabel: 'كل',
  recurrenceRepeatLabel: 'التكرار',
  recurrenceTabLabel: 'التكرار',
  recurrenceTimezoneLabel: (timezone) => `المنطقة الزمنية: ${timezone}`,
  recurrenceLabelTimezoneSuffix: (timezone) => `(${timezone})`,
  recurrenceMainSelectCustomLabel: 'التكرار',
  recurrenceWeeklyFrequencyLabel: 'أسابيع',
  recurrenceWeeklyPresetLabel: ({ weekdayName }) => `يتكرر أسبوعيًا يوم ${weekdayName}`,
  recurrenceMonthlyFrequencyLabel: 'أشهر',
  recurrenceMonthlyDayOfMonthLabel: (dayNumber) => `اليوم ${dayNumber}`,
  recurrenceMonthlyLastWeekAriaLabel: ({ weekdayName }) =>
    `${weekdayName} من الأسبوع الأخير من الشهر`,
  recurrenceMonthlyLastWeekLabel: ({ weekdayName }) => `${weekdayName} من الأسبوع الأخير`,
  recurrenceMonthlyPresetLabel: (dayNumber) => `يتكرر شهريًا في اليوم ${dayNumber}`,
  recurrenceMonthlyWeekNumberAriaLabel: ({ ord, weekdayName }) =>
    `${weekdayName} في الأسبوع ${ord} من الشهر`,
  recurrenceMonthlyWeekNumberLabel: ({ ord, weekdayName }) => `${weekdayName} في الأسبوع ${ord}`,
  recurrenceWeeklyMonthlySpecificInputsLabel: 'في',
  recurrenceYearlyFrequencyLabel: 'سنوات',
  recurrenceYearlyPresetLabel: (date) => `يتكرر سنويًا في ${date}`,
  noResourceAriaLabel: 'لا يوجد مورد محدد',
  selectColorAriaLabel: (color) => `اختر ${colorNames[color] ?? color} كلون للحدث`,
  resourceLabel: 'المورد',
  invalidDateError: 'أدخل تاريخًا صالحًا.',
  invalidTimeError: 'أدخل وقتًا صالحًا.',
  requiredResourceError: 'المورد مطلوب.',
  saveChanges: 'حفظ',
  startDateAfterEndDateError: 'لا يمكن أن يكون تاريخ الانتهاء قبل تاريخ البدء.',
  startDateLabel: 'تاريخ البدء',
  startTimeAfterEndTimeError: 'يجب أن يكون وقت الانتهاء بعد وقت البدء.',
  startTimeLabel: 'وقت البدء',

  // RecurringScopeDialog
  all: 'كل الأحداث',
  confirm: 'تأكيد',
  onlyThis: 'هذا الحدث فقط',
  radioGroupAriaLabel: 'نطاق تعديل الأحداث المتكررة',
  thisAndFollowing: 'هذا الحدث والأحداث التالية',
  title: 'تطبيق هذا التغيير على:',

  // Errors
  somethingWentWrongError: 'حدث خطأ ما. حاول مرة أخرى.',
  eventNotLoadedError:
    'لا يزال هذا الحدث قيد الحفظ، لذا لم يُطبّق التغيير. حاول مرة أخرى بعد اكتمال الحفظ.',
  eventChangedWhileConfirmingError:
    'تغيّر هذا الحدث أثناء فتح نافذة تأكيد الحذف، لذا لم يُطبّق الحذف. حاول حذفه مرة أخرى.',
  datesNotWritableError: 'لا يمكن تغيير هذا التاريخ، لذا لم يُطبّق التغيير.',
  recurrenceNotWritableError: 'يتطلب هذا التغيير تعديل إعدادات التكرار المخصصة للقراءة فقط.',
  eventNotCreatableError: 'لا يمكن حفظ هذا كحدث جديد، لذا لم يُطبّق التغيير.',
  readOnlyEventMovedError: (title) =>
    `سيؤدي هذا التغيير إلى نقل الحدث المخصص للقراءة فقط "${title}"، لذا لم يُطبّق.`,
  unwritableEventMovedError: (title) =>
    `سيؤدي هذا التغيير إلى نقل الحدث "${title}" الذي لا يمكن تغيير تواريخه، لذا لم يُطبّق.`,
  dependencyCascadeBlockedError: 'ستؤدي هذه التبعية إلى نقل حدث مخصص للقراءة فقط، لذا لم تُنشأ.',
  dependencyDatesNotWritableError:
    'ستؤدي هذه التبعية إلى نقل حدث لا يمكن تغيير تواريخه، لذا لم تُنشأ.',
  dependencyCycleError: 'ستؤدي هذه التبعية إلى إنشاء حلقة دائرية بين الأحداث.',
  dependencyDuplicateError: 'توجد تبعية من هذا النوع بالفعل بين هذين الحدثين.',
  dependencyRecurringEventError: 'لا يمكن أن تشمل التبعيات أحداثًا متكررة.',
  dependencyReadOnlyError: 'لا يمكن تغيير التبعيات عندما يكون الجدول الزمني للقراءة فقط.',
  dependencyUnknownEventError: 'لا يمكن إنشاء هذه التبعية لأن أحد أحداثها لم يعد موجودًا.',
};

const arEvent: SchedulerEventTranslations = {
  // Event accessible name
  eventAriaLabelTimeRange: (start, end) => `من ${start} إلى ${end}`,
  eventAriaLabelDateRange: (start, end) => `من ${start} إلى ${end}`,
  eventAriaLabelAllDay: 'طوال اليوم',
  eventAriaLabelRecurring: 'متكرر',
  resourceAriaLabel: (resourceName, position) => {
    if (position === 'following') {
      return resourceName;
    }
    return `${position === 'first' ? 'الموارد' : 'المورد'}: ${resourceName}`;
  },
  eventAriaLabel: ({ title, when, date, resource, recurring }) =>
    [title, when, date, resource, recurring].filter(Boolean).join('، '),
};

const arCalendar: SchedulerCalendarTranslations = {
  // ResourcesTree
  resourcesLabel: 'الموارد',

  // ViewSwitcher
  agenda: 'جدول الأعمال',
  day: 'يوم',
  month: 'شهر',
  other: 'أخرى',
  today: 'اليوم',
  week: 'أسبوع',
  time: 'الوقت',
  days: 'أيام',
  months: 'أشهر',
  weeks: 'أسابيع',
  years: 'سنوات',
  viewSwitcherAriaLabel: 'طرق العرض',

  // DateNavigator
  closeSidePanel: 'إغلاق اللوحة الجانبية',
  openSidePanel: 'فتح اللوحة الجانبية',

  // SidePanelDrawer (small screens)
  openMenu: 'فتح القائمة',

  // Preferences menu
  amPm12h: 'نظام 12 ساعة (1:00 مساءً)',
  hour24h: 'نظام 24 ساعة (13:00)',
  preferencesMenu: 'التفضيلات',
  showWeekends: 'إظهار عطلات نهاية الأسبوع',
  showEmptyDaysInAgenda: 'إظهار الأيام الفارغة',
  showWeekNumber: 'إظهار رقم الأسبوع',
  timeFormat: 'تنسيق الوقت',
  viewSpecificOptions: (view) => `خيارات عرض ${viewNames[view] ?? view}`,
  startWeekOn: 'أول يوم في الأسبوع',
  weekdaySunday: 'الأحد',
  weekdayMonday: 'الاثنين',
  weekdaySaturday: 'السبت',

  // Grid cells
  calendarGridAriaLabel: (range) => `${range}، تقويم الأحداث`,
  gridCellAriaLabel: (date, eventCount) => {
    if (eventCount === 0) {
      return `${date}، لا توجد أحداث`;
    }
    if (eventCount === 1) {
      return `${date}، يحتوي على حدث واحد`;
    }
    if (eventCount === 2) {
      return `${date}، يحتوي على حدثين`;
    }
    if (eventCount <= 10) {
      return `${date}، يحتوي على ${eventCount} أحداث`;
    }
    return `${date}، يحتوي على ${eventCount} حدثًا`;
  },

  // WeekView
  allDay: 'طوال اليوم',
  dayGridLabel: 'الأحداث التي تستمر طوال اليوم والأحداث الممتدة على عدة أيام',
  timeGridLabel: 'الأحداث المحددة بوقت',
  gridHeaderRowLabel: 'الأيام',

  // MonthView
  goToDay: (date) => `الانتقال إلى ${date}`,
  hiddenEvents: (hiddenEventsCount) => {
    if (hiddenEventsCount === 1) {
      return 'حدث آخر..';
    }
    if (hiddenEventsCount === 2) {
      return 'حدثان آخران..';
    }
    if (hiddenEventsCount <= 10) {
      return `${hiddenEventsCount} أحداث أخرى..`;
    }
    return `${hiddenEventsCount} حدثًا آخر..`;
  },
  nextTimeSpan: (view) =>
    ({
      day: 'اليوم التالي',
      week: 'الأسبوع التالي',
      month: 'الشهر التالي',
      agenda: 'الفترة التالية',
    })[view],
  previousTimeSpan: (view) =>
    ({
      day: 'اليوم السابق',
      week: 'الأسبوع السابق',
      month: 'الشهر السابق',
      agenda: 'الفترة السابقة',
    })[view],
  weekAbbreviation: 'أ',
  weekNumberAriaLabel: (weekNumber) => `الأسبوع ${weekNumber}`,

  // AgendaView
  agendaViewEmptyStateLabel: 'لا توجد أحداث قادمة',

  // EventItem
  eventItemMultiDayLabel: (endDate) => `ينتهي في ${endDate}`,
  eventItemEndTimeLabel: (endTime) => `حتى ${endTime}`,

  // MiniCalendar
  miniCalendarLabel: 'التقويم',
  miniCalendarGoToPreviousMonth: 'إظهار الشهر السابق في التقويم',
  miniCalendarGoToNextMonth: 'إظهار الشهر التالي في التقويم',

  // Main calendar region
  calendarContentAriaLabel: 'محتوى التقويم',
  visibleRangeAnnouncement: (view, range) => `عرض ${viewNames[view] ?? view}، ${range}`,

  // Timeline title sub grid
  timelineResourceTitleHeader: 'عنوان المورد',
};

const arTimeline: SchedulerTimelineTranslations = {
  // Timeline title sub grid
  timelineResourceTitleHeader: 'عنوان المورد',
  timelineResourceExpand: 'توسيع المورد',
  timelineResourceCollapse: 'طي المورد',

  // Dependency dialog
  dependencyEditTitle: 'تعديل التبعية',
  dependencyDetailsTitle: 'تفاصيل التبعية',
  dependencySourceLabel: 'من',
  dependencyTargetLabel: 'إلى',
  dependencyTypeLabel: 'النوع',
  dependencyLagLabel: 'المهلة',
  dependencyLagUnitAriaLabel: 'وحدة المهلة',
  dependencyNoLag: 'بدون',
  dependencyInvalidLagError: 'أدخل عددًا صحيحًا يساوي 0 أو أكثر.',
  dependencyAllDayLagIgnored:
    'لا يمكن للحدث الذي يستمر طوال اليوم الانتظار إلا لأيام كاملة، لذا لا تضيف هذه المهلة أي انتظار.',
  dependencyAllDayLagRounded: (lag) =>
    `لا يمكن للحدث الذي يستمر طوال اليوم الانتظار إلا لأيام كاملة: ${lag}.`,
  dependencyUpdateCascadeBlockedError:
    'سيؤدي هذا التغيير إلى نقل حدث مخصص للقراءة فقط، لذا لم يُطبّق.',
  dependencyUpdateDatesNotWritableError:
    'سيؤدي هذا التغيير إلى نقل حدث لا يمكن تغيير تواريخه، لذا لم يُطبّق.',
  dependencyUpdateNotFoundError: 'لم تعد هذه التبعية موجودة.',
  dependencyTypeFinishToStart: 'من النهاية إلى البداية',
  dependencyTypeStartToStart: 'من البداية إلى البداية',
  dependencyTypeFinishToFinish: 'من النهاية إلى النهاية',
  dependencyTypeStartToFinish: 'من البداية إلى النهاية',
  dependencyLagUnitMinutes: 'دقائق',
  dependencyLagUnitHours: 'ساعات',
  dependencyLagUnitDays: 'أيام',
  dependencyLagUnitWeeks: 'أسابيع',
  dependencyLag: (amount, unit) => {
    const names = lagUnitNames[unit];
    if (!names) {
      return `${amount} ${unit}`;
    }
    const category = arPluralRules.select(Math.abs(amount));
    if (category === 'two') {
      return amount < 0 ? `-${names[1]}` : names[1];
    }
    if (category === 'few') {
      return `${amount} ${names[2]}`;
    }
    if (category === 'many') {
      return `${amount} ${names[3]}`;
    }
    return `${amount} ${names[0]}`;
  },

  // Dependency context menu and dialog actions
  dependencyActionsAriaLabel: 'إجراءات التبعية',
  editDependency: 'تعديل التبعية',
  showDependencyDetails: 'إظهار التفاصيل',
  deleteDependency: 'حذف',

  // Accessible description of an event that waits on dependencies
  dependencyFinishToStartDescription: ({ title, lag }) =>
    `لا يمكن أن يبدأ إلا بعد انتهاء ${title}${afterLag(lag)}.`,
  dependencyStartToStartDescription: ({ title, lag }) =>
    `لا يمكن أن يبدأ إلا بعد بدء ${title}${afterLag(lag)}.`,
  dependencyFinishToFinishDescription: ({ title, lag }) =>
    `لا يمكن أن ينتهي إلا بعد انتهاء ${title}${afterLag(lag)}.`,
  dependencyStartToFinishDescription: ({ title, lag }) =>
    `لا يمكن أن ينتهي إلا بعد بدء ${title}${afterLag(lag)}.`,
};

export const ar: SchedulerLocalization = getSchedulerLocalization({
  dialog: arDialog,
  event: arEvent,
  calendar: arCalendar,
  timeline: arTimeline,
});

// TODO v10: Remove
/** @deprecated Use `ar` instead. */
export const arSD: SchedulerLocalization = ar;
