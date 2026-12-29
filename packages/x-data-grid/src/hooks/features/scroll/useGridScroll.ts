import * as React from 'react';
import type { RefObject } from '@mui/x-internals/types';
import { warnOnce } from '@mui/x-internals/warning';
import { useRtl } from '@mui/system/RtlProvider';
import { RowsMeta } from '@mui/x-virtualizer';
import type { GridCellIndexCoordinates } from '../../../models/gridCell';
import type { GridPrivateApiCommunity } from '../../../models/api/gridApiCommunity';
import { useGridLogger } from '../../utils/useGridLogger';
import {
  gridColumnPositionsSelector,
  gridVisibleColumnDefinitionsSelector,
} from '../columns/gridColumnsSelector';
import {
  gridPaginationSelector,
  gridPaginationRowRangeSelector,
} from '../pagination/gridPaginationSelector';
import { gridRowsMetaSelector } from '../rows/gridRowsMetaSelector';
import type { GridScrollParams } from '../../../models/params/gridScrollParams';
import type { GridScrollApi } from '../../../models/api/gridScrollApi';
import { useGridApiMethod } from '../../utils/useGridApiMethod';
import { gridExpandedSortedRowEntriesSelector } from '../filter/gridFilterSelector';
import { gridDimensionsSelector } from '../dimensions';

// Logic copied from https://www.w3.org/TR/wai-aria-practices/examples/listbox/js/listbox.js
// Similar to https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollIntoView
function scrollIntoView(dimensions: {
  containerSize: number;
  scrollPosition: number;
  elementSize: number;
  elementOffset: number;
}) {
  const { containerSize, scrollPosition, elementSize, elementOffset } = dimensions;

  const elementEnd = elementOffset + elementSize;
  // Always scroll to top when cell is higher than viewport to avoid scroll jump
  // See https://github.com/mui/mui-x/issues/4513 and https://github.com/mui/mui-x/issues/4514
  if (elementSize > containerSize) {
    return elementOffset;
  }
  if (elementEnd - containerSize > scrollPosition) {
    return elementEnd - containerSize;
  }
  if (elementOffset < scrollPosition) {
    return elementOffset;
  }
  return undefined;
}

function isIndexInvalid(
  indexName: 'rowIndex' | 'colIndex',
  index: number | undefined,
  min: number,
  max: number,
  isPaginated = false,
) {
  if (index === undefined || (Number.isInteger(index) && index >= min && index <= max)) {
    return false;
  }

  if (process.env.NODE_ENV !== 'production') {
    warnOnce(
      [
        `MUI X: The \`${indexName}\` value passed to \`scrollToIndexes\` is invalid.`,
        `Use an integer between ${min} and ${max}${isPaginated ? ' for the current page' : ''}.`,
        indexName === 'rowIndex'
          ? '`rowIndex` is an index in the full filtered and sorted row list, not relative to the current page.'
          : '`colIndex` is an index in the visible columns.',
        'See https://mui.com/x/react-data-grid/scrolling/#scrolling-to-specific-cells.',
      ].join('\n'),
    );
  }

  return true;
}

function getRowIndexBounds(apiRef: RefObject<GridPrivateApiCommunity>, visibleRowCount: number) {
  const pagination = gridPaginationSelector(apiRef);

  if (pagination.enabled && pagination.paginationMode === 'server') {
    // Only the current page is loaded, so the offset maps the absolute index onto it.
    const rowIndexOffset = pagination.paginationModel.page * pagination.paginationModel.pageSize;

    return {
      firstRowIndex: rowIndexOffset,
      lastRowIndex: rowIndexOffset + visibleRowCount - 1,
      rowIndexOffset,
      rowIndexLookupOffset: rowIndexOffset,
      isPaginated: true,
    };
  }

  const paginationRange = pagination.enabled ? gridPaginationRowRangeSelector(apiRef) : null;

  if (paginationRange) {
    // Expanded groups make a page span more rows than `pageSize`, so `page * pageSize`
    // is not its first row.
    return {
      firstRowIndex: paginationRange.firstRowIndex,
      lastRowIndex: paginationRange.lastRowIndex,
      rowIndexOffset: paginationRange.firstRowIndex,
      rowIndexLookupOffset: 0,
      isPaginated: true,
    };
  }

  return {
    firstRowIndex: 0,
    lastRowIndex: visibleRowCount - 1,
    rowIndexOffset: 0,
    rowIndexLookupOffset: 0,
    isPaginated: pagination.enabled,
  };
}

/**
 * @requires useGridPagination (state) - can be after, async only
 * @requires useGridColumns (state) - can be after, async only
 * @requires useGridRows (state) - can be after, async only
 * @requires useGridRowsMeta (state) - can be after, async only
 * @requires useGridFilter (state)
 * @requires useGridColumnSpanning (method)
 */
export const useGridScroll = (apiRef: RefObject<GridPrivateApiCommunity>): void => {
  const isRtl = useRtl();
  const logger = useGridLogger(apiRef, 'useGridScroll');
  const colRef = apiRef.current.columnHeadersContainerRef;
  const virtualScrollerRef = apiRef.current.virtualScrollerRef;

  const scrollToIndexes = React.useCallback<GridScrollApi['scrollToIndexes']>(
    (params: Partial<GridCellIndexCoordinates>) => {
      const dimensions = gridDimensionsSelector(apiRef);
      const visibleColumns = gridVisibleColumnDefinitionsSelector(apiRef);
      const visibleSortedRows = gridExpandedSortedRowEntriesSelector(apiRef);
      // `null` behaves like an absent index.
      const rowIndex = params.rowIndex ?? undefined;
      const colIndex = params.colIndex ?? undefined;
      const scrollToHeader = rowIndex === undefined;
      if ((!scrollToHeader && visibleSortedRows.length === 0) || visibleColumns.length === 0) {
        return false;
      }

      // State, not `props.pagination`: the state is what `getRowIndexRelativeToAllRows` reads
      // to build these indexes, and the props lead it by a render.
      const { firstRowIndex, lastRowIndex, rowIndexOffset, rowIndexLookupOffset, isPaginated } =
        getRowIndexBounds(apiRef, visibleSortedRows.length);

      // Per axis, so an invalid index cancels only its own axis and both warnings are emitted.
      const hasInvalidRowIndex = isIndexInvalid(
        'rowIndex',
        rowIndex,
        firstRowIndex,
        lastRowIndex,
        isPaginated,
      );
      const hasInvalidColIndex = isIndexInvalid('colIndex', colIndex, 0, visibleColumns.length - 1);

      const targetRowIndex = hasInvalidRowIndex ? undefined : rowIndex;
      const targetColIndex = hasInvalidColIndex ? undefined : colIndex;
      const rowIndexInVisibleSortedRows =
        targetRowIndex === undefined ? undefined : targetRowIndex - rowIndexLookupOffset;

      logger.debug(`Scrolling to cell at row ${targetRowIndex}, col: ${targetColIndex} `);

      let scrollCoordinates: Partial<GridScrollParams> = {};

      if (targetColIndex !== undefined) {
        const columnPositions = gridColumnPositionsSelector(apiRef);

        let cellWidth: number | undefined;

        if (rowIndexInVisibleSortedRows !== undefined) {
          const rowId = visibleSortedRows[rowIndexInVisibleSortedRows]?.id;
          const cellColSpanInfo = apiRef.current.unstable_getCellColSpanInfo(rowId, targetColIndex);
          if (cellColSpanInfo && !cellColSpanInfo.spannedByColSpan) {
            cellWidth = cellColSpanInfo.cellProps.width;
          }
        }

        if (cellWidth === undefined) {
          cellWidth = visibleColumns[targetColIndex].computedWidth;
        }
        // When using RTL, `scrollLeft` becomes negative, so we must ensure that we only compare values.
        scrollCoordinates.left = scrollIntoView({
          containerSize: dimensions.viewportOuterSize.width,
          scrollPosition: Math.abs(virtualScrollerRef.current?.scrollLeft ?? 0),
          elementSize: cellWidth,
          elementOffset: columnPositions[targetColIndex],
        });
      }

      if (targetRowIndex !== undefined) {
        const rowsMeta = gridRowsMetaSelector(apiRef);
        const elementIndex = targetRowIndex - rowIndexOffset;
        // A row added in the same tick has no position until `rowsMeta` is re-hydrated:
        // leave the vertical scroll alone instead of jumping to the top.
        const elementOffset = RowsMeta.getPosition(rowsMeta, elementIndex);

        if (elementOffset !== undefined) {
          scrollCoordinates.top = scrollIntoView({
            containerSize: dimensions.viewportInnerSize.height,
            scrollPosition: virtualScrollerRef.current?.scrollTop ?? 0,
            elementSize: RowsMeta.getSlotHeight(rowsMeta, elementIndex),
            elementOffset,
          });
        }
      }

      scrollCoordinates = apiRef.current.unstable_applyPipeProcessors(
        'scrollToIndexes',
        scrollCoordinates,
        { rowIndex: targetRowIndex, colIndex: targetColIndex },
      );

      if (
        typeof scrollCoordinates.left !== 'undefined' ||
        typeof scrollCoordinates.top !== 'undefined'
      ) {
        apiRef.current.scroll(scrollCoordinates);
        return true;
      }

      return false;
    },
    [logger, apiRef, virtualScrollerRef],
  );

  const scroll = React.useCallback<GridScrollApi['scroll']>(
    (params: Partial<GridScrollParams>) => {
      if (virtualScrollerRef.current && params.left !== undefined && colRef.current) {
        const direction = isRtl ? -1 : 1;
        colRef.current.scrollLeft = params.left;
        virtualScrollerRef.current.scrollLeft = direction * params.left;
        logger.debug(`Scrolling left: ${params.left}`);
      }
      if (virtualScrollerRef.current && params.top !== undefined) {
        virtualScrollerRef.current.scrollTop = params.top;
        logger.debug(`Scrolling top: ${params.top}`);
      }
      logger.debug(`Scrolling, updating container, and viewport`);
    },
    [virtualScrollerRef, isRtl, colRef, logger],
  );

  const getScrollPosition = React.useCallback<GridScrollApi['getScrollPosition']>(() => {
    if (!virtualScrollerRef?.current) {
      return { top: 0, left: 0 };
    }
    return {
      top: virtualScrollerRef.current.scrollTop,
      left: virtualScrollerRef.current.scrollLeft,
    };
  }, [virtualScrollerRef]);

  const scrollApi: GridScrollApi = {
    scroll,
    scrollToIndexes,
    getScrollPosition,
  };
  useGridApiMethod(apiRef, scrollApi, 'public');
};
