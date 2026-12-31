'use client';
import * as React from 'react';
import { useRenderElement } from '@base-ui/react/internals/useRenderElement';
import type { BaseUIComponentProps } from '@base-ui/react/internals/types';
import { useCompositeListItem } from '@base-ui/react/internals/composite';
import { useStore } from '@base-ui/utils/store';
import { useSchedulerStoreContext } from '../../use-scheduler-store-context';
import type { SchedulerEventCreationConfig } from '../../models';
import { schedulerEventSelectors } from '../../scheduler-selectors';
import { toEpochMs } from '../../internals/utils/plain-date-utils/timeZone';
import { getAllDayDurationBounds } from '../../internals/utils/duration-utils';
import { useEventCreation } from '../../internals/utils/useEventCreation';
import { getCalendarGridHeaderCellId } from '../../internals/utils/accessibility-utils';
import { useKeyboardEventCreation } from '../../internals/utils/useKeyboardEventCreation';
import { useEventCreationContextMenu } from '../../internals/utils/useEventCreationContextMenu';
import { useCalendarGridCellKeyboard } from '../../internals/utils/useCalendarGridCellKeyboard';
import { useCalendarGridRootContext } from '../root/CalendarGridRootContext';
import { useCalendarGridDayRowContext } from '../day-row/CalendarGridDayRowContext';
import { useDayCellDropTarget } from './useDayCellDropTarget';

export const CalendarGridDayCell = React.forwardRef(function CalendarGridDayCell(
  componentProps: CalendarGridDayCell.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    // Rendering props
    className,
    render,
    style,
    // Internal props
    value,
    addPropertiesToDroppedEvent,
    lockSurfaceType,
    includeColumnHeaderInLabel = true,
    // Props forwarded to the DOM element
    ...elementProps
  } = componentProps;

  const store = useSchedulerStoreContext();
  const { id: rootId } = useCalendarGridRootContext();
  const { rowIndex } = useCalendarGridDayRowContext();
  const { ref: listItemRef, index } = useCompositeListItem();
  const dropTargetRef = useDayCellDropTarget({ value, addPropertiesToDroppedEvent });

  const cellRef = React.useRef<HTMLDivElement>(null);

  const getPlaceholderFields = ({
    creationConfig,
    timezone,
  }: {
    creationConfig: SchedulerEventCreationConfig;
    timezone: string;
  }) => {
    return {
      surfaceType: 'day-grid' as const,
      ...getAllDayDurationBounds(
        toEpochMs(value, timezone),
        creationConfig.duration,
        creationConfig.durationUnit,
        timezone,
      ),
      lockSurfaceType,
      resourceId: null,
    };
  };

  const targetCreationConfig = useStore(
    store,
    schedulerEventSelectors.creationConfigForTarget,
    true,
    null,
  );
  const eventCreationProps = useEventCreation(targetCreationConfig, getPlaceholderFields);
  const triggerKeyboardCreation = useKeyboardEventCreation(
    targetCreationConfig,
    getPlaceholderFields,
  );
  const contextMenuProps = useEventCreationContextMenu({
    creationConfig: targetCreationConfig,
    getPointerTarget: (params) => ({ fields: getPlaceholderFields(params) }),
    getKeyboardPlaceholder: getPlaceholderFields,
    addPropertiesToDroppedEvent,
  });

  const keyboardProps = useCalendarGridCellKeyboard({
    rowType: 'day-grid',
    rowIndex,
    columnIndex: index,
    cellRef,
    createEvent: triggerKeyboardCreation,
  });

  const { 'aria-labelledby': elementAriaLabelledBy, ...restElementProps } = elementProps;
  const columnHeaderId = includeColumnHeaderInLabel
    ? getCalendarGridHeaderCellId(rootId, index)
    : undefined;
  const ariaLabelledBy = [columnHeaderId, elementAriaLabelledBy].filter(Boolean).join(' ');

  return useRenderElement('div', componentProps, {
    ref: [forwardedRef, dropTargetRef, listItemRef, cellRef],
    props: [
      {
        role: 'gridcell',
        'aria-labelledby': ariaLabelledBy || undefined,
        'aria-colindex': index + 1,
      },
      keyboardProps,
      eventCreationProps,
      contextMenuProps,
      restElementProps,
    ],
  });
});

export namespace CalendarGridDayCell {
  export interface State {}

  export interface Props
    extends BaseUIComponentProps<'div', State>, useDayCellDropTarget.Parameters {
    /**
     * Whether to lock the surface type of the created event placeholder.
     * When true, the surfaceType will not be updated when editing the placeholder.
     */
    lockSurfaceType?: boolean;
    /**
     * Whether to include the column header in the cell's accessible name.
     * @default true
     */
    includeColumnHeaderInLabel?: boolean;
  }
}
