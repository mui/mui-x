import type { DefaultizedProps } from '@mui/x-internals/types';
import type { StackOffsetType } from '../stacking';
import type {
  CartesianSeriesType,
  CommonSeriesType,
  CommonDefaultizedProps,
  StackableSeriesType,
  SeriesId,
} from './common';
import type { DatasetElementType } from './config';
import type { BarItem, BarLabelContext } from '../../BarChart';

export type BarValueType = number;

/**
 * @internal The series type shared by the bar and radialBar charts
 */
export interface CommonBarSeriesType {
  /**
   * Data associated to each bar.
   */
  data?: ReadonlyArray<BarValueType | null>;
  /**
   * The key used to retrieve data from the dataset.
   */
  dataKey?: string;
  /**
   * A function to extract and transform the value from the `dataset` item.
   * It receives the full dataset item and should return the series value.
   * Can be used as an alternative to `dataKey`.
   * @param {DatasetElementType<unknown>} item The full dataset item.
   * @returns {BarValueType | null} The transformed value.
   */
  valueGetter?: (item: DatasetElementType<unknown>) => BarValueType | null;
  /**
   * The label to display on the tooltip or the legend. It can be a string or a function.
   */
  label?: string | ((location: 'tooltip' | 'legend') => string);
  /**
   * Layout of the bars. All bar should have the same layout.
   * @default 'vertical'
   */
  layout?: 'horizontal' | 'vertical';
  /**
   * If provided, the value will be used as the minimum size of the bar in pixels.
   * This is useful to avoid bars with a size of 0.
   *
   * The property is ignored if the series value is `null`, or if the bar has no length, for example a `0` value without `baseline`.
   * It also doesn't work with stacked series.
   *
   * @default 0px
   */
  minBarSize?: number;
  /**
   * If provided, the function will be used to format the label of the bar.
   * It can be set to 'value' to display the current value.
   * @param {BarItem} item The item to format.
   * @param {BarLabelContext} context data about the bar.
   * @returns {string} The formatted label.
   */
  barLabel?: 'value' | ((item: BarItem, context: BarLabelContext) => string | null | undefined);
}

export interface BarSeriesType
  extends CommonSeriesType<'bar'>, CartesianSeriesType, StackableSeriesType, CommonBarSeriesType {
  type: 'bar';
  /**
   * The placement of the bar label. It accepts the following values:
   * - 'center': the label is centered on the bar
   * - 'outside': the label is placed after the end of the bar, from the point of the view of the origin. For a vertical positive bar, the label is above its top edge; for a horizontal negative bar, the label is placed to the left of its leftmost limit.
   * @default 'center'
   */
  barLabelPlacement?: 'center' | 'outside';
  /**
   * The value the bars start from.
   * In a stack, it is where the positive and negative parts meet: bars between 0 and the baseline are hidden, and the first bar on the other side extends to the baseline.
   * `'min'` only applies when the axis minimum is above 0, and `'max'` when the axis maximum is below 0.
   * Series of the same stack share one baseline. It is ignored unless the stack uses the `'diverging'` stack offset.
   *
   * - `'min'` bars start from the axis minimum. Useful with a log scale.
   * - `'max'` bars start from the axis maximum.
   * - `number` bars start from this value.
   *
   * @default 0
   */
  baseline?: number | 'min' | 'max';
  /**
   * Defines how stacked series handle negative values.
   * @default 'diverging'
   */
  stackOffset?: StackOffsetType;
}

/**
 * An object that allows to identify a single bar.
 * Used for item interaction
 */
export type BarItemIdentifier = {
  type: 'bar';
  seriesId: SeriesId;
  dataIndex: number;
};

export interface DefaultizedBarSeriesType extends DefaultizedProps<
  BarSeriesType,
  CommonDefaultizedProps | 'color' | 'layout' | 'minBarSize'
> {
  hidden: boolean;
}
