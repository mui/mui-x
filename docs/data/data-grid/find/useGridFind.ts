/**
 * Find (Ctrl+F) for the Data Grid, built on its public API.
 *
 * The find of the browser searches the DOM, and a virtualized grid only renders the rows and
 * the columns that are on screen. This hook splits the work in three parts:
 *
 * 1. SEARCH on the data model: the displayed text of every cell of every filtered row,
 *    rendered or not, inside a collapsed group or not, on the current page or not.
 * 2. NAVIGATION with three methods: expand the groups, change the page, scroll to the cell.
 * 3. HIGHLIGHT on the DOM, for the rendered cells only: `getCellClassName` marks the matching
 *    cells and the CSS Custom Highlight API paints the matching text without changing the DOM,
 *    so the cells with a custom `renderCell` need no opt-in.
 */
import * as React from 'react';
import {
  GRID_ROOT_GROUP_ID,
  gridExpandedSortedRowIndexLookupSelector,
  gridFilteredSortedRowEntriesSelector,
  gridFilteredSortedTopLevelRowEntriesSelector,
  gridFocusCellSelector,
  gridPaginationSelector,
  gridRowTreeSelector,
  gridVisibleColumnDefinitionsSelector,
} from '@mui/x-data-grid-premium';
import type {
  GridApiPremium,
  GridCellParams,
  GridColDef,
  GridEvents,
  GridRowId,
  GridValidRowModel,
} from '@mui/x-data-grid-premium';

type GridFindApiRef = React.RefObject<GridApiPremium | null>;

export const GRID_FIND_CLASSES = { match: 'gridFind-match', active: 'gridFind-active' };
export const GRID_FIND_HIGHLIGHTS = { match: 'mui-grid-find', active: 'mui-grid-find-active' };

export interface GridFindOptions {
  matchCase: boolean;
  wholeCell: boolean;
  regex: boolean;
}

export interface GridFindCell {
  id: GridRowId;
  field: string;
}

// ---------------------------------------------------------------------------------------------
// 1. Search
// ---------------------------------------------------------------------------------------------

const escapeRegExp = (value: string) => value.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');

function buildFindRegExp(query: string, options: GridFindOptions, global: boolean) {
  if (!query) {
    return null;
  }
  let source = options.regex ? query : escapeRegExp(query);
  if (options.wholeCell) {
    source = `^(?:${source})$`;
  }
  try {
    return new RegExp(source, `${options.matchCase ? '' : 'i'}${global ? 'g' : ''}`);
  } catch {
    return null; // The regular expression of the user is not valid (yet)
  }
}

const NON_SEARCHABLE_FIELDS = new Set(['__check__', '__detail_panel_toggle__', '__reorder__']);

/** The columns whose cells show no text are skipped. Exclude your own columns here. */
const isSearchableColumn = (column: GridColDef) =>
  column.type !== 'actions' &&
  column.type !== 'boolean' &&
  !NON_SEARCHABLE_FIELDS.has(column.field);

/** The displayed text of every cell, in the order of the grid. */
interface FindIndex {
  rows: { id: GridRowId; model: GridValidRowModel }[];
  columns: GridColDef[];
  /** `texts[rowIndex * columns.length + columnIndex]` */
  texts: string[];
  rowIndexById: Map<GridRowId, number>;
  columnIndexByField: Map<string, number>;
}

function buildIndex(apiRef: GridFindApiRef): FindIndex {
  const api = apiRef.current!;
  const rowTree = gridRowTreeSelector(apiRef);
  // "Filtered" and not "expanded": the children of the collapsed groups are searched too
  const rows = gridFilteredSortedRowEntriesSelector(apiRef);
  const columns = gridVisibleColumnDefinitionsSelector(apiRef).filter(isSearchableColumn);
  const texts = new Array<string>(rows.length * columns.length);
  const rowIndexById = new Map<GridRowId, number>();
  const columnIndexByField = new Map<string, number>();
  columns.forEach((column, index) => columnIndexByField.set(column.field, index));

  let position = 0;
  for (let r = 0; r < rows.length; r += 1) {
    const { id, model } = rows[r];
    rowIndexById.set(id, r);
    const nodeType = rowTree[id]?.type;
    for (let c = 0; c < columns.length; c += 1) {
      let value: unknown;
      if (nodeType === 'leaf') {
        // Fast path: no cell params are created
        value = api.getRowFormattedValue(model, columns[c]);
      } else if (nodeType === 'group' || nodeType === 'footer') {
        // The group rows and the aggregation footers have no row model
        value = api.getCellParams(id, columns[c].field).formattedValue;
      }
      texts[position] = value == null ? '' : String(value);
      position += 1;
    }
  }

  return { rows, columns, texts, rowIndexById, columnIndexByField };
}

interface FindResult {
  index: FindIndex | null;
  /** The positions of the matching cells in `index.texts`, in the order of the grid. */
  matches: Int32Array;
  /** `1` at the positions that match, for the O(1) read of `getCellClassName`. */
  flags: Uint8Array;
}

const EMPTY_RESULT: FindResult = {
  index: null,
  matches: new Int32Array(0),
  flags: new Uint8Array(0),
};

function search(index: FindIndex, regExp: RegExp): FindResult {
  const { texts } = index;
  const flags = new Uint8Array(texts.length);
  const matches: number[] = [];
  for (let position = 0; position < texts.length; position += 1) {
    if (texts[position] !== '' && regExp.test(texts[position])) {
      flags[position] = 1;
      matches.push(position);
    }
  }
  return { index, matches: Int32Array.from(matches), flags };
}

function getMatchCell({ index, matches }: FindResult, matchIndex: number): GridFindCell | null {
  if (!index || matchIndex < 0 || matchIndex >= matches.length) {
    return null;
  }
  const position = matches[matchIndex];
  return {
    id: index.rows[Math.floor(position / index.columns.length)].id,
    field: index.columns[position % index.columns.length].field,
  };
}

/** The first match at or after a position of `index.texts`, wrapping to the first one. */
function firstMatchFrom(matches: Int32Array, position: number) {
  if (matches.length === 0) {
    return -1;
  }
  let low = 0;
  let high = matches.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (matches[middle] < position) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low === matches.length ? 0 : low;
}

// ---------------------------------------------------------------------------------------------
// 2. Navigation
// ---------------------------------------------------------------------------------------------

/**
 * Brings a cell into view, even when it is in a collapsed group, on another page,
 * or outside of the rendered rows and columns.
 * @param {Element | null} obstacle An element that floats over the top right corner of the grid.
 */
export function revealCell(
  apiRef: GridFindApiRef,
  { id, field }: GridFindCell,
  obstacle?: Element | null,
) {
  const api = apiRef.current!;

  // Expand the collapsed ancestors, from the top
  const collapsedAncestors: GridRowId[] = [];
  let topLevelId = id;
  const rowTree = gridRowTreeSelector(apiRef);
  let node = rowTree[id];
  while (node && node.parent != null && node.parent !== GRID_ROOT_GROUP_ID) {
    const parent = rowTree[node.parent];
    if (!parent) {
      break;
    }
    if (parent.type === 'group' && !parent.childrenExpanded) {
      collapsedAncestors.unshift(parent.id);
    }
    topLevelId = parent.id;
    node = parent;
  }
  collapsedAncestors.forEach((ancestorId) => api.setRowChildrenExpansion(ancestorId, true));

  // Go to the page of the row. The pages count the top-level rows.
  const pagination = gridPaginationSelector(apiRef);
  if (pagination.enabled && pagination.paginationMode === 'client') {
    const topLevelIndex = gridFilteredSortedTopLevelRowEntriesSelector(apiRef).findIndex(
      (row) => row.id === topLevelId,
    );
    const page = Math.floor(topLevelIndex / pagination.paginationModel.pageSize);
    if (topLevelIndex >= 0 && page !== pagination.paginationModel.page) {
      api.setPage(page);
    }
  }

  // Scroll: the virtualization then renders the row and the column.
  // Right after an expansion or a page change, the scroll container still has its old size
  // and `scrollToIndexes()` does nothing: try again on the next frames, until the cell is there.
  const colIndex = api.getColumnIndex(field);
  let attempts = 0;
  const scroll = () => {
    const rowIndex = gridExpandedSortedRowIndexLookupSelector(apiRef)[id];
    if (!apiRef.current || rowIndex === undefined || colIndex < 0) {
      return;
    }
    api.scrollToIndexes({ rowIndex, colIndex });
    attempts += 1;
    const cell = api.getCellElement(id, field);
    if (!cell) {
      if (attempts < 6) {
        requestAnimationFrame(scroll);
      }
      return;
    }
    // Move the cell out from under the obstacle (the find bar)
    const cellRect = cell.getBoundingClientRect();
    const obstacleRect = obstacle?.getBoundingClientRect();
    if (
      obstacleRect &&
      cellRect.top < obstacleRect.bottom &&
      cellRect.right > obstacleRect.left &&
      cellRect.left < obstacleRect.right
    ) {
      const { top, left } = api.getScrollPosition();
      const overlap = obstacleRect.bottom - cellRect.top;
      api.scroll(
        top >= overlap
          ? { top: top - overlap }
          : { left: left + cellRect.right - obstacleRect.left },
      );
    }
  };
  scroll();
}

// ---------------------------------------------------------------------------------------------
// 3. Highlight
// ---------------------------------------------------------------------------------------------

const supportsHighlights = () =>
  typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';

/** One `Highlight` per name for the whole page: each grid adds and removes its own ranges. */
function getHighlight(name: string) {
  let highlight = CSS.highlights.get(name);
  if (!highlight) {
    highlight = new Highlight();
    CSS.highlights.set(name, highlight);
  }
  return highlight;
}

function collectRanges(cell: Element, regExp: RegExp, ranges: Range[]) {
  // A match can span several text nodes (`<b>Jo</b>hn`): search the joined text
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  const offsets: number[] = [];
  let text = '';
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    nodes.push(node);
    offsets.push(text.length);
    text += node.data;
  }
  if (nodes.length === 0) {
    return;
  }

  const locate = (position: number, isEnd: boolean) => {
    let n = nodes.length - 1;
    while (n > 0 && (isEnd ? offsets[n] >= position : offsets[n] > position)) {
      n -= 1;
    }
    return [nodes[n], position - offsets[n]] as const;
  };

  regExp.lastIndex = 0;
  let match = regExp.exec(text);
  while (match) {
    if (match[0].length === 0) {
      regExp.lastIndex += 1;
    } else {
      const range = new Range();
      range.setStart(...locate(match.index, false));
      range.setEnd(...locate(match.index + match[0].length, true));
      ranges.push(range);
    }
    match = regExp.exec(text);
  }
}

/**
 * Paints the matching text of the rendered cells that have the match class.
 * A `MutationObserver` keeps it in sync with the virtualization, the edits and the re-renders.
 * Without the CSS Custom Highlight API, the cells keep their class and no text is painted.
 */
function useFindHighlight(apiRef: GridFindApiRef, query: string, options: GridFindOptions) {
  React.useEffect(() => {
    const root = apiRef.current?.rootElementRef?.current;
    const regExp = buildFindRegExp(query, options, true);
    if (!root || !regExp || !supportsHighlights()) {
      return undefined;
    }

    const highlights = [
      getHighlight(GRID_FIND_HIGHLIGHTS.match),
      getHighlight(GRID_FIND_HIGHLIGHTS.active),
    ];
    let ranges: Range[][] = [[], []];
    const clear = () =>
      ranges.forEach((list, i) => list.forEach((range) => highlights[i].delete(range)));
    const update = () => {
      clear();
      ranges = [[], []];
      root.querySelectorAll(`.${GRID_FIND_CLASSES.match}`).forEach((cell) => {
        const isActive = cell.classList.contains(GRID_FIND_CLASSES.active);
        collectRanges(cell, regExp, ranges[isActive ? 1 : 0]);
      });
      ranges.forEach((list, i) => list.forEach((range) => highlights[i].add(range)));
    };

    const observer = new MutationObserver(update);
    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class'],
    });
    update();

    return () => {
      observer.disconnect();
      clear();
    };
  }, [apiRef, query, options]);
}

// ---------------------------------------------------------------------------------------------
// The hook
// ---------------------------------------------------------------------------------------------

/** The events after which the displayed text of the cells must be read again. */
const INDEX_EVENTS: GridEvents[] = [
  'rowsSet',
  'sortedRowsSet',
  'filteredRowsSet',
  'columnsChange',
  'columnVisibilityModelChange',
];

export function useGridFind(apiRef: GridFindApiRef) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [options, setOptions] = React.useState<GridFindOptions>({
    matchCase: false,
    wholeCell: false,
    regex: false,
  });
  const [dataVersion, setDataVersion] = React.useState(0);
  const [result, setResult] = React.useState(EMPTY_RESULT);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [pending, setPending] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const barRef = React.useRef<HTMLDivElement>(null);

  const indexRef = React.useRef<FindIndex | null>(null);
  const activeCellRef = React.useRef<GridFindCell | null>(null);
  const lastSearchRef = React.useRef('');
  // What had the focus before the find bar opened
  const previousFocusRef = React.useRef<{ cell: GridFindCell | null; element: Element | null }>({
    cell: null,
    element: null,
  });

  // The index only lives while the find bar is open
  React.useEffect(() => {
    const api = apiRef.current;
    if (!isOpen || !api) {
      indexRef.current = null;
      return undefined;
    }
    const invalidate = () => {
      indexRef.current = null;
      setDataVersion((version) => version + 1);
    };
    const cleanups = INDEX_EVENTS.map((eventName) => api.subscribeEvent(eventName, invalidate));
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [apiRef, isOpen]);

  const regExp = React.useMemo(() => buildFindRegExp(query, options, false), [query, options]);

  React.useEffect(() => {
    if (!isOpen || !regExp || !apiRef.current) {
      setResult(EMPTY_RESULT);
      setActiveIndex(-1);
      setPending(false);
      lastSearchRef.current = '';
      return undefined;
    }

    setPending(true);
    const timeout = setTimeout(() => {
      indexRef.current ??= buildIndex(apiRef);
      const index = indexRef.current;
      const newResult = search(index, regExp);

      // Keep the active match if it still matches, otherwise take the next one.
      // The first search starts from the cell that had the focus.
      const anchor = activeCellRef.current ?? previousFocusRef.current.cell;
      const anchorRow = anchor ? index.rowIndexById.get(anchor.id) : undefined;
      const anchorColumn = anchor ? index.columnIndexByField.get(anchor.field) : undefined;
      const newActiveIndex = firstMatchFrom(
        newResult.matches,
        anchorRow === undefined ? 0 : anchorRow * index.columns.length + (anchorColumn ?? 0),
      );
      const cell = getMatchCell(newResult, newActiveIndex);

      // A new query moves the view to the active match, a data refresh (sort, edit) does not
      const isNewSearch = String(regExp) !== lastSearchRef.current;
      lastSearchRef.current = String(regExp);

      setResult(newResult);
      setActiveIndex(newActiveIndex);
      setPending(false);
      if (cell) {
        activeCellRef.current = cell;
        if (isNewSearch) {
          revealCell(apiRef, cell, barRef.current);
        }
      }
    }, 120);

    return () => clearTimeout(timeout);
  }, [apiRef, isOpen, regExp, dataVersion]);

  const count = result.matches.length;

  const goTo = (matchIndex: number) => {
    const cell = getMatchCell(result, matchIndex);
    if (cell) {
      activeCellRef.current = cell;
      setActiveIndex(matchIndex);
      revealCell(apiRef, cell, barRef.current);
    }
  };

  const open = () => {
    if (!isOpen) {
      previousFocusRef.current = {
        cell: gridFocusCellSelector(apiRef),
        element: document.activeElement,
      };
      setIsOpen(true);
    }
    // Also when the bar is already open: Ctrl+F from a cell goes back to the input
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  };

  const close = () => {
    // Hand the focus back: to the active match, or to what had it before the bar opened
    const api = apiRef.current;
    const previous = previousFocusRef.current;
    const cell = getMatchCell(result, activeIndex) ?? previous.cell;
    const cellElement = cell && api?.getCellElement(cell.id, cell.field);
    if (cell && cellElement) {
      api!.setCellFocus(cell.id, cell.field);
      // `setCellFocus()` does not move the focus when the grid already has this cell as focused
      cellElement.focus({ preventScroll: true });
    } else if (previous.element instanceof HTMLElement) {
      previous.element.focus();
    }
    activeCellRef.current = null;
    setIsOpen(false);
  };

  const activePosition = activeIndex >= 0 ? result.matches[activeIndex] : -1;

  // The grid only reads the class of its rendered cells again when this function changes
  const getCellClassName = React.useCallback(
    (params: GridCellParams) => {
      const { index, flags } = result;
      const rowIndex = index?.rowIndexById.get(params.id);
      const columnIndex = index?.columnIndexByField.get(params.field);
      if (!index || rowIndex === undefined || columnIndex === undefined) {
        return '';
      }
      const position = rowIndex * index.columns.length + columnIndex;
      if (flags[position] !== 1) {
        return '';
      }
      return position === activePosition
        ? `${GRID_FIND_CLASSES.match} ${GRID_FIND_CLASSES.active}`
        : GRID_FIND_CLASSES.match;
    },
    [result, activePosition],
  );

  useFindHighlight(apiRef, isOpen ? query : '', options);

  return {
    apiRef,
    isOpen,
    open,
    close,
    inputRef,
    barRef,
    query,
    setQuery,
    options,
    setOptions,
    /** The number of matching cells. */
    count,
    /** The position of the active match in the matches, `-1` when there is none. */
    activeIndex,
    /** `true` when the regular expression of the user is not valid. */
    invalidQuery: query !== '' && !regExp,
    /** `true` while a search is scheduled. */
    pending,
    next: () => goTo(count === 0 ? -1 : (activeIndex + 1) % count),
    previous: () => goTo(count === 0 ? -1 : (activeIndex - 1 + count) % count),
    /** Pass it to the `getCellClassName` prop of the Data Grid. */
    getCellClassName,
    /** The row of a match, for the scrollbar markers. */
    getMatchRowId: React.useCallback(
      (matchIndex: number) => getMatchCell(result, matchIndex)!.id,
      [result],
    ),
  };
}

export type GridFind = ReturnType<typeof useGridFind>;
