import type { RefObject } from '@mui/x-internals/types';
import { Rowspan } from '@mui/x-virtualizer';
import { gridFilteredSortedRowIdsSelector } from '../filter/gridFilterSelector';
import type { GridRowId } from '../../../models';
import type { GridPrivateApiCommunity } from '../../../models/api/gridApiCommunity';

export function getAdjacentColumnIndex(
  key: 'ArrowLeft' | 'ArrowRight',
  isRtl: boolean,
  currentIndex: number,
  lastIndex: number,
) {
  const forward = isRtl ? key === 'ArrowLeft' : key === 'ArrowRight';
  if (forward) {
    return currentIndex < lastIndex ? currentIndex + 1 : null;
  }
  return currentIndex > 0 ? currentIndex - 1 : null;
}

export function findNonRowSpannedCell(
  apiRef: RefObject<GridPrivateApiCommunity>,
  rowId: GridRowId,
  colIndex: number,
  rowSpanScanDirection: 'up' | 'down',
) {
  const rowSpanHiddenCells = Rowspan.selectors.hiddenCells(apiRef.current.virtualizer.store.state);
  if (!rowSpanHiddenCells[rowId]?.[colIndex]) {
    return rowId;
  }
  const filteredSortedRowIds = gridFilteredSortedRowIdsSelector(apiRef);
  // find closest non row spanned cell in the given `rowSpanScanDirection`
  let nextRowIndex =
    filteredSortedRowIds.indexOf(rowId) + (rowSpanScanDirection === 'down' ? 1 : -1);
  while (nextRowIndex >= 0 && nextRowIndex < filteredSortedRowIds.length) {
    const nextRowId = filteredSortedRowIds[nextRowIndex];
    if (!rowSpanHiddenCells[nextRowId]?.[colIndex]) {
      return nextRowId;
    }
    nextRowIndex += rowSpanScanDirection === 'down' ? 1 : -1;
  }
  return rowId;
}
