'use client';
import * as React from 'react';
import ownerDocument from '@mui/utils/ownerDocument';
import useLazyRef from '@mui/utils/useLazyRef';
import useLayoutEffect from '@mui/utils/useEnhancedEffect';
import useEventCallback from '@mui/utils/useEventCallback';
import useTimeout from '@mui/utils/useTimeout';
import { throttle } from '@mui/x-internals/throttle';
import { isDeepEqual } from '@mui/x-internals/isDeepEqual';
import { roundToDecimalPlaces } from '@mui/x-internals/math';
import type { Store } from '@base-ui/utils/store';
import { useStore } from '@base-ui/utils/store';
import { useForcedRerendering } from '@base-ui/utils/useForcedRerendering';
import type {
  ColumnsMetaState,
  ColumnWithWidth,
  DimensionsState,
  PinnedColumns,
  RowId,
  RowEntry,
  RowsMetaState,
} from '../models';
import { RowsMeta, Size } from '../models';
import type { BaseState, ParamsWithDefaults } from '../useVirtualizer';

/* eslint-disable import/export, @typescript-eslint/no-redeclare */
/* eslint-disable no-underscore-dangle */

// Max time between hasScrollY flips that still counts as the same render
// chain. Feedback loops (#20539) flip within one browser frame; user-paced
// resize (#22510) flips are separated by ResizeObserver ticks + resizeThrottleMs.
const OSCILLATION_FLIP_WINDOW_MS = 100;

export type DimensionsParams = {
  rowHeight: number;
  headerHeight?: number;
  footerHeight?: number;
  autoHeight?: boolean;
  minimalContentHeight?: number | string;
  scrollbarSize?: number;
};

const EMPTY_DIMENSIONS: DimensionsState = {
  isReady: false,
  root: Size.EMPTY,
  viewportOuterSize: Size.EMPTY,
  viewportInnerSize: Size.EMPTY,
  contentSize: Size.EMPTY,
  minimumSize: Size.EMPTY,
  hasScrollX: false,
  hasScrollY: false,
  scrollbarSize: 0,
  rowWidth: 0,
  rowHeight: 0,
  leftPinnedWidth: 0,
  rightPinnedWidth: 0,
  topContainerHeight: 0,
  bottomContainerHeight: 0,
  autoHeight: false,
  minimalContentHeight: undefined,
};

const selectors = {
  rootSize: (state: BaseState) => state.rootSize,
  dimensions: (state: BaseState) => state.dimensions,
  rowHeight: (state: BaseState) => state.dimensions.rowHeight,
  columnsTotalWidth: (state: BaseState) => state.dimensions.contentSize.width,
  contentHeight: (state: BaseState) => state.dimensions.contentSize.height,
  autoHeight: (state: BaseState) => state.dimensions.autoHeight,
  minimalContentHeight: (state: BaseState) => state.dimensions.minimalContentHeight,
  rowsMeta: (state: BaseState) => state.rowsMeta,
  rowPositions: (state: BaseState) => state.rowsMeta.positions,
  columnsMeta: (state: BaseState) => state.columnsMeta,
  columnPositions: (state: BaseState) => state.columnsMeta.positions,
  needsHorizontalScrollbar: (state: BaseState) =>
    state.dimensions.viewportInnerSize.width > 0 &&
    state.dimensions.contentSize.width > state.dimensions.viewportInnerSize.width,
  needsVerticalScrollbar: (state: BaseState) =>
    state.dimensions.viewportInnerSize.height > 0 &&
    state.dimensions.contentSize.height > state.dimensions.viewportInnerSize.height,
};

export const Dimensions = {
  initialize: initializeState,
  use: useDimensions,
  selectors,
};
export namespace Dimensions {
  export type State = {
    rootSize: Size;
    dimensions: DimensionsState;
    rowsMeta: RowsMetaState;
    columnsMeta: ColumnsMetaState;
    rowHeights: Map<any, any>; // FIXME: typing
  };
  export type API = ReturnType<typeof useDimensions>;
}

// Accumulates the layout of a page's rows, one height at a time. The positions array is only
// built once a row height differs from the previous ones: with uniform heights, the positions
// follow from the row count and total height alone (see `RowsMeta.getPosition`).
// Callers loop themselves rather than pass a height callback: a callback shared by several
// call sites can't be inlined, which measurably slows down the hydration of large pages.
class RowsLayout {
  private rowCount = 0;

  private firstRowHeight = 0;

  private positions: number[] | null = null;

  private totalHeight = 0;

  add(height: number) {
    if (this.rowCount === 0) {
      this.firstRowHeight = height;
    } else if (this.positions === null && height !== this.firstRowHeight) {
      this.positions = uniformPositions(this.rowCount, this.firstRowHeight);
    }
    this.positions?.push(this.totalHeight);
    this.totalHeight += height;
    this.rowCount += 1;
  }

  build() {
    return {
      rowCount: this.rowCount,
      hasUniformRowHeight: this.positions === null,
      positions: this.positions,
      currentPageTotalHeight: this.totalHeight,
    };
  }
}

function initializeState(params: ParamsWithDefaults): Dimensions.State {
  const {
    rowCount,
    rows,
    columns,
    pinnedColumns,
    getRowHeight,
    dimensions: dimensionsParams,
  } = params;
  const { rowHeight, autoHeight, minimalContentHeight, headerHeight, footerHeight } =
    dimensionsParams;

  // Calculate the initial content height and row positions so the
  // initial render gets the correct size.
  let rowsLayout;
  if (getRowHeight && rows.length > 0) {
    const layout = new RowsLayout();
    for (let i = 0; i < rows.length; i += 1) {
      const height = getRowHeight(rows[i]);
      layout.add(typeof height === 'number' ? height : rowHeight);
    }
    rowsLayout = layout.build();
  } else {
    rowsLayout = uniformRows(rowCount, rowHeight);
  }
  const { currentPageTotalHeight } = rowsLayout;

  // Reflect the pinned zone sizes in the container heights at initialization, mirroring
  // `updateDimensions`. The pinned rows' measured height is still 0 in `rowsMeta`
  // below (pinned rows are measured later), so each container height is just its static
  // pinned size.
  const topContainerHeight = headerHeight;
  const bottomContainerHeight = footerHeight;

  const columnsMeta = computeColumnsMeta(columns, pinnedColumns);

  const dimensions = {
    ...EMPTY_DIMENSIONS,
    ...dimensionsParams,
    autoHeight,
    minimalContentHeight,
    leftPinnedWidth: columnsMeta.leftPinnedWidth,
    rightPinnedWidth: columnsMeta.rightPinnedWidth,
    topContainerHeight,
    bottomContainerHeight,
    contentSize: {
      width: columnsMeta.totalWidth,
      height: roundToDecimalPlaces(currentPageTotalHeight, 1),
    },
  };

  const rowsMeta = RowsMeta.create({
    ...rowsLayout,
    topPinnedHeight: 0,
    bottomPinnedHeight: 0,
  });

  const rowHeights = new Map();

  return {
    rootSize: Size.EMPTY,
    dimensions,
    rowsMeta,
    columnsMeta,
    rowHeights,
  };
}

function computeColumnsMeta(
  columns: ColumnWithWidth[],
  pinnedColumns: PinnedColumns | undefined,
): ColumnsMetaState {
  // The pinned columns are the first and last entries of `columns`.
  const pinnedLeftCount = pinnedColumns?.left.length ?? 0;
  const firstPinnedRightIndex = columns.length - (pinnedColumns?.right.length ?? 0);

  const positions: number[] = [];
  let totalWidth = 0;
  let leftPinnedWidth = 0;
  let rightPinnedWidth = 0;

  for (let i = 0; i < columns.length; i += 1) {
    const width = columns[i].computedWidth;
    positions.push(totalWidth);
    totalWidth += width;
    if (i < pinnedLeftCount) {
      leftPinnedWidth += width;
    }
    if (i >= firstPinnedRightIndex) {
      rightPinnedWidth += width;
    }
  }

  return {
    positions,
    totalWidth: roundToDecimalPlaces(totalWidth, 1),
    leftPinnedWidth,
    rightPinnedWidth,
  };
}

function useDimensions(store: Store<BaseState>, params: ParamsWithDefaults, _api: {}) {
  const isFirstSizing = React.useRef(true);

  // Vertical scrollbar oscillation detector. Counts consecutive hasScrollY
  // flips with no row-height change. After 2 flips within
  // OSCILLATION_FLIP_WINDOW_MS it is a layout feedback loop, so hasScrollY is
  // forced off. The counter resets on row-height changes or when the previous
  // flip is older than the window (user-paced resize, not a loop).
  // Two real resizes inside the window look the same as a loop, so once the
  // window has passed the root is re-measured one time with a fresh counter.
  // A stable size gets its scrollbar back; a loop flips again right away and
  // is forced off for good, as that chain of flips already had its recovery.
  // Only vertical scrollbar can oscillate because column widths are never 'auto'.
  // https://github.com/mui/mui-x/issues/20539
  // https://github.com/mui/mui-x/issues/22510
  // https://github.com/mui/mui-x/issues/24469
  const scrollYOscillation = React.useRef({
    counter: 0,
    heights: { content: 0, pinnedTop: 0, pinnedBottom: 0 },
    lastFlipTimestamp: 0,
    isRecovering: false,
    hasRecovered: false,
  });

  // In a layout that grows with its content, the root takes the height of the
  // rows, the pinned rows and the scrollbar fillers, so an update that follows
  // a content change is computed against a root size the browser has not laid
  // out yet. It may then reserve a vertical scrollbar the grown root does not
  // need. The ResizeObserver reports the grown root only after this frame's
  // layout, and its throttled update paints that reservation for the whole
  // throttle window, visible as a flex column jump. After an update that
  // changed a scrollbar reservation, the root is therefore re-measured in the
  // next animation frame, where the laid-out size is available before paint,
  // and the dimensions are updated there, ahead of the throttled update.
  // https://github.com/mui/mui-x/issues/23573
  const rootRemeasureId = React.useRef(0);
  const remeasureRootRef = React.useRef<() => void>(() => {});
  const scheduleRootRemeasure = React.useCallback(() => {
    if (rootRemeasureId.current !== 0 || typeof requestAnimationFrame === 'undefined') {
      return;
    }
    rootRemeasureId.current = requestAnimationFrame(() => {
      rootRemeasureId.current = 0;
      remeasureRootRef.current();
    });
  }, []);

  const scrollYRecoveryTimeout = useTimeout();
  const recoverScrollY = useEventCallback(() => {
    const osc = scrollYOscillation.current;
    osc.isRecovering = true;
    try {
      remeasureRootRef.current();
    } finally {
      osc.isRecovering = false;
    }
  });

  const {
    layout,
    dimensions: { rowHeight, headerHeight, footerHeight },
    onResize,
  } = params;

  const updateDimensions = React.useCallback(
    (firstUpdate?: boolean) => {
      if (firstUpdate) {
        isFirstSizing.current = false;
      }
      if (isFirstSizing.current) {
        return;
      }

      const containerNode = layout.refs.container.current;
      const rootSize = selectors.rootSize(store.state);
      const rowsMeta = selectors.rowsMeta(store.state);
      const columnsMeta = selectors.columnsMeta(store.state);
      const columnsTotalWidth = columnsMeta.totalWidth;

      // All the floating point dimensions should be rounded to .1 decimal places to avoid subpixel rendering issues
      // https://github.com/mui/mui-x/issues/9550#issuecomment-1619020477
      // https://github.com/mui/mui-x/issues/15721
      // Prefer measuring on a virtual-scrollbar widget when the layout exposes
      // one, because its `scrollbar-width` / `::-webkit-scrollbar` styling may
      // differ from the rest of the document and is what actually drives the
      // size we care about for layout math.
      const scrollbarMeasurementNode =
        layout.refs.scrollbarVertical?.current ??
        layout.refs.scrollbarHorizontal?.current ??
        containerNode;
      const scrollbarSize = measureScrollbarSize(
        scrollbarMeasurementNode,
        params.dimensions.scrollbarSize,
      );

      const topContainerHeight = headerHeight + rowsMeta.topPinnedHeight;
      const bottomContainerHeight = footerHeight + rowsMeta.bottomPinnedHeight;

      const contentSize = {
        width: columnsTotalWidth,
        height: roundToDecimalPlaces(rowsMeta.currentPageTotalHeight, 1),
      };

      const prevDimensions = store.state.dimensions;

      let viewportOuterSize: Size;
      let viewportInnerSize: Size;
      let hasScrollX = false;
      let hasScrollY = false;

      if (params.dimensions.autoHeight) {
        hasScrollY = false;
        hasScrollX = Math.round(columnsTotalWidth) > Math.round(rootSize.width);

        viewportOuterSize = {
          width: rootSize.width,
          height: topContainerHeight + bottomContainerHeight + contentSize.height,
        };
        viewportInnerSize = {
          width: Math.max(0, viewportOuterSize.width - (hasScrollY ? scrollbarSize : 0)),
          height: Math.max(0, viewportOuterSize.height - (hasScrollX ? scrollbarSize : 0)),
        };
      } else {
        viewportOuterSize = {
          width: rootSize.width,
          height: rootSize.height,
        };
        viewportInnerSize = {
          width: Math.max(0, viewportOuterSize.width),
          height: Math.max(
            0,
            viewportOuterSize.height - topContainerHeight - bottomContainerHeight,
          ),
        };

        const content = contentSize;
        const container = viewportInnerSize;

        const hasScrollXIfNoYScrollBar = content.width > container.width;
        const hasScrollYIfNoXScrollBar = content.height > container.height;

        if (hasScrollXIfNoYScrollBar || hasScrollYIfNoXScrollBar) {
          hasScrollY = hasScrollYIfNoXScrollBar;
          hasScrollX = content.width + (hasScrollY ? scrollbarSize : 0) > container.width;

          // We recalculate the scroll y to consider the size of the x scrollbar.
          if (hasScrollX) {
            hasScrollY = content.height + scrollbarSize > container.height;
          }
        }

        // Detect vertical scrollbar oscillation — caused by stale rootSize or
        // the horizontal scrollbar's height cascading. See scrollYOscillation.
        {
          const osc = scrollYOscillation.current;
          const heightsChanged =
            rowsMeta.currentPageTotalHeight !== osc.heights.content ||
            rowsMeta.topPinnedHeight !== osc.heights.pinnedTop ||
            rowsMeta.bottomPinnedHeight !== osc.heights.pinnedBottom;

          if (heightsChanged) {
            osc.counter = 0;
            osc.hasRecovered = false;
            osc.heights = {
              content: rowsMeta.currentPageTotalHeight,
              pinnedTop: rowsMeta.topPinnedHeight,
              pinnedBottom: rowsMeta.bottomPinnedHeight,
            };
          }

          if (prevDimensions.isReady && hasScrollY !== prevDimensions.hasScrollY) {
            // performance.now is monotonic; Date.now can jump (NTP, clock change).
            const now = performance.now();
            if (osc.isRecovering) {
              osc.counter = 0;
              osc.hasRecovered = true;
            } else if (now - osc.lastFlipTimestamp > OSCILLATION_FLIP_WINDOW_MS) {
              osc.counter = 0;
              osc.hasRecovered = false;
            }
            osc.lastFlipTimestamp = now;
            if (!heightsChanged) {
              osc.counter += 1;
            }
            if (osc.counter >= 2) {
              hasScrollY = false;
              // Recompute hasScrollX without the vertical scrollbar's width impact,
              // otherwise the cascade (hasScrollY → narrower viewport → hasScrollX)
              // keeps the horizontal scrollbar/filler alive and the root keeps resizing.
              hasScrollX = hasScrollXIfNoYScrollBar;
              if (!osc.hasRecovered) {
                scrollYRecoveryTimeout.start(OSCILLATION_FLIP_WINDOW_MS, recoverScrollY);
              }
            }
          }
        }

        if (hasScrollY) {
          viewportInnerSize.width -= scrollbarSize;
        }
        if (hasScrollX) {
          viewportInnerSize.height -= scrollbarSize;
        }
      }

      if (params.disableHorizontalScroll) {
        hasScrollX = false;
      }

      if (params.disableVerticalScroll) {
        hasScrollY = false;
      }

      const rowWidth = Math.max(
        viewportOuterSize.width,
        columnsTotalWidth + (hasScrollY ? scrollbarSize : 0),
      );

      const minimumSize = {
        width: columnsTotalWidth,
        height: topContainerHeight + contentSize.height + bottomContainerHeight,
      };

      const newDimensions: DimensionsState = {
        isReady: true,
        root: rootSize,
        viewportOuterSize,
        viewportInnerSize,
        contentSize,
        minimumSize,
        hasScrollX,
        hasScrollY,
        scrollbarSize,
        rowWidth,
        rowHeight,
        leftPinnedWidth: columnsMeta.leftPinnedWidth,
        rightPinnedWidth: columnsMeta.rightPinnedWidth,
        topContainerHeight,
        bottomContainerHeight,
        autoHeight: params.dimensions.autoHeight,
        minimalContentHeight: params.dimensions.minimalContentHeight,
      };

      if (isDeepEqual(prevDimensions as any, newDimensions)) {
        return;
      }

      store.update({ dimensions: newDimensions });
      onResize?.(newDimensions.root);

      if (
        newDimensions.hasScrollX !== prevDimensions.hasScrollX ||
        newDimensions.hasScrollY !== prevDimensions.hasScrollY
      ) {
        scheduleRootRemeasure();
      }
    },
    [
      store,
      scheduleRootRemeasure,
      scrollYRecoveryTimeout,
      recoverScrollY,
      layout.refs.container,
      layout.refs.scrollbarHorizontal,
      layout.refs.scrollbarVertical,
      params.dimensions.scrollbarSize,
      params.dimensions.autoHeight,
      params.dimensions.minimalContentHeight,
      params.disableHorizontalScroll,
      params.disableVerticalScroll,
      onResize,
      rowHeight,
      headerHeight,
      footerHeight,
    ],
  );

  const { resizeThrottleMs } = params;
  const updateDimensionCallback = useEventCallback(updateDimensions);
  const debouncedUpdateDimensions = React.useMemo(
    () => (resizeThrottleMs > 0 ? throttle(updateDimensionCallback, resizeThrottleMs) : undefined),
    [resizeThrottleMs, updateDimensionCallback],
  );
  React.useEffect(() => debouncedUpdateDimensions?.clear, [debouncedUpdateDimensions]);

  const remeasureRoot = useEventCallback(() => {
    const node = layout.refs.container.current;
    if (!node || isFirstSizing.current) {
      return;
    }
    const bounds = node.getBoundingClientRect();
    const rootSize = {
      width: roundToDecimalPlaces(bounds.width, 1),
      height: roundToDecimalPlaces(bounds.height, 1),
    };
    if (rootSize.width === 0 && rootSize.height === 0) {
      // The root collapsed (for example `display: none`): keep the last dimensions.
      return;
    }
    store.state.rootSize = rootSize;
    // The observer may have stored this size already, with its update still
    // pending in the throttle. This update supersedes it.
    debouncedUpdateDimensions?.clear();
    updateDimensionCallback();
  });
  remeasureRootRef.current = remeasureRoot;

  useLayoutEffect(
    () => () => {
      if (rootRemeasureId.current !== 0) {
        cancelAnimationFrame(rootRemeasureId.current);
        rootRemeasureId.current = 0;
      }
    },
    [],
  );

  useLayoutEffect(updateDimensions, [updateDimensions]);

  useLayoutEffect(() => {
    store.update({
      dimensions: {
        ...store.state.dimensions,
        autoHeight: params.dimensions.autoHeight,
        minimalContentHeight: params.dimensions.minimalContentHeight,
      },
    });
  }, [store, params.dimensions.autoHeight, params.dimensions.minimalContentHeight]);

  const rowsMeta = useRowsMeta(store, params, updateDimensions);
  const columnsMeta = useColumnsMeta(store, params, updateDimensions);

  return {
    updateDimensions,
    debouncedUpdateDimensions,
    rowsMeta,
    columnsMeta,
  };
}

function useRowsMeta(
  store: Store<BaseState>,
  params: ParamsWithDefaults,
  updateDimensions: Function,
) {
  const heightCache = store.state.rowHeights;

  const { rows, getRowHeight: getRowHeightProp, getRowSpacing, getEstimatedRowHeight } = params;

  const lastMeasuredRowIndex = React.useRef(-1);
  const hasRowWithAutoHeight = React.useRef(false);
  const autoHeightChanged = React.useRef(false);
  const forceRerender = useForcedRerendering();
  const isHeightMetaValid = React.useRef(false);

  const pinnedRows = params.pinnedRows;
  const rowHeight = useStore(store, selectors.rowHeight);

  const getRowHeightEntry = useEventCallback((rowId: RowId) => {
    let entry = heightCache.get(rowId);
    if (entry === undefined) {
      entry = {
        content: store.state.dimensions.rowHeight,
        spacingTop: 0,
        spacingBottom: 0,
        detail: 0,
        autoHeight: false,
        needsFirstMeasurement: true,
      };
      heightCache.set(rowId, entry);
    }
    return entry;
  });

  const { applyRowHeight } = params;
  const processHeightEntry = React.useCallback(
    (row: RowEntry) => {
      // HACK: rowHeight trails behind the most up-to-date value just enough to
      // mess the initial rowsMeta hydration :/
      eslintUseValue(rowHeight);
      const dimensions = selectors.dimensions(store.state);
      const baseRowHeight = dimensions.rowHeight;

      // A new entry was not read by the last render, so its flag change needs no re-render.
      const wasAutoHeight = heightCache.get(row.id)?.autoHeight;
      const entry = getRowHeightEntry(row.id);

      if (!getRowHeightProp) {
        entry.content = baseRowHeight;
        entry.needsFirstMeasurement = false;
        entry.autoHeight = false;
      } else {
        const rowHeightFromUser = getRowHeightProp(row);

        if (rowHeightFromUser === 'auto') {
          if (entry.needsFirstMeasurement) {
            const estimatedRowHeight = getEstimatedRowHeight
              ? getEstimatedRowHeight(row)
              : baseRowHeight;

            // If the row was not measured yet use the estimated row height
            entry.content = estimatedRowHeight ?? baseRowHeight;
          }

          hasRowWithAutoHeight.current = true;
          entry.autoHeight = true;
        } else {
          // Default back to base rowHeight if getRowHeight returns null value.
          entry.content = rowHeightFromUser ?? dimensions.rowHeight;
          entry.needsFirstMeasurement = false;
          entry.autoHeight = false;
        }
      }

      if (getRowSpacing) {
        const spacing = getRowSpacing(row);
        entry.spacingTop = spacing.top ?? 0;
        entry.spacingBottom = spacing.bottom ?? 0;
      } else {
        entry.spacingTop = 0;
        entry.spacingBottom = 0;
      }

      applyRowHeight?.(entry, row);
      if (wasAutoHeight !== undefined && wasAutoHeight !== entry.autoHeight) {
        autoHeightChanged.current = true;
      }

      return entry;
    },
    [
      store,
      heightCache,
      getRowHeightProp,
      getRowHeightEntry,
      getEstimatedRowHeight,
      rowHeight,
      getRowSpacing,
      applyRowHeight,
    ],
  );

  const hydrateRowsMeta = React.useCallback(() => {
    // Without per-row heights, every row has the base height and needs no height entry. Entries
    // left from earlier per-row heights no longer apply.
    const hasPerRowHeights = Boolean(getRowHeightProp || getRowSpacing || applyRowHeight);
    autoHeightChanged.current = !hasPerRowHeights && hasRowWithAutoHeight.current;
    hasRowWithAutoHeight.current = false;
    if (!hasPerRowHeights) {
      heightCache.clear();
    }

    const topPinnedHeight =
      pinnedRows?.top.reduce((acc, row) => {
        const entry = processHeightEntry(row);
        return acc + entry.content + entry.spacingTop + entry.spacingBottom + entry.detail;
      }, 0) ?? 0;

    const bottomPinnedHeight =
      pinnedRows?.bottom.reduce((acc, row) => {
        const entry = processHeightEntry(row);
        return acc + entry.content + entry.spacingTop + entry.spacingBottom + entry.detail;
      }, 0) ?? 0;

    const baseRowHeight = selectors.dimensions(store.state).rowHeight;
    let rowsLayout;
    if (hasPerRowHeights) {
      const layout = new RowsLayout();
      for (let i = 0; i < rows.length; i += 1) {
        const entry = processHeightEntry(rows[i]);
        layout.add(entry.content + entry.spacingTop + entry.spacingBottom + entry.detail);
      }
      rowsLayout = layout.build();
    } else {
      rowsLayout = uniformRows(rows.length, baseRowHeight);
    }

    if (!hasRowWithAutoHeight.current) {
      // No row has height=auto, so all rows are already measured
      lastMeasuredRowIndex.current = Infinity;
    }

    const didHeightsChange =
      topPinnedHeight !== store.state.rowsMeta.topPinnedHeight ||
      bottomPinnedHeight !== store.state.rowsMeta.bottomPinnedHeight ||
      rowsLayout.currentPageTotalHeight !== store.state.rowsMeta.currentPageTotalHeight;

    const rowsMeta = RowsMeta.create({
      ...rowsLayout,
      topPinnedHeight,
      bottomPinnedHeight,
    });

    store.set('rowsMeta', rowsMeta);
    // Rows read the cached height during render, before this layout effect.
    // Switching to or from 'auto' can leave the total height unchanged.
    if (autoHeightChanged.current) {
      forceRerender();
    }
    if (didHeightsChange) {
      updateDimensions();
    }

    isHeightMetaValid.current = true;
  }, [
    store,
    heightCache,
    getRowHeightProp,
    getRowSpacing,
    applyRowHeight,
    pinnedRows,
    rows,
    processHeightEntry,
    forceRerender,
    updateDimensions,
  ]);
  const hydrateRowsMetaLatest = useEventCallback(hydrateRowsMeta);

  const getRowHeight = (rowId: RowId) => {
    return heightCache.get(rowId)?.content ?? selectors.rowHeight(store.state);
  };

  const storeRowHeightMeasurement = (id: RowId, height: number) => {
    const entry = getRowHeightEntry(id);

    const didChange = entry.content !== height;

    entry.needsFirstMeasurement = false;
    entry.content = height;

    isHeightMetaValid.current &&= !didChange;
  };

  const rowHasAutoHeight = (id: RowId) => {
    return heightCache.get(id)?.autoHeight ?? false;
  };

  const getLastMeasuredRowIndex = () => {
    return lastMeasuredRowIndex.current;
  };

  const setLastMeasuredRowIndex = (index: number) => {
    if (hasRowWithAutoHeight.current && index > lastMeasuredRowIndex.current) {
      lastMeasuredRowIndex.current = index;
    }
  };

  const resetRowHeights = () => {
    // Clearing the cache discards the flags of rows that have already rendered.
    const hadAutoHeight = hasRowWithAutoHeight.current;
    heightCache.clear();
    hydrateRowsMeta();
    if (hadAutoHeight || hasRowWithAutoHeight.current) {
      forceRerender();
    }
  };

  const resizeObserver = useLazyRef(() =>
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver((entries) => {
          for (let i = 0; i < entries.length; i += 1) {
            const entry = entries[i];
            const height =
              entry.borderBoxSize && entry.borderBoxSize.length > 0
                ? entry.borderBoxSize[0].blockSize
                : entry.contentRect.height;
            const rowId = (entry.target as any).__mui_id;
            const focusedVirtualRowId = params.focusedVirtualCell?.()?.id;
            if (focusedVirtualRowId === rowId && height === 0) {
              // Focused virtual row has 0 height.
              // We don't want to store it to avoid scroll jumping.
              // https://github.com/mui/mui-x/issues/14726
              return;
            }
            storeRowHeightMeasurement(rowId, height);
          }
          if (!isHeightMetaValid.current) {
            // Avoids "ResizeObserver loop completed with undelivered notifications" error
            requestAnimationFrame(() => {
              hydrateRowsMetaLatest();
            });
          }
        }),
  ).current;

  const observeRowHeight = (element: Element, rowId: RowId) => {
    (element as any).__mui_id = rowId;

    resizeObserver?.observe(element);

    return () => resizeObserver?.unobserve(element);
  };

  // The effect is used to build the rows meta data - currentPageTotalHeight and positions.
  // Because of variable row height this is needed for the virtualization
  useLayoutEffect(() => {
    hydrateRowsMeta();
  }, [hydrateRowsMeta]);

  return {
    getRowHeight,
    setLastMeasuredRowIndex,
    storeRowHeightMeasurement,
    hydrateRowsMeta,
    observeRowHeight,
    rowHasAutoHeight,
    getRowHeightEntry,
    getLastMeasuredRowIndex,
    resetRowHeights,
  };
}

function useColumnsMeta(
  store: Store<BaseState>,
  params: ParamsWithDefaults,
  updateDimensions: Function,
) {
  const { columns, pinnedColumns } = params;

  // Builds the columns meta data: total width, pinned widths and positions.
  const columnsMeta = React.useMemo(
    () => computeColumnsMeta(columns, pinnedColumns),
    [columns, pinnedColumns],
  );

  useLayoutEffect(() => {
    const prevColumnsMeta = store.state.columnsMeta;
    if (prevColumnsMeta === columnsMeta) {
      return;
    }

    const didWidthsChange =
      columnsMeta.totalWidth !== prevColumnsMeta.totalWidth ||
      columnsMeta.leftPinnedWidth !== prevColumnsMeta.leftPinnedWidth ||
      columnsMeta.rightPinnedWidth !== prevColumnsMeta.rightPinnedWidth;

    // New columns often keep their widths and order, for example when only a label changes.
    if (!didWidthsChange && isDeepEqual(prevColumnsMeta.positions, columnsMeta.positions)) {
      return;
    }

    // The dimensions derive from the total and pinned widths. When they change, write the meta
    // without notifying and let `updateDimensions` publish it with them, so that the listeners run
    // once and never see the new columns with the previous dimensions.
    const { dimensions } = store.state;
    if (
      dimensions.isReady &&
      (columnsMeta.totalWidth !== dimensions.contentSize.width ||
        columnsMeta.leftPinnedWidth !== dimensions.leftPinnedWidth ||
        columnsMeta.rightPinnedWidth !== dimensions.rightPinnedWidth)
    ) {
      store.state = { ...store.state, columnsMeta };
      updateDimensions();
      return;
    }

    store.set('columnsMeta', columnsMeta);
  }, [store, columnsMeta, updateDimensions]);

  return columnsMeta;
}

function uniformRows(rowCount: number, rowHeight: number) {
  return {
    rowCount,
    hasUniformRowHeight: true,
    positions: null,
    currentPageTotalHeight: rowCount * rowHeight,
  };
}

function uniformPositions(rowCount: number, rowHeight: number) {
  return Array.from({ length: rowCount }, (_, index) => index * rowHeight);
}

export function observeRootNode(
  node: Element | null,
  store: Store<BaseState>,
  setRootSize: (size: Size) => void,
) {
  if (!node) {
    return undefined;
  }
  const bounds = node.getBoundingClientRect();
  const initialSize = {
    width: roundToDecimalPlaces(bounds.width, 1),
    height: roundToDecimalPlaces(bounds.height, 1),
  };
  if (store.state.rootSize === Size.EMPTY || !Size.equals(initialSize, store.state.rootSize)) {
    setRootSize(initialSize);
  }

  if (typeof ResizeObserver === 'undefined') {
    return undefined;
  }
  const observer = new ResizeObserver(([entry]) => {
    if (!entry) {
      return;
    }
    const rootSize = {
      width: roundToDecimalPlaces(entry.contentRect.width, 1),
      height: roundToDecimalPlaces(entry.contentRect.height, 1),
    };
    if (!Size.equals(rootSize, store.state.rootSize)) {
      setRootSize(rootSize);
    }
  });

  observer.observe(node);

  return () => {
    observer.disconnect();
  };
}

const scrollbarSizeCache = new WeakMap<
  Element,
  { size: number; devicePixelRatio: number; measuredDirectly: boolean }
>();
function measureScrollbarSize(element: Element | null, scrollbarSize: number | undefined) {
  if (scrollbarSize !== undefined) {
    return scrollbarSize;
  }

  if (element === null) {
    return 0;
  }

  const htmlElement = element as HTMLElement;
  const doc = ownerDocument(element);
  const view = doc.defaultView;

  // We don't expect the scrollbar size styles to change, so we can cache the size and reuse it on every dimensions update.
  // The scrollbar size is expected to change when the browser zoom or display scale changes while the element stays mounted, which `devicePixelRatio` reflects.
  // Other layout changes (container resize, row/column updates) keep the same `devicePixelRatio`,
  // so we can reuse the cached size and skip re-measuring the DOM (`getComputedStyle` + forced reflow) on every dimensions update.
  //
  // Only a value measured directly from the element is authoritative: it reflects the real scrollbar, including
  // `::-webkit-scrollbar` pseudo styling that the probe-div fallback can't replicate. A cached probe estimate must
  // not short-circuit here, otherwise it would mask the real size once the element becomes scrollable.
  const devicePixelRatio = view?.devicePixelRatio ?? 1;
  const cached = scrollbarSizeCache.get(element);
  if (
    cached !== undefined &&
    cached.devicePixelRatio === devicePixelRatio &&
    cached.measuredDirectly
  ) {
    return cached.size;
  }

  const computed = view?.getComputedStyle(htmlElement);

  // First, try measuring `element` directly. When `element` is a scroll widget
  // that already has overflowing content (the typical case for the timeline's
  // virtual scrollbars), its rendered scrollbar reflects whatever
  // `scrollbar-width` / `::-webkit-scrollbar` styling is applied to *this*
  // element, which is exactly what we need.
  const canScrollY = computed?.overflowY === 'auto' || computed?.overflowY === 'scroll';
  const canScrollX = computed?.overflowX === 'auto' || computed?.overflowX === 'scroll';
  // A collapsed element cannot render its scrollbar: measuring it directly would
  // return a clamped size (usually 0) and poison the cache as authoritative.
  const hasScrollY =
    canScrollY &&
    htmlElement.scrollHeight > htmlElement.clientHeight &&
    htmlElement.offsetWidth > 0;
  const hasScrollX =
    canScrollX && htmlElement.scrollWidth > htmlElement.clientWidth && htmlElement.offsetHeight > 0;

  // `offsetWidth` / `offsetHeight` include borders, while `clientWidth` /
  // `clientHeight` do not. Subtract borders so direct measurement only returns
  // the scrollbar size.
  const borderWidth =
    parseCSSPixelValue(computed?.borderLeftWidth) + parseCSSPixelValue(computed?.borderRightWidth);
  const borderHeight =
    parseCSSPixelValue(computed?.borderTopWidth) + parseCSSPixelValue(computed?.borderBottomWidth);
  const directSize = Math.max(
    hasScrollY ? htmlElement.offsetWidth - htmlElement.clientWidth - borderWidth : 0,
    hasScrollX ? htmlElement.offsetHeight - htmlElement.clientHeight - borderHeight : 0,
  );

  if (hasScrollY || hasScrollX) {
    const size = Math.max(0, directSize);
    scrollbarSizeCache.set(element, { size, devicePixelRatio, measuredDirectly: true });
    return size;
  }

  // The element isn't scrollable yet, so it can't be measured directly. Reuse a
  // probe estimate cached at the same `devicePixelRatio` to avoid re-running the
  // (expensive) probe on every dimensions update while the element stays
  // non-scrollable. Once it becomes scrollable, the direct measurement above
  // takes over and replaces this estimate.
  if (cached !== undefined && cached.devicePixelRatio === devicePixelRatio) {
    return cached.size;
  }

  // Fall back to a probe div appended to `element`. `scrollbar-width` is not
  // inherited, so copy it from the target element's computed style; otherwise
  // a parent that opts into `scrollbar-width: thin` would still be measured
  // with default scrollbar size.
  const scrollDiv = doc.createElement('div');
  scrollDiv.style.width = '99px';
  scrollDiv.style.height = '99px';
  scrollDiv.style.position = 'absolute';
  scrollDiv.style.overflow = 'scroll';
  if (computed?.scrollbarWidth) {
    scrollDiv.style.scrollbarWidth = computed.scrollbarWidth;
  }
  scrollDiv.className = 'scrollDiv';
  element.appendChild(scrollDiv);
  const size = scrollDiv.offsetWidth - scrollDiv.clientWidth;
  element.removeChild(scrollDiv);

  scrollbarSizeCache.set(element, { size, devicePixelRatio, measuredDirectly: false });

  return size;
}

function parseCSSPixelValue(value: string | undefined) {
  const parsedValue = Number.parseFloat(value ?? '0');
  return Number.isNaN(parsedValue) ? 0 : parsedValue;
}

function eslintUseValue(_: any) {}
