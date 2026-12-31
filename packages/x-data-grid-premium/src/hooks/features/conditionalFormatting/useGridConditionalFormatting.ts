'use client';
import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import { warnOnce } from '@mui/x-internals/warning';
import {
  gridColumnLookupSelector,
  gridFilteredRowsLookupSelector,
  gridFilteredSortedRowIdsSelector,
  gridRowsLookupSelector,
  useGridEvent,
} from '@mui/x-data-grid-pro';
import type { GridRowId, GridValidRowModel } from '@mui/x-data-grid-pro';
import {
  gridPinnedRowsSelector,
  useGridApiMethod,
  useGridRegisterPipeProcessor,
} from '@mui/x-data-grid-pro/internals';
import type {
  GridStateInitializer,
  GridPipeProcessor,
  GridRestoreStatePreProcessingContext,
} from '@mui/x-data-grid-pro/internals';
import type { GridInitialStatePremium } from '../../../models/gridStatePremium';
import type { DataGridPremiumProcessedProps } from '../../../models/dataGridPremiumProps';
import type { GridPrivateApiPremium } from '../../../models/gridApiPremium';
import { gridFormulaLookupSelector } from '../formula/gridFormulaSelectors';
import { gridComputedColumnsRevisionSelector } from '../computedColumns/gridComputedColumnsSelectors';
import { gridAggregationLookupSelector } from '../aggregation/gridAggregationSelectors';
import type {
  GridConditionalFormattingApi,
  GridConditionalFormattingModel,
  GridConditionalFormattingHighlightRule,
  GridConditionalFormattingStatisticCondition,
} from './gridConditionalFormattingInterfaces';
import { gridConditionalFormattingSelector } from './gridConditionalFormattingSelectors';
import {
  getConditionalFormattingCellValue,
  getConditionalFormattingClassName,
  getConditionalFormattingRuleClassNames,
  getConditionalFormattingScale,
  getConditionalFormattingStatisticMatcher,
  isConditionalFormattingRow,
  isConditionalFormattingHighlightRule,
  isConditionalFormattingScaleRule,
  isConditionalFormattingStatisticCondition,
} from './gridConditionalFormattingUtils';
import type { GridConditionalFormattingScaleRule } from './gridConditionalFormattingUtils';
import { matchesGridCellCondition } from '../cellCondition/gridCellConditionUtils';

/**
 * The model can be restored from untrusted data.
 */
const toConditionalFormattingModel = (model: unknown): GridConditionalFormattingModel =>
  Array.isArray(model) ? model : [];

export const conditionalFormattingStateInitializer: GridStateInitializer<
  Pick<DataGridPremiumProcessedProps, 'conditionalFormatting' | 'initialState'>,
  GridPrivateApiPremium
> = (state, props, apiRef) => {
  apiRef.current.caches.conditionalFormatting = {
    classNames: new WeakMap(),
    inputs: [],
    rules: [],
    readsAllRows: false,
    readsDay: false,
    statisticMatchers: new Map(),
    scales: new Map(),
  };

  return {
    ...state,
    conditionalFormatting: {
      model: toConditionalFormattingModel(
        props.conditionalFormatting ?? props.initialState?.conditionalFormatting?.model,
      ),
    },
  };
};

export const useGridConditionalFormatting = (
  apiRef: RefObject<GridPrivateApiPremium>,
  props: Pick<
    DataGridPremiumProcessedProps,
    'conditionalFormatting' | 'onConditionalFormattingChange' | 'initialState'
  >,
) => {
  apiRef.current.registerControlState({
    stateId: 'conditionalFormatting',
    propModel: props.conditionalFormatting,
    propOnChange: props.onConditionalFormattingChange,
    stateSelector: gridConditionalFormattingSelector,
    changeEvent: 'conditionalFormattingChange',
  });

  const setConditionalFormatting = React.useCallback<
    GridConditionalFormattingApi['setConditionalFormatting']
  >(
    (newModel) => {
      const model = toConditionalFormattingModel(newModel);
      if (model === gridConditionalFormattingSelector(apiRef)) {
        return;
      }
      apiRef.current.setState((state) => ({
        ...state,
        conditionalFormatting: { ...state.conditionalFormatting, model },
      }));
    },
    [apiRef],
  );

  useGridApiMethod(apiRef, { setConditionalFormatting }, 'public');

  /**
   * The values of all the cells of a rule: its fields in the filtered and pinned rows.
   */
  const getRuleValues = React.useCallback(
    (fields: string[]) => {
      const pinnedRows = gridPinnedRowsSelector(apiRef);
      const ids = [
        ...(pinnedRows.top ?? []).map((entry) => entry.id),
        ...gridFilteredSortedRowIdsSelector(apiRef),
        ...(pinnedRows.bottom ?? []).map((entry) => entry.id),
      ];
      const values: unknown[] = [];
      for (const id of ids) {
        if (isConditionalFormattingRow(apiRef, id)) {
          const row = apiRef.current.getRow(id);
          for (const field of new Set(fields)) {
            values.push(getConditionalFormattingCellValue(apiRef, row, id, field));
          }
        }
      }
      return values;
    },
    [apiRef],
  );

  const getStatisticMatcher = React.useCallback(
    (rule: GridConditionalFormattingHighlightRule, index: number) => {
      const { statisticMatchers } = apiRef.current.caches.conditionalFormatting;
      let matcher = statisticMatchers.get(index);
      if (matcher === undefined) {
        matcher = getConditionalFormattingStatisticMatcher(
          rule.condition as GridConditionalFormattingStatisticCondition,
          getRuleValues(rule.fields),
        );
        statisticMatchers.set(index, matcher);
      }
      return matcher;
    },
    [apiRef, getRuleValues],
  );

  const getScale = React.useCallback(
    (rule: GridConditionalFormattingScaleRule, index: number) => {
      const { scales } = apiRef.current.caches.conditionalFormatting;
      let scale = scales.get(index);
      if (scale === undefined) {
        scale = getConditionalFormattingScale(rule, getRuleValues(rule.fields));
        scales.set(index, scale);
      }
      return scale;
    },
    [apiRef, getRuleValues],
  );

  const matchesRule = React.useCallback(
    (
      rule: GridConditionalFormattingHighlightRule,
      index: number,
      row: GridValidRowModel,
      id: GridRowId,
      field: string,
    ) => {
      const { condition } = rule;
      if (condition.type === 'formula') {
        return matchesGridCellCondition(condition, undefined, row, apiRef);
      }
      const value = getConditionalFormattingCellValue(apiRef, row, id, field);
      if (isConditionalFormattingStatisticCondition(condition)) {
        return getStatisticMatcher(rule, index)(value);
      }
      return matchesGridCellCondition(condition, value, row, apiRef);
    },
    [apiRef, getStatisticMatcher],
  );

  const addClassNames = React.useCallback<GridPipeProcessor<'cellClassName'>>(
    (classNames, { id, field }) => {
      const model = gridConditionalFormattingSelector(apiRef);
      if (model.length === 0) {
        return classNames;
      }
      if (!isConditionalFormattingRow(apiRef, id)) {
        return classNames;
      }
      const row = apiRef.current.getRow(id);

      const cache = apiRef.current.caches.conditionalFormatting;
      // Formula, computed, aggregated and `valueGetter` cells change value without a new row object.
      const formulaLookup = gridFormulaLookupSelector(apiRef);
      const computedRevision = gridComputedColumnsRevisionSelector(apiRef);
      const columnsLookup = gridColumnLookupSelector(apiRef);
      const aggregationLookup = gridAggregationLookupSelector(apiRef);
      if (cache.inputs[0] !== model) {
        cache.rules = model.map((rule) =>
          isConditionalFormattingHighlightRule(rule) || isConditionalFormattingScaleRule(rule)
            ? rule
            : null,
        );
        cache.readsAllRows = cache.rules.some(
          (rule) =>
            rule !== null &&
            (rule.type !== 'highlight' ||
              isConditionalFormattingStatisticCondition(rule.condition)),
        );
        cache.readsDay = cache.rules.some(
          (rule) => rule?.type === 'highlight' && rule.condition.type === 'datePeriod',
        );
      }
      // Statistic conditions and scales read every row: any row change can change any cell.
      const { readsAllRows } = cache;
      const newInputs = [
        model,
        formulaLookup,
        computedRevision,
        columnsLookup,
        aggregationLookup,
        readsAllRows && gridRowsLookupSelector(apiRef),
        // Not the sorted ids: sorting does not change the statistics.
        readsAllRows && gridFilteredRowsLookupSelector(apiRef),
        readsAllRows && gridPinnedRowsSelector(apiRef),
        cache.readsDay && new Date().toDateString(),
      ];
      if (newInputs.some((input, index) => input !== cache.inputs[index])) {
        cache.classNames = new WeakMap();
        cache.statisticMatchers = new Map();
        cache.scales = new Map();
        cache.inputs = newInputs;
      }

      let rowClassNames = cache.classNames.get(row);
      if (rowClassNames === undefined) {
        rowClassNames = new Map();
        cache.classNames.set(row, rowClassNames);
      }
      let cellClassNames = rowClassNames.get(field);
      if (cellClassNames === undefined) {
        cellClassNames = [];
        for (let i = 0; i < model.length; i += 1) {
          const rule = cache.rules[i];
          if (rule === null) {
            continue;
          }
          if (rule.type !== 'highlight') {
            const step = rule.fields.includes(field)
              ? getScale(rule, i)(getConditionalFormattingCellValue(apiRef, row, id, field))
              : null;
            if (step !== null) {
              const className = getConditionalFormattingClassName(apiRef.current.instanceId.id, i);
              cellClassNames.push(className, `${className}-${step}`);
            }
          } else if (rule.fields.includes(field) && matchesRule(rule, i, row, id, field)) {
            cellClassNames.push(
              getConditionalFormattingClassName(apiRef.current.instanceId.id, i),
              ...getConditionalFormattingRuleClassNames(rule.className),
            );
          }
        }
        rowClassNames.set(field, cellClassNames);
      }
      return cellClassNames.length === 0 ? classNames : [...classNames, ...cellClassNames];
    },
    [apiRef, matchesRule, getScale],
  );

  const stateExportPreProcessing = React.useCallback<GridPipeProcessor<'exportState'>>(
    (prevState, context) => {
      const model = gridConditionalFormattingSelector(apiRef);
      const shouldExportModel =
        !context.exportOnlyDirtyModels ||
        props.conditionalFormatting != null ||
        props.initialState?.conditionalFormatting?.model != null ||
        model.length > 0;
      if (!shouldExportModel) {
        return prevState;
      }
      return { ...prevState, conditionalFormatting: { model } };
    },
    [apiRef, props.conditionalFormatting, props.initialState?.conditionalFormatting?.model],
  );

  const stateRestorePreProcessing = React.useCallback<GridPipeProcessor<'restoreState'>>(
    (params, context: GridRestoreStatePreProcessingContext<GridInitialStatePremium>) => {
      const model = context.stateToRestore.conditionalFormatting?.model;
      if (model != null) {
        apiRef.current.setConditionalFormatting(model);
      }
      return params;
    },
    [apiRef],
  );

  useGridRegisterPipeProcessor(apiRef, 'cellClassName', addClassNames);
  useGridRegisterPipeProcessor(apiRef, 'exportState', stateExportPreProcessing);
  useGridRegisterPipeProcessor(apiRef, 'restoreState', stateRestorePreProcessing);

  const warnIfFormulaFeatureIsMissing = React.useCallback(() => {
    if (
      process.env.NODE_ENV !== 'production' &&
      apiRef.current.evaluateCellFormulaCondition === undefined &&
      gridConditionalFormattingSelector(apiRef).some(
        (rule) => isConditionalFormattingHighlightRule(rule) && rule.condition.type === 'formula',
      )
    ) {
      warnOnce(
        [
          'MUI X Data Grid: Conditional formatting rules with a `formula` condition need the formula feature.',
          'Pass `featureDependencies={{ formula: formulaFeature }}`, with `formulaFeature` imported from `@mui/x-data-grid-premium/formula`.',
        ].join('\n'),
      );
    }
  }, [apiRef]);

  React.useEffect(warnIfFormulaFeatureIsMissing, [warnIfFormulaFeatureIsMissing]);
  useGridEvent(apiRef, 'conditionalFormattingChange', warnIfFormulaFeatureIsMissing);

  React.useEffect(() => {
    if (props.conditionalFormatting !== undefined) {
      apiRef.current.setConditionalFormatting(props.conditionalFormatting);
    }
  }, [apiRef, props.conditionalFormatting]);
};
