import { getSchedulerLocalization } from '../utils/getSchedulerLocalization';
import type {
  SchedulerLocalization,
  SchedulerDialogTranslations,
  SchedulerEventTranslations,
  SchedulerCalendarTranslations,
  SchedulerTimelineTranslations,
} from '../utils/getSchedulerLocalization';

const colorNames: Record<string, string> = {
  red: 'rood',
  pink: 'roze',
  purple: 'paars',
  indigo: 'indigo',
  blue: 'blauw',
  teal: 'blauwgroen',
  green: 'groen',
  lime: 'limoengroen',
  amber: 'amber',
  orange: 'oranje',
  grey: 'grijs',
};

const viewNames: Record<string, string> = {
  day: 'dag',
  week: 'week',
  month: 'maand',
  agenda: 'agenda',
};

// Singular and plural of each lag unit.
const lagUnitNames: Record<string, [string, string]> = {
  minute: ['minuut', 'minuten'],
  hour: ['uur', 'uur'],
  day: ['dag', 'dagen'],
  week: ['week', 'weken'],
};

const untilAfterLag = (lag: string | null) => (lag === null ? 'totdat' : `tot ${lag} nadat`);

const nlNLDialog: SchedulerDialogTranslations = {
  // EventDialog
  colorPickerLabel: 'Gebeurteniskleur',
  colorSectionLabel: 'Kleur',
  dateTimeSectionLabel: 'Datum en tijd',
  resourceColorSectionLabel: 'Resource en kleur',
  allDayLabel: 'Hele dag',
  closeButtonAriaLabel: 'Sluiten',
  closeButtonLabel: 'Sluiten',
  editEventButtonAriaLabel: 'Gebeurtenis bewerken',
  deleteEventButtonAriaLabel: 'Gebeurtenis verwijderen',
  eventActionsToolbarAriaLabel: 'Acties voor gebeurtenis',
  deleteEvent: 'Gebeurtenis verwijderen',
  deleteConfirmationTitle: 'Deze gebeurtenis verwijderen?',
  deleteConfirmationMessage:
    'Deze actie kan niet ongedaan worden gemaakt. Weet u zeker dat u wilt doorgaan?',
  cancel: 'Annuleren',
  editEvent: 'Gebeurtenis bewerken',
  showEventDetails: 'Details tonen',
  duplicateEvent: 'Dupliceren',
  copyEvent: 'Kopiëren',
  cutEvent: 'Knippen',
  eventContextMenuAriaLabel: 'Acties voor gebeurtenis',
  gridContextMenuAriaLabel: 'Acties voor raster',
  newEvent: 'Nieuwe gebeurtenis',
  pasteEvent: 'Plakken',
  descriptionLabel: 'Beschrijving',
  endDateLabel: 'Einddatum',
  endTimeLabel: 'Eindtijd',
  eventTitleAriaLabel: 'Titel van gebeurtenis',
  newEventDialogLabel: (date) => `Nieuwe gebeurtenis, ${date}`,
  generalTabLabel: 'Algemeen',
  labelNoResource: 'Geen resource',
  labelInvalidResource: 'Ongeldige resource',
  recurrenceLabel: 'Herhaling',
  recurrenceNoRepeat: 'Niet herhalen',
  recurrenceCustomRepeat: 'Aangepaste herhalingsregel',
  recurrenceDailyPresetLabel: 'Wordt dagelijks herhaald',
  recurrenceDailyFrequencyLabel: 'dagen',
  recurrenceEndsLabel: 'Eindigt',
  recurrenceEndsAfterLabel: 'Na',
  recurrenceEndsNeverLabel: 'Nooit',
  recurrenceEndsUntilLabel: 'Tot',
  recurrenceEndsTimesLabel: 'keer',
  recurrenceEveryLabel: 'Elke',
  recurrenceRepeatLabel: 'Herhalen',
  recurrenceTabLabel: 'Herhaling',
  recurrenceTimezoneLabel: (timezone) => `Tijdzone: ${timezone}`,
  recurrenceLabelTimezoneSuffix: (timezone) => `(${timezone})`,
  recurrenceMainSelectCustomLabel: 'Herhaling',
  recurrenceWeeklyFrequencyLabel: 'weken',
  recurrenceWeeklyPresetLabel: ({ weekdayName }) => `Wordt wekelijks herhaald op ${weekdayName}`,
  recurrenceMonthlyFrequencyLabel: 'maanden',
  recurrenceMonthlyDayOfMonthLabel: (dayNumber) => `Dag ${dayNumber}`,
  recurrenceMonthlyLastWeekAriaLabel: ({ weekdayName }) => `Laatste ${weekdayName} van de maand`,
  recurrenceMonthlyLastWeekLabel: ({ weekdayName }) => `Laatste ${weekdayName}`,
  recurrenceMonthlyPresetLabel: (dayNumber) => `Wordt maandelijks herhaald op dag ${dayNumber}`,
  recurrenceMonthlyWeekNumberAriaLabel: ({ ord, weekdayName }) =>
    `${ord}e ${weekdayName} van de maand`,
  recurrenceMonthlyWeekNumberLabel: ({ ord, weekdayName }) => `${ord}e ${weekdayName}`,
  recurrenceWeeklyMonthlySpecificInputsLabel: 'Op',
  recurrenceYearlyFrequencyLabel: 'jaren',
  recurrenceYearlyPresetLabel: (date) => `Wordt jaarlijks herhaald op ${date}`,
  noResourceAriaLabel: 'Geen specifieke resource',
  selectColorAriaLabel: (color) => `Selecteer ${colorNames[color] ?? color} als gebeurteniskleur`,
  resourceLabel: 'Resource',
  invalidDateError: 'Voer een geldige datum in.',
  invalidTimeError: 'Voer een geldige tijd in.',
  requiredResourceError: 'Een resource is vereist.',
  saveChanges: 'Opslaan',
  startDateAfterEndDateError: 'De einddatum mag niet voor de startdatum liggen.',
  startDateLabel: 'Startdatum',
  startTimeAfterEndTimeError: 'De eindtijd moet na de starttijd liggen.',
  startTimeLabel: 'Starttijd',

  // RecurringScopeDialog
  all: 'Alle gebeurtenissen',
  confirm: 'Bevestigen',
  onlyThis: 'Alleen deze gebeurtenis',
  radioGroupAriaLabel: 'Bereik voor bewerken van terugkerende gebeurtenissen',
  thisAndFollowing: 'Deze en volgende gebeurtenissen',
  title: 'Deze wijziging toepassen op:',

  // Errors
  somethingWentWrongError: 'Er is iets misgegaan. Probeer het opnieuw.',
  eventNotLoadedError:
    'Deze gebeurtenis wordt nog opgeslagen, dus de wijziging is niet toegepast. Probeer het opnieuw zodra deze is opgeslagen.',
  eventChangedWhileConfirmingError:
    'Deze gebeurtenis is gewijzigd terwijl de verwijderbevestiging openstond, dus de verwijdering is niet toegepast. Probeer de gebeurtenis opnieuw te verwijderen.',
  datesNotWritableError:
    'Deze datum kan niet worden gewijzigd, dus de wijziging is niet toegepast.',
  recurrenceNotWritableError:
    'Voor deze wijziging moeten alleen-lezen herhalingsinstellingen worden bewerkt.',
  eventNotCreatableError:
    'Dit kan niet als een nieuwe gebeurtenis worden opgeslagen, dus de wijziging is niet toegepast.',
  readOnlyEventMovedError: (title) =>
    `Deze wijziging zou de alleen-lezen gebeurtenis "${title}" verplaatsen en is daarom niet toegepast.`,
  unwritableEventMovedError: (title) =>
    `Deze wijziging zou de gebeurtenis "${title}" verplaatsen, waarvan de datums niet kunnen worden gewijzigd, en is daarom niet toegepast.`,
  dependencyCascadeBlockedError:
    'Deze afhankelijkheid zou een alleen-lezen gebeurtenis verplaatsen en is daarom niet aangemaakt.',
  dependencyDatesNotWritableError:
    'Deze afhankelijkheid zou een gebeurtenis verplaatsen waarvan de datums niet kunnen worden gewijzigd, en is daarom niet aangemaakt.',
  dependencyCycleError:
    'Deze afhankelijkheid zou een kringverwijzing tussen gebeurtenissen veroorzaken.',
  dependencyDuplicateError:
    'Er bestaat al een afhankelijkheid van dit type tussen deze twee gebeurtenissen.',
  dependencyRecurringEventError:
    'Afhankelijkheden kunnen geen betrekking hebben op terugkerende gebeurtenissen.',
  dependencyReadOnlyError:
    'Afhankelijkheden kunnen niet worden gewijzigd terwijl de planner alleen-lezen is.',
  dependencyUnknownEventError:
    'Deze afhankelijkheid kan niet worden aangemaakt omdat een van de gebeurtenissen niet meer bestaat.',
};

const nlNLEvent: SchedulerEventTranslations = {
  // Event accessible name
  eventAriaLabelTimeRange: (start, end) => `${start} tot ${end}`,
  eventAriaLabelDateRange: (start, end) => `Van ${start} tot ${end}`,
  eventAriaLabelAllDay: 'Hele dag',
  eventAriaLabelRecurring: 'Terugkerend',
  resourceAriaLabel: (resourceName, position) => {
    if (position === 'following') {
      return resourceName;
    }
    return `${position === 'first' ? 'Resources' : 'Resource'}: ${resourceName}`;
  },
  eventAriaLabel: ({ title, when, date, resource, recurring }) =>
    [title, when, date, resource, recurring].filter(Boolean).join(', '),
};

const nlNLCalendar: SchedulerCalendarTranslations = {
  // ResourcesTree
  resourcesLabel: 'Resources',

  // ViewSwitcher
  agenda: 'Agenda',
  day: 'Dag',
  month: 'Maand',
  other: 'Overig',
  today: 'Vandaag',
  week: 'Week',
  time: 'Tijd',
  days: 'Dagen',
  months: 'Maanden',
  weeks: 'Weken',
  years: 'Jaren',
  viewSwitcherAriaLabel: 'Weergaven',

  // DateNavigator
  closeSidePanel: 'Zijpaneel sluiten',
  openSidePanel: 'Zijpaneel openen',

  // SidePanelDrawer (small screens)
  openMenu: 'Menu openen',

  // Preferences menu
  amPm12h: '12-uurs (1:00PM)',
  hour24h: '24-uurs (13:00)',
  preferencesMenu: 'Voorkeuren',
  showWeekends: 'Weekenden tonen',
  showEmptyDaysInAgenda: 'Lege dagen tonen',
  showWeekNumber: 'Weeknummer tonen',
  timeFormat: 'Tijdnotatie',
  viewSpecificOptions: (view) =>
    viewNames[view] ? `Opties voor ${viewNames[view]}weergave` : `Opties voor weergave ${view}`,
  startWeekOn: 'Week beginnen op',
  weekdaySunday: 'Zondag',
  weekdayMonday: 'Maandag',
  weekdaySaturday: 'Zaterdag',

  // Grid cells
  calendarGridAriaLabel: (range) => `${range}, gebeurteniskalender`,
  gridCellAriaLabel: (date, eventCount) => {
    if (eventCount === 0) {
      return `${date}, geen gebeurtenissen`;
    }
    return `${date}, ${eventCount === 1 ? '1 gebeurtenis' : `${eventCount} gebeurtenissen`}`;
  },

  // WeekView
  allDay: 'Hele dag',
  dayGridLabel: 'Gebeurtenissen van een hele dag en meerdere dagen',
  timeGridLabel: 'Gebeurtenissen met tijd',
  gridHeaderRowLabel: 'Dagen',

  // MonthView
  goToDay: (date) => `Ga naar ${date}`,
  hiddenEvents: (hiddenEventsCount) => `${hiddenEventsCount} meer…`,
  nextTimeSpan: (timeSpan) => `Volgende ${viewNames[timeSpan] ?? timeSpan}`,
  previousTimeSpan: (timeSpan) => `Vorige ${viewNames[timeSpan] ?? timeSpan}`,
  weekAbbreviation: 'W',
  weekNumberAriaLabel: (weekNumber) => `Week ${weekNumber}`,

  // AgendaView
  agendaViewEmptyStateLabel: 'Geen aankomende gebeurtenissen',

  // EventItem
  eventItemMultiDayLabel: (endDate) => `Eindigt op ${endDate}`,
  eventItemEndTimeLabel: (endTime) => `Tot ${endTime}`,

  // MiniCalendar
  miniCalendarLabel: 'Kalender',
  miniCalendarGoToPreviousMonth: 'Vorige maand in kalender tonen',
  miniCalendarGoToNextMonth: 'Volgende maand in kalender tonen',

  // Main calendar region
  calendarContentAriaLabel: 'Kalenderinhoud',
  visibleRangeAnnouncement: (view, range) => `${view}weergave, ${range}`,

  // Timeline title sub grid
  timelineResourceTitleHeader: 'Resourcetitel',
};

const nlNLTimeline: SchedulerTimelineTranslations = {
  // Timeline title sub grid
  timelineResourceTitleHeader: 'Resourcetitel',
  timelineResourceExpand: 'Resource uitklappen',
  timelineResourceCollapse: 'Resource inklappen',

  // Dependency dialog
  dependencyEditTitle: 'Afhankelijkheid bewerken',
  dependencyDetailsTitle: 'Details van afhankelijkheid',
  dependencySourceLabel: 'Van',
  dependencyTargetLabel: 'Naar',
  dependencyTypeLabel: 'Type',
  dependencyLagLabel: 'Vertraging',
  dependencyLagUnitAriaLabel: 'Eenheid van vertraging',
  dependencyNoLag: 'Geen',
  dependencyInvalidLagError: 'Voer een geheel getal in van 0 of hoger.',
  dependencyAllDayLagIgnored:
    'Een gebeurtenis van een hele dag kan alleen hele dagen wachten, dus deze vertraging voegt geen wachttijd toe.',
  dependencyAllDayLagRounded: (lag) =>
    `Een gebeurtenis van een hele dag kan alleen hele dagen wachten: ${lag}.`,
  dependencyUpdateCascadeBlockedError:
    'Deze wijziging zou een alleen-lezen gebeurtenis verplaatsen en is daarom niet toegepast.',
  dependencyUpdateDatesNotWritableError:
    'Deze wijziging zou een gebeurtenis verplaatsen waarvan de datums niet kunnen worden gewijzigd, en is daarom niet toegepast.',
  dependencyUpdateNotFoundError: 'Deze afhankelijkheid bestaat niet meer.',
  dependencyTypeFinishToStart: 'Einde naar start',
  dependencyTypeStartToStart: 'Start naar start',
  dependencyTypeFinishToFinish: 'Einde naar einde',
  dependencyTypeStartToFinish: 'Start naar einde',
  dependencyLagUnitMinutes: 'minuten',
  dependencyLagUnitHours: 'uur',
  dependencyLagUnitDays: 'dagen',
  dependencyLagUnitWeeks: 'weken',
  dependencyLag: (amount, unit) => {
    const names = lagUnitNames[unit];
    if (!names) {
      return `${amount} ${unit}`;
    }
    return `${amount} ${amount === 1 ? names[0] : names[1]}`;
  },

  // Dependency context menu and dialog actions
  dependencyActionsAriaLabel: 'Acties voor afhankelijkheid',
  editDependency: 'Afhankelijkheid bewerken',
  showDependencyDetails: 'Details tonen',
  deleteDependency: 'Verwijderen',

  // Accessible description of an event that waits on dependencies
  dependencyFinishToStartDescription: ({ title, lag }) =>
    `Kan niet starten ${untilAfterLag(lag)} ${title} is afgelopen.`,
  dependencyStartToStartDescription: ({ title, lag }) =>
    `Kan niet starten ${untilAfterLag(lag)} ${title} is gestart.`,
  dependencyFinishToFinishDescription: ({ title, lag }) =>
    `Kan niet eindigen ${untilAfterLag(lag)} ${title} is afgelopen.`,
  dependencyStartToFinishDescription: ({ title, lag }) =>
    `Kan niet eindigen ${untilAfterLag(lag)} ${title} is gestart.`,
};

export const nlNL: SchedulerLocalization = getSchedulerLocalization({
  dialog: nlNLDialog,
  event: nlNLEvent,
  calendar: nlNLCalendar,
  timeline: nlNLTimeline,
});
