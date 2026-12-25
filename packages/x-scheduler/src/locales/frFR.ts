import { getSchedulerLocalization } from '../utils/getSchedulerLocalization';
import type {
  SchedulerLocalization,
  SchedulerDialogTranslations,
  SchedulerEventTranslations,
  SchedulerCalendarTranslations,
  SchedulerTimelineTranslations,
} from '../utils/getSchedulerLocalization';

const colorNames: Record<string, string> = {
  red: 'rouge',
  pink: 'rose',
  purple: 'violet',
  indigo: 'indigo',
  blue: 'bleu',
  teal: 'bleu canard',
  green: 'vert',
  lime: 'vert citron',
  amber: 'ambre',
  orange: 'orange',
  grey: 'gris',
};

// Singular and plural of each lag unit.
const lagUnitNames: Record<string, [string, string]> = {
  minute: ['minute', 'minutes'],
  hour: ['heure', 'heures'],
  day: ['jour', 'jours'],
  week: ['semaine', 'semaines'],
};

const afterLag = (lag: string | null) => (lag === null ? "qu'après" : `que ${lag} après`);

const frFRDialog: SchedulerDialogTranslations = {
  // EventDialog
  colorPickerLabel: "Couleur de l'événement",
  colorSectionLabel: 'Couleur',
  dateTimeSectionLabel: 'Date et heure',
  resourceColorSectionLabel: 'Ressource et couleur',
  allDayLabel: 'Toute la journée',
  closeButtonAriaLabel: 'Fermer',
  closeButtonLabel: 'Fermer',
  editEventButtonAriaLabel: "Modifier l'événement",
  deleteEventButtonAriaLabel: "Supprimer l'événement",
  eventActionsToolbarAriaLabel: "Actions de l'événement",
  deleteEvent: "Supprimer l'événement",
  deleteConfirmationTitle: 'Supprimer cet événement ?',
  deleteConfirmationMessage: 'Cette action est irréversible. Voulez-vous vraiment continuer ?',
  cancel: 'Annuler',
  editEvent: "Modifier l'événement",
  showEventDetails: 'Afficher les détails',
  // duplicateEvent: 'Duplicate',
  // copyEvent: 'Copy',
  // cutEvent: 'Cut',
  eventContextMenuAriaLabel: "Actions de l'événement",
  gridContextMenuAriaLabel: 'Actions de la grille',
  newEvent: 'Nouvel événement',
  // pasteEvent: 'Paste',
  descriptionLabel: 'Description',
  endDateLabel: 'Date de fin',
  endTimeLabel: 'Heure de fin',
  eventTitleAriaLabel: "Titre de l'événement",
  newEventDialogLabel: (date) => `Nouvel événement, ${date}`,
  generalTabLabel: 'Général',
  labelNoResource: 'Aucune ressource',
  labelInvalidResource: 'Ressource invalide',
  recurrenceLabel: 'Récurrence',
  recurrenceNoRepeat: 'Ne pas répéter',
  recurrenceCustomRepeat: 'Récurrence personnalisée',
  recurrenceDailyPresetLabel: 'Se répète tous les jours',
  recurrenceDailyFrequencyLabel: 'jours',
  recurrenceEndsLabel: 'Se termine',
  recurrenceEndsAfterLabel: 'Après',
  recurrenceEndsNeverLabel: 'Jamais',
  recurrenceEndsUntilLabel: "Jusqu'à",
  recurrenceEndsTimesLabel: 'fois',
  recurrenceEveryLabel: 'Chaque',
  recurrenceRepeatLabel: 'Répéter',
  recurrenceTabLabel: 'Récurrence',
  recurrenceTimezoneLabel: (timezone) => `Fuseau horaire : ${timezone}`,
  recurrenceLabelTimezoneSuffix: (timezone) => `(${timezone})`,
  recurrenceMainSelectCustomLabel: 'Récurrence',
  recurrenceWeeklyFrequencyLabel: 'semaines',
  recurrenceWeeklyPresetLabel: ({ weekdayName }) => `Se répète chaque semaine le ${weekdayName}`,
  recurrenceMonthlyFrequencyLabel: 'mois',
  recurrenceMonthlyDayOfMonthLabel: (dayNumber) => `Jour ${dayNumber}`,
  recurrenceMonthlyLastWeekAriaLabel: ({ weekdayName }) =>
    `${weekdayName} de la dernière semaine du mois`,
  recurrenceMonthlyLastWeekLabel: ({ weekdayName }) => `${weekdayName} dernière semaine`,
  recurrenceMonthlyPresetLabel: (dayNumber) => `Se répète tous les mois le ${dayNumber}`,
  recurrenceMonthlyWeekNumberAriaLabel: ({ ord, weekdayName }) =>
    `${weekdayName} semaine ${ord} du mois`,
  recurrenceMonthlyWeekNumberLabel: ({ ord, weekdayName }) => `${weekdayName} semaine ${ord}`,
  recurrenceWeeklyMonthlySpecificInputsLabel: 'Le',
  recurrenceYearlyFrequencyLabel: 'années',
  recurrenceYearlyPresetLabel: (date) => `Se répète tous les ans le ${date}`,
  noResourceAriaLabel: 'Aucune ressource',
  selectColorAriaLabel: (color) =>
    `Sélectionner ${colorNames[color] ?? color} comme couleur de l'événement`,
  resourceLabel: 'Ressource',
  invalidDateError: 'Saisissez une date valide.',
  invalidTimeError: 'Saisissez une heure valide.',
  requiredResourceError: 'Une ressource est requise.',
  saveChanges: 'Enregistrer',
  // savingChanges: 'Saving',
  startDateAfterEndDateError: 'La date de fin ne peut pas être antérieure à la date de début.',
  startDateLabel: 'Date de début',
  startTimeAfterEndTimeError: "L'heure de fin doit être postérieure à l'heure de début.",
  startTimeLabel: 'Heure de début',

  // RecurringScopeDialog
  all: 'Tous les évènements',
  confirm: 'Confirmer',
  onlyThis: 'Seulement cet événement',
  radioGroupAriaLabel: "Modifier l'événement récurrent",
  thisAndFollowing: 'Cet événement et les suivants',
  title: 'Appliquer ce changement à :',

  // Errors
  somethingWentWrongError: "Une erreur s'est produite. Réessayez.",
  // loadingError: 'The events could not be loaded.',
  // savingError: 'The change could not be saved.',
  // loadingAnnouncement: 'Loading events',
  // savedAnnouncement: 'Saved',
  // errorContainerLabel: 'Errors',
  // retryButtonLabel: 'Try again',
  // eventNotLoadedError: 'This event is no longer available, so the change was not applied.',
  eventChangedWhileConfirmingError:
    "Cet événement a changé pendant que la confirmation de suppression était ouverte : la suppression n'a donc pas été appliquée. Essayez de le supprimer à nouveau.",
  // eventChangedWhileDraggingError: 'This event changed while it was being moved, so the change was not applied. Try again.',
  datesNotWritableError:
    "Cette date ne peut pas être modifiée : la modification n'a donc pas été appliquée.",
  // recurrenceNotWritableError: 'This change requires editing read-only recurrence settings.',
  eventNotCreatableError:
    "Ceci ne peut pas être enregistré comme nouvel événement : la modification n'a donc pas été appliquée.",
  readOnlyEventMovedError: (title) =>
    `Cette modification déplacerait l'événement en lecture seule « ${title} » : elle n'a donc pas été appliquée.`,
  unwritableEventMovedError: (title) =>
    `Cette modification déplacerait l'événement « ${title} », dont les dates ne peuvent pas être modifiées : elle n'a donc pas été appliquée.`,
  dependencyCascadeBlockedError:
    "Cette dépendance déplacerait un événement en lecture seule : elle n'a donc pas été créée.",
  dependencyDatesNotWritableError:
    "Cette dépendance déplacerait un événement dont les dates ne peuvent pas être modifiées : elle n'a donc pas été créée.",
  dependencyCycleError: 'Cette dépendance créerait un cycle entre les événements.',
  dependencyDuplicateError: 'Une dépendance de ce type existe déjà entre ces deux événements.',
  dependencyRecurringEventError:
    'Les dépendances ne peuvent pas concerner des événements récurrents.',
  dependencyReadOnlyError:
    'Les dépendances ne peuvent pas être modifiées tant que le planificateur est en lecture seule.',
  dependencyUnknownEventError:
    "Cette dépendance ne peut pas être créée, car l'un de ses événements n'existe plus.",
};

const frFREvent: SchedulerEventTranslations = {
  // Event accessible name
  eventAriaLabelTimeRange: (start, end) => `de ${start} à ${end}`,
  eventAriaLabelDateRange: (start, end) => `Du ${start} au ${end}`,
  eventAriaLabelAllDay: 'Toute la journée',
  eventAriaLabelRecurring: 'Récurrent',
  // eventAriaLabelSaving: 'Saving',
  resourceAriaLabel: (resourceName, position) => {
    if (position === 'following') {
      return resourceName;
    }
    return `${position === 'first' ? 'Ressources' : 'Ressource'} : ${resourceName}`;
  },
  eventAriaLabel: ({ title, when, date, resource, recurring }) =>
    [title, when, date, resource, recurring].filter(Boolean).join(', '),
};

const frFRCalendar: SchedulerCalendarTranslations = {
  // ResourcesTree
  resourcesLabel: 'Ressources',

  // ViewSwitcher
  agenda: 'Agenda',
  day: 'Jour',
  month: 'Mois',
  other: 'Autre',
  today: "Aujourd'hui",
  week: 'Semaine',
  time: 'Heure',
  days: 'Jours',
  months: 'Mois',
  weeks: 'Semaines',
  years: 'Années',
  viewSwitcherAriaLabel: 'Vues',

  // DateNavigator
  closeSidePanel: 'Fermer le panneau latéral',
  openSidePanel: 'Ouvrir le panneau latéral',

  // SidePanelDrawer (small screens)
  openMenu: 'Ouvrir le menu',

  // Preferences menu
  amPm12h: '12 heures (1:00PM)',
  hour24h: '24 heures (13:00)',
  preferencesMenu: 'Paramètres',
  showWeekends: 'Afficher les week-ends',
  showEmptyDaysInAgenda: 'Afficher les jours vides',
  showWeekNumber: 'Afficher le numéro de semaine',
  timeFormat: "Format de l'heure",
  viewSpecificOptions: (view) => `Options de la vue ${view}`,
  startWeekOn: 'Commencer la semaine le',
  weekdaySunday: 'Dimanche',
  weekdayMonday: 'Lundi',
  weekdaySaturday: 'Samedi',

  // Grid cells
  calendarGridAriaLabel: (range) => `${range}, calendrier des événements`,
  gridCellAriaLabel: (date, eventCount) => {
    if (eventCount === 0) {
      return `${date}, aucun événement`;
    }
    return `${date}, ${eventCount === 1 ? '1 événement' : `${eventCount} événements`}`;
  },

  // WeekView
  allDay: 'Toute la journée',
  dayGridLabel: 'Événements sur toute la journée et sur plusieurs jours',
  timeGridLabel: 'Événements avec horaire',
  gridHeaderRowLabel: 'Jours',

  // MonthView
  goToDay: (date) => `Aller au ${date}`,
  hiddenEvents: (hiddenEventsCount) => `${hiddenEventsCount} de plus…`,
  nextTimeSpan: (timeSpan) => `${timeSpan} suivant(e)`,
  previousTimeSpan: (timeSpan) => `${timeSpan} précédent(e)`,
  weekAbbreviation: 'S',
  weekNumberAriaLabel: (weekNumber) => `Semaine ${weekNumber}`,

  // AgendaView
  agendaViewEmptyStateLabel: 'Aucun événement à venir',

  // EventItem
  eventItemMultiDayLabel: (endDate) => `Se termine le ${endDate}`,
  eventItemEndTimeLabel: (endTime) => `Jusqu'à ${endTime}`,

  // MiniCalendar
  miniCalendarLabel: 'Calendrier',
  miniCalendarGoToPreviousMonth: 'Afficher le mois précédent dans le calendrier',
  miniCalendarGoToNextMonth: 'Afficher le mois suivant dans le calendrier',

  // Main calendar region
  calendarContentAriaLabel: 'Contenu du calendrier',
  visibleRangeAnnouncement: (view, range) => `Vue ${view}, ${range}`,

  // Timeline title sub grid
  timelineResourceTitleHeader: 'Titre de la ressource',
};

const frFRTimeline: SchedulerTimelineTranslations = {
  // Timeline title sub grid
  timelineResourceTitleHeader: 'Titre de la ressource',
  timelineResourceExpand: 'Développer la ressource',
  timelineResourceCollapse: 'Réduire la ressource',

  // Dependency dialog
  dependencyEditTitle: 'Modifier la dépendance',
  dependencyDetailsTitle: 'Détails de la dépendance',
  dependencySourceLabel: 'De',
  dependencyTargetLabel: 'À',
  dependencyTypeLabel: 'Type',
  dependencyLagLabel: 'Délai',
  dependencyLagUnitAriaLabel: 'Unité du délai',
  dependencyNoLag: 'Aucun',
  dependencyInvalidLagError: 'Saisissez un nombre entier, 0 ou plus.',
  dependencyAllDayLagIgnored:
    "Un événement sur toute la journée ne peut attendre que des jours entiers : ce délai n'ajoute donc aucune attente.",
  dependencyAllDayLagRounded: (lag) =>
    `Un événement sur toute la journée ne peut attendre que des jours entiers : ${lag}.`,
  dependencyUpdateCascadeBlockedError:
    "Cette modification déplacerait un événement en lecture seule : elle n'a donc pas été appliquée.",
  dependencyUpdateDatesNotWritableError:
    "Cette modification déplacerait un événement dont les dates ne peuvent pas être modifiées : elle n'a donc pas été appliquée.",
  dependencyUpdateNotFoundError: "Cette dépendance n'existe plus.",
  dependencyTypeFinishToStart: 'Fin à début',
  dependencyTypeStartToStart: 'Début à début',
  dependencyTypeFinishToFinish: 'Fin à fin',
  dependencyTypeStartToFinish: 'Début à fin',
  dependencyLagUnitMinutes: 'minutes',
  dependencyLagUnitHours: 'heures',
  dependencyLagUnitDays: 'jours',
  dependencyLagUnitWeeks: 'semaines',
  dependencyLag: (amount, unit) => {
    const names = lagUnitNames[unit];
    if (!names) {
      return `${amount} ${unit}`;
    }
    return `${amount} ${amount < 2 ? names[0] : names[1]}`;
  },

  // Dependency context menu and dialog actions
  dependencyActionsAriaLabel: 'Actions de la dépendance',
  editDependency: 'Modifier la dépendance',
  showDependencyDetails: 'Afficher les détails',
  deleteDependency: 'Supprimer',

  // Accessible description of an event that waits on dependencies
  dependencyFinishToStartDescription: ({ title, lag }) =>
    `Ne peut commencer ${afterLag(lag)} la fin de ${title}.`,
  dependencyStartToStartDescription: ({ title, lag }) =>
    `Ne peut commencer ${afterLag(lag)} le début de ${title}.`,
  dependencyFinishToFinishDescription: ({ title, lag }) =>
    `Ne peut se terminer ${afterLag(lag)} la fin de ${title}.`,
  dependencyStartToFinishDescription: ({ title, lag }) =>
    `Ne peut se terminer ${afterLag(lag)} le début de ${title}.`,
};

export const frFR: SchedulerLocalization = getSchedulerLocalization({
  dialog: frFRDialog,
  event: frFREvent,
  calendar: frFRCalendar,
  timeline: frFRTimeline,
});
