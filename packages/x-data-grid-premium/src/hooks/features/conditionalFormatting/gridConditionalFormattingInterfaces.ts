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
 * A conditional formatting rule. `type` tells the kinds of rules apart.
 * Rules of an unknown `type` are ignored.
 */
export type GridConditionalFormattingRule = GridConditionalFormattingHighlightRule;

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
   * with statistic conditions, when the rows, the filtering or the pinned rows change,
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
  rules: (GridConditionalFormattingHighlightRule | null)[];
  /**
   * Whether a rule has a statistic condition, which reads every row.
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
}
