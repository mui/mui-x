import type { SxProps } from '@mui/system/styleFunctionSx';
import type { Theme } from '@mui/material/styles';
import type {
  EventCalendarParameters,
  EventCalendarSchedulerParametersOverrides,
  CollapsibleResourcesParameterKeys,
} from '@mui/x-scheduler-internals/use-event-calendar';
import type { EventCalendarViewConfig } from '@mui/x-scheduler-internals/models';
import type { EventCalendarLocaleText } from '../models/translations';
import type { ExportedDayTimeGridProps } from '../internals/components/day-time-grid/DayTimeGrid.types';
import type { SchedulerSlotsAndSlotProps } from '../models/slots';

export interface CompactDayViewProps extends ExportedDayTimeGridProps {}

export interface StandaloneCompactDayViewProps<TEvent extends object, TResource extends object>
  extends
    CompactDayViewProps,
    Omit<
      EventCalendarParameters<TEvent, TResource>,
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
   * The system prop that allows defining system overrides as well as additional CSS styles.
   */
  sx?: SxProps<Theme>;
}
