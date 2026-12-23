import type { SeriesId } from '../../models/seriesType/common';
import type { BarLabelFunction } from './BarLabel.types';
import type { BarValueType } from '../../models/seriesType/bar';

export function getBarLabel(options: {
  barLabel: 'value' | BarLabelFunction;
  value: BarValueType | null;
  /**
   * The index of the data point in the series.
   */
  dataIndex: number;
  /**
   * The id of the series the element belongs to.
   */
  seriesId: SeriesId;
  height: number;
  width: number;
}): string | null | undefined {
  const { barLabel, value, dataIndex, seriesId, height, width } = options;

  if (barLabel === 'value') {
    // A 0 value only has a label when its bar has a length, for example when it starts from a baseline.
    if (value == null || (value === 0 && (height === 0 || width === 0))) {
      return null;
    }
    return value.toString();
  }

  return barLabel({ seriesId, dataIndex, value }, { bar: { height, width } });
}
