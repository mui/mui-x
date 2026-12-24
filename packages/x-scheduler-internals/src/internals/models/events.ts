import type { SchedulerEventId } from '../../models';

interface SchedulerEventLookup<TEvent extends object> {
  /**
   * Fired after events are created, updated or deleted.
   * `created` and `updated` carry full event objects; `deleted` carries only ids.
   */
  eventsUpdated: {
    parameters: {
      deleted: SchedulerEventId[];
      updated: TEvent[];
      /** The models of `updated` before the change, in the same order. */
      updatedFrom: TEvent[];
      created: TEvent[];
    };
  };
  /**
   * Fired when the data source answers to a change, before the result shows.
   */
  saveSettled: {
    parameters: { isSaved: boolean };
  };
}

export type SchedulerEvents = keyof SchedulerEventLookup<object>;

export type SchedulerEventListener<TEvent extends object, E extends SchedulerEvents> = (
  params: SchedulerEventParameters<TEvent, E>,
) => void;

export type SchedulerEventParameters<
  TEvent extends object,
  E extends SchedulerEvents,
> = SchedulerEventLookup<TEvent>[E] extends { parameters: infer P } ? P : undefined;
