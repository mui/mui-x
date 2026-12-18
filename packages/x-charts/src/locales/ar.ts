import { imageMimeTypes } from './utils/imageMimeTypes';
import type { ChartsLocaleText } from './utils/chartsLocaleTextApi';
import { getChartsLocalization } from './utils/getChartsLocalization';

export const arLocaleText: Partial<ChartsLocaleText> = {
  // Overlay
  loading: 'جارٍ تحميل البيانات…',
  noData: 'لا توجد بيانات لعرضها',

  // Toolbar
  zoomIn: 'تكبير',
  zoomOut: 'تصغير',
  toolbarExport: 'تصدير',

  // Toolbar Export Menu
  toolbarExportPrint: 'طباعة',
  toolbarExportImage: (mimeType) => `تنزيل كملف ${imageMimeTypes[mimeType] ?? mimeType}`,
  toolbarExportExcel: 'تحميل كملف إكسل',

  // Charts renderer configuration
  chartTypeBar: 'شريطي',
  chartTypeColumn: 'عمودي',
  chartTypeLine: 'خطي',
  chartTypeArea: 'مساحي',
  chartTypePie: 'دائري',
  chartPaletteLabel: 'لوحة الألوان',
  chartPaletteNameRainbowSurge: 'موجة قوس قزح',
  chartPaletteNameBlueberryTwilight: 'غسق التوت الأزرق',
  chartPaletteNameMangoFusion: 'مزيج المانجو',
  chartPaletteNameCheerfulFiesta: 'احتفال مبهج',
  chartPaletteNameStrawberrySky: 'سماء الفراولة',
  chartPaletteNameBlue: 'الأزرق',
  chartPaletteNameGreen: 'الأخضر',
  chartPaletteNamePurple: 'البنفسجي',
  chartPaletteNameRed: 'الأحمر',
  chartPaletteNameOrange: 'البرتقالي',
  chartPaletteNameYellow: 'الأصفر',
  chartPaletteNameCyan: 'السماوي',
  chartPaletteNamePink: 'الوردي',
  chartConfigurationSectionChart: 'المخطط',
  chartConfigurationSectionColumns: 'الأعمدة',
  chartConfigurationSectionBars: 'الأشرطة',
  chartConfigurationSectionAxes: 'المحاور',
  chartConfigurationGrid: 'خطوط الشبكة',
  chartConfigurationBorderRadius: 'تدوير الحواف',
  chartConfigurationCategoryGapRatio: 'نسبة التباعد بين الفئات',
  chartConfigurationBarGapRatio: 'نسبة التباعد بين السلاسل',
  chartConfigurationStacked: 'مكدّس',
  chartConfigurationShowToolbar: 'إظهار شريط الأدوات',
  chartConfigurationSkipAnimation: 'تخطي الحركة',
  chartConfigurationInnerRadius: 'نصف القطر الداخلي',
  chartConfigurationOuterRadius: 'نصف القطر الخارجي',
  chartConfigurationColors: 'الألوان',
  chartConfigurationHideLegend: 'إخفاء وسيلة الإيضاح',
  chartConfigurationShowMark: 'إظهار العلامات',
  chartConfigurationHeight: 'الارتفاع',
  chartConfigurationWidth: 'العرض',
  chartConfigurationSeriesGap: 'التباعد بين السلاسل',
  chartConfigurationTickPlacement: 'موضع علامات التدريج',
  chartConfigurationTickLabelPlacement: 'موضع تسميات التدريج',
  chartConfigurationCategoriesAxisLabel: 'تسمية محور الفئات',
  chartConfigurationSeriesAxisLabel: 'تسمية محور السلاسل',
  chartConfigurationXAxisPosition: 'موضع المحور X',
  chartConfigurationYAxisPosition: 'موضع المحور Y',
  chartConfigurationSeriesAxisReverse: 'عكس محور السلاسل',
  chartConfigurationTooltipPlacement: 'الموضع',
  chartConfigurationTooltipTrigger: 'طريقة الإظهار',
  chartConfigurationLegendPosition: 'الموضع',
  chartConfigurationLegendDirection: 'الاتجاه',
  chartConfigurationBarLabels: 'تسميات الأشرطة',
  chartConfigurationColumnLabels: 'تسميات الأعمدة',
  chartConfigurationInterpolation: 'شكل المنحنى',
  chartConfigurationSectionTooltip: 'التلميح',
  chartConfigurationSectionLegend: 'وسيلة الإيضاح',
  chartConfigurationSectionLines: 'الخطوط',
  chartConfigurationSectionAreas: 'المساحات',
  chartConfigurationSectionArcs: 'الشرائح',
  chartConfigurationPaddingAngle: 'زاوية التباعد بين الشرائح',
  chartConfigurationCornerRadius: 'تدوير الزوايا',
  chartConfigurationArcLabels: 'تسميات الشرائح',
  chartConfigurationStartAngle: 'زاوية البداية',
  chartConfigurationEndAngle: 'زاوية النهاية',
  chartConfigurationPieTooltipTrigger: 'طريقة الإظهار',
  chartConfigurationPieLegendPosition: 'الموضع',
  chartConfigurationPieLegendDirection: 'الاتجاه',

  // Common option labels
  chartConfigurationOptionNone: 'بدون',
  chartConfigurationOptionValue: 'القيمة',
  chartConfigurationOptionAuto: 'تلقائي',
  chartConfigurationOptionTop: 'أعلى',
  chartConfigurationOptionTopLeft: 'أعلى اليسار',
  chartConfigurationOptionTopRight: 'أعلى اليمين',
  chartConfigurationOptionBottom: 'أسفل',
  chartConfigurationOptionBottomLeft: 'أسفل اليسار',
  chartConfigurationOptionBottomRight: 'أسفل اليمين',
  chartConfigurationOptionLeft: 'يسار',
  chartConfigurationOptionRight: 'يمين',
  chartConfigurationOptionAxis: 'المحور',
  chartConfigurationOptionItem: 'العنصر',
  chartConfigurationOptionHorizontal: 'أفقي',
  chartConfigurationOptionVertical: 'عمودي',
  chartConfigurationOptionBoth: 'كلاهما',
  chartConfigurationOptionStart: 'البداية',
  chartConfigurationOptionMiddle: 'المنتصف',
  chartConfigurationOptionEnd: 'النهاية',
  chartConfigurationOptionExtremities: 'الطرفان',
  chartConfigurationOptionTick: 'علامة التدريج',
  chartConfigurationOptionMonotoneX: 'رتيب X',
  chartConfigurationOptionMonotoneY: 'رتيب Y',
  chartConfigurationOptionCatmullRom: 'Catmull-Rom',
  chartConfigurationOptionLinear: 'مستقيم',
  chartConfigurationOptionNatural: 'منحنى طبيعي',
  chartConfigurationOptionStep: 'متدرج',
  chartConfigurationOptionStepBefore: 'متدرج (قبل)',
  chartConfigurationOptionStepAfter: 'متدرج (بعد)',
  chartConfigurationOptionBumpX: 'Bump X',
  chartConfigurationOptionBumpY: 'Bump Y',

  // OHLC/Candlestick
  open: 'الافتتاح',
  high: 'الأعلى',
  low: 'الأدنى',
  close: 'الإغلاق',

  // Accessibility descriptions
  a11yNoValue: 'لا توجد قيمة',
  a11yConnector: '؛ ',
  zoomRangeDescription: function zoomRangeDescription({ axisDirection, start, end }) {
    const axisName = axisDirection === 'x' ? 'المحور الأفقي' : 'المحور العمودي';
    return `عرض النطاق من ${Math.round(start)}% إلى ${Math.round(end)}% من ${axisName}`;
  },
  zoomSliderStartLabel: function zoomSliderStartLabel({ axisDirection, axisLabel }) {
    const axisName = axisLabel ?? (axisDirection === 'x' ? 'المحور الأفقي' : 'المحور العمودي');
    return `بداية التكبير على ${axisName}`;
  },
  zoomSliderEndLabel: function zoomSliderEndLabel({ axisDirection, axisLabel }) {
    const axisName = axisLabel ?? (axisDirection === 'x' ? 'المحور الأفقي' : 'المحور العمودي');
    return `نهاية التكبير على ${axisName}`;
  },
  barDescription: function barDescription({
    value,
    formattedValue,
    formattedCategoryValue,
    seriesLabel,
  }) {
    return [formattedCategoryValue, seriesLabel, value === null ? this.a11yNoValue : formattedValue]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
  lineDescription: function lineDescription({ y, formattedXValue, formattedYValue, seriesLabel }) {
    return [formattedXValue, seriesLabel, y === null ? this.a11yNoValue : formattedYValue]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
  scatterDescription: function scatterDescription({
    formattedXValue,
    formattedYValue,
    seriesLabel,
  }) {
    return [seriesLabel, formattedXValue, formattedYValue].filter(Boolean).join(this.a11yConnector);
  },
  pieDescription: function pieDescription({ value, formattedValue, seriesLabel }) {
    return [seriesLabel, value === null ? this.a11yNoValue : formattedValue]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
  radarDescription: function radarDescription({
    value,
    formattedValue,
    formattedCategoryValue,
    seriesLabel,
  }) {
    return [formattedCategoryValue, seriesLabel, value === null ? this.a11yNoValue : formattedValue]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
  funnelDescription: function funnelDescription({ value, formattedValue, seriesLabel }) {
    return [seriesLabel, value === null ? this.a11yNoValue : formattedValue]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
  heatmapDescription: function heatmapDescription({
    value,
    formattedValue,
    formattedXValue,
    formattedYValue,
  }) {
    return [formattedXValue, formattedYValue, value === null ? this.a11yNoValue : formattedValue]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
  sankeyNodeDescription: function sankeyNodeDescription({ formattedValue, nodeLabel }) {
    return [nodeLabel, formattedValue].filter(Boolean).join(this.a11yConnector);
  },
  sankeyLinkDescription: function sankeyLinkDescription({
    formattedValue,
    sourceLabel,
    targetLabel,
  }) {
    return [
      sourceLabel && targetLabel
        ? `من ${sourceLabel} إلى ${targetLabel}`
        : (sourceLabel ?? targetLabel),
      formattedValue,
    ]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
  rangeBarDescription: function rangeBarDescription({
    value,
    formattedValue,
    formattedCategoryValue,
    seriesLabel,
  }) {
    return [formattedCategoryValue, seriesLabel, value === null ? this.a11yNoValue : formattedValue]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
  ohlcDescription: function ohlcDescription({
    open,
    high,
    low,
    close,
    formattedOpen,
    formattedHigh,
    formattedLow,
    formattedClose,
    formattedDate,
    seriesLabel,
  }) {
    const hasValues = open !== null && high !== null && low !== null && close !== null;
    return [
      formattedDate,
      seriesLabel,
      hasValues
        ? `الافتتاح: ${formattedOpen ?? open}، الأعلى: ${formattedHigh ?? high}، الأدنى: ${formattedLow ?? low}، الإغلاق: ${formattedClose ?? close}`
        : this.a11yNoValue,
    ]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
};

export const ar = getChartsLocalization(arLocaleText);
