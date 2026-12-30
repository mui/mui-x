import type { RefObject } from '@mui/x-internals/types';
import { GridSignature } from '../../../constants/signature';
import { GRID_ROOT_GROUP_ID } from '../rows/gridRowsUtils';
import { gridFilteredRowsLookupSelector } from '../filter/gridFilterSelector';
import { gridSortedRowIdsSelector } from '../sorting/gridSortingSelector';
import { gridRowSelectionManagerSelector } from './gridRowSelectionSelector';
import { gridRowsLookupSelector, gridRowTreeSelector } from '../rows/gridRowsSelector';
import { createSelector } from '../../../utils/createSelector';
import type { GridRowId } from '../../../models/gridRows';
import type { DataGridProcessedProps } from '../../../models/props/DataGridProps';
import type {
  GridPrivateApiCommunity,
  GridApiCommunity,
} from '../../../models/api/gridApiCommunity';
import type {
  GridRowSelectionModel,
  GridRowSelectionPropagation,
} from '../../../models/gridRowSelectionModel';
import type { RowSelectionManager } from '../../../models/gridRowSelectionManager';
import type { GridRowParams } from '../../../models/params/gridRowParams';
import { gridColumnDefinitionsSelector } from '../columns';
import { gridRowSelectableSelector } from '../../core/gridPropsSelectors';
import {
  gridRetainedRowSelectionLookupSelector,
  gridRowSelectionRetentionSelector,
  gridRowSelectionTreeSelector,
} from './gridRowSelectionRetention';
import type { GridRowSelectionTree } from './gridRowSelectionRetention';

export const ROW_SELECTION_PROPAGATION_DEFAULT: GridRowSelectionPropagation = {
  parents: true,
  descendants: true,
};

function getGridRowGroupSelectableDescendants(
  apiRef: RefObject<GridApiCommunity>,
  groupId: GridRowId,
) {
  const rowTree = gridRowTreeSelector(apiRef);
  const sortedRowIds = gridSortedRowIdsSelector(apiRef);
  const filteredRowsLookup = gridFilteredRowsLookupSelector(apiRef);
  const descendants: GridRowId[] = [];

  if (gridRowSelectionRetentionSelector(apiRef).size > 0) {
    const selectionTree = gridRowSelectionTreeSelector(apiRef);
    const visit = (id: GridRowId) => {
      if (filteredRowsLookup[id] === false) {
        return;
      }
      if (apiRef.current.isRowSelectable(id)) {
        descendants.push(id);
      }
      const node = selectionTree[id];
      if (node?.type === 'group') {
        node.children.forEach(visit);
      }
    };
    const selectionGroup = selectionTree[groupId];
    if (selectionGroup?.type === 'group') {
      selectionGroup.children.forEach(visit);
    }
    return descendants;
  }

  const groupNode = rowTree[groupId];
  if (!groupNode || groupNode.type !== 'group') {
    return descendants;
  }

  const startIndex = sortedRowIds.findIndex((id) => id === groupId) + 1;
  for (
    let index = startIndex;
    index < sortedRowIds.length && rowTree[sortedRowIds[index]]?.depth > groupNode.depth;
    index += 1
  ) {
    const id = sortedRowIds[index];
    if (filteredRowsLookup[id] !== false && apiRef.current.isRowSelectable(id)) {
      descendants.push(id);
    }
  }
  return descendants;
}

export const checkboxPropsSelector = createSelector(
  gridColumnDefinitionsSelector,
  gridRowTreeSelector,
  gridFilteredRowsLookupSelector,
  gridRowSelectionManagerSelector,
  gridRowsLookupSelector,
  gridRowSelectableSelector,
  gridRetainedRowSelectionLookupSelector,
  (
    columns,
    rowTree,
    filteredRowsLookup,
    rowSelectionManager,
    rowsLookup,
    isRowSelectable,
    retainedSelection,
    {
      groupId,
      autoSelectParents,
    }: {
      groupId: GridRowId;
      autoSelectParents: boolean;
    },
  ) => {
    const groupNode = rowTree[groupId];

    const rowParams: GridRowParams = {
      id: groupId,
      row: rowsLookup[groupId],
      columns,
    };

    let isSelectable = true;
    if (typeof isRowSelectable === 'function' && rowsLookup[groupId]) {
      isSelectable = isRowSelectable(rowParams);
    }

    if (!groupNode || groupNode.type !== 'group' || rowSelectionManager.has(groupId)) {
      return {
        isIndeterminate: false,
        isChecked: rowSelectionManager.has(groupId),
        isSelectable,
      };
    }

    let hasSelectedDescendant = retainedSelection.get(groupId)?.selected ?? false;
    let hasUnSelectedDescendant = retainedSelection.get(groupId)?.unselected ?? false;

    const traverseDescendants = (itemToTraverseId: GridRowId) => {
      if (
        filteredRowsLookup[itemToTraverseId] === false ||
        // Perf: Skip checking the rest of the descendants if we already
        // know that there is a selected and an unselected descendant
        (hasSelectedDescendant && hasUnSelectedDescendant)
      ) {
        return;
      }
      const node = rowTree[itemToTraverseId];
      // Skeleton rows are placeholders for rows that are not loaded yet.
      // They have no selection state, so they do not affect the parent checkbox state.
      if (node?.type === 'skeletonRow') {
        return;
      }
      if (node?.type === 'group') {
        node.children.forEach(traverseDescendants);
      }
      // Check if row is selectable before considering it for parent selection state
      const descendantRowParams: GridRowParams = {
        id: itemToTraverseId,
        row: rowsLookup[itemToTraverseId],
        columns,
      };
      const rowIsSelectable =
        typeof isRowSelectable === 'function' && rowsLookup[itemToTraverseId]
          ? isRowSelectable(descendantRowParams)
          : true;

      // Only consider selectable rows when determining parent selection state
      if (rowIsSelectable) {
        if (rowSelectionManager.has(itemToTraverseId)) {
          hasSelectedDescendant = true;
        } else {
          hasUnSelectedDescendant = true;
        }
      }
    };

    traverseDescendants(groupId);

    return {
      isIndeterminate: hasSelectedDescendant && hasUnSelectedDescendant,
      isChecked: autoSelectParents ? hasSelectedDescendant && !hasUnSelectedDescendant : false,
      isSelectable,
    };
  },
);

export function areRowSelectionModelsEqual(
  modelA: GridRowSelectionModel,
  modelB: GridRowSelectionModel,
) {
  if (modelA === modelB) {
    return true;
  }
  if (modelA.type !== modelB.type || modelA.ids.size !== modelB.ids.size) {
    return false;
  }
  for (const id of modelA.ids) {
    if (!modelB.ids.has(id)) {
      return false;
    }
  }
  return true;
}

export function isMultipleRowSelectionEnabled(
  props: Pick<
    DataGridProcessedProps,
    'signature' | 'disableMultipleRowSelection' | 'checkboxSelection'
  >,
) {
  if (props.signature === GridSignature.DataGrid) {
    // DataGrid Community has multiple row selection enabled only if checkbox selection is enabled.
    return props.checkboxSelection && props.disableMultipleRowSelection !== true;
  }
  return !props.disableMultipleRowSelection;
}

const getRowNodeParents = (tree: GridRowSelectionTree, id: GridRowId) => {
  const parents: GridRowId[] = [];

  let parent: GridRowId | null = id;

  while (parent != null && parent !== GRID_ROOT_GROUP_ID) {
    const node: GridRowSelectionTree[GridRowId] = tree[parent];
    if (!node) {
      return parents;
    }
    parents.push(parent);
    parent = node.parent;
  }
  return parents;
};

const getFilteredRowNodeSiblings = (
  tree: GridRowSelectionTree,
  filteredRows: Record<GridRowId, boolean>,
  id: GridRowId,
) => {
  const node = tree[id];
  if (!node) {
    return [];
  }

  const parent = node.parent;
  if (parent == null) {
    return [];
  }

  const parentNode = tree[parent];
  if (parentNode?.type !== 'group') {
    return [];
  }

  return parentNode.children.filter((childId) => childId !== id && filteredRows[childId] !== false);
};

export const findRowsToSelect = (
  apiRef: RefObject<GridPrivateApiCommunity>,
  tree: GridRowSelectionTree,
  selectedRow: GridRowId,
  autoSelectDescendants: boolean,
  autoSelectParents: boolean,
  addRow: (rowId: GridRowId) => void,
  rowSelectionManager: RowSelectionManager = gridRowSelectionManagerSelector(apiRef),
) => {
  const filteredRows = gridFilteredRowsLookupSelector(apiRef);
  const selectedDescendants: Set<GridRowId> = new Set([]);

  if ((!autoSelectDescendants && !autoSelectParents) || filteredRows[selectedRow] === false) {
    return;
  }

  if (autoSelectDescendants) {
    const rowNode = tree[selectedRow];

    if (rowNode?.type === 'group') {
      const descendants = getGridRowGroupSelectableDescendants(apiRef, selectedRow);
      descendants.forEach((rowId) => {
        addRow(rowId);
        selectedDescendants.add(rowId);
      });
    }
  }

  if (autoSelectParents) {
    const checkAllDescendantsSelected = (rowId: GridRowId): boolean => {
      const node = tree[rowId];
      if (!node) {
        return false;
      }
      // For non-group nodes, check if it's selected or if it's non-selectable
      if (node.type !== 'group') {
        // If the row is selectable, it must be selected
        if (apiRef.current.isRowSelectable(rowId)) {
          return rowSelectionManager.has(rowId) || selectedDescendants.has(rowId);
        }
        // Non-selectable rows don't affect parent selection
        return true;
      }
      // For group nodes, check if it's selected or all its children are selected
      if (rowSelectionManager.has(rowId) || selectedDescendants.has(rowId)) {
        return true;
      }
      // Recursively check all children
      return node.children.every(checkAllDescendantsSelected);
    };

    const traverseParents = (rowId: GridRowId) => {
      const siblings: GridRowId[] = getFilteredRowNodeSiblings(tree, filteredRows, rowId);
      // Check if all selectable siblings are selected
      const allSelectableSiblingsSelected = siblings.every((siblingId) => {
        // Non-selectable siblings don't affect parent selection
        if (!apiRef.current.isRowSelectable(siblingId)) {
          return true;
        }
        return checkAllDescendantsSelected(siblingId);
      });

      if (siblings.length === 0 || allSelectableSiblingsSelected) {
        const rowNode = tree[rowId];
        const parent = rowNode?.parent;
        if (
          parent != null &&
          parent !== GRID_ROOT_GROUP_ID &&
          apiRef.current.isRowSelectable(parent)
        ) {
          addRow(parent);
          selectedDescendants.add(parent);
          traverseParents(parent);
        }
      }
    };
    // For root level rows, we don't need to traverse parents
    const rowNode = tree[selectedRow];
    if (!rowNode || rowNode.parent === GRID_ROOT_GROUP_ID) {
      return;
    }
    traverseParents(selectedRow);
  }
};

export const findRowsToDeselect = (
  apiRef: RefObject<GridPrivateApiCommunity>,
  tree: GridRowSelectionTree,
  deselectedRow: GridRowId,
  autoSelectDescendants: boolean,
  autoSelectParents: boolean,
  removeRow: (rowId: GridRowId) => void,
  rowSelectionManager: RowSelectionManager = gridRowSelectionManagerSelector(apiRef),
) => {
  if (!autoSelectParents && !autoSelectDescendants) {
    return;
  }

  if (autoSelectParents) {
    const allParents = getRowNodeParents(tree, deselectedRow);
    allParents.forEach((parent) => {
      const isSelected = rowSelectionManager.has(parent);
      if (isSelected) {
        removeRow(parent);
      }
    });
  }

  if (autoSelectDescendants) {
    const rowNode = tree[deselectedRow];
    if (rowNode?.type === 'group') {
      const descendants = getGridRowGroupSelectableDescendants(apiRef, deselectedRow);
      descendants.forEach((descendant) => {
        removeRow(descendant);
      });
    }
  }
};
