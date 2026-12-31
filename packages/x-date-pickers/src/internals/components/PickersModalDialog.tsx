import type * as React from 'react';
import DialogContent from '@mui/material/DialogContent';
import Fade from '@mui/material/Fade';
import type { DialogProps as MuiDialogProps } from '@mui/material/Dialog';
import MuiDialog, { dialogClasses } from '@mui/material/Dialog';
import type { PaperProps as MuiPaperProps } from '@mui/material/Paper';
import type { TransitionProps as MuiTransitionProps } from '@mui/material/transitions';
import { styled } from '@mui/material/styles';
import type { WithDataAttributes } from '@mui/utils/types';
import { DIALOG_WIDTH, DIALOG_WIDTH_COMPACT } from '../constants/dimensions';
import { usePickerContext } from '../../hooks';
import { usePickerPrivateContext } from '../hooks/usePickerPrivateContext';
import type { PickerOwnerState } from '../../models';

export interface PickersModalDialogSlots {
  /**
   * Custom component for the dialog inside which the views are rendered on mobile.
   * @default PickersModalDialogRoot
   */
  dialog?: React.ElementType<MuiDialogProps>;
  /**
   * Custom component for the paper rendered inside the mobile picker's Dialog.
   * @default Paper from '@mui/material'.
   */
  mobilePaper?: React.JSXElementConstructor<MuiPaperProps>;
  /**
   * Custom component for the mobile dialog [Transition](https://mui.com/material-ui/transitions/).
   * @default Fade from '@mui/material'.
   */
  mobileTransition?: React.JSXElementConstructor<MuiTransitionProps>;
}

export interface PickersModalDialogSlotProps {
  /**
   * Props passed down to the [`Dialog`](https://mui.com/material-ui/api/dialog/) component.
   */
  dialog?: WithDataAttributes<Partial<MuiDialogProps>>;
  /**
   * Props passed down to the mobile [Paper](https://mui.com/material-ui/api/paper/) component.
   */
  mobilePaper?: WithDataAttributes<Partial<MuiPaperProps>>;
  /**
   * Props passed down to the mobile [Transition](https://mui.com/material-ui/transitions/) component.
   */
  mobileTransition?: WithDataAttributes<Partial<MuiTransitionProps>>;
}

export interface PickersModalDialogProps {
  /**
   * Overridable component slots.
   * @default {}
   */
  slots?: PickersModalDialogSlots;
  /**
   * The props used for each component slot.
   * @default {}
   */
  slotProps?: PickersModalDialogSlotProps;
}

const PickersModalDialogRoot = styled(MuiDialog, {
  slot: 'internal',
})<{ ownerState?: PickerOwnerState }>({
  [`& .${dialogClasses.container}`]: {
    outline: 0,
  },
  [`& .${dialogClasses.paper}`]: {
    outline: 0,
    minWidth: DIALOG_WIDTH,
  },
  variants: [
    {
      props: ({ ownerState }) => !!ownerState?.isPickerCompact,
      style: { [`& .${dialogClasses.paper}`]: { minWidth: DIALOG_WIDTH_COMPACT } },
    },
  ],
});

const PickersModalDialogContent = styled(DialogContent, {
  slot: 'internal',
})({
  '&:first-of-type': {
    padding: 0,
  },
});

export function PickersModalDialog(props: React.PropsWithChildren<PickersModalDialogProps>) {
  const { children, slots, slotProps } = props;

  const { open } = usePickerContext();
  const { ownerState, dismissViews, onPopperExited } = usePickerPrivateContext();

  const Dialog = slots?.dialog ?? PickersModalDialogRoot;

  return (
    <Dialog
      open={open}
      onClose={() => {
        dismissViews();
        onPopperExited?.();
      }}
      {...(Dialog === PickersModalDialogRoot && { ownerState })}
      {...slotProps?.dialog}
      PaperComponent={slots?.mobilePaper}
      slots={{
        transition: slots?.mobileTransition ?? Fade,
        ...slotProps?.dialog?.slots,
      }}
      slotProps={{
        transition: slotProps?.mobileTransition,
        paper: slotProps?.mobilePaper,
        ...slotProps?.dialog?.slotProps,
      }}
    >
      <PickersModalDialogContent>{children}</PickersModalDialogContent>
    </Dialog>
  );
}
