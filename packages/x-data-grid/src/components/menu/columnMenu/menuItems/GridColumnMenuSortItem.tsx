import * as React from 'react';
import PropTypes from 'prop-types';
import { useGridSelector } from '../../../../hooks/utils/useGridSelector';
import { gridSortModelSelector } from '../../../../hooks/features/sorting/gridSortingSelector';
import type { GridSortDirection } from '../../../../models/gridSortModel';
import { useGridApiContext } from '../../../../hooks/utils/useGridApiContext';
import type { GridColumnMenuItemProps } from '../GridColumnMenuItemProps';
import { useGridRootProps } from '../../../../hooks/utils/useGridRootProps';

function GridColumnMenuSortItem(props: GridColumnMenuItemProps) {
  const { colDef, onClick } = props;
  const apiRef = useGridApiContext();
  const sortModel = useGridSelector(apiRef, gridSortModelSelector);
  const rootProps = useGridRootProps();

  const sortDirection = React.useMemo(() => {
    if (!colDef) {
      return null;
    }
    const sortItem = sortModel.find((item) => item.field === colDef.field);
    return sortItem?.sort;
  }, [colDef, sortModel]);

  const sortingOrder: readonly GridSortDirection[] = colDef.sortingOrder ?? rootProps.sortingOrder;

  const onSortMenuItemClick = React.useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      onClick(event);
      const direction = event.currentTarget.getAttribute('data-value') || null;
      const allowMultipleSorting = rootProps.multipleColumnsSortingMode === 'always';
      apiRef.current.sortColumn(
        colDef!.field,
        (direction === sortDirection ? null : direction) as GridSortDirection,
        allowMultipleSorting,
      );
    },
    [apiRef, colDef, onClick, sortDirection, rootProps.multipleColumnsSortingMode],
  );

  if (
    rootProps.disableColumnSorting ||
    !colDef ||
    !colDef.sortable ||
    !sortingOrder.some((item) => !!item)
  ) {
    return null;
  }

  const getLabel = (key: 'columnMenuSortAsc' | 'columnMenuSortDesc') => {
    const label = apiRef.current.getLocaleText(key);
    return typeof label === 'function' ? label(colDef) : label;
  };

  return (
    <React.Fragment>
      {sortingOrder.includes('asc') && sortDirection !== 'asc' ? (
        <rootProps.slots.baseMenuItem
          onClick={onSortMenuItemClick}
          data-value="asc"
          iconStart={
            <rootProps.slots.columnMenuSortAscendingIcon
              fontSize="small"
              {...rootProps.slotProps?.baseIcon}
            />
          }
        >
          {getLabel('columnMenuSortAsc')}
        </rootProps.slots.baseMenuItem>
      ) : null}
      {sortingOrder.includes('desc') && sortDirection !== 'desc' ? (
        <rootProps.slots.baseMenuItem
          onClick={onSortMenuItemClick}
          data-value="desc"
          iconStart={
            <rootProps.slots.columnMenuSortDescendingIcon
              fontSize="small"
              {...rootProps.slotProps?.baseIcon}
            />
          }
        >
          {getLabel('columnMenuSortDesc')}
        </rootProps.slots.baseMenuItem>
      ) : null}
      {sortingOrder.includes(null) && sortDirection != null ? (
        <rootProps.slots.baseMenuItem
          onClick={onSortMenuItemClick}
          iconStart={
            rootProps.slots.columnMenuUnsortIcon ? (
              <rootProps.slots.columnMenuUnsortIcon
                fontSize="small"
                {...rootProps.slotProps?.baseIcon}
              />
            ) : (
              <span />
            )
          }
        >
          {apiRef.current.getLocaleText('columnMenuUnsort')}
        </rootProps.slots.baseMenuItem>
      ) : null}
    </React.Fragment>
  );
}

GridColumnMenuSortItem.propTypes /* remove-proptypes */ = {
  // ----------------------------- Warning --------------------------------
  // | These PropTypes are generated from the TypeScript type definitions |
  // | To update them edit the TypeScript types and run "pnpm proptypes"  |
  // ----------------------------------------------------------------------
  colDef: PropTypes.object.isRequired,
  onClick: PropTypes.func.isRequired,
} as any;

export { GridColumnMenuSortItem };
