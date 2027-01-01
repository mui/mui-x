import * as React from 'react';
import {
  gridClasses,
  gridFilteredSortedRowIdsSelector,
  gridFocusCellSelector,
  gridRowSelectionIdsSelector,
} from '@mui/x-data-grid';
import type {
  DataGridProps,
  GridApi,
  GridApiCommon,
  GridCellCoordinates,
  GridCellParams,
  GridColDef,
  GridEventListener,
  GridRowId,
  GridRowModel,
} from '@mui/x-data-grid';

export interface GridContextMenuContext<Api extends GridApiCommon = GridApi> {
  /** The methods of the Data Grid (`apiRef.current`). */
  api: Api;
  /** The id of the row that was right-clicked. */
  id: GridRowId;
  /** The field of the cell that was right-clicked. */
  field: string;
  /** The row that was right-clicked. */
  row: GridRowModel;
  /** The column of the cell that was right-clicked. */
  colDef: GridColDef;
  /** The value, formatted value, row node… of the cell that was right-clicked. */
  cellParams: GridCellParams;
  /**
   * The selected rows that pass the filters, in the order of the grid.
   * Does not contain the group rows that the grid generates for the row grouping.
   */
  selectedRowIds: GridRowId[];
  /** The selected rows if the target row is one of them, the target row otherwise. */
  targetRowIds: GridRowId[];
  /**
   * The selected cells, in the order of the rows, if the target cell is one of them.
   * The target cell otherwise.
   */
  targetCells: GridCellCoordinates[];
  /** Whether the cell that was right-clicked can be edited. */
  isEditable: boolean;
}

type ContextValue<Api extends GridApiCommon, Value> =
  Value | ((context: GridContextMenuContext<Api>) => Value);

export interface GridContextMenuItem<Api extends GridApiCommon = GridApi> {
  key: string;
  label: ContextValue<Api, string>;
  icon?: React.ReactNode;
  /** The key that triggers the same action together with Ctrl (⌘ on macOS). Display only. */
  shortcut?: ContextValue<Api, string | undefined>;
  color?: 'error';
  // Hidden items are for actions that make no sense for the target.
  visible?: (context: GridContextMenuContext<Api>) => boolean;
  // Disabled items stay visible and focusable.
  disabled?: (context: GridContextMenuContext<Api>) => boolean;
  onClick?: (context: GridContextMenuContext<Api>) => void;
  /** Renders the item as a submenu. */
  children?: GridContextMenuEntry<Api>[];
}

export type GridContextMenuEntry<Api extends GridApiCommon = GridApi> =
  GridContextMenuItem<Api> | 'divider';

export interface GridContextMenuResolvedItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  color?: 'error';
  disabled: boolean;
  onClick?: () => void;
  children?: GridContextMenuResolvedEntry[];
}

export type GridContextMenuResolvedEntry = GridContextMenuResolvedItem | 'divider';

type Target = GridCellCoordinates;

// The cell selection methods of the Data Grid Premium that the hook uses when they exist.
interface CellSelectionApi {
  isCellSelected: (id: GridRowId, field: string) => boolean;
  getSelectedCellsAsArray: () => GridCellCoordinates[];
  setCellSelectionModel: (model: Record<GridRowId, Record<string, boolean>>) => void;
}

type Anchor = Element | { getBoundingClientRect: () => DOMRect };

interface State {
  open: boolean;
  target: Target | null;
  anchor: Anchor | null;
  via: 'pointer' | 'keyboard';
  entries: GridContextMenuResolvedEntry[];
}

export interface GridContextMenuProps {
  open: boolean;
  onClose: () => void;
  anchor: Anchor | null;
  via: 'pointer' | 'keyboard';
  entries: GridContextMenuResolvedEntry[];
  finalFocus: () => HTMLElement | boolean;
  popupRef: React.RefObject<HTMLDivElement | null>;
}

export const contextMenuTargetClassName = 'context-menu-target';

const EDITOR_SELECTOR = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

const gridSx = {
  // Focus is inside the menu while it is open, so the cell loses its focus outline.
  // This keeps the same outline on the cell the menu was opened for.
  [`& .${gridClasses.cell}.${contextMenuTargetClassName}`]: {
    outline: 'solid var(--DataGrid-t-color-interactive-focus) 1px',
    outlineOffset: -1,
    // Keeps the outline inside the border of the selected range.
    '&.Mui-selected': { outlineOffset: -5 },
  },
};

function resolveValue<Api extends GridApiCommon, Value>(
  value: ContextValue<Api, Value>,
  context: GridContextMenuContext<Api>,
): Value {
  return typeof value === 'function'
    ? (value as (context: GridContextMenuContext<Api>) => Value)(context)
    : value;
}

function resolveEntries<Api extends GridApiCommon>(
  entries: GridContextMenuEntry<Api>[],
  context: GridContextMenuContext<Api>,
) {
  const resolved: GridContextMenuResolvedEntry[] = [];
  entries.forEach((entry) => {
    if (entry === 'divider') {
      // No divider at the start, and never two in a row.
      if (resolved.length > 0 && resolved[resolved.length - 1] !== 'divider') {
        resolved.push('divider');
      }
      return;
    }
    if (entry.visible && !entry.visible(context)) {
      return;
    }
    const children = entry.children ? resolveEntries(entry.children, context) : undefined;
    if (children && children.length === 0) {
      return;
    }
    const { onClick } = entry;
    resolved.push({
      key: entry.key,
      label: resolveValue(entry.label, context),
      icon: entry.icon,
      shortcut: resolveValue(entry.shortcut, context),
      color: entry.color,
      disabled: entry.disabled?.(context) ?? false,
      onClick: onClick ? () => onClick(context) : undefined,
      children,
    });
  });
  if (resolved[resolved.length - 1] === 'divider') {
    resolved.pop();
  }
  return resolved;
}

function isContextMenuKey(event: React.KeyboardEvent) {
  return event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
}

function getTargetCells(api: GridApiCommon, target: Target) {
  const { isCellSelected, getSelectedCellsAsArray } = api as Partial<CellSelectionApi>;
  return isCellSelected?.(target.id, target.field) && getSelectedCellsAsArray
    ? getSelectedCellsAsArray()
    : [target];
}

// Like in a spreadsheet, a right-click outside of the selected cells moves the selection
// to the cell. Does nothing when the `cellSelection` prop is off.
function moveCellSelection(api: GridApiCommon, target: Target, colDef: GridColDef) {
  const { isCellSelected, setCellSelectionModel } = api as Partial<CellSelectionApi>;
  // The checkbox, reorder, detail toggle and actions columns are not part of the cell selection.
  const isSelectable = colDef.type !== 'custom' && colDef.type !== 'actions';
  if (isSelectable && !isCellSelected?.(target.id, target.field)) {
    setCellSelectionModel?.({ [target.id]: { [target.field]: true } });
  }
}

/**
 * The browser's own menu is more useful on links, on inputs (spellcheck, paste),
 * on a cell being edited and on selected text.
 */
function wantsNativeMenu(eventTarget: Element, cell: Element) {
  if (eventTarget.closest(`a[href], ${EDITOR_SELECTOR}`)) {
    return true;
  }
  if (cell.classList.contains(gridClasses['cell--editing'])) {
    return true;
  }
  const selection = window.getSelection();
  return Boolean(selection && !selection.isCollapsed && cell.contains(selection.anchorNode));
}

export function useGridContextMenu<Api extends GridApiCommon = GridApi>(
  apiRef: React.RefObject<Api | null>,
  items: GridContextMenuEntry<Api>[],
) {
  const [state, setState] = React.useState<State>({
    open: false,
    target: null,
    anchor: null,
    via: 'pointer',
    entries: [],
  });
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const targetRef = React.useRef<Target | null>(null);
  const itemsRef = React.useRef(items);
  React.useEffect(() => {
    itemsRef.current = items;
  });

  const openMenu = React.useCallback(
    (target: Target, anchor: Anchor, via: State['via']) => {
      const api = apiRef.current!;
      const liveApiRef = apiRef as React.RefObject<Api>;
      const cellParams = api.getCellParams(target.id, target.field);
      const selection = gridRowSelectionIdsSelector(liveApiRef);
      const selectedRowIds = gridFilteredSortedRowIdsSelector(liveApiRef).filter((rowId) => {
        if (!selection.has(rowId)) {
          return false;
        }
        // Selecting all the rows of a group also selects its group row.
        const rowNode = api.getRowNode(rowId);
        return !(rowNode?.type === 'group' && rowNode.isAutoGenerated);
      });
      const context: GridContextMenuContext<Api> = {
        api,
        id: target.id,
        field: target.field,
        row: cellParams.row,
        colDef: cellParams.colDef,
        cellParams,
        selectedRowIds,
        targetRowIds: selectedRowIds.includes(target.id) ? selectedRowIds : [target.id],
        targetCells: getTargetCells(api, target),
        isEditable: api.isCellEditable(cellParams),
      };
      // The items are resolved once, so the menu does not change while it is open.
      const entries = resolveEntries(itemsRef.current, context);
      if (entries.length === 0) {
        // Never open an empty menu.
        return false;
      }
      // Only now, so the selection stays when the browser's own menu opens instead.
      moveCellSelection(api, target, cellParams.colDef);
      targetRef.current = target;
      // Windows fires `contextmenu` after `mouseup`, macOS and Linux on press.
      // Setting the focus here makes the order irrelevant.
      api.setCellFocus(target.id, target.field);
      setState({ open: true, target, anchor, via, entries });
      return true;
    },
    [apiRef],
  );

  const close = React.useCallback(() => {
    setState((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, []);

  const handleRowContextMenu = React.useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      // Touch is not supported: a long press is already used by the touch drag interactions.
      if (window.matchMedia('(pointer: coarse)').matches) {
        return;
      }
      const eventTarget = event.target as Element;
      const row = event.currentTarget;
      const cell = eventTarget.closest(`.${gridClasses.cell}`);
      if (!cell || !row.contains(cell) || wantsNativeMenu(eventTarget, cell)) {
        return;
      }
      const field = cell.getAttribute('data-field');
      // `data-id` is always a string. Go through the row to get the id with its real type.
      const rowModel = apiRef.current!.getRow(row.getAttribute('data-id')!);
      if (!field || !rowModel) {
        return;
      }
      const id = apiRef.current!.getRowId(rowModel);
      const { clientX, clientY } = event;
      const anchor = {
        getBoundingClientRect: () =>
          DOMRect.fromRect({ x: clientX, y: clientY, width: 0, height: 0 }),
      };
      if (openMenu({ id, field }, anchor, 'pointer')) {
        event.preventDefault();
      }
    },
    [apiRef, openMenu],
  );

  const handleCellKeyDown = React.useCallback<GridEventListener<'cellKeyDown'>>(
    (params, event) => {
      if (!isContextMenuKey(event) || params.cellMode === 'edit') {
        return;
      }
      const cell = apiRef.current!.getCellElement(params.id, params.field);
      if (cell && openMenu({ id: params.id, field: params.field }, cell, 'keyboard')) {
        event.preventDefault();
        event.defaultMuiPrevented = true;
      }
    },
    [apiRef, openMenu],
  );

  // For 500 ms after it opens, the menu ignores presses outside of it. A right-click in
  // that window lands on the menu's backdrop (or on the menu itself): close the menu
  // instead of showing the browser's one on top of it.
  React.useEffect(() => {
    if (!state.open) {
      return undefined;
    }
    const handleContextMenu = (event: MouseEvent) => {
      const eventTarget = event.target as Element;
      if (apiRef.current?.rootElementRef?.current?.contains(eventTarget)) {
        // The menu is already closing, the row handler takes this one.
        return;
      }
      event.preventDefault();
      if (!eventTarget.closest('[role="menu"]')) {
        close();
      }
    };
    document.addEventListener('contextmenu', handleContextMenu, true);
    return () => {
      document.removeEventListener('contextmenu', handleContextMenu, true);
    };
  }, [apiRef, close, state.open]);

  // A menu opened with the keyboard must highlight its first item.
  // Workaround for https://github.com/mui/base-ui/issues/6157.
  React.useEffect(() => {
    if (!state.open || state.via !== 'keyboard') {
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      popupRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [state.open, state.via]);

  const finalFocus = React.useCallback(() => {
    const api = apiRef.current;
    const target = targetRef.current;
    if (!api || !target) {
      return true;
    }
    const activeElement = document.activeElement;
    if (
      activeElement &&
      activeElement !== document.body &&
      !activeElement.closest('[role="menu"]')
    ) {
      // The action already moved the focus, for example to the editor it opened.
      return false;
    }
    // If the action removed the target row or column, follow the cell the action focused
    // instead.
    const cell =
      api.getRow(target.id) && api.getColumn(target.field)
        ? target
        : gridFocusCellSelector(apiRef as React.RefObject<Api>);
    const element = cell ? api.getCellElement(cell.id, cell.field) : null;
    if (!cell) {
      return false;
    }
    if (!element) {
      // The action is re-creating the cell, for example because its row is being pinned.
      // Focus the cell once it is back, instead of letting the menu pick another element.
      requestAnimationFrame(() => {
        if (api.getRow(cell.id) && api.getColumn(cell.field)) {
          api.setCellFocus(cell.id, cell.field);
        }
      });
      return false;
    }
    // A click on a menu item is a click outside of the grid, which clears the grid's
    // focused cell. Restore it, or the arrow keys do nothing after the menu closes.
    api.setCellFocus(cell.id, cell.field);
    return element;
  }, [apiRef]);

  const target = state.open ? state.target : null;

  const gridProps = React.useMemo(
    () =>
      ({
        slotProps: { row: { onContextMenu: handleRowContextMenu } },
        onCellKeyDown: handleCellKeyDown,
        getCellClassName: (params) =>
          target && params.id === target.id && params.field === target.field
            ? contextMenuTargetClassName
            : '',
        sx: gridSx,
      }) satisfies Partial<DataGridProps>,
    [handleRowContextMenu, handleCellKeyDown, target],
  );

  const menuProps: GridContextMenuProps = {
    open: state.open,
    onClose: close,
    anchor: state.anchor,
    via: state.via,
    entries: state.entries,
    finalFocus,
    popupRef,
  };

  return { gridProps, menuProps, target };
}
