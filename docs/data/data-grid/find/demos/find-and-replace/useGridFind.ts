/**
 * Find and replace (Ctrl+F) for the Data Grid, built on its public API.
 *
 * The find of the browser searches the DOM, and a virtualized grid only renders the rows and
 * the columns that are on screen. This hook splits the work in four parts:
 *
 * 1. SEARCH on the data model: the displayed text of every cell of every filtered row,
 *    rendered or not, inside a collapsed group or not, on the current page or not.
 * 2. NAVIGATION with three methods: expand the groups, change the page, scroll to the cell.
 * 3. HIGHLIGHT on the DOM, for the rendered cells only: `getCellClassName` marks the matching
 *    cells and the CSS Custom Highlight API paints the matching text without changing the DOM,
 *    so the cells with a custom `renderCell` need no opt-in.
 * 4. REPLACE changes the rows like a paste does, and is one step for undo and redo.
 */
import * as React from 'react';
import {
  GRID_ROOT_GROUP_ID,
  createCellEditHistoryHandler,
  createClipboardPasteHistoryHandler,
  createRowEditHistoryHandler,
  gridClasses,
  gridEditRowsStateSelector,
  gridExpandedSortedRowIndexLookupSelector,
  gridFilteredSortedRowEntriesSelector,
  gridFilteredSortedTopLevelRowEntriesSelector,
  gridFocusCellSelector,
  gridPaginationSelector,
  gridRowTreeSelector,
  gridVisibleColumnDefinitionsSelector,
} from '@mui/x-data-grid-premium';
import type {
  DataGridPremiumProps,
  GridApiPremium,
  GridCellParams,
  GridColDef,
  GridEvents,
  GridHistoryEventHandler,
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
 * @param {Element | null} obstacle An element that floats over a top corner of the grid.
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
    // Move the cell out from under the obstacle (the find bar): down if the grid can scroll
    // up, otherwise sideways (the bar is on the left when the direction is right-to-left)
    const cellRect = cell.getBoundingClientRect();
    const obstacleRect = obstacle?.getBoundingClientRect();
    const scroller = cell.closest(`.${gridClasses.virtualScroller}`);
    if (
      scroller &&
      obstacleRect &&
      cellRect.top < obstacleRect.bottom &&
      cellRect.right > obstacleRect.left &&
      cellRect.left < obstacleRect.right
    ) {
      const overlap = obstacleRect.bottom - cellRect.top;
      if (scroller.scrollTop >= overlap) {
        scroller.scrollBy({ top: -overlap });
      } else if (getComputedStyle(scroller).direction === 'rtl') {
        scroller.scrollBy({ left: cellRect.left - obstacleRect.right });
      } else {
        scroller.scrollBy({ left: cellRect.right - obstacleRect.left });
      }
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
// 4. Replace
// ---------------------------------------------------------------------------------------------

/**
 * The row with the matching text of one cell replaced, or `null` when the cell is skipped.
 * The text is replaced in the raw value, the one that the edit field shows, and the new value
 * takes the same path as a pasted one: `isCellEditable()`, the parser of the column, `valueSetter()`.
 */
function replaceInCell(
  apiRef: React.RefObject<GridApiPremium>,
  id: GridRowId,
  row: GridValidRowModel | null,
  column: GridColDef,
  regExp: RegExp,
  replacement: string,
): GridValidRowModel | null {
  const api = apiRef.current;
  if (
    !row ||
    !api.isCellEditable(api.getCellParams(id, column.field)) ||
    // A row with an edit in progress: its save would overwrite the replace, or the replace the edit
    gridEditRowsStateSelector(apiRef)[id] !== undefined
  ) {
    return null;
  }
  const value = api.getRowValue(row, column);
  if (typeof value !== 'string' && typeof value !== 'number') {
    return null; // A date, an object, an empty cell
  }
  const text = String(value).replace(regExp, replacement);
  if (text === String(value)) {
    return null; // The match is in the formatted value only, like the `$` of a price
  }
  // A parser returns `undefined` or `null` for a text that it rejects, like the one of a select
  // column when the text is not one of its options
  const parser = column.pastedValueParser ?? column.valueParser;
  let newValue = parser ? parser(text, row, column, apiRef) : text;
  if (typeof value === 'number' && newValue != null) {
    newValue = text.trim() === '' ? NaN : Number(newValue);
  }
  if (newValue == null || Number.isNaN(newValue)) {
    return null;
  }
  return column.valueSetter
    ? column.valueSetter(newValue as never, row, column, apiRef)
    : { ...row, [column.field]: newValue };
}

/** The undo steps that a replace created, by their `newRows`. */
const replaceSteps = new WeakSet<object>();

/**
 * Undo and redo (Premium): a replace is stored as one step, with the event of a paste.
 * The default handler of the paste drops a step, and the older ones with it, as soon as one
 * of its rows is not on screen. A replace often changes rows in collapsed groups or on other
 * pages, so for its steps this handler only checks that the rows still have the expected values.
 * The `historyEventHandlers` prop replaces the default handlers, hence the two for the edits.
 */
function createFindHistoryHandlers(findApiRef: GridFindApiRef) {
  const apiRef = findApiRef as React.RefObject<GridApiPremium>;
  const pasteHandler = createClipboardPasteHistoryHandler(apiRef);
  const replaceHandler: typeof pasteHandler = {
    ...pasteHandler,
    validate: (step, direction) => {
      if (!replaceSteps.has(step.newRows)) {
        return pasteHandler.validate!(step, direction);
      }
      const expectedRows = direction === 'undo' ? step.newRows : step.oldRows;
      for (const [id, expectedRow] of expectedRows) {
        const row = apiRef.current.getRow(id);
        if (
          !row ||
          Object.keys(expectedRow).some((field) => !Object.is(row[field], expectedRow[field]))
        ) {
          return false;
        }
      }
      return true;
    },
  };
  return {
    cellEditStop: createCellEditHistoryHandler(apiRef),
    rowEditStop: createRowEditHistoryHandler(apiRef),
    clipboardPasteEnd: replaceHandler,
  } as Record<GridEvents, GridHistoryEventHandler>;
}

// ---------------------------------------------------------------------------------------------
// The hook
// ---------------------------------------------------------------------------------------------

export interface GridFindParams {
  /** The function that the Data Grid gets in its `processRowUpdate` prop, if any. */
  processRowUpdate?: DataGridPremiumProps['processRowUpdate'];
}

/** The events after which the displayed text of the cells must be read again. */
const INDEX_EVENTS: GridEvents[] = [
  'rowsSet',
  'sortedRowsSet',
  'filteredRowsSet',
  'columnsChange',
  'columnVisibilityModelChange',
];

export function useGridFind(apiRef: GridFindApiRef, params: GridFindParams = {}) {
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
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const inputRef = React.useRef<HTMLInputElement>(null);
  const barRef = React.useRef<HTMLDivElement>(null);

  const indexRef = React.useRef<FindIndex | null>(null);
  const activeCellRef = React.useRef<GridFindCell | null>(null);
  const lastSearchRef = React.useRef('');
  const afterReplaceRef = React.useRef(false);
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
      // After a replace, take the next one in any case: the cell can still match (`a` → `aa`).
      const anchor = activeCellRef.current ?? previousFocusRef.current.cell;
      const anchorRow = anchor ? index.rowIndexById.get(anchor.id) : undefined;
      const anchorColumn = anchor ? index.columnIndexByField.get(anchor.field) : undefined;
      const afterReplace = afterReplaceRef.current;
      afterReplaceRef.current = false;
      const newActiveIndex = firstMatchFrom(
        newResult.matches,
        (anchorRow === undefined ? 0 : anchorRow * index.columns.length + (anchorColumn ?? 0)) +
          (afterReplace ? 1 : 0),
      );
      const cell = getMatchCell(newResult, newActiveIndex);

      // A new query and a replace move the view to the active match,
      // a data refresh (sort, edit) does not
      const isNewSearch = String(regExp) !== lastSearchRef.current || afterReplace;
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
    // The grid can be unmounted when a replace ends
    if (cell && apiRef.current) {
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
    } else if (previous.element instanceof HTMLElement && previous.element.isConnected) {
      previous.element.focus();
    } else {
      // Both are gone (scrolled away): the element of the grid that Tab would reach
      api?.rootElementRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    }
    activeCellRef.current = null;
    setIsOpen(false);
  };

  // The result of a replace is shown until the next search
  React.useEffect(() => setMessage(''), [isOpen, query, options]);

  /** Replaces the matching text of the cells at these positions of `index.texts`. */
  const replaceCells = async (positions: ArrayLike<number>, replacement: string) => {
    const ref = apiRef as React.RefObject<GridApiPremium>;
    const { index } = result;
    const regExpAll = buildFindRegExp(query, options, true);
    // No other replace while the rows are saved: it would read the rows before they are updated
    if (!ref.current || !index || !regExpAll || pending || saving) {
      return 0;
    }
    // Only a regular expression can use `$1` or `$&` in its replacement
    const text = options.regex ? replacement : replacement.replace(/\$/g, '$$$$');
    const oldRows = new Map<GridRowId, GridValidRowModel>();
    const newRows = new Map<GridRowId, GridValidRowModel>();
    const cellCounts = new Map<GridRowId, number>();

    for (let i = 0; i < positions.length; i += 1) {
      const { id } = index.rows[Math.floor(positions[i] / index.columns.length)];
      const column = index.columns[positions[i] % index.columns.length];
      // A row can have several matching cells
      const row = newRows.get(id) ?? ref.current.getRow(id);
      const newRow = replaceInCell(ref, id, row, column, regExpAll, text);
      if (newRow) {
        oldRows.set(id, oldRows.get(id) ?? row!);
        newRows.set(id, newRow);
        cellCounts.set(id, (cellCounts.get(id) ?? 0) + 1);
      }
    }

    // What `updateRows()` gets: `processRowUpdate()` can return a `{ _action: 'replace', row }` update
    const updates = new Map<GridRowId, GridValidRowModel>(newRows);
    const { processRowUpdate } = params;
    if (processRowUpdate) {
      setSaving(true);
      await Promise.all(
        Array.from(newRows, async ([id, newRow]) => {
          try {
            const update = await processRowUpdate(newRow, oldRows.get(id)!, { rowId: id });
            updates.set(id, update);
            // The undo step stores the row, not the update
            // eslint-disable-next-line no-underscore-dangle
            newRows.set(id, update._action === 'replace' ? update.row : update);
          } catch {
            // The row is rejected: it keeps its values
            updates.delete(id);
            newRows.delete(id);
            oldRows.delete(id);
          }
        }),
      );
      setSaving(false);
      const api = ref.current;
      if (!api) {
        return 0; // The grid was unmounted during the save
      }
      // A row that was edited during the save keeps that edit
      newRows.forEach((_, id) => {
        if (
          gridEditRowsStateSelector(ref)[id] !== undefined ||
          api.getRow(id) !== oldRows.get(id)
        ) {
          updates.delete(id);
          newRows.delete(id);
          oldRows.delete(id);
        }
      });
    }

    let replaced = 0;
    newRows.forEach((_, id) => {
      replaced += cellCounts.get(id)!;
    });
    if (replaced > 0) {
      ref.current.updateRows(Array.from(updates.values()));
      // One step for undo and redo (Premium), see `createFindHistoryHandlers()`
      replaceSteps.add(newRows);
      ref.current.publishEvent('clipboardPasteEnd', { oldRows, newRows, createdRows: new Map() });
    }
    const skipped = positions.length - replaced;
    const cells = `${replaced.toLocaleString()} ${replaced === 1 ? 'cell' : 'cells'}`;
    const reasons = '(read-only, being edited, not text, or rejected)';
    setMessage(
      `Replaced ${cells}${skipped > 0 ? `, skipped ${skipped.toLocaleString()} ${reasons}` : ''}`,
    );
    return replaced;
  };

  const replace = async (replacement: string) => {
    if (activeIndex < 0 || pending || saving) {
      return;
    }
    if ((await replaceCells([result.matches[activeIndex]], replacement)) > 0) {
      // The search that follows the update of the rows goes to the next match
      afterReplaceRef.current = true;
    } else {
      goTo((activeIndex + 1) % count);
    }
  };

  const historyEventHandlers = React.useMemo(() => createFindHistoryHandlers(apiRef), [apiRef]);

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
    /** `true` while the rows of a replace are being saved: `replace()` and `replaceAll()` do nothing. */
    saving,
    next: () => goTo(count === 0 ? -1 : (activeIndex + 1) % count),
    previous: () => goTo(count === 0 ? -1 : (activeIndex - 1 + count) % count),
    /** Replaces the matching text of the active match, then goes to the next match. */
    replace,
    /** Replaces the matching text of every match. */
    replaceAll: (replacement: string) => replaceCells(result.matches, replacement),
    /** The result of the last replace. */
    message,
    /** Pass it to the `getCellClassName` prop of the Data Grid. */
    getCellClassName,
    /** Pass it to the `historyEventHandlers` prop of the Data Grid Premium. */
    historyEventHandlers,
    /** The row of a match, for the scrollbar markers. */
    getMatchRowId: React.useCallback(
      (matchIndex: number) => getMatchCell(result, matchIndex)!.id,
      [result],
    ),
  };
}

export type GridFind = ReturnType<typeof useGridFind>;
