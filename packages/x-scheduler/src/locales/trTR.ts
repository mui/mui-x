import { getSchedulerLocalization } from '../utils/getSchedulerLocalization';
import type {
  SchedulerLocalization,
  SchedulerDialogTranslations,
  SchedulerEventTranslations,
  SchedulerCalendarTranslations,
  SchedulerTimelineTranslations,
} from '../utils/getSchedulerLocalization';

const colorNames: Record<string, string> = {
  red: 'kırmızı',
  pink: 'pembe',
  purple: 'mor',
  indigo: 'çivit mavisi',
  blue: 'mavi',
  teal: 'turkuaz',
  green: 'yeşil',
  lime: 'limon yeşili',
  amber: 'kehribar',
  orange: 'turuncu',
  grey: 'gri',
};

const viewNames: Record<string, string> = {
  day: 'Gün',
  week: 'Hafta',
  month: 'Ay',
  agenda: 'Ajanda',
};

const timeSpanNames: Record<string, string> = {
  day: 'gün',
  week: 'hafta',
  month: 'ay',
  agenda: 'dönem',
};

const lagUnitNames: Record<string, string> = {
  minute: 'dakika',
  hour: 'saat',
  day: 'gün',
  week: 'hafta',
};

const trTRDialog: SchedulerDialogTranslations = {
  // EventDialog
  colorPickerLabel: 'Etkinlik rengi',
  colorSectionLabel: 'Renk',
  dateTimeSectionLabel: 'Tarih ve saat',
  resourceColorSectionLabel: 'Kaynak ve renk',
  allDayLabel: 'Tüm gün',
  closeButtonAriaLabel: 'Kapat',
  closeButtonLabel: 'Kapat',
  editEventButtonAriaLabel: 'Etkinliği düzenle',
  deleteEventButtonAriaLabel: 'Etkinliği sil',
  eventActionsToolbarAriaLabel: 'Etkinlik işlemleri',
  deleteEvent: 'Etkinliği sil',
  deleteConfirmationTitle: 'Bu etkinlik silinsin mi?',
  deleteConfirmationMessage: 'Bu işlem geri alınamaz. Devam etmek istediğinizden emin misiniz?',
  cancel: 'İptal',
  editEvent: 'Etkinliği düzenle',
  showEventDetails: 'Ayrıntıları göster',
  duplicateEvent: 'Çoğalt',
  copyEvent: 'Kopyala',
  cutEvent: 'Kes',
  eventContextMenuAriaLabel: 'Etkinlik işlemleri',
  gridContextMenuAriaLabel: 'Takvim işlemleri',
  newEvent: 'Yeni etkinlik',
  pasteEvent: 'Yapıştır',
  descriptionLabel: 'Açıklama',
  endDateLabel: 'Bitiş tarihi',
  endTimeLabel: 'Bitiş saati',
  eventTitleAriaLabel: 'Etkinlik başlığı',
  newEventDialogLabel: (date) => `Yeni etkinlik, ${date}`,
  generalTabLabel: 'Genel',
  labelNoResource: 'Kaynak yok',
  labelInvalidResource: 'Geçersiz kaynak',
  recurrenceLabel: 'Tekrarlama',
  recurrenceNoRepeat: 'Tekrarlanmaz',
  recurrenceCustomRepeat: 'Özel tekrarlama kuralı',
  recurrenceDailyPresetLabel: 'Her gün tekrarlanır',
  recurrenceDailyFrequencyLabel: 'günde bir',
  recurrenceEndsLabel: 'Bitiş',
  recurrenceEndsAfterLabel: 'Toplam',
  recurrenceEndsNeverLabel: 'Hiçbir zaman',
  recurrenceEndsUntilLabel: 'Şu tarihe kadar',
  recurrenceEndsTimesLabel: 'tekrardan sonra',
  recurrenceEveryLabel: 'Her',
  recurrenceRepeatLabel: 'Tekrar',
  recurrenceTabLabel: 'Tekrarlama',
  recurrenceTimezoneLabel: (timezone) => `Saat dilimi: ${timezone}`,
  recurrenceLabelTimezoneSuffix: (timezone) => `(${timezone})`,
  recurrenceMainSelectCustomLabel: 'Tekrarlama',
  recurrenceWeeklyFrequencyLabel: 'haftada bir',
  recurrenceWeeklyPresetLabel: ({ weekdayName }) => `Her hafta ${weekdayName} günü tekrarlanır`,
  recurrenceMonthlyFrequencyLabel: 'ayda bir',
  recurrenceMonthlyDayOfMonthLabel: (dayNumber) => `${dayNumber}. gün`,
  recurrenceMonthlyLastWeekAriaLabel: ({ weekdayName }) => `Ayın son ${weekdayName} günü`,
  recurrenceMonthlyLastWeekLabel: ({ weekdayName }) => `Son ${weekdayName}`,
  recurrenceMonthlyPresetLabel: (dayNumber) => `Her ayın ${dayNumber}. günü tekrarlanır`,
  recurrenceMonthlyWeekNumberAriaLabel: ({ ord, weekdayName }) =>
    `Ayın ${ord}. ${weekdayName} günü`,
  recurrenceMonthlyWeekNumberLabel: ({ ord, weekdayName }) => `${ord}. ${weekdayName}`,
  recurrenceWeeklyMonthlySpecificInputsLabel: 'Şu günlerde',
  recurrenceYearlyFrequencyLabel: 'yılda bir',
  recurrenceYearlyPresetLabel: (date) => `Her yıl ${date} tarihinde tekrarlanır`,
  noResourceAriaLabel: 'Belirli bir kaynak yok',
  selectColorAriaLabel: (color) => `Etkinlik rengi olarak ${colorNames[color] ?? color} seç`,
  resourceLabel: 'Kaynak',
  invalidDateError: 'Geçerli bir tarih girin.',
  invalidTimeError: 'Geçerli bir saat girin.',
  requiredResourceError: 'Kaynak seçimi zorunludur.',
  saveChanges: 'Kaydet',
  startDateAfterEndDateError: 'Bitiş tarihi başlangıç tarihinden önce olamaz.',
  startDateLabel: 'Başlangıç tarihi',
  startTimeAfterEndTimeError: 'Bitiş saati başlangıç saatinden sonra olmalıdır.',
  startTimeLabel: 'Başlangıç saati',

  // RecurringScopeDialog
  all: 'Tüm etkinlikler',
  confirm: 'Onayla',
  onlyThis: 'Yalnızca bu etkinlik',
  radioGroupAriaLabel: 'Tekrarlanan etkinliklerde düzenleme kapsamı',
  thisAndFollowing: 'Bu ve sonraki etkinlikler',
  title: 'Bu değişikliği şunlara uygula:',

  // Errors
  somethingWentWrongError: 'Bir sorun oluştu. Tekrar deneyin.',
  eventNotLoadedError:
    'Bu etkinlik hâlâ kaydediliyor, bu nedenle değişiklik uygulanmadı. Kaydedildikten sonra tekrar deneyin.',
  eventChangedWhileConfirmingError:
    'Silme onayı açıkken bu etkinlik değişti, bu nedenle etkinlik silinmedi. Silmeyi tekrar deneyin.',
  datesNotWritableError: 'Bu tarih değiştirilemediği için değişiklik uygulanmadı.',
  recurrenceNotWritableError:
    'Bu değişiklik, salt okunur tekrarlama ayarlarının düzenlenmesini gerektiriyor.',
  eventNotCreatableError:
    'Bu, yeni bir etkinlik olarak kaydedilemediği için değişiklik uygulanmadı.',
  readOnlyEventMovedError: (title) =>
    `Bu değişiklik, salt okunur "${title}" etkinliğini taşıyacağı için uygulanmadı.`,
  unwritableEventMovedError: (title) =>
    `Bu değişiklik, tarihleri değiştirilemeyen "${title}" etkinliğini taşıyacağı için uygulanmadı.`,
  dependencyCascadeBlockedError:
    'Bu bağımlılık, salt okunur bir etkinliği taşıyacağı için oluşturulmadı.',
  dependencyDatesNotWritableError:
    'Bu bağımlılık, tarihleri değiştirilemeyen bir etkinliği taşıyacağı için oluşturulmadı.',
  dependencyCycleError: 'Bu bağımlılık, etkinlikler arasında bir döngü oluşturur.',
  dependencyDuplicateError: 'Bu iki etkinlik arasında bu türde bir bağımlılık zaten var.',
  dependencyRecurringEventError: 'Tekrarlanan etkinlikler bağımlılıklarda kullanılamaz.',
  dependencyReadOnlyError: 'Takvim salt okunurken bağımlılıklar değiştirilemez.',
  dependencyUnknownEventError:
    'Etkinliklerinden biri artık mevcut olmadığı için bu bağımlılık oluşturulamıyor.',
};

const trTREvent: SchedulerEventTranslations = {
  // Event accessible name
  eventAriaLabelTimeRange: (start, end) => `${start} ile ${end} arası`,
  eventAriaLabelDateRange: (start, end) => `${start} ile ${end} arası`,
  eventAriaLabelAllDay: 'Tüm gün',
  eventAriaLabelRecurring: 'Tekrarlanan',
  resourceAriaLabel: (resourceName, position) => {
    if (position === 'following') {
      return resourceName;
    }
    return `${position === 'first' ? 'Kaynaklar' : 'Kaynak'}: ${resourceName}`;
  },
  eventAriaLabel: ({ title, when, date, resource, recurring }) =>
    [title, when, date, resource, recurring].filter(Boolean).join(', '),
};

const trTRCalendar: SchedulerCalendarTranslations = {
  // ResourcesTree
  resourcesLabel: 'Kaynaklar',

  // ViewSwitcher
  agenda: 'Ajanda',
  day: 'Gün',
  month: 'Ay',
  other: 'Diğer',
  today: 'Bugün',
  week: 'Hafta',
  time: 'Saat',
  days: 'Günler',
  months: 'Aylar',
  weeks: 'Haftalar',
  years: 'Yıllar',
  viewSwitcherAriaLabel: 'Görünümler',

  // DateNavigator
  closeSidePanel: 'Yan paneli kapat',
  openSidePanel: 'Yan paneli aç',

  // SidePanelDrawer (small screens)
  openMenu: 'Menüyü aç',

  // Preferences menu
  amPm12h: '12 saatlik (1:00 ÖS)',
  hour24h: '24 saatlik (13:00)',
  preferencesMenu: 'Tercihler',
  showWeekends: 'Hafta sonlarını göster',
  showEmptyDaysInAgenda: 'Boş günleri göster',
  showWeekNumber: 'Hafta numarasını göster',
  timeFormat: 'Saat biçimi',
  viewSpecificOptions: (view) => `${viewNames[view] ?? view} görünümü seçenekleri`,
  startWeekOn: 'Haftanın ilk günü',
  weekdaySunday: 'Pazar',
  weekdayMonday: 'Pazartesi',
  weekdaySaturday: 'Cumartesi',

  // Grid cells
  calendarGridAriaLabel: (range) => `${range}, etkinlik takvimi`,
  gridCellAriaLabel: (date, eventCount) =>
    eventCount === 0 ? `${date}, etkinlik yok` : `${date}, ${eventCount} etkinlik`,

  // WeekView
  allDay: 'Tüm gün',
  dayGridLabel: 'Tüm gün ve birden çok gün süren etkinlikler',
  timeGridLabel: 'Saatli etkinlikler',
  gridHeaderRowLabel: 'Günler',

  // MonthView
  goToDay: (date) => `${date} tarihine git`,
  hiddenEvents: (hiddenEventsCount) => `${hiddenEventsCount} tane daha`,
  nextTimeSpan: (timeSpan) => `Sonraki ${timeSpanNames[timeSpan] ?? timeSpan}`,
  previousTimeSpan: (timeSpan) => `Önceki ${timeSpanNames[timeSpan] ?? timeSpan}`,
  weekAbbreviation: 'H',
  weekNumberAriaLabel: (weekNumber) => `Hafta ${weekNumber}`,

  // AgendaView
  agendaViewEmptyStateLabel: 'Yaklaşan etkinlik yok',

  // EventItem
  eventItemMultiDayLabel: (endDate) => `Bitiş: ${endDate}`,
  eventItemEndTimeLabel: (endTime) => `Bitiş saati: ${endTime}`,

  // MiniCalendar
  miniCalendarLabel: 'Takvim',
  miniCalendarGoToPreviousMonth: 'Takvimde önceki ayı göster',
  miniCalendarGoToNextMonth: 'Takvimde sonraki ayı göster',

  // Main calendar region
  calendarContentAriaLabel: 'Takvim içeriği',
  visibleRangeAnnouncement: (view, range) => `${view} görünümü, ${range}`,

  // Timeline title sub grid
  timelineResourceTitleHeader: 'Kaynak adı',
};

const trTRTimeline: SchedulerTimelineTranslations = {
  // Timeline title sub grid
  timelineResourceTitleHeader: 'Kaynak adı',
  timelineResourceExpand: 'Kaynağı genişlet',
  timelineResourceCollapse: 'Kaynağı daralt',

  // Dependency dialog
  dependencyEditTitle: 'Bağımlılığı düzenle',
  dependencyDetailsTitle: 'Bağımlılık ayrıntıları',
  dependencySourceLabel: 'Öncül etkinlik',
  dependencyTargetLabel: 'Ardıl etkinlik',
  dependencyTypeLabel: 'Tür',
  dependencyLagLabel: 'Gecikme',
  dependencyLagUnitAriaLabel: 'Gecikme birimi',
  dependencyNoLag: 'Yok',
  dependencyInvalidLagError: '0 veya daha büyük bir tam sayı girin.',
  dependencyAllDayLagIgnored:
    'Tüm gün süren bir etkinlik yalnızca tam gün bekleyebilir, bu nedenle bu gecikme bekleme süresi eklemez.',
  dependencyAllDayLagRounded: (lag) =>
    `Tüm gün süren bir etkinlik yalnızca tam gün bekleyebilir: ${lag}.`,
  dependencyUpdateCascadeBlockedError:
    'Bu değişiklik, salt okunur bir etkinliği taşıyacağı için uygulanmadı.',
  dependencyUpdateDatesNotWritableError:
    'Bu değişiklik, tarihleri değiştirilemeyen bir etkinliği taşıyacağı için uygulanmadı.',
  dependencyUpdateNotFoundError: 'Bu bağımlılık artık mevcut değil.',
  dependencyTypeFinishToStart: 'Bitişten başlangıca',
  dependencyTypeStartToStart: 'Başlangıçtan başlangıca',
  dependencyTypeFinishToFinish: 'Bitişten bitişe',
  dependencyTypeStartToFinish: 'Başlangıçtan bitişe',
  dependencyLagUnitMinutes: 'dakika',
  dependencyLagUnitHours: 'saat',
  dependencyLagUnitDays: 'gün',
  dependencyLagUnitWeeks: 'hafta',
  dependencyLag: (amount, unit) => `${amount} ${lagUnitNames[unit] ?? unit}`,

  // Dependency context menu and dialog actions
  dependencyActionsAriaLabel: 'Bağımlılık işlemleri',
  editDependency: 'Bağımlılığı düzenle',
  showDependencyDetails: 'Ayrıntıları göster',
  deleteDependency: 'Sil',

  // Accessible description of an event that waits on dependencies
  dependencyFinishToStartDescription: ({ title, lag }) =>
    lag === null
      ? `${title} bitmeden başlayamaz.`
      : `${title} bittikten en az ${lag} sonra başlayabilir.`,
  dependencyStartToStartDescription: ({ title, lag }) =>
    lag === null
      ? `${title} başlamadan başlayamaz.`
      : `${title} başladıktan en az ${lag} sonra başlayabilir.`,
  dependencyFinishToFinishDescription: ({ title, lag }) =>
    lag === null
      ? `${title} bitmeden bitemez.`
      : `${title} bittikten en az ${lag} sonra bitebilir.`,
  dependencyStartToFinishDescription: ({ title, lag }) =>
    lag === null
      ? `${title} başlamadan bitemez.`
      : `${title} başladıktan en az ${lag} sonra bitebilir.`,
};

export const trTR: SchedulerLocalization = getSchedulerLocalization({
  dialog: trTRDialog,
  event: trTREvent,
  calendar: trTRCalendar,
  timeline: trTRTimeline,
});
