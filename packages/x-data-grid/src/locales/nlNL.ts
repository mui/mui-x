import type { GridLocaleText } from '../models/api/gridLocaleTextApi';
import { getGridLocalization, buildLocaleFormat } from '../utils/getGridLocalization';
import type { Localization } from '../utils/getGridLocalization';

const localeFormatNumber = buildLocaleFormat('nl-NL');

const sortDirections: Record<string, string> = {
  asc: 'oplopend',
  desc: 'aflopend',
};

const nlNLGrid: Partial<GridLocaleText> = {
  // Root
  noRowsLabel: 'Geen resultaten.',
  noResultsOverlayLabel: 'Geen resultaten gevonden.',
  noColumnsOverlayLabel: 'Geen kolommen',
  noColumnsOverlayManageColumns: 'Kolommen beheren',
  emptyPivotOverlayLabel:
    'Voeg velden toe aan rijen, kolommen en waarden om een draaitabel te maken',

  // Density selector toolbar button text
  toolbarDensity: 'Grootte',
  toolbarDensityLabel: 'Grootte',
  toolbarDensityCompact: 'Compact',
  toolbarDensityStandard: 'Normaal',
  toolbarDensityComfortable: 'Breed',

  // Undo/redo toolbar button text
  toolbarUndo: 'Ongedaan maken',
  toolbarRedo: 'Opnieuw',

  // Columns selector toolbar button text
  toolbarColumns: 'Kolommen',
  toolbarColumnsLabel: 'Kolommen selecteren',

  // Filters toolbar button text
  toolbarFilters: 'Filters',
  toolbarFiltersLabel: 'Filters tonen',
  toolbarFiltersTooltipHide: 'Filters verbergen',
  toolbarFiltersTooltipShow: 'Filters tonen',
  toolbarFiltersTooltipActive: (count) =>
    count !== 1 ? `${count} actieve filters` : `${count} actief filter`,

  // Quick filter toolbar field
  toolbarQuickFilterPlaceholder: 'Zoeken…',
  toolbarQuickFilterLabel: 'Zoeken',
  toolbarQuickFilterDeleteIconLabel: 'Wissen',

  // Export selector toolbar button text
  toolbarExport: 'Exporteren',
  toolbarExportLabel: 'Exporteren',
  toolbarExportCSV: 'Downloaden als CSV',
  toolbarExportPrint: 'Afdrukken',
  toolbarExportExcel: 'Downloaden als Excel-bestand',

  // Toolbar pivot button
  toolbarPivot: 'Draaitabel',

  // Toolbar charts button
  toolbarCharts: 'Grafieken',

  // Toolbar AI Assistant button
  toolbarAssistant: 'AI-assistent',

  // Formula bar (Premium formulas)
  formulaBarLabel: 'Formulebalk',
  formulaBarInputLabel: 'Formule',
  formulaBarAddressLabel: 'Actieve cel',

  // Computed columns (Premium)
  columnMenuAddComputedColumn: 'Berekende kolom toevoegen',
  columnMenuEditComputedColumn: 'Berekende kolom bewerken',
  columnMenuViewComputedColumn: 'Berekende kolom bekijken',
  columnMenuRemoveComputedColumn: 'Berekende kolom verwijderen',
  toolbarComputedColumns: 'Berekende kolommen',
  computedColumnsPanelTitle: 'Berekende kolommen',
  computedColumnsPanelCloseButton: 'Paneel voor berekende kolommen sluiten',
  computedColumnsPanelBackButton: 'Terug naar de lijst',
  computedColumnsPanelEmpty: 'Nog geen berekende kolommen',
  computedColumnsPanelAddButton: 'Berekende kolom toevoegen',
  computedColumnsPanelItemMenuLabel: 'Acties voor berekende kolom',
  computedColumnsPanelItemReadOnlyLabel: 'Alleen-lezen',
  computedColumnEditorNewTitle: 'Nieuwe berekende kolom',
  computedColumnEditorEditTitle: 'Berekende kolom bewerken',
  computedColumnEditorViewTitle: 'Berekende kolom bekijken',
  computedColumnReadOnlyHint: 'Deze berekende kolom kan niet worden bewerkt.',
  computedColumnNameLabel: 'Naam',
  computedColumnFieldLabel: 'Veld',
  computedColumnFormulaLabel: 'Formule',
  computedColumnTypeLabel: 'Resultaattype',
  computedColumnTypeNumber: 'Getal',
  computedColumnTypeString: 'Tekst',
  computedColumnTypeBoolean: 'Boolean',
  computedColumnTypeDate: 'Datum',
  computedColumnTypeDateTime: 'Datum en tijd',
  computedColumnFormatLabel: 'Notatie',
  computedColumnFormatStyleDecimal: 'Getal',
  computedColumnFormatStylePercent: 'Percentage',
  computedColumnFormatStyleCurrency: 'Valuta',
  computedColumnFormatCurrencyLabel: 'Valutacode',
  computedColumnFormatDecimalsLabel: 'Decimalen',
  computedColumnFormatGroupingLabel: 'Duizendtalscheidingsteken',
  computedColumnPreviewLabel: 'Voorbeeld',
  computedColumnPreviewRow: (rowIndex) => `Rij ${rowIndex}`,
  computedColumnPreviewNoRows: 'Geen rijen om weer te geven',
  computedColumnReferenceTitle: 'Invoegen',
  computedColumnReferenceColumns: 'Kolommen',
  computedColumnReferenceFunctions: 'Functies',
  computedColumnReferenceSearchPlaceholder: 'Zoeken',
  computedColumnReferenceNoResults: 'Geen overeenkomsten',
  computedColumnApplyButton: 'Toepassen',
  computedColumnAddButton: 'Kolom toevoegen',
  computedColumnCancelButton: 'Annuleren',
  computedColumnCloseButton: 'Sluiten',
  computedColumnDeleteButton: 'Verwijderen',
  computedColumnHeaderLabel: 'Berekende kolom',
  computedColumnHeaderInvalidLabel: 'Berekende kolom met een ongeldige formule',
  computedColumnErrorNameRequired: 'Voer een naam in.',
  computedColumnErrorFieldRequired: 'Voer een veldnaam in.',
  computedColumnErrorFieldInvalid:
    'Gebruik letters zonder accent (A-Z, a-z), cijfers en underscores, beginnend met een letter of een underscore.',
  computedColumnErrorFieldExists: (field) => `Er bestaat al een kolom met het veld "${field}".`,
  computedColumnErrorFieldA1Like: 'Deze veldnaam lijkt op een celadres. Kies een langere naam.',
  computedColumnErrorFormulaRequired: 'Voer een formule in.',
  computedColumnErrorParse: (message) => `Formulefout: ${message}`,
  computedColumnErrorUnknownFunction: (name) => `Onbekende functie ${name}.`,
  computedColumnErrorUnsupportedReference:
    'Berekende kolommen kunnen alleen verwijzen naar kolommen in dezelfde rij. Gebruik alleen veldnamen.',
  computedColumnErrorUnknownField: (field) => `Kolom "${field}" bestaat niet.`,
  computedColumnErrorSelfReference: 'Een berekende kolom kan niet naar zichzelf verwijzen.',
  computedColumnErrorCycle: (path) => `Kringverwijzing: ${path}.`,
  computedCellErrorDivByZero:
    'Deling door nul in deze rij. Plaats de deling in IFERROR(…, 0) om een terugvalwaarde op te geven.',
  computedCellErrorValue: 'Een waarde in deze rij heeft het verkeerde type voor deze bewerking.',
  computedCellErrorRef: 'Een kolom waarnaar wordt verwezen bestaat niet.',
  computedCellErrorName: 'De formule gebruikt een onbekende functie.',
  computedCellErrorCycle: 'De formule is afhankelijk van zichzelf.',
  computedCellErrorGeneric: 'De formule kon niet worden berekend voor deze rij.',

  // Columns management text
  columnsManagementSearchTitle: 'Zoeken',
  columnsManagementNoColumns: 'Geen kolommen',
  columnsManagementShowHideAllText: 'Alles tonen/verbergen',
  columnsManagementReset: 'Reset',
  columnsManagementDeleteIconLabel: 'Wissen',

  // Filter panel text
  filterPanelAddFilter: 'Filter toevoegen',
  filterPanelRemoveAll: 'Alles verwijderen',
  filterPanelDeleteIconLabel: 'Verwijderen',
  filterPanelLogicOperator: 'Logische operator',
  filterPanelOperator: 'Operator',
  filterPanelOperatorAnd: 'En',
  filterPanelOperatorOr: 'Of',
  filterPanelColumn: 'Kolom',
  filterPanelInputLabel: 'Waarde',
  filterPanelInputPlaceholder: 'Filterwaarde',

  // Filter operators text
  filterOperatorContains: 'bevat',
  filterOperatorDoesNotContain: 'bevat niet',
  filterOperatorEquals: 'gelijk aan',
  filterOperatorDoesNotEqual: 'niet gelijk aan',
  filterOperatorStartsWith: 'begint met',
  filterOperatorEndsWith: 'eindigt met',
  filterOperatorIs: 'is',
  filterOperatorNot: 'is niet',
  filterOperatorAfter: 'is na',
  filterOperatorOnOrAfter: 'is op of na',
  filterOperatorBefore: 'is voor',
  filterOperatorOnOrBefore: 'is op of voor',
  filterOperatorIsEmpty: 'is leeg',
  filterOperatorIsNotEmpty: 'is niet leeg',
  filterOperatorIsAnyOf: 'is een van',
  'filterOperator=': '=',
  'filterOperator!=': '!=',
  'filterOperator>': '>',
  'filterOperator>=': '>=',
  'filterOperator<': '<',
  'filterOperator<=': '<=',

  // Header filter operators text
  headerFilterOperatorContains: 'Bevat',
  headerFilterOperatorDoesNotContain: 'Bevat niet',
  headerFilterOperatorEquals: 'Gelijk aan',
  headerFilterOperatorDoesNotEqual: 'Niet gelijk aan',
  headerFilterOperatorStartsWith: 'Begint met',
  headerFilterOperatorEndsWith: 'Eindigt met',
  headerFilterOperatorIs: 'Is',
  headerFilterOperatorNot: 'Is niet',
  headerFilterOperatorAfter: 'Is na',
  headerFilterOperatorOnOrAfter: 'Is op of na',
  headerFilterOperatorBefore: 'Is voor',
  headerFilterOperatorOnOrBefore: 'Is op of voor',
  headerFilterOperatorIsEmpty: 'Is leeg',
  headerFilterOperatorIsNotEmpty: 'Is niet leeg',
  headerFilterOperatorIsAnyOf: 'Is een van',
  'headerFilterOperator=': 'Gelijk aan',
  'headerFilterOperator!=': 'Niet gelijk aan',
  'headerFilterOperator>': 'Is groter dan',
  'headerFilterOperator>=': 'Is groter dan of gelijk aan',
  'headerFilterOperator<': 'Is kleiner dan',
  'headerFilterOperator<=': 'Is kleiner dan of gelijk aan',
  headerFilterClear: 'Filter wissen',

  // Filter values text
  filterValueAny: 'alles',
  filterValueTrue: 'waar',
  filterValueFalse: 'onwaar',

  // Column menu text
  columnMenuLabel: 'Menu',
  columnMenuAriaLabel: (columnName: string) => `Kolommenu voor ${columnName}`,
  columnMenuShowColumns: 'Kolommen tonen',
  columnMenuManageColumns: 'Kolommen beheren',
  columnMenuFilter: 'Filteren',
  columnMenuHideColumn: 'Verbergen',
  columnMenuUnsort: 'Sortering opheffen',
  columnMenuSortAsc: 'Oplopend sorteren',
  columnMenuSortDesc: 'Aflopend sorteren',
  columnMenuManagePivot: 'Draaitabel beheren',
  columnMenuManageCharts: 'Grafieken beheren',

  // Column header text
  columnHeaderFiltersTooltipActive: (count) =>
    count !== 1 ? `${count} actieve filters` : `${count} actief filter`,
  columnHeaderFiltersLabel: 'Filters tonen',
  columnHeaderSortIconLabel: 'Sorteren',
  columnHeaderSortIconAriaLabel: (columnName, direction) => {
    if (direction === 'asc') {
      return `${columnName} oplopend sorteren`;
    }
    if (direction === 'desc') {
      return `${columnName} aflopend sorteren`;
    }
    return `Sortering van ${columnName} verwijderen`;
  },

  // Number format of the footer and pagination texts
  formatNumber: localeFormatNumber,

  // Rows selected footer text
  footerRowSelected: (count, formatNumber = localeFormatNumber) =>
    count !== 1
      ? `${formatNumber(count)} rijen geselecteerd`
      : `${formatNumber(count)} rij geselecteerd`,

  // Total row amount footer text
  footerTotalRows: 'Totaal:',

  // Total visible row amount footer text
  footerTotalVisibleRows: (visibleCount, totalCount, formatNumber = localeFormatNumber) =>
    `${formatNumber(visibleCount)} van ${formatNumber(totalCount)}`,

  // Checkbox selection text
  checkboxSelectionHeaderName: 'Selectievakje',
  checkboxSelectionSelectAllRows: 'Alle rijen selecteren',
  checkboxSelectionUnselectAllRows: 'Alle rijen deselecteren',
  checkboxSelectionSelectRow: 'Rij selecteren',
  checkboxSelectionUnselectRow: 'Rij deselecteren',

  // Boolean cell text
  booleanCellTrueLabel: 'waar',
  booleanCellFalseLabel: 'onwaar',

  // Cell editor text
  emptyCellLabel: 'Leeg',

  // Long text cell
  longTextCellExpandLabel: 'Uitklappen',
  longTextCellCollapseLabel: 'Inklappen',

  // Actions cell more text
  actionsCellMore: 'meer',

  // Column pinning text
  pinToLeft: 'Links vastzetten',
  pinToRight: 'Rechts vastzetten',
  unpin: 'Losmaken',

  // Tree Data
  treeDataGroupingHeaderName: 'Groep',
  treeDataExpand: 'Uitvouwen',
  treeDataCollapse: 'Inklappen',

  // Grouping columns
  groupingColumnHeaderName: 'Groep',
  groupColumn: (name) => `Groeperen op ${name}`,
  unGroupColumn: (name) => `Groeperen op ${name} stoppen`,

  // Master/detail
  detailPanelToggle: 'Detailmenu in- of uitklappen',
  expandDetailPanel: 'Uitklappen',
  collapseDetailPanel: 'Inklappen',

  // Pagination
  paginationRowsPerPage: 'Regels per pagina:',
  paginationDisplayedRows: ({ from, to, count, estimated, formatNumber = localeFormatNumber }) => {
    const unknownRowCount = count == null || count === -1;
    if (!estimated) {
      return `${formatNumber(from)}–${formatNumber(to)} van ${!unknownRowCount ? formatNumber(count) : `meer dan ${formatNumber(to)}`}`;
    }
    const estimatedLabel =
      estimated && estimated > to
        ? `ongeveer ${formatNumber(estimated)}`
        : `meer dan ${formatNumber(to)}`;
    return `${formatNumber(from)}–${formatNumber(to)} van ${!unknownRowCount ? formatNumber(count) : estimatedLabel}`;
  },
  paginationItemAriaLabel: (type) => {
    if (type === 'first') {
      return 'Ga naar eerste pagina';
    }
    if (type === 'last') {
      return 'Ga naar laatste pagina';
    }
    if (type === 'next') {
      return 'Ga naar volgende pagina';
    }
    // if (type === 'previous') {
    return 'Ga naar vorige pagina';
  },

  // Row reordering text
  rowReorderingHeaderName: 'Rijen hersorteren',
  rowReorderingAnnouncementMoved: ({ position, total }) =>
    `Rij verplaatst naar positie ${localeFormatNumber(position)} van ${localeFormatNumber(total)}.`,
  rowReorderingAnnouncementEdge: ({ direction }) =>
    `Kan de rij niet verder naar ${direction === 'up' ? 'boven' : 'beneden'} verplaatsen.`,
  rowReorderingAnnouncementSorted: () =>
    'Rijen kunnen niet opnieuw worden geordend terwijl de tabel is gesorteerd.',
  rowReorderingAnnouncementInvalid: () => 'De rij kan daar niet heen worden verplaatst.',
  rowReorderingAnnouncementDisabled: () => 'Deze rij kan niet opnieuw worden geordend.',
  rowReorderingKeyboardDescription: ({ modifierKey }) =>
    `Druk op ${modifierKey}+Pijl-omhoog of ${modifierKey}+Pijl-omlaag om de rij te verplaatsen.`,

  // Column reordering text
  columnReorderingAnnouncementMoved: ({ columnName, position, total }) =>
    `Kolom ${columnName} verplaatst naar positie ${localeFormatNumber(position)} van ${localeFormatNumber(total)}.`,
  columnReorderingAnnouncementEdge: ({ columnName, direction }) =>
    `Kan kolom ${columnName} niet verder naar ${direction === 'left' ? 'links' : 'rechts'} verplaatsen.`,
  columnReorderingAnnouncementDisabled: ({ columnName }) =>
    `Kolom ${columnName} kan niet opnieuw worden geordend.`,
  columnReorderingKeyboardDescription: ({ modifierKey }) =>
    `Druk op ${modifierKey}+Pijl-links of ${modifierKey}+Pijl-rechts om de kolom te verplaatsen.`,

  // Aggregation
  aggregationMenuItemHeader: 'Aggregatie',
  aggregationFunctionLabelNone: 'geen',
  aggregationFunctionLabelSum: 'som',
  aggregationFunctionLabelAvg: 'gem',
  aggregationFunctionLabelMin: 'min',
  aggregationFunctionLabelMax: 'max',
  aggregationFunctionLabelSize: 'grootte',

  // Pivot panel
  pivotToggleLabel: 'Draaitabel',
  pivotRows: 'Rijen',
  pivotColumns: 'Kolommen',
  pivotValues: 'Waarden',
  pivotCloseButton: 'Draaitabelinstellingen sluiten',
  pivotSearchButton: 'Velden zoeken',
  pivotSearchControlPlaceholder: 'Velden zoeken',
  pivotSearchControlLabel: 'Velden zoeken',
  pivotSearchControlClear: 'Zoekopdracht wissen',
  pivotNoFields: 'Geen velden',
  pivotMenuMoveUp: 'Omhoog verplaatsen',
  pivotMenuMoveDown: 'Omlaag verplaatsen',
  pivotMenuMoveToTop: 'Bovenaan plaatsen',
  pivotMenuMoveToBottom: 'Onderaan plaatsen',
  pivotMenuRows: 'Rijen',
  pivotMenuColumns: 'Kolommen',
  pivotMenuValues: 'Waarden',
  pivotMenuOptions: 'Veldopties',
  pivotMenuAddToRows: 'Toevoegen aan Rijen',
  pivotMenuAddToColumns: 'Toevoegen aan Kolommen',
  pivotMenuAddToValues: 'Toevoegen aan Waarden',
  pivotMenuRemove: 'Verwijderen',
  pivotDragToRows: 'Sleep hierheen om rijen te maken',
  pivotDragToColumns: 'Sleep hierheen om kolommen te maken',
  pivotDragToValues: 'Sleep hierheen om waarden te maken',
  pivotYearColumnHeaderName: '(Jaar)',
  pivotQuarterColumnHeaderName: '(Kwartaal)',

  // Charts configuration panel
  chartsNoCharts: 'Er zijn geen grafieken beschikbaar',
  chartsChartNotSelected: 'Selecteer een grafiektype om de opties te configureren',
  chartsTabChart: 'Grafiek',
  chartsTabFields: 'Velden',
  chartsTabCustomize: 'Aanpassen',
  chartsCloseButton: 'Grafiekconfiguratie sluiten',
  chartsSyncButtonLabel: 'Grafiek synchroniseren',
  chartsSearchPlaceholder: 'Velden zoeken',
  chartsSearchLabel: 'Velden zoeken',
  chartsSearchClear: 'Zoekopdracht wissen',
  chartsNoFields: 'Geen velden',
  chartsFieldBlocked: 'Dit veld kan aan geen enkele sectie worden toegevoegd',
  chartsCategories: 'Categorieën',
  chartsSeries: 'Reeksen',
  chartsMenuAddToDimensions: (dimensionLabel: string) => `Toevoegen aan ${dimensionLabel}`,
  chartsMenuAddToValues: (valuesLabel: string) => `Toevoegen aan ${valuesLabel}`,
  chartsMenuMoveUp: 'Omhoog verplaatsen',
  chartsMenuMoveDown: 'Omlaag verplaatsen',
  chartsMenuMoveToTop: 'Bovenaan plaatsen',
  chartsMenuMoveToBottom: 'Onderaan plaatsen',
  chartsMenuOptions: 'Veldopties',
  chartsMenuRemove: 'Verwijderen',
  chartsDragToDimensions: (dimensionLabel: string) =>
    `Sleep hierheen om een kolom als ${dimensionLabel} te gebruiken`,
  chartsDragToValues: (valuesLabel: string) =>
    `Sleep hierheen om een kolom als ${valuesLabel} te gebruiken`,

  // AI Assistant panel
  aiAssistantPanelTitle: 'AI-assistent',
  aiAssistantPanelClose: 'AI-assistent sluiten',
  aiAssistantPanelNewConversation: 'Nieuw gesprek',
  aiAssistantPanelConversationHistory: 'Gespreksgeschiedenis',
  aiAssistantPanelEmptyConversation: 'Geen promptgeschiedenis',
  aiAssistantSuggestions: 'Suggesties',

  // Prompt field
  promptFieldLabel: 'Prompt',
  promptFieldPlaceholder: 'Typ een prompt…',
  promptFieldPlaceholderWithRecording: 'Typ een prompt of neem er een op…',
  promptFieldPlaceholderListening: 'Luisteren naar prompt…',
  promptFieldSpeechRecognitionNotSupported:
    'Spraakherkenning wordt niet ondersteund in deze browser',
  promptFieldSend: 'Verzenden',
  promptFieldRecord: 'Opnemen',
  promptFieldStopRecording: 'Opname stoppen',

  // Prompt
  promptRerun: 'Opnieuw uitvoeren',
  promptProcessing: 'Verwerken…',
  promptAppliedChanges: 'Toegepaste wijzigingen',

  // Prompt changes
  promptChangeGroupDescription: (column: string) => `Groeperen op ${column}`,
  promptChangeAggregationLabel: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeAggregationDescription: (column: string, aggregation: string) =>
    `${column} aggregeren (${aggregation})`,
  promptChangeFilterLabel: (
    column: string,
    operator: string,
    value: string,
    operatorValue?: string,
  ) => {
    if (operatorValue === 'isAnyOf') {
      return `${column} ${operator}: ${value}`;
    }
    return `${column} ${operator} ${value}`;
  },
  promptChangeFilterDescription: (
    column: string,
    operator: string,
    value: string,
    operatorValue?: string,
  ) => {
    if (operatorValue === 'isAnyOf') {
      return `Filteren op ${column} ${operator}: ${value}`;
    }
    return `Filteren op ${column} ${operator} ${value}`;
  },
  promptChangeSortDescription: (column: string, direction: string) =>
    `Sorteren op ${column} (${sortDirections[direction] ?? direction})`,
  promptChangePivotEnableLabel: 'Draaitabel',
  promptChangePivotEnableDescription: 'Draaitabel inschakelen',
  promptChangePivotColumnsLabel: (count: number) => `Kolommen (${count})`,
  promptChangePivotColumnsDescription: (column: string, direction: string) =>
    `${column}${direction ? ` (${sortDirections[direction] ?? direction})` : ''}`,
  promptChangePivotRowsLabel: (count: number) => `Rijen (${count})`,
  promptChangePivotValuesLabel: (count: number) => `Waarden (${count})`,
  promptChangePivotValuesDescription: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeChartsLabel: (dimensionsCount: number, valuesCount: number) =>
    `Dimensies (${dimensionsCount}), Waarden (${valuesCount})`,
};

export const nlNL: Localization = getGridLocalization(nlNLGrid);
