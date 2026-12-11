import * as React from 'react';
import ArchiveIcon from '@mui/icons-material/Archive';
import FlagIcon from '@mui/icons-material/Flag';
import MailIcon from '@mui/icons-material/Mail';
import { DataGrid, useGridApiRef } from '@mui/x-data-grid';
import type { GridColDef } from '@mui/x-data-grid';
import { GridContextMenu } from './GridContextMenu';
import { useGridContextMenu } from './useGridContextMenu';
import type { GridContextMenuEntry } from './useGridContextMenu';
import { copyCellItem, deleteRowsItem, filterByValueItem } from './contextMenuItems';

const STATUSES = ['Open', 'In progress', 'Done'];

const columns: GridColDef[] = [
  { field: 'title', headerName: 'Title', flex: 1, minWidth: 180 },
  { field: 'assignee', headerName: 'Assignee', width: 190 },
  {
    field: 'status',
    headerName: 'Status',
    type: 'singleSelect',
    valueOptions: STATUSES,
    width: 120,
  },
  { field: 'locked', headerName: 'Locked', type: 'boolean', width: 90 },
];

const rows = [
  {
    id: 1,
    title: 'Renew the certificates',
    assignee: 'ana@example.com',
    status: 'Open',
    locked: false,
  },
  {
    id: 2,
    title: 'Update the onboarding guide',
    assignee: 'li@example.com',
    status: 'In progress',
    locked: false,
  },
  {
    id: 3,
    title: 'Audit the access rights',
    assignee: 'sam@example.com',
    status: 'Open',
    locked: true,
  },
  {
    id: 4,
    title: 'Plan the next release',
    assignee: 'ana@example.com',
    status: 'Done',
    locked: false,
  },
  {
    id: 5,
    title: 'Migrate the billing reports',
    assignee: 'kim@example.com',
    status: 'In progress',
    locked: false,
  },
];

const items: GridContextMenuEntry[] = [
  copyCellItem,
  filterByValueItem,
  'divider',
  // An item for the cells of one column.
  {
    key: 'sendEmail',
    label: ({ row }) => `Send an email to ${row.assignee}`,
    icon: <MailIcon fontSize="small" />,
    visible: ({ field }) => field === 'assignee',
    onClick: ({ row }) => {
      window.location.href = `mailto:${row.assignee}`;
    },
  },
  // A submenu built from a list of values. The rule on the row disables it.
  {
    key: 'setStatus',
    label: 'Set status',
    icon: <FlagIcon fontSize="small" />,
    disabled: ({ row }) => row.locked,
    children: STATUSES.map((status) => ({
      key: `setStatus-${status}`,
      label: status,
      visible: ({ row }) => row.status !== status,
      onClick: ({ api, id }) => api.updateRows([{ id, status }]),
    })),
  },
  'divider',
  // An item of the recipe with another label, icon, and rule.
  {
    ...deleteRowsItem,
    label: ({ targetRowIds }) =>
      targetRowIds.length > 1
        ? `Archive ${targetRowIds.length} tasks`
        : 'Archive task',
    icon: <ArchiveIcon fontSize="small" />,
    color: undefined,
    disabled: ({ api, targetRowIds }) =>
      targetRowIds.some((id) => api.getRow(id)?.locked),
  },
];

export default function CustomContextMenu() {
  const apiRef = useGridApiRef();
  const contextMenu = useGridContextMenu(apiRef, items);

  return (
    <div style={{ height: 320, width: '100%' }}>
      <DataGrid
        apiRef={apiRef}
        rows={rows}
        columns={columns}
        checkboxSelection
        disableRowSelectionOnClick
        hideFooter
        {...contextMenu.gridProps}
      />
      <GridContextMenu {...contextMenu.menuProps} />
    </div>
  );
}
