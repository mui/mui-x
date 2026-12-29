import type { GridLocaleText } from '../models/api/gridLocaleTextApi';
import { getGridLocalization, buildLocaleFormat } from '../utils/getGridLocalization';
import type { Localization } from '../utils/getGridLocalization';

const localeFormatNumber = buildLocaleFormat('ar');

// Takes the number format, so that the deprecated `arSD` keeps its Arabic-Indic digits
function getPaginationDisplayedRows(
  defaultFormatNumber: (value: number | string) => string,
): GridLocaleText['paginationDisplayedRows'] {
  // RLI isolate + RLM before the hyphen: the range start shows at the right for Latin and
  // Arabic-Indic digits, and screen readers read it first.
  return ({ from, to, count, estimated, formatNumber = defaultFormatNumber }) => {
    if (!estimated) {
      return `\u2067${formatNumber(from)}\u200F-${formatNumber(to)}\u2069 من ${count !== -1 ? formatNumber(count) : `أكثر من ${formatNumber(to)}`}`;
    }
    const estimatedLabel =
      estimated && estimated > to
        ? `حوالي ${formatNumber(estimated)}`
        : `أكثر من ${formatNumber(to)}`;
    return `\u2067${formatNumber(from)}\u200F-${formatNumber(to)}\u2069 من ${count !== -1 ? formatNumber(count) : estimatedLabel}`;
  };
}

const arGrid: Partial<GridLocaleText> = {
  // Root
  noRowsLabel: 'لا توجد صفوف',
  noResultsOverlayLabel: 'لم يتم العثور على نتائج.',
  noColumnsOverlayLabel: 'لا توجد أعمدة',
  noColumnsOverlayManageColumns: 'إدارة الأعمدة',
  emptyPivotOverlayLabel: 'أضف حقولًا إلى الصفوف والأعمدة والقيم لإنشاء جدول محوري',

  // Density selector toolbar button text
  toolbarDensity: 'الكثافة',
  toolbarDensityLabel: 'الكثافة',
  toolbarDensityCompact: 'مضغوط',
  toolbarDensityStandard: 'قياسي',
  toolbarDensityComfortable: 'مريح',

  // Undo/redo toolbar button text
  toolbarUndo: 'تراجع',
  toolbarRedo: 'إعادة',

  // Columns selector toolbar button text
  toolbarColumns: 'الأعمدة',
  toolbarColumnsLabel: 'حدد أعمدة',

  // Filters toolbar button text
  toolbarFilters: 'المُرشِحات',
  toolbarFiltersLabel: 'إظهار المرشِحات',
  toolbarFiltersTooltipHide: 'إخفاء المرشِحات',
  toolbarFiltersTooltipShow: 'إظهار المرشِحات',
  toolbarFiltersTooltipActive: (count) =>
    count !== 1 ? `${count} من المرشِحات النشطة` : `مرشِح نشط`,

  // Quick filter toolbar field
  toolbarQuickFilterPlaceholder: 'بحث…',
  toolbarQuickFilterLabel: 'بحث',
  toolbarQuickFilterDeleteIconLabel: 'مسح',

  // Export selector toolbar button text
  toolbarExport: 'تصدير',
  toolbarExportLabel: 'تصدير',
  toolbarExportCSV: 'تنزيل كملف CSV',
  toolbarExportPrint: 'طباعة',
  toolbarExportExcel: 'تحميل كملف الإكسل',

  // Toolbar pivot button
  toolbarPivot: 'الجدول المحوري',

  // Toolbar charts button
  // toolbarCharts: 'Charts',

  // Toolbar AI Assistant button
  // toolbarAssistant: 'AI Assistant',

  // Formula bar (Premium formulas)
  // formulaBarLabel: 'Formula bar',
  // formulaBarInputLabel: 'Formula',
  // formulaBarAddressLabel: 'Active cell',

  // Computed columns (Premium)
  // columnMenuAddComputedColumn: 'Add computed column',
  // columnMenuEditComputedColumn: 'Edit computed column',
  // columnMenuViewComputedColumn: 'View computed column',
  // columnMenuRemoveComputedColumn: 'Remove computed column',
  // toolbarComputedColumns: 'Computed columns',
  // computedColumnsPanelTitle: 'Computed columns',
  // computedColumnsPanelCloseButton: 'Close computed columns panel',
  // computedColumnsPanelBackButton: 'Back to the list',
  // computedColumnsPanelEmpty: 'No computed columns yet',
  // computedColumnsPanelAddButton: 'Add computed column',
  // computedColumnsPanelItemMenuLabel: 'Computed column actions',
  // computedColumnsPanelItemReadOnlyLabel: 'Read-only',
  // computedColumnEditorNewTitle: 'New computed column',
  // computedColumnEditorEditTitle: 'Edit computed column',
  // computedColumnEditorViewTitle: 'View computed column',
  // computedColumnReadOnlyHint: 'This computed column cannot be edited.',
  // computedColumnNameLabel: 'Name',
  // computedColumnFieldLabel: 'Field',
  // computedColumnFormulaLabel: 'Formula',
  // computedColumnTypeLabel: 'Result type',
  // computedColumnTypeNumber: 'Number',
  // computedColumnTypeString: 'Text',
  // computedColumnTypeBoolean: 'Boolean',
  // computedColumnTypeDate: 'Date',
  // computedColumnTypeDateTime: 'Date and time',
  // computedColumnFormatLabel: 'Format',
  // computedColumnFormatStyleDecimal: 'Number',
  // computedColumnFormatStylePercent: 'Percent',
  // computedColumnFormatStyleCurrency: 'Currency',
  // computedColumnFormatCurrencyLabel: 'Currency code',
  // computedColumnFormatDecimalsLabel: 'Decimals',
  // computedColumnFormatGroupingLabel: 'Thousands separator',
  // computedColumnPreviewLabel: 'Preview',
  // computedColumnPreviewRow: rowIndex => `Row ${rowIndex}`,
  // computedColumnPreviewNoRows: 'No rows to preview',
  // computedColumnReferenceTitle: 'Insert',
  // computedColumnReferenceColumns: 'Columns',
  // computedColumnReferenceFunctions: 'Functions',
  // computedColumnReferenceSearchPlaceholder: 'Search',
  // computedColumnReferenceNoResults: 'No matches',
  // computedColumnApplyButton: 'Apply',
  // computedColumnAddButton: 'Add column',
  // computedColumnCancelButton: 'Cancel',
  // computedColumnCloseButton: 'Close',
  // computedColumnDeleteButton: 'Delete column',
  // computedColumnHeaderLabel: 'Computed column',
  // computedColumnHeaderInvalidLabel: 'Computed column with an invalid formula',
  // computedColumnErrorNameRequired: 'Enter a name.',
  // computedColumnErrorFieldRequired: 'Enter a field name.',
  // computedColumnErrorFieldInvalid: 'Use letters, digits and underscores, starting with a letter or an underscore.',
  // computedColumnErrorFieldExists: field => `A column with the field "${field}" already exists.`,
  // computedColumnErrorFieldA1Like: 'This field name reads as a cell address. Choose a longer name.',
  // computedColumnErrorFormulaRequired: 'Enter a formula.',
  // computedColumnErrorParse: message => `Formula error: ${message}`,
  // computedColumnErrorUnknownFunction: name => `Unknown function ${name}.`,
  // computedColumnErrorUnsupportedReference: 'Computed columns can only reference columns of the same row. Use bare field names.',
  // computedColumnErrorUnknownField: field => `Column "${field}" does not exist.`,
  // computedColumnErrorSelfReference: 'A computed column cannot reference itself.',
  // computedColumnErrorCycle: path => `Circular reference: ${path}.`,
  // computedCellErrorDivByZero: 'Division by zero in this row. Wrap the division in IFERROR(…, 0) to provide a fallback.',
  // computedCellErrorValue: 'A value in this row has the wrong type for this operation.',
  // computedCellErrorRef: 'A referenced column does not exist.',
  // computedCellErrorName: 'The formula uses an unknown function.',
  // computedCellErrorCycle: 'The formula depends on itself.',
  // computedCellErrorGeneric: 'The formula could not be evaluated for this row.',

  // Columns management text
  columnsManagementSearchTitle: 'بحث',
  columnsManagementNoColumns: 'لا يوجد أعمدة',
  columnsManagementShowHideAllText: 'عرض/إخفاء الكل',
  columnsManagementReset: 'إعادة ضبط',
  columnsManagementDeleteIconLabel: 'مسح',

  // Filter panel text
  filterPanelAddFilter: 'إضافة مرشِح',
  filterPanelRemoveAll: 'حذف الكل',
  filterPanelDeleteIconLabel: 'حذف',
  filterPanelLogicOperator: 'عامل منطقي',
  filterPanelOperator: 'عامل',
  filterPanelOperatorAnd: 'و',
  filterPanelOperatorOr: 'أو',
  filterPanelColumn: 'الأعمدة',
  filterPanelInputLabel: 'القيمة',
  filterPanelInputPlaceholder: 'ترشِيح قيمة',

  // Filter operators text
  filterOperatorContains: 'يحتوي',
  filterOperatorDoesNotContain: 'لا يحتوي',
  filterOperatorEquals: 'يساوي',
  filterOperatorDoesNotEqual: 'لا يساوي',
  filterOperatorStartsWith: 'يبدأ بـ',
  filterOperatorEndsWith: 'ينتهي بـ',
  filterOperatorIs: 'يكون',
  filterOperatorNot: 'ليس',
  filterOperatorAfter: 'بعد',
  filterOperatorOnOrAfter: 'عند أو بعد',
  filterOperatorBefore: 'قبل',
  filterOperatorOnOrBefore: 'عند أو قبل',
  filterOperatorIsEmpty: 'خالي',
  filterOperatorIsNotEmpty: 'غير خالي',
  filterOperatorIsAnyOf: 'أي من',
  'filterOperator=': '=',
  'filterOperator!=': '!=',
  'filterOperator>': '>',
  'filterOperator>=': '>=',
  'filterOperator<': '<',
  'filterOperator<=': '<=',

  // Header filter operators text
  headerFilterOperatorContains: 'يحتوي على',
  headerFilterOperatorDoesNotContain: 'لا يحتوي على',
  headerFilterOperatorEquals: 'يساوي',
  headerFilterOperatorDoesNotEqual: 'لا يساوي',
  headerFilterOperatorStartsWith: 'يبدأ ب',
  headerFilterOperatorEndsWith: 'ينتهي ب',
  headerFilterOperatorIs: 'هو',
  headerFilterOperatorNot: 'هو ليس',
  headerFilterOperatorAfter: 'يقع بعد',
  headerFilterOperatorOnOrAfter: 'يقع عند أو بعد',
  headerFilterOperatorBefore: 'يقع قبل',
  headerFilterOperatorOnOrBefore: 'يقع عند أو قبل',
  headerFilterOperatorIsEmpty: 'هو فارغ',
  headerFilterOperatorIsNotEmpty: 'ليس فارغًا',
  headerFilterOperatorIsAnyOf: 'هو أي من',
  'headerFilterOperator=': 'يساوي',
  'headerFilterOperator!=': 'لا يساوي',
  'headerFilterOperator>': 'أكبر من',
  'headerFilterOperator>=': 'أكبر من أو يساوي',
  'headerFilterOperator<': 'أصغر من',
  'headerFilterOperator<=': 'أصغر من أو يساوي',
  headerFilterClear: 'إزالة المرشِح',

  // Filter values text
  filterValueAny: 'أي',
  filterValueTrue: 'صائب',
  filterValueFalse: 'خاطئ',

  // Column menu text
  columnMenuLabel: 'القائمة',
  columnMenuAriaLabel: (columnName: string) => `قائمة عمود ${columnName}`,
  columnMenuShowColumns: 'إظهار الأعمدة',
  columnMenuManageColumns: 'إدارة الأعمدة',
  columnMenuFilter: 'المرشِح',
  columnMenuHideColumn: 'إخفاء',
  columnMenuUnsort: 'إلغاء الترتيب',
  columnMenuSortAsc: 'ترتيب تصاعدي',
  columnMenuSortDesc: 'ترتيب تنازلي',
  columnMenuManagePivot: 'إدارة الجدول المحوري',
  // columnMenuManageCharts: 'Manage charts',

  // Column header text
  columnHeaderFiltersTooltipActive: (count) =>
    count !== 1 ? `${count} من المرشِحات النشطة` : `مرشِح نشط`,
  columnHeaderFiltersLabel: 'إظهار المرشحات',
  columnHeaderSortIconLabel: 'ترتيب',
  columnHeaderSortIconAriaLabel: (columnName, direction) => {
    if (direction === 'asc') {
      return `ترتيب ${columnName} تصاعديًا`;
    }
    if (direction === 'desc') {
      return `ترتيب ${columnName} تنازليًا`;
    }
    return `إلغاء ترتيب ${columnName}`;
  },

  // Number format of the footer and pagination texts
  formatNumber: localeFormatNumber,

  // Rows selected footer text
  footerRowSelected: (count, formatNumber = localeFormatNumber) =>
    count !== 1 ? `تم تحديد ${formatNumber(count)} من الصفوف` : `تم تحديد صف واحد`,

  // Total row amount footer text
  footerTotalRows: 'إجمالي الصفوف:',

  // Total visible row amount footer text
  footerTotalVisibleRows: (visibleCount, totalCount, formatNumber = localeFormatNumber) =>
    `${formatNumber(visibleCount)} من ${formatNumber(totalCount)}`,

  // Checkbox selection text
  checkboxSelectionHeaderName: 'تحديد خانة الاختيار',
  checkboxSelectionSelectAllRows: 'تحديد كل الصفوف',
  checkboxSelectionUnselectAllRows: 'إلغاء تحديد كل الصفوف',
  checkboxSelectionSelectRow: 'تحديد صف',
  checkboxSelectionUnselectRow: 'إلغاء تحديد الصف',

  // Boolean cell text
  booleanCellTrueLabel: 'نعم',
  booleanCellFalseLabel: 'لا',

  // Cell editor text
  emptyCellLabel: 'خلية فارغة',

  // Long text cell
  longTextCellExpandLabel: 'توسيع',
  longTextCellCollapseLabel: 'طي',

  // Actions cell more text
  actionsCellMore: 'المزيد',

  // Column pinning text
  pinToLeft: 'تثبيت على اليمين',
  pinToRight: 'تثبيت على اليسار',
  unpin: 'إلغاء التثبيت',

  // Tree Data
  treeDataGroupingHeaderName: 'تجميع',
  treeDataExpand: 'رؤية الأبناء',
  treeDataCollapse: 'إخفاء الأبناء',

  // Grouping columns
  groupingColumnHeaderName: 'تجميع',
  groupColumn: (name) => `تجميع حسب ${name}`,
  unGroupColumn: (name) => `إيقاف التجميع حسب ${name}`,

  // Master/detail
  detailPanelToggle: 'إظهار/إخفاء لوحة التفاصيل',
  expandDetailPanel: 'توسيع',
  collapseDetailPanel: 'طي',

  // Pagination
  paginationRowsPerPage: 'عدد الصفوف في الصفحة:',
  paginationDisplayedRows: getPaginationDisplayedRows(localeFormatNumber),
  paginationItemAriaLabel: (type) => {
    if (type === 'first') {
      return 'انتقل إلى الصفحة الأولى';
    }
    if (type === 'last') {
      return 'انتقل إلى الصفحة الأخيرة';
    }
    if (type === 'next') {
      return 'انتقل إلى الصفحة التالية';
    }
    // if (type === 'previous') {
    return 'انتقل إلى الصفحة السابقة';
  },

  // Row reordering text
  rowReorderingHeaderName: 'إعادة ترتيب الصفوف',
  rowReorderingAnnouncementMoved: ({ position, total }) =>
    `تم نقل الصف إلى الموضع ${localeFormatNumber(position)} من ${localeFormatNumber(total)}.`,
  rowReorderingAnnouncementEdge: ({ direction }) =>
    `لا يمكن نقل الصف إلى ${direction === 'up' ? 'أعلى' : 'أسفل'} أكثر من ذلك.`,
  rowReorderingAnnouncementSorted: () => 'لا يمكن نقل الصفوف والجدول مرتب حسب أحد الأعمدة.',
  rowReorderingAnnouncementInvalid: () => 'لا يمكن نقل الصف إلى هذا الموضع.',
  rowReorderingAnnouncementDisabled: () => 'لا يمكن إعادة ترتيب هذا الصف.',
  rowReorderingKeyboardDescription: ({ modifierKey }) =>
    `اضغط على ${modifierKey}+السهم لأعلى أو ${modifierKey}+السهم لأسفل لنقل الصف.`,

  // Column reordering text
  columnReorderingAnnouncementMoved: ({ columnName, position, total }) =>
    `تم نقل العمود ${columnName} إلى الموضع ${localeFormatNumber(position)} من ${localeFormatNumber(total)}.`,
  columnReorderingAnnouncementEdge: ({ columnName, direction }) =>
    `لا يمكن نقل العمود ${columnName} إلى ${direction === 'left' ? 'اليسار' : 'اليمين'} أكثر من ذلك.`,
  columnReorderingAnnouncementDisabled: ({ columnName }) =>
    `لا يمكن إعادة ترتيب العمود ${columnName}.`,
  columnReorderingKeyboardDescription: ({ modifierKey }) =>
    `اضغط على ${modifierKey}+السهم الأيسر أو ${modifierKey}+السهم الأيمن لنقل العمود.`,

  // Aggregation
  aggregationMenuItemHeader: 'الدلالات الحسابية',
  aggregationFunctionLabelNone: 'بدون',
  aggregationFunctionLabelSum: 'مجموع',
  aggregationFunctionLabelAvg: 'معدل',
  aggregationFunctionLabelMin: 'الحد الأدنى',
  aggregationFunctionLabelMax: 'الحد الأقصى',
  aggregationFunctionLabelSize: 'الحجم',

  // Pivot panel
  pivotToggleLabel: 'الجدول المحوري',
  pivotRows: 'الصفوف',
  pivotColumns: 'الأعمدة',
  pivotValues: 'القيم',
  pivotCloseButton: 'إغلاق إعدادات الجدول المحوري',
  pivotSearchButton: 'البحث في الحقول',
  pivotSearchControlPlaceholder: 'البحث في الحقول',
  pivotSearchControlLabel: 'البحث في الحقول',
  pivotSearchControlClear: 'مسح البحث',
  pivotNoFields: 'لا توجد حقول',
  pivotMenuMoveUp: 'نقل لأعلى',
  pivotMenuMoveDown: 'نقل لأسفل',
  pivotMenuMoveToTop: 'نقل إلى البداية',
  pivotMenuMoveToBottom: 'نقل إلى النهاية',
  pivotMenuRows: 'الصفوف',
  pivotMenuColumns: 'الأعمدة',
  pivotMenuValues: 'القيم',
  pivotMenuOptions: 'خيارات الحقل',
  pivotMenuAddToRows: 'إضافة إلى الصفوف',
  pivotMenuAddToColumns: 'إضافة إلى الأعمدة',
  pivotMenuAddToValues: 'إضافة إلى القيم',
  pivotMenuRemove: 'إزالة',
  pivotDragToRows: 'اسحب الحقول إلى هنا لإنشاء صفوف',
  pivotDragToColumns: 'اسحب الحقول إلى هنا لإنشاء أعمدة',
  pivotDragToValues: 'اسحب الحقول إلى هنا لإضافة قيم',
  pivotYearColumnHeaderName: '(السنة)',
  pivotQuarterColumnHeaderName: '(ربع السنة)',

  // Charts configuration panel
  // chartsNoCharts: 'There are no charts available',
  // chartsChartNotSelected: 'Select a chart type to configure its options',
  // chartsTabChart: 'Chart',
  // chartsTabFields: 'Fields',
  // chartsTabCustomize: 'Customize',
  // chartsCloseButton: 'Close charts configuration',
  // chartsSyncButtonLabel: 'Sync chart',
  // chartsSearchPlaceholder: 'Search fields',
  // chartsSearchLabel: 'Search fields',
  // chartsSearchClear: 'Clear search',
  // chartsNoFields: 'No fields',
  // chartsFieldBlocked: 'This field cannot be added to any section',
  // chartsCategories: 'Categories',
  // chartsSeries: 'Series',
  // chartsMenuAddToDimensions: (dimensionLabel: string) => `Add to ${dimensionLabel}`,
  // chartsMenuAddToValues: (valuesLabel: string) => `Add to ${valuesLabel}`,
  // chartsMenuMoveUp: 'Move up',
  // chartsMenuMoveDown: 'Move down',
  // chartsMenuMoveToTop: 'Move to top',
  // chartsMenuMoveToBottom: 'Move to bottom',
  // chartsMenuOptions: 'Field options',
  // chartsMenuRemove: 'Remove',
  // chartsDragToDimensions: (dimensionLabel: string) => `Drag here to use column as ${dimensionLabel}`,
  // chartsDragToValues: (valuesLabel: string) => `Drag here to use column as ${valuesLabel}`,

  // AI Assistant panel
  aiAssistantPanelTitle: 'مساعد الذكاء الاصطناعي',
  aiAssistantPanelClose: 'إغلاق مساعد الذكاء الاصطناعي',
  aiAssistantPanelNewConversation: 'محادثة جديدة',
  aiAssistantPanelConversationHistory: 'سجل المحادثات',
  aiAssistantPanelEmptyConversation: 'لا توجد طلبات سابقة',
  aiAssistantSuggestions: 'اقتراحات',

  // Prompt field
  promptFieldLabel: 'الطلب',
  promptFieldPlaceholder: 'اكتب طلبًا…',
  promptFieldPlaceholderWithRecording: 'اكتب طلبًا أو سجّله…',
  promptFieldPlaceholderListening: 'جارٍ الاستماع إلى الطلب…',
  promptFieldSpeechRecognitionNotSupported: 'هذا المتصفح لا يدعم التعرّف على الكلام',
  promptFieldSend: 'إرسال',
  promptFieldRecord: 'تسجيل',
  promptFieldStopRecording: 'إيقاف التسجيل',

  // Prompt
  promptRerun: 'تشغيل مجددًا',
  promptProcessing: 'جارٍ المعالجة…',
  promptAppliedChanges: 'التغييرات المطبقة',

  // Prompt changes
  promptChangeGroupDescription: (column: string) => `تجميع حسب ${column}`,
  promptChangeAggregationLabel: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeAggregationDescription: (column: string, aggregation: string) =>
    `تجميع ${column} (${aggregation})`,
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
      return `تصفية حيث ${column} ${operator}: ${value}`;
    }
    return `تصفية حيث ${column} ${operator} ${value}`;
  },
  promptChangeSortDescription: (column: string, direction: string) =>
    `ترتيب حسب ${column} (${direction})`,
  promptChangePivotEnableLabel: 'الجدول المحوري',
  promptChangePivotEnableDescription: 'تفعيل الجدول المحوري',
  promptChangePivotColumnsLabel: (count: number) => `الأعمدة (${localeFormatNumber(count)})`,
  promptChangePivotColumnsDescription: (column: string, direction: string) =>
    `${column}${direction ? ` (${direction})` : ''}`,
  promptChangePivotRowsLabel: (count: number) => `الصفوف (${localeFormatNumber(count)})`,
  promptChangePivotValuesLabel: (count: number) => `القيم (${localeFormatNumber(count)})`,
  promptChangePivotValuesDescription: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeChartsLabel: (dimensionsCount: number, valuesCount: number) =>
    `الأبعاد (${localeFormatNumber(dimensionsCount)})، القيم (${localeFormatNumber(valuesCount)})`,
};

export const ar: Localization = getGridLocalization(arGrid);

// TODO v10: Remove, and inline `getPaginationDisplayedRows` into `arGrid`.
const arSDFormatNumber = buildLocaleFormat('ar-SD');

/** @deprecated Use `ar` instead. */
export const arSD: Localization = getGridLocalization({
  ...arGrid,
  formatNumber: arSDFormatNumber,
  paginationDisplayedRows: getPaginationDisplayedRows(arSDFormatNumber),
});
