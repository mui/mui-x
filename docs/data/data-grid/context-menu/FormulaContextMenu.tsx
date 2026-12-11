import * as React from 'react';
import Snackbar from '@mui/material/Snackbar';
import ContentPasteIcon from '@mui/icons-material/ContentPaste';
import { DataGridPremium, useGridApiRef } from '@mui/x-data-grid-premium';
import type {
  GridApiPremium,
  GridColDef,
  GridComputedColumnsModel,
  GridRowsProp,
} from '@mui/x-data-grid-premium';
import { formulaFeature } from '@mui/x-data-grid-premium/formula';
import { GridContextMenu } from './GridContextMenu';
import { useGridContextMenu } from './useGridContextMenu';
import type {
  GridContextMenuEntry,
  GridContextMenuItem,
} from './useGridContextMenu';
import { copyCellItem, editCellItem, getEditableCells } from './contextMenuItems';
import {
  addComputedColumnItem,
  convertFormulaToValueItem,
  copyFormulaItem,
  editComputedColumnItem,
  editFormulaItem,
  isComputedCell,
  isFormulaCell,
  removeComputedColumnItem,
} from './formulaContextMenuItems';

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

const formatCurrency = (value: unknown) =>
  typeof value === 'number' ? currencyFormatter.format(value) : value;

const columns: GridColDef[] = [
  { field: 'item', headerName: 'Line item', flex: 1, minWidth: 130 },
  {
    field: 'quantity',
    headerName: 'Qty',
    type: 'number',
    width: 60,
    editable: true,
  },
  {
    field: 'unitPrice',
    headerName: 'Unit price',
    type: 'number',
    width: 110,
    editable: true,
    valueFormatter: formatCurrency,
  },
  {
    field: 'total',
    headerName: 'Amount',
    type: 'number',
    width: 120,
    allowFormulas: true,
    editable: true,
    valueFormatter: formatCurrency,
  },
];

const totalFormula = '=quantity * unitPrice';

const rows: GridRowsProp = [
  {
    id: 1,
    item: 'Laptop workstation',
    quantity: 4,
    unitPrice: 1650,
    total: totalFormula,
  },
  {
    id: 2,
    item: 'Ultrawide monitor',
    quantity: 8,
    unitPrice: 420,
    total: totalFormula,
  },
  {
    id: 3,
    item: 'Docking station',
    quantity: 8,
    unitPrice: 185,
    total: totalFormula,
  },
  {
    id: 4,
    item: 'Mechanical keyboard',
    quantity: 8,
    unitPrice: 95,
    total: totalFormula,
  },
  // A plain value in a column that allows formulas.
  { id: 5, item: 'Shipping', quantity: 1, unitPrice: 80, total: 80 },
];

const pinnedRows = {
  bottom: [{ id: 6, item: 'Subtotal', total: '=SUM(COLUMN_VALUES("total"))' }],
};

const computedColumns: GridComputedColumnsModel = [
  {
    // A locked computed column.
    field: 'tax',
    headerName: 'Tax',
    formula: '=ROUND(total * 0.0825, 2)',
    type: 'number',
    numberFormat: { style: 'currency', currency: 'USD' },
    editable: false,
  },
  {
    field: 'totalWithTax',
    headerName: 'With tax',
    formula: '=total + tax',
    type: 'number',
    numberFormat: { style: 'currency', currency: 'USD' },
  },
];

export default function FormulaContextMenu() {
  const apiRef = useGridApiRef();
  const [pasteBlocked, setPasteBlocked] = React.useState(false);

  const items = React.useMemo<GridContextMenuEntry<GridApiPremium>[]>(() => {
    const pasteItem: GridContextMenuItem<GridApiPremium> = {
      key: 'paste',
      label: 'Paste',
      icon: <ContentPasteIcon fontSize="small" />,
      shortcut: 'V',
      disabled: (context) => getEditableCells(context).length === 0,
      onClick: ({ api, id, field }) => {
        navigator.clipboard.readText().then(
          (text) => {
            api.setCellFocus(id, field);
            api.pasteText(text);
          },
          () => setPasteBlocked(true),
        );
      },
    };

    return [
      copyCellItem,
      pasteItem,
      'divider',
      editFormulaItem,
      copyFormulaItem,
      convertFormulaToValueItem,
      {
        ...editCellItem,
        // The formula cells have their own item, and the computed cells are never edited.
        visible: (context) => !isFormulaCell(context) && !isComputedCell(context),
      },
      'divider',
      editComputedColumnItem,
      addComputedColumnItem,
      removeComputedColumnItem,
    ];
  }, []);

  const contextMenu = useGridContextMenu(apiRef, items);

  return (
    <div style={{ height: 400, width: '100%' }}>
      <DataGridPremium
        apiRef={apiRef}
        featureDependencies={{ formula: formulaFeature }}
        rows={rows}
        columns={columns}
        pinnedRows={pinnedRows}
        initialState={{ computedColumns: { model: computedColumns } }}
        cellSelection
        rowSelection={false}
        disablePivoting
        hideFooter
        showCellVerticalBorder
        showColumnVerticalBorder
        {...contextMenu.gridProps}
      />
      <GridContextMenu {...contextMenu.menuProps} />
      <Snackbar
        open={pasteBlocked}
        onClose={() => setPasteBlocked(false)}
        autoHideDuration={5000}
        message="The browser blocked the access to the clipboard. Press Ctrl+V (⌘V on macOS) to paste."
      />
    </div>
  );
}
