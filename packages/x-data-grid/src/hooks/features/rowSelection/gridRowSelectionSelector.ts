import { createRootSelector, createSelectorMemoized } from '../../../utils/createSelector';
import { gridDataRowIdsSelector, gridRowsLookupSelector } from '../rows/gridRowsSelector';
import type { GridStateCommunity } from '../../../models/gridStateCommunity';
import type { GridRowId, GridRowModel } from '../../../models/gridRows';
import {
  gridFilteredRowCountSelector,
  gridFilteredRowsLookupSelector,
} from '../filter/gridFilterSelector';
import { createRowSelectionManager } from '../../../models/gridRowSelectionManager';

export const gridRowSelectionStateSelector = createRootSelector(
  (state: GridStateCommunity) => state.rowSelection,
);

export const gridRowSelectionManagerSelector = createSelectorMemoized(
  gridRowSelectionStateSelector,
  createRowSelectionManager,
);

export const gridRowSelectionCountSelector = createSelectorMemoized(
  gridRowSelectionStateSelector,
  gridFilteredRowCountSelector,
  gridFilteredRowsLookupSelector,
  (selection, filteredRowCount, filteredRowsLookup) => {
    if (selection.type === 'include') {
      return selection.ids.size;
    }
    // In exclude selection, all rows are selectable.
    let count = filteredRowCount;
    for (const id of selection.ids) {
      // The rows that are filtered out are not part of `filteredRowCount`.
      if (filteredRowsLookup[id] !== false) {
        count -= 1;
      }
    }
    return count;
  },
);

export const gridRowSelectionIdsSelector = createSelectorMemoized(
  gridRowSelectionStateSelector,
  gridRowsLookupSelector,
  gridDataRowIdsSelector,
  (selectionModel, rowsLookup, rowIds) => {
    const map = new Map<GridRowId, GridRowModel>();
    if (selectionModel.type === 'include') {
      for (const id of selectionModel.ids) {
        map.set(id, rowsLookup[id]);
      }
    } else {
      for (let i = 0; i < rowIds.length; i += 1) {
        const id = rowIds[i];
        if (!selectionModel.ids.has(id)) {
          map.set(id, rowsLookup[id]);
        }
      }
    }

    return map;
  },
);
