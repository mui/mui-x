import type * as React from 'react';
import type { GridColDef } from '../colDef';
import type { GridSortDirection } from '../gridSortModel';
import type { GridRowId } from '../gridRows';

/**
 * Set the types of the texts in the grid.
 */
export interface GridLocaleText {
  // Root
  noRowsLabel: string;
  noResultsOverlayLabel: string;
  noColumnsOverlayLabel: string;
  noColumnsOverlayManageColumns: string;
  emptyPivotOverlayLabel: string;

  // Density selector toolbar button text
  toolbarDensity: React.ReactNode;
  toolbarDensityLabel: string;
  toolbarDensityCompact: string;
  toolbarDensityStandard: string;
  toolbarDensityComfortable: string;

  // Undo/redo toolbar button text
  toolbarUndo: React.ReactNode;
  toolbarRedo: React.ReactNode;

  // Columns selector toolbar button text
  toolbarColumns: React.ReactNode;
  toolbarColumnsLabel: string;

  // Filters toolbar button text
  toolbarFilters: React.ReactNode;
  toolbarFiltersLabel: string;
  toolbarFiltersTooltipHide: React.ReactNode;
  toolbarFiltersTooltipShow: React.ReactNode;
  toolbarFiltersTooltipActive: (count: number) => React.ReactNode;

  // Quick filter toolbar field
  toolbarQuickFilterPlaceholder: string;
  toolbarQuickFilterLabel: string;
  toolbarQuickFilterDeleteIconLabel: string;

  // Export selector toolbar button text
  toolbarExport: React.ReactNode;
  toolbarExportLabel: string;
  toolbarExportCSV: React.ReactNode;
  toolbarExportPrint: React.ReactNode;
  toolbarExportExcel: string;

  // Toolbar pivot button
  toolbarPivot: string;

  // Toolbar charts button
  toolbarCharts: string;

  // Toolbar AI Assistant button
  toolbarAssistant: React.ReactNode;

  // Formula bar (Premium formulas)
  formulaBarLabel: string;
  formulaBarInputLabel: string;
  formulaBarAddressLabel: string;

  // Computed columns (Premium)
  columnMenuAddComputedColumn: string;
  columnMenuEditComputedColumn: string;
  columnMenuViewComputedColumn: string;
  columnMenuRemoveComputedColumn: string;
  toolbarComputedColumns: string;
  computedColumnsPanelTitle: string;
  computedColumnsPanelCloseButton: string;
  computedColumnsPanelBackButton: string;
  computedColumnsPanelEmpty: string;
  computedColumnsPanelAddButton: string;
  computedColumnsPanelItemMenuLabel: string;
  computedColumnsPanelItemReadOnlyLabel: string;
  computedColumnEditorNewTitle: string;
  computedColumnEditorEditTitle: string;
  computedColumnEditorViewTitle: string;
  computedColumnReadOnlyHint: string;
  computedColumnNameLabel: string;
  computedColumnFieldLabel: string;
  computedColumnFormulaLabel: string;
  computedColumnTypeLabel: string;
  computedColumnTypeNumber: string;
  computedColumnTypeString: string;
  computedColumnTypeBoolean: string;
  computedColumnTypeDate: string;
  computedColumnTypeDateTime: string;
  computedColumnFormatLabel: string;
  computedColumnFormatStyleDecimal: string;
  computedColumnFormatStylePercent: string;
  computedColumnFormatStyleCurrency: string;
  computedColumnFormatCurrencyLabel: string;
  computedColumnFormatDecimalsLabel: string;
  computedColumnFormatGroupingLabel: string;
  computedColumnPreviewLabel: string;
  computedColumnPreviewRow: (rowIndex: number) => string;
  computedColumnPreviewNoRows: string;
  computedColumnReferenceTitle: string;
  computedColumnReferenceColumns: string;
  computedColumnReferenceFunctions: string;
  computedColumnReferenceSearchPlaceholder: string;
  computedColumnReferenceNoResults: string;
  computedColumnApplyButton: string;
  computedColumnAddButton: string;
  computedColumnCancelButton: string;
  computedColumnCloseButton: string;
  computedColumnDeleteButton: string;
  computedColumnHeaderLabel: string;
  computedColumnHeaderInvalidLabel: string;
  computedColumnErrorNameRequired: string;
  computedColumnErrorFieldRequired: string;
  computedColumnErrorFieldInvalid: string;
  computedColumnErrorFieldExists: (field: string) => string;
  computedColumnErrorFieldA1Like: string;
  computedColumnErrorFormulaRequired: string;
  computedColumnErrorParse: (message: string) => string;
  computedColumnErrorUnknownFunction: (name: string) => string;
  computedColumnErrorUnsupportedReference: string;
  computedColumnErrorUnknownField: (field: string) => string;
  computedColumnErrorSelfReference: string;
  computedColumnErrorCycle: (path: string) => string;
  computedCellErrorDivByZero: string;
  computedCellErrorValue: string;
  computedCellErrorRef: string;
  computedCellErrorName: string;
  computedCellErrorCycle: string;
  computedCellErrorGeneric: string;

  // Columns management text
  columnsManagementSearchTitle: string;
  columnsManagementNoColumns: string;
  columnsManagementShowHideAllText: string;
  columnsManagementReset: string;
  columnsManagementDeleteIconLabel: string;

  // Filter panel text
  filterPanelAddFilter: React.ReactNode;
  filterPanelRemoveAll: React.ReactNode;
  filterPanelDeleteIconLabel: string;
  filterPanelLogicOperator: string;
  filterPanelOperator: React.ReactNode;
  filterPanelOperatorAnd: React.ReactNode;
  filterPanelOperatorOr: React.ReactNode;
  filterPanelColumn: React.ReactNode;
  filterPanelInputLabel: string;
  filterPanelInputPlaceholder: string;

  // Filter operators text
  filterOperatorContains: string;
  filterOperatorDoesNotContain: string;
  filterOperatorEquals: string;
  filterOperatorDoesNotEqual: string;
  filterOperatorStartsWith: string;
  filterOperatorEndsWith: string;
  filterOperatorIs: string;
  filterOperatorNot: string;
  filterOperatorAfter: string;
  filterOperatorOnOrAfter: string;
  filterOperatorBefore: string;
  filterOperatorOnOrBefore: string;
  filterOperatorIsEmpty: string;
  filterOperatorIsNotEmpty: string;
  filterOperatorIsAnyOf: string;
  'filterOperator=': string;
  'filterOperator!=': string;
  'filterOperator>': string;
  'filterOperator>=': string;
  'filterOperator<': string;
  'filterOperator<=': string;

  // Header filter operators text
  headerFilterOperatorContains: string;
  headerFilterOperatorDoesNotContain: string;
  headerFilterOperatorEquals: string;
  headerFilterOperatorDoesNotEqual: string;
  headerFilterOperatorStartsWith: string;
  headerFilterOperatorEndsWith: string;
  headerFilterOperatorIs: string;
  headerFilterOperatorNot: string;
  headerFilterOperatorAfter: string;
  headerFilterOperatorOnOrAfter: string;
  headerFilterOperatorBefore: string;
  headerFilterOperatorOnOrBefore: string;
  headerFilterOperatorIsEmpty: string;
  headerFilterOperatorIsNotEmpty: string;
  headerFilterOperatorIsAnyOf: string;
  'headerFilterOperator=': string;
  'headerFilterOperator!=': string;
  'headerFilterOperator>': string;
  'headerFilterOperator>=': string;
  'headerFilterOperator<': string;
  'headerFilterOperator<=': string;
  headerFilterClear: string;

  // Filter values text
  filterValueAny: string;
  filterValueTrue: string;
  filterValueFalse: string;

  // Column menu text
  columnMenuLabel: string;
  columnMenuAriaLabel: (columnName: string) => string;
  columnMenuShowColumns: React.ReactNode;
  columnMenuManageColumns: React.ReactNode;
  columnMenuFilter: React.ReactNode;
  columnMenuHideColumn: React.ReactNode;
  columnMenuUnsort: React.ReactNode;
  columnMenuSortAsc: React.ReactNode | ((colDef: GridColDef) => React.ReactNode);
  columnMenuSortDesc: React.ReactNode | ((colDef: GridColDef) => React.ReactNode);
  columnMenuManagePivot: string;
  columnMenuManageCharts: string;

  // Column header text
  columnHeaderFiltersTooltipActive: (count: number) => React.ReactNode;
  columnHeaderFiltersLabel: string;
  columnHeaderSortIconLabel: string;
  columnHeaderSortIconAriaLabel: (columnName: string, direction: GridSortDirection) => string;

  // Number format of the footer and pagination texts
  formatNumber: (value: number) => string;

  // Rows selected footer text
  footerRowSelected: (count: number, formatNumber?: (value: number) => string) => React.ReactNode;

  // Total rows footer text
  footerTotalRows: React.ReactNode;

  // Total visible rows footer text
  footerTotalVisibleRows: (
    visibleCount: number,
    totalCount: number,
    formatNumber?: (value: number) => string,
  ) => React.ReactNode;

  // Checkbox selection text
  checkboxSelectionHeaderName: string;
  checkboxSelectionSelectAllRows: string;
  checkboxSelectionUnselectAllRows: string;
  checkboxSelectionSelectRow: string;
  checkboxSelectionUnselectRow: string;

  // Boolean cell text
  booleanCellTrueLabel: string;
  booleanCellFalseLabel: string;

  // Cell editor text
  emptyCellLabel: string;

  // Long text cell
  longTextCellExpandLabel: string;
  longTextCellCollapseLabel: string;

  // Actions cell more text
  actionsCellMore: string;

  // Column pinning text
  pinToLeft: string;
  pinToRight: string;
  unpin: string;

  // Tree Data
  treeDataGroupingHeaderName: string;
  treeDataExpand: string;
  treeDataCollapse: string;

  // Grouping columns
  groupingColumnHeaderName: string;
  groupColumn: (name: string) => string;
  unGroupColumn: (name: string) => string;

  // Master/detail
  detailPanelToggle: string;
  expandDetailPanel: string;
  collapseDetailPanel: string;

  // Row reordering text
  rowReorderingHeaderName: string;
  rowReorderingAnnouncementMoved: (params: {
    position: number;
    total: number;
    rowId: GridRowId;
  }) => string;
  rowReorderingAnnouncementEdge: (params: { direction: 'up' | 'down' }) => string;
  rowReorderingAnnouncementSorted: () => string;
  rowReorderingAnnouncementInvalid: () => string;
  rowReorderingAnnouncementDisabled: () => string;
  rowReorderingKeyboardDescription: (params: { modifierKey: 'Alt' | 'Option' }) => string;

  // Column reordering text
  columnReorderingAnnouncementMoved: (params: {
    columnName: string;
    position: number;
    total: number;
  }) => string;
  columnReorderingAnnouncementEdge: (params: {
    columnName: string;
    direction: 'left' | 'right';
  }) => string;
  columnReorderingAnnouncementDisabled: (params: { columnName: string }) => string;
  columnReorderingKeyboardDescription: (params: { modifierKey: 'Alt' | 'Option' }) => string;

  // Aggregation
  aggregationMenuItemHeader: string;
  aggregationFunctionLabelNone: string;
  aggregationFunctionLabelSum: string;
  aggregationFunctionLabelAvg: string;
  aggregationFunctionLabelMin: string;
  aggregationFunctionLabelMax: string;
  aggregationFunctionLabelSize: string;

  // Pagination
  paginationRowsPerPage: string;
  paginationDisplayedRows: (params: {
    from: number;
    to: number;
    count: number;
    estimated: number | undefined;
    formatNumber?: (value: number) => string;
  }) => string;
  paginationItemAriaLabel: (type: 'first' | 'last' | 'previous' | 'next') => string;

  // Pivot
  pivotToggleLabel: string;
  pivotCloseButton: string;
  pivotSearchButton: string;
  pivotSearchControlPlaceholder: string;
  pivotSearchControlLabel: string;
  pivotSearchControlClear: string;
  pivotNoFields: string;
  pivotRows: string;
  pivotColumns: string;
  pivotValues: string;
  pivotMenuMoveUp: string;
  pivotMenuMoveDown: string;
  pivotMenuMoveToTop: string;
  pivotMenuMoveToBottom: string;
  pivotMenuRows: string;
  pivotMenuColumns: string;
  pivotMenuValues: string;
  pivotMenuOptions: string;
  pivotMenuAddToRows: string;
  pivotMenuAddToColumns: string;
  pivotMenuAddToValues: string;
  pivotMenuRemove: string;
  pivotDragToRows: string;
  pivotDragToColumns: string;
  pivotDragToValues: string;
  pivotYearColumnHeaderName: string;
  pivotQuarterColumnHeaderName: string;

  // Charts configuration panel
  chartsNoCharts: string;
  chartsChartNotSelected: string;
  chartsTabChart: string;
  chartsTabFields: string;
  chartsTabCustomize: string;
  chartsCloseButton: string;
  chartsSyncButtonLabel: string;
  chartsSearchPlaceholder: string;
  chartsSearchLabel: string;
  chartsSearchClear: string;
  chartsNoFields: string;
  chartsFieldBlocked: string;
  chartsCategories: string;
  chartsSeries: string;
  chartsMenuAddToDimensions: (dimensionLabel: string) => string;
  chartsMenuAddToValues: (valuesLabel: string) => string;
  chartsMenuMoveUp: string;
  chartsMenuMoveDown: string;
  chartsMenuMoveToTop: string;
  chartsMenuMoveToBottom: string;
  chartsMenuOptions: string;
  chartsMenuRemove: string;
  chartsDragToDimensions: (dimensionLabel: string) => string;
  chartsDragToValues: (valuesLabel: string) => string;

  // AI Assistant panel
  aiAssistantPanelTitle: string;
  aiAssistantPanelClose: string;
  aiAssistantPanelConversationHistory: string;
  aiAssistantPanelNewConversation: string;
  aiAssistantPanelEmptyConversation: string;
  aiAssistantSuggestions: string;

  // Prompt
  promptRerun: string;
  promptProcessing: string;
  promptAppliedChanges: string;

  // Prompt changes
  promptChangeGroupDescription: (column: string) => string;
  promptChangeAggregationLabel: (column: string, aggregation: string) => string;
  promptChangeAggregationDescription: (column: string, aggregation: string) => string;
  promptChangeFilterLabel: (
    column: string,
    operator: string,
    value: string,
    operatorValue?: string,
  ) => string;
  promptChangeFilterDescription: (
    column: string,
    operator: string,
    value: string,
    operatorValue?: string,
  ) => string;
  promptChangeSortDescription: (column: string, direction: string) => string;
  promptChangePivotEnableLabel: string;
  promptChangePivotEnableDescription: string;
  promptChangePivotColumnsLabel: (count: number) => string;
  promptChangePivotColumnsDescription: (column: string, direction: string) => string;
  promptChangePivotRowsLabel: (count: number) => string;
  promptChangePivotValuesLabel: (count: number) => string;
  promptChangePivotValuesDescription: (column: string, aggregation: string) => string;
  promptChangeChartsLabel: (dimensionsCount: number, valuesCount: number) => string;

  // Prompt field
  promptFieldLabel: string;
  promptFieldPlaceholder: string;
  promptFieldPlaceholderWithRecording: string;
  promptFieldPlaceholderListening: string;
  promptFieldSpeechRecognitionNotSupported: string;
  promptFieldSend: string;
  promptFieldRecord: string;
  promptFieldStopRecording: string;
}

export type GridTranslationKeys = keyof GridLocaleText;

/**
 * The grid locale text API [[apiRef]].
 */
export interface GridLocaleTextApi {
  /**
   * Returns the translation for the `key`.
   * @param {T} key One of the keys in [[GridLocaleText]].
   * @returns {GridLocaleText[T]} The translated value.
   */
  getLocaleText: <T extends GridTranslationKeys>(key: T) => GridLocaleText[T];
}
