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
 * Applies `style` to the cells of `fields` that match `condition`.
 */
export interface GridConditionalFormattingHighlightRule {
  type: 'highlight';
  /**
   * The fields of the columns the rule applies to.
   * Omit it to apply the rule to every column, for example to style whole rows with a `formula` condition.
   */
  fields?: string[];
  condition: GridCellCondition;
  /**
   * The style of the matching cells, in the grid and in the Excel export.
   */
  style?: GridConditionalFormattingStyle;
  /**
   * Class names added to the matching cells, to style them with your own CSS.
   * Not exported to Excel: only `style` is.
   */
  className?: string;
  /**
   * If `true`, the next rules are not applied to the cells that match this rule.
   * @default false
   */
  stopIfTrue?: boolean;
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
   * rules, the formula results, the computed columns, the columns or the aggregated values change.
   */
  classNames: WeakMap<GridValidRowModel, Map<string, string[]>>;
  /**
   * The result of each `formula` condition, by row object then rule index: it does not depend
   * on the column. Dropped with `classNames`.
   */
  formulaResults: WeakMap<GridValidRowModel, Map<number, boolean>>;
  /**
   * What `classNames` was computed from.
   */
  inputs: unknown[];
}
