import { getMinutesInDay, getTimezoneId, toMsInDay } from '@mui/x-scheduler-internals/internals';
import {
  addDays,
  createDate,
  EventBuilder,
  ResourceBuilder,
  setSystemTimezone,
  startOfDay,
  utcJuly4AllDayBuilder,
} from 'test/utils/scheduler';
import { isJSDOM } from 'test/utils/skipIf';
import { createRenderer } from '@mui/internal-test-utils/createRenderer';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { vi, describe, it, expect } from 'vitest';
import { EventCalendarStore } from '../EventCalendarStore';
import type { CalendarView, SchedulerEventOccurrence } from '../../models';

const DEFAULT_PARAMS = { events: [] };

describe('Core - EventCalendarStore', () => {
  describe('create', () => {
    createRenderer({ clockConfig: new Date(2012, 4, 3, 14, 30, 15, 743) });

    it('should throw when the display timezone is the removed "system" alias', () => {
      expect(
        () => new EventCalendarStore({ ...DEFAULT_PARAMS, displayTimezone: 'system' }),
      ).to.throw('MUI X Scheduler: The `displayTimezone` "system" is not a supported timezone.');
    });

    it.each(['IST', 'Not/A_Timezone'])(
      'should throw an error naming the display timezone %s when it is not a timezone identifier',
      (displayTimezone) => {
        const message = `MUI X Scheduler: The \`displayTimezone\` "${displayTimezone}" is not a supported timezone.`;
        expect(() => new EventCalendarStore({ ...DEFAULT_PARAMS, displayTimezone })).to.throw(
          message,
        );
        const store = new EventCalendarStore(DEFAULT_PARAMS);
        expect(() =>
          store.updateStateFromParameters({ ...DEFAULT_PARAMS, displayTimezone }),
        ).to.throw(message);
      },
    );

    it('should hold the display timezone by its identifier', () => {
      const store = new EventCalendarStore({
        ...DEFAULT_PARAMS,
        displayTimezone: 'america/new_york',
      });
      expect(store.state.displayTimezone).to.equal('America/New_York');

      store.updateStateFromParameters({ ...DEFAULT_PARAMS, displayTimezone: '+05:30' });
      expect(store.state.displayTimezone).to.equal('+05:30');
    });

    it.skipIf(!isJSDOM)(
      'should read the default display timezone and the occurrences in the timezone of the system',
      () => {
        setSystemTimezone('America/New_York');
        const store = new EventCalendarStore({
          events: [EventBuilder.new().id('meeting').singleDay('2025-07-04T09:00:00').build()],
        });

        expect(store.state.displayTimezone).to.equal('America/New_York');
        const { start } = store.state.processedEventLookup.get('meeting')!;
        expect(start.timeZoneId).to.equal('America/New_York');
        expect(start.toPlainDateTime().toString()).to.equal('2025-07-04T09:00:00');
      },
    );

    it.skipIf(!isJSDOM)(
      'should display the occurrences at the offset Date applies when the timezone of the system has no name',
      () => {
        // A POSIX `TZ`, which `Intl` doesn't name: `Date` applies -03:00.
        setSystemTimezone('UTC+3');
        const store = new EventCalendarStore({
          events: [EventBuilder.new().id('meeting').singleDay('2025-07-04T09:00:00').build()],
        });

        expect(store.state.displayTimezone).to.equal('-03:00');
        const { start } = store.state.processedEventLookup.get('meeting')!;
        expect(start.toPlainDateTime().toString()).to.equal('2025-07-04T09:00:00');
      },
    );

    it('should initialize default state', () => {
      const store = new EventCalendarStore(DEFAULT_PARAMS);

      const expectedState = {
        dateLocale: 'en-US',
        areEventsDraggable: true,
        areEventsResizable: true,
        canDragEventsFromTheOutside: false,
        canDropEventsToTheOutside: false,
        copiedEvent: null,
        selection: null,
        eventColor: 'teal',
        eventCreation: true,
        eventDeletion: { confirmation: true },
        eventIdList: [],
        eventModelList: [],
        eventModelLookup: new Map(),
        eventModelStructure: undefined,
        // The timezone of the system, by its identifier.
        displayTimezone: getTimezoneId('default'),
        editingOccurrence: null,
        nowTimestamp: Date.now(),
        occurrencePlaceholder: null,
        pendingDeleteConfirmation: null,
        pendingRecurringEventOperation: null,
        preferences: EMPTY_OBJECT,
        preferencesMenuConfig: {
          toggleWeekendVisibility: true,
          toggleWeekNumberVisibility: true,
          toggleEmptyDaysInAgenda: true,
          toggleAmpm: true,
          toggleWeekStartsOn: false,
        },
        processedEventLookup: new Map(),
        processedResourceLookup: new Map(),
        readOnly: false,
        recurringEventsPlugin: null,
        shouldEventRequireResource: false,
        resourceChildrenIdLookup: new Map(),
        resourceIdList: [],
        resourceModelStructure: undefined,
        showCurrentTimeIndicator: true,
        view: 'week',
        viewConfig: {},
        viewDefinition: null,
        views: ['day', 'week', 'month', 'agenda'],
        visibleDate: startOfDay(new Date()),
        visibleResources: {},
        collapsedResources: {},
        isLoading: false,
        errors: [],
      };

      expect(store.state).to.deep.equal(expectedState);
    });

    it('should use the default of a `preferencesMenuConfig` key passed as `undefined`', () => {
      const store = new EventCalendarStore({
        ...DEFAULT_PARAMS,
        preferencesMenuConfig: { toggleWeekStartsOn: undefined },
      });
      expect(store.state.preferencesMenuConfig).to.have.property('toggleWeekStartsOn', false);
    });

    it('should respect an explicit `shouldEventRequireResource={true}`', () => {
      const store = new EventCalendarStore({
        ...DEFAULT_PARAMS,
        shouldEventRequireResource: true,
        resources: [ResourceBuilder.new().build()],
      });
      expect(store.state.shouldEventRequireResource).to.equal(true);
    });

    it('should warn in dev when `shouldEventRequireResource` is `true` but no resources are configured', () => {
      expect(() => {
        // eslint-disable-next-line no-new
        new EventCalendarStore({
          ...DEFAULT_PARAMS,
          shouldEventRequireResource: true,
          resources: [],
        });
      }).toWarnDev([
        'MUI X Scheduler: `shouldEventRequireResource` is `true` but no resources are configured.',
      ]);
    });
  });

  describe('editing state machine', () => {
    // The editing methods only read `occurrence.key`, so a minimal occurrence suffices.
    const occurrence = (id: string) => ({ id, key: id }) as any;

    describe('startEditing', () => {
      it('should record the occurrence in edit mode by default', () => {
        const store = new EventCalendarStore(DEFAULT_PARAMS);
        const edited = occurrence('event-1');

        store.startEditing(edited);

        expect(store.state.editingOccurrence).to.deep.equal({ occurrence: edited, mode: 'edit' });
      });

      it('should honor an explicit mode', () => {
        const store = new EventCalendarStore(DEFAULT_PARAMS);

        store.startEditing(occurrence('event-1'), 'armed');

        expect(store.state.editingOccurrence?.mode).to.equal('armed');
      });

      it('should call `onEventEditingStart` with the occurrence before recording the editing state', () => {
        const onEventEditingStart = vi.fn();
        const store = new EventCalendarStore({ ...DEFAULT_PARAMS, onEventEditingStart });
        const edited = occurrence('event-1');

        store.startEditing(edited);

        expect(onEventEditingStart.mock.calls.length).to.equal(1);
        expect(onEventEditingStart.mock.lastCall?.[0]).to.equal(edited);
        expect(onEventEditingStart.mock.lastCall?.[1].reason).to.equal('edit');
        expect(onEventEditingStart.mock.lastCall?.[1].occurrence).to.equal(edited);
        expect(store.state.editingOccurrence).to.deep.equal({ occurrence: edited, mode: 'edit' });
      });

      it('should disarm when `onEventEditingStart` cancels the armed → edit transition', () => {
        const onEventEditingStart = vi.fn((_occurrence, eventDetails) => eventDetails.cancel());
        const store = new EventCalendarStore({ ...DEFAULT_PARAMS, onEventEditingStart });
        store.startEditing(occurrence('event-1'), 'armed');

        store.setEditingMode('edit');

        expect(onEventEditingStart.mock.calls.length).to.equal(1);
        // The armed state keeps document-wide guards active, so a canceled edit fully disarms.
        expect(store.state.editingOccurrence).to.equal(null);
      });

      it('should not record the editing state when `onEventEditingStart` cancels', () => {
        const onEventEditingStart = vi.fn((_occurrence, eventDetails) => eventDetails.cancel());
        const store = new EventCalendarStore({ ...DEFAULT_PARAMS, onEventEditingStart });

        store.startEditing(occurrence('event-1'));

        expect(onEventEditingStart.mock.calls.length).to.equal(1);
        expect(store.state.editingOccurrence).to.equal(null);
      });

      it('should clear the creation placeholder when `onEventEditingStart` cancels a creation', () => {
        const onEventEditingStart = vi.fn((_occurrence, eventDetails) => eventDetails.cancel());
        const store = new EventCalendarStore({ ...DEFAULT_PARAMS, onEventEditingStart });
        const placeholder = {
          type: 'creation',
          surfaceType: 'time-grid',
          start: createDate('2024-01-15T10:00:00').getTime(),
          end: createDate('2024-01-15T10:30:00').getTime(),
        } as any;
        store.setOccurrencePlaceholder(placeholder);

        store.startEditing(occurrence('event-1'));

        expect(onEventEditingStart.mock.lastCall?.[1].reason).to.equal('creation');
        expect(onEventEditingStart.mock.lastCall?.[1].occurrence).to.equal(
          onEventEditingStart.mock.lastCall?.[0],
        );
        expect(store.state.editingOccurrence).to.equal(null);
        expect(store.state.occurrencePlaceholder).to.equal(null);
      });

      it('should forward the native event that initiated the creation placeholder', () => {
        const onEventEditingStart = vi.fn();
        const store = new EventCalendarStore({ ...DEFAULT_PARAMS, onEventEditingStart });
        const nativeEvent = new Event('click');
        const placeholder = {
          type: 'creation',
          surfaceType: 'time-grid',
          start: createDate('2024-01-15T10:00:00').getTime(),
          end: createDate('2024-01-15T10:30:00').getTime(),
        } as any;
        store.setOccurrencePlaceholder(placeholder, nativeEvent);

        store.startEditing(occurrence('event-1'));

        expect(onEventEditingStart.mock.lastCall?.[1].event).to.equal(nativeEvent);
      });
    });

    describe('setEditingMode', () => {
      it('should swap the mode while keeping the same occurrence', () => {
        const store = new EventCalendarStore(DEFAULT_PARAMS);
        const edited = occurrence('event-1');
        store.startEditing(edited, 'armed');

        store.setEditingMode('edit');

        expect(store.state.editingOccurrence).to.deep.equal({ occurrence: edited, mode: 'edit' });
      });

      it('should be a no-op when nothing is being edited', () => {
        const store = new EventCalendarStore(DEFAULT_PARAMS);

        store.setEditingMode('edit');

        expect(store.state.editingOccurrence).to.equal(null);
      });

      it('should keep the same reference when the mode is unchanged', () => {
        const store = new EventCalendarStore(DEFAULT_PARAMS);
        store.startEditing(occurrence('event-1'), 'armed');
        const before = store.state.editingOccurrence;

        store.setEditingMode('armed');

        expect(store.state.editingOccurrence).to.equal(before);
      });
    });

    describe('setEditingOccurrenceTimes', () => {
      it('should refresh the edited occurrence times, keeping the mode', () => {
        const store = new EventCalendarStore(DEFAULT_PARAMS);
        store.startEditing(
          EventBuilder.new().id('event-1').singleDay('2024-01-15T09:00:00').toOccurrence(),
          'armed',
        );
        const start = createDate('2024-01-15T10:00:00');
        const end = createDate('2024-01-15T11:30:00');

        store.setEditingOccurrenceTimes({ start, end });

        const editing = store.state.editingOccurrence!;
        expect(editing.occurrence.start.toPlainDateTime().toString()).to.equal(
          '2024-01-15T10:00:00',
        );
        expect(editing.occurrence.end.toPlainDateTime().toString()).to.equal('2024-01-15T11:30:00');
        expect(editing.mode).to.equal('armed');
      });

      it('should be a no-op when nothing is being edited', () => {
        const store = new EventCalendarStore(DEFAULT_PARAMS);

        store.setEditingOccurrenceTimes({
          start: createDate('2024-01-15T10:00:00'),
          end: createDate('2024-01-15T11:30:00'),
        });

        expect(store.state.editingOccurrence).to.equal(null);
      });

      it('should keep the bounds on the committed instants', () => {
        const store = new EventCalendarStore({
          ...DEFAULT_PARAMS,
          displayTimezone: 'America/New_York',
        });
        const edited = EventBuilder.new()
          .withDataTimezone('UTC')
          .withDisplayTimezone('America/New_York')
          .singleDay('2024-01-15T15:00:00Z', 60)
          .toOccurrence();
        store.startEditing(edited, 'armed');
        const start = createDate('2024-01-15T14:00:00Z');
        const end = createDate('2024-01-15T16:00:00Z');

        store.setEditingOccurrenceTimes({ start, end });

        const editing = store.state.editingOccurrence!.occurrence as SchedulerEventOccurrence;
        expect(editing.start.epochMilliseconds).to.equal(start.getTime());
        expect(editing.end.epochMilliseconds).to.equal(end.getTime());
        // Read in the data timezone: 14:00 UTC.
        expect(toMsInDay(editing.start.epochMilliseconds, editing.timezone)).to.equal(
          14 * 3_600_000,
        );
        // Read in the display timezone: 09:00 in New York.
        expect(getMinutesInDay(editing.start)).to.equal(9 * 60);
        expect(getMinutesInDay(editing.end)).to.equal(11 * 60);
      });

      it('should keep a bound left out on its stored value', () => {
        // An all-day event on July 4th displayed in New York: an end-only resize keeps the
        // untouched start.
        const store = new EventCalendarStore({
          ...DEFAULT_PARAMS,
          displayTimezone: 'America/New_York',
        });
        const edited = utcJuly4AllDayBuilder()
          .withDisplayTimezone('America/New_York')
          .toOccurrence();
        store.startEditing(edited, 'armed');
        // One more day: the exclusive end moves from July 5th to July 6th.
        const end = addDays(new Date(edited.end.epochMilliseconds), 1);

        store.setEditingOccurrenceTimes({ end });

        const editing = store.state.editingOccurrence!.occurrence as SchedulerEventOccurrence;
        expect(editing.start).to.equal(edited.start);
        expect(editing.end.epochMilliseconds).to.equal(end.getTime());
      });
    });

    describe('stopEditing', () => {
      it('should clear the editing state and any in-progress creation placeholder', () => {
        const store = new EventCalendarStore(DEFAULT_PARAMS);
        store.startEditing(occurrence('event-1'), 'edit');
        store.setOccurrencePlaceholder({
          type: 'creation',
          surfaceType: 'time-grid',
          start: createDate('2024-01-15T10:00:00').getTime(),
          end: createDate('2024-01-15T11:00:00').getTime(),
          resourceId: null,
        });

        store.stopEditing();

        expect(store.state.editingOccurrence).to.equal(null);
        expect(store.state.occurrencePlaceholder).to.equal(null);
      });
    });
  });

  describe('setOccurrencePlaceholder', () => {
    const placeholder = {
      type: 'creation',
      surfaceType: 'time-grid',
      start: Date.UTC(2024, 0, 15, 10),
      end: Date.UTC(2024, 0, 15, 11),
      resourceId: null,
    } as const;

    it('should keep the stored placeholder when it receives one with the same fields', () => {
      const store = new EventCalendarStore(DEFAULT_PARAMS);
      const stored = { ...placeholder };
      store.setOccurrencePlaceholder(stored);
      store.setOccurrencePlaceholder({ ...placeholder });

      expect(store.state.occurrencePlaceholder).to.equal(stored);
    });

    it('should store a placeholder whose fields changed', () => {
      const store = new EventCalendarStore(DEFAULT_PARAMS);
      store.setOccurrencePlaceholder({ ...placeholder });
      const moved = { ...placeholder, start: Date.UTC(2024, 0, 15, 10, 30) };
      store.setOccurrencePlaceholder(moved);
      const hidden = { ...moved, isHidden: true };
      store.setOccurrencePlaceholder(hidden);
      expect(store.state.occurrencePlaceholder).to.equal(hidden);

      // A drag that re-enters the surface drops `isHidden`.
      store.setOccurrencePlaceholder(moved);
      expect(store.state.occurrencePlaceholder).to.equal(moved);
    });
  });

  describe('updater', () => {
    it('should sync partial state from new parameters (views)', () => {
      const store = new EventCalendarStore(DEFAULT_PARAMS);

      const newParams = {
        events: DEFAULT_PARAMS.events,
        views: ['day', 'week'] as CalendarView[],
      };

      store.updateStateFromParameters(newParams);
      expect(store.state.views).to.deep.equal(['day', 'week']);
    });

    it('should sync `shouldEventRequireResource` when parameters update', () => {
      const store = new EventCalendarStore(DEFAULT_PARAMS);
      expect(store.state.shouldEventRequireResource).to.equal(false);

      store.updateStateFromParameters({
        ...DEFAULT_PARAMS,
        shouldEventRequireResource: true,
        resources: [ResourceBuilder.new().build()],
      });
      expect(store.state.shouldEventRequireResource).to.equal(true);
    });

    it('should sync `preferencesMenuConfig` when parameters update', () => {
      const store = new EventCalendarStore(DEFAULT_PARAMS);

      store.updateStateFromParameters({ ...DEFAULT_PARAMS, preferencesMenuConfig: false });
      expect(store.state.preferencesMenuConfig).to.equal(false);

      store.updateStateFromParameters({
        ...DEFAULT_PARAMS,
        preferencesMenuConfig: { toggleAmpm: false },
      });
      expect(store.state.preferencesMenuConfig).to.deep.equal({
        toggleWeekendVisibility: true,
        toggleWeekNumberVisibility: true,
        toggleEmptyDaysInAgenda: true,
        toggleAmpm: false,
        toggleWeekStartsOn: false,
      });
    });

    it('should keep the same `preferencesMenuConfig` reference when an inline config is passed again with the same values', () => {
      const store = new EventCalendarStore({
        ...DEFAULT_PARAMS,
        preferencesMenuConfig: { toggleAmpm: false },
      });
      const preferencesMenuConfigBefore = store.state.preferencesMenuConfig;

      store.updateStateFromParameters({
        ...DEFAULT_PARAMS,
        preferencesMenuConfig: { toggleAmpm: false },
      });

      expect(store.state.preferencesMenuConfig).to.equal(preferencesMenuConfigBefore);
    });

    it('should respect controlled `view` (updates to new value)', () => {
      const store = new EventCalendarStore({ ...DEFAULT_PARAMS, view: 'day' });

      store.updateStateFromParameters({ ...DEFAULT_PARAMS, view: 'month' });

      expect(store.state.view).to.equal('month');
    });

    it('should keep initial defaults and warns if default props change after mount', () => {
      const defaultView = 'month';
      const store = new EventCalendarStore({ ...DEFAULT_PARAMS, defaultView });

      expect(() => {
        store.updateStateFromParameters({
          ...DEFAULT_PARAMS,
          resources: [{ id: 'r1', title: 'Resource 1' }],
          defaultView: 'day',
        });
      }).toWarnDev(['MUI X Scheduler: A component is changing the default view state']);

      expect(store.state.view).to.equal(defaultView);
    });

    it('should keep consistent state when switching from uncontrolled → controlled `view` (warns in dev)', () => {
      const store = new EventCalendarStore({ ...DEFAULT_PARAMS, defaultView: 'week' });

      expect(() => {
        store.updateStateFromParameters({ ...DEFAULT_PARAMS, view: 'day' });
      }).toWarnDev('MUI X Scheduler: A component is changing the uncontrolled view state');

      expect(store.state.view).to.equal('day');
    });

    it('should warn and keep current value when switching from controlled → uncontrolled `view`', () => {
      const store = new EventCalendarStore({ ...DEFAULT_PARAMS, view: 'day' });

      expect(() => {
        store.updateStateFromParameters({
          ...DEFAULT_PARAMS,
          resources: [{ id: 'r1', title: 'Resource 1' }],
        });
      }).toWarnDev('MUI X Scheduler: A component is changing the controlled view state');

      expect(store.state.view).to.equal('day');
    });
  });
});
