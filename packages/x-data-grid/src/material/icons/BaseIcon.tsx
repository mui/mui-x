import type * as React from 'react';
import MUISvgIcon from '@mui/material/SvgIcon';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import { forwardRef } from '@mui/x-internals/forwardRef';
import type { GridSlotProps } from '../../models/gridSlotsComponentsProps';

export const BaseIcon = forwardRef<
  SVGSVGElement,
  GridSlotProps['baseIcon'] & { children?: React.ReactNode }
>(function BaseIcon(props, ref) {
  return <MUISvgIcon {...(props as SvgIconProps)} ref={ref} />;
});
