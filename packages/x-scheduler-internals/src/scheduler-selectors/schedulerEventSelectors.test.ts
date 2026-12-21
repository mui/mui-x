import {
  EventBuilder,
  ResourceBuilder,
  getEventCalendarStateFromParameters,
} from 'test/utils/scheduler';
import { describe, it, expect } from 'vitest';
import { schedulerRecurringEventsPlugin } from '@mui/x-scheduler-internals-premium/internals';
import { schedulerEventSelectors } from './schedulerEventSelectors';
import { DEFAULT_EVENT_CREATION_CONFIG } from '../constants';

const defaultEvent = EventBuilder.new().build();
const readOnlyEvent = EventBuilder.new().id(defaultEvent.id).readOnly().build();

// The docs' `TitleProperty` shape: maps one property, `title`, and leaves every other key
// (including `start` / `end`) out of the object entirely — a different input than omitting
// `eventModelStructure` altogether, which every "true by default" test below used until now.
// `eventModelStructure?.[property]` and a broken `!structure?.[property]?.setter` refactor agree
// on "no structure at all" (both read as `undefined`) but disagree here, where the object exists
// but doesn't mention the property.
const titleOnlyEventModelStructure = {
  title: {
    getter: (event: Partial<typeof defaultEvent>) => event.title!,
    setter: (event: Partial<typeof defaultEvent>, value: string) => {
      event.title = value;
      return event;
    },
  },
};

describe('schedulerEventSelectors', () => {
  describe('processedEventRangeIndex', () => {
    it('should reuse the index until its date-processing inputs change', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
      });
      const index = schedulerEventSelectors.processedEventRangeIndex(state);

      expect(schedulerEventSelectors.processedEventRangeIndex(state)).to.equal(index);
      expect(
        schedulerEventSelectors.processedEventRangeIndex({
          ...state,
          isLoading: !state.isLoading,
        }),
      ).to.equal(index);
      expect(
        schedulerEventSelectors.processedEventRangeIndex({
          ...state,
          recurringEventsPlugin: schedulerRecurringEventsPlugin,
        }),
      ).not.to.equal(index);
      const stateWithDifferentEvents = getEventCalendarStateFromParameters({
        events: [readOnlyEvent],
      });
      expect(
        schedulerEventSelectors.processedEventRangeIndex(stateWithDifferentEvents),
      ).not.to.equal(index);
      const stateInAnotherTimezone = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        displayTimezone: 'Europe/Paris',
      });
      expect(schedulerEventSelectors.processedEventRangeIndex(stateInAnotherTimezone)).not.to.equal(
        index,
      );
    });
  });

  describe('creationConfig', () => {
    it('should return the default config when props.eventCreation is not defined', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
      });
      expect(schedulerEventSelectors.creationConfig(state)).to.deep.equal(
        DEFAULT_EVENT_CREATION_CONFIG,
      );
    });

    it('should return false when props.eventCreation is false', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
        eventCreation: false,
      });
      expect(schedulerEventSelectors.creationConfig(state)).to.equal(false);
    });

    it('should return the default config when props.eventCreation is true', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
        eventCreation: true,
      });
      expect(schedulerEventSelectors.creationConfig(state)).to.deep.equal(
        DEFAULT_EVENT_CREATION_CONFIG,
      );
    });

    it('should merge the default config with props.eventCreation when it is an object', () => {
      const customConfig = {
        duration: 60,
      };
      const state = getEventCalendarStateFromParameters({
        events: [],
        eventCreation: customConfig,
      });
      expect(schedulerEventSelectors.creationConfig(state)).to.deep.equal({
        ...DEFAULT_EVENT_CREATION_CONFIG,
        ...customConfig,
      });
    });

    it('should keep the unit of the `eventCreation` prop with its duration', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
        eventCreation: { duration: 2, durationUnit: 'hour', interaction: 'double-click' },
      });
      expect(schedulerEventSelectors.creationConfig(state)).to.deep.equal({
        interaction: 'double-click',
        duration: 2,
        durationUnit: 'hour',
      });
    });

    it('should ignore a unit that comes without a duration', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
        eventCreation: { durationUnit: 'day' },
      });
      expect(schedulerEventSelectors.creationConfig(state)).to.deep.equal(
        DEFAULT_EVENT_CREATION_CONFIG,
      );
    });

    it('should return false when the scheduler is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
        readOnly: true,
        eventCreation: true,
      });
      expect(schedulerEventSelectors.creationConfig(state)).to.equal(false);
    });

    // See `canWriteEventDates` above: a defined structure that only maps an unrelated property
    // is a different input than no structure at all, and must not disable creation either.
    it('should return the default config when eventModelStructure maps only an unrelated property', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        eventCreation: true,
        eventModelStructure: titleOnlyEventModelStructure,
      });
      expect(schedulerEventSelectors.creationConfig(state)).to.deep.equal(
        DEFAULT_EVENT_CREATION_CONFIG,
      );
    });

    it('should return false when the start property is declared without a setter', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        eventCreation: true,
        eventModelStructure: {
          start: { getter: (event) => event.start },
        },
      });
      expect(schedulerEventSelectors.creationConfig(state)).to.equal(false);
    });

    it('should return false when the end property is declared without a setter', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        eventCreation: true,
        eventModelStructure: {
          end: { getter: (event) => event.end },
        },
      });
      expect(schedulerEventSelectors.creationConfig(state)).to.equal(false);
    });
  });

  describe('defaultEventDuration', () => {
    it('should return 30 minutes by default', () => {
      const state = getEventCalendarStateFromParameters({ events: [] });
      expect(schedulerEventSelectors.defaultEventDuration(state)).to.deep.equal({
        duration: 30,
        durationUnit: 'minute',
      });
    });

    it('should read a duration without unit in minutes', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
        eventCreation: { duration: 60 },
      });
      expect(schedulerEventSelectors.defaultEventDuration(state)).to.deep.equal({
        duration: 60,
        durationUnit: 'minute',
      });
    });

    it('should ignore a unit that comes without a duration', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
        eventCreation: { durationUnit: 'day' },
      });
      expect(schedulerEventSelectors.defaultEventDuration(state)).to.deep.equal({
        duration: 30,
        durationUnit: 'minute',
      });
    });

    it('should return the duration of the `eventCreation` prop with its unit', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
        readOnly: true,
        eventCreation: { duration: 2, durationUnit: 'hour' },
      });
      expect(schedulerEventSelectors.defaultEventDuration(state)).to.deep.equal({
        duration: 2,
        durationUnit: 'hour',
      });
    });
  });

  describe('isDeletable', () => {
    it.each([
      { readOnly: false, resourceReadOnly: true, eventReadOnly: undefined, expected: false },
      { readOnly: true, resourceReadOnly: false, eventReadOnly: undefined, expected: true },
      { readOnly: true, resourceReadOnly: true, eventReadOnly: false, expected: true },
      { readOnly: false, resourceReadOnly: false, eventReadOnly: true, expected: false },
    ])(
      'should return $expected for readOnly=$readOnly, resource=$resourceReadOnly, event=$eventReadOnly',
      ({ readOnly, resourceReadOnly, eventReadOnly, expected }) => {
        const resource = ResourceBuilder.new().areEventsReadOnly(resourceReadOnly).build();
        const event = { ...defaultEvent, resource: resource.id, readOnly: eventReadOnly };
        const state = getEventCalendarStateFromParameters({
          events: [event],
          resources: [resource],
          readOnly,
        });
        expect(schedulerEventSelectors.isDeletable(state, event.id)).to.equal(expected);
      },
    );

    it('should fall back to the readOnly prop when the event has no override', () => {
      const state = getEventCalendarStateFromParameters({ events: [defaultEvent], readOnly: true });
      expect(schedulerEventSelectors.isDeletable(state, defaultEvent.id)).to.equal(false);
    });

    it('should return false for an unknown event', () => {
      const state = getEventCalendarStateFromParameters({ events: [] });
      expect(schedulerEventSelectors.isDeletable(state, defaultEvent.id)).to.equal(false);
    });
  });

  describe('canHaveMultipleResources', () => {
    it('should return the configured value when eventCreation.canHaveMultipleResources is true', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
        eventCreation: { canHaveMultipleResources: true },
      });
      expect(schedulerEventSelectors.canHaveMultipleResources(state)).to.equal(true);
    });

    it('should return the configured value when eventCreation.canHaveMultipleResources is false', () => {
      const state = getEventCalendarStateFromParameters({
        events: [],
        eventCreation: { canHaveMultipleResources: false },
      });
      expect(schedulerEventSelectors.canHaveMultipleResources(state)).to.equal(false);
    });

    it('should infer from the data when eventCreation is the boolean `true` instead of an object', () => {
      const resource = ResourceBuilder.new().build();
      const eventWithArrayResource = EventBuilder.new().resources([resource]).build();
      const state = getEventCalendarStateFromParameters({
        events: [eventWithArrayResource],
        eventCreation: true,
      });
      expect(schedulerEventSelectors.canHaveMultipleResources(state)).to.equal(true);
    });

    it('should infer from the data when eventCreation is not set', () => {
      const resource = ResourceBuilder.new().build();
      const eventWithStringResource = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [eventWithStringResource],
      });
      expect(schedulerEventSelectors.canHaveMultipleResources(state)).to.equal(false);
    });

    it('should scan events in order and stop at the first one with a resource (string first)', () => {
      const resource = ResourceBuilder.new().build();
      const stringFirst = EventBuilder.new().resource(resource).build();
      const arraySecond = EventBuilder.new().resources([resource]).build();
      const state = getEventCalendarStateFromParameters({
        events: [stringFirst, arraySecond],
      });
      expect(schedulerEventSelectors.canHaveMultipleResources(state)).to.equal(false);
    });

    it('should scan events in order and stop at the first one with a resource (array first)', () => {
      const resource = ResourceBuilder.new().build();
      const arrayFirst = EventBuilder.new().resources([resource]).build();
      const stringSecond = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [arrayFirst, stringSecond],
      });
      expect(schedulerEventSelectors.canHaveMultipleResources(state)).to.equal(true);
    });

    it('should skip events without a resource while scanning for the first shape', () => {
      const resource = ResourceBuilder.new().build();
      const noResource = EventBuilder.new().build();
      const stringResource = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [noResource, stringResource],
      });
      expect(schedulerEventSelectors.canHaveMultipleResources(state)).to.equal(false);
    });

    it('should default to "multiple" when no event in the data has a resource at all', () => {
      const noResource = EventBuilder.new().build();
      const state = getEventCalendarStateFromParameters({
        events: [noResource],
      });
      expect(schedulerEventSelectors.canHaveMultipleResources(state)).to.equal(true);
    });

    it('should default to "multiple" when there are no events at all', () => {
      const state = getEventCalendarStateFromParameters({ events: [] });
      expect(schedulerEventSelectors.canHaveMultipleResources(state)).to.equal(true);
    });

    it('should still resolve via inference when the scheduler is read-only (creationConfig would be false)', () => {
      const resource = ResourceBuilder.new().build();
      const eventWithArrayResource = EventBuilder.new().resources([resource]).build();
      const state = getEventCalendarStateFromParameters({
        events: [eventWithArrayResource],
        readOnly: true,
      });
      expect(schedulerEventSelectors.canHaveMultipleResources(state)).to.equal(true);
    });
  });

  describe('isDraggable', () => {
    it('should return true when areEventsDraggable is not defined', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsDraggable: undefined,
      });
      expect(schedulerEventSelectors.isDraggable(state, defaultEvent.id)).to.equal(true);
    });

    it('should return false when areEventsDraggable is false', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsDraggable: false,
      });
      expect(schedulerEventSelectors.isDraggable(state, defaultEvent.id)).to.equal(false);
    });

    it('should return false when the event is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [readOnlyEvent],
        areEventsDraggable: true,
      });
      expect(schedulerEventSelectors.isDraggable(state, readOnlyEvent.id)).to.equal(false);
    });

    it('should return false when the calendar is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsDraggable: true,
        readOnly: true,
      });
      expect(schedulerEventSelectors.isDraggable(state, defaultEvent.id)).to.equal(false);
    });

    it('should return false when the event start property is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsDraggable: true,
        eventModelStructure: {
          start: { getter: (event) => event.start },
        },
      });
      expect(schedulerEventSelectors.isDraggable(state, defaultEvent.id)).to.equal(false);
    });

    it('should return false when the event end property is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsDraggable: true,
        eventModelStructure: {
          end: { getter: (event) => event.end },
        },
      });
      expect(schedulerEventSelectors.isDraggable(state, defaultEvent.id)).to.equal(false);
    });

    it('should return true when areEventsDraggable is true and the event is not read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsDraggable: true,
      });
      expect(schedulerEventSelectors.isDraggable(state, defaultEvent.id)).to.equal(true);
    });

    it('should return true when resource.areEventsDraggable is true and event has no draggable property', () => {
      const resource = ResourceBuilder.new().areEventsDraggable().build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsDraggable: false,
      });
      expect(schedulerEventSelectors.isDraggable(state, event.id)).to.equal(true);
    });

    it('should return false when resource.areEventsDraggable is false and event has no draggable property', () => {
      const resource = ResourceBuilder.new().areEventsDraggable(false).build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsDraggable: true,
      });
      expect(schedulerEventSelectors.isDraggable(state, event.id)).to.equal(false);
    });

    it('should use event.draggable over resource.areEventsDraggable when both are defined', () => {
      const resource = ResourceBuilder.new().areEventsDraggable(false).build();
      const event = EventBuilder.new().resource(resource).draggable(true).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsDraggable: false,
      });
      expect(schedulerEventSelectors.isDraggable(state, event.id)).to.equal(true);
    });

    it('should return false when event.draggable is false even if resource.areEventsDraggable is true', () => {
      const resource = ResourceBuilder.new().areEventsDraggable().build();
      const event = EventBuilder.new().resource(resource).draggable(false).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsDraggable: true,
      });
      expect(schedulerEventSelectors.isDraggable(state, event.id)).to.equal(false);
    });

    it('should fall back to areEventsDraggable when resource has no areEventsDraggable property', () => {
      const resource = ResourceBuilder.new().build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsDraggable: true,
      });
      expect(schedulerEventSelectors.isDraggable(state, event.id)).to.equal(true);
    });

    it('should inherit areEventsDraggable from ancestor resource when child resource does not define it', () => {
      const childResource = ResourceBuilder.new().build();
      const parentResource = ResourceBuilder.new()
        .areEventsDraggable()
        .children([childResource])
        .build();
      const event = EventBuilder.new().resource(childResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [parentResource],
        areEventsDraggable: false,
      });
      expect(schedulerEventSelectors.isDraggable(state, event.id)).to.equal(true);
    });

    it('should use child resource areEventsDraggable over parent resource when both are defined', () => {
      const childResource = ResourceBuilder.new().areEventsDraggable(false).build();
      const parentResource = ResourceBuilder.new()
        .areEventsDraggable()
        .children([childResource])
        .build();
      const event = EventBuilder.new().resource(childResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [parentResource],
        areEventsDraggable: true,
      });
      expect(schedulerEventSelectors.isDraggable(state, event.id)).to.equal(false);
    });

    it('should inherit areEventsDraggable from grandparent resource when parent and child do not define it', () => {
      const grandchildResource = ResourceBuilder.new().build();
      const parentResource = ResourceBuilder.new().children([grandchildResource]).build();
      const grandparentResource = ResourceBuilder.new()
        .areEventsDraggable()
        .children([parentResource])
        .build();
      const event = EventBuilder.new().resource(grandchildResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [grandparentResource],
        areEventsDraggable: false,
      });
      expect(schedulerEventSelectors.isDraggable(state, event.id)).to.equal(true);
    });
  });

  describe('isResizable', () => {
    it('should return true when areEventsResizable is not defined', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsResizable: undefined,
      });
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'end')).to.equal(true);
    });

    it('should return false when areEventsResizable is false', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'end')).to.equal(false);
    });

    it('should return false when the event is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [readOnlyEvent],
        areEventsResizable: true,
      });
      expect(schedulerEventSelectors.isResizable(state, readOnlyEvent.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, readOnlyEvent.id, 'end')).to.equal(false);
    });

    it('should return false when the calendar is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsResizable: true,
        readOnly: true,
      });
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'end')).to.equal(false);
    });

    // A resize only commits the side being resized, so a getter-only `start` only blocks the
    // "start" handle — the writable "end" side stays resizable.
    it('should return false for the "start" side when the event start property is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsResizable: true,
        eventModelStructure: {
          start: { getter: (event) => event.start },
        },
      });
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'end')).to.equal(true);
    });

    it('should return false for the "end" side when the event end property is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsResizable: true,
        eventModelStructure: {
          end: { getter: (event) => event.end },
        },
      });
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'end')).to.equal(false);
    });

    it('should return true when areEventsResizable is true and the event is not read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsResizable: true,
      });
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'end')).to.equal(true);
    });

    it('should return true for the start side when areEventsResizable is "start" and the event is not read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsResizable: 'start',
      });
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'end')).to.equal(false);
    });

    it('should return true for the end side when areEventsResizable is "end" and the event is not read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        areEventsResizable: 'end',
      });
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, defaultEvent.id, 'end')).to.equal(true);
    });

    it('should return false when areEventsResizable is true but event.resizable is false', () => {
      const event = EventBuilder.new().resizable(false).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        areEventsResizable: true,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(false);
    });

    it('should return true when areEventsResizable is false and event.resizable is true', () => {
      const event = EventBuilder.new().resizable(true).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(true);
    });

    it('should return true for the start side when areEventsResizable is false and event.resizable is "start"', () => {
      const event = EventBuilder.new().resizable('start').build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(false);
    });

    it('should return true for the end side when areEventsResizable is false and event.resizable is "end"', () => {
      const event = EventBuilder.new().resizable('end').build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(true);
    });

    it('should return true when resource.areEventsResizable is true and event has no resizable property', () => {
      const resource = ResourceBuilder.new().areEventsResizable().build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(true);
    });

    it('should return false when resource.areEventsResizable is false and event has no resizable property', () => {
      const resource = ResourceBuilder.new().areEventsResizable(false).build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsResizable: true,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(false);
    });

    it('should return true for start side when resource.areEventsResizable is "start" and event has no resizable property', () => {
      const resource = ResourceBuilder.new().areEventsResizable('start').build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(false);
    });

    it('should return true for end side when resource.areEventsResizable is "end" and event has no resizable property', () => {
      const resource = ResourceBuilder.new().areEventsResizable('end').build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(true);
    });

    it('should use event.resizable over resource.areEventsResizable when both are defined', () => {
      const resource = ResourceBuilder.new().areEventsResizable(false).build();
      const event = EventBuilder.new().resource(resource).resizable(true).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(true);
    });

    it('should return false when event.resizable is false even if resource.areEventsResizable is true', () => {
      const resource = ResourceBuilder.new().areEventsResizable().build();
      const event = EventBuilder.new().resource(resource).resizable(false).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsResizable: true,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(false);
    });

    it('should fall back to areEventsResizable when resource has no areEventsResizable property', () => {
      const resource = ResourceBuilder.new().build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsResizable: true,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(true);
    });

    it('should handle event.resizable "start" overriding resource.areEventsResizable "end"', () => {
      const resource = ResourceBuilder.new().areEventsResizable('end').build();
      const event = EventBuilder.new().resource(resource).resizable('start').build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(false);
    });

    it('should inherit areEventsResizable from ancestor resource when child resource does not define it', () => {
      const childResource = ResourceBuilder.new().build();
      const parentResource = ResourceBuilder.new()
        .areEventsResizable()
        .children([childResource])
        .build();
      const event = EventBuilder.new().resource(childResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [parentResource],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(true);
    });

    it('should use child resource areEventsResizable over parent resource when both are defined', () => {
      const childResource = ResourceBuilder.new().areEventsResizable(false).build();
      const parentResource = ResourceBuilder.new()
        .areEventsResizable()
        .children([childResource])
        .build();
      const event = EventBuilder.new().resource(childResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [parentResource],
        areEventsResizable: true,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(false);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(false);
    });

    it('should inherit areEventsResizable from grandparent resource when parent and child do not define it', () => {
      const grandchildResource = ResourceBuilder.new().build();
      const parentResource = ResourceBuilder.new().children([grandchildResource]).build();
      const grandparentResource = ResourceBuilder.new()
        .areEventsResizable()
        .children([parentResource])
        .build();
      const event = EventBuilder.new().resource(grandchildResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [grandparentResource],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(true);
    });

    it('should inherit side-specific areEventsResizable from parent resource', () => {
      const childResource = ResourceBuilder.new().build();
      const parentResource = ResourceBuilder.new()
        .areEventsResizable('start')
        .children([childResource])
        .build();
      const event = EventBuilder.new().resource(childResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [parentResource],
        areEventsResizable: false,
      });
      expect(schedulerEventSelectors.isResizable(state, event.id, 'start')).to.equal(true);
      expect(schedulerEventSelectors.isResizable(state, event.id, 'end')).to.equal(false);
    });
  });

  describe('color', () => {
    it('should return state eventColor when event has no color and no resource', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        eventColor: 'teal',
      });
      expect(schedulerEventSelectors.color(state, defaultEvent.id, undefined)).to.equal('teal');
    });

    it('should return event color when event has a color', () => {
      const event = EventBuilder.new().color('red').build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        eventColor: 'teal',
      });
      expect(schedulerEventSelectors.color(state, event.id, undefined)).to.equal('red');
    });

    it('should return resource eventColor when event has no color', () => {
      const resource = ResourceBuilder.new().eventColor('purple').build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        eventColor: 'teal',
      });
      expect(schedulerEventSelectors.color(state, event.id, undefined)).to.equal('purple');
    });

    it('should use event color over resource eventColor when both are defined', () => {
      const resource = ResourceBuilder.new().eventColor('purple').build();
      const event = EventBuilder.new().resource(resource).color('red').build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        eventColor: 'teal',
      });
      expect(schedulerEventSelectors.color(state, event.id, undefined)).to.equal('red');
    });

    it('should fall back to state eventColor when resource has no eventColor', () => {
      const resource = ResourceBuilder.new().build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        eventColor: 'teal',
      });
      expect(schedulerEventSelectors.color(state, event.id, undefined)).to.equal('teal');
    });

    it('should inherit eventColor from ancestor resource when child resource does not define it', () => {
      const childResource = ResourceBuilder.new().build();
      const parentResource = ResourceBuilder.new()
        .eventColor('purple')
        .children([childResource])
        .build();
      const event = EventBuilder.new().resource(childResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [parentResource],
        eventColor: 'teal',
      });
      expect(schedulerEventSelectors.color(state, event.id, undefined)).to.equal('purple');
    });

    it('should use child resource eventColor over parent resource when both are defined', () => {
      const childResource = ResourceBuilder.new().eventColor('blue').build();
      const parentResource = ResourceBuilder.new()
        .eventColor('purple')
        .children([childResource])
        .build();
      const event = EventBuilder.new().resource(childResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [parentResource],
        eventColor: 'teal',
      });
      expect(schedulerEventSelectors.color(state, event.id, undefined)).to.equal('blue');
    });

    it('should inherit eventColor from grandparent resource when parent and child do not define it', () => {
      const grandchildResource = ResourceBuilder.new().build();
      const parentResource = ResourceBuilder.new().children([grandchildResource]).build();
      const grandparentResource = ResourceBuilder.new()
        .eventColor('purple')
        .children([parentResource])
        .build();
      const event = EventBuilder.new().resource(grandchildResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [grandparentResource],
        eventColor: 'teal',
      });
      expect(schedulerEventSelectors.color(state, event.id, undefined)).to.equal('purple');
    });

    it('should use nearest ancestor eventColor over more distant ancestor', () => {
      const grandchildResource = ResourceBuilder.new().build();
      const parentResource = ResourceBuilder.new()
        .eventColor('blue')
        .children([grandchildResource])
        .build();
      const grandparentResource = ResourceBuilder.new()
        .eventColor('purple')
        .children([parentResource])
        .build();
      const event = EventBuilder.new().resource(grandchildResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [grandparentResource],
        eventColor: 'teal',
      });
      expect(schedulerEventSelectors.color(state, event.id, undefined)).to.equal('blue');
    });
  });

  describe('isReadOnly', () => {
    it('should return false by default', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
      });
      expect(schedulerEventSelectors.isReadOnly(state, defaultEvent.id)).to.equal(false);
    });

    it('should return true when the calendar is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        readOnly: true,
      });
      expect(schedulerEventSelectors.isReadOnly(state, defaultEvent.id)).to.equal(true);
    });

    it('should return true when the event is read-only', () => {
      const state = getEventCalendarStateFromParameters({
        events: [readOnlyEvent],
      });
      expect(schedulerEventSelectors.isReadOnly(state, readOnlyEvent.id)).to.equal(true);
    });

    it('should return true when resource.areEventsReadOnly is true and event has no readOnly property', () => {
      const resource = ResourceBuilder.new().areEventsReadOnly().build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
      });
      expect(schedulerEventSelectors.isReadOnly(state, event.id)).to.equal(true);
    });

    it('should return false when resource.areEventsReadOnly is false and event has no readOnly property', () => {
      const resource = ResourceBuilder.new().areEventsReadOnly(false).build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
      });
      expect(schedulerEventSelectors.isReadOnly(state, event.id)).to.equal(false);
    });

    it('should use resource.areEventsReadOnly over component readOnly when both are defined', () => {
      const resource = ResourceBuilder.new().areEventsReadOnly(false).build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        readOnly: true,
      });
      expect(schedulerEventSelectors.isReadOnly(state, event.id)).to.equal(false);
    });

    it('should use event.readOnly over resource.areEventsReadOnly when both are defined', () => {
      const resource = ResourceBuilder.new().areEventsReadOnly(false).build();
      const event = EventBuilder.new().resource(resource).readOnly().build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
      });
      expect(schedulerEventSelectors.isReadOnly(state, event.id)).to.equal(true);
    });

    it('should fall back to component readOnly when resource has no areEventsReadOnly property', () => {
      const resource = ResourceBuilder.new().build();
      const event = EventBuilder.new().resource(resource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [resource],
        readOnly: true,
      });
      expect(schedulerEventSelectors.isReadOnly(state, event.id)).to.equal(true);
    });

    it('should use event.readOnly=false over component readOnly=true', () => {
      const event = EventBuilder.new().readOnly(false).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        readOnly: true,
      });
      expect(schedulerEventSelectors.isReadOnly(state, event.id)).to.equal(false);
    });

    it('should inherit areEventsReadOnly from ancestor resource when child resource does not define it', () => {
      const childResource = ResourceBuilder.new().build();
      const parentResource = ResourceBuilder.new()
        .areEventsReadOnly()
        .children([childResource])
        .build();
      const event = EventBuilder.new().resource(childResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [parentResource],
        readOnly: false,
      });
      expect(schedulerEventSelectors.isReadOnly(state, event.id)).to.equal(true);
    });

    it('should use child resource areEventsReadOnly over parent resource when both are defined', () => {
      const childResource = ResourceBuilder.new().areEventsReadOnly(false).build();
      const parentResource = ResourceBuilder.new()
        .areEventsReadOnly()
        .children([childResource])
        .build();
      const event = EventBuilder.new().resource(childResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [parentResource],
        readOnly: true,
      });
      expect(schedulerEventSelectors.isReadOnly(state, event.id)).to.equal(false);
    });

    it('should inherit areEventsReadOnly from grandparent resource when parent and child do not define it', () => {
      const grandchildResource = ResourceBuilder.new().build();
      const parentResource = ResourceBuilder.new().children([grandchildResource]).build();
      const grandparentResource = ResourceBuilder.new()
        .areEventsReadOnly()
        .children([parentResource])
        .build();
      const event = EventBuilder.new().resource(grandchildResource).build();
      const state = getEventCalendarStateFromParameters({
        events: [event],
        resources: [grandparentResource],
        readOnly: false,
      });
      expect(schedulerEventSelectors.isReadOnly(state, event.id)).to.equal(true);
    });
  });

  describe('canWriteEventDates', () => {
    it('should return true by default', () => {
      const state = getEventCalendarStateFromParameters({ events: [defaultEvent] });
      expect(schedulerEventSelectors.canWriteEventDates(state)).to.equal(true);
    });

    // Distinct from "by default": a *defined* `eventModelStructure` that simply doesn't mention
    // `start` / `end` should leave them on the built-in default access, not treat the property
    // as declared-without-a-setter.
    it('should return true when eventModelStructure maps only an unrelated property', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        eventModelStructure: titleOnlyEventModelStructure,
      });
      expect(schedulerEventSelectors.canWriteEventDates(state)).to.equal(true);
    });

    it('should return false when the start property is declared without a setter', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        eventModelStructure: {
          start: { getter: (event) => event.start },
        },
      });
      expect(schedulerEventSelectors.canWriteEventDates(state)).to.equal(false);
    });

    it('should return false when the end property is declared without a setter', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        eventModelStructure: {
          end: { getter: (event) => event.end },
        },
      });
      expect(schedulerEventSelectors.canWriteEventDates(state)).to.equal(false);
    });

    // Structural only: no event is read-only in this state, so any event's dates could not move.
    it('should not fold in whether any particular event is read-only', () => {
      const state = getEventCalendarStateFromParameters({ events: [readOnlyEvent] });
      expect(schedulerEventSelectors.canWriteEventDates(state)).to.equal(true);
    });
  });

  describe('unwritableDates', () => {
    it('should return no date by default', () => {
      const state = getEventCalendarStateFromParameters({ events: [defaultEvent] });
      expect(schedulerEventSelectors.unwritableDates(state)).to.deep.equal([]);
    });

    // See `canWriteEventDates` above: a defined structure that only maps an unrelated property
    // is a different input than no structure at all.
    it('should return no date when eventModelStructure maps only an unrelated property', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        eventModelStructure: titleOnlyEventModelStructure,
      });
      expect(schedulerEventSelectors.unwritableDates(state)).to.deep.equal([]);
    });

    // Per-property, unlike `canWriteEventDates`: a getter-only `start` doesn't affect `end`.
    it('should return only the dates declared without a setter', () => {
      const state = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        eventModelStructure: {
          start: { getter: (event) => event.start },
        },
      });
      expect(schedulerEventSelectors.unwritableDates(state)).to.deep.equal(['start']);

      const bothState = getEventCalendarStateFromParameters({
        events: [defaultEvent],
        eventModelStructure: {
          start: { getter: (event) => event.start },
          end: { getter: (event) => event.end },
        },
      });
      expect(schedulerEventSelectors.unwritableDates(bothState)).to.deep.equal(['start', 'end']);
    });
  });
});
