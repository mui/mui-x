import type { SxProps } from '@mui/system/styleFunctionSx';
import type { Theme } from '@mui/material/styles';
import type {
  EventTimelinePremiumActions,
  EventTimelinePremiumParameters,
} from '@mui/x-scheduler-internals-premium/use-event-timeline-premium';
import type {
  SchedulerRenderableEventOccurrence,
  SchedulerResource,
} from '@mui/x-scheduler-internals/models';
import type { EventTimelineLocaleText } from '@mui/x-scheduler/models';
import type { EventTimelinePremiumSlotsAndSlotProps } from '../models/slots';
import type { EventTimelinePremiumClasses } from './eventTimelinePremiumClasses';
import type { EventTimelinePremiumFeatures } from './features/EventTimelinePremiumFeatures.types';

export type { EventTimelinePremiumFeatures } from './features/EventTimelinePremiumFeatures.types';

export type { EventTimelinePremiumActions } from '@mui/x-scheduler-internals-premium/use-event-timeline-premium';

export interface EventTimelineGetEventAriaLabelParameters<TEvent extends object = any> {
  /**
   * The occurrence rendered by the event block.
   */
  occurrence: SchedulerRenderableEventOccurrence;
  /**
   * The event as it was provided in the `events` prop or by the `dataSource`, with its custom fields.
   * For a recurring event, it is the series.
   */
  eventModel: TEvent;
  /**
   * The resource of the row the block is rendered in, without its `children`.
   */
  resource: Omit<SchedulerResource, 'children'>;
  /**
   * The accessible name built from the occurrence and the `localeText`.
   */
  defaultAriaLabel: string;
}

export interface EventTimelinePremiumProps<TEvent extends object, TResource extends object>
  extends
    React.HTMLAttributes<HTMLDivElement>,
    EventTimelinePremiumParameters<TEvent, TResource>,
    EventTimelinePremiumSlotsAndSlotProps {
  /**
   * Whether each event must be assigned to a resource. When true, the resource cannot be cleared in the edit dialog and the form cannot be submitted without one.
   * @default true
   */
  shouldEventRequireResource?: boolean;
  /**
   * Override or extend the styles applied to the component.
   */
  classes?: Partial<EventTimelinePremiumClasses>;
  /**
   * Set the locale text of the Event Timeline.
   * You can find all the translation keys supported in [the source](https://github.com/mui/mui-x/blob/HEAD/packages/x-scheduler/src/models/translations.ts)
   * in the GitHub repository.
   */
  localeText?: Partial<EventTimelineLocaleText>;
  /**
   * A ref to imperative actions.
   * - `setVisibleDate`: Sets the visible date.
   * - `goToNextVisibleDate`: Goes to the next visible date span based on the current preset.
   * - `goToPreviousVisibleDate`: Goes to the previous visible date span based on the current preset.
   */
  actionsRef?: React.RefObject<EventTimelinePremiumActions | null>;
  /**
   * The label displayed in the resource column header.
   * When provided, this takes priority over `localeText.timelineResourceTitleHeader`.
   */
  resourceColumnLabel?: string;
  /**
   * Returns the accessible name of an event block.
   * Use it to announce details rendered through the `timelineEventContent` slot.
   * @param {EventTimelineGetEventAriaLabelParameters<TEvent>} parameters The occurrence, its event, its row resource and the default name.
   * @returns {string} The accessible name of the event block.
   */
  getEventAriaLabel?: (parameters: EventTimelineGetEventAriaLabelParameters<TEvent>) => string;
  /**
   * The optional features of the Event Timeline: `recurringEvents` from `@mui/x-scheduler-premium/recurring-events`,
   * `dependencies` from `@mui/x-scheduler-premium/dependencies` and `dataSource` from `@mui/x-scheduler-premium/data-source`.
   * They are read once when the component mounts, later changes are ignored.
   * @example { recurringEvents: recurringEventsFeature, dependencies: dependenciesFeature }
   */
  features?: EventTimelinePremiumFeatures;
  /**
   * The system prop that allows defining system overrides as well as additional CSS styles.
   */
  sx?: SxProps<Theme>;
}
