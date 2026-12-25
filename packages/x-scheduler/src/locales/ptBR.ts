import { getSchedulerLocalization } from '../utils/getSchedulerLocalization';
import type {
  SchedulerLocalization,
  SchedulerDialogTranslations,
  SchedulerEventTranslations,
  SchedulerCalendarTranslations,
  SchedulerTimelineTranslations,
} from '../utils/getSchedulerLocalization';

const colorNames: Record<string, string> = {
  red: 'vermelho',
  pink: 'rosa',
  purple: 'roxo',
  indigo: 'índigo',
  blue: 'azul',
  teal: 'azul-petróleo',
  green: 'verde',
  lime: 'verde-limão',
  amber: 'âmbar',
  orange: 'laranja',
  grey: 'cinza',
};

// Singular and plural of each lag unit.
const lagUnitNames: Record<string, [string, string]> = {
  minute: ['minuto', 'minutos'],
  hour: ['hora', 'horas'],
  day: ['dia', 'dias'],
  week: ['semana', 'semanas'],
};

const withLag = (lag: string | null) => (lag === null ? '' : `${lag} `);

const ptBRDialog: SchedulerDialogTranslations = {
  // EventDialog
  colorPickerLabel: 'Cor do evento',
  colorSectionLabel: 'Cor',
  dateTimeSectionLabel: 'Data e hora',
  resourceColorSectionLabel: 'Recurso e cor',
  allDayLabel: 'O dia todo',
  closeButtonAriaLabel: 'Fechar',
  closeButtonLabel: 'Fechar',
  editEventButtonAriaLabel: 'Editar evento',
  deleteEventButtonAriaLabel: 'Excluir evento',
  eventActionsToolbarAriaLabel: 'Ações do evento',
  deleteEvent: 'Excluir evento',
  deleteConfirmationTitle: 'Excluir este evento?',
  deleteConfirmationMessage:
    'Esta ação não pode ser desfeita. Tem certeza de que deseja continuar?',
  cancel: 'Cancelar',
  editEvent: 'Editar evento',
  showEventDetails: 'Mostrar detalhes',
  // duplicateEvent: 'Duplicate',
  // copyEvent: 'Copy',
  // cutEvent: 'Cut',
  eventContextMenuAriaLabel: 'Ações do evento',
  gridContextMenuAriaLabel: 'Ações da grade',
  newEvent: 'Novo evento',
  // pasteEvent: 'Paste',
  descriptionLabel: 'Descrição',
  endDateLabel: 'Data de término',
  endTimeLabel: 'Hora de término',
  eventTitleAriaLabel: 'Título do evento',
  newEventDialogLabel: (date) => `Novo evento, ${date}`,
  generalTabLabel: 'Geral',
  labelNoResource: 'Sem recurso',
  labelInvalidResource: 'Recurso inválido',
  recurrenceLabel: 'Recorrência',
  recurrenceNoRepeat: 'Não repetir',
  recurrenceCustomRepeat: 'Regra de repetição personalizada',
  recurrenceDailyPresetLabel: 'Repete diariamente',
  recurrenceDailyFrequencyLabel: 'dias',
  recurrenceEndsLabel: 'Termina',
  recurrenceEndsAfterLabel: 'Após',
  recurrenceEndsNeverLabel: 'Nunca',
  recurrenceEndsUntilLabel: 'Até',
  recurrenceEndsTimesLabel: 'vezes',
  recurrenceEveryLabel: 'A cada',
  recurrenceRepeatLabel: 'Repetir',
  recurrenceTabLabel: 'Recorrência',
  recurrenceTimezoneLabel: (timezone) => `Fuso horário: ${timezone}`,
  recurrenceLabelTimezoneSuffix: (timezone) => `(${timezone})`,
  recurrenceMainSelectCustomLabel: 'Recorrência',
  recurrenceWeeklyFrequencyLabel: 'semanas',
  recurrenceWeeklyPresetLabel: ({ weekdayName }) => `Repete semanalmente (${weekdayName})`,
  recurrenceMonthlyFrequencyLabel: 'meses',
  recurrenceMonthlyDayOfMonthLabel: (dayNumber) => `Dia ${dayNumber}`,
  recurrenceMonthlyLastWeekAriaLabel: ({ weekdayName }) => `${weekdayName} da última semana do mês`,
  recurrenceMonthlyLastWeekLabel: ({ weekdayName }) => `${weekdayName} da última semana`,
  recurrenceMonthlyPresetLabel: (dayNumber) => `Repete mensalmente no dia ${dayNumber}`,
  recurrenceMonthlyWeekNumberAriaLabel: ({ ord, weekdayName }) => `${ord}ª ${weekdayName} do mês`,
  recurrenceMonthlyWeekNumberLabel: ({ ord, weekdayName }) => `${ord}ª ${weekdayName}`,
  recurrenceWeeklyMonthlySpecificInputsLabel: 'Em',
  recurrenceYearlyFrequencyLabel: 'anos',
  recurrenceYearlyPresetLabel: (date) => `Repete anualmente em ${date}`,
  noResourceAriaLabel: 'Sem recurso',
  selectColorAriaLabel: (color) => `Selecionar ${colorNames[color] ?? color} como cor do evento`,
  resourceLabel: 'Recurso',
  invalidDateError: 'Insira uma data válida.',
  invalidTimeError: 'Insira uma hora válida.',
  requiredResourceError: 'O recurso é obrigatório.',
  saveChanges: 'Salvar',
  // savingChanges: 'Saving',
  startDateAfterEndDateError: 'A data de término não pode ser anterior à data de início.',
  startDateLabel: 'Data de início',
  startTimeAfterEndTimeError: 'A hora de término deve ser posterior à hora de início.',
  startTimeLabel: 'Hora de início',

  // RecurringScopeDialog
  all: 'Todos os eventos',
  confirm: 'Confirmar',
  onlyThis: 'Apenas este evento',
  radioGroupAriaLabel: 'Escopo de edição de eventos recorrentes',
  thisAndFollowing: 'Este evento e seguintes',
  title: 'Aplicar esta alteração a:',

  // Errors
  somethingWentWrongError: 'Algo deu errado. Tente novamente.',
  // loadingError: 'The events could not be loaded.',
  // savingError: 'The change could not be saved.',
  // loadingAnnouncement: 'Loading events',
  // savedAnnouncement: 'Saved',
  // errorContainerLabel: 'Errors',
  // retryButtonLabel: 'Try again',
  // eventNotLoadedError: 'This event is no longer available, so the change was not applied.',
  eventChangedWhileConfirmingError:
    'Este evento mudou enquanto a confirmação de exclusão estava aberta, então ele não foi excluído. Tente excluí-lo novamente.',
  // eventChangedWhileDraggingError: 'This event changed while it was being moved, so the change was not applied. Try again.',
  datesNotWritableError: 'Esta data não pode ser alterada, então a alteração não foi aplicada.',
  // recurrenceNotWritableError: 'This change requires editing read-only recurrence settings.',
  eventNotCreatableError:
    'Isto não pode ser salvo como um novo evento, então a alteração não foi aplicada.',
  readOnlyEventMovedError: (title) =>
    `Esta alteração moveria o evento somente leitura "${title}", então não foi aplicada.`,
  unwritableEventMovedError: (title) =>
    `Esta alteração moveria o evento "${title}", cujas datas não podem ser alteradas, então não foi aplicada.`,
  dependencyCascadeBlockedError:
    'Esta dependência moveria um evento somente leitura, então não foi criada.',
  dependencyDatesNotWritableError:
    'Esta dependência moveria um evento cujas datas não podem ser alteradas, então não foi criada.',
  dependencyCycleError: 'Esta dependência criaria um ciclo entre eventos.',
  dependencyDuplicateError: 'Já existe uma dependência deste tipo entre esses dois eventos.',
  dependencyRecurringEventError: 'Dependências não podem envolver eventos recorrentes.',
  dependencyReadOnlyError: 'Não é possível alterar dependências no modo somente leitura.',
  dependencyUnknownEventError:
    'Esta dependência não pode ser criada porque um de seus eventos não existe mais.',
};

const ptBREvent: SchedulerEventTranslations = {
  // Event accessible name
  eventAriaLabelTimeRange: (start, end) => `${start} a ${end}`,
  eventAriaLabelDateRange: (start, end) => `De ${start} a ${end}`,
  eventAriaLabelAllDay: 'O dia todo',
  eventAriaLabelRecurring: 'Recorrente',
  // eventAriaLabelSaving: 'Saving',
  resourceAriaLabel: (resourceName, position) => {
    if (position === 'following') {
      return resourceName;
    }
    return `${position === 'first' ? 'Recursos' : 'Recurso'}: ${resourceName}`;
  },
  eventAriaLabel: ({ title, when, date, resource, recurring }) =>
    [title, when, date, resource, recurring].filter(Boolean).join(', '),
};

const ptBRCalendar: SchedulerCalendarTranslations = {
  // ResourcesTree
  resourcesLabel: 'Recursos',

  // ViewSwitcher
  agenda: 'Agenda',
  day: 'Dia',
  month: 'Mês',
  other: 'Outro',
  today: 'Hoje',
  week: 'Semana',
  time: 'Hora',
  days: 'Dias',
  months: 'Meses',
  weeks: 'Semanas',
  years: 'Anos',
  viewSwitcherAriaLabel: 'Visualizações',

  // DateNavigator
  closeSidePanel: 'Fechar painel lateral',
  openSidePanel: 'Abrir painel lateral',

  // SidePanelDrawer (small screens)
  openMenu: 'Abrir menu',

  // Preferences menu
  amPm12h: '12 horas (1:00PM)',
  hour24h: '24 horas (13:00)',
  preferencesMenu: 'Configurações',
  showWeekends: 'Mostrar fins de semana',
  showEmptyDaysInAgenda: 'Mostrar dias vazios',
  showWeekNumber: 'Mostrar número da semana',
  timeFormat: 'Formato da hora',
  viewSpecificOptions: (view) => `Opções da visualização ${view}`,
  startWeekOn: 'Início da semana',
  weekdaySunday: 'Domingo',
  weekdayMonday: 'Segunda-feira',
  weekdaySaturday: 'Sábado',

  // Grid cells
  calendarGridAriaLabel: (range) => `${range}, calendário de eventos`,
  gridCellAriaLabel: (date, eventCount) => {
    if (eventCount === 0) {
      return `${date}, nenhum evento`;
    }
    return `${date}, ${eventCount === 1 ? '1 evento' : `${eventCount} eventos`}`;
  },

  // WeekView
  allDay: 'O dia todo',
  dayGridLabel: 'Eventos de dia inteiro e de vários dias',
  timeGridLabel: 'Eventos com horário',
  gridHeaderRowLabel: 'Dias',

  // MonthView
  goToDay: (date) => `Ir para ${date}`,
  hiddenEvents: (hiddenEventsCount) => `${hiddenEventsCount} mais…`,
  nextTimeSpan: (timeSpan) => `Próximo(a) ${timeSpan}`,
  previousTimeSpan: (timeSpan) => `${timeSpan} anterior`,
  weekAbbreviation: 'S',
  weekNumberAriaLabel: (weekNumber) => `Semana ${weekNumber}`,

  // AgendaView
  agendaViewEmptyStateLabel: 'Nenhum evento próximo',

  // EventItem
  eventItemMultiDayLabel: (endDate) => `Termina em ${endDate}`,
  // eventItemEndTimeLabel: endTime => `Until ${endTime}`,

  // MiniCalendar
  miniCalendarLabel: 'Calendário',
  miniCalendarGoToPreviousMonth: 'Mostrar mês anterior no calendário',
  miniCalendarGoToNextMonth: 'Mostrar próximo mês no calendário',

  // Main calendar region
  calendarContentAriaLabel: 'Conteúdo do calendário',
  visibleRangeAnnouncement: (view, range) => `Visualização: ${view}, ${range}`,

  // Timeline title sub grid
  timelineResourceTitleHeader: 'Título do recurso',
};

const ptBRTimeline: SchedulerTimelineTranslations = {
  // Timeline title sub grid
  timelineResourceTitleHeader: 'Título do recurso',
  timelineResourceExpand: 'Expandir recurso',
  timelineResourceCollapse: 'Recolher recurso',

  // Dependency dialog
  dependencyEditTitle: 'Editar dependência',
  dependencyDetailsTitle: 'Detalhes da dependência',
  dependencySourceLabel: 'De',
  dependencyTargetLabel: 'Para',
  dependencyTypeLabel: 'Tipo',
  dependencyLagLabel: 'Latência',
  dependencyLagUnitAriaLabel: 'Unidade de latência',
  dependencyNoLag: 'Nenhuma',
  dependencyInvalidLagError: 'Insira um número inteiro, 0 ou maior.',
  dependencyAllDayLagIgnored:
    'Um evento de dia inteiro só pode esperar dias inteiros, então esta latência não adiciona espera.',
  dependencyAllDayLagRounded: (lag) =>
    `Um evento de dia inteiro só pode esperar dias inteiros: ${lag}.`,
  dependencyUpdateCascadeBlockedError:
    'Esta alteração moveria um evento somente leitura, então não foi aplicada.',
  dependencyUpdateDatesNotWritableError:
    'Esta alteração moveria um evento cujas datas não podem ser alteradas, então não foi aplicada.',
  dependencyUpdateNotFoundError: 'Esta dependência não existe mais.',
  dependencyTypeFinishToStart: 'Término a início',
  dependencyTypeStartToStart: 'Início a início',
  dependencyTypeFinishToFinish: 'Término a término',
  dependencyTypeStartToFinish: 'Início a término',
  dependencyLagUnitMinutes: 'minutos',
  dependencyLagUnitHours: 'horas',
  dependencyLagUnitDays: 'dias',
  dependencyLagUnitWeeks: 'semanas',
  dependencyLag: (amount, unit) => {
    const names = lagUnitNames[unit];
    if (!names) {
      return `${amount} ${unit}`;
    }
    return `${amount} ${amount === 1 ? names[0] : names[1]}`;
  },

  // Dependency context menu and dialog actions
  dependencyActionsAriaLabel: 'Ações da dependência',
  editDependency: 'Editar dependência',
  showDependencyDetails: 'Mostrar detalhes',
  deleteDependency: 'Excluir',

  // Accessible description of an event that waits on dependencies
  dependencyFinishToStartDescription: ({ title, lag }) =>
    `Só pode começar ${withLag(lag)}após o término de ${title}.`,
  dependencyStartToStartDescription: ({ title, lag }) =>
    `Só pode começar ${withLag(lag)}após o início de ${title}.`,
  dependencyFinishToFinishDescription: ({ title, lag }) =>
    `Só pode terminar ${withLag(lag)}após o término de ${title}.`,
  dependencyStartToFinishDescription: ({ title, lag }) =>
    `Só pode terminar ${withLag(lag)}após o início de ${title}.`,
};

export const ptBR: SchedulerLocalization = getSchedulerLocalization({
  dialog: ptBRDialog,
  event: ptBREvent,
  calendar: ptBRCalendar,
  timeline: ptBRTimeline,
});
