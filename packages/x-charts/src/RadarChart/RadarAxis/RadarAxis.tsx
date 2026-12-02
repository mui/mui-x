import type * as React from 'react';
import PropTypes from 'prop-types';
import clsx from 'clsx';
import { useTheme } from '@mui/material/styles';
import { useRadarAxis } from './useRadarAxis';
import type { UseRadarAxisParams } from './useRadarAxis';
import { getLabelAttributes } from './RadarAxis.utils';
import { useUtilityClasses } from '../radarClasses';
import type { RadarClasses } from '../radarClasses';

export interface RadarAxisProps extends UseRadarAxisParams {
  /**
   * Defines how label align with the axis.
   * - 'horizontal': labels stay horizontal and their placement change with the axis angle.
   * - 'rotated': labels are rotated 90deg relatively to their axis.
   * @default 'horizontal'
   */
  labelOrientation?: 'horizontal' | 'rotated';
  /**
   * The labels text anchor or a function returning the text anchor for a given axis angle (in degree).
   */
  textAnchor?:
    | React.SVGProps<SVGTextElement>['textAnchor']
    | ((angle: number) => React.SVGProps<SVGTextElement>['textAnchor']);
  /**
   * The labels dominant baseline or a function returning the dominant baseline for a given axis angle (in degree).
   */
  dominantBaseline?:
    | React.SVGProps<SVGTextElement>['dominantBaseline']
    | ((angle: number) => React.SVGProps<SVGTextElement>['dominantBaseline']);
  /**
   * A CSS class name applied to the root element.
   */
  className?: string;
  /**
   * Override or extend the styles applied to the component.
   */
  classes?: Partial<Pick<RadarClasses, 'axisRoot' | 'axisLine' | 'axisLabel'>>;
}

function RadarAxis(props: RadarAxisProps) {
  const { className, labelOrientation = 'horizontal', textAnchor, dominantBaseline } = props;

  const classes = useUtilityClasses(props.classes);
  const theme = useTheme();
  const data = useRadarAxis(props);

  if (data === null) {
    return null;
  }

  const { center, angle, labels } = data;

  return (
    <g className={clsx(classes.axisRoot, className)}>
      <path
        d={`M ${center.x} ${center.y} L ${labels[labels.length - 1].x} ${labels[labels.length - 1].y}`}
        stroke={(theme.vars ?? theme).palette.text.primary}
        strokeOpacity={0.3}
        className={classes.axisLine}
      />
      {labels.map(({ x, y, formattedValue }) => (
        <text
          key={formattedValue}
          fontSize={12}
          fill={(theme.vars ?? theme).palette.text.primary}
          stroke="none"
          className={classes.axisLabel}
          {...getLabelAttributes({ labelOrientation, x, y, angle, textAnchor, dominantBaseline })}
        >
          {formattedValue}
        </text>
      ))}
    </g>
  );
}

RadarAxis.propTypes /* remove-proptypes */ = {
  // ----------------------------- Warning --------------------------------
  // | These PropTypes are generated from the TypeScript type definitions |
  // | To update them edit the TypeScript types and run "pnpm proptypes"  |
  // ----------------------------------------------------------------------
  /**
   * The absolute rotation angle of the metrics (in degree)
   * If not defined the metric angle will be used.
   */
  angle: PropTypes.number,
  /**
   * Override or extend the styles applied to the component.
   */
  classes: PropTypes.object,
  /**
   * A CSS class name applied to the root element.
   */
  className: PropTypes.string,
  /**
   * The number of divisions with label.
   * @default 1
   */
  divisions: PropTypes.number,
  /**
   * The labels dominant baseline or a function returning the dominant baseline for a given axis angle (in degree).
   */
  dominantBaseline: PropTypes.oneOfType([
    PropTypes.oneOf([
      'alphabetic',
      'auto',
      'central',
      'hanging',
      'ideographic',
      'inherit',
      'mathematical',
      'middle',
      'no-change',
      'reset-size',
      'text-after-edge',
      'text-before-edge',
      'use-script',
    ]),
    PropTypes.func,
  ]),
  /**
   * Defines how label align with the axis.
   * - 'horizontal': labels stay horizontal and their placement change with the axis angle.
   * - 'rotated': labels are rotated 90deg relatively to their axis.
   * @default 'horizontal'
   */
  labelOrientation: PropTypes.oneOf(['horizontal', 'rotated']),
  /**
   * The metric to get.
   * If `undefined`, the hook returns `null`
   */
  metric: PropTypes.string,
  /**
   * The labels text anchor or a function returning the text anchor for a given axis angle (in degree).
   */
  textAnchor: PropTypes.oneOfType([
    PropTypes.oneOf(['end', 'inherit', 'middle', 'start']),
    PropTypes.func,
  ]),
} as any;

export { RadarAxis };
