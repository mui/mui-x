import * as React from 'react';
import PushPinIcon from '@mui/icons-material/PushPin';
import VerticalAlignTopIcon from '@mui/icons-material/VerticalAlignTop';
import WorkspacesIcon from '@mui/icons-material/Workspaces';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';
import {
  GridPinnedColumnPosition,
  gridRowGroupingSanitizedModelSelector,
} from '@mui/x-data-grid-premium';
import type { GridApiPremium, GridRowId } from '@mui/x-data-grid-premium';
import type {
  GridContextMenuContext,
  GridContextMenuItem,
} from './useGridContextMenu';

type Context = GridContextMenuContext<GridApiPremium>;
type Item = GridContextMenuItem<GridApiPremium>;

// The utility columns (checkbox, grouping, detail toggle…) cannot be pinned or grouped
// from the menu.
function isDataColumn({ colDef }: Context) {
  return colDef.type !== 'custom' && colDef.type !== 'actions';
}

/**
 * Data Grid Pro.
 */
export const pinColumnItem: Item = {
  key: 'pinColumn',
  label: 'Pin column',
  icon: <PushPinIcon fontSize="small" />,
  visible: (context) => isDataColumn(context) && context.colDef.pinnable !== false,
  children: [
    {
      key: 'pinColumnLeft',
      label: 'Pin to left',
      visible: ({ api, field }) => api.isColumnPinned(field) !== 'left',
      onClick: ({ api, field }) =>
        api.pinColumn(field, GridPinnedColumnPosition.LEFT),
    },
    {
      key: 'pinColumnRight',
      label: 'Pin to right',
      visible: ({ api, field }) => api.isColumnPinned(field) !== 'right',
      onClick: ({ api, field }) =>
        api.pinColumn(field, GridPinnedColumnPosition.RIGHT),
    },
    {
      key: 'unpinColumn',
      label: 'Unpin',
      visible: ({ api, field }) => api.isColumnPinned(field) !== false,
      onClick: ({ api, field }) => api.unpinColumn(field),
    },
  ],
};

export type RowPinPosition = 'top' | 'bottom';

interface PinRowItemOptions {
  getPosition: (id: GridRowId) => RowPinPosition | null;
  setPosition: (id: GridRowId, position: RowPinPosition | null) => void;
}

/**
 * Data Grid Pro.
 * The pinned rows are not part of the `rows` prop, so the component that renders the
 * Data Grid has to move the row between its `rows` and `pinnedRows` props.
 */
export function createPinRowItem(options: PinRowItemOptions): Item {
  const { getPosition, setPosition } = options;
  return {
    key: 'pinRow',
    label: 'Pin row',
    icon: <VerticalAlignTopIcon fontSize="small" />,
    // The group rows cannot be pinned.
    visible: ({ cellParams }) =>
      cellParams.rowNode.type === 'leaf' || cellParams.rowNode.type === 'pinnedRow',
    children: [
      {
        key: 'pinRowTop',
        label: 'Pin to top',
        visible: ({ id }) => getPosition(id) !== 'top',
        onClick: ({ id }) => setPosition(id, 'top'),
      },
      {
        key: 'pinRowBottom',
        label: 'Pin to bottom',
        visible: ({ id }) => getPosition(id) !== 'bottom',
        onClick: ({ id }) => setPosition(id, 'bottom'),
      },
      {
        key: 'unpinRow',
        label: 'Unpin',
        visible: ({ id }) => getPosition(id) !== null,
        onClick: ({ id }) => setPosition(id, null),
      },
    ],
  };
}

function getRowGroupingModel({ api }: Context) {
  return gridRowGroupingSanitizedModelSelector({ current: api });
}

// The grouping criterion of a group row, or of a cell that belongs to a grouped column.
function getGroupingField(context: Context) {
  const { rowNode } = context.cellParams;
  if (rowNode.type === 'group') {
    return rowNode.groupingField;
  }
  return getRowGroupingModel(context).includes(context.field) ? context.field : null;
}

/**
 * Data Grid Premium.
 */
export const groupByColumnItem: Item = {
  key: 'groupByColumn',
  label: ({ colDef }) => `Group by ${colDef.headerName ?? colDef.field}`,
  icon: <WorkspacesIcon fontSize="small" />,
  visible: (context) =>
    isDataColumn(context) &&
    context.colDef.groupable !== false &&
    context.cellParams.rowNode.type === 'leaf' &&
    !getRowGroupingModel(context).includes(context.field),
  onClick: ({ api, field }) => api.addRowGroupingCriteria(field),
};

/**
 * Data Grid Premium.
 */
export const stopGroupingItem: Item = {
  key: 'stopGrouping',
  label: (context) => {
    const groupingField = getGroupingField(context)!;
    const column = context.api.getColumn(groupingField);
    return `Stop grouping by ${column?.headerName ?? groupingField}`;
  },
  icon: <WorkspacesIcon fontSize="small" />,
  visible: (context) => getGroupingField(context) != null,
  onClick: (context) => {
    const { api, id, field, cellParams } = context;
    const groupingField = getGroupingField(context)!;
    if (cellParams.rowNode.type === 'group') {
      // The group row is about to be removed: move the focus to its first row.
      const [firstRowId] = api.getRowGroupChildren({ groupId: id });
      if (firstRowId != null) {
        api.setCellFocus(firstRowId, groupingField);
      }
    } else {
      api.setCellFocus(id, field);
    }
    api.removeRowGroupingCriteria(groupingField);
  },
};

/**
 * Data Grid Pro for the tree data, Data Grid Premium for the row grouping.
 */
export const toggleRowExpansionItem: Item = {
  key: 'toggleRowExpansion',
  label: ({ cellParams }) =>
    cellParams.rowNode.type === 'group' && cellParams.rowNode.childrenExpanded
      ? 'Collapse group'
      : 'Expand group',
  icon: <UnfoldMoreIcon fontSize="small" />,
  visible: ({ cellParams }) => cellParams.rowNode.type === 'group',
  onClick: ({ api, id, cellParams }) => {
    const { rowNode } = cellParams;
    if (rowNode.type === 'group') {
      api.setRowChildrenExpansion(id, !rowNode.childrenExpanded);
    }
  },
};
