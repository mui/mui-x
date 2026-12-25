export enum TimelineGridEventDataAttributes {
  /**
   * Identifies the event occurrence; used by keyboard navigation to find an
   * event in the DOM and to look it up in the row's full occurrence list when
   * focus needs to move to a not-yet-rendered (virtualized-out) sibling.
   */
  occurrenceKey = 'data-occurrence-key',
  /**
   * Present when the event start date is in the past.
   */
  started = 'data-started',
  /**
   * Present when the event end date is in the past.
   */
  ended = 'data-ended',
  /**
   * Present when the event is being dragged.
   */
  dragging = 'data-dragging',
  /**
   * Present when the event is being resized.
   */
  resizing = 'data-resizing',
  /**
   * Present when the event has a change the data source did not confirm yet.
   */
  pending = 'data-pending',
  /**
   * Present when the event is hovered as a valid target of the pending
   * create-dependency gesture.
   */
  dependencyDropTarget = 'data-dependency-drop-target',
  /**
   * Present when the event's start does not render at its real position: it is before
   * the visible timeline range, or inside the hours the preset config hides.
   */
  startingBeforeEdge = 'data-starting-before-edge',
  /**
   * Present when the event's end does not render at its real position: it is after the
   * visible timeline range, or inside the hours the preset config hides.
   */
  endingAfterEdge = 'data-ending-after-edge',
  /**
   * Present when the event renders as a link.
   */
  link = 'data-link',
}
