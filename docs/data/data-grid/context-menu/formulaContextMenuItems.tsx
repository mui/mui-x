import * as React from 'react';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import FunctionsIcon from '@mui/icons-material/Functions';
import PinIcon from '@mui/icons-material/Pin';
import {
  gridCellFormulaResultSelector,
  gridColumnFieldsSelector,
  gridComputedColumnDefinitionSelector,
} from '@mui/x-data-grid-premium';
import type {
  GridApiPremium,
  GridRowId,
  GridRowModel,
} from '@mui/x-data-grid-premium';
import type {
  GridContextMenuContext,
  GridContextMenuItem,
} from './useGridContextMenu';

type Context = GridContextMenuContext<GridApiPremium>;
type Item = GridContextMenuItem<GridApiPremium>;

function getFormulaResult(context: Context, id: GridRowId, field: string) {
  return gridCellFormulaResultSelector({ current: context.api }, { id, field });
}

/**
 * Returns `true` when the row stores a formula for the cell that was right-clicked.
 * The cells of a computed column are not formula cells: their formula belongs to the column.
 */
export function isFormulaCell(context: Context) {
  return (
    !context.colDef.computed &&
    getFormulaResult(context, context.id, context.field) !== null
  );
}

export function isComputedCell(context: Context) {
  return context.colDef.computed === true;
}

function isComputedColumnLocked({ api, field }: Context) {
  const definition = gridComputedColumnDefinitionSelector({ current: api }, field);
  return definition?.editable === false;
}

// The target cells that hold a formula with a valid result and can be edited.
function getConvertibleCells(context: Context) {
  const { api, targetCells } = context;
  return targetCells.flatMap(({ id, field }) => {
    const cellParams = api.getCellParams(id, field);
    const result = cellParams.colDef.computed
      ? null
      : getFormulaResult(context, id, field);
    return result?.type === 'value' && api.isCellEditable(cellParams)
      ? [{ id, field, value: result.value }]
      : [];
  });
}

export const editFormulaItem: Item = {
  key: 'editFormula',
  label: 'Edit formula',
  icon: <FunctionsIcon fontSize="small" />,
  visible: isFormulaCell,
  disabled: (context) => !context.isEditable,
  onClick: ({ api, id, field }) => {
    api.startCellEditMode({ id, field });
  },
};

export const copyFormulaItem: Item = {
  key: 'copyFormula',
  label: 'Copy formula',
  visible: isFormulaCell,
  onClick: ({ row, field }) => {
    // The row holds the text of the formula, the cell shows its result.
    navigator.clipboard.writeText(String(row[field]));
  },
};

export const convertFormulaToValueItem: Item = {
  key: 'convertFormulaToValue',
  label: (context) => {
    const count = getConvertibleCells(context).length;
    return count > 1 ? `Convert ${count} formulas to values` : 'Convert to value';
  },
  icon: <PinIcon fontSize="small" />,
  // A formula with an error has no value to keep.
  visible: (context) =>
    isFormulaCell(context) &&
    getFormulaResult(context, context.id, context.field)!.type === 'value',
  disabled: (context) => getConvertibleCells(context).length === 0,
  onClick: (context) => {
    const { api } = context;
    const rows = new Map<GridRowId, GridRowModel>();
    getConvertibleCells(context).forEach(({ id, field, value }) => {
      rows.set(id, { ...(rows.get(id) ?? api.getRow(id)!), [field]: value });
    });
    // Editing a formula cell with its own result keeps the formula, so the rows are
    // updated directly. `updateRows()` does not call `processRowUpdate()` and is not an
    // undo step: also save the rows on your server from here.
    api.updateRows(Array.from(rows.values()));
  },
};

export const editComputedColumnItem: Item = {
  key: 'editComputedColumn',
  // A locked computed column opens in a read-only editor.
  label: (context) =>
    isComputedColumnLocked(context)
      ? 'View computed column'
      : 'Edit computed column',
  icon: <FunctionsIcon fontSize="small" />,
  visible: isComputedCell,
  onClick: ({ api, id, field }) => {
    // A click on a menu item clears the focused cell of the Data Grid. Restore it, so the
    // focus has a cell to return to when the editor closes.
    api.setCellFocus(id, field);
    // The editor previews the formula with the row that was right-clicked.
    api.showComputedColumnEditor(field, { sampleRowId: id });
  },
};

export const addComputedColumnItem: Item = {
  key: 'addComputedColumn',
  label: 'Add computed column',
  icon: <AddIcon fontSize="small" />,
  // The utility columns (checkbox, row number…) are no position for a new column.
  visible: ({ colDef }) => colDef.type !== 'custom' && colDef.type !== 'actions',
  onClick: ({ api, id, field }) => {
    api.setCellFocus(id, field);
    // The new column is inserted right after the column that was right-clicked.
    api.showComputedColumnEditor(null, {
      columnIndex: gridColumnFieldsSelector({ current: api }).indexOf(field) + 1,
    });
  },
};

export const removeComputedColumnItem: Item = {
  key: 'removeComputedColumn',
  label: 'Remove computed column',
  icon: <DeleteIcon fontSize="small" />,
  color: 'error',
  visible: (context) => isComputedCell(context) && !isComputedColumnLocked(context),
  onClick: ({ api, id, field }) => {
    // Move the focus to the previous column, so the keyboard user is not left without a
    // focused cell.
    const fields = api.getVisibleColumns().map((column) => column.field);
    const index = fields.indexOf(field);
    const nextField = fields[index - 1] ?? fields[index + 1];
    // `undoable` makes the removal an undo step, like the same action of the column menu.
    api.removeComputedColumn(field, { undoable: true });
    if (nextField) {
      api.setCellFocus(id, nextField);
    }
  },
};
