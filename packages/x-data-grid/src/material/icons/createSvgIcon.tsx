'use client';
import * as React from 'react';
import MUISvgIcon from '@mui/material/SvgIcon';
import { createSvgIcon as createSvgIconMaterial } from '@mui/material/utils';
import { GridRootPropsContext } from '../../context/GridRootPropsContext';
import type { GridBaseSlots } from '../../models/gridSlotsComponent';
import type { GridBaseIconProps } from '../../models/gridSlotsComponentsProps';

export function createSvgIcon(
  path: React.ReactNode,
  displayName: string,
): (props: GridBaseIconProps) => React.ReactNode {
  const MaterialIcon = createSvgIconMaterial(path, displayName);

  function Icon(props: GridBaseIconProps, ref: React.Ref<SVGSVGElement>) {
    const rootProps = React.useContext(GridRootPropsContext) as
      { slots: Pick<GridBaseSlots, 'baseIcon'> } | undefined;
    const SlotIcon = rootProps?.slots.baseIcon;

    if (!SlotIcon || SlotIcon === MUISvgIcon) {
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
    props: GridBaseIconProps,
  ) => React.ReactNode;
}
