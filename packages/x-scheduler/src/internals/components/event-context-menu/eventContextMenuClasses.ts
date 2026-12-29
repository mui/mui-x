export interface EventContextMenuClasses {
  /** Styles applied to the event context menu root element. */
  eventContextMenu: string;
  /** Styles applied to the event context menu edit item element. */
  eventContextMenuEditItem: string;
  /** Styles applied to the event context menu show details item element (read-only events). */
  eventContextMenuShowDetailsItem: string;
  /** Styles applied to the event context menu duplicate item element. */
  eventContextMenuDuplicateItem: string;
  /** Styles applied to the event context menu copy item element. */
  eventContextMenuCopyItem: string;
  /** Styles applied to the event context menu cut item element. */
  eventContextMenuCutItem: string;
  /** Styles applied to the event context menu delete item element. */
  eventContextMenuDeleteItem: string;
}

export type EventContextMenuClassKey = keyof EventContextMenuClasses;

export const eventContextMenuClassKeys: EventContextMenuClassKey[] = [
  'eventContextMenu',
  'eventContextMenuEditItem',
  'eventContextMenuShowDetailsItem',
  'eventContextMenuDuplicateItem',
  'eventContextMenuCopyItem',
  'eventContextMenuCutItem',
  'eventContextMenuDeleteItem',
];

// Create a slots object for reuse in useUtilityClasses (avoids duplication in EventCalendar.tsx and EventTimelinePremium.tsx)
export const eventContextMenuSlots: Record<EventContextMenuClassKey, [EventContextMenuClassKey]> = {
  eventContextMenu: ['eventContextMenu'],
  eventContextMenuEditItem: ['eventContextMenuEditItem'],
  eventContextMenuShowDetailsItem: ['eventContextMenuShowDetailsItem'],
  eventContextMenuDuplicateItem: ['eventContextMenuDuplicateItem'],
  eventContextMenuCopyItem: ['eventContextMenuCopyItem'],
  eventContextMenuCutItem: ['eventContextMenuCutItem'],
  eventContextMenuDeleteItem: ['eventContextMenuDeleteItem'],
};
