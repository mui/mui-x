import type { GridLocaleText } from '../models/api/gridLocaleTextApi';
import { getGridLocalization, buildLocaleFormat } from '../utils/getGridLocalization';
import type { Localization } from '../utils/getGridLocalization';

const localeFormatNumber = buildLocaleFormat('th-TH');

const thTHGrid: Partial<GridLocaleText> = {
  // Root
  noRowsLabel: 'ไม่มีข้อมูล',
  noResultsOverlayLabel: 'ไม่พบผลลัพธ์',
  noColumnsOverlayLabel: 'ไม่มีคอลัมน์',
  noColumnsOverlayManageColumns: 'จัดการคอลัมน์',
  emptyPivotOverlayLabel: 'เพิ่มฟิลด์ไปยังแถว คอลัมน์ และค่า เพื่อสร้างตาราง Pivot',

  // Density selector toolbar button text
  toolbarDensity: 'ความหนาแน่น',
  toolbarDensityLabel: 'ความหนาแน่น',
  toolbarDensityCompact: 'กะทัดรัด',
  toolbarDensityStandard: 'มาตรฐาน',
  toolbarDensityComfortable: 'สบายตา',

  // Undo/redo toolbar button text
  toolbarUndo: 'เลิกทำ',
  toolbarRedo: 'ทำซ้ำ',

  // Columns selector toolbar button text
  toolbarColumns: 'คอลัมน์',
  toolbarColumnsLabel: 'เลือกคอลัมน์',

  // Filters toolbar button text
  toolbarFilters: 'ตัวกรอง',
  toolbarFiltersLabel: 'แสดงตัวกรอง',
  toolbarFiltersTooltipHide: 'ซ่อนตัวกรอง',
  toolbarFiltersTooltipShow: 'แสดงตัวกรอง',
  toolbarFiltersTooltipActive: (count) => `ตัวกรองที่ใช้งาน ${count} รายการ`,

  // Quick filter toolbar field
  toolbarQuickFilterPlaceholder: 'ค้นหา…',
  toolbarQuickFilterLabel: 'ค้นหา',
  toolbarQuickFilterDeleteIconLabel: 'ล้าง',

  // Export selector toolbar button text
  toolbarExport: 'ส่งออก',
  toolbarExportLabel: 'ส่งออก',
  toolbarExportCSV: 'ดาวน์โหลดเป็น CSV',
  toolbarExportPrint: 'พิมพ์',
  toolbarExportExcel: 'ดาวน์โหลดเป็น Excel',

  // Toolbar pivot button
  toolbarPivot: 'Pivot',

  // Toolbar charts button
  toolbarCharts: 'แผนภูมิ',

  // Toolbar AI Assistant button
  toolbarAssistant: 'ผู้ช่วย AI',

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
  columnsManagementSearchTitle: 'ค้นหา',
  columnsManagementNoColumns: 'ไม่มีคอลัมน์',
  columnsManagementShowHideAllText: 'แสดง/ซ่อนทั้งหมด',
  columnsManagementReset: 'รีเซ็ต',
  columnsManagementDeleteIconLabel: 'ล้าง',

  // Filter panel text
  filterPanelAddFilter: 'เพิ่มตัวกรอง',
  filterPanelRemoveAll: 'ลบทั้งหมด',
  filterPanelDeleteIconLabel: 'ลบ',
  filterPanelLogicOperator: 'ตัวดำเนินการตรรกะ',
  filterPanelOperator: 'ตัวดำเนินการ',
  filterPanelOperatorAnd: 'และ',
  filterPanelOperatorOr: 'หรือ',
  filterPanelColumn: 'คอลัมน์',
  filterPanelInputLabel: 'ค่า',
  filterPanelInputPlaceholder: 'ค่าตัวกรอง',

  // Filter operators text
  filterOperatorContains: 'ประกอบด้วย',
  filterOperatorDoesNotContain: 'ไม่ประกอบด้วย',
  filterOperatorEquals: 'เท่ากับ',
  filterOperatorDoesNotEqual: 'ไม่เท่ากับ',
  filterOperatorStartsWith: 'เริ่มต้นด้วย',
  filterOperatorEndsWith: 'ลงท้ายด้วย',
  filterOperatorIs: 'คือ',
  filterOperatorNot: 'ไม่ใช่',
  filterOperatorAfter: 'หลังจาก',
  filterOperatorOnOrAfter: 'ตั้งแต่หรือหลังจาก',
  filterOperatorBefore: 'ก่อน',
  filterOperatorOnOrBefore: 'ตั้งแต่หรือก่อน',
  filterOperatorIsEmpty: 'ว่างเปล่า',
  filterOperatorIsNotEmpty: 'ไม่ว่างเปล่า',
  filterOperatorIsAnyOf: 'เป็นหนึ่งใน',
  'filterOperator=': '=',
  'filterOperator!=': '!=',
  'filterOperator>': '>',
  'filterOperator>=': '>=',
  'filterOperator<': '<',
  'filterOperator<=': '<=',

  // Header filter operators text
  headerFilterOperatorContains: 'ประกอบด้วย',
  headerFilterOperatorDoesNotContain: 'ไม่ประกอบด้วย',
  headerFilterOperatorEquals: 'เท่ากับ',
  headerFilterOperatorDoesNotEqual: 'ไม่เท่ากับ',
  headerFilterOperatorStartsWith: 'เริ่มต้นด้วย',
  headerFilterOperatorEndsWith: 'ลงท้ายด้วย',
  headerFilterOperatorIs: 'คือ',
  headerFilterOperatorNot: 'ไม่ใช่',
  headerFilterOperatorAfter: 'หลังจาก',
  headerFilterOperatorOnOrAfter: 'ตั้งแต่หรือหลังจาก',
  headerFilterOperatorBefore: 'ก่อน',
  headerFilterOperatorOnOrBefore: 'ตั้งแต่หรือก่อน',
  headerFilterOperatorIsEmpty: 'ว่างเปล่า',
  headerFilterOperatorIsNotEmpty: 'ไม่ว่างเปล่า',
  headerFilterOperatorIsAnyOf: 'เป็นหนึ่งใน',
  'headerFilterOperator=': 'เท่ากับ',
  'headerFilterOperator!=': 'ไม่เท่ากับ',
  'headerFilterOperator>': 'มากกว่า',
  'headerFilterOperator>=': 'มากกว่าหรือเท่ากับ',
  'headerFilterOperator<': 'น้อยกว่า',
  'headerFilterOperator<=': 'น้อยกว่าหรือเท่ากับ',
  headerFilterClear: 'ล้างตัวกรอง',

  // Filter values text
  filterValueAny: 'ใดๆ',
  filterValueTrue: 'จริง',
  filterValueFalse: 'เท็จ',

  // Column menu text
  columnMenuLabel: 'เมนู',
  columnMenuAriaLabel: (columnName: string) => `เมนูคอลัมน์ ${columnName}`,
  columnMenuShowColumns: 'แสดงคอลัมน์',
  columnMenuManageColumns: 'จัดการคอลัมน์',
  columnMenuFilter: 'กรอง',
  columnMenuHideColumn: 'ซ่อนคอลัมน์',
  columnMenuUnsort: 'ยกเลิกการเรียงลำดับ',
  columnMenuSortAsc: 'เรียงจากน้อยไปมาก',
  columnMenuSortDesc: 'เรียงจากมากไปน้อย',
  columnMenuManagePivot: 'จัดการ Pivot',
  columnMenuManageCharts: 'จัดการแผนภูมิ',

  // Column header text
  columnHeaderFiltersTooltipActive: (count) => `ตัวกรองที่ใช้งาน ${count} รายการ`,
  columnHeaderFiltersLabel: 'แสดงตัวกรอง',
  columnHeaderSortIconLabel: 'เรียงลำดับ',
  columnHeaderSortIconAriaLabel: (columnName, direction) => {
    if (direction === 'asc') {
      return `เรียง${columnName}จากน้อยไปมาก`;
    }
    if (direction === 'desc') {
      return `เรียง${columnName}จากมากไปน้อย`;
    }
    return `ยกเลิกการเรียง${columnName}`;
  },

  // Number format of the footer and pagination texts
  formatNumber: localeFormatNumber,

  // Rows selected footer text
  footerRowSelected: (count, formatNumber = localeFormatNumber) =>
    `เลือกแล้ว ${formatNumber(count)} แถว`,

  // Total row amount footer text
  footerTotalRows: 'จำนวนแถวทั้งหมด:',

  // Total visible row amount footer text
  footerTotalVisibleRows: (visibleCount, totalCount, formatNumber = localeFormatNumber) =>
    `${formatNumber(visibleCount)} จาก ${formatNumber(totalCount)}`,

  // Checkbox selection text
  checkboxSelectionHeaderName: 'เลือกด้วยช่องทำเครื่องหมาย',
  checkboxSelectionSelectAllRows: 'เลือกทุกแถว',
  checkboxSelectionUnselectAllRows: 'ยกเลิกเลือกทุกแถว',
  checkboxSelectionSelectRow: 'เลือกแถว',
  checkboxSelectionUnselectRow: 'ยกเลิกเลือกแถว',

  // Boolean cell text
  booleanCellTrueLabel: 'ใช่',
  booleanCellFalseLabel: 'ไม่ใช่',

  // Cell editor text
  // emptyCellLabel: 'Empty',

  // Long text cell
  longTextCellExpandLabel: 'ขยาย',
  longTextCellCollapseLabel: 'ย่อ',

  // Actions cell more text
  actionsCellMore: 'เพิ่มเติม',

  // Column pinning text
  pinToLeft: 'ปักหมุดทางซ้าย',
  pinToRight: 'ปักหมุดทางขวา',
  unpin: 'เลิกปักหมุด',

  // Tree Data
  treeDataGroupingHeaderName: 'กลุ่ม',
  treeDataExpand: 'ดูรายการย่อย',
  treeDataCollapse: 'ซ่อนรายการย่อย',

  // Grouping columns
  groupingColumnHeaderName: 'กลุ่ม',
  groupColumn: (name) => `จัดกลุ่มตาม ${name}`,
  unGroupColumn: (name) => `ยกเลิกจัดกลุ่มตาม ${name}`,

  // Master/detail
  detailPanelToggle: 'สลับแผงรายละเอียด',
  expandDetailPanel: 'ขยาย',
  collapseDetailPanel: 'ย่อ',

  // Pagination
  paginationRowsPerPage: 'แถวต่อหน้า:',
  paginationDisplayedRows: ({ from, to, count, estimated, formatNumber = localeFormatNumber }) => {
    const unknownRowCount = count == null || count === -1;
    if (!estimated) {
      return `${formatNumber(from)}–${formatNumber(to)} จาก ${!unknownRowCount ? formatNumber(count) : `มากกว่า ${formatNumber(to)}`}`;
    }
    const estimatedLabel =
      estimated > to ? `ประมาณ ${formatNumber(estimated)}` : `มากกว่า ${formatNumber(to)}`;
    return `${formatNumber(from)}–${formatNumber(to)} จาก ${!unknownRowCount ? formatNumber(count) : estimatedLabel}`;
  },
  paginationItemAriaLabel: (type) => {
    if (type === 'first') {
      return 'ไปหน้าแรก';
    }
    if (type === 'last') {
      return 'ไปหน้าสุดท้าย';
    }
    if (type === 'next') {
      return 'ไปหน้าถัดไป';
    }
    // if (type === 'previous') {
    return 'ไปหน้าก่อนหน้า';
  },

  // Row reordering text
  rowReorderingHeaderName: 'จัดเรียงแถวใหม่',
  // rowReorderingAnnouncementMoved: ({
  //   position,
  //   total
  // }) => `Row moved to position ${localeFormatNumber(position)} of ${localeFormatNumber(total)}.`,
  // rowReorderingAnnouncementEdge: ({
  //   direction
  // }) => `Can't move the row further ${direction === 'up' ? 'up' : 'down'}.`,
  // rowReorderingAnnouncementSorted: () => "Rows can't be reordered while the grid is sorted.",
  // rowReorderingAnnouncementInvalid: () => "The row can't be moved there.",
  // rowReorderingAnnouncementDisabled: () => "This row can't be reordered.",
  // rowReorderingKeyboardDescription: ({
  //   modifierKey
  // }) => `Press ${modifierKey}+Up Arrow or ${modifierKey}+Down Arrow to move the row.`,

  // Column reordering text
  // columnReorderingAnnouncementMoved: ({
  //   columnName,
  //   position,
  //   total
  // }) => `Column ${columnName} moved to position ${localeFormatNumber(position)} of ${localeFormatNumber(total)}.`,
  // columnReorderingAnnouncementEdge: ({
  //   columnName,
  //   direction
  // }) => `Can't move column ${columnName} further ${direction === 'left' ? 'left' : 'right'}.`,
  // columnReorderingAnnouncementDisabled: ({
  //   columnName
  // }) => `Column ${columnName} can't be reordered.`,
  // columnReorderingKeyboardDescription: ({
  //   modifierKey
  // }) => `Press ${modifierKey}+Left Arrow or ${modifierKey}+Right Arrow to move the column.`,

  // Aggregation
  aggregationMenuItemHeader: 'การรวมค่า',
  aggregationFunctionLabelNone: 'ไม่มี',
  aggregationFunctionLabelSum: 'ผลรวม',
  aggregationFunctionLabelAvg: 'ค่าเฉลี่ย',
  aggregationFunctionLabelMin: 'ค่าต่ำสุด',
  aggregationFunctionLabelMax: 'ค่าสูงสุด',
  aggregationFunctionLabelSize: 'จำนวน',

  // Pivot panel
  pivotToggleLabel: 'Pivot',
  pivotRows: 'แถว',
  pivotColumns: 'คอลัมน์',
  pivotValues: 'ค่า',
  pivotCloseButton: 'ปิดการตั้งค่า Pivot',
  pivotSearchButton: 'ค้นหาฟิลด์',
  pivotSearchControlPlaceholder: 'ค้นหาฟิลด์',
  pivotSearchControlLabel: 'ค้นหาฟิลด์',
  pivotSearchControlClear: 'ล้างการค้นหา',
  pivotNoFields: 'ไม่มีฟิลด์',
  pivotMenuMoveUp: 'ย้ายขึ้น',
  pivotMenuMoveDown: 'ย้ายลง',
  pivotMenuMoveToTop: 'ย้ายไปบนสุด',
  pivotMenuMoveToBottom: 'ย้ายไปล่างสุด',
  pivotMenuRows: 'แถว',
  pivotMenuColumns: 'คอลัมน์',
  pivotMenuValues: 'ค่า',
  pivotMenuOptions: 'ตัวเลือกฟิลด์',
  pivotMenuAddToRows: 'เพิ่มไปยังแถว',
  pivotMenuAddToColumns: 'เพิ่มไปยังคอลัมน์',
  pivotMenuAddToValues: 'เพิ่มไปยังค่า',
  pivotMenuRemove: 'ลบ',
  pivotDragToRows: 'ลากมาที่นี่เพื่อสร้างแถว',
  pivotDragToColumns: 'ลากมาที่นี่เพื่อสร้างคอลัมน์',
  pivotDragToValues: 'ลากมาที่นี่เพื่อสร้างค่า',
  pivotYearColumnHeaderName: '(ปี)',
  pivotQuarterColumnHeaderName: '(ไตรมาส)',

  // Charts configuration panel
  chartsNoCharts: 'ไม่มีแผนภูมิที่ใช้งานได้',
  chartsChartNotSelected: 'เลือกประเภทแผนภูมิเพื่อกำหนดค่าตัวเลือก',
  chartsTabChart: 'แผนภูมิ',
  chartsTabFields: 'ฟิลด์',
  chartsTabCustomize: 'ปรับแต่ง',
  chartsCloseButton: 'ปิดการตั้งค่าแผนภูมิ',
  chartsSyncButtonLabel: 'ซิงค์แผนภูมิ',
  chartsSearchPlaceholder: 'ค้นหาฟิลด์',
  chartsSearchLabel: 'ค้นหาฟิลด์',
  chartsSearchClear: 'ล้างการค้นหา',
  chartsNoFields: 'ไม่มีฟิลด์',
  chartsFieldBlocked: 'ไม่สามารถเพิ่มฟิลด์นี้ไปยังส่วนใดได้',
  chartsCategories: 'หมวดหมู่',
  chartsSeries: 'ชุดข้อมูล',
  chartsMenuAddToDimensions: (dimensionLabel: string) => `เพิ่มไปยัง${dimensionLabel}`,
  chartsMenuAddToValues: (valuesLabel: string) => `เพิ่มไปยัง${valuesLabel}`,
  chartsMenuMoveUp: 'ย้ายขึ้น',
  chartsMenuMoveDown: 'ย้ายลง',
  chartsMenuMoveToTop: 'ย้ายไปบนสุด',
  chartsMenuMoveToBottom: 'ย้ายไปล่างสุด',
  chartsMenuOptions: 'ตัวเลือกฟิลด์',
  chartsMenuRemove: 'ลบ',
  chartsDragToDimensions: (dimensionLabel: string) => `ลากมาที่นี่เพื่อใช้คอลัมน์เป็น${dimensionLabel}`,
  chartsDragToValues: (valuesLabel: string) => `ลากมาที่นี่เพื่อใช้คอลัมน์เป็น${valuesLabel}`,

  // AI Assistant panel
  aiAssistantPanelTitle: 'ผู้ช่วย AI',
  aiAssistantPanelClose: 'ปิดผู้ช่วย AI',
  aiAssistantPanelNewConversation: 'บทสนทนาใหม่',
  aiAssistantPanelConversationHistory: 'ประวัติบทสนทนา',
  aiAssistantPanelEmptyConversation: 'ไม่มีประวัติคำสั่ง',
  aiAssistantSuggestions: 'คำแนะนำ',

  // Prompt field
  promptFieldLabel: 'คำสั่ง',
  promptFieldPlaceholder: 'พิมพ์คำสั่ง…',
  promptFieldPlaceholderWithRecording: 'พิมพ์หรือบันทึกเสียงคำสั่ง…',
  promptFieldPlaceholderListening: 'กำลังฟังคำสั่ง…',
  promptFieldSpeechRecognitionNotSupported: 'เบราว์เซอร์นี้ไม่รองรับการรู้จำเสียง',
  promptFieldSend: 'ส่ง',
  promptFieldRecord: 'บันทึกเสียง',
  promptFieldStopRecording: 'หยุดบันทึกเสียง',

  // Prompt
  promptRerun: 'รันอีกครั้ง',
  promptProcessing: 'กำลังประมวลผล…',
  promptAppliedChanges: 'นำการเปลี่ยนแปลงไปใช้แล้ว',

  // Prompt changes
  promptChangeGroupDescription: (column: string) => `จัดกลุ่มตาม ${column}`,
  promptChangeAggregationLabel: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeAggregationDescription: (column: string, aggregation: string) =>
    `รวมค่า ${column} (${aggregation})`,
  promptChangeFilterLabel: (
    column: string,
    operator: string,
    value: string,
    operatorValue?: string,
  ) => {
    if (operatorValue === 'isAnyOf') {
      return `${column} เป็นหนึ่งใน: ${value}`;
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
      return `กรองโดยที่ ${column} เป็นหนึ่งใน: ${value}`;
    }
    return `กรองโดยที่ ${column} ${operator} ${value}`;
  },
  promptChangeSortDescription: (column: string, direction: string) =>
    `เรียงตาม ${column} (${direction})`,
  promptChangePivotEnableLabel: 'Pivot',
  promptChangePivotEnableDescription: 'เปิดใช้งาน Pivot',
  promptChangePivotColumnsLabel: (count: number) => `คอลัมน์ (${count})`,
  promptChangePivotColumnsDescription: (column: string, direction: string) =>
    `${column}${direction ? ` (${direction})` : ''}`,
  promptChangePivotRowsLabel: (count: number) => `แถว (${count})`,
  promptChangePivotValuesLabel: (count: number) => `ค่า (${count})`,
  promptChangePivotValuesDescription: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeChartsLabel: (dimensionsCount: number, valuesCount: number) =>
    `มิติ (${dimensionsCount}), ค่า (${valuesCount})`,
};

export const thTH: Localization = getGridLocalization(thTHGrid);
