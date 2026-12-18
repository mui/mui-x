import type { GridLocaleText } from '../models/api/gridLocaleTextApi';
import { getGridLocalization, buildLocaleFormat } from '../utils/getGridLocalization';
import type { Localization } from '../utils/getGridLocalization';

const localeFormatNumber = buildLocaleFormat('fr-FR');

const frFRGrid: Partial<GridLocaleText> = {
  // Root
  noRowsLabel: 'Pas de résultats',
  noResultsOverlayLabel: 'Aucun résultat.',
  noColumnsOverlayLabel: 'Aucune colonne',
  noColumnsOverlayManageColumns: 'Gérer les colonnes',
  emptyPivotOverlayLabel:
    'Ajoutez des champs aux lignes, aux colonnes et aux valeurs pour créer un tableau croisé dynamique',

  // Density selector toolbar button text
  toolbarDensity: 'Densité',
  toolbarDensityLabel: 'Densité',
  toolbarDensityCompact: 'Compacte',
  toolbarDensityStandard: 'Standard',
  toolbarDensityComfortable: 'Confortable',

  // Undo/redo toolbar button text
  toolbarUndo: 'Annuler',
  toolbarRedo: 'Rétablir',

  // Columns selector toolbar button text
  toolbarColumns: 'Colonnes',
  toolbarColumnsLabel: 'Choisir les colonnes',

  // Filters toolbar button text
  toolbarFilters: 'Filtres',
  toolbarFiltersLabel: 'Afficher les filtres',
  toolbarFiltersTooltipHide: 'Masquer les filtres',
  toolbarFiltersTooltipShow: 'Afficher les filtres',
  toolbarFiltersTooltipActive: (count) =>
    count > 1 ? `${count} filtres actifs` : `${count} filtre actif`,

  // Quick filter toolbar field
  toolbarQuickFilterPlaceholder: 'Rechercher…',
  toolbarQuickFilterLabel: 'Recherche',
  toolbarQuickFilterDeleteIconLabel: 'Supprimer',

  // Export selector toolbar button text
  toolbarExport: 'Exporter',
  toolbarExportLabel: 'Exporter',
  toolbarExportCSV: 'Télécharger en CSV',
  toolbarExportPrint: 'Imprimer',
  toolbarExportExcel: 'Télécharger pour Excel',

  // Toolbar pivot button
  toolbarPivot: 'Tableau croisé dynamique',

  // Toolbar charts button
  toolbarCharts: 'Graphiques',

  // Toolbar AI Assistant button
  toolbarAssistant: 'Assistant IA',

  // Formula bar (Premium formulas)
  formulaBarLabel: 'Barre de formule',
  formulaBarInputLabel: 'Formule',
  formulaBarAddressLabel: 'Cellule active',

  // Computed columns (Premium)
  columnMenuAddComputedColumn: 'Ajouter une colonne calculée',
  columnMenuEditComputedColumn: 'Modifier la colonne calculée',
  columnMenuViewComputedColumn: 'Voir la colonne calculée',
  columnMenuRemoveComputedColumn: 'Supprimer la colonne calculée',
  toolbarComputedColumns: 'Colonnes calculées',
  computedColumnsPanelTitle: 'Colonnes calculées',
  computedColumnsPanelCloseButton: 'Fermer le panneau des colonnes calculées',
  computedColumnsPanelBackButton: 'Retour à la liste',
  computedColumnsPanelEmpty: 'Aucune colonne calculée pour le moment',
  computedColumnsPanelAddButton: 'Ajouter une colonne calculée',
  computedColumnsPanelItemMenuLabel: 'Actions de la colonne calculée',
  computedColumnsPanelItemReadOnlyLabel: 'Lecture seule',
  computedColumnEditorNewTitle: 'Nouvelle colonne calculée',
  computedColumnEditorEditTitle: 'Modifier la colonne calculée',
  computedColumnEditorViewTitle: 'Voir la colonne calculée',
  computedColumnReadOnlyHint: 'Cette colonne calculée ne peut pas être modifiée.',
  computedColumnNameLabel: 'Nom',
  computedColumnFieldLabel: 'Champ',
  computedColumnFormulaLabel: 'Formule',
  computedColumnTypeLabel: 'Type de résultat',
  computedColumnTypeNumber: 'Nombre',
  computedColumnTypeString: 'Texte',
  computedColumnTypeBoolean: 'Booléen',
  computedColumnTypeDate: 'Date',
  computedColumnTypeDateTime: 'Date et heure',
  computedColumnFormatLabel: 'Format',
  computedColumnFormatStyleDecimal: 'Nombre',
  computedColumnFormatStylePercent: 'Pourcentage',
  computedColumnFormatStyleCurrency: 'Devise',
  computedColumnFormatCurrencyLabel: 'Code de devise',
  computedColumnFormatDecimalsLabel: 'Décimales',
  computedColumnFormatGroupingLabel: 'Séparateur de milliers',
  computedColumnPreviewLabel: 'Aperçu',
  computedColumnPreviewRow: (rowIndex) => `Ligne ${rowIndex}`,
  computedColumnPreviewNoRows: 'Aucune ligne à afficher',
  computedColumnReferenceTitle: 'Insérer',
  computedColumnReferenceColumns: 'Colonnes',
  computedColumnReferenceFunctions: 'Fonctions',
  computedColumnReferenceSearchPlaceholder: 'Rechercher',
  computedColumnReferenceNoResults: 'Aucun résultat',
  computedColumnApplyButton: 'Appliquer',
  computedColumnAddButton: 'Ajouter la colonne',
  computedColumnCancelButton: 'Annuler',
  computedColumnCloseButton: 'Fermer',
  computedColumnDeleteButton: 'Supprimer',
  computedColumnHeaderLabel: 'Colonne calculée',
  computedColumnHeaderInvalidLabel: 'Colonne calculée avec une formule non valide',
  computedColumnErrorNameRequired: 'Saisissez un nom.',
  computedColumnErrorFieldRequired: 'Saisissez un nom de champ.',
  computedColumnErrorFieldInvalid:
    'Utilisez des lettres non accentuées (A-Z, a-z), des chiffres et des tirets bas, en commençant par une lettre ou un tiret bas.',
  computedColumnErrorFieldExists: (field) => `Une colonne avec le champ « ${field} » existe déjà.`,
  computedColumnErrorFieldA1Like:
    'Ce nom de champ ressemble à une référence de cellule. Choisissez un nom plus long.',
  computedColumnErrorFormulaRequired: 'Saisissez une formule.',
  computedColumnErrorParse: (message) => `Erreur de formule : ${message}`,
  computedColumnErrorUnknownFunction: (name) => `Fonction inconnue : ${name}.`,
  computedColumnErrorUnsupportedReference:
    "Les colonnes calculées ne peuvent faire référence qu'aux colonnes de la même ligne. Utilisez uniquement des noms de champ.",
  computedColumnErrorUnknownField: (field) => `La colonne « ${field} » n'existe pas.`,
  computedColumnErrorSelfReference: 'Une colonne calculée ne peut pas faire référence à elle-même.',
  computedColumnErrorCycle: (path) => `Référence circulaire : ${path}.`,
  computedCellErrorDivByZero:
    'Division par zéro dans cette ligne. Placez la division dans IFERROR(…, 0) pour obtenir une valeur de repli.',
  computedCellErrorValue: "Une valeur de cette ligne n'a pas le bon type pour cette opération.",
  computedCellErrorRef: "Une colonne référencée n'existe pas.",
  computedCellErrorName: 'La formule utilise une fonction inconnue.',
  computedCellErrorCycle: "La formule dépend d'elle-même.",
  computedCellErrorGeneric: "La formule n'a pas pu être évaluée pour cette ligne.",

  // Columns management text
  columnsManagementSearchTitle: 'Rechercher',
  columnsManagementNoColumns: 'Pas de colonnes',
  columnsManagementShowHideAllText: 'Afficher/masquer toutes',
  columnsManagementReset: 'Réinitialiser',
  columnsManagementDeleteIconLabel: 'Effacer',

  // Filter panel text
  filterPanelAddFilter: 'Ajouter un filtre',
  filterPanelRemoveAll: 'Tout supprimer',
  filterPanelDeleteIconLabel: 'Supprimer',
  filterPanelLogicOperator: 'Opérateur logique',
  filterPanelOperator: 'Opérateur',
  filterPanelOperatorAnd: 'Et',
  filterPanelOperatorOr: 'Ou',
  filterPanelColumn: 'Colonne',
  filterPanelInputLabel: 'Valeur',
  filterPanelInputPlaceholder: 'Filtrer la valeur',

  // Filter operators text
  filterOperatorContains: 'contient',
  filterOperatorDoesNotContain: 'ne contient pas',
  filterOperatorEquals: 'est égal à',
  filterOperatorDoesNotEqual: "n'est pas égal à",
  filterOperatorStartsWith: 'commence par',
  filterOperatorEndsWith: 'se termine par',
  filterOperatorIs: 'est',
  filterOperatorNot: "n'est pas",
  filterOperatorAfter: 'postérieur',
  filterOperatorOnOrAfter: 'égal ou postérieur',
  filterOperatorBefore: 'antérieur',
  filterOperatorOnOrBefore: 'égal ou antérieur',
  filterOperatorIsEmpty: 'est vide',
  filterOperatorIsNotEmpty: "n'est pas vide",
  filterOperatorIsAnyOf: 'fait partie de',
  'filterOperator=': '=',
  'filterOperator!=': '!=',
  'filterOperator>': '>',
  'filterOperator>=': '>=',
  'filterOperator<': '<',
  'filterOperator<=': '<=',

  // Header filter operators text
  headerFilterOperatorContains: 'Contient',
  headerFilterOperatorDoesNotContain: 'Ne contient pas',
  headerFilterOperatorEquals: 'Est égal à',
  headerFilterOperatorDoesNotEqual: "N'est pas égal à",
  headerFilterOperatorStartsWith: 'Commence par',
  headerFilterOperatorEndsWith: 'Se termine par',
  headerFilterOperatorIs: 'Est',
  headerFilterOperatorNot: "N'est pas",
  headerFilterOperatorAfter: 'Postérieur',
  headerFilterOperatorOnOrAfter: 'Égal ou postérieur',
  headerFilterOperatorBefore: 'Antérieur',
  headerFilterOperatorOnOrBefore: 'Égal ou antérieur',
  headerFilterOperatorIsEmpty: 'Est vide',
  headerFilterOperatorIsNotEmpty: "N'est pas vide",
  headerFilterOperatorIsAnyOf: 'Fait partie de',
  'headerFilterOperator=': 'Est égal à',
  'headerFilterOperator!=': "N'est pas égal à",
  'headerFilterOperator>': 'Est supérieur à',
  'headerFilterOperator>=': 'Est supérieur ou égal à',
  'headerFilterOperator<': 'Est inférieur à',
  'headerFilterOperator<=': 'Est inférieur ou égal à',
  headerFilterClear: 'Effacer le filtre',

  // Filter values text
  filterValueAny: 'tous',
  filterValueTrue: 'vrai',
  filterValueFalse: 'faux',

  // Column menu text
  columnMenuLabel: 'Menu',
  columnMenuAriaLabel: (columnName: string) => `Menu pour la colonne ${columnName}`,
  columnMenuShowColumns: 'Afficher les colonnes',
  columnMenuManageColumns: 'Gérer les colonnes',
  columnMenuFilter: 'Filtrer',
  columnMenuHideColumn: 'Masquer',
  columnMenuUnsort: 'Annuler le tri',
  columnMenuSortAsc: 'Tri ascendant',
  columnMenuSortDesc: 'Tri descendant',
  columnMenuManagePivot: 'Gérer le tableau croisé dynamique',
  columnMenuManageCharts: 'Gérer les graphiques',

  // Column header text
  columnHeaderFiltersTooltipActive: (count) =>
    count > 1 ? `${count} filtres actifs` : `${count} filtre actif`,
  columnHeaderFiltersLabel: 'Afficher les filtres',
  columnHeaderSortIconLabel: 'Trier',
  columnHeaderSortIconAriaLabel: (columnName, direction) => {
    if (direction === 'asc') {
      return `Trier la colonne ${columnName} par ordre croissant`;
    }
    if (direction === 'desc') {
      return `Trier la colonne ${columnName} par ordre décroissant`;
    }
    return `Supprimer le tri de la colonne ${columnName}`;
  },

  // Number format of the footer and pagination texts
  formatNumber: localeFormatNumber,

  // Rows selected footer text
  footerRowSelected: (count, formatNumber = localeFormatNumber) =>
    count > 1
      ? `${formatNumber(count)} lignes sélectionnées`
      : `${formatNumber(count)} ligne sélectionnée`,

  // Total row amount footer text
  footerTotalRows: 'Total de lignes :',

  // Total visible row amount footer text
  footerTotalVisibleRows: (visibleCount, totalCount, formatNumber = localeFormatNumber) =>
    `${formatNumber(visibleCount)} sur ${formatNumber(totalCount)}`,

  // Checkbox selection text
  checkboxSelectionHeaderName: 'Sélection',
  checkboxSelectionSelectAllRows: 'Sélectionner toutes les lignes',
  checkboxSelectionUnselectAllRows: 'Désélectionner toutes les lignes',
  checkboxSelectionSelectRow: 'Sélectionner la ligne',
  checkboxSelectionUnselectRow: 'Désélectionner la ligne',

  // Boolean cell text
  booleanCellTrueLabel: 'vrai',
  booleanCellFalseLabel: 'faux',

  // Cell editor text
  emptyCellLabel: 'Vide',

  // Long text cell
  longTextCellExpandLabel: 'Afficher',
  longTextCellCollapseLabel: 'Masquer',

  // Actions cell more text
  actionsCellMore: 'Plus',

  // Column pinning text
  pinToLeft: 'Épingler à gauche',
  pinToRight: 'Épingler à droite',
  unpin: 'Désépingler',

  // Tree Data
  treeDataGroupingHeaderName: 'Groupe',
  treeDataExpand: 'afficher les enfants',
  treeDataCollapse: 'masquer les enfants',

  // Grouping columns
  groupingColumnHeaderName: 'Groupe',
  groupColumn: (name) => `Grouper par ${name}`,
  unGroupColumn: (name) => `Arrêter de grouper par ${name}`,

  // Master/detail
  detailPanelToggle: 'Afficher/masquer les détails',
  expandDetailPanel: 'Afficher',
  collapseDetailPanel: 'Masquer',

  // Pagination
  paginationRowsPerPage: 'Lignes par page :',
  paginationDisplayedRows: ({ from, to, count, estimated, formatNumber = localeFormatNumber }) => {
    if (!estimated) {
      return `${formatNumber(from)}–${formatNumber(to)} sur ${count !== -1 ? formatNumber(count) : `plus de ${formatNumber(to)}`}`;
    }
    const estimatedLabel =
      estimated && estimated > to
        ? `environ ${formatNumber(estimated)}`
        : `plus de ${formatNumber(to)}`;
    return `${formatNumber(from)}–${formatNumber(to)} sur ${count !== -1 ? formatNumber(count) : estimatedLabel}`;
  },
  paginationItemAriaLabel: (type) => {
    if (type === 'first') {
      return 'Aller à la première page';
    }
    if (type === 'last') {
      return 'Aller à la dernière page';
    }
    if (type === 'next') {
      return 'Aller à la page suivante';
    }
    // if (type === 'previous') {
    return 'Aller à la page précédente';
  },

  // Row reordering text
  rowReorderingHeaderName: 'Positionnement des lignes',
  rowReorderingAnnouncementMoved: ({ position, total }) =>
    `Ligne déplacée en position ${localeFormatNumber(position)} sur ${localeFormatNumber(total)}.`,
  rowReorderingAnnouncementEdge: ({ direction }) =>
    `Impossible de déplacer la ligne plus ${direction === 'up' ? 'haut' : 'bas'}.`,
  rowReorderingAnnouncementSorted: () =>
    'Les lignes ne peuvent pas être réordonnées tant que la grille est triée.',
  rowReorderingAnnouncementInvalid: () => 'La ligne ne peut pas être déplacée à cet endroit.',
  rowReorderingAnnouncementDisabled: () => 'Cette ligne ne peut pas être réordonnée.',
  rowReorderingKeyboardDescription: ({ modifierKey }) =>
    `Appuyez sur ${modifierKey}+Flèche haut ou ${modifierKey}+Flèche bas pour déplacer la ligne.`,

  // Column reordering text
  columnReorderingAnnouncementMoved: ({ columnName, position, total }) =>
    `Colonne ${columnName} déplacée en position ${localeFormatNumber(position)} sur ${localeFormatNumber(total)}.`,
  columnReorderingAnnouncementEdge: ({ columnName, direction }) =>
    `Impossible de déplacer la colonne ${columnName} plus à ${direction === 'left' ? 'gauche' : 'droite'}.`,
  columnReorderingAnnouncementDisabled: ({ columnName }) =>
    `La colonne ${columnName} ne peut pas être réordonnée.`,
  columnReorderingKeyboardDescription: ({ modifierKey }) =>
    `Appuyez sur ${modifierKey}+Flèche gauche ou ${modifierKey}+Flèche droite pour déplacer la colonne.`,

  // Aggregation
  aggregationMenuItemHeader: 'Agrégation',
  aggregationFunctionLabelNone: 'Aucune',
  aggregationFunctionLabelSum: 'Somme',
  aggregationFunctionLabelAvg: 'Moyenne',
  aggregationFunctionLabelMin: 'Minimum',
  aggregationFunctionLabelMax: 'Maximum',
  aggregationFunctionLabelSize: "Nombre d'éléments",

  // Pivot panel
  pivotToggleLabel: 'Tableau croisé dynamique',
  pivotRows: 'Lignes',
  pivotColumns: 'Colonnes',
  pivotValues: 'Valeurs',
  pivotCloseButton: 'Fermer les paramètres du tableau croisé dynamique',
  pivotSearchButton: 'Rechercher des champs',
  pivotSearchControlPlaceholder: 'Rechercher des champs',
  pivotSearchControlLabel: 'Rechercher des champs',
  pivotSearchControlClear: 'Effacer la recherche',
  pivotNoFields: 'Aucun champ',
  pivotMenuMoveUp: 'Déplacer vers le haut',
  pivotMenuMoveDown: 'Déplacer vers le bas',
  pivotMenuMoveToTop: 'Déplacer en haut',
  pivotMenuMoveToBottom: 'Déplacer en bas',
  pivotMenuRows: 'Lignes',
  pivotMenuColumns: 'Colonnes',
  pivotMenuValues: 'Valeurs',
  pivotMenuOptions: 'Options du champ',
  pivotMenuAddToRows: 'Ajouter aux lignes',
  pivotMenuAddToColumns: 'Ajouter aux colonnes',
  pivotMenuAddToValues: 'Ajouter aux valeurs',
  pivotMenuRemove: 'Supprimer',
  pivotDragToRows: 'Faites glisser ici pour créer des lignes',
  pivotDragToColumns: 'Faites glisser ici pour créer des colonnes',
  pivotDragToValues: 'Faites glisser ici pour créer des valeurs',
  pivotYearColumnHeaderName: '(Année)',
  pivotQuarterColumnHeaderName: '(Trimestre)',

  // Charts configuration panel
  chartsNoCharts: 'Aucun graphique disponible',
  chartsChartNotSelected: 'Sélectionnez un type de graphique pour configurer ses options',
  chartsTabChart: 'Graphique',
  chartsTabFields: 'Champs',
  chartsTabCustomize: 'Personnaliser',
  chartsCloseButton: 'Fermer la configuration des graphiques',
  chartsSyncButtonLabel: 'Synchroniser le graphique',
  chartsSearchPlaceholder: 'Rechercher des champs',
  chartsSearchLabel: 'Rechercher des champs',
  chartsSearchClear: 'Effacer la recherche',
  chartsNoFields: 'Aucun champ',
  chartsFieldBlocked: 'Ce champ ne peut être ajouté à aucune section',
  chartsCategories: 'Catégories',
  chartsSeries: 'Séries',
  chartsMenuAddToDimensions: (dimensionLabel: string) => `Ajouter aux ${dimensionLabel}`,
  chartsMenuAddToValues: (valuesLabel: string) => `Ajouter aux ${valuesLabel}`,
  chartsMenuMoveUp: 'Déplacer vers le haut',
  chartsMenuMoveDown: 'Déplacer vers le bas',
  chartsMenuMoveToTop: 'Déplacer en haut',
  chartsMenuMoveToBottom: 'Déplacer en bas',
  chartsMenuOptions: 'Options du champ',
  chartsMenuRemove: 'Supprimer',
  chartsDragToDimensions: (dimensionLabel: string) =>
    `Faites glisser ici pour utiliser la colonne comme ${dimensionLabel}`,
  chartsDragToValues: (valuesLabel: string) =>
    `Faites glisser ici pour utiliser la colonne comme ${valuesLabel}`,

  // AI Assistant panel
  aiAssistantPanelTitle: 'Assistant IA',
  aiAssistantPanelClose: "Fermer l'assistant IA",
  aiAssistantPanelNewConversation: 'Nouvelle conversation',
  aiAssistantPanelConversationHistory: 'Historique des conversations',
  aiAssistantPanelEmptyConversation: 'Aucun historique de requêtes',
  aiAssistantSuggestions: 'Suggestions',

  // Prompt field
  promptFieldLabel: 'Requête',
  promptFieldPlaceholder: 'Saisissez une requête…',
  promptFieldPlaceholderWithRecording: 'Saisissez ou enregistrez une requête…',
  promptFieldPlaceholderListening: 'Écoute en cours…',
  promptFieldSpeechRecognitionNotSupported:
    "La reconnaissance vocale n'est pas prise en charge par ce navigateur",
  promptFieldSend: 'Envoyer',
  promptFieldRecord: "Démarrer l'enregistrement",
  promptFieldStopRecording: "Arrêter l'enregistrement",

  // Prompt
  promptRerun: 'Relancer',
  promptProcessing: 'Traitement en cours…',
  promptAppliedChanges: 'Modifications appliquées',

  // Prompt changes
  promptChangeGroupDescription: (column: string) => `Grouper par ${column}`,
  promptChangeAggregationLabel: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeAggregationDescription: (column: string, aggregation: string) =>
    `Agréger ${column} (${aggregation})`,
  promptChangeFilterLabel: (
    column: string,
    operator: string,
    value: string,
    operatorValue?: string,
  ) => {
    if (operatorValue === 'isAnyOf') {
      return `${column} ${operator} : ${value}`;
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
      return `Filtrer les lignes où ${column} ${operator} : ${value}`;
    }
    return `Filtrer les lignes où ${column} ${operator} ${value}`;
  },
  promptChangeSortDescription: (column: string, direction: string) =>
    `Trier par ${column} (${direction})`,
  promptChangePivotEnableLabel: 'Tableau croisé dynamique',
  promptChangePivotEnableDescription: 'Activer le tableau croisé dynamique',
  promptChangePivotColumnsLabel: (count: number) => `Colonnes (${count})`,
  promptChangePivotColumnsDescription: (column: string, direction: string) =>
    `${column}${direction ? ` (${direction})` : ''}`,
  promptChangePivotRowsLabel: (count: number) => `Lignes (${count})`,
  promptChangePivotValuesLabel: (count: number) => `Valeurs (${count})`,
  promptChangePivotValuesDescription: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeChartsLabel: (dimensionsCount: number, valuesCount: number) =>
    `Dimensions (${dimensionsCount}), Valeurs (${valuesCount})`,
};

export const frFR: Localization = getGridLocalization(frFRGrid);
