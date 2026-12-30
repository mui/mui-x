'use client';
import * as React from 'react';
import SvgIcon from '@mui/material/SvgIcon';
import { createSvgIcon as createSvgIconMaterial } from '@mui/material/utils';
import type { ChartBaseIconProps } from '../models/slots/chartsBaseSlotProps';
import { ChartsSlotsContext } from '../context/ChartsSlotsContext';

export function createSvgIcon(
  path: React.ReactNode,
  displayName: string,
): (props: ChartBaseIconProps) => React.ReactNode {
  const MaterialIcon = createSvgIconMaterial(path, displayName);

  function Icon(props: ChartBaseIconProps, ref: React.Ref<SVGSVGElement>) {
    const SlotIcon = React.useContext(ChartsSlotsContext)?.slots.baseIcon;

    if (!SlotIcon || SlotIcon === SvgIcon) {
      return <MaterialIcon {...(props as React.ComponentProps<typeof MaterialIcon>)} ref={ref} />;
    }

    return (
      <SlotIcon
        data-testid={process.env.NODE_ENV !== 'production' ? `${displayName}Icon` : undefined}
        {...props}
        ref={ref}
      >
        {path}
      </SlotIcon>
    );
  }

  if (process.env.NODE_ENV !== 'production') {
    Icon.displayName = `${displayName}Icon`;
  }
  Icon.muiName = 'SvgIcon';

  return React.memo(React.forwardRef(Icon)) as unknown as (
    props: ChartBaseIconProps,
  ) => React.ReactNode;
}
