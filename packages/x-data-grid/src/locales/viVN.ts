import type { GridLocaleText } from '../models/api/gridLocaleTextApi';
import { getGridLocalization, buildLocaleFormat } from '../utils/getGridLocalization';
import type { Localization } from '../utils/getGridLocalization';

const localeFormatNumber = buildLocaleFormat('vi-VN');

const viVNGrid: Partial<GridLocaleText> = {
  // Root
  noRowsLabel: 'Không có dữ liệu',
  noResultsOverlayLabel: 'Không tìm thấy kết quả.',
  noColumnsOverlayLabel: 'Không có cột',
  noColumnsOverlayManageColumns: 'Quản lý cột',
  emptyPivotOverlayLabel: 'Thêm trường vào hàng, cột và giá trị để tạo bảng tổng hợp',

  // Density selector toolbar button text
  toolbarDensity: 'Độ giãn',
  toolbarDensityLabel: 'Độ giãn',
  toolbarDensityCompact: 'Nhỏ gọn',
  toolbarDensityStandard: 'Tiêu chuẩn',
  toolbarDensityComfortable: 'Rộng',

  // Undo/redo toolbar button text
  toolbarUndo: 'Hoàn tác',
  toolbarRedo: 'Làm lại',

  // Columns selector toolbar button text
  toolbarColumns: 'Cột',
  toolbarColumnsLabel: 'Chọn cột',

  // Filters toolbar button text
  toolbarFilters: 'Bộ lọc',
  toolbarFiltersLabel: 'Hiển thị bộ lọc',
  toolbarFiltersTooltipHide: 'Ẩn',
  toolbarFiltersTooltipShow: 'Hiện',
  toolbarFiltersTooltipActive: (count) =>
    count > 1 ? `${count} bộ lọc hoạt động` : `${count} bộ lọc hoạt động`,

  // Quick filter toolbar field
  toolbarQuickFilterPlaceholder: 'Tìm kiếm…',
  toolbarQuickFilterLabel: 'Tìm kiếm',
  toolbarQuickFilterDeleteIconLabel: 'Xóa tìm kiếm',

  // Export selector toolbar button text
  toolbarExport: 'Xuất',
  toolbarExportLabel: 'Xuất',
  toolbarExportCSV: 'Xuất CSV',
  toolbarExportPrint: 'In',
  toolbarExportExcel: 'Xuất Excel',

  // Toolbar pivot button
  toolbarPivot: 'Bảng tổng hợp',

  // Toolbar charts button
  toolbarCharts: 'Biểu đồ',

  // Toolbar AI Assistant button
  toolbarAssistant: 'Trợ lý AI',

  // Formula bar (Premium formulas)
  formulaBarLabel: 'Thanh công thức',
  formulaBarInputLabel: 'Công thức',
  formulaBarAddressLabel: 'Ô hiện tại',

  // Computed columns (Premium)
  columnMenuAddComputedColumn: 'Thêm cột tính toán',
  columnMenuEditComputedColumn: 'Chỉnh sửa cột tính toán',
  columnMenuViewComputedColumn: 'Xem cột tính toán',
  columnMenuRemoveComputedColumn: 'Xóa cột tính toán',
  toolbarComputedColumns: 'Cột tính toán',
  computedColumnsPanelTitle: 'Cột tính toán',
  computedColumnsPanelCloseButton: 'Đóng bảng cột tính toán',
  computedColumnsPanelBackButton: 'Quay lại danh sách',
  computedColumnsPanelEmpty: 'Chưa có cột tính toán nào',
  computedColumnsPanelAddButton: 'Thêm cột tính toán',
  computedColumnsPanelItemMenuLabel: 'Thao tác với cột tính toán',
  computedColumnsPanelItemReadOnlyLabel: 'Chỉ đọc',
  computedColumnEditorNewTitle: 'Cột tính toán mới',
  computedColumnEditorEditTitle: 'Chỉnh sửa cột tính toán',
  computedColumnEditorViewTitle: 'Xem cột tính toán',
  computedColumnReadOnlyHint: 'Không thể chỉnh sửa cột tính toán này.',
  computedColumnNameLabel: 'Tên',
  computedColumnFieldLabel: 'Trường',
  computedColumnFormulaLabel: 'Công thức',
  computedColumnTypeLabel: 'Kiểu kết quả',
  computedColumnTypeNumber: 'Số',
  computedColumnTypeString: 'Văn bản',
  computedColumnTypeBoolean: 'Đúng/Sai',
  computedColumnTypeDate: 'Ngày',
  computedColumnTypeDateTime: 'Ngày và giờ',
  computedColumnFormatLabel: 'Định dạng',
  computedColumnFormatStyleDecimal: 'Số',
  computedColumnFormatStylePercent: 'Phần trăm',
  computedColumnFormatStyleCurrency: 'Tiền tệ',
  computedColumnFormatCurrencyLabel: 'Mã tiền tệ',
  computedColumnFormatDecimalsLabel: 'Số chữ số thập phân',
  computedColumnFormatGroupingLabel: 'Dấu phân cách hàng nghìn',
  computedColumnPreviewLabel: 'Xem trước',
  computedColumnPreviewRow: (rowIndex) => `Hàng ${rowIndex}`,
  computedColumnPreviewNoRows: 'Không có hàng nào để xem trước',
  computedColumnReferenceTitle: 'Chèn',
  computedColumnReferenceColumns: 'Cột',
  computedColumnReferenceFunctions: 'Hàm',
  computedColumnReferenceSearchPlaceholder: 'Tìm kiếm',
  computedColumnReferenceNoResults: 'Không có kết quả phù hợp',
  computedColumnApplyButton: 'Áp dụng',
  computedColumnAddButton: 'Thêm cột',
  computedColumnCancelButton: 'Hủy',
  computedColumnCloseButton: 'Đóng',
  computedColumnDeleteButton: 'Xóa cột',
  computedColumnHeaderLabel: 'Cột tính toán',
  computedColumnHeaderInvalidLabel: 'Cột tính toán có công thức không hợp lệ',
  computedColumnErrorNameRequired: 'Hãy nhập tên.',
  computedColumnErrorFieldRequired: 'Hãy nhập tên trường.',
  computedColumnErrorFieldInvalid:
    'Chỉ dùng chữ cái, chữ số và dấu gạch dưới, bắt đầu bằng chữ cái hoặc dấu gạch dưới.',
  computedColumnErrorFieldExists: (field) => `Đã có cột với trường "${field}".`,
  computedColumnErrorFieldA1Like: 'Tên trường này giống địa chỉ ô. Hãy chọn tên dài hơn.',
  computedColumnErrorFormulaRequired: 'Hãy nhập công thức.',
  computedColumnErrorParse: (message) => `Lỗi công thức: ${message}`,
  computedColumnErrorUnknownFunction: (name) => `Không có hàm ${name}.`,
  computedColumnErrorUnsupportedReference:
    'Cột tính toán chỉ có thể tham chiếu các cột trong cùng một hàng. Hãy dùng tên trường đơn thuần.',
  computedColumnErrorUnknownField: (field) => `Cột "${field}" không tồn tại.`,
  computedColumnErrorSelfReference: 'Cột tính toán không thể tham chiếu chính nó.',
  computedColumnErrorCycle: (path) => `Tham chiếu vòng: ${path}.`,
  computedCellErrorDivByZero:
    'Phép chia cho 0 trong hàng này. Hãy đặt phép chia trong IFERROR(…, 0) để có giá trị thay thế.',
  computedCellErrorValue: 'Một giá trị trong hàng này có kiểu không phù hợp với phép tính.',
  computedCellErrorRef: 'Cột được tham chiếu không tồn tại.',
  computedCellErrorName: 'Công thức dùng một hàm không tồn tại.',
  computedCellErrorCycle: 'Công thức phụ thuộc vào chính nó.',
  computedCellErrorGeneric: 'Không thể tính công thức cho hàng này.',

  // Columns management text
  columnsManagementSearchTitle: 'Tìm kiếm',
  columnsManagementNoColumns: 'Không có cột',
  columnsManagementShowHideAllText: 'Hiện/Ẩn Tất cả',
  columnsManagementReset: 'Đặt lại',
  columnsManagementDeleteIconLabel: 'Xóa',

  // Filter panel text
  filterPanelAddFilter: 'Thêm bộ lọc',
  filterPanelRemoveAll: 'Xóa tất cả',
  filterPanelDeleteIconLabel: 'Xóa',
  filterPanelLogicOperator: 'Toán tử logic',
  filterPanelOperator: 'Toán tử',
  filterPanelOperatorAnd: 'Và',
  filterPanelOperatorOr: 'Hoặc',
  filterPanelColumn: 'Cột',
  filterPanelInputLabel: 'Giá trị',
  filterPanelInputPlaceholder: 'Lọc giá trị',

  // Filter operators text
  filterOperatorContains: 'chứa',
  filterOperatorDoesNotContain: 'không chứa',
  filterOperatorEquals: 'bằng',
  filterOperatorDoesNotEqual: 'không bằng',
  filterOperatorStartsWith: 'bắt đầu với',
  filterOperatorEndsWith: 'kết thúc với',
  filterOperatorIs: 'là',
  filterOperatorNot: 'không phải là',
  filterOperatorAfter: 'sau',
  filterOperatorOnOrAfter: 'bằng hoặc sau',
  filterOperatorBefore: 'trước',
  filterOperatorOnOrBefore: 'bằng hoặc trước',
  filterOperatorIsEmpty: 'rỗng',
  filterOperatorIsNotEmpty: 'khác rỗng',
  filterOperatorIsAnyOf: 'là một trong',
  'filterOperator=': '=',
  'filterOperator!=': '!=',
  'filterOperator>': '>',
  'filterOperator>=': '>=',
  'filterOperator<': '<',
  'filterOperator<=': '<=',

  // Header filter operators text
  headerFilterOperatorContains: 'Chứa',
  headerFilterOperatorDoesNotContain: 'Không chứa',
  headerFilterOperatorEquals: 'Bằng',
  headerFilterOperatorDoesNotEqual: 'Không bằng',
  headerFilterOperatorStartsWith: 'Bắt đầu với',
  headerFilterOperatorEndsWith: 'Kết thúc với',
  headerFilterOperatorIs: 'Là',
  headerFilterOperatorNot: 'Không phải là',
  headerFilterOperatorAfter: 'Sau',
  headerFilterOperatorOnOrAfter: 'Bằng hoặc sau',
  headerFilterOperatorBefore: 'Trước',
  headerFilterOperatorOnOrBefore: 'Bằng hoặc trước',
  headerFilterOperatorIsEmpty: 'Rỗng',
  headerFilterOperatorIsNotEmpty: 'Khác rỗng',
  headerFilterOperatorIsAnyOf: 'Là một trong',
  'headerFilterOperator=': 'Bằng',
  'headerFilterOperator!=': 'Khác',
  'headerFilterOperator>': 'Lớn hơn',
  'headerFilterOperator>=': 'Lớn hơn hoặc bằng',
  'headerFilterOperator<': 'Nhỏ hơn',
  'headerFilterOperator<=': 'Nhỏ hơn hoặc bằng',
  headerFilterClear: 'Xóa bộ lọc',

  // Filter values text
  filterValueAny: 'bất kỳ giá trị nào',
  filterValueTrue: 'Có',
  filterValueFalse: 'Không',

  // Column menu text
  columnMenuLabel: 'Danh mục',
  columnMenuAriaLabel: (columnName: string) => `Menu của cột ${columnName}`,
  columnMenuShowColumns: 'Danh sách cột',
  columnMenuManageColumns: 'Quản lý cột',
  columnMenuFilter: 'Bộ lọc',
  columnMenuHideColumn: 'Ẩn cột',
  columnMenuUnsort: 'Bỏ sắp xếp',
  columnMenuSortAsc: 'Sắp xếp tăng dần',
  columnMenuSortDesc: 'Sắp xếp giảm dần',
  columnMenuManagePivot: 'Quản lý bảng tổng hợp',
  columnMenuManageCharts: 'Quản lý biểu đồ',

  // Column header text
  columnHeaderFiltersTooltipActive: (count) =>
    count > 1 ? `${count} bộ lọc hoạt động` : `${count} bộ lọc hoạt động`,
  columnHeaderFiltersLabel: 'Bộ lọc',
  columnHeaderSortIconLabel: 'Sắp xếp',
  columnHeaderSortIconAriaLabel: (columnName, direction) => {
    if (direction === 'asc') {
      return `Sắp xếp ${columnName} theo thứ tự tăng dần`;
    }
    if (direction === 'desc') {
      return `Sắp xếp ${columnName} theo thứ tự giảm dần`;
    }
    return `Bỏ sắp xếp ${columnName}`;
  },

  // Number format of the footer and pagination texts
  formatNumber: localeFormatNumber,

  // Rows selected footer text
  footerRowSelected: (count, formatNumber = localeFormatNumber) =>
    count > 1 ? `${formatNumber(count)} hàng đã chọn` : `${formatNumber(count)} hàng đã chọn`,

  // Total row amount footer text
  footerTotalRows: 'Tổng:',

  // Total visible row amount footer text
  footerTotalVisibleRows: (visibleCount, totalCount, formatNumber = localeFormatNumber) =>
    `${formatNumber(visibleCount)} / ${formatNumber(totalCount)}`,

  // Checkbox selection text
  checkboxSelectionHeaderName: 'Tích vào ô trống',
  checkboxSelectionSelectAllRows: 'Chọn tất cả hàng',
  checkboxSelectionUnselectAllRows: 'Bỏ chọn tất cả hàng',
  checkboxSelectionSelectRow: 'Chọn hàng',
  checkboxSelectionUnselectRow: 'Bỏ chọn hàng',

  // Boolean cell text
  booleanCellTrueLabel: 'Có',
  booleanCellFalseLabel: 'Không',

  // Cell editor text
  emptyCellLabel: 'Trống',

  // Long text cell
  longTextCellExpandLabel: 'Mở rộng',
  longTextCellCollapseLabel: 'Thu nhỏ',

  // Actions cell more text
  actionsCellMore: 'Thêm',

  // Column pinning text
  pinToLeft: 'Ghim cột bên trái',
  pinToRight: 'Ghim cột bên phải',
  unpin: 'Bỏ ghim',

  // Tree Data
  treeDataGroupingHeaderName: 'Nhóm',
  treeDataExpand: 'mở rộng',
  treeDataCollapse: 'ẩn đi',

  // Grouping columns
  groupingColumnHeaderName: 'Nhóm',
  groupColumn: (name) => `Nhóm theo ${name}`,
  unGroupColumn: (name) => `Hủy nhóm theo ${name}`,

  // Master/detail
  detailPanelToggle: 'Ẩn/hiện chi tiết',
  expandDetailPanel: 'Mở rộng',
  collapseDetailPanel: 'Thu nhỏ',

  // Pagination
  paginationRowsPerPage: 'Số hàng mỗi trang:',
  paginationDisplayedRows: ({ from, to, count, estimated, formatNumber = localeFormatNumber }) => {
    const unknownRowCount = count == null || count === -1;
    if (!estimated) {
      return `${formatNumber(from)}–${formatNumber(to)} trong ${!unknownRowCount ? formatNumber(count) : `hơn ${formatNumber(to)}`}`;
    }
    const estimatedLabel =
      estimated && estimated > to ? `khoảng ${formatNumber(estimated)}` : `hơn ${formatNumber(to)}`;
    return `${formatNumber(from)}–${formatNumber(to)} trong ${!unknownRowCount ? formatNumber(count) : estimatedLabel}`;
  },
  paginationItemAriaLabel: (type) => {
    if (type === 'first') {
      return 'Tới trang đầu tiên';
    }
    if (type === 'last') {
      return 'Tới trang cuối cùng';
    }
    if (type === 'next') {
      return 'Tới trang tiếp theo';
    }
    // if (type === 'previous') {
    return 'Về trang trước đó';
  },

  // Row reordering text
  rowReorderingHeaderName: 'Sắp xếp hàng',
  rowReorderingAnnouncementMoved: ({ position, total }) =>
    `Đã di chuyển hàng đến vị trí ${localeFormatNumber(position)} trên ${localeFormatNumber(total)}.`,
  rowReorderingAnnouncementEdge: ({ direction }) =>
    `Không thể di chuyển hàng ${direction === 'up' ? 'lên' : 'xuống'} thêm nữa.`,
  rowReorderingAnnouncementSorted: () =>
    'Không thể thay đổi thứ tự hàng khi lưới đang được sắp xếp.',
  rowReorderingAnnouncementInvalid: () => 'Không thể di chuyển hàng đến đó.',
  rowReorderingAnnouncementDisabled: () => 'Không thể thay đổi thứ tự của hàng này.',
  rowReorderingKeyboardDescription: ({ modifierKey }) =>
    `Nhấn ${modifierKey}+Mũi tên lên hoặc ${modifierKey}+Mũi tên xuống để di chuyển hàng.`,

  // Column reordering text
  columnReorderingAnnouncementMoved: ({ columnName, position, total }) =>
    `Đã di chuyển cột ${columnName} đến vị trí ${localeFormatNumber(position)} trên ${localeFormatNumber(total)}.`,
  columnReorderingAnnouncementEdge: ({ columnName, direction }) =>
    `Không thể di chuyển cột ${columnName} sang ${direction === 'left' ? 'trái' : 'phải'} thêm nữa.`,
  columnReorderingAnnouncementDisabled: ({ columnName }) =>
    `Không thể thay đổi vị trí của cột ${columnName}.`,
  columnReorderingKeyboardDescription: ({ modifierKey }) =>
    `Nhấn ${modifierKey}+Mũi tên trái hoặc ${modifierKey}+Mũi tên phải để di chuyển cột.`,

  // Aggregation
  aggregationMenuItemHeader: 'Tổng hợp',
  aggregationFunctionLabelNone: 'không có',
  aggregationFunctionLabelSum: 'Tổng',
  aggregationFunctionLabelAvg: 'Trung bình',
  aggregationFunctionLabelMin: 'Tối thiểu',
  aggregationFunctionLabelMax: 'Tối đa',
  aggregationFunctionLabelSize: 'Số lượng',

  // Pivot panel
  pivotToggleLabel: 'Bảng tổng hợp',
  pivotRows: 'Hàng',
  pivotColumns: 'Cột',
  pivotValues: 'Giá trị',
  pivotCloseButton: 'Đóng cài đặt bảng tổng hợp',
  pivotSearchButton: 'Tìm kiếm trường',
  pivotSearchControlPlaceholder: 'Tìm kiếm trường',
  pivotSearchControlLabel: 'Tìm kiếm trường',
  pivotSearchControlClear: 'Xóa tìm kiếm',
  pivotNoFields: 'Không có trường',
  pivotMenuMoveUp: 'Di chuyển lên',
  pivotMenuMoveDown: 'Di chuyển xuống',
  pivotMenuMoveToTop: 'Di chuyển lên đầu',
  pivotMenuMoveToBottom: 'Di chuyển xuống cuối',
  pivotMenuRows: 'Hàng',
  pivotMenuColumns: 'Cột',
  pivotMenuValues: 'Giá trị',
  pivotMenuOptions: 'Tùy chọn trường',
  pivotMenuAddToRows: 'Thêm vào Hàng',
  pivotMenuAddToColumns: 'Thêm vào Cột',
  pivotMenuAddToValues: 'Thêm vào Giá trị',
  pivotMenuRemove: 'Xóa',
  pivotDragToRows: 'Kéo vào đây để tạo hàng',
  pivotDragToColumns: 'Kéo vào đây để tạo cột',
  pivotDragToValues: 'Kéo vào đây để tạo giá trị',
  pivotYearColumnHeaderName: '(Năm)',
  pivotQuarterColumnHeaderName: '(Quý)',

  // Charts configuration panel
  chartsNoCharts: 'Không có biểu đồ nào',
  chartsChartNotSelected: 'Chọn loại biểu đồ để thiết lập các tùy chọn',
  chartsTabChart: 'Biểu đồ',
  chartsTabFields: 'Trường',
  chartsTabCustomize: 'Tùy chỉnh',
  chartsCloseButton: 'Đóng cấu hình biểu đồ',
  chartsSyncButtonLabel: 'Đồng bộ biểu đồ',
  chartsSearchPlaceholder: 'Tìm kiếm trường',
  chartsSearchLabel: 'Tìm kiếm trường',
  chartsSearchClear: 'Xóa tìm kiếm',
  chartsNoFields: 'Không có trường',
  chartsFieldBlocked: 'Không thể thêm trường này vào bất kỳ mục nào',
  chartsCategories: 'Danh mục',
  chartsSeries: 'Chuỗi dữ liệu',
  chartsMenuAddToDimensions: (dimensionLabel: string) => `Thêm vào ${dimensionLabel}`,
  chartsMenuAddToValues: (valuesLabel: string) => `Thêm vào ${valuesLabel}`,
  chartsMenuMoveUp: 'Di chuyển lên',
  chartsMenuMoveDown: 'Di chuyển xuống',
  chartsMenuMoveToTop: 'Di chuyển lên đầu',
  chartsMenuMoveToBottom: 'Di chuyển xuống cuối',
  chartsMenuOptions: 'Tùy chọn trường',
  chartsMenuRemove: 'Xóa',
  chartsDragToDimensions: (dimensionLabel: string) =>
    `Kéo vào đây để dùng cột làm ${dimensionLabel}`,
  chartsDragToValues: (valuesLabel: string) => `Kéo vào đây để dùng cột làm ${valuesLabel}`,

  // AI Assistant panel
  aiAssistantPanelTitle: 'Trợ lý AI',
  aiAssistantPanelClose: 'Đóng Trợ lý AI',
  aiAssistantPanelNewConversation: 'Cuộc trò chuyện mới',
  aiAssistantPanelConversationHistory: 'Lịch sử trò chuyện',
  aiAssistantPanelEmptyConversation: 'Chưa có câu lệnh nào',
  aiAssistantSuggestions: 'Gợi ý',

  // Prompt field
  promptFieldLabel: 'Câu lệnh',
  promptFieldPlaceholder: 'Nhập câu lệnh…',
  promptFieldPlaceholderWithRecording: 'Nhập hoặc ghi âm câu lệnh…',
  promptFieldPlaceholderListening: 'Đang nghe câu lệnh…',
  promptFieldSpeechRecognitionNotSupported: 'Trình duyệt này không hỗ trợ nhận dạng giọng nói',
  promptFieldSend: 'Gửi',
  promptFieldRecord: 'Ghi âm',
  promptFieldStopRecording: 'Dừng ghi âm',

  // Prompt
  promptRerun: 'Chạy lại',
  promptProcessing: 'Đang xử lý…',
  promptAppliedChanges: 'Các thay đổi đã áp dụng',

  // Prompt changes
  promptChangeGroupDescription: (column: string) => `Nhóm theo ${column}`,
  promptChangeAggregationLabel: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeAggregationDescription: (column: string, aggregation: string) =>
    `Tổng hợp ${column} (${aggregation})`,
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
      return `Lọc khi ${column} ${operator}: ${value}`;
    }
    return `Lọc khi ${column} ${operator} ${value}`;
  },
  promptChangeSortDescription: (column: string, direction: string) =>
    `Sắp xếp theo ${column} (${direction})`,
  promptChangePivotEnableLabel: 'Bảng tổng hợp',
  promptChangePivotEnableDescription: 'Bật bảng tổng hợp',
  promptChangePivotColumnsLabel: (count: number) => `Cột (${count})`,
  promptChangePivotColumnsDescription: (column: string, direction: string) =>
    `${column}${direction ? ` (${direction})` : ''}`,
  promptChangePivotRowsLabel: (count: number) => `Hàng (${count})`,
  promptChangePivotValuesLabel: (count: number) => `Giá trị (${count})`,
  promptChangePivotValuesDescription: (column: string, aggregation: string) =>
    `${column} (${aggregation})`,
  promptChangeChartsLabel: (dimensionsCount: number, valuesCount: number) =>
    `Chiều dữ liệu (${dimensionsCount}), Giá trị (${valuesCount})`,
};

export const viVN: Localization = getGridLocalization(viVNGrid);
