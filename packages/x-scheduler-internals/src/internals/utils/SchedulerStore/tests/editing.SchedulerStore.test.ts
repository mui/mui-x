import {
  addDays,
  addHours,
  addMinutes,
  createDate,
  createStoreOccurrence,
  createZonedDate,
  EventBuilder,
  premiumStoreClasses,
  ResourceBuilder,
  storeClasses,
  utcJuly4AllDayBuilder,
} from 'test/utils/scheduler';
import type { SchedulerEvent } from '@mui/x-scheduler-internals/models';
import { EventCalendarStore } from '@mui/x-scheduler-internals/use-event-calendar';
import { EventCalendarPremiumStore } from '@mui/x-scheduler-internals-premium/use-event-calendar-premium';
import { schedulerRecurringEventsPlugin } from '@mui/x-scheduler-internals-premium/internals';
import { toPlainDate, toZonedDateTime } from '@mui/x-scheduler-internals/internals';
import { processEvent } from '@mui/x-scheduler-internals/process-event';
import { vi, describe, it, expect } from 'vitest';
import { schedulerEventSelectors, schedulerOtherSelectors } from '../../../../scheduler-selectors';
import { getOccurrenceKey, getRecurringOccurrenceKey } from '../../event-utils';

const DEFAULT_PARAMS = {
  events: [] as SchedulerEvent[],
  resources: [ResourceBuilder.new().build()],
};

const RRULE = { freq: 'DAILY' } as any;

// Mirrors `datesNotWritableReason` in `SchedulerStore.utils.ts`: `toWarnDev` matches by
// `includes`, so asserting only the first line of a warning never pins this text. Every fixture
// in this file locks `start` only.
const DATES_NOT_WRITABLE_REASON =
  '`eventModelStructure` declares `start` with a getter but no setter, so it cannot be written back to your event model. Add a `setter` to make it editable.';

// A minimal edited occurrence of a recurring series (only the fields `repointEditingOccurrence` reads).
function armRecurringOccurrence(store: any) {
  const start = toZonedDateTime(Date.parse('2025-07-07T09:00:00Z'), 'default');
  const end = toZonedDateTime(Date.parse('2025-07-07T10:00:00Z'), 'default');
  const editedOccurrence = {
    id: 'standup',
    key: 'standup::2025-07-07',
    start,
    end,
    timezone: 'default',
    rrule: RRULE,
  } as any;
  store.startEditing(editedOccurrence, 'armed');
}

storeClasses.forEach((storeClass) => {
  describe(`Editing - ${storeClass.name}`, () => {
    // The edited occurrence is a snapshot; nothing re-checks that it is still rendered. Left behind
    // by a navigation, its action toolbar would edit or delete an event that is off screen.
    describe('navigation', () => {
      const uiEvent = {} as any;

      it('should stop editing when the visible date changes', () => {
        const store = new storeClass.Value({ ...DEFAULT_PARAMS });
        armRecurringOccurrence(store);

        store.goToDate(createDate('2025-07-14T00:00:00Z'), uiEvent);

        expect(schedulerOtherSelectors.editingOccurrence(store.state)).to.equal(null);
      });

      it('should stop editing when a controlled visible date changes', () => {
        const parameters = {
          ...DEFAULT_PARAMS,
          visibleDate: createDate('2025-07-07T00:00:00Z'),
        };
        const store = new storeClass.Value(parameters);
        armRecurringOccurrence(store);

        store.updateStateFromParameters({
          ...parameters,
          visibleDate: createDate('2025-07-14T00:00:00Z'),
        });

        expect(schedulerOtherSelectors.editingOccurrence(store.state)).to.equal(null);
      });

      it('should keep editing when the parameters update without navigating', () => {
        const parameters = {
          ...DEFAULT_PARAMS,
          visibleDate: createDate('2025-07-07T00:00:00Z'),
        };
        const store = new storeClass.Value(parameters);
        armRecurringOccurrence(store);

        // A fresh date object holding the same instant is not a navigation.
        store.updateStateFromParameters({
          ...parameters,
          visibleDate: createDate('2025-07-07T00:00:00Z'),
        });

        expect(schedulerOtherSelectors.editingOccurrence(store.state)).not.to.equal(null);
      });
    });

    describe('startEditing one-shot invariant', () => {
      function buildOccurrence() {
        return {
          id: 'standup',
          key: 'standup::2025-07-07',
          start: toZonedDateTime(Date.parse('2025-07-07T09:00:00Z'), 'default'),
          end: toZonedDateTime(Date.parse('2025-07-07T10:00:00Z'), 'default'),
        } as any;
      }

      it('should not re-run `onEventEditingStart` when the occurrence is already open in the surface', () => {
        const onEventEditingStart = vi.fn();
        const store = new storeClass.Value({ ...DEFAULT_PARAMS, onEventEditingStart });
        const occurrence = buildOccurrence();

        expect(store.startEditing(occurrence)).to.equal(true);
        expect(store.startEditing(occurrence)).to.equal(true);

        expect(onEventEditingStart.mock.calls.length).to.equal(1);
      });

      it('should run `onEventEditingStart` again when the previous start was canceled', () => {
        const onEventEditingStart = vi.fn((_occurrence: any, eventDetails: any) =>
          eventDetails.cancel(),
        );
        const store = new storeClass.Value({ ...DEFAULT_PARAMS, onEventEditingStart });
        const occurrence = buildOccurrence();

        expect(store.startEditing(occurrence)).to.equal(false);
        expect(store.startEditing(occurrence)).to.equal(false);

        expect(onEventEditingStart.mock.calls.length).to.equal(2);
      });

      it('should run `onEventEditingStart` when the armed occurrence opens the surface', () => {
        const onEventEditingStart = vi.fn();
        const store = new storeClass.Value({ ...DEFAULT_PARAMS, onEventEditingStart });
        const occurrence = buildOccurrence();

        store.startEditing(occurrence, 'armed');
        expect(onEventEditingStart.mock.calls.length).to.equal(0);

        const nativeEvent = new Event('click');
        store.setEditingMode('edit', nativeEvent);
        expect(onEventEditingStart.mock.calls.length).to.equal(1);
        expect(onEventEditingStart.mock.lastCall?.[0]).to.equal(occurrence);
        expect(onEventEditingStart.mock.lastCall?.[1].event).to.equal(nativeEvent);
      });
    });

    describe('`onEventEditingStart` positioning anchor', () => {
      function buildOccurrence() {
        return {
          id: 'standup',
          key: 'standup::2025-07-07',
          start: toZonedDateTime(Date.parse('2025-07-07T09:00:00Z'), 'default'),
          end: toZonedDateTime(Date.parse('2025-07-07T10:00:00Z'), 'default'),
        } as any;
      }

      it('should expose the trigger as `anchor` when no dedicated anchor is provided', () => {
        const onEventEditingStart = vi.fn();
        const store = new storeClass.Value({ ...DEFAULT_PARAMS, onEventEditingStart });
        const trigger = document.createElement('button');

        store.startEditing(buildOccurrence(), 'edit', undefined, trigger);

        expect(onEventEditingStart.mock.lastCall?.[1].trigger).to.equal(trigger);
        expect(onEventEditingStart.mock.lastCall?.[1].anchor).to.equal(trigger);
      });

      it('should expose the dedicated anchor without replacing the trigger', () => {
        const onEventEditingStart = vi.fn();
        const store = new storeClass.Value({ ...DEFAULT_PARAMS, onEventEditingStart });
        const trigger = document.createElement('button');
        const anchor = document.createElement('div');

        store.startEditing(buildOccurrence(), 'edit', undefined, trigger, anchor);

        expect(onEventEditingStart.mock.lastCall?.[1].trigger).to.equal(trigger);
        expect(onEventEditingStart.mock.lastCall?.[1].anchor).to.equal(anchor);
      });

      it('should forward the dedicated anchor when the armed occurrence opens the surface', () => {
        const onEventEditingStart = vi.fn();
        const store = new storeClass.Value({ ...DEFAULT_PARAMS, onEventEditingStart });
        const trigger = document.createElement('button');
        const anchor = document.createElement('div');

        store.startEditing(buildOccurrence(), 'armed');
        store.setEditingMode('edit', undefined, trigger, anchor);

        expect(onEventEditingStart.mock.lastCall?.[1].trigger).to.equal(trigger);
        expect(onEventEditingStart.mock.lastCall?.[1].anchor).to.equal(anchor);
      });
    });
  });
});

// A recurring scope change re-points the surface only when the armed occurrence is the changed one,
// and drops it when an in-place change moves that occurrence off its day or edits the rule.
premiumStoreClasses.forEach((storeClass) => {
  describe(`Editing recurring scope - ${storeClass.name}`, () => {
    const RECURRING_EVENT = EventBuilder.new()
      .id('standup')
      .startAt('2025-07-07T09:00:00Z')
      .endAt('2025-07-07T10:00:00Z')
      .recurrent('DAILY')
      .build();

    const dayA = createDate('2025-07-07T09:00:00Z');
    const dayB = createDate('2025-07-08T09:00:00Z');

    function createStore() {
      // `onEventsChange` keeps the (controlled) `events` prop update from warning as ignored.
      return new storeClass.Value({
        ...DEFAULT_PARAMS,
        events: [RECURRING_EVENT],
        onEventsChange: () => {},
      });
    }

    // Shared by the "all" scope and "refused because a date has no setter" describes below —
    // both need a store whose `start` has no setter, differing only in whether a test supplies
    // its own event (a split-scope refusal needs one with an explicit `rrule.byDay`/exDates
    // shape, the rest just reuse `RECURRING_EVENT`).
    function createStoreWithReadOnlyStart(
      onEventsChange: (...args: any[]) => void,
      event: SchedulerEvent = RECURRING_EVENT,
    ) {
      return new storeClass.Value({
        ...DEFAULT_PARAMS,
        events: [event],
        eventModelStructure: { start: { getter: (evt) => evt.start } },
        onEventsChange,
      });
    }

    function armOccurrence(store: any, occurrenceStart: Date) {
      store.startEditing(createStoreOccurrence(store, 'standup', occurrenceStart), 'armed');
    }

    it('should keep the armed occurrence when a different occurrence is resized', () => {
      const store = createStore();
      const armedKey = getRecurringOccurrenceKey('standup', dayA.getTime(), 'default');
      armOccurrence(store, dayA);

      // Resize occurrence B (the 8th), then confirm the scope.
      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayB),
        changes: {
          id: 'standup',
          start: createZonedDate(addMinutes(dayB, 30)),
          end: createZonedDate(addMinutes(dayB, 90)),
        },
      });
      store.selectRecurringEventScope('this-and-following');

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state)!;
      expect(occurrence.id).to.equal('standup');
      expect(occurrence.key).to.equal(armedKey);
    });

    it('should re-point when the armed occurrence itself is resized', () => {
      const store = createStore();
      const armedKey = getRecurringOccurrenceKey('standup', dayA.getTime(), 'default');
      armOccurrence(store, dayA);

      const resizedStart = addMinutes(dayA, 30);
      const resizedEnd = addMinutes(dayA, 90);
      // Resize occurrence A (the armed one), then confirm the scope.
      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayA),
        changes: {
          id: 'standup',
          start: createZonedDate(resizedStart),
          end: createZonedDate(resizedEnd),
        },
      });
      store.selectRecurringEventScope('this-and-following');

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state)!;
      // The occurrence followed the resize onto the freshly-split event: new key, updated times.
      expect(occurrence.key).to.not.equal(armedKey);
      // The display timezone is UTC.
      expect(occurrence.start.toPlainDateTime().toString()).to.equal('2025-07-07T09:30:00');
      expect(occurrence.end.toPlainDateTime().toString()).to.equal('2025-07-07T10:30:00');
    });

    it('should keep the data-timezone identity in sync when the armed occurrence is resized', () => {
      const store = createStore();
      armOccurrence(store, dayA);

      const resizedStart = addMinutes(dayA, 30);
      const resizedEnd = addMinutes(dayA, 90);
      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayA),
        changes: {
          id: 'standup',
          start: createZonedDate(resizedStart),
          end: createZonedDate(resizedEnd),
        },
      });
      store.selectRecurringEventScope('this-and-following');

      // A later edit or delete of the still-armed occurrence targets this identity:
      // left stale, it would anchor the operation on the pre-resize occurrence.
      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      expect(new Date(occurrence!.start.epochMilliseconds)).toEqualDateTime(resizedStart);
      expect(new Date(occurrence!.end.epochMilliseconds)).toEqualDateTime(resizedEnd);
    });

    it("should disarm when a scope 'all' change moves the armed occurrence to another day", () => {
      const store = createStore();
      armOccurrence(store, dayB);

      // The pattern decides where the series lands after an in-place day move, so
      // re-keying onto the changed day could anchor the toolbar on a sibling — and a
      // follow-up Delete would exDate the wrong day.
      const movedStart = addHours(dayB, 25);
      const movedEnd = addHours(movedStart, 1);
      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayB),
        changes: {
          id: 'standup',
          start: createZonedDate(movedStart),
          end: createZonedDate(movedEnd),
        },
      });
      store.selectRecurringEventScope('all');

      expect(schedulerOtherSelectors.editingOccurrence(store.state)).to.equal(null);
    });

    it("should keep the armed occurrence on a same-day scope 'all' time change", () => {
      const store = createStore();
      const armedKey = getRecurringOccurrenceKey('standup', dayB.getTime(), 'default');
      armOccurrence(store, dayB);

      const movedStart = addHours(dayB, 1);
      const movedEnd = addHours(movedStart, 1);
      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayB),
        changes: {
          id: 'standup',
          start: createZonedDate(movedStart),
          end: createZonedDate(movedEnd),
        },
      });
      store.selectRecurringEventScope('all');

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      expect(occurrence.key).to.equal(armedKey);
      expect(new Date(occurrence!.start.epochMilliseconds)).toEqualDateTime(movedStart);
      expect(occurrence.rrule).to.not.equal(undefined);
    });

    it("should keep the armed occurrence on an end-only same-day scope 'all' change", () => {
      const store = createStore();
      const armedKey = getRecurringOccurrenceKey('standup', dayB.getTime(), 'default');
      armOccurrence(store, dayB);

      // A resize handle or the dialog can submit a single bound; the untouched start
      // keeps the occurrence's own data-timezone identity.
      const extendedEnd = addHours(dayB, 3);
      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayB),
        changes: { id: 'standup', end: createZonedDate(extendedEnd) },
      });
      store.selectRecurringEventScope('all');

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      expect(occurrence.key).to.equal(armedKey);
      expect(new Date(occurrence!.start.epochMilliseconds)).toEqualDateTime(dayB);
      expect(new Date(occurrence!.end.epochMilliseconds)).toEqualDateTime(extendedEnd);
    });

    it("should make the armed occurrence all-day on a same-day scope 'all' change to all-day", () => {
      const store = createStore();
      armOccurrence(store, dayB);

      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayB),
        changes: {
          id: 'standup',
          allDay: true,
          start: createZonedDate('2025-07-08T00:00:00Z'),
          end: createZonedDate('2025-07-09T00:00:00Z'),
        },
      });
      store.selectRecurringEventScope('all');

      // The form opened from the armed toolbar reads these: one whole day, ending exclusively.
      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      expect(occurrence.allDay).to.equal(true);
      expect(occurrence.start.toPlainDateTime().toString()).to.equal('2025-07-08T00:00:00');
      expect(occurrence.end.toPlainDateTime().toString()).to.equal('2025-07-09T00:00:00');
    });

    it("should key the armed occurrence in the display timezone on a scope 'all' change to timed", () => {
      // Fridays all-day, stored with a New York timezone and displayed in Tokyo: made timed, the
      // series moves to Tokyo.
      const store = new storeClass.Value({
        ...DEFAULT_PARAMS,
        events: [
          EventBuilder.new()
            .id('gym')
            .withDataTimezone('America/New_York')
            .span('2025-07-04', '2025-07-05', { allDay: true })
            .rrule({ freq: 'WEEKLY', byDay: ['FR'] })
            .build(),
        ],
        displayTimezone: 'Asia/Tokyo',
        onEventsChange: () => {},
      });
      const armed = createStoreOccurrence(
        store,
        'gym',
        createDate('2025-07-11T00:00:00', 'Asia/Tokyo'),
      );
      store.startEditing(armed, 'armed');

      store.updateRecurringEvent({
        occurrence: armed,
        changes: {
          id: 'gym',
          allDay: false,
          start: createZonedDate('2025-07-11T09:00:00', 'Asia/Tokyo'),
          end: createZonedDate('2025-07-11T10:00:00', 'Asia/Tokyo'),
        },
      });
      store.selectRecurringEventScope('all');

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      // The series runs on Tokyo Fridays at 09:00: the occurrence is keyed on that day there.
      expect(occurrence.key).to.equal(
        getRecurringOccurrenceKey(
          'gym',
          createDate('2025-07-11T09:00:00', 'Asia/Tokyo').getTime(),
          'Asia/Tokyo',
        ),
      );
      expect(occurrence.timezone).to.equal('Asia/Tokyo');
    });

    it('should read the armed occurrence again when the display timezone changes', () => {
      // A one-day all-day July 4th, armed in New York, then displayed in Tokyo.
      const builder = EventBuilder.new()
        .id('holiday')
        .span('2025-07-04', '2025-07-05', { allDay: true })
        .withDisplayTimezone('America/New_York');
      const params = {
        ...DEFAULT_PARAMS,
        events: [builder.build()],
        displayTimezone: 'America/New_York',
        onEventsChange: () => {},
      };
      const store = new storeClass.Value(params);
      store.startEditing(builder.toOccurrence(), 'armed');

      store.updateStateFromParameters({ ...params, displayTimezone: 'Asia/Tokyo' });

      // Still July 4th only, now as the days of Tokyo.
      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      expect(occurrence.start.epochMilliseconds).to.equal(
        createDate('2025-07-04T00:00:00', 'Asia/Tokyo').getTime(),
      );
      expect(occurrence.end.epochMilliseconds).to.equal(
        createDate('2025-07-05T00:00:00', 'Asia/Tokyo').getTime(),
      );
      expect(occurrence.end.toPlainDateTime().toString()).to.equal('2025-07-05T00:00:00');
    });

    it('should read an armed timed occurrence again at its instants when the display timezone changes', () => {
      const builder = EventBuilder.new()
        .id('meeting')
        .span('2025-07-04T09:00:00Z', '2025-07-04T10:00:00Z')
        .withDisplayTimezone('UTC');
      const params = {
        ...DEFAULT_PARAMS,
        events: [builder.build()],
        displayTimezone: 'UTC',
        onEventsChange: () => {},
      };
      const store = new storeClass.Value(params);
      store.startEditing(builder.toOccurrence(), 'armed');

      store.updateStateFromParameters({ ...params, displayTimezone: 'Asia/Tokyo' });

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      expect(occurrence.start.timeZoneId).to.equal('Asia/Tokyo');
      expect(occurrence.start.epochMilliseconds).to.equal(Date.parse('2025-07-04T09:00:00Z'));
      expect(occurrence.start.toPlainDateTime().toString()).to.equal('2025-07-04T18:00:00');
      expect(occurrence.end.toPlainDateTime().toString()).to.equal('2025-07-04T19:00:00');
    });

    it('should move the armed occurrence to the display timezone when a drop makes it timed', () => {
      // An all-day Friday stored with a New York timezone, dropped on the Tokyo time grid.
      const builder = EventBuilder.new()
        .id('gym')
        .withDataTimezone('America/New_York')
        .span('2025-07-04', '2025-07-05', { allDay: true })
        .withDisplayTimezone('Asia/Tokyo');
      const store = new storeClass.Value({
        ...DEFAULT_PARAMS,
        events: [builder.build()],
        displayTimezone: 'Asia/Tokyo',
        onEventsChange: () => {},
      });
      store.startEditing(builder.toOccurrence(), 'armed');

      store.setEditingOccurrenceTimes({
        allDay: false,
        start: createZonedDate('2025-07-04T09:00:00', 'Asia/Tokyo'),
        end: createZonedDate('2025-07-04T10:00:00', 'Asia/Tokyo'),
      });

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      expect(occurrence.allDay).to.equal(false);
      expect(occurrence.timezone).to.equal('Asia/Tokyo');
    });

    it('should keep the armed occurrence without a timezone when a drop makes it timed in the default display timezone', () => {
      const builder = EventBuilder.new()
        .id('gym')
        .span('2025-07-04', '2025-07-05', { allDay: true });
      const store = new storeClass.Value({
        ...DEFAULT_PARAMS,
        events: [builder.build()],
        onEventsChange: () => {},
      });
      store.startEditing(builder.toOccurrence(), 'armed');

      store.setEditingOccurrenceTimes({
        allDay: false,
        start: createZonedDate('2025-07-04T09:00:00'),
        end: createZonedDate('2025-07-04T10:00:00'),
      });

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      expect(occurrence.allDay).to.equal(false);
      expect(occurrence.timezone).to.equal('default');
    });

    it("should disarm when an end-only scope 'all' change pushes the armed occurrence past its day", () => {
      const store = createStore();
      armOccurrence(store, dayB);

      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayB),
        changes: { id: 'standup', end: createZonedDate(addHours(dayB, 25)) },
      });
      store.selectRecurringEventScope('all');

      expect(schedulerOtherSelectors.editingOccurrence(store.state)).to.equal(null);
    });

    // A store whose host feeds every change back into the controlled `events` prop.
    function createControlledStore(events: any[], overrides?: { eventModelStructure?: object }) {
      let store: any;
      const parameters = {
        ...DEFAULT_PARAMS,
        ...overrides,
        events,
        onEventsChange: (nextEvents: any[]) =>
          store.updateStateFromParameters({ ...parameters, events: nextEvents }),
      };
      store = new storeClass.Value(parameters);
      return store;
    }

    it("should open the editor on the split series' rewritten rule", () => {
      const countedEvent = EventBuilder.new()
        .id('standup')
        .startAt('2025-07-07T09:00:00Z')
        .endAt('2025-07-07T10:00:00Z')
        .recurrent('DAILY', { count: 10 })
        .build();
      const store = createControlledStore([countedEvent]);
      const fourth = addDays(dayA, 3);
      armOccurrence(store, fourth);

      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', fourth),
        changes: {
          id: 'standup',
          start: createZonedDate(addMinutes(fourth, 30)),
          end: createZonedDate(addMinutes(fourth, 90)),
        },
      });
      store.selectRecurringEventScope('this-and-following');
      // Edit from the still-armed toolbar.
      store.setEditingMode('edit');

      // Seven occurrences remain from the fourth: the editor must seed that count, not the
      // original series' ten the armed snapshot was taken with.
      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      expect(occurrence.id).to.not.equal('standup');
      expect(occurrence.rrule.count).to.equal(7);
    });

    it("should open the editor on the split series' realigned BYDAY", () => {
      const weeklyEvent = EventBuilder.new()
        .id('standup')
        .startAt('2025-07-07T09:00:00Z')
        .endAt('2025-07-07T10:00:00Z')
        .recurrent('WEEKLY')
        .build();
      const store = createControlledStore([weeklyEvent]);
      const secondMonday = addDays(dayA, 7);
      armOccurrence(store, secondMonday);

      // Move the second Monday to Tuesday with "this and following".
      const movedStart = addDays(secondMonday, 1);
      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', secondMonday),
        changes: {
          id: 'standup',
          start: createZonedDate(movedStart),
          end: createZonedDate(addHours(movedStart, 1)),
        },
      });
      store.selectRecurringEventScope('this-and-following');
      store.setEditingMode('edit');

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      expect(occurrence.rrule.byDay).to.deep.equal(['TU']);
    });

    it("should disarm when a scope 'all' change removes the recurrence", () => {
      const store = createStore();
      armOccurrence(store, dayA);

      // "Does not repeat" sends an explicit `rrule: undefined`.
      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayA),
        changes: { id: 'standup', rrule: undefined },
      });
      store.selectRecurringEventScope('all');

      expect(schedulerOtherSelectors.editingOccurrence(store.state)).to.equal(null);
    });

    describe('viewed from another timezone', () => {
      // A 23:00 UTC daily series viewed from Tokyo renders at 08:00 the next Tokyo day.
      const lateBuilder = EventBuilder.new()
        .id('late')
        .withDataTimezone('UTC')
        .span('2025-07-07T23:00:00', '2025-07-07T23:30:00')
        .recurrent('DAILY')
        .withDisplayTimezone('Asia/Tokyo');

      function armTokyoOccurrence() {
        const store = new storeClass.Value({
          ...DEFAULT_PARAMS,
          events: [lateBuilder.build()],
          displayTimezone: 'Asia/Tokyo',
          onEventsChange: () => {},
        });
        const base = lateBuilder.toOccurrence('2025-07-08T23:00:00Z') as any;
        const armed = {
          ...base,
          key: getRecurringOccurrenceKey('late', base.start.epochMilliseconds, base.timezone),
        };
        store.startEditing(armed, 'armed');
        return { store, armed };
      }

      function moveArmedWithScopeAll(
        store: any,
        armed: any,
        startInTokyo: string,
        endInTokyo: string,
      ) {
        store.updateRecurringEvent({
          occurrence: armed,
          changes: {
            id: 'late',
            start: createZonedDate(startInTokyo, 'Asia/Tokyo'),
            end: createZonedDate(endInTokyo, 'Asia/Tokyo'),
          },
        });
        store.selectRecurringEventScope('all');
      }

      it('should keep the armed occurrence when it stays on its day in both timezones', () => {
        const { store, armed } = armTokyoOccurrence();

        // 07:00 Tokyo July 9th is 22:00 UTC July 8th: same day on both sides.
        moveArmedWithScopeAll(store, armed, '2025-07-09T07:00:00', '2025-07-09T07:30:00');

        const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
        expect(occurrence.key).to.equal(armed.key);
      });

      it('should disarm when the occurrence changes day in the data timezone only', () => {
        const { store, armed } = armTokyoOccurrence();

        // 10:00 Tokyo July 9th is still the displayed Tokyo day, but 01:00 UTC July 9th
        // leaves the occurrence's own July 8th: a display-day comparison would keep it.
        moveArmedWithScopeAll(store, armed, '2025-07-09T10:00:00', '2025-07-09T10:30:00');

        expect(schedulerOtherSelectors.editingOccurrence(store.state)).to.equal(null);
      });

      it('should keep the armed occurrence when it changes day in the display timezone only', () => {
        const { store, armed } = armTokyoOccurrence();

        // 19:00 Tokyo July 8th is 10:00 UTC July 8th: the displayed day moved from July 9th
        // to July 8th, but the pattern only sees the data day, where nothing moved.
        moveArmedWithScopeAll(store, armed, '2025-07-08T19:00:00', '2025-07-08T19:30:00');

        const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
        expect(occurrence.key).to.equal(armed.key);
        // The display timezone is Asia/Tokyo.
        expect(occurrence.start.toPlainDateTime().toString()).to.equal('2025-07-08T19:00:00');
      });
    });

    it("should disarm when a scope 'all' change edits the recurrence rule", () => {
      const store = createStore();
      armOccurrence(store, dayA);

      // A new rule re-expands the series in place: the armed day may no longer be an
      // occurrence, so the surface is dropped instead of re-keyed.
      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayA),
        changes: { id: 'standup', rrule: { freq: 'WEEKLY' } as any },
      });
      store.selectRecurringEventScope('all');

      expect(schedulerOtherSelectors.editingOccurrence(store.state)).to.equal(null);
    });

    it('should re-point a rename-only scope change onto the detached event', () => {
      const store = createStore();
      const armedKey = getRecurringOccurrenceKey('standup', dayA.getTime(), 'default');
      armOccurrence(store, dayA);

      // A rename carries no start/end in the changes.
      store.updateRecurringEvent({
        occurrence: createStoreOccurrence(store, 'standup', dayA),
        changes: { id: 'standup', title: 'Renamed standup' },
      });
      store.selectRecurringEventScope('only-this');

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      // The occurrence moved onto the detached one-off event, keeping its own times.
      expect(occurrence.id).to.not.equal('standup');
      expect(occurrence.key).to.not.equal(armedKey);
      // A detached one-off keys by the plain event id, without the day of a series occurrence.
      expect(occurrence.key).to.equal(getOccurrenceKey(occurrence.id));
      expect(occurrence.rrule).to.equal(undefined);
      // The display timezone is UTC.
      expect(occurrence.start.toPlainDateTime().toString()).to.equal('2025-07-07T09:00:00');
      expect(occurrence.end.toPlainDateTime().toString()).to.equal('2025-07-07T10:00:00');
      expect(occurrence.start.epochMilliseconds).to.equal(dayA.getTime());
      expect(new Date(occurrence!.end.epochMilliseconds)).toEqualDateTime(addHours(dayA, 1));
    });

    it('should re-point a rename-only scope change of an all-day series onto the split series from another timezone', () => {
      // An all-day weekly series displayed in New York; the second occurrence is armed so
      // 'this-and-following' splits.
      const weeklyBuilder = utcJuly4AllDayBuilder()
        .id('weekly-tz')
        .recurrent('WEEKLY')
        .withDisplayTimezone('America/New_York');
      const store = new storeClass.Value({
        ...DEFAULT_PARAMS,
        events: [weeklyBuilder.build()],
        displayTimezone: 'America/New_York',
        onEventsChange: () => {},
      });
      const base = weeklyBuilder.toOccurrence('2025-07-11') as any;
      // `toOccurrence` generates a random render key; the repoint matches on the
      // expansion key, which derives from the displayed day of an all-day occurrence.
      const armed = {
        ...base,
        key: getRecurringOccurrenceKey(
          'weekly-tz',
          base.start.epochMilliseconds,
          'America/New_York',
        ),
      };
      store.startEditing(armed, 'armed');

      store.updateRecurringEvent({
        occurrence: armed,
        changes: { id: 'weekly-tz', title: 'Renamed weekly' },
      });
      store.selectRecurringEventScope('this-and-following');

      const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
      // The split series expands keyed off the displayed day (July 11th).
      expect(occurrence.id).to.not.equal('weekly-tz');
      expect(occurrence.key).to.equal(
        getRecurringOccurrenceKey(occurrence.id, armed.start.epochMilliseconds, 'America/New_York'),
      );
      expect(occurrence.start.toPlainDateTime().toString()).to.equal('2025-07-11T00:00:00');
      expect(occurrence.timezone).to.equal('UTC');
      // A 'this-and-following' split stays recurring.
      expect(occurrence.rrule).to.not.equal(undefined);
    });

    it('should keep a cross-timezone deleted occurrence excluded after the events round-trip through strings', () => {
      // A daily 21:00 New York series stored as instant strings: the stored exDate
      // must re-parse onto the same data-timezone day it excludes.
      const nyEvent = EventBuilder.new()
        .id('ny-daily')
        .withDataTimezone('America/New_York')
        .singleDay('2025-02-02T02:00:00Z')
        .rrule({ freq: 'DAILY', interval: 1 })
        .build();
      let latestEvents: SchedulerEvent[] = [nyEvent];
      const store = new storeClass.Value({
        ...DEFAULT_PARAMS,
        events: latestEvents,
        onEventsChange: (events: SchedulerEvent[]) => {
          latestEvents = events;
        },
      });

      // Delete the March 1st (New York) occurrence — March 2nd 02:00Z.
      store.deleteRecurringEvent({
        occurrence: createStoreOccurrence(store, 'ny-daily', createDate('2025-03-02T02:00:00Z')),
        onSubmit: () => {},
      });
      store.selectRecurringEventScope('only-this');

      // Reprocess the serialized model the way a fresh mount would.
      const reprocessed = processEvent(latestEvents[0], 'default', schedulerRecurringEventsPlugin);
      const visibleStart = createDate('2025-02-27T00:00:00Z');
      const days = schedulerRecurringEventsPlugin
        .getOccurrencesForVisibleDays(
          reprocessed,
          visibleStart.getTime(),
          addDays(visibleStart, 4).getTime(),
          'default',
        )
        .map((occurrence) =>
          toPlainDate(occurrence.start.epochMilliseconds, occurrence.timezone).toString(),
        );

      expect(days).to.include('2025-02-28');
      expect(days).to.not.include('2025-03-01');
    });

    // The "all" scope has its own writability handling in `selectRecurringEventScope`, before
    // `updateEvents` — not covered by the generic `dates declared without a setter` suite, which
    // never combines a recurring "all" scope with an unwritable date.
    describe('scope "all" with an unwritable date', () => {
      // Regression guard: without the "all"-scope handling, `updateRecurringEvent` would realign
      // the rule's pattern off a `start` that was never actually applied, since it can't be
      // written back — silently corrupting the series instead of refusing the edit.
      it('should refuse an "all" edit that moves the day when start lacks a setter', () => {
        const onEventsChange = vi.fn();
        const store = createStoreWithReadOnlyStart(onEventsChange);
        const seriesBefore = schedulerEventSelectors.processedEvent(store.state, 'standup')!;

        const movedStart = addHours(dayB, 25);
        const movedEnd = addHours(movedStart, 1);
        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(store, 'standup', dayB),
          changes: {
            id: 'standup',
            start: createZonedDate(movedStart),
            end: createZonedDate(movedEnd),
          },
        });

        expect(() => {
          store.selectRecurringEventScope('all');
        }).toWarnDev([
          `MUI X Scheduler: An event was not moved because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON}`,
        ]);

        expect(onEventsChange.mock.calls.length).to.equal(0);
        const seriesAfter = schedulerEventSelectors.processedEvent(store.state, 'standup')!;
        expect(seriesAfter.start.epochMilliseconds).to.equal(seriesBefore.start.epochMilliseconds);
        expect(seriesAfter.rrule).to.deep.equal(seriesBefore.rrule);
        // No surface of its own for this rejection either — pushed as a toast.
        expect(store.state.errors.length).to.equal(1);
      });

      // A resize-style "all" edit — only `end` is submitted, the day (`start`) isn't part of the
      // change at all (as the real editing dialog gates per-bound) — still applies: a single
      // submitted bound is a resize, not a move.
      it('should apply an "all" edit that only resizes the time when start lacks a setter', () => {
        const onEventsChange = vi.fn();
        const store = createStoreWithReadOnlyStart(onEventsChange);

        expect(() => {
          store.updateRecurringEvent({
            occurrence: createStoreOccurrence(store, 'standup', dayA),
            changes: { id: 'standup', end: createZonedDate(addMinutes(dayA, 90)) },
          });
          store.selectRecurringEventScope('all');
        }).not.toWarnDev();

        // `onEventsChange` isn't fed back into `events`, so the applied change is read off the
        // emitted model, not off `store.state` (which the "all"-scope tests above check through
        // the armed occurrence — not applicable here since nothing is armed).
        expect(onEventsChange.mock.calls.length).to.equal(1);
        const updated = onEventsChange.mock.lastCall?.[0].find(
          (candidate: any) => candidate.id === 'standup',
        );
        expect(createDate(updated.end)).toEqualDateTime(addMinutes(dayA, 90));
        // `start` was stripped out of the change entirely (not merely resubmitted unchanged), so
        // the model keeps its original string as-is instead of being reformatted.
        expect(updated.start).to.equal(RECURRING_EVENT.start);
      });

      // On a later occurrence, the end of the series follows the new start with the duration of the
      // edited occurrence: it must not be submitted when it doesn't move, or the resize becomes a
      // move.
      it('should apply an "all" edit that only resizes the start of a later occurrence when end lacks a setter', () => {
        const store = createControlledStore([RECURRING_EVENT], {
          eventModelStructure: { end: { getter: (event: any) => event.end } },
        });

        expect(() => {
          store.updateRecurringEvent({
            occurrence: createStoreOccurrence(store, 'standup', dayB),
            changes: { id: 'standup', start: createZonedDate(addMinutes(dayB, 30)) },
          });
          store.selectRecurringEventScope('all');
        }).not.toWarnDev();

        expect(store.state.errors.length).to.equal(0);
        const series = schedulerEventSelectors.processedEvent(store.state, 'standup')!;
        expect(new Date(series.start.epochMilliseconds)).toEqualDateTime(addMinutes(dayA, 30));
        expect(new Date(series.end.epochMilliseconds)).toEqualDateTime(addHours(dayA, 1));
      });

      // The tests above use the shared, daily `RECURRING_EVENT`, where every occurrence falls on
      // the same weekday as DTSTART — moving one to a new day never touches `byDay`, so it can't
      // expose a pattern realignment bug. This series is weekly instead, and the edit targets its
      // *second* occurrence: on the first, the occurrence start equals DTSTART, so a reference
      // bug (falling back to the series' own bounds instead of the occurrence's) would be
      // invisible too — both mutations survive the tests above unnoticed.
      describe('on a weekly rule, at a non-first occurrence', () => {
        const weeklyStandupEvent = EventBuilder.new()
          .id('standup')
          .startAt('2025-07-07T09:00:00Z') // a Monday
          .endAt('2025-07-07T10:00:00Z')
          .recurrent('WEEKLY')
          .build();
        const secondMonday = addDays(dayA, 7);
        const readOnlyStartStructure = {
          eventModelStructure: { start: { getter: (event: any) => event.start } },
        };

        it('should not realign BYDAY when a non-first occurrence\'s unwritable start is "moved"', () => {
          const store = createControlledStore([weeklyStandupEvent], readOnlyStartStructure);

          expect(() => {
            store.updateRecurringEvent({
              occurrence: createStoreOccurrence(store, 'standup', secondMonday),
              changes: { id: 'standup', start: createZonedDate(addDays(secondMonday, -1)) },
            });
            store.selectRecurringEventScope('all');
          }).toWarnDev([
            "MUI X Scheduler: An event's `start` date was not updated.\n" +
              '`eventModelStructure.start` declares a getter but no setter, so it cannot be written back to your event model. Add a `setter` to make it editable.',
          ]);

          const series = schedulerEventSelectors.processedEvent(store.state, 'standup')!;
          expect(series.rrule!.byDay).to.deep.equal(['MO']);
        });

        it('should keep the armed occurrence on its day when its unwritable start is "moved"', () => {
          const store = createControlledStore([weeklyStandupEvent], readOnlyStartStructure);
          const armedKey = getRecurringOccurrenceKey('standup', secondMonday.getTime(), 'default');
          armOccurrence(store, secondMonday);

          expect(() => {
            store.updateRecurringEvent({
              occurrence: createStoreOccurrence(store, 'standup', secondMonday),
              changes: { id: 'standup', start: createZonedDate(addDays(secondMonday, -1)) },
            });
            store.selectRecurringEventScope('all');
          }).toWarnDev([
            "MUI X Scheduler: An event's `start` date was not updated.\n" +
              '`eventModelStructure.start` declares a getter but no setter, so it cannot be written back to your event model. Add a `setter` to make it editable.',
          ]);

          const occurrence = schedulerOtherSelectors.editingOccurrence(store.state) as any;
          expect(occurrence?.key).to.equal(armedKey);
          expect(new Date(occurrence!.start.epochMilliseconds)).toEqualDateTime(secondMonday);
        });
      });
    });

    // `selectRecurringEventScope` feeds the plugin's split straight into `updateEvents`, bypassing
    // `updateEvent()` / `createEvent()` entirely — this is the direct caller the generic guard in
    // `updateEvents` is meant to cover, not just the public methods. The whole call is refused,
    // not only the creation: `only-this` / `this-and-following` also update or delete the
    // original series in the same call, and applying that half while dropping the detached
    // occurrence would corrupt the series instead of leaving it untouched.
    describe('refused because a date has no setter', () => {
      it('should refuse an "only-this" split and leave the series untouched', () => {
        const onEventsChange = vi.fn();
        // Seeded with an exDate unrelated to `dayA` so the before/after comparison below has
        // teeth: an exDate wrongly added for the refused split would still show up as a diff.
        const preExcludedDay = '2025-07-09T09:00:00Z';
        const eventWithExDate = EventBuilder.new()
          .id('standup')
          .title(RECURRING_EVENT.title)
          .startAt('2025-07-07T09:00:00Z')
          .endAt('2025-07-07T10:00:00Z')
          .recurrent('DAILY')
          .exDates([preExcludedDay])
          .build();
        const store = createStoreWithReadOnlyStart(onEventsChange, eventWithExDate);
        const seriesBefore = schedulerEventSelectors.processedEvent(store.state, 'standup')!;

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(store, 'standup', dayA),
          changes: {
            id: 'standup',
            start: createZonedDate(addMinutes(dayA, 30)),
            end: createZonedDate(addMinutes(dayA, 90)),
          },
        });

        expect(() => {
          store.selectRecurringEventScope('only-this');
        }).toWarnDev([
          `MUI X Scheduler: An event was not created because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON}`,
        ]);

        // Refused as a whole: no detached event, and no exDate excluding the edited occurrence.
        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(store.state.eventIdList).to.deep.equal(['standup']);
        const seriesAfter = schedulerEventSelectors.processedEvent(store.state, 'standup')!;
        expect(seriesAfter.exDates).to.deep.equal(seriesBefore.exDates);
        // The dialog has no surface of its own for this rejection, so it's pushed as a toast
        // instead of the save silently doing nothing.
        expect(store.state.errors.length).to.equal(1);
      });

      // A title edit never touches a date, but "only-this" still detaches the occurrence into
      // its own event — refused the same way as a date move, but the message shown to the user
      // must not claim a date was edited when it wasn't.
      it('should refuse an "only-this" split over a title-only edit with a message that does not blame a date', () => {
        const store = createStoreWithReadOnlyStart(vi.fn());

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(store, 'standup', dayA),
          changes: { id: 'standup', title: 'Renamed' },
        });

        expect(() => {
          store.selectRecurringEventScope('only-this');
        }).toWarnDev([
          `MUI X Scheduler: An event was not created because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON}`,
        ]);

        expect(store.state.errors).to.have.length(1);
        expect(store.state.errors[0].code).to.equal('eventNotCreatableError');
      });

      it('should refuse a "this-and-following" split and leave the series untouched', () => {
        const onEventsChange = vi.fn();
        const store = createStoreWithReadOnlyStart(onEventsChange);
        const seriesBefore = schedulerEventSelectors.processedEvent(store.state, 'standup')!;

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(store, 'standup', dayB),
          changes: {
            id: 'standup',
            start: createZonedDate(addMinutes(dayB, 30)),
            end: createZonedDate(addMinutes(dayB, 90)),
          },
        });

        expect(() => {
          store.selectRecurringEventScope('this-and-following');
        }).toWarnDev([
          `MUI X Scheduler: An event was not created because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON}`,
        ]);

        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(store.state.eventIdList).to.deep.equal(['standup']);
        const seriesAfter = schedulerEventSelectors.processedEvent(store.state, 'standup')!;
        expect(seriesAfter.rrule).to.deep.equal(seriesBefore.rrule);
      });

      // "this-and-following" on the very first occurrence has no remaining series to truncate, so
      // the plugin's split is `{ created: [...], deleted: [originalEvent.id] }` — the whole series
      // would be lost, not just the detached occurrence, if the refusal weren't atomic.
      it('should refuse a "this-and-following" split on the first occurrence and keep the series', () => {
        const onEventsChange = vi.fn();
        const store = createStoreWithReadOnlyStart(onEventsChange);

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(store, 'standup', dayA),
          changes: {
            id: 'standup',
            start: createZonedDate(addMinutes(dayA, 30)),
            end: createZonedDate(addMinutes(dayA, 90)),
          },
        });

        expect(() => {
          store.selectRecurringEventScope('this-and-following');
        }).toWarnDev([
          `MUI X Scheduler: An event was not created because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON}`,
        ]);

        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(store.state.eventIdList).to.deep.equal(['standup']);
      });

      // `createdIds` comes back empty on a refusal, so the fallback that would otherwise call
      // `setEditingOccurrenceTimes` with the (never applied) new times must not run either.
      it('should leave the editing surface untouched after a refused split', () => {
        const store = createStoreWithReadOnlyStart(vi.fn());
        armOccurrence(store, dayA);
        const editingOccurrenceBefore = schedulerOtherSelectors.editingOccurrence(store.state);

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(store, 'standup', dayA),
          changes: {
            id: 'standup',
            start: createZonedDate(addMinutes(dayA, 30)),
            end: createZonedDate(addMinutes(dayA, 90)),
          },
        });

        expect(() => {
          store.selectRecurringEventScope('only-this');
        }).toWarnDev([
          `MUI X Scheduler: An event was not created because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON}`,
        ]);

        expect(schedulerOtherSelectors.editingOccurrence(store.state)).to.equal(
          editingOccurrenceBefore,
        );
      });
    });
  });
});

[
  { name: 'EventCalendarStore', Value: EventCalendarStore },
  { name: 'EventCalendarPremiumStore', Value: EventCalendarPremiumStore },
].forEach((storeClass) => {
  describe(`Editing view navigation - ${storeClass.name}`, () => {
    it('should stop editing when the view changes', () => {
      const store = new storeClass.Value({ ...DEFAULT_PARAMS });
      armRecurringOccurrence(store);

      store.setView('month', {} as any);

      expect(schedulerOtherSelectors.editingOccurrence(store.state)).to.equal(null);
    });

    it('should stop editing when a controlled view changes', () => {
      const parameters = { ...DEFAULT_PARAMS, view: 'week' as const };
      const store = new storeClass.Value(parameters);
      armRecurringOccurrence(store);

      store.updateStateFromParameters({ ...parameters, view: 'month' as const });

      expect(schedulerOtherSelectors.editingOccurrence(store.state)).to.equal(null);
    });
  });
});
