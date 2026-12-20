/**
 * The type of row rendered in the calendar grid.
 * The rows of the `agenda` type hold a single event each.
 */
export type GridRowType = 'header' | 'day-grid' | 'time-grid' | 'agenda';

/**
 * The coordinates of a cell in the calendar grid.
 */
export interface GridCellCoordinates {
  readonly rowType: GridRowType;
  readonly rowIndex: number;
  readonly columnIndex: number;
}
