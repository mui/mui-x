'use client';
import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import { warnOnce } from '@mui/x-internals/warning';
import {
  gridColumnLookupSelector,
  gridRowsLookupSelector,
  useGridEvent,
} from '@mui/x-data-grid-pro';
import type { GridRowId, GridValidRowModel } from '@mui/x-data-grid-pro';
import { useGridApiMethod, useGridRegisterPipeProcessor } from '@mui/x-data-grid-pro/internals';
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
} from './gridConditionalFormattingInterfaces';
import { gridConditionalFormattingSelector } from './gridConditionalFormattingSelectors';
import {
  getConditionalFormattingCellValue,
  getConditionalFormattingClassName,
  getConditionalFormattingRuleClassNames,
  isConditionalFormattingRow,
  isConditionalFormattingHighlightRule,
} from './gridConditionalFormattingUtils';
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
  apiRef.current.caches.conditionalFormatting = { classNames: new WeakMap(), inputs: [] };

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

  const matchesRule = React.useCallback(
    (
      rule: GridConditionalFormattingHighlightRule,
      row: GridValidRowModel,
      id: GridRowId,
      field: string,
    ) => {
      const { condition } = rule;
      const value =
        condition.type === 'formula'
          ? undefined
          : getConditionalFormattingCellValue(apiRef, row, id, field);
      const columnType = gridColumnLookupSelector(apiRef)[field]?.type;
      return matchesGridCellCondition(condition, value, columnType, row, apiRef);
    },
    [apiRef],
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
      // A `valueGetter` can read the other rows.
      const rowsLookup = gridRowsLookupSelector(apiRef);
      const { inputs } = cache;
      if (
        inputs[0] !== model ||
        inputs[1] !== formulaLookup ||
        inputs[2] !== computedRevision ||
        inputs[3] !== columnsLookup ||
        inputs[4] !== aggregationLookup ||
        inputs[5] !== rowsLookup
      ) {
        cache.classNames = new WeakMap();
        cache.inputs = [
          model,
          formulaLookup,
          computedRevision,
          columnsLookup,
          aggregationLookup,
          rowsLookup,
        ];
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
          const rule = model[i];
          if (
            isConditionalFormattingHighlightRule(rule) &&
            rule.fields.includes(field) &&
            matchesRule(rule, row, id, field)
          ) {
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
    [apiRef, matchesRule],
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
