'use client';
import * as React from 'react';
import { useStore } from '../internals/store/useStore';
import {
  selectorChartPolarCenter,
  selectorChartRadiusAxis,
  selectorChartRotationAxis,
} from '../internals/plugins/featurePlugins/useChartPolarAxis';
import type { UseChartPolarAxisSignature } from '../internals/plugins/featurePlugins/useChartPolarAxis';
import {
  selectorChartsHighlightRadius,
  selectorChartsHighlightRadiusAxisItem,
  selectorChartsHighlightRadiusAxisValue,
} from '../internals/plugins/featurePlugins/useChartPolarAxis/useChartPolarInteraction.selectors';
import type { ChartsRadialAxisHighlightRadiusType } from './ChartsRadialAxisHighlight.types';
import type { ChartsRadialAxisHighlightClasses } from './chartsRadialAxisHighlightClasses';
import {
  ChartsRadialAxisHighlightCircle,
  ChartsRadialAxisHighlightPath,
} from './ChartsRadialAxisHighlightPath';
import { getRingPath } from '../internals/getRingPath';
import { isOrdinalScale } from '../internals/scaleGuards';
import { getOrdinalBandStartMapper } from '../internals/getOrdinalBandStartMapper';

function polarToSvg(cx: number, cy: number, radius: number, angle: number) {
  return [cx + radius * Math.sin(angle), cy - radius * Math.cos(angle)] as const;
}

/**
 * @ignore - internal component.
 */
export default function ChartsRadiusAxisHighlight(props: {
  type: ChartsRadialAxisHighlightRadiusType;
  /**
   * Override or extend the styles applied to the component.
   */
  classes: ChartsRadialAxisHighlightClasses;
}) {
  const { type, classes } = props;

  const store = useStore<[UseChartPolarAxisSignature]>();
  const { cx, cy } = store.use(selectorChartPolarCenter);
  const { axis: radiusAxes, axisIds: radiusAxisIds } = store.use(selectorChartRadiusAxis);
  const { axis: rotationAxes, axisIds: rotationAxisIds } = store.use(selectorChartRotationAxis);
  const highlightRadius = store.use(selectorChartsHighlightRadius);
  const highlightedItem = store.use(selectorChartsHighlightRadiusAxisItem);
  const radiusValue = store.use(selectorChartsHighlightRadiusAxisValue);
  const radiusAxisId = highlightedItem?.axisId ?? radiusAxisIds[0];

  if (type === 'none' || radiusAxisId === undefined || highlightRadius === null) {
    return null;
  }

  const radiusAxis = radiusAxes[radiusAxisId];
  const radiusScale = radiusAxis.scale;
  const innerRadius = radiusScale.range()[0];
  const outerRadius = radiusScale.range()[1];

  if (highlightRadius < innerRadius || highlightRadius > outerRadius) {
    return null;
  }

  const rotationAxisId = rotationAxisIds[0];
  const rotationAxis = rotationAxisId !== undefined ? rotationAxes[rotationAxisId] : undefined;

  const startAngle = rotationAxis?.scale.range()[0] ?? 0;
  const endAngle = rotationAxis?.scale.range()[1] ?? 2 * Math.PI;
  const isFullCircle = rotationAxis?.isFullCircle ?? Math.abs(endAngle - startAngle) >= 2 * Math.PI;

  if (type === 'line') {
    if (isFullCircle) {
      return (
        <ChartsRadialAxisHighlightCircle
          cx={cx}
          cy={cy}
          r={highlightRadius}
          className={classes.root}
          ownerState={{ axisHighlight: 'line' }}
        />
      );
    }

    const [startX, startY] = polarToSvg(cx, cy, highlightRadius, startAngle);
    const [endX, endY] = polarToSvg(cx, cy, highlightRadius, endAngle);
    const isLargeArc = Math.abs(endAngle - startAngle) >= Math.PI;
    const isDirectArc = endAngle > startAngle;

    return (
      <ChartsRadialAxisHighlightPath
        d={`M ${startX} ${startY} A ${highlightRadius} ${highlightRadius} 0 ${isLargeArc ? 1 : 0} ${isDirectArc ? 1 : 0} ${endX} ${endY}`}
        className={classes.root}
        ownerState={{ axisHighlight: 'line' }}
      />
    );
  }

  if (!isOrdinalScale(radiusAxis.scale) || radiusValue === null) {
    return null;
  }
  const radius = getOrdinalBandStartMapper(
    radiusAxis.scale,
    radiusAxis.data ?? [],
  )(highlightedItem?.dataIndex ?? -1);
  if (radius === undefined) {
    return null;
  }
  const step = radiusAxis.scale.step();
  const bandwidth = radiusAxis.scale.bandwidth();

  const bandInnerRadius = radius - (step - bandwidth) / 2;
  const bandOuterRadius = bandInnerRadius + step;

  return (
    <ChartsRadialAxisHighlightPath
      d={getRingPath(
        { x: cx, y: cy },
        bandInnerRadius,
        bandOuterRadius,
        isFullCircle ? undefined : { start: startAngle, end: endAngle },
      )}
      className={classes.root}
      ownerState={{ axisHighlight: 'band' }}
    />
  );
}
