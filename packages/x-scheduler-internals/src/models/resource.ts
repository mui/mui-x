import type { SchedulerEventColor, SchedulerEventSide } from './event';

export type SchedulerResourceId = string;

export interface SchedulerResource {
  /**
   * The unique identifier of the resource.
   * This is the value that must be set in the `resource` property of the events.
   */
  id: SchedulerResourceId;
  /**
   * The title of the resource.
   */
  title: string;
  /**
   * The color palette used for events assigned to this resource.
   * Can be overridden per event using the `color` property on the event model.
   * When not set, it falls back to the value of the parent resource, then to the `eventColor` prop.
   */
  eventColor?: SchedulerEventColor;
  /**
   * The child resources of this resource.
   */
  children?: SchedulerResource[];
  /**
   * Whether events assigned to this resource are draggable.
   * When not set, it falls back to the value of the parent resource, then to the `areEventsDraggable` prop.
   * Can be overridden per event using the `draggable` property on the event model.
   */
  areEventsDraggable?: boolean;
  /**
   * Whether the start or end of the events assigned to this resource can be dragged to change their duration.
   * - `true`: both the start and the end can be resized.
   * - `false`: the events can't be resized.
   * - `'start'`: only the start can be resized.
   * - `'end'`: only the end can be resized.
   *
   * When not set, it falls back to the value of the parent resource, then to the `areEventsResizable` prop.
   * Can be overridden per event using the `resizable` property on the event model.
   */
  areEventsResizable?: boolean | SchedulerEventSide;
  /**
   * Whether events assigned to this resource are read-only: users can't edit, move, resize, or delete them.
   * When not set, it falls back to the value of the parent resource, then to the `readOnly` prop.
   * Can be overridden per event using the `readOnly` property on the event model.
   */
  areEventsReadOnly?: boolean;
}

export type SchedulerResourceModelStructure<TResource extends object> = {
  [key in keyof SchedulerResource]?: {
    getter: (resource: TResource) => SchedulerResource[key];
  };
};
