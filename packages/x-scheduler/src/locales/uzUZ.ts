import { getSchedulerLocalization } from '../utils/getSchedulerLocalization';
import type {
  SchedulerLocalization,
  SchedulerDialogTranslations,
  SchedulerEventTranslations,
  SchedulerCalendarTranslations,
  SchedulerTimelineTranslations,
} from '../utils/getSchedulerLocalization';

const colorNames: Record<string, string> = {
  red: 'qizil',
  pink: 'pushti',
  purple: 'binafsharang',
  indigo: 'toʻq koʻk',
  blue: 'koʻk',
  teal: 'zangori',
  green: 'yashil',
  lime: 'och yashil',
  amber: 'qahrabo rang',
  orange: 'toʻq sariq',
  grey: 'kulrang',
};

const viewNames: Record<string, string> = {
  day: 'Kun',
  week: 'Hafta',
  month: 'Oy',
  agenda: 'Kun tartibi',
};

const timeSpanNames: Record<string, string> = {
  day: 'kun',
  week: 'hafta',
  month: 'oy',
  agenda: 'davr',
};

const lagUnitNames: Record<string, string> = {
  minute: 'daqiqa',
  hour: 'soat',
  day: 'kun',
  week: 'hafta',
};

const uzUZDialog: SchedulerDialogTranslations = {
  // EventDialog
  colorPickerLabel: 'Tadbir rangi',
  colorSectionLabel: 'Rang',
  dateTimeSectionLabel: 'Sana va vaqt',
  resourceColorSectionLabel: 'Resurs va rang',
  allDayLabel: 'Kun boʻyi',
  closeButtonAriaLabel: 'Yopish',
  closeButtonLabel: 'Yopish',
  editEventButtonAriaLabel: 'Tadbirni tahrirlash',
  deleteEventButtonAriaLabel: 'Tadbirni oʻchirish',
  eventActionsToolbarAriaLabel: 'Tadbir amallari',
  deleteEvent: 'Tadbirni oʻchirish',
  deleteConfirmationTitle: 'Bu tadbir oʻchirilsinmi?',
  deleteConfirmationMessage: 'Bu amalni ortga qaytarib boʻlmaydi. Davom etishni xohlaysizmi?',
  cancel: 'Bekor qilish',
  editEvent: 'Tadbirni tahrirlash',
  showEventDetails: 'Tafsilotlarni koʻrsatish',
  duplicateEvent: 'Nusxasini yaratish',
  copyEvent: 'Nusxalash',
  cutEvent: 'Kesib olish',
  eventContextMenuAriaLabel: 'Tadbir amallari',
  gridContextMenuAriaLabel: 'Jadval amallari',
  newEvent: 'Yangi tadbir',
  pasteEvent: 'Joylash',
  descriptionLabel: 'Tavsif',
  endDateLabel: 'Tugash sanasi',
  endTimeLabel: 'Tugash vaqti',
  eventTitleAriaLabel: 'Tadbir nomi',
  newEventDialogLabel: (date) => `Yangi tadbir, ${date}`,
  generalTabLabel: 'Umumiy',
  labelNoResource: 'Resurs yoʻq',
  labelInvalidResource: 'Resurs notoʻgʻri',
  recurrenceLabel: 'Takrorlanish',
  recurrenceNoRepeat: 'Takrorlanmaydi',
  recurrenceCustomRepeat: 'Maxsus takrorlash qoidasi',
  recurrenceDailyPresetLabel: 'Har kuni takrorlanadi',
  recurrenceDailyFrequencyLabel: 'kunda',
  recurrenceEndsLabel: 'Tugashi',
  recurrenceEndsAfterLabel: 'Jami',
  recurrenceEndsNeverLabel: 'Hech qachon',
  recurrenceEndsUntilLabel: 'Shu sanagacha',
  recurrenceEndsTimesLabel: 'marta takrorlangach',
  recurrenceEveryLabel: 'Har',
  recurrenceRepeatLabel: 'Takrorlash',
  recurrenceTabLabel: 'Takrorlanish',
  recurrenceTimezoneLabel: (timezone) => `Vaqt mintaqasi: ${timezone}`,
  recurrenceLabelTimezoneSuffix: (timezone) => `(${timezone})`,
  recurrenceMainSelectCustomLabel: 'Takrorlanish',
  recurrenceWeeklyFrequencyLabel: 'haftada',
  recurrenceWeeklyPresetLabel: ({ weekdayName }) => `Har hafta takrorlanadi: ${weekdayName}`,
  recurrenceMonthlyFrequencyLabel: 'oyda',
  recurrenceMonthlyDayOfMonthLabel: (dayNumber) => `${dayNumber}-kun`,
  recurrenceMonthlyLastWeekAriaLabel: ({ weekdayName }) => `Oyning oxirgi haftasi, ${weekdayName}`,
  recurrenceMonthlyLastWeekLabel: ({ weekdayName }) => `Oxirgi hafta, ${weekdayName}`,
  recurrenceMonthlyPresetLabel: (dayNumber) => `Har oyning ${dayNumber}-kunida takrorlanadi`,
  recurrenceMonthlyWeekNumberAriaLabel: ({ ord, weekdayName }) =>
    `Oyning ${ord}-haftasi, ${weekdayName}`,
  recurrenceMonthlyWeekNumberLabel: ({ ord, weekdayName }) => `${ord}-hafta, ${weekdayName}`,
  recurrenceWeeklyMonthlySpecificInputsLabel: 'Kunlari',
  recurrenceYearlyFrequencyLabel: 'yilda',
  recurrenceYearlyPresetLabel: (date) => `Har yili takrorlanadi: ${date}`,
  noResourceAriaLabel: 'Aniq resurs yoʻq',
  selectColorAriaLabel: (color) => `Tadbir rangi sifatida tanlash: ${colorNames[color] ?? color}`,
  resourceLabel: 'Resurs',
  invalidDateError: 'Toʻgʻri sana kiriting.',
  invalidTimeError: 'Toʻgʻri vaqt kiriting.',
  requiredResourceError: 'Resursni tanlash shart.',
  saveChanges: 'Saqlash',
  startDateAfterEndDateError: 'Tugash sanasi boshlanish sanasidan oldin boʻlishi mumkin emas.',
  startDateLabel: 'Boshlanish sanasi',
  startTimeAfterEndTimeError: 'Tugash vaqti boshlanish vaqtidan keyin boʻlishi kerak.',
  startTimeLabel: 'Boshlanish vaqti',

  // RecurringScopeDialog
  all: 'Barcha tadbirlar',
  confirm: 'Tasdiqlash',
  onlyThis: 'Faqat shu tadbir',
  radioGroupAriaLabel: 'Takrorlanuvchi tadbirlarni tahrirlash doirasi',
  thisAndFollowing: 'Shu va keyingi tadbirlar',
  title: 'Bu oʻzgarish nimaga qoʻllansin:',

  // Errors
  somethingWentWrongError: 'Xatolik yuz berdi. Qayta urinib koʻring.',
  eventNotLoadedError:
    'Tadbir hali saqlanmoqda, shuning uchun oʻzgarish qoʻllanmadi. Saqlangach, qayta urinib koʻring.',
  eventChangedWhileConfirmingError:
    'Oʻchirish tasdiqlanayotganda tadbir oʻzgardi, shuning uchun u oʻchirilmadi. Qayta oʻchirib koʻring.',
  datesNotWritableError: 'Bu sanani oʻzgartirib boʻlmaydi, shuning uchun oʻzgarish qoʻllanmadi.',
  recurrenceNotWritableError:
    'Bu oʻzgarish uchun faqat oʻqish mumkin boʻlgan takrorlanish sozlamalarini tahrirlash kerak.',
  eventNotCreatableError:
    'Buni yangi tadbir sifatida saqlab boʻlmaydi, shuning uchun oʻzgarish qoʻllanmadi.',
  readOnlyEventMovedError: (title) =>
    `Bu oʻzgarish faqat oʻqish mumkin boʻlgan “${title}” tadbirini siljitgan boʻlardi, shuning uchun qoʻllanmadi.`,
  unwritableEventMovedError: (title) =>
    `Bu oʻzgarish sanalarini oʻzgartirib boʻlmaydigan “${title}” tadbirini siljitgan boʻlardi, shuning uchun qoʻllanmadi.`,
  dependencyCascadeBlockedError:
    'Bu bogʻliqlik faqat oʻqish mumkin boʻlgan tadbirni siljitgan boʻlardi, shuning uchun yaratilmadi.',
  dependencyDatesNotWritableError:
    'Bu bogʻliqlik sanalarini oʻzgartirib boʻlmaydigan tadbirni siljitgan boʻlardi, shuning uchun yaratilmadi.',
  dependencyCycleError: 'Bu bogʻliqlik tadbirlar orasida halqa hosil qiladi.',
  dependencyDuplicateError: 'Bu ikki tadbir orasida shu turdagi bogʻliqlik allaqachon mavjud.',
  dependencyRecurringEventError: 'Takrorlanuvchi tadbirlarni bogʻlab boʻlmaydi.',
  dependencyReadOnlyError:
    'Taqvim faqat oʻqish rejimida boʻlganda bogʻliqliklarni oʻzgartirib boʻlmaydi.',
  dependencyUnknownEventError:
    'Bu bogʻliqlikni yaratib boʻlmaydi, chunki tadbirlardan biri endi mavjud emas.',
};

const uzUZEvent: SchedulerEventTranslations = {
  // Event accessible name
  eventAriaLabelTimeRange: (start, end) => `${start} dan ${end} gacha`,
  eventAriaLabelDateRange: (start, end) => `${start} dan ${end} gacha`,
  eventAriaLabelAllDay: 'Kun boʻyi',
  eventAriaLabelRecurring: 'Takrorlanadi',
  resourceAriaLabel: (resourceName, position) => {
    if (position === 'following') {
      return resourceName;
    }
    return `${position === 'first' ? 'Resurslar' : 'Resurs'}: ${resourceName}`;
  },
  eventAriaLabel: ({ title, when, date, resource, recurring }) =>
    [title, when, date, resource, recurring].filter(Boolean).join(', '),
};

const uzUZCalendar: SchedulerCalendarTranslations = {
  // ResourcesTree
  resourcesLabel: 'Resurslar',

  // ViewSwitcher
  agenda: 'Kun tartibi',
  day: 'Kun',
  month: 'Oy',
  other: 'Boshqa',
  today: 'Bugun',
  week: 'Hafta',
  time: 'Vaqt',
  days: 'Kunlar',
  months: 'Oylar',
  weeks: 'Haftalar',
  years: 'Yillar',
  viewSwitcherAriaLabel: 'Koʻrinishlar',

  // DateNavigator
  closeSidePanel: 'Yon panelni yopish',
  openSidePanel: 'Yon panelni ochish',

  // SidePanelDrawer (small screens)
  openMenu: 'Menyuni ochish',

  // Preferences menu
  amPm12h: '12 soatlik (1:00PM)',
  hour24h: '24 soatlik (13:00)',
  preferencesMenu: 'Sozlamalar',
  showWeekends: 'Dam olish kunlarini koʻrsatish',
  showEmptyDaysInAgenda: 'Boʻsh kunlarni koʻrsatish',
  showWeekNumber: 'Hafta raqamini koʻrsatish',
  timeFormat: 'Vaqt formati',
  viewSpecificOptions: (view) => `“${viewNames[view] ?? view}” koʻrinishi sozlamalari`,
  startWeekOn: 'Haftaning birinchi kuni',
  weekdaySunday: 'Yakshanba',
  weekdayMonday: 'Dushanba',
  weekdaySaturday: 'Shanba',

  // Grid cells
  calendarGridAriaLabel: (range) => `${range}, tadbirlar taqvimi`,
  gridCellAriaLabel: (date, eventCount) => {
    if (eventCount === 0) {
      return `${date}, tadbir yoʻq`;
    }
    return `${date}, ${eventCount} ta tadbir bor`;
  },

  // WeekView
  allDay: 'Kun boʻyi',
  dayGridLabel: 'Kun boʻyi va koʻp kunlik tadbirlar',
  timeGridLabel: 'Vaqti belgilangan tadbirlar',
  gridHeaderRowLabel: 'Kunlar',

  // MonthView
  goToDay: (date) => `Sanaga oʻtish: ${date}`,
  hiddenEvents: (hiddenEventsCount) => `yana ${hiddenEventsCount} ta..`,
  nextTimeSpan: (timeSpan) => `Keyingi ${timeSpanNames[timeSpan] ?? timeSpan}`,
  previousTimeSpan: (timeSpan) => `Oldingi ${timeSpanNames[timeSpan] ?? timeSpan}`,
  weekAbbreviation: 'H',
  weekNumberAriaLabel: (weekNumber) => `${weekNumber}-hafta`,

  // AgendaView
  agendaViewEmptyStateLabel: 'Yaqin orada tadbir yoʻq',

  // EventItem
  eventItemMultiDayLabel: (endDate) => `Tugashi: ${endDate}`,
  eventItemEndTimeLabel: (endTime) => `${endTime} gacha`,

  // MiniCalendar
  miniCalendarLabel: 'Taqvim',
  miniCalendarGoToPreviousMonth: 'Taqvimda oldingi oyni koʻrsatish',
  miniCalendarGoToNextMonth: 'Taqvimda keyingi oyni koʻrsatish',

  // Main calendar region
  calendarContentAriaLabel: 'Taqvim tarkibi',
  visibleRangeAnnouncement: (view, range) => `“${viewNames[view] ?? view}” koʻrinishi, ${range}`,

  // Timeline title sub grid
  timelineResourceTitleHeader: 'Resurs nomi',
};

const uzUZTimeline: SchedulerTimelineTranslations = {
  // Timeline title sub grid
  timelineResourceTitleHeader: 'Resurs nomi',
  timelineResourceExpand: 'Resursni yoyish',
  timelineResourceCollapse: 'Resursni yigʻish',

  // Dependency dialog
  dependencyEditTitle: 'Bogʻliqlikni tahrirlash',
  dependencyDetailsTitle: 'Bogʻliqlik tafsilotlari',
  dependencySourceLabel: 'Qaysi tadbirdan',
  dependencyTargetLabel: 'Qaysi tadbirga',
  dependencyTypeLabel: 'Turi',
  dependencyLagLabel: 'Kechikish',
  dependencyLagUnitAriaLabel: 'Kechikish birligi',
  dependencyNoLag: 'Yoʻq',
  dependencyInvalidLagError: '0 yoki undan katta butun son kiriting.',
  dependencyAllDayLagIgnored:
    'Kun boʻyi davom etadigan tadbir faqat butun kunlarni kutadi, shuning uchun bu kechikish hisobga olinmaydi.',
  dependencyAllDayLagRounded: (lag) =>
    `Kun boʻyi davom etadigan tadbir faqat butun kunlarni kutadi: ${lag}.`,
  dependencyUpdateCascadeBlockedError:
    'Bu oʻzgarish faqat oʻqish mumkin boʻlgan tadbirni siljitgan boʻlardi, shuning uchun qoʻllanmadi.',
  dependencyUpdateDatesNotWritableError:
    'Bu oʻzgarish sanalarini oʻzgartirib boʻlmaydigan tadbirni siljitgan boʻlardi, shuning uchun qoʻllanmadi.',
  dependencyUpdateNotFoundError: 'Bu bogʻliqlik endi mavjud emas.',
  dependencyTypeFinishToStart: 'Tugash – boshlanish',
  dependencyTypeStartToStart: 'Boshlanish – boshlanish',
  dependencyTypeFinishToFinish: 'Tugash – tugash',
  dependencyTypeStartToFinish: 'Boshlanish – tugash',
  dependencyLagUnitMinutes: 'daqiqa',
  dependencyLagUnitHours: 'soat',
  dependencyLagUnitDays: 'kun',
  dependencyLagUnitWeeks: 'hafta',
  dependencyLag: (amount, unit) => `${amount} ${lagUnitNames[unit] ?? unit}`,

  // Dependency context menu and dialog actions
  dependencyActionsAriaLabel: 'Bogʻliqlik amallari',
  editDependency: 'Bogʻliqlikni tahrirlash',
  showDependencyDetails: 'Tafsilotlarni koʻrsatish',
  deleteDependency: 'Oʻchirish',

  // Accessible description of an event that waits on dependencies
  dependencyFinishToStartDescription: ({ title, lag }) =>
    `“${title}” tugagach${lag === null ? '' : `, ${lag} oʻtib`} boshlanishi mumkin.`,
  dependencyStartToStartDescription: ({ title, lag }) =>
    `“${title}” boshlangach${lag === null ? '' : `, ${lag} oʻtib`} boshlanishi mumkin.`,
  dependencyFinishToFinishDescription: ({ title, lag }) =>
    `“${title}” tugagach${lag === null ? '' : `, ${lag} oʻtib`} tugashi mumkin.`,
  dependencyStartToFinishDescription: ({ title, lag }) =>
    `“${title}” boshlangach${lag === null ? '' : `, ${lag} oʻtib`} tugashi mumkin.`,
};

export const uzUZ: SchedulerLocalization = getSchedulerLocalization({
  dialog: uzUZDialog,
  event: uzUZEvent,
  calendar: uzUZCalendar,
  timeline: uzUZTimeline,
});
