import type { SxProps } from '@mui/system/styleFunctionSx';
import type { Theme } from '@mui/material/styles';
import type {
  EventCalendarActions,
  EventCalendarParameters,
  EventCalendarSchedulerParametersOverrides,
} from '@mui/x-scheduler-internals/use-event-calendar';
import type { EventCalendarLocaleText } from '../models/translations';
import type { SchedulerSlotsAndSlotProps } from '../models/slots';
import type { EventCalendarClasses } from './eventCalendarClasses';

export type { EventCalendarActions } from '@mui/x-scheduler-internals/use-event-calendar';

export interface EventCalendarProps<TEvent extends object, TResource extends object>
  extends
    React.HTMLAttributes<HTMLDivElement>,
    Omit<
      EventCalendarParameters<TEvent, TResource>,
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
   * A ref to imperative actions.
   * - `setVisibleDate`: Sets the visible date.
   */
  actionsRef?: React.RefObject<EventCalendarActions | null>;
  /**
   * The system prop that allows defining system overrides as well as additional CSS styles.
   */
  sx?: SxProps<Theme>;
}
