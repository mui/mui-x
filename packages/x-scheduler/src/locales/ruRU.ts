import type { SchedulerWeekday } from '../models/translations';
import { getSchedulerLocalization } from '../utils/getSchedulerLocalization';
import type {
  SchedulerLocalization,
  SchedulerDialogTranslations,
  SchedulerEventTranslations,
  SchedulerCalendarTranslations,
  SchedulerTimelineTranslations,
} from '../utils/getSchedulerLocalization';

const weekdayNames: Record<SchedulerWeekday, string> = {
  sunday: 'воскресенье',
  monday: 'понедельник',
  tuesday: 'вторник',
  wednesday: 'среда',
  thursday: 'четверг',
  friday: 'пятница',
  saturday: 'суббота',
};

const recurringWeekdayNames = {
  sunday: 'по воскресеньям',
  monday: 'по понедельникам',
  tuesday: 'по вторникам',
  wednesday: 'по средам',
  thursday: 'по четвергам',
  friday: 'по пятницам',
  saturday: 'по субботам',
};

const weekOrdinalNames: Record<number, string> = {
  1: 'первой',
  2: 'второй',
  3: 'третьей',
  4: 'четвёртой',
};

type PluralForm = {
  one: string;
  few: string;
  many: string;
};

function getPluralForm(count: number, options: PluralForm) {
  const penultimateDigit = Math.floor(count / 10) % 10;
  const lastDigit = count % 10;

  if (penultimateDigit !== 1 && lastDigit > 1 && lastDigit < 5) {
    return options.few;
  }
  if (penultimateDigit !== 1 && lastDigit === 1) {
    return options.one;
  }
  return options.many;
}

const lagUnitNames: Record<'minute' | 'hour' | 'day' | 'week', PluralForm> = {
  minute: { one: 'минута', few: 'минуты', many: 'минут' },
  hour: { one: 'час', few: 'часа', many: 'часов' },
  day: { one: 'день', few: 'дня', many: 'дней' },
  week: { one: 'неделя', few: 'недели', many: 'недель' },
};

const formatLag = (lag: string | null) => (lag === null ? '' : ` (задержка: ${lag})`);

const ruRUDialog: SchedulerDialogTranslations = {
  // EventDialog
  colorPickerLabel: 'Цвет события',
  colorSectionLabel: 'Цвет',
  dateTimeSectionLabel: 'Дата и время',
  resourceColorSectionLabel: 'Ресурс и цвет',
  allDayLabel: 'Весь день',
  closeButtonAriaLabel: 'Закрыть',
  closeButtonLabel: 'Закрыть',
  editEventButtonAriaLabel: 'Редактировать событие',
  deleteEventButtonAriaLabel: 'Удалить событие',
  eventActionsToolbarAriaLabel: 'Действия с событием',
  deleteEvent: 'Удалить событие',
  deleteConfirmationTitle: 'Удалить это событие?',
  deleteConfirmationMessage: 'Это действие нельзя отменить. Продолжить?',
  cancel: 'Отмена',
  editEvent: 'Редактировать событие',
  showEventDetails: 'Показать подробности',
  duplicateEvent: 'Дублировать',
  copyEvent: 'Копировать',
  cutEvent: 'Вырезать',
  eventContextMenuAriaLabel: 'Действия с событием',
  gridContextMenuAriaLabel: 'Действия с сеткой',
  newEvent: 'Новое событие',
  pasteEvent: 'Вставить',
  descriptionLabel: 'Описание',
  endDateLabel: 'Дата окончания',
  endTimeLabel: 'Время окончания',
  eventTitleAriaLabel: 'Название события',
  newEventDialogLabel: (date) => `Новое событие, ${date}`,
  generalTabLabel: 'Общие',
  labelNoResource: 'Нет ресурса',
  labelInvalidResource: 'Недопустимый ресурс',
  recurrenceLabel: 'Повторение',
  recurrenceNoRepeat: 'Не повторять',
  recurrenceCustomRepeat: 'Пользовательское правило повторения',
  recurrenceDailyPresetLabel: 'Повторяется ежедневно',
  recurrenceDailyFrequencyLabel: 'дн.',
  recurrenceEndsLabel: 'Заканчивается',
  recurrenceEndsAfterLabel: 'После',
  recurrenceEndsNeverLabel: 'Никогда',
  recurrenceEndsUntilLabel: 'До',
  recurrenceEndsTimesLabel: 'повт.',
  recurrenceEveryLabel: 'Каждые',
  recurrenceRepeatLabel: 'Повторение',
  recurrenceTabLabel: 'Повторение',
  recurrenceTimezoneLabel: (timezone) => `Часовой пояс: ${timezone}`,
  recurrenceLabelTimezoneSuffix: (timezone) => `(${timezone})`,
  recurrenceMainSelectCustomLabel: 'Повторение',
  recurrenceWeeklyFrequencyLabel: 'нед.',
  recurrenceWeeklyPresetLabel: ({ weekday }) =>
    `Повторяется еженедельно ${recurringWeekdayNames[weekday]}`,
  recurrenceMonthlyFrequencyLabel: 'мес.',
  recurrenceMonthlyDayOfMonthLabel: (dayNumber) => `${dayNumber}-е число месяца`,
  recurrenceMonthlyLastWeekAriaLabel: ({ weekday }) =>
    `${weekdayNames[weekday]} последней недели месяца`,
  recurrenceMonthlyLastWeekLabel: ({ weekdayName }) => `${weekdayName}, последняя неделя`,
  recurrenceMonthlyPresetLabel: (dayNumber) => `Повторяется ежемесячно ${dayNumber}-го числа`,
  recurrenceMonthlyWeekNumberAriaLabel: ({ ord, weekday }) =>
    `${weekdayNames[weekday]} ${weekOrdinalNames[ord]} недели месяца`,
  recurrenceMonthlyWeekNumberLabel: ({ ord, weekdayName }) => `${weekdayName}, ${ord}-я неделя`,
  recurrenceWeeklyMonthlySpecificInputsLabel: 'В',
  recurrenceYearlyFrequencyLabel: 'г.',
  recurrenceYearlyPresetLabel: (date) => `Повторяется ежегодно ${date}`,
  noResourceAriaLabel: 'Нет конкретного ресурса',
  selectColorAriaLabel: (color) => `Выберите ${color} в качестве цвета события`,
  resourceLabel: 'Ресурс',
  invalidDateError: 'Введите действительную дату.',
  invalidTimeError: 'Введите действительное время.',
  requiredResourceError: 'Требуется ресурс.',
  saveChanges: 'Сохранить',
  startDateAfterEndDateError: 'Дата окончания не может быть раньше даты начала.',
  startDateLabel: 'Дата начала',
  startTimeAfterEndTimeError: 'Время окончания должно быть позже времени начала.',
  startTimeLabel: 'Время начала',

  // RecurringScopeDialog
  all: 'Все события',
  confirm: 'Подтвердить',
  onlyThis: 'Только это событие',
  radioGroupAriaLabel: 'Редактирование повторяющихся событий',
  thisAndFollowing: 'Это и последующие события',
  title: 'К каким событиям применить изменение:',

  // Errors
  somethingWentWrongError: 'Что-то пошло не так. Попробуйте ещё раз.',
  eventNotLoadedError:
    'Событие ещё сохраняется, поэтому изменение не применено. Повторите попытку после сохранения.',
  eventChangedWhileConfirmingError:
    'Событие изменилось, пока было открыто подтверждение удаления, поэтому оно не удалено. Попробуйте удалить его ещё раз.',
  datesNotWritableError: 'Эту дату нельзя изменить, поэтому изменение не применено.',
  recurrenceNotWritableError:
    'Для этого изменения нужно отредактировать настройки повторения, доступные только для чтения.',
  eventNotCreatableError: 'Это нельзя сохранить как новое событие, поэтому изменение не применено.',
  readOnlyEventMovedError: (title) =>
    `Это изменение переместило бы событие «${title}», доступное только для чтения, поэтому оно не применено.`,
  unwritableEventMovedError: (title) =>
    `Это изменение переместило бы событие «${title}», даты которого нельзя изменить, поэтому оно не применено.`,
  dependencyCascadeBlockedError:
    'Эта зависимость переместила бы событие, доступное только для чтения, поэтому она не создана.',
  dependencyDatesNotWritableError:
    'Эта зависимость переместила бы событие, даты которого нельзя изменить, поэтому она не создана.',
  dependencyCycleError: 'Эта зависимость создала бы цикл между событиями.',
  dependencyDuplicateError: 'Зависимость этого типа между этими двумя событиями уже существует.',
  dependencyRecurringEventError: 'Зависимости нельзя создавать для повторяющихся событий.',
  dependencyReadOnlyError:
    'Зависимости нельзя изменить, пока планировщик доступен только для чтения.',
  dependencyUnknownEventError:
    'Эту зависимость нельзя создать, потому что одно из её событий больше не существует.',
};

const ruRUEvent: SchedulerEventTranslations = {
  // Event accessible name
  eventAriaLabelTimeRange: (start, end) => `с ${start} до ${end}`,
  eventAriaLabelDateRange: (start, end) => `${start} — ${end}`,
  eventAriaLabelAllDay: 'Весь день',
  eventAriaLabelRecurring: 'Повторяется',
  resourceAriaLabel: (resourceName, position) => {
    if (position === 'following') {
      return resourceName;
    }
    return `${position === 'first' ? 'Ресурсы' : 'Ресурс'}: ${resourceName}`;
  },
  eventAriaLabel: ({ title, when, date, resource, recurring }) =>
    [title, when, date, resource, recurring].filter(Boolean).join(', '),
};

const ruRUCalendar: SchedulerCalendarTranslations = {
  // ResourcesTree
  resourcesLabel: 'Ресурсы',

  // ViewSwitcher
  agenda: 'Расписание',
  day: 'День',
  month: 'Месяц',
  other: 'Другое',
  today: 'Сегодня',
  week: 'Неделя',
  time: 'Время',
  days: 'Дни',
  months: 'Месяцы',
  weeks: 'Недели',
  years: 'Годы',
  viewSwitcherAriaLabel: 'Режимы просмотра',

  // DateNavigator
  closeSidePanel: 'Закрыть боковую панель',
  openSidePanel: 'Открыть боковую панель',

  // SidePanelDrawer (small screens)
  openMenu: 'Открыть меню',

  // Preferences menu
  amPm12h: '12-часовой формат (1:00PM)',
  hour24h: '24-часовой формат (13:00)',
  preferencesMenu: 'Настройки',
  showWeekends: 'Показывать выходные',
  showEmptyDaysInAgenda: 'Показывать пустые дни',
  showWeekNumber: 'Показывать номер недели',
  timeFormat: 'Формат времени',
  viewSpecificOptions: (view) => {
    const viewNames = {
      agenda: 'Расписание',
      day: 'День',
      week: 'Неделя',
      month: 'Месяц',
    };
    return `Настройки режима «${viewNames[view]}»`;
  },
  startWeekOn: 'Первый день недели',
  weekdaySunday: 'Воскресенье',
  weekdayMonday: 'Понедельник',
  weekdaySaturday: 'Суббота',

  // Grid cells
  calendarGridAriaLabel: (range) => `${range}, календарь событий`,
  gridCellAriaLabel: (date, eventCount) => {
    if (eventCount === 0) {
      return `${date}, нет событий`;
    }
    return `${date}, ${eventCount} ${getPluralForm(eventCount, {
      one: 'событие',
      few: 'события',
      many: 'событий',
    })}`;
  },

  // WeekView
  allDay: 'Весь день',
  dayGridLabel: 'События на весь день и на несколько дней',
  timeGridLabel: 'События с указанным временем',
  gridHeaderRowLabel: 'Дни',

  // MonthView
  goToDay: (date) => `Перейти к дате: ${date}`,
  hiddenEvents: (hiddenEventsCount) => `Ещё ${hiddenEventsCount}…`,
  nextTimeSpan: (timeSpan) => {
    const labels = {
      agenda: 'Следующий период',
      day: 'Следующий день',
      week: 'Следующая неделя',
      month: 'Следующий месяц',
    };
    return labels[timeSpan];
  },
  previousTimeSpan: (timeSpan) => {
    const labels = {
      agenda: 'Предыдущий период',
      day: 'Предыдущий день',
      week: 'Предыдущая неделя',
      month: 'Предыдущий месяц',
    };
    return labels[timeSpan];
  },
  weekAbbreviation: 'Нед.',
  weekNumberAriaLabel: (weekNumber) => `Неделя ${weekNumber}`,

  // AgendaView
  agendaViewEmptyStateLabel: 'Нет предстоящих событий',

  // EventItem
  eventItemMultiDayLabel: (endDate) => `Заканчивается ${endDate}`,
  eventItemEndTimeLabel: (endTime) => `До ${endTime}`,

  // MiniCalendar
  miniCalendarLabel: 'Календарь',
  miniCalendarGoToPreviousMonth: 'Показать предыдущий месяц в календаре',
  miniCalendarGoToNextMonth: 'Показать следующий месяц в календаре',

  // Main calendar region
  calendarContentAriaLabel: 'Содержимое календаря',
  visibleRangeAnnouncement: (view, range) => `Режим «${view}», ${range}`,

  // Timeline title sub grid
  timelineResourceTitleHeader: 'Название ресурса',
};

const ruRUTimeline: SchedulerTimelineTranslations = {
  // Timeline title sub grid
  timelineResourceTitleHeader: 'Название ресурса',
  timelineResourceExpand: 'Развернуть ресурс',
  timelineResourceCollapse: 'Свернуть ресурс',

  // Dependency dialog
  dependencyEditTitle: 'Редактирование зависимости',
  dependencyDetailsTitle: 'Сведения о зависимости',
  dependencySourceLabel: 'От',
  dependencyTargetLabel: 'К',
  dependencyTypeLabel: 'Тип',
  dependencyLagLabel: 'Задержка',
  dependencyLagUnitAriaLabel: 'Единица задержки',
  dependencyNoLag: 'Нет',
  dependencyInvalidLagError: 'Введите целое число не меньше 0.',
  dependencyAllDayLagIgnored:
    'Событие на весь день может ждать только целое число дней, поэтому эта задержка ничего не добавляет.',
  dependencyAllDayLagRounded: (lag) =>
    `Событие на весь день может ждать только целое число дней: ${lag}.`,
  dependencyUpdateCascadeBlockedError:
    'Это изменение переместило бы событие, доступное только для чтения, поэтому оно не применено.',
  dependencyUpdateDatesNotWritableError:
    'Это изменение переместило бы событие, даты которого нельзя изменить, поэтому оно не применено.',
  dependencyUpdateNotFoundError: 'Эта зависимость больше не существует.',
  dependencyTypeFinishToStart: 'Окончание — начало',
  dependencyTypeStartToStart: 'Начало — начало',
  dependencyTypeFinishToFinish: 'Окончание — окончание',
  dependencyTypeStartToFinish: 'Начало — окончание',
  dependencyLagUnitMinutes: 'минуты',
  dependencyLagUnitHours: 'часы',
  dependencyLagUnitDays: 'дни',
  dependencyLagUnitWeeks: 'недели',
  dependencyLag: (amount, unit) => `${amount} ${getPluralForm(amount, lagUnitNames[unit])}`,

  // Dependency context menu and dialog actions
  dependencyActionsAriaLabel: 'Действия с зависимостью',
  editDependency: 'Редактировать зависимость',
  showDependencyDetails: 'Показать подробности',
  deleteDependency: 'Удалить',

  // Accessible description of an event that waits on dependencies
  dependencyFinishToStartDescription: ({ title, lag }) =>
    `Не может начаться, пока не завершится «${title}»${formatLag(lag)}.`,
  dependencyStartToStartDescription: ({ title, lag }) =>
    `Не может начаться, пока не начнётся «${title}»${formatLag(lag)}.`,
  dependencyFinishToFinishDescription: ({ title, lag }) =>
    `Не может завершиться, пока не завершится «${title}»${formatLag(lag)}.`,
  dependencyStartToFinishDescription: ({ title, lag }) =>
    `Не может завершиться, пока не начнётся «${title}»${formatLag(lag)}.`,
};

export const ruRU: SchedulerLocalization = getSchedulerLocalization({
  dialog: ruRUDialog,
  event: ruRUEvent,
  calendar: ruRUCalendar,
  timeline: ruRUTimeline,
});
