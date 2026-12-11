import { gridClasses } from '../constants/gridClasses';
import type { GridPrivateApiCommunity } from '../models/api/gridApiCommunity';
import type { GridRowId } from '../models/gridRows';
import { isEventFromPreMountedEditor } from './cellEditor';

export function isOverflown(element: Element): boolean {
  return element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth;
}

export function findParentElementFromClassName(elem: Element, className: string): Element | null {
  return elem.closest(`.${className}`);
}

// TODO, eventually replaces this function with CSS.escape, once available in jsdom, either added manually or built in
// https://github.com/jsdom/jsdom/issues/1550#issuecomment-236734471
export function escapeOperandAttributeSelector(operand: string): string {
  return operand.replace(/["\\]/g, '\\$&');
}

export function getGridColumnHeaderElement(root: Element, field: string) {
  return root.querySelector<HTMLDivElement>(
    `[role="columnheader"][data-field="${escapeOperandAttributeSelector(field)}"]`,
  );
}
function getGridRowElementSelector(id: GridRowId): string {
  return `.${gridClasses.row}[data-id="${escapeOperandAttributeSelector(String(id))}"]`;
}

export function getGridRowElement(root: Element, id: GridRowId) {
  return root.querySelector<HTMLDivElement>(getGridRowElementSelector(id));
}

export function getGridCellElement(root: Element, { id, field }: { id: GridRowId; field: string }) {
  const rowSelector = getGridRowElementSelector(id);
  const cellSelector = `.${gridClasses.cell}[data-field="${escapeOperandAttributeSelector(
    field,
  )}"]`;
  const selector = `${rowSelector} ${cellSelector}`;
  return root.querySelector<HTMLDivElement>(selector);
}

// https://www.abeautifulsite.net/posts/finding-the-active-element-in-a-shadow-root/
export const getActiveElement = (root: Document | ShadowRoot = document): Element | null => {
  const activeEl = root.activeElement;

  if (!activeEl) {
    return null;
  }

  if (activeEl.shadowRoot) {
    return getActiveElement(activeEl.shadowRoot);
  }

  return activeEl;
};

/**
 * Calls `callback` when a `focusout` event moves the focus out of the root for good.
 * Moving the focused row or column blurs it until React restores the focus, so the check waits.
 * @param {Element} root The element that the focus leaves.
 * @param {FocusEvent} event The `focusout` event.
 * @param {() => void} callback Called when the focus is still outside of the root.
 */
export function onFocusLeave(root: Element, event: FocusEvent, callback: () => void) {
  if (root.contains(event.relatedTarget as Node | null)) {
    return;
  }
  setTimeout(() => {
    // An unmounted root has nothing left to update.
    // Inside a shadow root, `document.activeElement` is the shadow host.
    if (root.isConnected && !root.contains(getActiveElement(root.ownerDocument))) {
      callback();
    }
  });
}

export function isEventTargetInPortal(event: React.SyntheticEvent) {
  if (
    // The target is not an element when triggered by a Select inside the cell
    // See https://github.com/mui/material-ui/issues/10534
    (event.target as any).nodeType === 1 &&
    !event.currentTarget.contains(event.target as Element)
  ) {
    return true;
  }
  return false;
}

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/**
 * Checks if the event target is an element the user can type or paste text into,
 * for example a text field rendered inside a cell.
 */
export function isEventTargetTextEntryElement(event: React.SyntheticEvent | Event) {
  const target = event.target as HTMLElement | null;
  // The pre-mounted editor (`imeFastEdit`) stands in for the cell, so the grid handles its keys.
  if (!target || target.nodeType !== 1 || isEventFromPreMountedEditor(event)) {
    return false;
  }
  if (target.tagName === 'INPUT') {
    const input = target as HTMLInputElement;
    return !input.readOnly && !NON_TEXT_INPUT_TYPES.has(input.type);
  }
  if (target.tagName === 'TEXTAREA') {
    return !(target as HTMLTextAreaElement).readOnly;
  }
  return target.isContentEditable === true;
}

/**
 * Checks if the event is a React event. `publishEvent()` can be called with any object.
 */
export function isSyntheticEvent(event: any): event is React.SyntheticEvent {
  return event.isPropagationStopped !== undefined;
}

/**
 * Checks if the event target is content of a cell or a header that keeps its keys:
 * a text field, a native select, or an element rendered in a portal, like a menu.
 */
export function isEventTargetCellContent(event: React.SyntheticEvent) {
  return (
    isEventTargetInPortal(event) ||
    isEventTargetTextEntryElement(event) ||
    (event.target as HTMLElement).tagName === 'SELECT'
  );
}

/**
 * Checks if a key press in a cell or a header belongs to its content instead of to a grid shortcut:
 * a key that the content already handled, like `Alt+ArrowDown` opening a Select,
 * or a key pressed in the content that keeps its keys (see `isEventTargetCellContent`).
 * Call it from the cell or header `keydown` handler, so `currentTarget` is the cell or the header.
 * The keyboard navigation prevents the default of the navigation keys, so after it,
 * only `isEventTargetCellContent` can tell if they belong to the content.
 */
export function isEventForCellContent(event: React.SyntheticEvent) {
  return (
    (event.defaultPrevented && event.target !== event.currentTarget) ||
    isEventTargetCellContent(event)
  );
}

export function getFieldFromHeaderElem(colCellEl: Element): string {
  return colCellEl.getAttribute('data-field')!;
}

export function findHeaderElementFromField(elem: Element, field: string): HTMLDivElement {
  return elem.querySelector(`[data-field="${escapeOperandAttributeSelector(field)}"]`)!;
}

export function getFieldsFromGroupHeaderElem(colCellEl: Element): string[] {
  return colCellEl.getAttribute('data-fields')!.slice(2, -2).split('-|-');
}

export function findGroupHeaderElementsFromField(elem: Element, field: string): Element[] {
  return Array.from(
    elem.querySelectorAll<HTMLDivElement>(
      `[data-fields*="|-${escapeOperandAttributeSelector(field)}-|"]`,
    ) ?? [],
  );
}

export function findGridCellElementsFromCol(col: HTMLElement, api: GridPrivateApiCommunity) {
  const root = findParentElementFromClassName(col, gridClasses.root);
  if (!root) {
    throw new Error('MUI X: The root element is not found.');
  }

  const ariaColIndex = col.getAttribute('aria-colindex');
  if (!ariaColIndex) {
    return [];
  }

  const colIndex = Number(ariaColIndex) - 1;
  const cells: Element[] = [];

  if (!api.virtualScrollerRef?.current) {
    return [];
  }

  queryRows(api).forEach((rowElement) => {
    const rowId = rowElement.getAttribute('data-id');
    if (!rowId) {
      return;
    }

    let columnIndex = colIndex;

    const cellColSpanInfo = api.unstable_getCellColSpanInfo(rowId, colIndex);
    if (cellColSpanInfo && cellColSpanInfo.spannedByColSpan) {
      columnIndex = cellColSpanInfo.leftVisibleCellIndex;
    }
    const cell = rowElement.querySelector(`[data-colindex="${columnIndex}"]`);
    if (cell) {
      cells.push(cell);
    }
  });

  return cells;
}

export function findGridElement(api: GridPrivateApiCommunity, klass: keyof typeof gridClasses) {
  return api.rootElementRef.current!.querySelector(`.${gridClasses[klass]}`)! as HTMLElement;
}

const findPinnedCells = ({
  api,
  colIndex,
  position,
  filterFn,
}: {
  api: GridPrivateApiCommunity;
  colIndex: number | null;
  position: 'left' | 'right';
  filterFn: (colIndex: number) => boolean;
}) => {
  if (colIndex === null) {
    return [];
  }

  const cells: HTMLElement[] = [];

  queryRows(api).forEach((rowElement) => {
    const rowId = rowElement.getAttribute('data-id');
    if (!rowId) {
      return;
    }

    rowElement
      .querySelectorAll(
        `.${gridClasses[position === 'left' ? 'cell--pinnedLeft' : 'cell--pinnedRight']}`,
      )
      .forEach((cell) => {
        const currentColIndex = parseCellColIndex(cell);
        if (currentColIndex !== null && filterFn(currentColIndex)) {
          cells.push(cell as HTMLElement);
        }
      });
  });

  return cells;
};

export function findLeftPinnedCellsAfterCol(
  api: GridPrivateApiCommunity,
  col: HTMLElement,
  isRtl: boolean,
) {
  const colIndex = parseCellColIndex(col);
  return findPinnedCells({
    api,
    colIndex,
    position: isRtl ? 'right' : 'left',
    filterFn: (index) => (isRtl ? index < colIndex! : index > colIndex!),
  });
}

export function findRightPinnedCellsBeforeCol(
  api: GridPrivateApiCommunity,
  col: HTMLElement,
  isRtl: boolean,
) {
  const colIndex = parseCellColIndex(col);
  return findPinnedCells({
    api,
    colIndex,
    position: isRtl ? 'left' : 'right',
    filterFn: (index) => (isRtl ? index > colIndex! : index < colIndex!),
  });
}

const findPinnedHeaders = ({
  api,
  colIndex,
  position,
  filterFn,
}: {
  api: GridPrivateApiCommunity;
  colIndex: number | null;
  position: 'left' | 'right';
  filterFn: (colIndex: number, element: Element) => boolean;
}) => {
  if (!api.columnHeadersContainerRef?.current) {
    return [];
  }
  if (colIndex === null) {
    return [];
  }

  const elements: HTMLElement[] = [];
  api.columnHeadersContainerRef.current
    .querySelectorAll(
      `.${gridClasses[position === 'left' ? 'columnHeader--pinnedLeft' : 'columnHeader--pinnedRight']}`,
    )
    .forEach((element) => {
      const currentColIndex = parseCellColIndex(element);
      if (currentColIndex !== null && filterFn(currentColIndex, element)) {
        elements.push(element as HTMLElement);
      }
    });
  return elements;
};

export function findLeftPinnedHeadersAfterCol(
  api: GridPrivateApiCommunity,
  col: HTMLElement,
  isRtl: boolean,
) {
  const colIndex = parseCellColIndex(col);
  return findPinnedHeaders({
    api,
    position: isRtl ? 'right' : 'left',
    colIndex,
    filterFn: (index) => (isRtl ? index < colIndex! : index > colIndex!),
  });
}

export function findRightPinnedHeadersBeforeCol(
  api: GridPrivateApiCommunity,
  col: HTMLElement,
  isRtl: boolean,
) {
  const colIndex = parseCellColIndex(col);
  return findPinnedHeaders({
    api,
    position: isRtl ? 'left' : 'right',
    colIndex,
    filterFn: (index, element) => {
      if (element.classList.contains(gridClasses['columnHeader--last'])) {
        return false;
      }
      return isRtl ? index > colIndex! : index < colIndex!;
    },
  });
}

export function findGridHeader(api: GridPrivateApiCommunity, field: string) {
  const headers = api.columnHeadersContainerRef!.current!;
  return headers.querySelector(
    `:scope > div > [data-field="${escapeOperandAttributeSelector(field)}"][role="columnheader"]`,
  );
}

export function findGridHeaderFilter(api: GridPrivateApiCommunity, field: string) {
  const headers = api.columnHeadersContainerRef!.current!;
  return headers.querySelector(
    `:scope > .${gridClasses.headerFilterRow} > [data-field="${escapeOperandAttributeSelector(field)}"]`,
  );
}

export function findGridCells(api: GridPrivateApiCommunity, field: string) {
  const container = api.virtualScrollerRef!.current!;
  return Array.from(
    container.querySelectorAll(
      `:scope > div > div > div > div > [data-field="${escapeOperandAttributeSelector(field)}"]:is([role="gridcell"], [role="rowheader"])`,
    ),
  );
}

function queryRows(api: GridPrivateApiCommunity) {
  return api.virtualScrollerRef.current!.querySelectorAll(
    // Use > to ignore rows from nested Data Grids (for example in detail panel)
    `:scope > div > div > div > .${gridClasses.row},
     :scope > div > div > div > div > .${gridClasses.row}`,
  );
}

function parseCellColIndex(col: Element) {
  const ariaColIndex = col.getAttribute('aria-colindex');
  if (!ariaColIndex) {
    return null;
  }
  return Number(ariaColIndex) - 1;
}
