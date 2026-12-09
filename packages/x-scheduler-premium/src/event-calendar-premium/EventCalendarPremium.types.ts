import type { SxProps } from '@mui/system/styleFunctionSx';
import type { Theme } from '@mui/material/styles';
import type {
  EventCalendarPremiumParameters,
  EventCalendarPremiumStore,
} from '@mui/x-scheduler-internals-premium/use-event-calendar-premium';
import type { SchedulerPublicAPI } from '@mui/x-scheduler-internals/internals';
import type { EventCalendarSchedulerParametersOverrides } from '@mui/x-scheduler-internals/use-event-calendar';
import type { EventCalendarLocaleText, SchedulerSlotsAndSlotProps } from '@mui/x-scheduler/models';
import type { EventCalendarClasses } from '@mui/x-scheduler/event-calendar';
import type { EventCalendarPremiumFeatures } from './features/EventCalendarPremiumFeatures.types';

export type { EventCalendarPremiumFeatures } from './features/EventCalendarPremiumFeatures.types';

export type EventCalendarPremiumApiRef<
  TEvent extends object = any,
  TResource extends object = any,
> = React.RefObject<
  Partial<SchedulerPublicAPI<EventCalendarPremiumStore<TEvent, TResource>>> | undefined
>;

export interface EventCalendarPremiumProps<TEvent extends object, TResource extends object>
  extends
    React.HTMLAttributes<HTMLDivElement>,
    Omit<
      EventCalendarPremiumParameters<TEvent, TResource>,
      keyof EventCalendarSchedulerParametersOverrides
    >,
    EventCalendarSchedulerParametersOverrides,
    SchedulerSlotsAndSlotProps {
  /**
   * Override or extend the styles applied to the component.
   */
  classes?: Partial<EventCalendarClasses>;
  /**
   * Set the locale text of the Event Calendar.
   * You can find all the translation keys supported in [the source](https://github.com/mui/mui-x/blob/HEAD/packages/x-scheduler/src/models/translations.ts)
   * in the GitHub repository.
   */
  localeText?: Partial<EventCalendarLocaleText>;
  /**
   * The ref object that allows Event Calendar manipulation.
   * Can be instantiated with `useEventCalendarPremiumApiRef()`.
   */
  apiRef?: EventCalendarPremiumApiRef;
  /**
   * The optional features of the Event Calendar: `recurringEvents` from `@mui/x-scheduler-premium/recurring-events`.
   * They are read once, when the component mounts: to change them, remount the component, for example with a new `key`.
   * @example { recurringEvents: recurringEventsFeature }
   */
  features?: EventCalendarPremiumFeatures;
  /**
   * The system prop that allows defining system overrides as well as additional CSS styles.
   */
  sx?: SxProps<Theme>;
}
