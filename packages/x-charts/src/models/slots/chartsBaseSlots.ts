import type * as React from 'react';
import type {
  ChartBaseButtonProps,
  ChartBaseIconProps,
  ChartBaseIconButtonProps,
  ChartBaseToggleButtonProps,
  ChartBaseToggleButtonGroupProps,
} from './chartsBaseSlotProps';
import type {
  BaseButtonPropsOverrides,
  BaseIconButtonPropsOverrides,
  BaseIconPropsOverrides,
  BaseToggleButtonPropsOverrides,
  BaseToggleButtonGroupPropsOverrides,
} from '../chartsSlotsComponentsProps';

export interface ChartsBaseSlots {
  /**
   * The component used for buttons.
   * @default Button
   */
  baseButton: React.ComponentType<ChartBaseButtonProps & BaseButtonPropsOverrides>;
  /**
   * The component used to render the default icons.
   * @default SvgIcon
   */
  baseIcon: React.ComponentType<
    ChartBaseIconProps &
      BaseIconPropsOverrides & { children?: React.ReactNode; ref?: React.Ref<SVGSVGElement> }
  >;
  /**
   * The component used for icon buttons.
   * @default IconButton
   */
  baseIconButton: React.ComponentType<ChartBaseIconButtonProps & BaseIconButtonPropsOverrides>;
  /**
   * The component used for toggle buttons.
   * Note: MUI's `ToggleButton` has an incompatible `href` prop, so it must be cast:
   * `ToggleButton as unknown as React.ComponentType<ChartBaseToggleButtonProps & BaseToggleButtonPropsOverrides>`.
   * @default ToggleButton
   */
  baseToggleButton: React.ComponentType<
    ChartBaseToggleButtonProps & BaseToggleButtonPropsOverrides
  >;
  /**
   * The component used for toggle button groups.
   * @default ToggleButtonGroup
   */
  baseToggleButtonGroup: React.ComponentType<
    ChartBaseToggleButtonGroupProps & BaseToggleButtonGroupPropsOverrides
  >;
}
