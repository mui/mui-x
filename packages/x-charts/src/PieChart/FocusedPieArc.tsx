'use client';
import clsx from 'clsx';
import { arc as d3Arc } from '@mui/x-charts-vendor/d3-shape';
import { useTheme } from '@mui/material/styles';
import PropTypes from 'prop-types';
import { snapEndAngleToFullCircle } from '../internals/snapEndAngleToFullCircle';
import { FocusRing, getFocusRingStyle } from '../internals/components/FocusRing';
import { useFocusedItem } from '../hooks/useFocusedItem';
import { usePieSeriesContext, usePieSeriesLayout } from '../hooks/usePieSeries';
import { PieArc } from './PieArc';
import type { PieArcProps } from './PieArc';
import { useUtilityClasses } from './pieClasses';
import { useItemHighlightState } from '../hooks/useItemHighlightState';
import { getModifiedArcProperties } from './dataTransform/getModifiedArcProperties';

function FocusedPieArc(
  props: Partial<
    Omit<
      PieArcProps,
      | 'startAngle'
      | 'endAngle'
      | 'seriesId'
      | 'dataIndex'
      | 'isFaded'
      | 'isHighlighted'
      | 'isFocused'
    >
  >,
) {
  const theme = useTheme();
  const focusRing = getFocusRingStyle(theme);
  const focusedItem = useFocusedItem();
  const pieSeriesLayout = usePieSeriesLayout();

  const highlightState = useItemHighlightState(focusedItem);
  const isHighlighted = highlightState === 'highlighted';
  const isFaded = highlightState === 'faded';
  const pieSeries = usePieSeriesContext();

  const classes = useUtilityClasses();
  if (focusedItem === null || focusedItem.type !== 'pie' || !pieSeries) {
    return null;
  }

  const series = pieSeries?.series[focusedItem.seriesId];
  const { center, radius } = pieSeriesLayout[focusedItem.seriesId];

  if (!series || !center || !radius) {
    return null;
  }

  const item = series.data[focusedItem.dataIndex];

  if (!item || item.hidden) {
    return null;
  }

  const { arcLabelRadius, ...arcSizes } = getModifiedArcProperties(
    series,
    pieSeriesLayout[focusedItem.seriesId],
    isHighlighted,
    isFaded,
  );

  if (focusRing) {
    const {
      cornerRadius = arcSizes.cornerRadius,
      innerRadius = arcSizes.innerRadius,
      outerRadius = arcSizes.outerRadius,
      paddingAngle = arcSizes.paddingAngle,
      color,
      skipAnimation,
      skipInteraction,
      className,
      classes: arcClasses,
      ...ringProps
    } = props;
    const slicePath = d3Arc().cornerRadius(cornerRadius)({
      padAngle: paddingAngle,
      innerRadius,
      outerRadius,
      startAngle: item.startAngle,
      endAngle: snapEndAngleToFullCircle(item.startAngle, item.endAngle, outerRadius, paddingAngle),
    })!;
    return (
      <FocusRing
        ring={focusRing}
        className={clsx(classes.focusIndicator, className)}
        data-index={focusedItem.dataIndex}
        visibility={item.startAngle === item.endAngle ? 'hidden' : undefined}
        transform={`translate(${pieSeriesLayout[series.id].center.x}, ${pieSeriesLayout[series.id].center.y})`}
        shape={<path d={slicePath} />}
        ringProps={ringProps}
      />
    );
  }

  return (
    <PieArc
      transform={`translate(${pieSeriesLayout[series.id].center.x}, ${pieSeriesLayout[series.id].center.y})`}
      startAngle={item.startAngle}
      endAngle={item.endAngle}
      color="transparent"
      pointerEvents="none"
      skipInteraction
      skipAnimation
      stroke={(theme.vars ?? theme).palette.text.primary}
      seriesId={series.id}
      className={classes.focusIndicator}
      dataIndex={focusedItem.dataIndex}
      isFaded={false}
      isHighlighted={false}
      isFocused={false}
      strokeWidth={3}
      {...arcSizes}
      {...props}
    />
  );
}

FocusedPieArc.propTypes /* remove-proptypes */ = {
  // ----------------------------- Warning --------------------------------
  // | These PropTypes are generated from the TypeScript type definitions |
  // | To update them edit the TypeScript types and run "pnpm proptypes"  |
  // ----------------------------------------------------------------------
  /**
   * Override or extend the styles applied to the component.
   */
  classes: PropTypes.object,
  /**
   * The radius applied to arc corners (similar to border radius).
   */
  cornerRadius: PropTypes.number,
  /**
   * The radius between circle center and the beginning of the arc.
   */
  innerRadius: PropTypes.number,
  /**
   * The radius between circle center and the end of the arc.
   */
  outerRadius: PropTypes.number,
  /**
   * The padding angle (deg) between two arcs.
   */
  paddingAngle: PropTypes.number,
  /**
   * If `true`, the animation is disabled.
   */
  skipAnimation: PropTypes.bool,
  /**
   * If `true`, the default event handlers are disabled.
   * Those are used, for example, to display a tooltip or highlight the arc on hover.
   */
  skipInteraction: PropTypes.bool,
} as any;

export { FocusedPieArc };
