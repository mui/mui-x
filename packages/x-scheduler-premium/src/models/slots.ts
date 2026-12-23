import type * as React from 'react';
import type {
  SchedulerRenderableEventOccurrence,
  SchedulerResource,
} from '@mui/x-scheduler-internals/models';
import type { SchedulerSlots, SchedulerSlotProps } from '@mui/x-scheduler/models';

/**
 * Augment this interface to type the extra props passed through
 * `slotProps.timelineEventContent`.
 */
export interface TimelineEventContentPropsOverrides {}

/**
 * Augment this interface to type the extra props passed through
 * `slotProps.timelineResourceTitle`.
 */
export interface TimelineResourceTitlePropsOverrides {}

export interface TimelineEventContentProps<TEvent extends object = any> {
  /**
   * The occurrence rendered by this event block.
   * While an event is dragged, resized or created, a placeholder occurrence with the pending dates.
   * A creation placeholder has an empty title and an id that matches no event.
   */
  occurrence: SchedulerRenderableEventOccurrence;
  /**
   * The event as it was provided in the `events` prop or by the `dataSource`, with its custom fields.
   * For a recurring event, it is the series.
   * Its type is the one given to `TimelineEventContentProps`, it is not checked against the `events` prop.
   * `null` while the block previews an event that doesn't exist yet: a creation or a drag from the outside.
   */
  eventModel: TEvent | null;
  /**
   * The resource of the row the block is rendered in, without its `children`.
   * A multi-resource event renders one block per row.
   */
  resource: Omit<SchedulerResource, 'children'>;
  /**
   * `placeholder` while the block previews a drag, a resize or a creation.
   */
  variant: 'regular' | 'placeholder';
}

export interface TimelineResourceTitleProps {
  /**
   * The resource rendered by this title cell, without its `children`.
   */
  resource: Omit<SchedulerResource, 'children'>;
}

export interface EventTimelinePremiumSlots extends SchedulerSlots {
  /**
   * The content of an event block.
   * It replaces the title text and is rendered inside the block, so the block keeps its
   * geometry, its drag and resize handles, and its role: a button, or a link for a read-only
   * event with an `href`.
   * Keep the content presentational rather than adding links or buttons of its own.
   * The content doesn't change the accessible name of the event, which is built from its data:
   * use `getEventAriaLabel` to announce the details it adds.
   * @default the occurrence title
   */
  timelineEventContent?: React.ComponentType<
    TimelineEventContentProps & TimelineEventContentPropsOverrides
  >;
  /**
   * The content of a resource title cell.
   * It replaces the title text and is rendered next to the legend color and the collapse toggle.
   * The events of the row announce the resource through their own accessible name, so the
   * content doesn't change it.
   * @default the resource title
   */
  timelineResourceTitle?: React.ComponentType<
    TimelineResourceTitleProps & TimelineResourceTitlePropsOverrides
  >;
}

export interface EventTimelinePremiumSlotProps extends SchedulerSlotProps {
  /**
   * Props forwarded to the `timelineEventContent` slot.
   */
  timelineEventContent?: TimelineEventContentPropsOverrides;
  /**
   * Props forwarded to the `timelineResourceTitle` slot.
   */
  timelineResourceTitle?: TimelineResourceTitlePropsOverrides;
}

export interface EventTimelinePremiumSlotsAndSlotProps {
  /**
   * Overridable component slots.
   * @default {}
   */
  slots?: EventTimelinePremiumSlots;
  /**
   * The props used for each component slot.
   * @default {}
   */
  slotProps?: EventTimelinePremiumSlotProps;
}
