import type { GridValidRowModel } from '@mui/x-data-grid-pro';
import type { GridCellCondition } from '../cellCondition/gridCellConditionInterfaces';

/**
 * The style applied to the matching cells.
 * Colors are hex strings (`#rgb` or `#rrggbb`), so they also export to Excel.
 */
export interface GridConditionalFormattingStyle {
  color?: string;
  backgroundColor?: string;
  fontWeight?: 'bold';
  fontStyle?: 'italic';
  textDecoration?: 'underline' | 'line-through';
}

/**
 * Matches the `value` highest or lowest numbers of the rule, or the `value` percent of them
 * with `percent`. Ties of the last matching number also match.
 */
export interface GridConditionalFormattingRankCondition {
  type: 'rank';
  operator: 'top' | 'bottom';
  /**
   * A positive integer.
   */
  value: number;
  percent?: boolean;
}

/**
 * Compares the numbers of the rule with their average.
 */
export interface GridConditionalFormattingAverageCondition {
  type: 'average';
  operator: 'above' | 'below' | 'aboveOrEqual' | 'belowOrEqual';
}

/**
 * Matches the non-empty values found more than once (`duplicate`) or once (`unique`)
 * among the cells of the rule. Text is compared case-insensitively.
 */
export interface GridConditionalFormattingDuplicateCondition {
  type: 'duplicate';
  operator: 'duplicate' | 'unique';
}

/**
 * A condition on all the cells of the rule: the cells of its `fields`, in the filtered and
 * pinned rows, as in an Excel conditional format over the whole range.
 */
export type GridConditionalFormattingStatisticCondition =
  | GridConditionalFormattingRankCondition
  | GridConditionalFormattingAverageCondition
  | GridConditionalFormattingDuplicateCondition;

/**
 * Applies `style` to the cells of `fields` that match `condition`.
 */
export interface GridConditionalFormattingHighlightRule {
  type: 'highlight';
  /**
   * The fields of the columns the rule applies to.
   */
  fields: string[];
  condition: GridCellCondition | GridConditionalFormattingStatisticCondition;
  /**
   * The style of the matching cells, in the grid and in the Excel export.
   */
  style?: GridConditionalFormattingStyle;
  /**
   * Class names added to the matching cells, to style them with your own CSS.
   * Not exported to Excel: only `style` is.
   */
  className?: string;
}

/**
 * A point of a scale, among the numbers of the rule.
 */
export interface GridConditionalFormattingThreshold {
  type: 'min' | 'max' | 'number' | 'percent' | 'percentile';
  /**
   * The number for `number`, from 0 to 100 for `percent` (of the range from min to max) and `percentile`.
   */
  value?: number;
}

/**
 * Colors the background of the number cells of `fields` along a scale of 2 or 3 colors.
 * The scale goes over all the cells of the rule, as with statistic conditions.
 */
export interface GridConditionalFormattingColorScaleRule {
  type: 'colorScale';
  fields: string[];
  /**
   * 2 or 3 hex colors, from the lowest number to the highest.
   */
  colors: string[];
  /**
   * The number of each color, as many as `colors`.
   * @default [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }], without the middle one for 2 colors
   */
  thresholds?: GridConditionalFormattingThreshold[];
}

/**
 * Draws a bar in the number cells of `fields`, from empty for the lowest number of the rule
 * to full for the highest.
 */
export interface GridConditionalFormattingDataBarRule {
  type: 'dataBar';
  fields: string[];
  /**
   * The hex color of the bar.
   */
  color: string;
}

/**
 * Shows an icon in the number cells of `fields`, by third of the range from the lowest to the
 * highest number of the rule, as in Excel: for example a green up arrow for the top third.
 */
export interface GridConditionalFormattingIconSetRule {
  type: 'iconSet';
  fields: string[];
  iconSet: '3Arrows' | '3TrafficLights1' | '3Symbols';
  /**
   * Gives the icon of the highest numbers to the lowest ones, and the reverse.
   */
  reverse?: boolean;
  /**
   * Shows the value next to the icon.
   * @default true
   */
  showValue?: boolean;
}

/**
 * A conditional formatting rule. `type` tells the kinds of rules apart.
 * Rules of an unknown `type` are ignored.
 */
export type GridConditionalFormattingRule =
  | GridConditionalFormattingHighlightRule
  | GridConditionalFormattingColorScaleRule
  | GridConditionalFormattingDataBarRule
  | GridConditionalFormattingIconSetRule;

/**
 * The conditional formatting rules, in priority order: when several rules
 * match a cell and set the same style property, the first one wins.
 */
export type GridConditionalFormattingModel = GridConditionalFormattingRule[];

export interface GridConditionalFormattingState {
  model: GridConditionalFormattingModel;
}

export interface GridConditionalFormattingInitialState {
  model?: GridConditionalFormattingModel;
}

export interface GridConditionalFormattingApi {
  /**
   * Sets the conditional formatting rules.
   * @param {GridConditionalFormattingModel} model The new rules.
   */
  setConditionalFormatting: (model: GridConditionalFormattingModel) => void;
}

export interface GridConditionalFormattingInternalCache {
  /**
   * The class names of each cell, by row object then field. Dropped when the
   * rules, the formula results, the computed columns, the columns or the aggregated values change,
   * with rules that read all their cells, when the rows, the filtering or the pinned rows change,
   * and with `datePeriod` conditions, when the day changes.
   */
  classNames: WeakMap<GridValidRowModel, Map<string, string[]>>;
  /**
   * What `classNames` was computed from.
   */
  inputs: unknown[];
  /**
   * The rules of the model, `null` for the ones to ignore. Updated when the model changes.
   */
  rules: (GridConditionalFormattingRule | null)[];
  /**
   * Whether a rule has a statistic condition or is a scale, which reads every row.
   */
  readsAllRows: boolean;
  /**
   * Whether a rule has a `datePeriod` condition, which reads the current day.
   */
  readsDay: boolean;
  /**
   * The matcher of each rule with a statistic condition, by rule index. Dropped with `classNames`.
   */
  statisticMatchers: Map<number, (value: unknown) => boolean>;
  /**
   * The step of a cell value, by index of color scale, data bar and icon set rule. Dropped with `classNames`.
   */
  scales: Map<number, (value: unknown) => number | null>;
}
