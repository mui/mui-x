import type { AxisItemIdentifier, ChartsAxisProps } from '../../../../models/axis';
import type { ComputeResult } from '../useChartCartesianAxis/computeAxisValue';

const EMPTY_ARRAY: AxisItemIdentifier[] = [];

export function getKeyboardAxisTooltip(
  keyboardIndex: AxisItemIdentifier | undefined,
  axes: ComputeResult<ChartsAxisProps>,
): AxisItemIdentifier[] {
  if (keyboardIndex === undefined) {
    return EMPTY_ARRAY;
  }
  const axis = axes.axis[keyboardIndex.axisId];
  if (!axis?.triggerTooltip || axis.data?.[keyboardIndex.dataIndex] === undefined) {
    return EMPTY_ARRAY;
  }
  return [keyboardIndex];
}
