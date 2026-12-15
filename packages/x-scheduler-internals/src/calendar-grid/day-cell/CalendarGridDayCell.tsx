'use client';
import * as React from 'react';
import { useRenderElement } from '@base-ui/react/internals/useRenderElement';
import type { BaseUIComponentProps } from '@base-ui/react/internals/types';
import { useCompositeListItem } from '@base-ui/react/internals/composite';
import { toEpochMs } from '../../internals/utils/plain-date-utils/timeZone';
import { useEventCreation } from '../../internals/utils/useEventCreation';
import { getCalendarGridHeaderCellId } from '../../internals/utils/accessibility-utils';
import { useKeyboardEventCreation } from '../../internals/utils/useKeyboardEventCreation';
import { useEventCreationContextMenu } from '../../internals/utils/useEventCreationContextMenu';
import { useCalendarGridCellKeyboard } from '../../internals/utils/useCalendarGridCellKeyboard';
import { useCalendarGridRootContext } from '../root/CalendarGridRootContext';
import { useCalendarGridDayRowContext } from '../day-row/CalendarGridDayRowContext';
import { DayCellDropTarget } from './DayCellDropTarget';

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

  const { id: rootId } = useCalendarGridRootContext();
  const { rowIndex } = useCalendarGridDayRowContext();
  const { ref: listItemRef, index } = useCompositeListItem();

  const cellRef = React.useRef<HTMLDivElement>(null);

  const getPlaceholderFields = ({ timezone }: { timezone: string }) => {
    // One all-day day, ending at the start of the next one.
    return {
      surfaceType: 'day-grid' as const,
      start: toEpochMs(value, timezone),
      end: toEpochMs(value.add({ days: 1 }), timezone),
      lockSurfaceType,
      resourceId: null,
    };
  };

  const eventCreationProps = useEventCreation(getPlaceholderFields);
  const triggerKeyboardCreation = useKeyboardEventCreation(getPlaceholderFields);
  const contextMenuProps = useEventCreationContextMenu(
    getPlaceholderFields,
    triggerKeyboardCreation,
  );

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

  const element = useRenderElement('div', componentProps, {
    ref: [forwardedRef, listItemRef, cellRef],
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

  return (
    <DayCellDropTarget
      value={value}
      addPropertiesToDroppedEvent={addPropertiesToDroppedEvent}
      render={element}
    />
  );
});

export namespace CalendarGridDayCell {
  export interface State {}

  export interface Props extends BaseUIComponentProps<'div', State>, DayCellDropTarget.Parameters {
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
