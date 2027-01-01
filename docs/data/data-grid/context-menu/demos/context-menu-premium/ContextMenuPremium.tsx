import * as React from 'react';
import Snackbar from '@mui/material/Snackbar';
import EmailIcon from '@mui/icons-material/Email';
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
import type { GridContextMenuEntry } from './useGridContextMenu';
import {
  addComputedColumnItem,
  convertFormulaToValueItem,
  copyCellItem,
  copyCellsWithHeadersItem,
  copyFormulaItem,
  createPasteItem,
  cutCellsItem,
  deleteRowsItem,
  editCellItem,
  editComputedColumnItem,
  editFormulaItem,
  exportItem,
  filterByValueItem,
  groupByColumnItem,
  isComputedCell,
  isFormulaCell,
  pinColumnItem,
  removeComputedColumnItem,
  stopGroupingItem,
  toggleRowExpansionItem,
} from './contextMenuItems';

const currency = { style: 'currency', currency: 'USD' } as const;
const currencyFormatter = new Intl.NumberFormat('en-US', currency);
const formatCurrency = (value: unknown) =>
  typeof value === 'number' ? currencyFormatter.format(value) : value;

const columns: GridColDef[] = [
  { field: 'item', headerName: 'Line item', width: 170 },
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
    width: 95,
    editable: true,
    valueFormatter: formatCurrency,
  },
  {
    field: 'total',
    headerName: 'Amount',
    type: 'number',
    width: 105,
    editable: true,
    allowFormulas: true,
    valueFormatter: formatCurrency,
  },
  { field: 'buyer', headerName: 'Buyer', width: 160 },
  {
    field: 'category',
    headerName: 'Category',
    type: 'singleSelect',
    valueOptions: ['Hardware', 'Accessories', 'Services'],
    width: 120,
    editable: true,
  },
];

const amount = '=quantity * unitPrice';

const rows: GridRowsProp = [
  {
    id: 1,
    item: 'Laptop workstation',
    category: 'Hardware',
    buyer: 'ana@example.com',
    quantity: 4,
    unitPrice: 1650,
    total: amount,
  },
  {
    id: 2,
    item: 'Ultrawide monitor',
    category: 'Hardware',
    buyer: 'ana@example.com',
    quantity: 8,
    unitPrice: 420,
    total: amount,
  },
  {
    id: 3,
    item: 'Docking station',
    category: 'Accessories',
    buyer: 'li@example.com',
    quantity: 8,
    unitPrice: 185,
    total: amount,
  },
  {
    id: 4,
    item: 'Mechanical keyboard',
    category: 'Accessories',
    buyer: 'li@example.com',
    quantity: 8,
    unitPrice: 95,
    total: amount,
  },
  {
    id: 5,
    item: 'Webcam',
    category: 'Accessories',
    buyer: 'sam@example.com',
    quantity: 8,
    unitPrice: 60,
    total: amount,
  },
  {
    id: 6,
    item: 'On-site setup',
    category: 'Services',
    buyer: 'sam@example.com',
    quantity: 2,
    unitPrice: 450,
    total: amount,
  },
  {
    id: 7,
    item: 'Shipping',
    category: 'Services',
    buyer: 'sam@example.com',
    quantity: 1,
    unitPrice: 80,
    total: 80,
  },
];

const pinnedRows = {
  bottom: [
    { id: 'subtotal', item: 'Subtotal', total: '=SUM(COLUMN_VALUES("total"))' },
  ],
};

const computedColumns: GridComputedColumnsModel = [
  {
    field: 'tax',
    headerName: 'Tax',
    formula: '=ROUND(total * 0.0825, 2)',
    type: 'number',
    numberFormat: currency,
    // A locked computed column: the menu can open its editor, but not change or remove it.
    editable: false,
  },
  {
    field: 'totalWithTax',
    headerName: 'With tax',
    formula: '=total + tax',
    type: 'number',
    numberFormat: currency,
  },
];

export default function ContextMenuPremium() {
  // @focus-start @padding 1
  const apiRef = useGridApiRef();
  const [pasteBlocked, setPasteBlocked] = React.useState(false);

  const items = React.useMemo<GridContextMenuEntry<GridApiPremium>[]>(
    () => [
      cutCellsItem,
      copyCellItem,
      copyCellsWithHeadersItem,
      createPasteItem(() => setPasteBlocked(true)),
      'divider',
      editFormulaItem,
      copyFormulaItem,
      convertFormulaToValueItem,
      // An item of the recipe with another `visible` rule.
      {
        ...editCellItem,
        visible: (context) => !isFormulaCell(context) && !isComputedCell(context),
      },
      // A custom item, only shown on the cells of one column.
      {
        key: 'emailBuyer',
        label: ({ row }) => `Send an email to ${row.buyer}`,
        icon: <EmailIcon fontSize="small" />,
        visible: ({ field, row }) => field === 'buyer' && Boolean(row.buyer),
        onClick: ({ row }) => {
          window.location.href = `mailto:${row.buyer}`;
        },
      },
      'divider',
      filterByValueItem,
      pinColumnItem,
      groupByColumnItem,
      stopGroupingItem,
      toggleRowExpansionItem,
      'divider',
      editComputedColumnItem,
      addComputedColumnItem,
      removeComputedColumnItem,
      'divider',
      exportItem,
      'divider',
      deleteRowsItem,
    ],
    [],
  );

  const contextMenu = useGridContextMenu(apiRef, items);

  return (
    <div style={{ height: 520, width: '100%' }}>
      <DataGridPremium
        apiRef={apiRef}
        featureDependencies={{ formula: formulaFeature }}
        rows={rows}
        columns={columns}
        pinnedRows={pinnedRows}
        initialState={{
          computedColumns: { model: computedColumns },
          rowGrouping: { model: ['category'] },
        }}
        groupingColDef={{ width: 150 }}
        defaultGroupingExpansionDepth={-1}
        cellSelection
        checkboxSelection
        disableRowSelectionOnClick
        disablePivoting
        hideFooter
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
  // @focus-end
}
