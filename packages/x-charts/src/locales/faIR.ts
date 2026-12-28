import { imageMimeTypes } from './utils/imageMimeTypes';
import type { ChartsLocaleText } from './utils/chartsLocaleTextApi';
import { getChartsLocalization } from './utils/getChartsLocalization';

export const faIRLocaleText: Partial<ChartsLocaleText> = {
  // Overlay
  loading: 'در حال بارگذاری داده‌ها…',
  noData: 'داده‌ای برای نمایش وجود ندارد',

  // Toolbar
  zoomIn: 'بزرگ‌نمایی',
  zoomOut: 'کوچک‌نمایی',
  toolbarExport: 'خروجی گرفتن',

  // Toolbar Export Menu
  toolbarExportPrint: 'چاپ',
  toolbarExportImage: (mimeType) => `خروجی با قالب ${imageMimeTypes[mimeType] ?? mimeType}`,
  toolbarExportExcel: 'خروجی با قالب Excel',

  // Charts renderer configuration
  chartTypeBar: 'میله‌ای',
  chartTypeColumn: 'ستونی',
  chartTypeLine: 'خطی',
  chartTypeArea: 'سطحی',
  chartTypePie: 'دایره‌ای',
  chartPaletteLabel: 'پالت رنگ',
  chartPaletteNameRainbowSurge: 'موج رنگین‌کمان',
  chartPaletteNameBlueberryTwilight: 'غروب بلوبری',
  chartPaletteNameMangoFusion: 'آمیزه‌ی انبه',
  chartPaletteNameCheerfulFiesta: 'جشن شاد',
  chartPaletteNameStrawberrySky: 'آسمان توت‌فرنگی',
  chartPaletteNameBlue: 'آبی',
  chartPaletteNameGreen: 'سبز',
  chartPaletteNamePurple: 'بنفش',
  chartPaletteNameRed: 'قرمز',
  chartPaletteNameOrange: 'نارنجی',
  chartPaletteNameYellow: 'زرد',
  chartPaletteNameCyan: 'فیروزه‌ای',
  chartPaletteNamePink: 'صورتی',
  chartConfigurationSectionChart: 'نمودار',
  chartConfigurationSectionColumns: 'ستون‌ها',
  chartConfigurationSectionBars: 'میله‌ها',
  chartConfigurationSectionAxes: 'محورها',
  chartConfigurationGrid: 'خطوط شبکه',
  chartConfigurationBorderRadius: 'گردی لبه‌ها',
  chartConfigurationCategoryGapRatio: 'نسبت فاصله‌ی دسته‌ها',
  chartConfigurationBarGapRatio: 'نسبت فاصله‌ی سری‌ها',
  chartConfigurationStacked: 'انباشته',
  chartConfigurationShowToolbar: 'نمایش نوار ابزار',
  chartConfigurationSkipAnimation: 'بدون پویانمایی',
  chartConfigurationInnerRadius: 'شعاع داخلی',
  chartConfigurationOuterRadius: 'شعاع خارجی',
  chartConfigurationColors: 'رنگ‌ها',
  chartConfigurationHideLegend: 'پنهان کردن راهنما',
  chartConfigurationShowMark: 'نمایش نشانگر',
  chartConfigurationHeight: 'ارتفاع',
  chartConfigurationWidth: 'عرض',
  chartConfigurationSeriesGap: 'فاصله‌ی سری‌ها',
  chartConfigurationTickPlacement: 'محل درجه‌ها',
  chartConfigurationTickLabelPlacement: 'محل برچسب درجه‌ها',
  chartConfigurationCategoriesAxisLabel: 'برچسب محور دسته‌ها',
  chartConfigurationSeriesAxisLabel: 'برچسب محور سری‌ها',
  chartConfigurationXAxisPosition: 'موقعیت محور X',
  chartConfigurationYAxisPosition: 'موقعیت محور Y',
  chartConfigurationSeriesAxisReverse: 'معکوس کردن محور سری‌ها',
  chartConfigurationTooltipPlacement: 'موقعیت',
  chartConfigurationTooltipTrigger: 'فعال‌ساز',
  chartConfigurationLegendPosition: 'موقعیت',
  chartConfigurationLegendDirection: 'جهت',
  chartConfigurationBarLabels: 'برچسب میله‌ها',
  chartConfigurationColumnLabels: 'برچسب ستون‌ها',
  chartConfigurationInterpolation: 'درون‌یابی',
  chartConfigurationSectionTooltip: 'راهنمای ابزار',
  chartConfigurationSectionLegend: 'راهنما',
  chartConfigurationSectionLines: 'خطوط',
  chartConfigurationSectionAreas: 'سطوح',
  chartConfigurationSectionArcs: 'کمان‌ها',
  chartConfigurationPaddingAngle: 'زاویه‌ی فاصله',
  chartConfigurationCornerRadius: 'گردی گوشه‌ها',
  chartConfigurationArcLabels: 'برچسب کمان‌ها',
  chartConfigurationStartAngle: 'زاویه‌ی شروع',
  chartConfigurationEndAngle: 'زاویه‌ی پایان',
  chartConfigurationPieTooltipTrigger: 'فعال‌ساز',
  chartConfigurationPieLegendPosition: 'موقعیت',
  chartConfigurationPieLegendDirection: 'جهت',

  // Common option labels
  chartConfigurationOptionNone: 'هیچ‌کدام',
  chartConfigurationOptionValue: 'مقدار',
  chartConfigurationOptionAuto: 'خودکار',
  chartConfigurationOptionTop: 'بالا',
  chartConfigurationOptionTopLeft: 'بالا چپ',
  chartConfigurationOptionTopRight: 'بالا راست',
  chartConfigurationOptionBottom: 'پایین',
  chartConfigurationOptionBottomLeft: 'پایین چپ',
  chartConfigurationOptionBottomRight: 'پایین راست',
  chartConfigurationOptionLeft: 'چپ',
  chartConfigurationOptionRight: 'راست',
  chartConfigurationOptionAxis: 'محور',
  chartConfigurationOptionItem: 'مورد',
  chartConfigurationOptionHorizontal: 'افقی',
  chartConfigurationOptionVertical: 'عمودی',
  chartConfigurationOptionBoth: 'هر دو',
  chartConfigurationOptionStart: 'ابتدا',
  chartConfigurationOptionMiddle: 'وسط',
  chartConfigurationOptionEnd: 'انتها',
  chartConfigurationOptionExtremities: 'دو انتها',
  chartConfigurationOptionTick: 'درجه',
  chartConfigurationOptionMonotoneX: 'یکنوای X',
  chartConfigurationOptionMonotoneY: 'یکنوای Y',
  chartConfigurationOptionCatmullRom: 'Catmull-Rom',
  chartConfigurationOptionLinear: 'خطی',
  chartConfigurationOptionNatural: 'طبیعی',
  chartConfigurationOptionStep: 'پله‌ای',
  chartConfigurationOptionStepBefore: 'پله‌ای (قبل از نقطه)',
  chartConfigurationOptionStepAfter: 'پله‌ای (بعد از نقطه)',
  chartConfigurationOptionBumpX: 'Bump X',
  chartConfigurationOptionBumpY: 'Bump Y',

  // OHLC/Candlestick
  open: 'بازگشایی',
  high: 'بیشترین',
  low: 'کمترین',
  close: 'پایانی',

  // Accessibility descriptions
  a11yNoValue: 'بدون مقدار',
  a11yConnector: '؛ ',
  zoomRangeDescription: function zoomRangeDescription({ axisDirection, start, end }) {
    const axisName = axisDirection === 'x' ? 'محور افقی' : 'محور عمودی';
    return `نمایش ${Math.round(start)}٪ تا ${Math.round(end)}٪ از ${axisName}`;
  },
  zoomSliderStartLabel: function zoomSliderStartLabel({ axisDirection, axisLabel }) {
    const axisName = axisLabel ?? (axisDirection === 'x' ? 'محور افقی' : 'محور عمودی');
    return `شروع بزرگ‌نمایی ${axisName}`;
  },
  zoomSliderEndLabel: function zoomSliderEndLabel({ axisDirection, axisLabel }) {
    const axisName = axisLabel ?? (axisDirection === 'x' ? 'محور افقی' : 'محور عمودی');
    return `پایان بزرگ‌نمایی ${axisName}`;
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
        ? `${sourceLabel} به ${targetLabel}`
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
        ? `بازگشایی: ${formattedOpen ?? open}، بیشترین: ${formattedHigh ?? high}، کمترین: ${formattedLow ?? low}، پایانی: ${formattedClose ?? close}`
        : this.a11yNoValue,
    ]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
};

export const faIR = getChartsLocalization(faIRLocaleText);
