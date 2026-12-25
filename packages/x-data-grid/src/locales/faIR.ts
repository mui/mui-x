import type { GridLocaleText } from '../models/api/gridLocaleTextApi';
import { getGridLocalization, buildLocaleFormat } from '../utils/getGridLocalization';
import type { Localization } from '../utils/getGridLocalization';

const localeFormatNumber = buildLocaleFormat('fa-IR-u-nu-latn');

const faIRGrid: Partial<GridLocaleText> = {
  // Root
  noRowsLabel: 'بدون سطر',
  noResultsOverlayLabel: 'نتیجه‌ای پیدا نشد.',
  noColumnsOverlayLabel: 'بدون ستون',
  noColumnsOverlayManageColumns: 'مدیریت ستون‌ها',
  emptyPivotOverlayLabel: 'برای ساخت جدول محوری، فیلدها را به سطرها، ستون‌ها و مقادیر اضافه کنید',

  // Density selector toolbar button text
  toolbarDensity: 'تراکم',
  toolbarDensityLabel: 'تراکم',
  toolbarDensityCompact: 'فشرده',
  toolbarDensityStandard: 'استاندارد',
  toolbarDensityComfortable: 'راحت',

  // Undo/redo toolbar button text
  toolbarUndo: 'واگرد',
  toolbarRedo: 'ازنو',

  // Columns selector toolbar button text
  toolbarColumns: 'ستون‌ها',
  toolbarColumnsLabel: 'ستون‌ها را انتخاب کنید',

  // Filters toolbar button text
  toolbarFilters: 'فیلترها',
  toolbarFiltersLabel: 'نمایش فیلترها',
  toolbarFiltersTooltipHide: 'مخفی کردن فیلترها',
  toolbarFiltersTooltipShow: 'نمایش فیلترها',
  toolbarFiltersTooltipActive: (count) =>
    count !== 1 ? `${count} فیلترهای فعال` : `${count} فیلتر فعال`,

  // Quick filter toolbar field
  toolbarQuickFilterPlaceholder: 'جستجو…',
  toolbarQuickFilterLabel: 'جستجو',
  toolbarQuickFilterDeleteIconLabel: 'حذف',

  // Export selector toolbar button text
  toolbarExport: 'خروجی',
  toolbarExportLabel: 'خروجی',
  toolbarExportCSV: 'دانلود به صورت CSV',
  toolbarExportPrint: 'چاپ',
  toolbarExportExcel: 'دانلود به صورت اکسل',

  // Toolbar pivot button
  toolbarPivot: 'جدول محوری',

  // Toolbar charts button
  toolbarCharts: 'نمودارها',

  // Toolbar AI Assistant button
  toolbarAssistant: 'دستیار هوش مصنوعی',

  // Formula bar (Premium formulas)
  formulaBarLabel: 'نوار فرمول',
  formulaBarInputLabel: 'فرمول',
  formulaBarAddressLabel: 'سلول فعال',

  // Computed columns (Premium)
  columnMenuAddComputedColumn: 'افزودن ستون محاسباتی',
  columnMenuEditComputedColumn: 'ویرایش ستون محاسباتی',
  columnMenuViewComputedColumn: 'مشاهده‌ی ستون محاسباتی',
  columnMenuRemoveComputedColumn: 'حذف ستون محاسباتی',
  toolbarComputedColumns: 'ستون‌های محاسباتی',
  computedColumnsPanelTitle: 'ستون‌های محاسباتی',
  computedColumnsPanelCloseButton: 'بستن پنل ستون‌های محاسباتی',
  computedColumnsPanelBackButton: 'بازگشت به فهرست',
  computedColumnsPanelEmpty: 'هنوز هیچ ستون محاسباتی وجود ندارد',
  computedColumnsPanelAddButton: 'افزودن ستون محاسباتی',
  computedColumnsPanelItemMenuLabel: 'عملیات ستون محاسباتی',
  computedColumnsPanelItemReadOnlyLabel: 'فقط‌خواندنی',
  computedColumnEditorNewTitle: 'ستون محاسباتی جدید',
  computedColumnEditorEditTitle: 'ویرایش ستون محاسباتی',
  computedColumnEditorViewTitle: 'مشاهده‌ی ستون محاسباتی',
  computedColumnReadOnlyHint: 'این ستون محاسباتی قابل ویرایش نیست.',
  computedColumnNameLabel: 'نام',
  computedColumnFieldLabel: 'فیلد',
  computedColumnFormulaLabel: 'فرمول',
  computedColumnTypeLabel: 'نوع نتیجه',
  computedColumnTypeNumber: 'عدد',
  computedColumnTypeString: 'متن',
  computedColumnTypeBoolean: 'منطقی',
  computedColumnTypeDate: 'تاریخ',
  computedColumnTypeDateTime: 'تاریخ و زمان',
  computedColumnFormatLabel: 'قالب',
  computedColumnFormatStyleDecimal: 'عدد',
  computedColumnFormatStylePercent: 'درصد',
  computedColumnFormatStyleCurrency: 'واحد پول',
  computedColumnFormatCurrencyLabel: 'کد واحد پول',
  computedColumnFormatDecimalsLabel: 'رقم‌های اعشار',
  computedColumnFormatGroupingLabel: 'جداکننده‌ی هزارگان',
  computedColumnPreviewLabel: 'پیش‌نمایش',
  computedColumnPreviewRow: (rowIndex) => `سطر ${rowIndex}`,
  computedColumnPreviewNoRows: 'سطری برای پیش‌نمایش وجود ندارد',
  computedColumnReferenceTitle: 'درج',
  computedColumnReferenceColumns: 'ستون‌ها',
  computedColumnReferenceFunctions: 'تابع‌ها',
  computedColumnReferenceSearchPlaceholder: 'جستجو',
  computedColumnReferenceNoResults: 'موردی یافت نشد',
  computedColumnApplyButton: 'اعمال',
  computedColumnAddButton: 'افزودن ستون',
  computedColumnCancelButton: 'لغو',
  computedColumnCloseButton: 'بستن',
  computedColumnDeleteButton: 'حذف ستون',
  computedColumnHeaderLabel: 'ستون محاسباتی',
  computedColumnHeaderInvalidLabel: 'ستون محاسباتی با فرمول نامعتبر',
  computedColumnErrorNameRequired: 'یک نام وارد کنید.',
  computedColumnErrorFieldRequired: 'نام فیلد را وارد کنید.',
  computedColumnErrorFieldInvalid:
    'فقط از حروف انگلیسی، ارقام انگلیسی (0 تا 9) و زیرخط (_) استفاده کنید. نام فیلد نباید با رقم شروع شود.',
  computedColumnErrorFieldExists: (field) => `ستونی با فیلد «${field}» از قبل وجود دارد.`,
  computedColumnErrorFieldA1Like: 'این نام فیلد شبیه آدرس یک سلول است. نام طولانی‌تری انتخاب کنید.',
  computedColumnErrorFormulaRequired: 'یک فرمول وارد کنید.',
  computedColumnErrorParse: (message) => `خطای فرمول: ${message}`,
  computedColumnErrorUnknownFunction: (name) => `تابع ناشناخته: ${name}.`,
  computedColumnErrorUnsupportedReference:
    'ستون‌های محاسباتی فقط می‌توانند به ستون‌های همان سطر ارجاع دهند. فقط نام فیلدها را به کار ببرید.',
  computedColumnErrorUnknownField: (field) => `ستون «${field}» وجود ندارد.`,
  computedColumnErrorSelfReference: 'یک ستون محاسباتی نمی‌تواند به خودش ارجاع دهد.',
  computedColumnErrorCycle: (path) => `ارجاع چرخه‌ای: ${path}.`,
  computedCellErrorDivByZero:
    'تقسیم بر صفر در این سطر. برای تعیین مقدار جایگزین، تقسیم را درون IFERROR(…, 0) قرار دهید.',
  computedCellErrorValue: 'نوع یکی از مقادیر این سطر برای این عملیات نادرست است.',
  computedCellErrorRef: 'ستون ارجاع‌داده‌شده وجود ندارد.',
  computedCellErrorName: 'فرمول از تابعی ناشناخته استفاده می‌کند.',
  computedCellErrorCycle: 'فرمول به خودش وابسته است.',
  computedCellErrorGeneric: 'فرمول برای این سطر قابل محاسبه نبود.',

  // Columns management text
  columnsManagementSearchTitle: 'جستجو',
  columnsManagementNoColumns: 'بدون ستون',
  columnsManagementShowHideAllText: 'نمایش/مخفی کردن همه',
  columnsManagementReset: 'بازنشانی',
  columnsManagementDeleteIconLabel: 'پاک کردن',

  // Filter panel text
  filterPanelAddFilter: 'افزودن فیلتر',
  filterPanelRemoveAll: 'حذف همه',
  filterPanelDeleteIconLabel: 'حذف',
  filterPanelLogicOperator: 'عملگر منطقی',
  filterPanelOperator: 'عملگرها',
  filterPanelOperatorAnd: 'و',
  filterPanelOperatorOr: 'یا',
  filterPanelColumn: 'ستون‌ها',
  filterPanelInputLabel: 'مقدار',
  filterPanelInputPlaceholder: 'فیلتر مقدار',

  // Filter operators text
  filterOperatorContains: 'شامل',
  filterOperatorDoesNotContain: 'شامل نمی‌شود',
  filterOperatorEquals: 'مساوی',
  filterOperatorDoesNotEqual: 'برابر نیست',
  filterOperatorStartsWith: 'شروع با',
  filterOperatorEndsWith: 'پایان با',
  filterOperatorIs: 'هست',
  filterOperatorNot: 'نیست',
  filterOperatorAfter: 'بعد از',
  filterOperatorOnOrAfter: 'معادل یا بعد از',
  filterOperatorBefore: 'قبل از',
  filterOperatorOnOrBefore: 'معادل یا قبل از',
  filterOperatorIsEmpty: 'خالی است',
  filterOperatorIsNotEmpty: 'خالی نیست',
  filterOperatorIsAnyOf: 'هر یک از',
  'filterOperator=': '=',
  'filterOperator!=': '!=',
  'filterOperator>': '>',
  'filterOperator>=': '>=',
  'filterOperator<': '<',
  'filterOperator<=': '<=',

  // Header filter operators text
  headerFilterOperatorContains: 'شامل',
  headerFilterOperatorDoesNotContain: 'شامل نمی‌شود',
  headerFilterOperatorEquals: 'مساوی',
  headerFilterOperatorDoesNotEqual: 'برابر نیست',
  headerFilterOperatorStartsWith: 'شروع با',
  headerFilterOperatorEndsWith: 'پایان با',
  headerFilterOperatorIs: 'هست',
  headerFilterOperatorNot: 'نیست',
  headerFilterOperatorAfter: 'بعد از',
  headerFilterOperatorOnOrAfter: 'معادل یا بعد از',
  headerFilterOperatorBefore: 'قبل از',
  headerFilterOperatorOnOrBefore: 'معادل یا قبل از',
  headerFilterOperatorIsEmpty: 'خالی است',
  headerFilterOperatorIsNotEmpty: 'خالی نیست',
  headerFilterOperatorIsAnyOf: 'هر یک از',
  'headerFilterOperator=': 'مساوی',
  'headerFilterOperator!=': 'نامساوی',
  'headerFilterOperator>': 'بزرگ‌تر',
  'headerFilterOperator>=': 'بزرگ‌تر یا مساوی',
  'headerFilterOperator<': 'کوچک‌تر',
  'headerFilterOperator<=': 'کوچک‌تر یا مساوی',
  headerFilterClear: 'پاک کردن فیلتر',

  // Filter values text
  filterValueAny: 'هرچیزی',
  filterValueTrue: 'صحیح',
  filterValueFalse: 'غلط',

  // Column menu text
  columnMenuLabel: 'فهرست',
  columnMenuAriaLabel: (columnName: string) => `منوی ستون ${columnName}`,
  columnMenuShowColumns: 'نمایش ستون‌ها',
  columnMenuManageColumns: 'مدیریت ستون‌ها',
  columnMenuFilter: 'فیلتر',
  columnMenuHideColumn: 'مخفی کردن ستون',
  columnMenuUnsort: 'حذف مرتب‌سازی',
  columnMenuSortAsc: 'مرتب‌سازی صعودی',
  columnMenuSortDesc: 'مرتب‌سازی نزولی',
  columnMenuManagePivot: 'مدیریت جدول محوری',
  columnMenuManageCharts: 'مدیریت نمودارها',

  // Column header text
  columnHeaderFiltersTooltipActive: (count) => `${count} فیلتر فعال`,
  columnHeaderFiltersLabel: 'نمایش فیلترها',
  columnHeaderSortIconLabel: 'مرتب‌سازی',
  columnHeaderSortIconAriaLabel: (columnName, direction) => {
    if (direction === 'asc') {
      return `مرتب‌سازی صعودی ${columnName}`;
    }
    if (direction === 'desc') {
      return `مرتب‌سازی نزولی ${columnName}`;
    }
    return `حذف مرتب‌سازی ${columnName}`;
  },

  // Number format of the footer and pagination texts
  formatNumber: localeFormatNumber,

  // Rows selected footer text
  footerRowSelected: (count, formatNumber = localeFormatNumber) =>
    `${formatNumber(count)} سطر انتخاب شده`,

  // Total row amount footer text
  footerTotalRows: 'مجموع سطرها:',

  // Total visible row amount footer text
  footerTotalVisibleRows: (visibleCount, totalCount, formatNumber = localeFormatNumber) =>
    `${formatNumber(visibleCount)} از ${formatNumber(totalCount)}`,

  // Checkbox selection text
  checkboxSelectionHeaderName: 'چک‌باکس انتخاب',
  checkboxSelectionSelectAllRows: 'انتخاب همه‌ی ردیف‌ها',
  checkboxSelectionUnselectAllRows: 'لغو انتخاب همه‌ی ردیف‌ها',
  checkboxSelectionSelectRow: 'انتخاب ردیف',
  checkboxSelectionUnselectRow: 'لغو انتخاب ردیف',

  // Boolean cell text
  booleanCellTrueLabel: 'بله',
  booleanCellFalseLabel: 'خیر',

  // Cell editor text
  emptyCellLabel: 'خالی',

  // Long text cell
  longTextCellExpandLabel: 'بازکردن پنل جزئیات',
  longTextCellCollapseLabel: 'بستن پنل جزئیات',

  // Actions cell more text
  actionsCellMore: 'بیشتر',

  // Column pinning text
  pinToLeft: 'سنجاق کردن به چپ',
  pinToRight: 'سنجاق کردن به راست',
  unpin: 'برداشتن سنجاق',

  // Tree Data
  treeDataGroupingHeaderName: 'گروه‌بندی',
  treeDataExpand: 'نمایش فرزندان',
  treeDataCollapse: 'پنهان‌سازی فرزندان',

  // Grouping columns
  groupingColumnHeaderName: 'گروه‌بندی',
  groupColumn: (name) => `گروه‌بندی براساس ${name}`,
  unGroupColumn: (name) => `لغو گروه‌بندی براساس ${name}`,

  // Master/detail
  detailPanelToggle: 'پنل جزئیات',
  expandDetailPanel: 'بازکردن پنل جزئیات',
  collapseDetailPanel: 'بستن پنل جزئیات',

  // Pagination
  paginationRowsPerPage: 'تعداد سطرهای هر صفحه:',
  paginationDisplayedRows: ({ from, to, count, estimated, formatNumber = localeFormatNumber }) => {
    const unknownRowCount = count == null || count === -1;
    if (!estimated) {
      return `${formatNumber(from)}–${formatNumber(to)} از ${!unknownRowCount ? formatNumber(count) : `بیش از ${formatNumber(to)}`}`;
    }
    const estimatedLabel =
      estimated && estimated > to
        ? `حدود ${formatNumber(estimated)}`
        : `بیش از ${formatNumber(to)}`;
    return `${formatNumber(from)}–${formatNumber(to)} از ${!unknownRowCount ? formatNumber(count) : estimatedLabel}`;
  },
  paginationItemAriaLabel: (type) => {
    if (type === 'first') {
      return 'رفتن به اولین صفحه';
    }
    if (type === 'last') {
      return 'رفتن به آخرین صفحه';
    }
    if (type === 'next') {
      return 'رفتن به صفحه‌ی بعدی';
    }
    // if (type === 'previous') {
    return 'رفتن به صفحه‌ی قبلی';
  },

  // Row reordering text
  rowReorderingHeaderName: 'ترتیب مجدد سطر',
  rowReorderingAnnouncementMoved: ({ position, total }) =>
    `سطر به موقعیت ${localeFormatNumber(position)} از ${localeFormatNumber(total)} منتقل شد.`,
  rowReorderingAnnouncementEdge: ({ direction }) =>
    `سطر را نمی‌توان بیش از این به ${direction === 'up' ? 'بالا' : 'پایین'} برد.`,
  rowReorderingAnnouncementSorted: () =>
    'وقتی جدول مرتب شده است، نمی‌توان ترتیب سطرها را تغییر داد.',
  rowReorderingAnnouncementInvalid: () => 'سطر را نمی‌توان به آنجا منتقل کرد.',
  rowReorderingAnnouncementDisabled: () => 'ترتیب این سطر قابل تغییر نیست.',
  rowReorderingKeyboardDescription: ({ modifierKey }) =>
    `برای جابه‌جایی سطر، ${modifierKey}+پیکان بالا یا ${modifierKey}+پیکان پایین را فشار دهید.`,

  // Column reordering text
  columnReorderingAnnouncementMoved: ({ columnName, position, total }) =>
    `ستون ${columnName} به موقعیت ${localeFormatNumber(position)} از ${localeFormatNumber(total)} منتقل شد.`,
  columnReorderingAnnouncementEdge: ({ columnName, direction }) =>
    `ستون ${columnName} را نمی‌توان بیش از این به ${direction === 'left' ? 'چپ' : 'راست'} برد.`,
  columnReorderingAnnouncementDisabled: ({ columnName }) =>
    `ترتیب ستون ${columnName} قابل تغییر نیست.`,
  columnReorderingKeyboardDescription: ({ modifierKey }) =>
    `برای جابه‌جایی ستون، ${modifierKey}+پیکان چپ یا ${modifierKey}+پیکان راست را فشار دهید.`,

  // Aggregation
  aggregationMenuItemHeader: 'تجمیع',
  aggregationFunctionLabelNone: 'هیچ‌کدام',
  aggregationFunctionLabelSum: 'جمع',
  aggregationFunctionLabelAvg: 'میانگین',
  aggregationFunctionLabelMin: 'حداقل',
  aggregationFunctionLabelMax: 'حداکثر',
  aggregationFunctionLabelSize: 'اندازه',

  // Pivot panel
  pivotToggleLabel: 'جدول محوری',
  pivotRows: 'سطرها',
  pivotColumns: 'ستون‌ها',
  pivotValues: 'مقادیر',
  pivotCloseButton: 'بستن تنظیمات جدول محوری',
  pivotSearchButton: 'جستجوی فیلدها',
  pivotSearchControlPlaceholder: 'جستجوی فیلدها',
  pivotSearchControlLabel: 'جستجوی فیلدها',
  pivotSearchControlClear: 'پاک کردن جستجو',
  pivotNoFields: 'بدون فیلد',
  pivotMenuMoveUp: 'انتقال به بالا',
  pivotMenuMoveDown: 'انتقال به پایین',
  pivotMenuMoveToTop: 'انتقال به ابتدا',
  pivotMenuMoveToBottom: 'انتقال به انتها',
  pivotMenuRows: 'سطرها',
  pivotMenuColumns: 'ستون‌ها',
  pivotMenuValues: 'مقادیر',
  pivotMenuOptions: 'گزینه‌های فیلد',
  pivotMenuAddToRows: 'افزودن به سطرها',
  pivotMenuAddToColumns: 'افزودن به ستون‌ها',
  pivotMenuAddToValues: 'افزودن به مقادیر',
  pivotMenuRemove: 'حذف',
  pivotDragToRows: 'برای ایجاد سطر، فیلد را به اینجا بکشید',
  pivotDragToColumns: 'برای ایجاد ستون، فیلد را به اینجا بکشید',
  pivotDragToValues: 'برای ایجاد مقدار، فیلد را به اینجا بکشید',
  pivotYearColumnHeaderName: '(سال)',
  pivotQuarterColumnHeaderName: '(فصل)',

  // Charts configuration panel
  chartsNoCharts: 'هیچ نموداری در دسترس نیست',
  chartsChartNotSelected: 'برای تنظیم گزینه‌ها، نوع نمودار را انتخاب کنید',
  chartsTabChart: 'نمودار',
  chartsTabFields: 'فیلدها',
  chartsTabCustomize: 'سفارشی‌سازی',
  chartsCloseButton: 'بستن تنظیمات نمودارها',
  chartsSyncButtonLabel: 'همگام‌سازی نمودار',
  chartsSearchPlaceholder: 'جستجوی فیلدها',
  chartsSearchLabel: 'جستجوی فیلدها',
  chartsSearchClear: 'پاک کردن جستجو',
  chartsNoFields: 'بدون فیلد',
  chartsFieldBlocked: 'این فیلد را نمی‌توان به هیچ بخشی اضافه کرد',
  chartsCategories: 'دسته‌ها',
  chartsSeries: 'سری‌ها',
  chartsMenuAddToDimensions: (dimensionLabel: string) => `افزودن به ${dimensionLabel}`,
  chartsMenuAddToValues: (valuesLabel: string) => `افزودن به ${valuesLabel}`,
  chartsMenuMoveUp: 'انتقال به بالا',
  chartsMenuMoveDown: 'انتقال به پایین',
  chartsMenuMoveToTop: 'انتقال به ابتدا',
  chartsMenuMoveToBottom: 'انتقال به انتها',
  chartsMenuOptions: 'گزینه‌های فیلد',
  chartsMenuRemove: 'حذف',
  chartsDragToDimensions: (dimensionLabel: string) =>
    `برای استفاده از ستون به‌عنوان ${dimensionLabel}، آن را به اینجا بکشید`,
  chartsDragToValues: (valuesLabel: string) =>
    `برای استفاده از ستون به‌عنوان ${valuesLabel}، آن را به اینجا بکشید`,

  // AI Assistant panel
  aiAssistantPanelTitle: 'دستیار هوش مصنوعی',
  aiAssistantPanelClose: 'بستن دستیار هوش مصنوعی',
  aiAssistantPanelNewConversation: 'گفتگوی جدید',
  aiAssistantPanelConversationHistory: 'تاریخچه‌ی گفتگو',
  aiAssistantPanelEmptyConversation: 'تاریخچه‌ای از درخواست‌ها وجود ندارد',
  aiAssistantSuggestions: 'پیشنهادها',

  // Prompt field
  promptFieldLabel: 'درخواست',
  promptFieldPlaceholder: 'درخواستی بنویسید…',
  promptFieldPlaceholderWithRecording: 'درخواستی بنویسید یا ضبط کنید…',
  promptFieldPlaceholderListening: 'در حال شنیدن درخواست…',
  promptFieldSpeechRecognitionNotSupported: 'تشخیص گفتار در این مرورگر پشتیبانی نمی‌شود',
  promptFieldSend: 'ارسال',
  promptFieldRecord: 'ضبط',
  promptFieldStopRecording: 'توقف ضبط',

  // Prompt
  promptRerun: 'اجرای دوباره',
  promptProcessing: 'در حال پردازش…',
  promptAppliedChanges: 'تغییرات اعمال‌شده',

  // Prompt changes
  promptChangeGroupDescription: (column: string) => `گروه‌بندی بر اساس ${column}`,
  promptChangeAggregationLabel: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeAggregationDescription: (column: string, aggregation: string) =>
    `تجمیع ${column} (${aggregation})`,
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
      return `فیلتر سطرهایی که ${column} ${operator}: ${value}`;
    }
    return `فیلتر سطرهایی که ${column} ${operator} ${value}`;
  },
  promptChangeSortDescription: (column: string, direction: string) =>
    `مرتب‌سازی بر اساس ${column} (${direction})`,
  promptChangePivotEnableLabel: 'جدول محوری',
  promptChangePivotEnableDescription: 'فعال‌سازی جدول محوری',
  promptChangePivotColumnsLabel: (count: number) => `ستون‌ها (${count})`,
  promptChangePivotColumnsDescription: (column: string, direction: string) =>
    `${column}${direction ? ` (${direction})` : ''}`,
  promptChangePivotRowsLabel: (count: number) => `سطرها (${count})`,
  promptChangePivotValuesLabel: (count: number) => `مقادیر (${count})`,
  promptChangePivotValuesDescription: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeChartsLabel: (dimensionsCount: number, valuesCount: number) =>
    `ابعاد (${dimensionsCount})، مقادیر (${valuesCount})`,
};

export const faIR: Localization = getGridLocalization(faIRGrid);
