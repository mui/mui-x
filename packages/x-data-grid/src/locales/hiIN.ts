import type { GridLocaleText } from '../models/api/gridLocaleTextApi';
import { getGridLocalization, buildLocaleFormat } from '../utils/getGridLocalization';
import type { Localization } from '../utils/getGridLocalization';

const localeFormatNumber = buildLocaleFormat('hi-IN');

const hiINGrid: Partial<GridLocaleText> = {
  // Root
  noRowsLabel: 'कोई पंक्ति नहीं',
  noResultsOverlayLabel: 'कोई परिणाम नहीं मिला।',
  noColumnsOverlayLabel: 'कोई कॉलम नहीं',
  noColumnsOverlayManageColumns: 'कॉलम प्रबंधित करें',
  emptyPivotOverlayLabel: 'पिवट टेबल बनाने के लिए पंक्तियों, कॉलम और मानों में फ़ील्ड जोड़ें',

  // Density selector toolbar button text
  toolbarDensity: 'घनत्व',
  toolbarDensityLabel: 'घनत्व',
  toolbarDensityCompact: 'सघन',
  toolbarDensityStandard: 'मानक',
  toolbarDensityComfortable: 'आरामदायक',

  // Undo/redo toolbar button text
  toolbarUndo: 'पूर्ववत करें',
  toolbarRedo: 'फिर से करें',

  // Columns selector toolbar button text
  toolbarColumns: 'कॉलम',
  toolbarColumnsLabel: 'कॉलम चुनें',

  // Filters toolbar button text
  toolbarFilters: 'फ़िल्टर',
  toolbarFiltersLabel: 'फ़िल्टर दिखाएँ',
  toolbarFiltersTooltipHide: 'फ़िल्टर छिपाएँ',
  toolbarFiltersTooltipShow: 'फ़िल्टर दिखाएँ',
  toolbarFiltersTooltipActive: (count) => `${count} सक्रिय फ़िल्टर`,

  // Quick filter toolbar field
  toolbarQuickFilterPlaceholder: 'खोजें…',
  toolbarQuickFilterLabel: 'खोजें',
  toolbarQuickFilterDeleteIconLabel: 'साफ़ करें',

  // Export selector toolbar button text
  toolbarExport: 'निर्यात करें',
  toolbarExportLabel: 'निर्यात करें',
  toolbarExportCSV: 'CSV के रूप में डाउनलोड करें',
  toolbarExportPrint: 'प्रिंट करें',
  toolbarExportExcel: 'Excel के रूप में डाउनलोड करें',

  // Toolbar pivot button
  toolbarPivot: 'पिवट',

  // Toolbar charts button
  toolbarCharts: 'चार्ट',

  // Toolbar AI Assistant button
  toolbarAssistant: 'AI सहायक',

  // Formula bar (Premium formulas)
  formulaBarLabel: 'सूत्र पट्टी',
  formulaBarInputLabel: 'सूत्र',
  formulaBarAddressLabel: 'सक्रिय सेल',

  // Computed columns (Premium)
  columnMenuAddComputedColumn: 'परिकलित कॉलम जोड़ें',
  columnMenuEditComputedColumn: 'परिकलित कॉलम संपादित करें',
  columnMenuViewComputedColumn: 'परिकलित कॉलम देखें',
  columnMenuRemoveComputedColumn: 'परिकलित कॉलम हटाएँ',
  toolbarComputedColumns: 'परिकलित कॉलम',
  computedColumnsPanelTitle: 'परिकलित कॉलम',
  computedColumnsPanelCloseButton: 'परिकलित कॉलम पैनल बंद करें',
  computedColumnsPanelBackButton: 'सूची पर वापस जाएँ',
  computedColumnsPanelEmpty: 'अभी तक कोई परिकलित कॉलम नहीं है',
  computedColumnsPanelAddButton: 'परिकलित कॉलम जोड़ें',
  computedColumnsPanelItemMenuLabel: 'परिकलित कॉलम की कार्रवाइयाँ',
  computedColumnsPanelItemReadOnlyLabel: 'केवल पढ़ने के लिए',
  computedColumnEditorNewTitle: 'नया परिकलित कॉलम',
  computedColumnEditorEditTitle: 'परिकलित कॉलम संपादित करें',
  computedColumnEditorViewTitle: 'परिकलित कॉलम देखें',
  computedColumnReadOnlyHint: 'यह परिकलित कॉलम संपादित नहीं किया जा सकता।',
  computedColumnNameLabel: 'नाम',
  computedColumnFieldLabel: 'फ़ील्ड',
  computedColumnFormulaLabel: 'सूत्र',
  computedColumnTypeLabel: 'परिणाम का प्रकार',
  computedColumnTypeNumber: 'संख्या',
  computedColumnTypeString: 'टेक्स्ट',
  computedColumnTypeBoolean: 'बूलियन',
  computedColumnTypeDate: 'दिनांक',
  computedColumnTypeDateTime: 'दिनांक और समय',
  computedColumnFormatLabel: 'प्रारूप',
  computedColumnFormatStyleDecimal: 'संख्या',
  computedColumnFormatStylePercent: 'प्रतिशत',
  computedColumnFormatStyleCurrency: 'मुद्रा',
  computedColumnFormatCurrencyLabel: 'मुद्रा कोड',
  computedColumnFormatDecimalsLabel: 'दशमलव स्थान',
  computedColumnFormatGroupingLabel: 'हज़ार विभाजक',
  computedColumnPreviewLabel: 'पूर्वावलोकन',
  computedColumnPreviewRow: (rowIndex) => `पंक्ति ${rowIndex}`,
  computedColumnPreviewNoRows: 'पूर्वावलोकन के लिए कोई पंक्ति नहीं',
  computedColumnReferenceTitle: 'सम्मिलित करें',
  computedColumnReferenceColumns: 'कॉलम',
  computedColumnReferenceFunctions: 'फ़ंक्शन',
  computedColumnReferenceSearchPlaceholder: 'खोजें',
  computedColumnReferenceNoResults: 'कोई मिलान नहीं',
  computedColumnApplyButton: 'लागू करें',
  computedColumnAddButton: 'कॉलम जोड़ें',
  computedColumnCancelButton: 'रद्द करें',
  computedColumnCloseButton: 'बंद करें',
  computedColumnDeleteButton: 'कॉलम हटाएँ',
  computedColumnHeaderLabel: 'परिकलित कॉलम',
  computedColumnHeaderInvalidLabel: 'अमान्य सूत्र वाला परिकलित कॉलम',
  computedColumnErrorNameRequired: 'नाम दर्ज करें।',
  computedColumnErrorFieldRequired: 'फ़ील्ड का नाम दर्ज करें।',
  computedColumnErrorFieldInvalid:
    'केवल अक्षर, अंक और अंडरस्कोर का उपयोग करें। शुरुआत अक्षर या अंडरस्कोर से करें।',
  computedColumnErrorFieldExists: (field) => `"${field}" फ़ील्ड वाला कॉलम पहले से मौजूद है।`,
  computedColumnErrorFieldA1Like: 'यह फ़ील्ड नाम सेल के पते जैसा है। कोई लंबा नाम चुनें।',
  computedColumnErrorFormulaRequired: 'सूत्र दर्ज करें।',
  computedColumnErrorParse: (message) => `सूत्र में त्रुटि: ${message}`,
  computedColumnErrorUnknownFunction: (name) => `अज्ञात फ़ंक्शन ${name}।`,
  computedColumnErrorUnsupportedReference:
    'परिकलित कॉलम केवल उसी पंक्ति के कॉलम का संदर्भ दे सकते हैं। केवल फ़ील्ड के नाम का उपयोग करें।',
  computedColumnErrorUnknownField: (field) => `"${field}" कॉलम मौजूद नहीं है।`,
  computedColumnErrorSelfReference: 'परिकलित कॉलम स्वयं का संदर्भ नहीं दे सकता।',
  computedColumnErrorCycle: (path) => `चक्रीय संदर्भ: ${path}।`,
  computedCellErrorDivByZero:
    'इस पंक्ति में शून्य से भाग दिया गया है। वैकल्पिक मान देने के लिए भाग को IFERROR(…, 0) में रखें।',
  computedCellErrorValue: 'इस पंक्ति के किसी मान का प्रकार इस संक्रिया के लिए सही नहीं है।',
  computedCellErrorRef: 'संदर्भित कॉलम मौजूद नहीं है।',
  computedCellErrorName: 'सूत्र में अज्ञात फ़ंक्शन का उपयोग किया गया है।',
  computedCellErrorCycle: 'सूत्र स्वयं पर निर्भर है।',
  computedCellErrorGeneric: 'इस पंक्ति के लिए सूत्र की गणना नहीं की जा सकी।',

  // Columns management text
  columnsManagementSearchTitle: 'खोजें',
  columnsManagementNoColumns: 'कोई कॉलम नहीं',
  columnsManagementShowHideAllText: 'सभी दिखाएँ/छिपाएँ',
  columnsManagementReset: 'रीसेट करें',
  columnsManagementDeleteIconLabel: 'साफ़ करें',

  // Filter panel text
  filterPanelAddFilter: 'फ़िल्टर जोड़ें',
  filterPanelRemoveAll: 'सभी हटाएँ',
  filterPanelDeleteIconLabel: 'हटाएँ',
  filterPanelLogicOperator: 'तार्किक ऑपरेटर',
  filterPanelOperator: 'ऑपरेटर',
  filterPanelOperatorAnd: 'और',
  filterPanelOperatorOr: 'या',
  filterPanelColumn: 'कॉलम',
  filterPanelInputLabel: 'मान',
  filterPanelInputPlaceholder: 'फ़िल्टर का मान',

  // Filter operators text
  filterOperatorContains: 'में शामिल है',
  filterOperatorDoesNotContain: 'में शामिल नहीं है',
  filterOperatorEquals: 'के बराबर है',
  filterOperatorDoesNotEqual: 'के बराबर नहीं है',
  filterOperatorStartsWith: 'से शुरू होता है',
  filterOperatorEndsWith: 'पर समाप्त होता है',
  filterOperatorIs: 'है',
  filterOperatorNot: 'नहीं है',
  filterOperatorAfter: 'के बाद है',
  filterOperatorOnOrAfter: 'को या उसके बाद है',
  filterOperatorBefore: 'से पहले है',
  filterOperatorOnOrBefore: 'को या उससे पहले है',
  filterOperatorIsEmpty: 'खाली है',
  filterOperatorIsNotEmpty: 'खाली नहीं है',
  filterOperatorIsAnyOf: 'इनमें से कोई एक है',
  'filterOperator=': '=',
  'filterOperator!=': '!=',
  'filterOperator>': '>',
  'filterOperator>=': '>=',
  'filterOperator<': '<',
  'filterOperator<=': '<=',

  // Header filter operators text
  headerFilterOperatorContains: 'में शामिल है',
  headerFilterOperatorDoesNotContain: 'में शामिल नहीं है',
  headerFilterOperatorEquals: 'के बराबर है',
  headerFilterOperatorDoesNotEqual: 'के बराबर नहीं है',
  headerFilterOperatorStartsWith: 'से शुरू होता है',
  headerFilterOperatorEndsWith: 'पर समाप्त होता है',
  headerFilterOperatorIs: 'है',
  headerFilterOperatorNot: 'नहीं है',
  headerFilterOperatorAfter: 'के बाद है',
  headerFilterOperatorOnOrAfter: 'को या उसके बाद है',
  headerFilterOperatorBefore: 'से पहले है',
  headerFilterOperatorOnOrBefore: 'को या उससे पहले है',
  headerFilterOperatorIsEmpty: 'खाली है',
  headerFilterOperatorIsNotEmpty: 'खाली नहीं है',
  headerFilterOperatorIsAnyOf: 'इनमें से कोई एक है',
  'headerFilterOperator=': 'के बराबर',
  'headerFilterOperator!=': 'के बराबर नहीं',
  'headerFilterOperator>': 'से अधिक',
  'headerFilterOperator>=': 'से अधिक या बराबर',
  'headerFilterOperator<': 'से कम',
  'headerFilterOperator<=': 'से कम या बराबर',
  headerFilterClear: 'फ़िल्टर साफ़ करें',

  // Filter values text
  filterValueAny: 'कोई भी',
  filterValueTrue: 'सत्य',
  filterValueFalse: 'असत्य',

  // Column menu text
  columnMenuLabel: 'मेन्यू',
  columnMenuAriaLabel: (columnName: string) => `${columnName} कॉलम मेन्यू`,
  columnMenuShowColumns: 'कॉलम दिखाएँ',
  columnMenuManageColumns: 'कॉलम प्रबंधित करें',
  columnMenuFilter: 'फ़िल्टर करें',
  columnMenuHideColumn: 'कॉलम छिपाएँ',
  columnMenuUnsort: 'क्रम हटाएँ',
  columnMenuSortAsc: 'आरोही क्रम में लगाएँ',
  columnMenuSortDesc: 'अवरोही क्रम में लगाएँ',
  columnMenuManagePivot: 'पिवट प्रबंधित करें',
  columnMenuManageCharts: 'चार्ट प्रबंधित करें',

  // Column header text
  columnHeaderFiltersTooltipActive: (count) => `${count} सक्रिय फ़िल्टर`,
  columnHeaderFiltersLabel: 'फ़िल्टर दिखाएँ',
  columnHeaderSortIconLabel: 'क्रम में लगाएँ',
  columnHeaderSortIconAriaLabel: (columnName, direction) => {
    if (direction === 'asc') {
      return `${columnName} को आरोही क्रम में लगाएँ`;
    }
    if (direction === 'desc') {
      return `${columnName} को अवरोही क्रम में लगाएँ`;
    }
    return `${columnName} से क्रम हटाएँ`;
  },

  // Number format of the footer and pagination texts
  formatNumber: localeFormatNumber,

  // Rows selected footer text
  footerRowSelected: (count, formatNumber = localeFormatNumber) =>
    count !== 1 ? `${formatNumber(count)} पंक्तियाँ चुनी गईं` : `${formatNumber(count)} पंक्ति चुनी गई`,

  // Total row amount footer text
  footerTotalRows: 'कुल पंक्तियाँ:',

  // Total visible row amount footer text
  footerTotalVisibleRows: (visibleCount, totalCount, formatNumber = localeFormatNumber) =>
    `${formatNumber(totalCount)} में से ${formatNumber(visibleCount)}`,

  // Checkbox selection text
  checkboxSelectionHeaderName: 'चेकबॉक्स चयन',
  checkboxSelectionSelectAllRows: 'सभी पंक्तियाँ चुनें',
  checkboxSelectionUnselectAllRows: 'सभी पंक्तियों का चयन हटाएँ',
  checkboxSelectionSelectRow: 'पंक्ति चुनें',
  checkboxSelectionUnselectRow: 'पंक्ति का चयन हटाएँ',

  // Boolean cell text
  booleanCellTrueLabel: 'हाँ',
  booleanCellFalseLabel: 'नहीं',

  // Cell editor text
  emptyCellLabel: 'खाली',

  // Long text cell
  longTextCellExpandLabel: 'विस्तृत करें',
  longTextCellCollapseLabel: 'संक्षिप्त करें',

  // Actions cell more text
  actionsCellMore: 'और',

  // Column pinning text
  pinToLeft: 'बाईं ओर पिन करें',
  pinToRight: 'दाईं ओर पिन करें',
  unpin: 'अनपिन करें',

  // Tree Data
  treeDataGroupingHeaderName: 'समूह',
  treeDataExpand: 'उप-पंक्तियाँ दिखाएँ',
  treeDataCollapse: 'उप-पंक्तियाँ छिपाएँ',

  // Grouping columns
  groupingColumnHeaderName: 'समूह',
  groupColumn: (name) => `${name} के अनुसार समूह बनाएँ`,
  unGroupColumn: (name) => `${name} के अनुसार समूह बनाना बंद करें`,

  // Master/detail
  detailPanelToggle: 'विवरण पैनल टॉगल',
  expandDetailPanel: 'विस्तृत करें',
  collapseDetailPanel: 'संक्षिप्त करें',

  // Pagination
  paginationRowsPerPage: 'पंक्तियाँ प्रति पृष्ठ:',
  paginationDisplayedRows: ({ from, to, count, estimated, formatNumber = localeFormatNumber }) => {
    const unknownRowCount = count == null || count === -1;
    const range = `${formatNumber(from)}–${formatNumber(to)}`;
    if (!unknownRowCount) {
      return `${formatNumber(count)} में से ${range}`;
    }
    if (estimated && estimated > to) {
      return `लगभग ${formatNumber(estimated)} में से ${range}`;
    }
    return `${formatNumber(to)} से अधिक में से ${range}`;
  },
  paginationItemAriaLabel: (type) => {
    if (type === 'first') {
      return 'पहले पृष्ठ पर जाएँ';
    }
    if (type === 'last') {
      return 'अंतिम पृष्ठ पर जाएँ';
    }
    if (type === 'next') {
      return 'अगले पृष्ठ पर जाएँ';
    }
    // if (type === 'previous') {
    return 'पिछले पृष्ठ पर जाएँ';
  },

  // Row reordering text
  rowReorderingHeaderName: 'पंक्तियों का क्रम बदलना',
  rowReorderingAnnouncementMoved: ({ position, total }) =>
    `पंक्ति को ${localeFormatNumber(total)} में से स्थान ${localeFormatNumber(position)} पर ले जाया गया।`,
  rowReorderingAnnouncementEdge: ({ direction }) =>
    `पंक्ति को और ${direction === 'up' ? 'ऊपर' : 'नीचे'} नहीं ले जाया जा सकता।`,
  rowReorderingAnnouncementSorted: () =>
    'जब ग्रिड क्रम में लगा हो, तब पंक्तियों का स्थान नहीं बदला जा सकता।',
  rowReorderingAnnouncementInvalid: () => 'पंक्ति को वहाँ नहीं ले जाया जा सकता।',
  rowReorderingAnnouncementDisabled: () => 'इस पंक्ति का स्थान नहीं बदला जा सकता।',
  rowReorderingKeyboardDescription: ({ modifierKey }) =>
    `पंक्ति को ले जाने के लिए ${modifierKey}+ऊपर तीर या ${modifierKey}+नीचे तीर दबाएँ।`,

  // Column reordering text
  columnReorderingAnnouncementMoved: ({ columnName, position, total }) =>
    `${columnName} कॉलम को ${localeFormatNumber(total)} में से स्थान ${localeFormatNumber(position)} पर ले जाया गया।`,
  columnReorderingAnnouncementEdge: ({ columnName, direction }) =>
    `${columnName} कॉलम को और ${direction === 'left' ? 'बाईं' : 'दाईं'} ओर नहीं ले जाया जा सकता।`,
  columnReorderingAnnouncementDisabled: ({ columnName }) =>
    `${columnName} कॉलम का स्थान नहीं बदला जा सकता।`,
  columnReorderingKeyboardDescription: ({ modifierKey }) =>
    `कॉलम को ले जाने के लिए ${modifierKey}+बायाँ तीर या ${modifierKey}+दायाँ तीर दबाएँ।`,

  // Aggregation
  aggregationMenuItemHeader: 'एकत्रीकरण',
  aggregationFunctionLabelNone: 'कोई नहीं',
  aggregationFunctionLabelSum: 'योग',
  aggregationFunctionLabelAvg: 'औसत',
  aggregationFunctionLabelMin: 'न्यूनतम',
  aggregationFunctionLabelMax: 'अधिकतम',
  aggregationFunctionLabelSize: 'संख्या',

  // Pivot panel
  pivotToggleLabel: 'पिवट',
  pivotRows: 'पंक्तियाँ',
  pivotColumns: 'कॉलम',
  pivotValues: 'मान',
  pivotCloseButton: 'पिवट सेटिंग बंद करें',
  pivotSearchButton: 'फ़ील्ड खोजें',
  pivotSearchControlPlaceholder: 'फ़ील्ड खोजें',
  pivotSearchControlLabel: 'फ़ील्ड खोजें',
  pivotSearchControlClear: 'खोज साफ़ करें',
  pivotNoFields: 'कोई फ़ील्ड नहीं',
  pivotMenuMoveUp: 'ऊपर ले जाएँ',
  pivotMenuMoveDown: 'नीचे ले जाएँ',
  pivotMenuMoveToTop: 'सबसे ऊपर ले जाएँ',
  pivotMenuMoveToBottom: 'सबसे नीचे ले जाएँ',
  pivotMenuRows: 'पंक्तियाँ',
  pivotMenuColumns: 'कॉलम',
  pivotMenuValues: 'मान',
  pivotMenuOptions: 'फ़ील्ड के विकल्प',
  pivotMenuAddToRows: 'पंक्तियों में जोड़ें',
  pivotMenuAddToColumns: 'कॉलम में जोड़ें',
  pivotMenuAddToValues: 'मानों में जोड़ें',
  pivotMenuRemove: 'हटाएँ',
  pivotDragToRows: 'पंक्तियाँ बनाने के लिए यहाँ खींचें',
  pivotDragToColumns: 'कॉलम बनाने के लिए यहाँ खींचें',
  pivotDragToValues: 'मान बनाने के लिए यहाँ खींचें',
  pivotYearColumnHeaderName: '(वर्ष)',
  pivotQuarterColumnHeaderName: '(तिमाही)',

  // Charts configuration panel
  chartsNoCharts: 'कोई चार्ट उपलब्ध नहीं है',
  chartsChartNotSelected: 'विकल्प कॉन्फ़िगर करने के लिए चार्ट का प्रकार चुनें',
  chartsTabChart: 'चार्ट',
  chartsTabFields: 'फ़ील्ड',
  chartsTabCustomize: 'अनुकूलित करें',
  chartsCloseButton: 'चार्ट कॉन्फ़िगरेशन बंद करें',
  chartsSyncButtonLabel: 'चार्ट सिंक करें',
  chartsSearchPlaceholder: 'फ़ील्ड खोजें',
  chartsSearchLabel: 'फ़ील्ड खोजें',
  chartsSearchClear: 'खोज साफ़ करें',
  chartsNoFields: 'कोई फ़ील्ड नहीं',
  chartsFieldBlocked: 'यह फ़ील्ड किसी भी अनुभाग में नहीं जोड़ा जा सकता',
  chartsCategories: 'श्रेणियाँ',
  chartsSeries: 'शृंखला',
  chartsMenuAddToDimensions: (dimensionLabel: string) => `${dimensionLabel} में जोड़ें`,
  chartsMenuAddToValues: (valuesLabel: string) => `${valuesLabel} में जोड़ें`,
  chartsMenuMoveUp: 'ऊपर ले जाएँ',
  chartsMenuMoveDown: 'नीचे ले जाएँ',
  chartsMenuMoveToTop: 'सबसे ऊपर ले जाएँ',
  chartsMenuMoveToBottom: 'सबसे नीचे ले जाएँ',
  chartsMenuOptions: 'फ़ील्ड के विकल्प',
  chartsMenuRemove: 'हटाएँ',
  chartsDragToDimensions: (dimensionLabel: string) =>
    `कॉलम को ${dimensionLabel} के रूप में उपयोग करने के लिए यहाँ खींचें`,
  chartsDragToValues: (valuesLabel: string) =>
    `कॉलम को ${valuesLabel} के रूप में उपयोग करने के लिए यहाँ खींचें`,

  // AI Assistant panel
  aiAssistantPanelTitle: 'AI सहायक',
  aiAssistantPanelClose: 'AI सहायक बंद करें',
  aiAssistantPanelNewConversation: 'नई बातचीत',
  aiAssistantPanelConversationHistory: 'बातचीत का इतिहास',
  aiAssistantPanelEmptyConversation: 'प्रॉम्प्ट का कोई इतिहास नहीं',
  aiAssistantSuggestions: 'सुझाव',

  // Prompt field
  promptFieldLabel: 'प्रॉम्प्ट',
  promptFieldPlaceholder: 'प्रॉम्प्ट लिखें…',
  promptFieldPlaceholderWithRecording: 'प्रॉम्प्ट लिखें या रिकॉर्ड करें…',
  promptFieldPlaceholderListening: 'प्रॉम्प्ट सुना जा रहा है…',
  promptFieldSpeechRecognitionNotSupported: 'इस ब्राउज़र में वाक् पहचान समर्थित नहीं है',
  promptFieldSend: 'भेजें',
  promptFieldRecord: 'रिकॉर्ड करें',
  promptFieldStopRecording: 'रिकॉर्डिंग रोकें',

  // Prompt
  promptRerun: 'फिर से चलाएँ',
  promptProcessing: 'प्रोसेस हो रहा है…',
  promptAppliedChanges: 'लागू किए गए बदलाव',

  // Prompt changes
  promptChangeGroupDescription: (column: string) => `${column} के अनुसार समूह बनाएँ`,
  promptChangeAggregationLabel: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeAggregationDescription: (column: string, aggregation: string) =>
    `${column} का एकत्रीकरण करें (${aggregation})`,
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
      return `फ़िल्टर करें, जहाँ ${column} ${operator}: ${value}`;
    }
    return `फ़िल्टर करें, जहाँ ${column} ${operator} ${value}`;
  },
  promptChangeSortDescription: (column: string, direction: string) =>
    `${column} के अनुसार क्रम में लगाएँ (${direction})`,
  promptChangePivotEnableLabel: 'पिवट',
  promptChangePivotEnableDescription: 'पिवट सक्षम करें',
  promptChangePivotColumnsLabel: (count: number) => `कॉलम (${count})`,
  promptChangePivotColumnsDescription: (column: string, direction: string) =>
    `${column}${direction ? ` (${direction})` : ''}`,
  promptChangePivotRowsLabel: (count: number) => `पंक्तियाँ (${count})`,
  promptChangePivotValuesLabel: (count: number) => `मान (${count})`,
  promptChangePivotValuesDescription: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeChartsLabel: (dimensionsCount: number, valuesCount: number) =>
    `आयाम (${dimensionsCount}), मान (${valuesCount})`,
};

export const hiIN: Localization = getGridLocalization(hiINGrid);
