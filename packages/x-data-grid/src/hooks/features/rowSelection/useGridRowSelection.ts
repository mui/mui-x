'use client';
import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import useEventCallback from '@mui/utils/useEventCallback';
import type { GridEventListener } from '../../../models/events';
import type { DataGridProcessedProps } from '../../../models/props/DataGridProps';
import type { GridPrivateApiCommunity } from '../../../models/api/gridApiCommunity';
import type {
  GridRowSelectionApi,
  GridRowMultiSelectionApi,
} from '../../../models/api/gridRowSelectionApi';
import type { GridGroupNode, GridRowId } from '../../../models/gridRows';
import { GridSignature } from '../../../constants/signature';
import { useGridEvent } from '../../utils/useGridEvent';
import { useGridApiMethod } from '../../utils/useGridApiMethod';
import { useGridLogger } from '../../utils/useGridLogger';
import { useGridSelector } from '../../utils/useGridSelector';
import {
  gridDataRowIdsSelector,
  gridRowsLookupSelector,
  gridRowMaximumTreeDepthSelector,
  gridRowNodeSelector,
  gridRowTreeSelector,
  gridPinnedRowsSelector,
} from '../rows/gridRowsSelector';
import { GRID_ROOT_GROUP_ID } from '../rows/gridRowsUtils';
import {
  gridRowSelectionManagerSelector,
  gridRowSelectionStateSelector,
  gridRowSelectionCountSelector,
  gridRowSelectionIdsSelector,
} from './gridRowSelectionSelector';
import { gridFocusCellSelector } from '../focus/gridFocusStateSelector';
import {
  gridExpandedSortedRowIdsSelector,
  gridFilteredRowsLookupSelector,
  gridFilterModelSelector,
  gridQuickFilterValuesSelector,
} from '../filter/gridFilterSelector';
import { GRID_CHECKBOX_SELECTION_COL_DEF, GRID_ACTIONS_COLUMN_TYPE } from '../../../colDef';
import { GridCellModes, GridRowModes } from '../../../models/gridEditRowModel';
import {
  isClearSelectionShortcut,
  isKeyboardEvent,
  isNavigationKey,
  isSelectAllShortcut,
} from '../../../utils/keyboardUtils';
import { getVisibleRows } from '../../utils/useGridVisibleRows';
import type { GridStateInitializer } from '../../utils/useGridInitializeState';
import { GRID_DETAIL_PANEL_TOGGLE_FIELD } from '../../../internals/constants';
import { gridClasses } from '../../../constants/gridClasses';
import {
  isEventForCellContent,
  isEventTargetCellContent,
  isSyntheticEvent,
} from '../../../utils/domUtils';
import {
  areRowSelectionModelsEqual,
  isMultipleRowSelectionEnabled,
  findRowsToSelect,
  findRowsToDeselect,
} from './utils';
import { runIf } from '../../../utils/utils';
import type { GridRowSelectionModel } from '../../../models/gridRowSelectionModel';
import { createRowSelectionManager } from '../../../models/gridRowSelectionManager';
import { gridPaginatedVisibleSortedGridRowIdsSelector } from '../pagination';
import {
  gridRowSelectionRetentionSelector,
  gridRowSelectionTreeSelector,
} from './gridRowSelectionRetention';
import type { GridRowSelectionPrivateApi } from './gridRowSelectionRetention';

const emptyModel = { type: 'include', ids: new Set<GridRowId>() } as const;

/**
 * Range of rows extended with Shift + navigation keys.
 * The rows between `anchorId` and `focusId` have the `isSelected` state,
 * the other rows have the state they had in `baseModel` when the range was created.
 */
interface KeyboardRowRange {
  anchorId: GridRowId;
  /**
   * The row focused after the last range update.
   * The range is restarted if the navigation starts from another row.
   */
  focusId: GridRowId;
  /**
   * The indexes of `anchorId` and `focusId` in the visible rows when the range was updated.
   * The range is restarted if one of them changed, for example, after a row was moved, sorted, or filtered,
   * because the rows between them are not the ones the user went over.
   */
  anchorIndex: number;
  focusIndex: number;
  isSelected: boolean;
  /**
   * `null` if the state was not up to date yet when the range was created (for example, with a controlled model).
   * The first range update then uses the current state.
   */
  baseModel: GridRowSelectionModel | null;
  /**
   * The model set by the last selection update of the range.
   * The range is restarted if the selection has been changed by something else in the meantime.
   * `null` if it is not known yet, then only the selection state of the anchor row is checked.
   */
  appliedModel: GridRowSelectionModel | null;
}

export const rowSelectionStateInitializer: GridStateInitializer<
  Pick<DataGridProcessedProps, 'rowSelectionModel' | 'rowSelection'>
> = (state, props) => ({
  ...state,
  rowSelection: props.rowSelection ? (props.rowSelectionModel ?? emptyModel) : emptyModel,
  rowSelectionRetention: new Map(),
});

/**
 * @requires useGridRows (state, method) - can be after
 * @requires useGridParamsApi (method) - can be after
 * @requires useGridFocus (state) - can be after
 * @requires useGridKeyboardNavigation (`cellKeyDown` event must first be consumed by it)
 */
export const useGridRowSelection = (
  apiRef: RefObject<GridPrivateApiCommunity>,
  props: Pick<
    DataGridProcessedProps,
    | 'checkboxSelection'
    | 'rowSelectionModel'
    | 'onRowSelectionModelChange'
    | 'disableMultipleRowSelection'
    | 'disableRowSelectionOnClick'
    | 'disableRowSelectionExcludeModel'
    | 'isRowSelectable'
    | 'checkboxSelectionVisibleOnly'
    | 'pagination'
    | 'paginationMode'
    | 'filterMode'
    | 'classes'
    | 'keepNonExistentRowsSelected'
    | 'rowSelection'
    | 'rowSelectionPropagation'
    | 'dataSource'
    | 'signature'
  >,
): void => {
  const logger = useGridLogger(apiRef, 'useGridSelection');

  const treeDepth = useGridSelector(apiRef, gridRowMaximumTreeDepthSelector);
  const retainedRows = useGridSelector(apiRef, gridRowSelectionRetentionSelector);
  const isNestedData = treeDepth > 1 || retainedRows.size > 0;

  const applyAutoSelection =
    props.signature !== GridSignature.DataGrid &&
    (props.rowSelectionPropagation?.parents || props.rowSelectionPropagation?.descendants) &&
    isNestedData;

  const propRowSelectionModel = React.useMemo(() => {
    return props.rowSelectionModel;
  }, [props.rowSelectionModel]);

  const lastRowToggled = React.useRef<GridRowId | null>(null);
  const keyboardRange = React.useRef<KeyboardRowRange | null>(null);

  apiRef.current.registerControlState({
    stateId: 'rowSelection',
    propModel: propRowSelectionModel,
    propOnChange: props.onRowSelectionModelChange,
    stateSelector: gridRowSelectionStateSelector,
    changeEvent: 'rowSelectionChange',
  });

  const {
    checkboxSelection,
    disableRowSelectionOnClick,
    isRowSelectable: propIsRowSelectable,
  } = props;

  const canHaveMultipleSelection = isMultipleRowSelectionEnabled(props);

  const expandMouseRowRangeSelection = React.useCallback(
    (id: GridRowId) => {
      let endId = id;
      const startId = lastRowToggled.current ?? id;
      const isSelected = apiRef.current.isRowSelected(id);
      if (isSelected) {
        const visibleRowIds = gridExpandedSortedRowIdsSelector(apiRef);
        const startIndex = visibleRowIds.findIndex((rowId) => rowId === startId);
        const endIndex = visibleRowIds.findIndex((rowId) => rowId === endId);
        if (startIndex === endIndex) {
          return;
        }
        if (startIndex > endIndex) {
          endId = visibleRowIds[endIndex + 1];
        } else {
          endId = visibleRowIds[endIndex - 1];
        }
      }

      lastRowToggled.current = id;

      const baseModel = gridRowSelectionStateSelector(apiRef);
      apiRef.current.selectRowRange({ startId, endId }, !isSelected);
      // With a controlled model, the state is only updated once the prop is, so it can still be the previous model
      const appliedModel = gridRowSelectionStateSelector(apiRef);

      // Shift + navigation keys keep extending the same range
      const { rowIdToIndexMap } = getVisibleRows(apiRef);
      const anchorIndex = rowIdToIndexMap.get(startId);
      const focusIndex = rowIdToIndexMap.get(id);
      keyboardRange.current =
        isSelected || anchorIndex === undefined || focusIndex === undefined
          ? null
          : {
              anchorId: startId,
              focusId: id,
              anchorIndex,
              focusIndex,
              isSelected: true,
              baseModel,
              appliedModel: appliedModel === baseModel ? null : appliedModel,
            };
    },
    [apiRef],
  );

  const getRowsToBeSelected = useEventCallback(() => {
    const rowsToBeSelected =
      props.pagination && props.checkboxSelectionVisibleOnly && props.paginationMode === 'client'
        ? gridPaginatedVisibleSortedGridRowIdsSelector(apiRef)
        : gridExpandedSortedRowIdsSelector(apiRef);
    return rowsToBeSelected;
  });

  /*
   * API METHODS
   */
  const clearRowSelectionRetention = React.useCallback(() => {
    if (gridRowSelectionRetentionSelector(apiRef).size > 0) {
      apiRef.current.setState((state) => ({ ...state, rowSelectionRetention: new Map() }));
    }
  }, [apiRef]);

  const retainRowSelection = React.useCallback<GridRowSelectionPrivateApi['retainRowSelection']>(
    (parentId) => {
      if (!props.dataSource || !props.rowSelection || !props.keepNonExistentRowsSelected) {
        return;
      }
      // A throttled setRows([]) can leave the previous query's tree visible until the next update.
      const pending = apiRef.current.caches.rows.updates;
      if (pending.type === 'full' && pending.rows.length === 0) {
        return;
      }
      const tree = gridRowTreeSelector(apiRef);
      const parent = tree[parentId];
      if (parent?.type !== 'group' || parent.children.length === 0) {
        return;
      }
      // Keep unselected descendants too: selection can change while the group is collapsed,
      // and propagation needs all known selectable descendants.
      const retained = new Map(gridRowSelectionRetentionSelector(apiRef));
      const visit = (id: GridRowId) => {
        const node = tree[id];
        if (!node || (node.type !== 'group' && node.type !== 'leaf') || node.parent == null) {
          return;
        }
        retained.set(id, {
          parent: node.parent,
          type: node.type,
          isSelectable: apiRef.current.isRowSelectable(id),
        });
        if (node.type === 'group') {
          node.children.forEach(visit);
        }
      };
      parent.children.forEach(visit);
      apiRef.current.setState((state) => ({ ...state, rowSelectionRetention: retained }));
    },
    [apiRef, props.dataSource, props.rowSelection, props.keepNonExistentRowsSelected],
  );

  const reconcileRowSelectionRetention = React.useCallback<
    GridRowSelectionPrivateApi['reconcileRowSelectionRetention']
  >(
    (parentId, childIds, isComplete = true) => {
      const retained = gridRowSelectionRetentionSelector(apiRef);
      if (retained.size === 0) {
        return;
      }
      const tree = gridRowSelectionTreeSelector(apiRef);
      const getBranchId = (id: GridRowId) => {
        let childId = id;
        let ancestor = tree[id]?.parent;
        while (ancestor != null && ancestor !== parentId) {
          childId = ancestor;
          ancestor = tree[ancestor]?.parent;
        }
        return ancestor === parentId ? childId : undefined;
      };
      const selectedBranches = new Set<GridRowId>();
      if (!isComplete) {
        const model = gridRowSelectionStateSelector(apiRef);
        retained.forEach((row, id) => {
          // An exclude model implicitly selects even IDs not in the model. A root
          // seen while paging, without any known descendants, has no links to keep.
          if (model.ids.has(id) || (model.type === 'exclude' && row.parent !== parentId)) {
            const branch = getBranchId(id);
            if (branch !== undefined) {
              selectedBranches.add(branch);
            }
          }
        });
      }
      const next = new Map(retained);
      retained.forEach((_, id) => {
        const branch = getBranchId(id);
        if (branch !== undefined && !childIds.has(branch) && !selectedBranches.has(branch)) {
          next.delete(id);
        }
      });
      if (next.size !== retained.size) {
        apiRef.current.setState((state) => ({ ...state, rowSelectionRetention: next }));
      }
    },
    [apiRef],
  );

  useGridApiMethod(
    apiRef,
    { retainRowSelection, reconcileRowSelectionRetention, clearRowSelectionRetention },
    'private',
  );

  const setRowSelectionModel = React.useCallback<GridRowSelectionApi['setRowSelectionModel']>(
    (model, reason) => {
      if (
        props.signature === GridSignature.DataGrid &&
        !canHaveMultipleSelection &&
        (model.type !== 'include' || model.ids.size > 1)
      ) {
        throw new Error(
          `MUI X: \`rowSelectionModel\` can only contain 1 item in DataGrid.
You need to upgrade to DataGridPro or DataGridPremium component to unlock multiple selection.`,
        );
      }
      const currentModel = gridRowSelectionStateSelector(apiRef);
      if (currentModel !== model) {
        logger.debug(`Setting selection model`);

        // clear the reference to the last selected row if that row is not in the model anymore
        if (lastRowToggled.current !== null) {
          const isInModel = model.ids.has(lastRowToggled.current);
          if ((model.type === 'include' && !isInModel) || (model.type === 'exclude' && isInModel)) {
            lastRowToggled.current = null;
          }
        }

        apiRef.current.setState(
          (state) => ({
            ...state,
            rowSelection: props.rowSelection ? model : emptyModel,
          }),
          reason,
        );
      }
    },
    [apiRef, logger, props.rowSelection, props.signature, canHaveMultipleSelection],
  );

  const isRowSelected = React.useCallback<GridRowSelectionApi['isRowSelected']>(
    (id) => {
      const selectionManager = gridRowSelectionManagerSelector(apiRef);
      return selectionManager.has(id);
    },
    [apiRef],
  );

  const isRowSelectable = React.useCallback<GridRowSelectionApi['isRowSelectable']>(
    (id) => {
      if (props.rowSelection === false) {
        return false;
      }

      const rowNode = gridRowNodeSelector(apiRef, id);
      if (
        rowNode?.type === 'footer' ||
        rowNode?.type === 'pinnedRow' ||
        rowNode?.type === 'skeletonRow'
      ) {
        return false;
      }

      // If `keepNonExistentRowsSelected` is true, we might run in a case where row selectability is checked for a row that does not exist.
      // For unloaded descendants, use their last known selectability until they are fetched again.
      if (props.keepNonExistentRowsSelected && !apiRef.current.getRow(id)) {
        return gridRowSelectionRetentionSelector(apiRef).get(id)?.isSelectable ?? true;
      }

      if (propIsRowSelectable && !propIsRowSelectable(apiRef.current.getRowParams(id))) {
        return false;
      }

      return true;
    },
    [apiRef, props.rowSelection, props.keepNonExistentRowsSelected, propIsRowSelectable],
  );

  const getSelectedRows = React.useCallback<GridRowSelectionApi['getSelectedRows']>(
    () => gridRowSelectionIdsSelector(apiRef),
    [apiRef],
  );

  const selectRow = React.useCallback<GridRowSelectionApi['selectRow']>(
    (id, isSelected = true, resetSelection = false) => {
      if (!apiRef.current.isRowSelectable(id)) {
        return;
      }

      const tree = gridRowSelectionTreeSelector(apiRef);
      lastRowToggled.current = isSelected ? id : null;

      if (resetSelection) {
        logger.debug(`Setting selection for row ${id}`);

        const newSelectionModel: GridRowSelectionModel = {
          type: 'include',
          ids: new Set<GridRowId>(),
        };
        const addRow = (rowId: GridRowId) => {
          newSelectionModel.ids.add(rowId);
        };
        if (isSelected) {
          addRow(id);
          if (applyAutoSelection) {
            findRowsToSelect(
              apiRef,
              tree,
              id,
              props.rowSelectionPropagation?.descendants ?? false,
              props.rowSelectionPropagation?.parents ?? false,
              addRow,
            );
          }
        }

        apiRef.current.setRowSelectionModel(newSelectionModel, 'singleRowSelection');
      } else {
        logger.debug(`Toggling selection for row ${id}`);

        const selectionModel = gridRowSelectionStateSelector(apiRef);

        const newSelectionModel: GridRowSelectionModel = {
          type: selectionModel.type,
          ids: new Set(selectionModel.ids),
        };
        const selectionManager = createRowSelectionManager(newSelectionModel);
        selectionManager.unselect(id);

        const addRow = (rowId: GridRowId) => {
          selectionManager.select(rowId);
        };
        const removeRow = (rowId: GridRowId) => {
          selectionManager.unselect(rowId);
        };

        if (isSelected) {
          addRow(id);
          if (applyAutoSelection) {
            findRowsToSelect(
              apiRef,
              tree,
              id,
              props.rowSelectionPropagation?.descendants ?? false,
              props.rowSelectionPropagation?.parents ?? false,
              addRow,
            );
          }
        } else if (applyAutoSelection) {
          findRowsToDeselect(
            apiRef,
            tree,
            id,
            props.rowSelectionPropagation?.descendants ?? false,
            props.rowSelectionPropagation?.parents ?? false,
            removeRow,
          );
        }

        const isSelectionValid =
          (newSelectionModel.type === 'include' && newSelectionModel.ids.size < 2) ||
          canHaveMultipleSelection;
        if (isSelectionValid) {
          apiRef.current.setRowSelectionModel(newSelectionModel, 'singleRowSelection');
        }
      }
    },
    [
      apiRef,
      logger,
      applyAutoSelection,
      props.rowSelectionPropagation?.descendants,
      props.rowSelectionPropagation?.parents,
      canHaveMultipleSelection,
    ],
  );

  const getSelectableIds = React.useCallback(
    (ids: GridRowId[]) => {
      const selectableIds = new Set<GridRowId>();
      for (let i = 0; i < ids.length; i += 1) {
        const id = ids[i];
        if (apiRef.current.isRowSelectable(id)) {
          selectableIds.add(id);
        }
      }
      return selectableIds;
    },
    [apiRef],
  );

  /**
   * Returns a copy of `baseModel` with the selection state of `selectableIds` (and of the rows
   * impacted by the selection propagation) set to `isSelected`.
   * @param {boolean} propagateFromNewModel If `true`, the propagation reads the selection state from the model being built
   * instead of the current state, for example, when `baseModel` is not the current state.
   */
  const getModelWithRowsSelection = React.useCallback(
    (
      baseModel: GridRowSelectionModel,
      selectableIds: Set<GridRowId>,
      isSelected: boolean,
      propagateFromNewModel = false,
    ) => {
      const tree = gridRowTreeSelector(apiRef);
      const newSelectionModel: GridRowSelectionModel = {
        type: baseModel.type,
        ids: new Set(baseModel.ids),
      };
      const selectionManager = createRowSelectionManager(newSelectionModel);
      const addRow = (rowId: GridRowId) => {
        selectionManager.select(rowId);
      };
      const removeRow = (rowId: GridRowId) => {
        selectionManager.unselect(rowId);
      };
      const propagationSelectionManager = propagateFromNewModel ? selectionManager : undefined;
      const autoSelectParents = props.rowSelectionPropagation?.parents ?? false;
      // The selection of a parent only depends on the model once all the rows are selected.
      // Each parent is checked once at the end, instead of once per child, which is slow with large groups.
      const selectParentsAtTheEnd =
        isSelected && applyAutoSelection && propagateFromNewModel && autoSelectParents;

      for (const id of selectableIds) {
        if (isSelected) {
          selectionManager.select(id);
          if (applyAutoSelection) {
            findRowsToSelect(
              apiRef,
              tree,
              id,
              props.rowSelectionPropagation?.descendants ?? false,
              autoSelectParents && !selectParentsAtTheEnd,
              addRow,
              propagationSelectionManager,
            );
          }
        } else {
          removeRow(id);
          if (applyAutoSelection) {
            findRowsToDeselect(
              apiRef,
              tree,
              id,
              props.rowSelectionPropagation?.descendants ?? false,
              props.rowSelectionPropagation?.parents ?? false,
              removeRow,
              propagationSelectionManager,
            );
          }
        }
      }

      if (selectParentsAtTheEnd) {
        const checkedParents = new Set<GridRowId>();
        for (const id of selectableIds) {
          const parent = tree[id]?.parent;
          if (parent != null && !checkedParents.has(parent)) {
            checkedParents.add(parent);
            findRowsToSelect(apiRef, tree, id, false, true, addRow, selectionManager);
          }
        }
      }

      return newSelectionModel;
    },
    [
      apiRef,
      applyAutoSelection,
      props.rowSelectionPropagation?.descendants,
      props.rowSelectionPropagation?.parents,
    ],
  );

  const selectRows = React.useCallback<GridRowMultiSelectionApi['selectRows']>(
    (ids: GridRowId[], isSelected = true, resetSelection = false) => {
      logger.debug(`Setting selection for several rows`);

      if (props.rowSelection === false) {
        return;
      }

      const tree = gridRowSelectionTreeSelector(apiRef);

      const selectableIds = getSelectableIds(ids);

      const currentSelectionModel = gridRowSelectionStateSelector(apiRef);
      let newSelectionModel: GridRowSelectionModel | undefined;
      if (resetSelection) {
        newSelectionModel = { type: 'include', ids: selectableIds };
        if (isSelected) {
          const selectionManager = createRowSelectionManager(newSelectionModel);
          if (applyAutoSelection) {
            const addRow = (rowId: GridRowId) => {
              selectionManager.select(rowId);
            };
            for (const id of selectableIds) {
              findRowsToSelect(
                apiRef,
                tree,
                id,
                props.rowSelectionPropagation?.descendants ?? false,
                props.rowSelectionPropagation?.parents ?? false,
                addRow,
              );
            }
          }
        } else {
          newSelectionModel.ids = new Set();
        }
        if (
          currentSelectionModel.type === newSelectionModel.type &&
          newSelectionModel.ids.size === currentSelectionModel.ids.size &&
          Array.from(newSelectionModel.ids).every((id) => currentSelectionModel.ids.has(id))
        ) {
          return;
        }
      } else {
        newSelectionModel = getModelWithRowsSelection(
          currentSelectionModel,
          selectableIds,
          isSelected,
        );
      }

      const isSelectionValid =
        (newSelectionModel.type === 'include' && newSelectionModel.ids.size < 2) ||
        canHaveMultipleSelection;
      if (isSelectionValid) {
        apiRef.current.setRowSelectionModel(newSelectionModel, 'multipleRowsSelection');
      }
    },
    [
      logger,
      applyAutoSelection,
      canHaveMultipleSelection,
      apiRef,
      getSelectableIds,
      getModelWithRowsSelection,
      props.rowSelectionPropagation?.descendants,
      props.rowSelectionPropagation?.parents,
      props.rowSelection,
    ],
  );

  const getPropagatedRowSelectionModel = React.useCallback<
    GridRowMultiSelectionApi['getPropagatedRowSelectionModel']
  >(
    (inputSelectionModel) => {
      if (
        !isNestedData ||
        !applyAutoSelection ||
        inputSelectionModel.type === 'exclude' ||
        (inputSelectionModel.ids.size === 0 && inputSelectionModel.type === 'include')
      ) {
        return inputSelectionModel;
      }
      const propagatedSelectionModel: GridRowSelectionModel = {
        type: inputSelectionModel.type,
        ids: new Set(inputSelectionModel.ids),
      };
      const tree = gridRowSelectionTreeSelector(apiRef);

      const selectionManager = createRowSelectionManager(propagatedSelectionModel);

      const addRow = (rowId: GridRowId) => {
        selectionManager.select(rowId);
      };

      for (const id of inputSelectionModel.ids) {
        findRowsToSelect(
          apiRef,
          tree,
          id,
          props.rowSelectionPropagation?.descendants ?? false,
          props.rowSelectionPropagation?.parents ?? false,
          addRow,
          selectionManager,
        );
      }

      return propagatedSelectionModel;
    },
    [
      apiRef,
      props.rowSelectionPropagation?.descendants,
      props.rowSelectionPropagation?.parents,
      isNestedData,
      applyAutoSelection,
    ],
  );

  const selectRowRange = React.useCallback<GridRowMultiSelectionApi['selectRowRange']>(
    (
      {
        startId,
        endId,
      }: {
        startId: GridRowId;
        endId: GridRowId;
      },
      isSelected = true,
      resetSelection = false,
    ) => {
      if (!apiRef.current.getRow(startId) || !apiRef.current.getRow(endId)) {
        return;
      }

      logger.debug(`Expanding selection from row ${startId} to row ${endId}`);

      // Using rows from all pages allow to select a range across several pages
      const allPagesRowIds = gridExpandedSortedRowIdsSelector(apiRef);
      const startIndex = allPagesRowIds.indexOf(startId);
      const endIndex = allPagesRowIds.indexOf(endId);
      const [start, end] = startIndex > endIndex ? [endIndex, startIndex] : [startIndex, endIndex];
      const rowsBetweenStartAndEnd = allPagesRowIds.slice(start, end + 1);
      apiRef.current.selectRows(rowsBetweenStartAndEnd, isSelected, resetSelection);
    },
    [apiRef, logger],
  );

  const selectionPublicApi: GridRowSelectionApi = {
    selectRow,
    setRowSelectionModel,
    getSelectedRows,
    isRowSelected,
    isRowSelectable,
  };

  const selectionPrivateApi: GridRowMultiSelectionApi = {
    selectRows,
    selectRowRange,
    getPropagatedRowSelectionModel,
  };

  useGridApiMethod(apiRef, selectionPublicApi, 'public');
  useGridApiMethod(
    apiRef,
    selectionPrivateApi,
    props.signature === GridSignature.DataGrid ? 'private' : 'public',
  );

  /*
   * EVENTS
   */
  const isFirstRender = React.useRef(true);
  const previousRowsLookupRef = React.useRef<ReturnType<typeof gridRowsLookupSelector> | null>(
    null,
  );
  const removeOutdatedSelection = React.useCallback(() => {
    if (isFirstRender.current) {
      return;
    }

    const currentSelection = gridRowSelectionStateSelector(apiRef);
    const rowsLookup = gridRowsLookupSelector(apiRef);
    const rowTree = gridRowTreeSelector(apiRef);
    const filteredRowsLookup = gridFilteredRowsLookupSelector(apiRef);
    const previousRowsLookup = previousRowsLookupRef.current;
    previousRowsLookupRef.current = rowsLookup;
    // Read the depth at call time. The event that runs this callback can fire in the same
    // tick as the state update that changes the depth, before the render-scope value updates.
    const isNested =
      gridRowMaximumTreeDepthSelector(apiRef) > 1 ||
      gridRowSelectionRetentionSelector(apiRef).size > 0;

    const isNonExistent = (id: GridRowId) => {
      if (props.filterMode === 'server') {
        return !rowsLookup[id];
      }
      return !rowTree[id] || filteredRowsLookup[id] === false;
    };

    const newSelectionModel = {
      type: currentSelection.type,
      ids: new Set(currentSelection.ids),
    };
    const selectionManager = createRowSelectionManager(newSelectionModel);
    const isOrHasSelectableDescendant = (nodeId: GridRowId): boolean => {
      const node = rowTree[nodeId];
      if (!node) {
        return false;
      }

      // Only consider nodes that are present (not filtered out) when using client-side filtering.
      if (props.filterMode !== 'server' && filteredRowsLookup[nodeId] === false) {
        return false;
      }

      if (node.type !== 'group') {
        return Boolean(rowsLookup[nodeId]) && apiRef.current.isRowSelectable(nodeId);
      }

      return node.children.some((childId) => isOrHasSelectableDescendant(childId));
    };

    // The grid knows all rows only when filtering, pagination and row loading are client-side.
    // Only then does a row that is missing from the lookup no longer exist.
    const hasAllRows =
      props.dataSource === undefined &&
      props.filterMode !== 'server' &&
      props.paginationMode !== 'server';

    let hasChanged = false;

    // Rows can load after their parent was selected (server-side lazy loading).
    // They arrive unselected, so the parent re-derivation below would drop the parent.
    // With `rowSelectionPropagation.descendants`, the rows that appeared since the last run
    // inherit the selection state of their closest previously known ancestor instead.
    if (
      isNested &&
      props.rowSelectionPropagation?.descendants &&
      currentSelection.type === 'include' &&
      currentSelection.ids.size > 0 &&
      previousRowsLookup !== null &&
      previousRowsLookup !== rowsLookup
    ) {
      const isNewRow = (id: GridRowId) =>
        rowsLookup[id] !== undefined && previousRowsLookup[id] === undefined;
      const inheritsSelection = (id: GridRowId): boolean => {
        const parentId = rowTree[id]?.parent;
        if (parentId == null || parentId === GRID_ROOT_GROUP_ID) {
          return false;
        }
        if (selectionManager.has(parentId)) {
          return true;
        }
        // A row that appeared together with its parent reads the state further up the chain.
        return isNewRow(parentId) ? inheritsSelection(parentId) : false;
      };

      const dataRowIds = gridDataRowIdsSelector(apiRef);
      for (const id of dataRowIds) {
        if (
          isNewRow(id) &&
          filteredRowsLookup[id] !== false &&
          inheritsSelection(id) &&
          apiRef.current.isRowSelectable(id)
        ) {
          selectionManager.select(id);
          hasChanged = true;
        }
      }
    }

    for (const id of currentSelection.ids) {
      if (!selectionManager.has(id)) {
        // The ids of an `exclude` model are already unselected.
        // A row that was removed from the rows drops its stale id.
        // Rows that are filtered out keep their id, so they stay deselected when they come back.
        // Use the tree, because auto-generated group rows are never in the lookup.
        if (hasAllRows && !rowTree[id] && !props.keepNonExistentRowsSelected) {
          newSelectionModel.ids.delete(id);
          hasChanged = true;
        }
        continue;
      }
      if (isNonExistent(id)) {
        if (props.keepNonExistentRowsSelected) {
          continue;
        }
        selectionManager.unselect(id);
        hasChanged = true;
        continue;
      }
      if (!props.rowSelectionPropagation?.parents) {
        continue;
      }
      const node = rowTree[id];
      if (node?.type === 'group') {
        const isAutoGenerated = (node as GridGroupNode).isAutoGenerated;
        if (isAutoGenerated) {
          selectionManager.unselect(id);
          hasChanged = true;
          continue;
        }
        // Keep previously selected tree data parents selected if all their children are filtered out
        // or not selectable.
        if (
          node.children.some(
            (childId) =>
              filteredRowsLookup[childId] !== false && isOrHasSelectableDescendant(childId),
          )
        ) {
          selectionManager.unselect(id);
          hasChanged = true;
        }
      }
    }

    // For nested data, on row tree updation (filtering, adding rows, etc.) when the selection is
    // not empty, we need to re-run scanning of the tree to propagate the selection changes
    // Example: A parent whose de-selected children are filtered out should now be selected
    // With a data source, an `exclude` model is left alone: the grid only knows the loaded
    // subset of the rows, so rewriting the model into an `include` of the known rows would
    // drop the "rows that load later are selected too" semantics of the select-all state.
    const shouldReapplyPropagation =
      isNested &&
      props.rowSelectionPropagation?.parents &&
      (newSelectionModel.type === 'exclude'
        ? props.dataSource === undefined
        : newSelectionModel.ids.size > 0);

    if (hasChanged || shouldReapplyPropagation) {
      if (shouldReapplyPropagation) {
        if (newSelectionModel.type === 'exclude') {
          const unfilteredSelectedRowIds = getRowsToBeSelected();
          const selectedRowIds: GridRowId[] = [];
          for (let i = 0; i < unfilteredSelectedRowIds.length; i += 1) {
            const rowId = unfilteredSelectedRowIds[i];
            if (
              (props.keepNonExistentRowsSelected || !isNonExistent(rowId)) &&
              selectionManager.has(rowId)
            ) {
              selectedRowIds.push(rowId);
            }
          }
          apiRef.current.selectRows(selectedRowIds, true, true);
        } else {
          // `getPropagatedRowSelectionModel` reads the sibling selection state from the model
          // built above, so the rows selected during this run count for the parent derivation.
          // `selectRows` would read the state from before this run instead.
          const propagatedModel = apiRef.current.getPropagatedRowSelectionModel(newSelectionModel);
          const isSelectionValid = propagatedModel.ids.size < 2 || canHaveMultipleSelection;
          if (
            isSelectionValid &&
            (propagatedModel.type !== currentSelection.type ||
              propagatedModel.ids.size !== currentSelection.ids.size ||
              !Array.from(propagatedModel.ids).every((id) => currentSelection.ids.has(id)))
          ) {
            apiRef.current.setRowSelectionModel(propagatedModel, 'multipleRowsSelection');
          }
        }
      } else {
        apiRef.current.setRowSelectionModel(newSelectionModel, 'multipleRowsSelection');
      }
    }
  }, [
    apiRef,
    props.rowSelectionPropagation?.parents,
    props.rowSelectionPropagation?.descendants,
    props.keepNonExistentRowsSelected,
    props.filterMode,
    props.paginationMode,
    props.dataSource,
    canHaveMultipleSelection,
    getRowsToBeSelected,
  ]);

  const handleSingleRowSelection = React.useCallback(
    (id: GridRowId, event: React.MouseEvent | React.KeyboardEvent) => {
      // A new range starts from the next selection
      keyboardRange.current = null;
      const hasCtrlKey = event.metaKey || event.ctrlKey;

      // multiple selection is only allowed if:
      // - it is a checkboxSelection
      // - it is a keyboard selection
      // - Ctrl is pressed

      const isMultipleSelectionDisabled =
        !checkboxSelection && !hasCtrlKey && !isKeyboardEvent(event);
      const resetSelection = !canHaveMultipleSelection || isMultipleSelectionDisabled;
      const isSelected = apiRef.current.isRowSelected(id);
      const selectedRowsCount = gridRowSelectionCountSelector(apiRef);

      // Clicking on a row should toggle the selection except when a range of rows is already selected and the selection should reset
      // In that case, we want to keep the current row selected (https://github.com/mui/mui-x/pull/15509#discussion_r1878082687)
      const shouldStaySelected = selectedRowsCount > 1 && resetSelection;
      const newSelectionState = shouldStaySelected || !isSelected;

      apiRef.current.selectRow(id, newSelectionState, resetSelection);
      return newSelectionState;
    },
    [apiRef, canHaveMultipleSelection, checkboxSelection],
  );

  const handleRowClick = React.useCallback<GridEventListener<'rowClick'>>(
    (params, event) => {
      if (disableRowSelectionOnClick) {
        return;
      }

      const field = (event.target as HTMLDivElement)
        .closest(`.${gridClasses.cell}`)
        ?.getAttribute('data-field');

      if (field === GRID_CHECKBOX_SELECTION_COL_DEF.field) {
        // click on checkbox should not trigger row selection
        return;
      }

      if (field === GRID_DETAIL_PANEL_TOGGLE_FIELD) {
        // click to open the detail panel should not select the row
        return;
      }

      if (field) {
        const column = apiRef.current.getColumn(field);

        if (column?.type === GRID_ACTIONS_COLUMN_TYPE) {
          return;
        }
      }

      const rowNode = gridRowNodeSelector(apiRef, params.id);
      if (rowNode!.type === 'pinnedRow') {
        return;
      }

      if (event.shiftKey && canHaveMultipleSelection) {
        expandMouseRowRangeSelection(params.id);
      } else {
        handleSingleRowSelection(params.id, event);
      }
    },
    [
      disableRowSelectionOnClick,
      canHaveMultipleSelection,
      apiRef,
      expandMouseRowRangeSelection,
      handleSingleRowSelection,
    ],
  );

  const preventSelectionOnShift = React.useCallback<GridEventListener<'cellMouseDown'>>(
    (params, event) => {
      if (canHaveMultipleSelection && event.shiftKey) {
        window.getSelection()?.removeAllRanges();
      }
    },
    [canHaveMultipleSelection],
  );

  const handleRowSelectionCheckboxChange = React.useCallback<
    GridEventListener<'rowSelectionCheckboxChange'>
  >(
    (params, event) => {
      if (canHaveMultipleSelection && (event.nativeEvent as any).shiftKey) {
        expandMouseRowRangeSelection(params.id);
      } else {
        keyboardRange.current = null;
        apiRef.current.selectRow(params.id, params.value, !canHaveMultipleSelection);
      }
    },
    [apiRef, expandMouseRowRangeSelection, canHaveMultipleSelection],
  );

  /**
   * `true` when toggling all the rows applies to every row,
   * so the model can be replaced with an empty one of the right type.
   */
  const canToggleAllRowsWithEmptyModel = React.useCallback(() => {
    const filterModel = gridFilterModelSelector(apiRef);
    const quickFilterModel = gridQuickFilterValuesSelector(apiRef);
    const hasFilters = filterModel.items.length > 0 || quickFilterModel?.some((val) => val.length);

    return (
      !props.isRowSelectable &&
      !props.checkboxSelectionVisibleOnly &&
      (!isNestedData || props.rowSelectionPropagation?.descendants) &&
      !hasFilters &&
      !props.disableRowSelectionExcludeModel
    );
  }, [
    apiRef,
    props.checkboxSelectionVisibleOnly,
    props.isRowSelectable,
    props.rowSelectionPropagation?.descendants,
    props.disableRowSelectionExcludeModel,
    isNestedData,
  ]);

  const toggleAllRows = React.useCallback(
    (value: boolean) => {
      keyboardRange.current = null;

      if (canToggleAllRowsWithEmptyModel()) {
        apiRef.current.setRowSelectionModel(
          {
            type: value ? 'exclude' : 'include',
            ids: new Set(),
          },
          'multipleRowsSelection',
        );
      } else {
        apiRef.current.selectRows(getRowsToBeSelected(), value);
      }
    },
    [apiRef, canToggleAllRowsWithEmptyModel, getRowsToBeSelected],
  );

  /**
   * `true` when `toggleAllRows(false)` unselects at least one row.
   */
  const hasRowToUnselect = React.useCallback(() => {
    const model = gridRowSelectionStateSelector(apiRef);
    if (model.type === 'include' && model.ids.size === 0) {
      return false;
    }
    if (canToggleAllRowsWithEmptyModel()) {
      return (
        model.type === 'include' || gridDataRowIdsSelector(apiRef).some((id) => !model.ids.has(id))
      );
    }
    // The selection propagation also unselects rows that are not visible, for example, the children of a collapsed group
    const newModel = getModelWithRowsSelection(
      model,
      getSelectableIds(getRowsToBeSelected()),
      false,
    );
    return !areRowSelectionModelsEqual(newModel, model);
  }, [
    apiRef,
    canToggleAllRowsWithEmptyModel,
    getModelWithRowsSelection,
    getRowsToBeSelected,
    getSelectableIds,
  ]);

  const handleHeaderSelectionCheckboxChange = React.useCallback<
    GridEventListener<'headerSelectionCheckboxChange'>
  >(
    (params) => {
      toggleAllRows(params.value);
    },
    [toggleAllRows],
  );

  const extendKeyboardRowRange = React.useCallback(
    (previousFocusId: GridRowId, newFocusId: GridRowId) => {
      const { rows, rowIdToIndexMap } = getVisibleRows(apiRef);
      const pinnedRows = gridPinnedRowsSelector(apiRef);
      const currentModel = gridRowSelectionStateSelector(apiRef);

      // The pinned rows are not part of the range.
      // When one is focused, for example, the aggregation footer after Shift+End, it counts as the closest row.
      const getRangeIndex = (id: GridRowId) => {
        const index = rowIdToIndexMap.get(id);
        if (index !== undefined || rows.length === 0) {
          return index;
        }
        if (pinnedRows.top?.some((row) => row.id === id)) {
          return 0;
        }
        if (pinnedRows.bottom?.some((row) => row.id === id)) {
          return rows.length - 1;
        }
        return undefined;
      };

      const getRangeModel = (
        range: KeyboardRowRange,
        focusIndex: number,
        baseModel: GridRowSelectionModel,
      ) => {
        const [start, end] =
          range.anchorIndex < focusIndex
            ? [range.anchorIndex, focusIndex]
            : [focusIndex, range.anchorIndex];
        const rangeIds: GridRowId[] = [];
        for (let i = start; i <= end; i += 1) {
          rangeIds.push(rows[i].id);
        }
        return getModelWithRowsSelection(
          baseModel,
          getSelectableIds(rangeIds),
          range.isSelected,
          true,
        );
      };

      const previousFocusIndex = getRangeIndex(previousFocusId);
      const newFocusIndex = getRangeIndex(newFocusId);
      if (previousFocusIndex === undefined || newFocusIndex === undefined) {
        keyboardRange.current = null;
        return;
      }

      const canContinueRange = (range: KeyboardRowRange | null): range is KeyboardRowRange => {
        if (range === null || range.focusId !== previousFocusId) {
          return false;
        }
        if (
          getRangeIndex(range.anchorId) !== range.anchorIndex ||
          previousFocusIndex !== range.focusIndex
        ) {
          return false;
        }
        // The selection must not have been changed by something else since the range was updated
        if (range.appliedModel !== null) {
          return areRowSelectionModelsEqual(range.appliedModel, currentModel);
        }
        if (range.baseModel !== null) {
          // Shift+click with a controlled model: compare with the model the range applied
          return areRowSelectionModelsEqual(
            getRangeModel(range, range.focusIndex, range.baseModel),
            currentModel,
          );
        }
        return apiRef.current.isRowSelected(range.anchorId) === range.isSelected;
      };

      const range: KeyboardRowRange = canContinueRange(keyboardRange.current)
        ? keyboardRange.current
        : {
            anchorId: previousFocusId,
            focusId: previousFocusId,
            anchorIndex: previousFocusIndex,
            focusIndex: previousFocusIndex,
            isSelected: true,
            baseModel: currentModel,
            appliedModel: currentModel,
          };

      const baseModel = range.baseModel ?? currentModel;
      const newModel = getRangeModel(range, newFocusIndex, baseModel);

      keyboardRange.current = {
        ...range,
        focusId: newFocusId,
        focusIndex: newFocusIndex,
        baseModel,
        appliedModel: newModel,
      };

      if (!areRowSelectionModelsEqual(newModel, currentModel)) {
        apiRef.current.setRowSelectionModel(newModel, 'multipleRowsSelection');
      }
    },
    [apiRef, getModelWithRowsSelection, getSelectableIds],
  );

  const handleCellKeyDown = React.useCallback<GridEventListener<'cellKeyDown'>>(
    (params, event) => {
      // Get the most recent cell mode because it may have been changed by another listener
      if (apiRef.current.getCellMode(params.id, params.field) === GridCellModes.Edit) {
        return;
      }

      // The keys belong to the content of the cell, for example, to type in a text field.
      // The listeners that run before prevent the default of the keys they handle, which then says nothing
      // about the content: the keyboard navigation for the navigation keys, and the cell selection for Escape.
      // The cell selection also stops the propagation, which the content cannot do, the event would not reach the cell.
      const isHandledByGrid =
        isNavigationKey(event.key) || (isSyntheticEvent(event) && event.isPropagationStopped());
      if (isHandledByGrid ? isEventTargetCellContent(event) : isEventForCellContent(event)) {
        return;
      }

      if (isClearSelectionShortcut(event)) {
        // In the row editing, Escape stops the editing of the row
        if (apiRef.current.getRowMode(params.id) === GridRowModes.Edit) {
          return;
        }
        // The same rows as the header checkbox: the rows that cannot be unselected stay selected
        if (!hasRowToUnselect()) {
          // Nothing to clear, Escape keeps its default behavior, for example, to close a dialog
          return;
        }
        event.preventDefault();
        // Only the next Escape closes a parent dialog
        event.stopPropagation();
        toggleAllRows(false);
        return;
      }

      if (isNavigationKey(event.key) && event.shiftKey) {
        // The cell that has focus after the keyboard navigation
        const focusCell = gridFocusCellSelector(apiRef);
        if (focusCell && focusCell.id !== params.id) {
          event.preventDefault();

          if (!canHaveMultipleSelection) {
            const isNextRowSelected = apiRef.current.isRowSelected(focusCell.id);
            apiRef.current.selectRow(focusCell.id, !isNextRowSelected, true);
            return;
          }

          extendKeyboardRowRange(params.id, focusCell.id);
          return;
        }
      }

      if (event.key === ' ' && event.shiftKey) {
        event.preventDefault();
        const modelBefore = gridRowSelectionStateSelector(apiRef);
        const isSelected = handleSingleRowSelection(params.id, event);
        // With a controlled model, the state is only updated once the prop is, so it can still be the previous model
        const modelAfter = gridRowSelectionStateSelector(apiRef);
        const appliedModel = modelAfter === modelBefore ? null : modelAfter;
        // The next Shift + navigation extends the range from this row, with its new selection state
        const rowIndex = getVisibleRows(apiRef).rowIdToIndexMap.get(params.id);
        keyboardRange.current =
          rowIndex === undefined
            ? null
            : {
                anchorId: params.id,
                focusId: params.id,
                anchorIndex: rowIndex,
                focusIndex: rowIndex,
                isSelected,
                baseModel: appliedModel,
                appliedModel,
              };
        return;
      }

      if (isSelectAllShortcut(event)) {
        event.preventDefault();
        if (canHaveMultipleSelection) {
          toggleAllRows(true);
        }
      }
    },
    [
      apiRef,
      canHaveMultipleSelection,
      extendKeyboardRowRange,
      handleSingleRowSelection,
      hasRowToUnselect,
      toggleAllRows,
    ],
  );

  const syncControlledState = useEventCallback(() => {
    if (!props.rowSelection) {
      apiRef.current.setRowSelectionModel(emptyModel);
      return;
    }
    if (propRowSelectionModel === undefined) {
      return;
    }

    if (
      !applyAutoSelection ||
      !isNestedData ||
      (propRowSelectionModel.type === 'include' && propRowSelectionModel.ids.size === 0)
    ) {
      apiRef.current.setRowSelectionModel(propRowSelectionModel);
      return;
    }

    const newSelectionModel = apiRef.current.getPropagatedRowSelectionModel(propRowSelectionModel);

    if (
      newSelectionModel.type !== propRowSelectionModel.type ||
      newSelectionModel.ids.size !== propRowSelectionModel.ids.size ||
      !Array.from(propRowSelectionModel.ids).every((id) => newSelectionModel.ids.has(id))
    ) {
      apiRef.current.setRowSelectionModel(newSelectionModel);
      return;
    }

    apiRef.current.setRowSelectionModel(propRowSelectionModel);
  });

  useGridEvent(apiRef, 'filteredRowsSet', runIf(props.rowSelection, removeOutdatedSelection));
  useGridEvent(apiRef, 'rowClick', runIf(props.rowSelection, handleRowClick));
  useGridEvent(
    apiRef,
    'rowSelectionCheckboxChange',
    runIf(props.rowSelection, handleRowSelectionCheckboxChange),
  );
  useGridEvent(apiRef, 'headerSelectionCheckboxChange', handleHeaderSelectionCheckboxChange);
  useGridEvent(apiRef, 'cellMouseDown', runIf(props.rowSelection, preventSelectionOnShift));
  useGridEvent(apiRef, 'cellKeyDown', runIf(props.rowSelection, handleCellKeyDown));

  /*
   * EFFECTS
   */
  useGridEvent(apiRef, 'rowsSet', () => {
    const retained = gridRowSelectionRetentionSelector(apiRef);
    if (retained.size === 0) {
      return;
    }
    const tree = gridRowTreeSelector(apiRef);
    const next = new Map(retained);
    retained.forEach((row, id) => {
      if (tree[id]) {
        next.delete(id);
      }
    });
    if (next.size !== retained.size) {
      apiRef.current.setState((state) => ({ ...state, rowSelectionRetention: next }));
    }
  });

  const previousDataSource = React.useRef(props.dataSource);
  React.useEffect(() => {
    if (
      previousDataSource.current !== props.dataSource ||
      !props.keepNonExistentRowsSelected ||
      !props.rowSelection
    ) {
      clearRowSelectionRetention();
    }
    previousDataSource.current = props.dataSource;
  }, [
    clearRowSelectionRetention,
    props.dataSource,
    props.keepNonExistentRowsSelected,
    props.rowSelection,
  ]);

  React.useEffect(() => {
    syncControlledState();
  }, [apiRef, propRowSelectionModel, props.rowSelection, syncControlledState]);

  const isStateControlled = propRowSelectionModel != null;
  React.useEffect(() => {
    if (isStateControlled || !props.rowSelection || typeof isRowSelectable !== 'function') {
      return;
    }

    // props.isRowSelectable changed
    const currentSelection = gridRowSelectionStateSelector(apiRef);

    if (currentSelection.type !== 'include') {
      return;
    }

    const selectableIds = new Set<GridRowId>();
    for (const id of currentSelection.ids) {
      if (isRowSelectable(id)) {
        selectableIds.add(id);
      }
    }

    if (selectableIds.size < currentSelection.ids.size) {
      apiRef.current.setRowSelectionModel({ type: currentSelection.type, ids: selectableIds });
    }
  }, [apiRef, isRowSelectable, isStateControlled, props.rowSelection]);

  React.useEffect(() => {
    if (!props.rowSelection || isStateControlled) {
      return;
    }

    const currentSelection = gridRowSelectionStateSelector(apiRef);
    if (
      !canHaveMultipleSelection &&
      ((currentSelection.type === 'include' && currentSelection.ids.size > 1) ||
        currentSelection.type === 'exclude')
    ) {
      // See https://github.com/mui/mui-x/issues/8455
      apiRef.current.setRowSelectionModel(emptyModel);
    }
  }, [apiRef, canHaveMultipleSelection, checkboxSelection, isStateControlled, props.rowSelection]);

  React.useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
    }
  }, []);
};
