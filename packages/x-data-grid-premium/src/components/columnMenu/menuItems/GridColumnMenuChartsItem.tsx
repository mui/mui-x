import type * as React from 'react';
import { useGridSelector } from '@mui/x-data-grid-pro';
import type { GridColumnMenuItemProps } from '@mui/x-data-grid-pro';
import { gridChartsPanelOpenSelector } from '../../../hooks/features/chartsIntegration/gridChartsIntegrationSelectors';
import { useGridRootProps } from '../../../hooks/utils/useGridRootProps';
import { useGridApiContext } from '../../../hooks/utils/useGridApiContext';

export function GridColumnMenuChartsItem(props: GridColumnMenuItemProps) {
  const { onClick } = props;
  const rootProps = useGridRootProps();
  const apiRef = useGridApiContext();
  const isChartsPanelOpen = useGridSelector(apiRef, gridChartsPanelOpenSelector);

  const openChartsSettings = (event: React.MouseEvent<HTMLElement>) => {
    onClick(event);
    apiRef.current.setChartsPanelOpen(true);
  };

  if (!rootProps.chartsIntegration) {
    return null;
  }

  return (
    <rootProps.slots.baseMenuItem
      onClick={openChartsSettings}
      iconStart={<rootProps.slots.chartsIcon fontSize="small" {...rootProps.slotProps?.baseIcon} />}
      disabled={isChartsPanelOpen}
    >
      {apiRef.current.getLocaleText('columnMenuManageCharts')}
    </rootProps.slots.baseMenuItem>
  );
}
