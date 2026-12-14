import type { SxProps } from '@mui/system/styleFunctionSx';
import type { Theme } from '@mui/material/styles';
import type { EventCalendarPremiumParameters } from '@mui/x-scheduler-internals-premium/use-event-calendar-premium';
import type {
  EventCalendarSchedulerParametersOverrides,
  CollapsibleResourcesParameterKeys,
} from '@mui/x-scheduler-internals/use-event-calendar';
import type { EventCalendarViewConfig } from '@mui/x-scheduler-internals/models';
import type { EventCalendarLocaleText, SchedulerSlotsAndSlotProps } from '@mui/x-scheduler/models';
import type { CompactDayViewProps } from '@mui/x-scheduler/compact-day-view';
import type { EventCalendarPremiumFeatures } from '../event-calendar-premium/features/EventCalendarPremiumFeatures.types';

export interface StandaloneCompactDayViewPremiumProps<
  TEvent extends object,
  TResource extends object,
>
  extends
    CompactDayViewProps,
    Omit<
      EventCalendarPremiumParameters<TEvent, TResource>,
      | 'viewConfig'
      | keyof EventCalendarSchedulerParametersOverrides
      | CollapsibleResourcesParameterKeys
    >,
    EventCalendarSchedulerParametersOverrides,
    SchedulerSlotsAndSlotProps {
  /**
   * Configuration applied to the view, keyed by the view name.
   * For the `day` view, `startTime` and `endTime` (whole hours between 0 and 24)
   * limit the hours displayed in the time grid, `initialScrollTime` is the hour the grid
   * scrolls to when the component mounts (`7` by default, or `startTime` when 7 AM isn't
   * displayed), and `timeGridEvents` sets which timed events are rendered in the time grid.
   * @example { day: { startTime: 8, endTime: 20, initialScrollTime: 9 } }
   */
  viewConfig?: Pick<EventCalendarViewConfig, 'day'>;
  /**
   * Set the locale text of the view.
   * You can find all the translation keys supported in [the source](https://github.com/mui/mui-x/blob/HEAD/packages/x-scheduler/src/models/translations.ts)
   * in the GitHub repository.
   */
  localeText?: Partial<EventCalendarLocaleText>;
  /**
   * The optional features of the view: `recurringEvents` from `@mui/x-scheduler-premium/recurring-events`.
   * They are read once, when the component mounts: to change them, remount the component, for example with a new `key`.
   * @example { recurringEvents: recurringEventsFeature }
   */
  features?: EventCalendarPremiumFeatures;
  /**
   * The system prop that allows defining system overrides as well as additional CSS styles.
   */
  sx?: SxProps<Theme>;
}
