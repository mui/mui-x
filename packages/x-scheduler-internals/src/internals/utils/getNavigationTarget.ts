import type { GridRowType, GridCellCoordinates } from '../../models/calendarGrid';

export const DEFAULT_ROW_TYPES: GridRowType[] = ['header', 'day-grid', 'time-grid'];

export interface NavigationOptions {
  /** The total number of columns in the current row. */
  columnCount: number;
  /** The ordered list of row types that are rendered in the grid. */
  rowTypes: GridRowType[];
  /** The number of rows for each row type. Defaults to 1 for unspecified types. */
  rowsPerType: Partial<Record<GridRowType, number>>;
  /** Whether the grid is right-to-left, in which case ArrowLeft and ArrowRight are swapped. */
  isRtl: boolean;
  /**
   * Whether Ctrl (or Command) is pressed, in which case Home and End move to the first and the
   * last cell of the grid instead of the row.
   * Ignored in the rows of the agenda, where Home and End always move in the whole grid.
   * @default false
   */
  ctrlKey?: boolean;
}

function getRowCount(
  rowsPerType: Partial<Record<GridRowType, number>>,
  rowType: GridRowType,
): number {
  return rowsPerType[rowType] ?? 1;
}

/**
 * Computes the target cell coordinates for a given arrow, Home or End key press.
 * Returns `null` if navigation is not possible (e.g., ArrowUp on the header row).
 */
export function getNavigationTarget(
  key: string,
  rowType: GridRowType,
  rowIndex: number,
  columnIndex: number,
  options: NavigationOptions,
): GridCellCoordinates | null {
  const { columnCount, rowTypes, rowsPerType, isRtl } = options;
  // A row of the agenda holds a single event, so Home and End move to the first and the last one.
  const ctrlKey = options.ctrlKey === true || rowType === 'agenda';
  const previousColumnKey = isRtl ? 'ArrowRight' : 'ArrowLeft';
  const nextColumnKey = isRtl ? 'ArrowLeft' : 'ArrowRight';

  switch (key) {
    case previousColumnKey:
      return columnIndex > 0 ? { rowType, rowIndex, columnIndex: columnIndex - 1 } : null;
    case nextColumnKey:
      return columnIndex < columnCount - 1
        ? { rowType, rowIndex, columnIndex: columnIndex + 1 }
        : null;
    case 'ArrowDown': {
      // First, try to move to the next row within the same row type
      if (rowIndex < getRowCount(rowsPerType, rowType) - 1) {
        return { rowType, rowIndex: rowIndex + 1, columnIndex };
      }
      // Otherwise, move to the first row of the next row type
      const typeIndex = rowTypes.indexOf(rowType);
      if (typeIndex >= 0 && typeIndex < rowTypes.length - 1) {
        return { rowType: rowTypes[typeIndex + 1], rowIndex: 0, columnIndex };
      }
      return null;
    }
    case 'ArrowUp': {
      // First, try to move to the previous row within the same row type
      if (rowIndex > 0) {
        return { rowType, rowIndex: rowIndex - 1, columnIndex };
      }
      // Otherwise, move to the last row of the previous row type
      const typeIndex = rowTypes.indexOf(rowType);
      if (typeIndex > 0) {
        const prevRowType = rowTypes[typeIndex - 1];
        return {
          rowType: prevRowType,
          rowIndex: getRowCount(rowsPerType, prevRowType) - 1,
          columnIndex,
        };
      }
      return null;
    }
    case 'Home':
      return ctrlKey
        ? { rowType: rowTypes[0], rowIndex: 0, columnIndex: 0 }
        : { rowType, rowIndex, columnIndex: 0 };
    case 'End': {
      if (!ctrlKey) {
        return { rowType, rowIndex, columnIndex: columnCount - 1 };
      }
      const lastRowType = rowTypes[rowTypes.length - 1];
      return {
        rowType: lastRowType,
        rowIndex: getRowCount(rowsPerType, lastRowType) - 1,
        columnIndex: columnCount - 1,
      };
    }
    default:
      return null;
  }
}
