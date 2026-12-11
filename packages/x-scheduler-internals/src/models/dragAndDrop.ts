import type { SchedulerEvent, SchedulerProcessedEventDraft } from './event';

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
   * The duration of the event created on drop, in minutes, rounded up to whole days for an all-day event.
   * When not set, the `duration` option of the `eventCreation` prop applies.
   */
  duration?: number;
}
