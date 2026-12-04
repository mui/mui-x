import type { CSSInterpolation, Theme } from '@mui/material/styles';
import type {} from '../themeAugmentation';
import {
  addDefaultProps,
  addStyleOverride,
  getDensityScale,
  getDensitySizing,
} from '@mui/x-internals/densityTheme';
import { labelMarkClasses } from '../ChartsLabel/labelMarkClasses';
import { legendClasses } from '../ChartsLegend/chartsLegendClasses';
import { piecewiseColorLegendClasses } from '../ChartsLegend/piecewiseColorLegendClasses';
import { chartsTooltipClasses } from '../ChartsTooltip/chartsTooltipClasses';

/** A theme whose `components` object the enhancer chain owns and can write into. */
export type DensityEnhancedTheme<T extends Theme> = T & {
  components: NonNullable<Theme['components']>;
};

type SlotOverrides = { styleOverrides?: Record<string, CSSInterpolation> };

/**
 * These components resolve theme overrides by name, but the charts theme
 * augmentation does not list them, so their keys are typed loosely here.
 */
export type ChartsDensityComponents = NonNullable<Theme['components']> & {
  MuiChartsAxisHighlightValue?: SlotOverrides;
  MuiChartsLabelMark?: SlotOverrides;
  MuiContinuousColorLegend?: SlotOverrides;
  MuiPiecewiseColorLegend?: SlotOverrides;
  MuiChartsToolbar?: SlotOverrides;
  MuiChartsLabelGradient?: { defaultProps?: { thickness?: number } };
};

const MATERIAL_DEFAULT_ICON_SIZE_PX = 16;

/**
 * Make the charts' HTML parts (legends, tooltips, toolbar, axis value labels)
 * density-aware on the scale the theme already carries. Apply after
 * `@mui/material`'s `unstable_enhanceDensity`; without it the theme has no
 * scale to read. The SVG drawing is untouched. The Pro and Premium enhancers
 * wrap this one and add what they own.
 */
export function enhanceDensity<T extends Theme>(theme: T): DensityEnhancedTheme<T> {
  const scale = getDensityScale(theme);
  const components: ChartsDensityComponents = { ...theme.components };
  addDefaultProps(components, 'MuiChartsLabelGradient', {
    thickness: scale.iconSize - scale.spacing.xxSmall,
  });
  const { spacing } = theme;
  const { touchTarget, iconSize } = getDensitySizing(theme);
  const halfStep = `calc(${spacing('xxSmall')} / 2)`;

  addStyleOverride(components, 'MuiChartsAxisHighlightValue', 'root', {
    padding: `${spacing('xxSmall')} ${spacing('xSmall')}`,
  });

  const markSize = (masterPx: number) =>
    `calc(${iconSize} - ${MATERIAL_DEFAULT_ICON_SIZE_PX - masterPx}px)`;
  addStyleOverride(components, 'MuiChartsLabelMark', 'root', {
    width: markSize(14),
    height: markSize(14),
    [`&.${labelMarkClasses.line}`]: { width: iconSize, height: `calc(${iconSize} / 2)` },
    [`&.${labelMarkClasses.square}`]: { width: markSize(13), height: markSize(13) },
    [`&.${labelMarkClasses.circle}`]: { width: markSize(15), height: markSize(15) },
  });

  const legendBox = { marginBlock: spacing('xSmall'), marginInline: spacing('xSmall') };
  addStyleOverride(components, 'MuiChartsLegend', 'root', {
    ...legendBox,
    gap: spacing('medium'),
    [`& .${legendClasses.series}`]: { gap: spacing('xSmall') },
  });
  addStyleOverride(components, 'MuiContinuousColorLegend', 'root', {
    ...legendBox,
    gap: spacing('xxSmall'),
  });
  addStyleOverride(components, 'MuiPiecewiseColorLegend', 'root', {
    ...legendBox,
    gap: spacing('xxSmall'),
    [`.${piecewiseColorLegendClasses.item}`]: { gap: spacing('xxSmall') },
    [`&.${piecewiseColorLegendClasses.horizontal}`]: {
      [`&.${piecewiseColorLegendClasses.inlineStart}, &.${piecewiseColorLegendClasses.inlineEnd}`]:
        { gap: spacing('small') },
    },
  });

  addStyleOverride(components, 'MuiChartsTooltip', 'table', {
    [`& .${chartsTooltipClasses.markContainer}`]: {
      width: `calc(${iconSize} + ${spacing('xxSmall')} + ${spacing('small')})`,
    },
    '& caption': {
      padding: `${spacing('xxSmall')} ${spacing('small')}`,
      '& span': { marginRight: spacing('small') },
    },
  });
  addStyleOverride(components, 'MuiChartsTooltip', 'row', {
    'tr:first-of-type& td': { paddingTop: spacing('xxSmall') },
    'tr:last-of-type& td': { paddingBottom: spacing('xxSmall') },
  });
  addStyleOverride(components, 'MuiChartsTooltip', 'cell', {
    [`&.${chartsTooltipClasses.cell}`]: { paddingInline: spacing('xSmall') },
    [`&.${chartsTooltipClasses.valueCell}`]: { paddingInline: spacing('small') },
    'td:first-of-type&, th:first-of-type&': { paddingLeft: spacing('small') },
    'td:last-of-type&, th:last-of-type&': { paddingRight: spacing('small') },
  });

  addStyleOverride(components, 'MuiChartsToolbar', 'root', {
    gap: halfStep,
    padding: spacing('xxSmall'),
    marginBottom: spacing('small'),
    minHeight: `calc(${touchTarget} + 2 * ${spacing('xxSmall')})`,
  });

  return { ...theme, components };
}
