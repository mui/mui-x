import type { SchedulerDurationUnit, SchedulerEvent, SchedulerProcessedEventDraft } from './event';

export type RenderDragPreviewParameters =
  | {
      type: 'internal-event';
      data: SchedulerProcessedEventDraft;
    }
  | { type: 'standalone-event'; data: SchedulerOccurrencePlaceholderExternalDragData };

// TODO: Add support for eventModelStructure.
export interface SchedulerOccurrencePlaceholderExternalDragData extends Omit<
  SchedulerEvent,
  'start' | 'end'
> {
  /**
   * The duration of the event, in `durationUnit`.
   * @default The duration of the `eventCreation` prop.
   */
  duration?: number;
  /**
   * The unit of `duration`. It is only read when `duration` is set.
   * @default 'minute'
   */
  durationUnit?: SchedulerDurationUnit;
}
