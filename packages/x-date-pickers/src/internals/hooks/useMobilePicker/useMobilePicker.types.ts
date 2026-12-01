import type * as React from 'react';
import type { MakeRequired, SlotComponentPropsFromProps } from '@mui/x-internals/types';
import type { BasePickerProps } from '../../models/props/basePickerProps';
import type {
  PickersModalDialogSlots,
  PickersModalDialogSlotProps,
} from '../../components/PickersModalDialog';
import type { UsePickerParameters, UsePickerNonStaticProps, UsePickerProps } from '../usePicker';
import type { PickerFieldSlotProps, PickerOwnerState } from '../../../models';
import type {
  ExportedPickersLayoutSlots,
  ExportedPickersLayoutSlotProps,
  PickersLayoutSlotProps,
} from '../../../PickersLayout/PickersLayout.types';
import type { DateOrTimeViewWithMeridiem, PickerValue } from '../../models';
import type {
  PickerFieldUISlotsFromContext,
  PickerFieldUISlotPropsFromContext,
} from '../../components/PickerFieldUI';
import type { PickerStep } from '../../utils/createNonRangePickerStepNavigation';

export interface UseMobilePickerSlots
  extends
    PickersModalDialogSlots,
    ExportedPickersLayoutSlots<PickerValue>,
    PickerFieldUISlotsFromContext {
  /**
   * Component used to enter the date with the keyboard.
   * It renders the `textField` slot: use `slotProps.textField` to pass props such as `size` or `variant` to it.
   * @default DateField, TimeField, or DateTimeField, depending on the Picker.
   */
  field: React.ElementType;
}

export interface ExportedUseMobilePickerSlotProps
  extends
    PickersModalDialogSlotProps,
    ExportedPickersLayoutSlotProps<PickerValue>,
    PickerFieldUISlotPropsFromContext {
  field?: SlotComponentPropsFromProps<PickerFieldSlotProps<PickerValue>, {}, PickerOwnerState>;
}

export interface UseMobilePickerSlotProps
  extends ExportedUseMobilePickerSlotProps, Pick<PickersLayoutSlotProps<PickerValue>, 'toolbar'> {}

export interface MobileOnlyPickerProps extends UsePickerNonStaticProps {}

export interface UseMobilePickerProps<
  TView extends DateOrTimeViewWithMeridiem,
  TError,
  TExternalProps extends UsePickerProps<PickerValue, TView, TError, any>,
>
  extends
    BasePickerProps<PickerValue, TView, TError, TExternalProps>,
    MakeRequired<MobileOnlyPickerProps, 'format'> {
  /**
   * Overridable component slots.
   * @default {}
   */
  slots: UseMobilePickerSlots;
  /**
   * The props used for each component slot.
   * @default {}
   */
  slotProps?: UseMobilePickerSlotProps;
}

export interface UseMobilePickerParams<
  TView extends DateOrTimeViewWithMeridiem,
  TExternalProps extends UseMobilePickerProps<TView, any, TExternalProps>,
> extends Pick<UsePickerParameters<PickerValue, TView, TExternalProps>, 'manager' | 'ref'> {
  props: TExternalProps;
  /**
   * Steps available for the picker.
   * This will be used to define the behavior of navigation actions.
   * If null, the picker will not have any step navigation.
   */
  steps: PickerStep[] | null;
}
