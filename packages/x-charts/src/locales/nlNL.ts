import { imageMimeTypes } from './utils/imageMimeTypes';
import type { ChartsLocaleText } from './utils/chartsLocaleTextApi';
import { getChartsLocalization } from './utils/getChartsLocalization';

export const nlNLLocaleText: Partial<ChartsLocaleText> = {
  // Overlay
  loading: 'Gegevens laden…',
  noData: 'Geen gegevens om weer te geven',

  // Toolbar
  zoomIn: 'Inzoomen',
  zoomOut: 'Uitzoomen',
  toolbarExport: 'Exporteren',

  // Toolbar Export Menu
  toolbarExportPrint: 'Afdrukken',
  toolbarExportImage: (mimeType) => `Exporteren als ${imageMimeTypes[mimeType] ?? mimeType}`,
  toolbarExportExcel: 'Exporteren als Excel',

  // Charts renderer configuration
  chartTypeBar: 'Staaf',
  chartTypeColumn: 'Kolom',
  chartTypeLine: 'Lijn',
  chartTypeArea: 'Vlak',
  chartTypePie: 'Cirkel',
  chartPaletteLabel: 'Kleurenpalet',
  chartPaletteNameRainbowSurge: 'Regenbooggolf',
  chartPaletteNameBlueberryTwilight: 'Bosbessenschemering',
  chartPaletteNameMangoFusion: 'Mangofusie',
  chartPaletteNameCheerfulFiesta: 'Vrolijk feest',
  chartPaletteNameStrawberrySky: 'Aardbeienlucht',
  chartPaletteNameBlue: 'Blauw',
  chartPaletteNameGreen: 'Groen',
  chartPaletteNamePurple: 'Paars',
  chartPaletteNameRed: 'Rood',
  chartPaletteNameOrange: 'Oranje',
  chartPaletteNameYellow: 'Geel',
  chartPaletteNameCyan: 'Cyaan',
  chartPaletteNamePink: 'Roze',
  chartConfigurationSectionChart: 'Grafiek',
  chartConfigurationSectionColumns: 'Kolommen',
  chartConfigurationSectionBars: 'Staven',
  chartConfigurationSectionAxes: 'Assen',
  chartConfigurationGrid: 'Raster',
  chartConfigurationBorderRadius: 'Randradius',
  chartConfigurationCategoryGapRatio: 'Afstandsverhouding categorieën',
  chartConfigurationBarGapRatio: 'Afstandsverhouding reeksen',
  chartConfigurationStacked: 'Gestapeld',
  chartConfigurationShowToolbar: 'Werkbalk tonen',
  chartConfigurationSkipAnimation: 'Animatie overslaan',
  chartConfigurationInnerRadius: 'Binnenstraal',
  chartConfigurationOuterRadius: 'Buitenstraal',
  chartConfigurationColors: 'Kleuren',
  chartConfigurationHideLegend: 'Legenda verbergen',
  chartConfigurationShowMark: 'Markering tonen',
  chartConfigurationHeight: 'Hoogte',
  chartConfigurationWidth: 'Breedte',
  chartConfigurationSeriesGap: 'Reeksafstand',
  chartConfigurationTickPlacement: 'Plaatsing maatstreepjes',
  chartConfigurationTickLabelPlacement: 'Plaatsing maatstreepjeslabels',
  chartConfigurationCategoriesAxisLabel: 'Label categorie-as',
  chartConfigurationSeriesAxisLabel: 'Label reeksas',
  chartConfigurationXAxisPosition: 'Positie X-as',
  chartConfigurationYAxisPosition: 'Positie Y-as',
  chartConfigurationSeriesAxisReverse: 'Reeksas omkeren',
  chartConfigurationTooltipPlacement: 'Plaatsing',
  chartConfigurationTooltipTrigger: 'Activering',
  chartConfigurationLegendPosition: 'Positie',
  chartConfigurationLegendDirection: 'Richting',
  chartConfigurationBarLabels: 'Staaflabels',
  chartConfigurationColumnLabels: 'Kolomlabels',
  chartConfigurationInterpolation: 'Interpolatie',
  chartConfigurationSectionTooltip: 'Tooltip',
  chartConfigurationSectionLegend: 'Legenda',
  chartConfigurationSectionLines: 'Lijnen',
  chartConfigurationSectionAreas: 'Vlakken',
  chartConfigurationSectionArcs: 'Bogen',
  chartConfigurationPaddingAngle: 'Opvulhoek',
  chartConfigurationCornerRadius: 'Hoekradius',
  chartConfigurationArcLabels: 'Booglabels',
  chartConfigurationStartAngle: 'Starthoek',
  chartConfigurationEndAngle: 'Eindhoek',
  chartConfigurationPieTooltipTrigger: 'Activering',
  chartConfigurationPieLegendPosition: 'Positie',
  chartConfigurationPieLegendDirection: 'Richting',

  // Common option labels
  chartConfigurationOptionNone: 'Geen',
  chartConfigurationOptionValue: 'Waarde',
  chartConfigurationOptionAuto: 'Automatisch',
  chartConfigurationOptionTop: 'Boven',
  chartConfigurationOptionTopLeft: 'Linksboven',
  chartConfigurationOptionTopRight: 'Rechtsboven',
  chartConfigurationOptionBottom: 'Onder',
  chartConfigurationOptionBottomLeft: 'Linksonder',
  chartConfigurationOptionBottomRight: 'Rechtsonder',
  chartConfigurationOptionLeft: 'Links',
  chartConfigurationOptionRight: 'Rechts',
  chartConfigurationOptionAxis: 'As',
  chartConfigurationOptionItem: 'Item',
  chartConfigurationOptionHorizontal: 'Horizontaal',
  chartConfigurationOptionVertical: 'Verticaal',
  chartConfigurationOptionBoth: 'Beide',
  chartConfigurationOptionStart: 'Begin',
  chartConfigurationOptionMiddle: 'Midden',
  chartConfigurationOptionEnd: 'Einde',
  chartConfigurationOptionExtremities: 'Uiteinden',
  chartConfigurationOptionTick: 'Maatstreepje',
  chartConfigurationOptionMonotoneX: 'Monotoon X',
  chartConfigurationOptionMonotoneY: 'Monotoon Y',
  chartConfigurationOptionCatmullRom: 'Catmull-Rom',
  chartConfigurationOptionLinear: 'Lineair',
  chartConfigurationOptionNatural: 'Natuurlijk',
  chartConfigurationOptionStep: 'Stap',
  chartConfigurationOptionStepBefore: 'Stap vooraf',
  chartConfigurationOptionStepAfter: 'Stap achteraf',
  chartConfigurationOptionBumpX: 'Bump X',
  chartConfigurationOptionBumpY: 'Bump Y',

  // OHLC/Candlestick
  open: 'Open',
  high: 'Hoog',
  low: 'Laag',
  close: 'Slot',

  // Accessibility descriptions
  a11yNoValue: 'geen waarde',
  a11yConnector: '; ',
  zoomRangeDescription: function zoomRangeDescription({ axisDirection, start, end }) {
    const axisName = axisDirection === 'x' ? 'horizontale as' : 'verticale as';
    return `Toont ${Math.round(start)}% tot ${Math.round(end)}% van de ${axisName}`;
  },
  zoomSliderStartLabel: function zoomSliderStartLabel({ axisDirection, axisLabel }) {
    const axisName = axisLabel ?? (axisDirection === 'x' ? 'Horizontale as' : 'Verticale as');
    return `${axisName}: begin van zoom`;
  },
  zoomSliderEndLabel: function zoomSliderEndLabel({ axisDirection, axisLabel }) {
    const axisName = axisLabel ?? (axisDirection === 'x' ? 'Horizontale as' : 'Verticale as');
    return `${axisName}: einde van zoom`;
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
        ? `${sourceLabel} naar ${targetLabel}`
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
        ? `Open: ${formattedOpen ?? open}, Hoog: ${formattedHigh ?? high}, Laag: ${formattedLow ?? low}, Slot: ${formattedClose ?? close}`
        : this.a11yNoValue,
    ]
      .filter(Boolean)
      .join(this.a11yConnector);
  },
};

export const nlNL = getChartsLocalization(nlNLLocaleText);
