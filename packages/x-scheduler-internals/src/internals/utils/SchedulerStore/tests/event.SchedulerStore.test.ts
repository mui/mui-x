import {
  addDays,
  createDate,
  createOccurrence,
  createStoreOccurrence,
  EventBuilder,
  premiumStoreClasses,
  ResourceBuilder,
  storeClasses,
  utcJuly4AllDayBuilder,
} from 'test/utils/scheduler';
import type {
  RecurringEventScope,
  SchedulerEvent,
  SchedulerEventId,
  SchedulerEventModelStructure,
  SchedulerEventRecurrenceRule,
} from '@mui/x-scheduler-internals/models';
import { toZonedDateTime } from '@mui/x-scheduler-internals/internals';
import { processEvent, resolveEventTimestamp } from '@mui/x-scheduler-internals/process-event';
import { schedulerRecurringEventsPlugin } from '@mui/x-scheduler-internals-premium/internals';
import { clearWarningsCache } from '@mui/x-internals/warning';
import { vi, describe, it, expect } from 'vitest';
import { schedulerEventSelectors } from '../../../../scheduler-selectors';

const TEST_RESOURCES = [ResourceBuilder.new().build()];

// Pins the reason text `datesNotWritableReason` in `SchedulerStore.utils.ts` builds:
// `toWarnDev` matches by `includes`, so an assertion naming only the first line of a warning
// never pins this text. Written out as literals, not by calling an equivalent helper here — a
// helper that rebuilt the same string the same way would mirror a bug in the pronoun or
// separator logic instead of catching it.
const DATES_NOT_WRITABLE_REASON_START =
  '`eventModelStructure` declares `start` with a getter but no setter, so it cannot be written back to your event model. Add a `setter` to make it editable.';
const DATES_NOT_WRITABLE_REASON_END =
  '`eventModelStructure` declares `end` with a getter but no setter, so it cannot be written back to your event model. Add a `setter` to make it editable.';
const DATES_NOT_WRITABLE_REASON_BOTH =
  '`eventModelStructure` declares `start` and `end` with a getter but no setter, so they cannot be written back to your event model. Add a `setter` to make them editable.';
const READ_ONLY_EVENT_REASON =
  'The event is read-only. Remove `readOnly` from it, `areEventsReadOnly` from its resource, or `readOnly` from the scheduler, to allow it to move.';
const READ_ONLY_RESOURCE_REASON =
  'The destination is read-only. Remove `areEventsReadOnly` from its resource, or `readOnly` from the scheduler, to allow it.';
const READ_ONLY_CUT_DESTINATION_REASON = `${READ_ONLY_RESOURCE_REASON} You can also set \`readOnly: false\` on the cut event.`;

storeClasses.forEach((storeClass) => {
  describe(`Event - ${storeClass.name}`, () => {
    describe('prop: eventModelStructure', () => {
      interface MyEvent {
        myId: string;
        myTitle: string;
        myStart: string;
        myEnd: string;
        allDay?: boolean;
        priority?: string;
      }

      const eventModelStructure: SchedulerEventModelStructure<MyEvent> = {
        id: {
          getter: (event) => event.myId,
          setter: (event, value) => {
            event.myId = value.toString();
            return event;
          },
        },
        title: {
          getter: (event) => event.myTitle,
          setter: (event, value) => {
            event.myTitle = value;
            return event;
          },
        },
        start: {
          getter: (event) => event.myStart,
          setter: (event, value) => {
            event.myStart = value;
            return event;
          },
        },
        end: {
          getter: (event) => event.myEnd,
          setter: (event, value) => {
            event.myEnd = value;
            return event;
          },
        },
      };

      // `start` is readable but not writable, so it can never be moved: there is nowhere to
      // write it, and the built-in key would land next to `myStart`. `end` keeps its setter, so
      // a mixed structure like this still lets a resize of the end handle through. Shared by
      // both `updateEvent`/`pasteEvent` refusals below and creation refusals further down.
      const readOnlyStartStructure: SchedulerEventModelStructure<MyEvent> = {
        ...eventModelStructure,
        start: { getter: (event) => event.myStart },
      };

      const unchangedEvent: MyEvent = {
        myId: '1',
        myTitle: 'Event 1',
        myStart: '2025-07-01T09:00:00.000Z',
        myEnd: '2025-07-01T10:00:00.000Z',
        allDay: false,
      };

      // Shared by `dates declared without a setter` and `refused creation` below.
      const createStore = (
        onEventsChange: (...args: any[]) => void,
        overrides?: {
          eventModelStructure?: SchedulerEventModelStructure<MyEvent>;
          events?: MyEvent[];
        },
      ) =>
        new storeClass.Value({
          resources: TEST_RESOURCES,
          events: overrides?.events ?? [{ ...unchangedEvent }],
          eventModelStructure: overrides?.eventModelStructure ?? readOnlyStartStructure,
          onEventsChange,
        });

      it('should use the provided event model structure to read event properties', () => {
        const events: MyEvent[] = [
          {
            myId: '1',
            myTitle: 'Event 1',
            myStart: '2025-07-01T09:00:00.000Z',
            myEnd: '2025-07-01T10:00:00.000Z',
            allDay: false,
          },
        ];

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events,
          eventModelStructure,
        });
        const event = schedulerEventSelectors.processedEvent(store.state, '1');

        expect(event).to.deep.contain({
          id: '1',
          title: 'Event 1',
          start: toZonedDateTime(Date.parse('2025-07-01T09:00:00.000Z'), 'default'),
          end: toZonedDateTime(Date.parse('2025-07-01T10:00:00.000Z'), 'default'),
          timezone: 'default',
          exDates: undefined,
          allDay: false,
        });
      });

      it('should use the provided event model structure to write event properties', () => {
        const onEventsChange = vi.fn();

        const events: MyEvent[] = [
          {
            myId: '1',
            myTitle: 'Event 1',
            myStart: '2025-07-01T09:00:00.000Z',
            myEnd: '2025-07-01T10:00:00.000Z',
            allDay: false,
          },
        ];

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events,
          eventModelStructure,
          onEventsChange,
        });
        store.updateEvent({
          id: '1',
          title: 'Event 1 updated',
          start: createDate('2025-07-01T00:00:00.000Z'),
          end: createDate('2025-07-02T00:00:00.000Z'),
          allDay: true,
        });

        // Should call onEventsChange with the updated event using the custom model structure
        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
          {
            myId: '1',
            myTitle: 'Event 1 updated',
            myStart: '2025-07-01',
            myEnd: '2025-07-02',
            allDay: true,
          },
        ]);
      });

      it('should use the provided event model structure to create an event', () => {
        const onEventsChange = vi.fn();

        const events: MyEvent[] = [];

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events,
          eventModelStructure,
          onEventsChange,
        });
        const createdId = store.createEvent({
          title: 'Event 1',
          start: createDate('2025-07-01T09:00:00.000Z'),
          end: createDate('2025-07-01T10:00:00.000Z'),
          allDay: false,
        });

        // Should call onEventsChange with the created event using the custom model structure
        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
          {
            myId: createdId,
            myTitle: 'Event 1',
            myStart: '2025-07-01T09:00:00.000Z',
            myEnd: '2025-07-01T10:00:00.000Z',
            allDay: false,
          },
        ]);
      });

      it('should carry custom fields without resurrecting stale mapped keys on a duplicate', () => {
        const onEventsChange = vi.fn();
        const events: MyEvent[] = [
          {
            myId: '1',
            myTitle: 'Event 1',
            myStart: '2025-07-01T09:00:00.000Z',
            myEnd: '2025-07-01T10:00:00.000Z',
            allDay: false,
            priority: 'high',
          },
        ];

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events,
          eventModelStructure,
          onEventsChange,
        });

        const start = createDate('2025-07-01T11:00:00.000Z');
        const end = createDate('2025-07-01T12:00:00.000Z');
        const duplicatedId = store.duplicateEventOccurrence('1', start, end);

        const duplicated = onEventsChange.mock.lastCall?.[0].find(
          (event) => event.myId === duplicatedId,
        );
        // The mapped start comes from the setter, not the stale key carried by the custom-data merge.
        expect(duplicated.myStart).to.equal('2025-07-01T11:00:00.000Z');
        expect(duplicated.priority).to.equal('high');
      });

      describe('dates declared without a setter', () => {
        // Mirror cases of `readOnlyStartStructure`: `end` alone, then both, lacking a setter.
        const readOnlyEndStructure: SchedulerEventModelStructure<MyEvent> = {
          ...eventModelStructure,
          end: { getter: (event) => event.myEnd },
        };
        const readOnlyBothStructure: SchedulerEventModelStructure<MyEvent> = {
          ...eventModelStructure,
          start: { getter: (event) => event.myStart },
          end: { getter: (event) => event.myEnd },
        };

        const START_WARNING = "MUI X Scheduler: An event's `start` date was not updated.";
        const START_NOT_WRITABLE_REASON =
          '`eventModelStructure.start` declares a getter but no setter, so it cannot be written back to your event model. Add a `setter` to make it editable.';
        const PASTE_WARNING = 'MUI X Scheduler: The event with id="1" was not pasted.';

        // Both bounds genuinely move together: a rigid shift, not a resize. Applying only the
        // writable side would stretch or invert the event's range, so the whole update is
        // refused instead of half-applied.
        it('should reject a move of both dates when one lacks a setter', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);

          let result: ReturnType<typeof store.updateEvent>;
          expect(() => {
            result = store.updateEvent({
              id: '1',
              title: 'Event 1 updated',
              start: createDate('2025-07-02T09:00:00.000Z'),
              end: createDate('2025-07-02T10:00:00.000Z'),
            });
          }).toWarnDev([
            `MUI X Scheduler: An event was not moved because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON_START}`,
          ]);

          expect(result!.applied).to.equal(false);
          // The `eventModelStructure` / `setter` explanation belongs in the dev warning above,
          // not in what the dialog or a toast shows.
          expect(result!).to.deep.equal({
            applied: false,
            rejection: { code: 'datesNotWritableError' },
          });
          expect(onEventsChange.mock.calls.length).to.equal(0);
        });

        // The warning names the structural mistake (`eventModelStructure` needs a setter), not
        // the specific gesture — so it fires once, not once per event that hits it. Per-gesture
        // feedback is what the returned `rejection` is for.
        it('should warn once for the structural mistake, not once per event moved', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange, {
            events: [
              { ...unchangedEvent, myId: '1' },
              { ...unchangedEvent, myId: '2' },
            ],
          });

          expect(() => {
            store.updateEvent({
              id: '1',
              start: createDate('2025-07-02T09:00:00.000Z'),
              end: createDate('2025-07-02T10:00:00.000Z'),
            });
          }).toWarnDev([
            `MUI X Scheduler: An event was not moved because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON_START}`,
          ]);

          // Same mistake, a different event: no second warning.
          expect(() => {
            store.updateEvent({
              id: '2',
              start: createDate('2025-07-02T09:00:00.000Z'),
              end: createDate('2025-07-02T10:00:00.000Z'),
            });
          }).not.toWarnDev();
        });

        // A single submitted bound is a resize, not a move: only the unwritable `start` is
        // dropped, and another field (`title`) in the same update still applies.
        it('should drop only the date without a setter and keep the rest of the update', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);

          let result: ReturnType<typeof store.updateEvent>;
          expect(() => {
            result = store.updateEvent({
              id: '1',
              title: 'Event 1 updated',
              start: createDate('2025-07-02T09:00:00.000Z'),
            });
          }).toWarnDev([`${START_WARNING}\n${START_NOT_WRITABLE_REASON}`]);

          expect(onEventsChange.mock.calls.length).to.equal(1);
          expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
            { ...unchangedEvent, myTitle: 'Event 1 updated' },
          ]);

          // The result reports what was actually applied: the stripped `start` is absent, not
          // silently reporting the caller's original (never-applied) request as successful.
          expect(result!.applied).to.equal(true);
          const { changes } = result! as Extract<typeof result, { applied: true }>;
          expect('start' in changes).to.equal(false);
          expect(changes.title).to.equal('Event 1 updated');
        });

        // Mirrors a resize of the end handle alone: `start` is absent from the change entirely,
        // so there is nothing to drop and nothing to warn about.
        it('should not warn when the update only touches the writable date', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);

          expect(() => {
            store.updateEvent({
              id: '1',
              end: createDate('2025-07-01T11:00:00.000Z'),
            });
          }).not.toWarnDev();

          expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
            { ...unchangedEvent, myEnd: '2025-07-01T11:00:00.000Z' },
          ]);
        });

        // Both bounds present is unconditionally a move, regardless of timezone or value.
        it('should reject a move on an all-day event viewed in another timezone even when start is unchanged', () => {
          const event = utcJuly4AllDayBuilder().id('1').build();
          const onEventsChange = vi.fn();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            eventModelStructure: { start: { getter: (evt: any) => evt.start } },
            displayTimezone: 'America/New_York',
            onEventsChange,
          });
          const start = new Date(
            schedulerEventSelectors.processedEvent(store.state, '1')!.start.epochMilliseconds,
          );

          let result: ReturnType<typeof store.updateEvent>;
          expect(() => {
            result = store.updateEvent({
              id: '1',
              start,
              end: addDays(start, 2),
            });
          }).toWarnDev([
            `MUI X Scheduler: An event was not moved because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON_START}`,
          ]);

          expect(result!.applied).to.equal(false);
          expect(onEventsChange.mock.calls.length).to.equal(0);
        });

        // Mirror case: `end` lacks a setter instead of `start` — the drop and the warning are
        // symmetric per property. A rigid move of both bounds is still refused wholesale, the
        // same as when `start` is the one that's read-only.
        it('should reject a move of both dates when only end lacks a setter', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange, { eventModelStructure: readOnlyEndStructure });

          let result: ReturnType<typeof store.updateEvent>;
          expect(() => {
            result = store.updateEvent({
              id: '1',
              start: createDate('2025-07-02T09:00:00.000Z'),
              end: createDate('2025-07-02T10:00:00.000Z'),
            });
          }).toWarnDev([
            `MUI X Scheduler: An event was not moved because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON_END}`,
          ]);

          expect(result!.applied).to.equal(false);
          expect(onEventsChange.mock.calls.length).to.equal(0);
        });

        // Only `end` is submitted (`start` isn't part of the change at all), so this is a
        // resize, not a move: `end` is dropped and warned about, while the rest of the update
        // (here, `title`) still goes through.
        it('should drop only the end date when only end lacks a setter', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange, { eventModelStructure: readOnlyEndStructure });

          expect(() => {
            store.updateEvent({
              id: '1',
              title: 'Event 1 updated',
              end: createDate('2025-07-02T10:00:00.000Z'),
            });
          }).toWarnDev([
            "MUI X Scheduler: An event's `end` date was not updated.\n" +
              '`eventModelStructure.end` declares a getter but no setter, so it cannot be written back to your event model. Add a `setter` to make it editable.',
          ]);

          expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
            { ...unchangedEvent, myTitle: 'Event 1 updated' },
          ]);
        });

        it('should reject a move when neither date has a setter', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange, { eventModelStructure: readOnlyBothStructure });

          let result: ReturnType<typeof store.updateEvent>;
          expect(() => {
            result = store.updateEvent({
              id: '1',
              title: 'Event 1 updated',
              start: createDate('2025-07-02T09:00:00.000Z'),
              end: createDate('2025-07-02T11:00:00.000Z'),
            });
          }).toWarnDev([
            `MUI X Scheduler: An event was not moved because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON_BOTH}`,
          ]);

          expect(result!.applied).to.equal(false);
          expect(onEventsChange.mock.calls.length).to.equal(0);
        });

        // A lone unwritable date, with nothing else in the change: once it's dropped there is
        // nothing left to apply, so the update is a no-op rather than an empty write.
        it('should drop an unwritable date and apply nothing when it is the only change', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);

          let result: ReturnType<typeof store.updateEvent>;
          expect(() => {
            result = store.updateEvent({
              id: '1',
              start: createDate('2025-07-02T09:00:00.000Z'),
            });
          }).toWarnDev([`${START_WARNING}\n${START_NOT_WRITABLE_REASON}`]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
          // Still `{ applied: true, changes: { id } }`, not `{ applied: true, changes: undefined }`
          // — a caller reading `result.changes.start` must not crash on a no-op update.
          expect(result!.applied).to.equal(true);
          const { changes } = result! as Extract<typeof result, { applied: true }>;
          expect(changes).to.deep.equal({ id: '1' });
        });

        // A submitted bound is a request to set it, not merely information: a direct caller
        // resubmitting the current, locked dates unchanged is still refused like any other move
        // (the dialog itself never does this — it omits an untouched bound from the submitted
        // changes entirely).
        it('should reject a move when updateEvent resubmits the current dates unchanged', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);

          let result: ReturnType<typeof store.updateEvent>;
          expect(() => {
            result = store.updateEvent({
              id: '1',
              title: 'Event 1 updated',
              start: createDate('2025-07-01T09:00:00.000Z'),
              end: createDate('2025-07-01T10:00:00.000Z'),
            });
          }).toWarnDev([
            `MUI X Scheduler: An event was not moved because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON_START}`,
          ]);

          expect(result!.applied).to.equal(false);
          expect(onEventsChange.mock.calls.length).to.equal(0);
        });

        it('should refuse to paste a cut event onto a new date and keep it in the clipboard', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);
          store.cutEvent('1');

          expect(() => {
            expect(store.pasteEvent({ start: createDate('2025-07-02T09:00:00.000Z') })).to.equal(
              null,
            );
          }).toWarnDev([`${PASTE_WARNING}\n${DATES_NOT_WRITABLE_REASON_START}`]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.copiedEvent).to.deep.equal({ id: '1', action: 'cut' });
        });

        it('should still paste a cut event when the paste moves no date', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);
          store.cutEvent('1');

          expect(() => {
            store.pasteEvent({ resource: null });
          }).not.toWarnDev();

          expect(onEventsChange.mock.calls.length).to.equal(1);
          expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
            { ...unchangedEvent, resource: null },
          ]);
        });

        // A copy writes the whole model into a new event, dates included, so it is always refused.
        it('should refuse to paste a copied event onto a new date', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);
          store.copyEvent('1');

          expect(() => {
            expect(store.pasteEvent({ start: createDate('2025-07-02T09:00:00.000Z') })).to.equal(
              null,
            );
          }).toWarnDev([`${PASTE_WARNING}\n${DATES_NOT_WRITABLE_REASON_START}`]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
        });

        it('should refuse to paste a copied event even when the paste moves no date', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);
          store.copyEvent('1');

          expect(() => {
            expect(store.pasteEvent({ allDay: true })).to.equal(null);
          }).toWarnDev([`${PASTE_WARNING}\n${DATES_NOT_WRITABLE_REASON_START}`]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
        });
      });

      describe('refused creation', () => {
        it('should refuse to create an event when a date has no setter, warn, and never call onEventsChange', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange, { events: [] });

          let createdId: SchedulerEventId | undefined;
          expect(() => {
            createdId = store.createEvent({
              title: 'New event',
              start: createDate('2025-07-01T09:00:00.000Z'),
              end: createDate('2025-07-01T10:00:00.000Z'),
            });
          }).toWarnDev([
            `MUI X Scheduler: An event was not created because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON_START}`,
          ]);

          expect(createdId).to.equal(undefined);
          // Refused, not just empty — the whole call is a no-op.
          expect(onEventsChange.mock.calls.length).to.equal(0);
        });

        it('should refuse a duplicate through duplicateEventOccurrence when a date has no setter', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);

          let duplicatedId: SchedulerEventId | undefined;
          expect(() => {
            duplicatedId = store.duplicateEventOccurrence(
              '1',
              createDate('2025-07-01T11:00:00.000Z'),
              createDate('2025-07-01T12:00:00.000Z'),
            );
          }).toWarnDev([
            `MUI X Scheduler: An event was not created because a date could not be written back.\n${DATES_NOT_WRITABLE_REASON_START}`,
          ]);

          expect(duplicatedId).to.equal(undefined);
          expect(onEventsChange.mock.calls.length).to.equal(0);
        });
      });

      it('should include the generated id when the getter reads the built-in id', () => {
        const onEventsChange = vi.fn();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [],
          eventModelStructure: { id: { getter: (event: SchedulerEvent) => String(event.id) } },
          onEventsChange,
        });

        const id = store.createEvent({
          title: 'Meeting',
          start: '2025-07-01T09:00:00Z',
          end: '2025-07-01T10:00:00Z',
        });

        expect(id).not.to.equal(undefined);
        expect(onEventsChange.mock.calls[0][0][0].id).to.equal(id);
      });

      describe('properties other than dates declared without a setter', () => {
        interface MyEventWithReadOnlyProperties extends Omit<MyEvent, 'allDay'> {
          myResource?: string;
          myAllDay?: boolean;
        }

        const readOnlyPropertiesStructure: SchedulerEventModelStructure<MyEventWithReadOnlyProperties> =
          {
            ...eventModelStructure,
            resource: { getter: (event) => event.myResource },
            allDay: { getter: (event) => event.myAllDay },
          };

        const allDayEvent: MyEventWithReadOnlyProperties = {
          myId: '1',
          myTitle: 'Event 1',
          myStart: '2025-07-01',
          myEnd: '2025-07-02',
          myResource: 'resource-1',
          myAllDay: true,
        };

        it('should keep them out of the model and apply the rest of the update', () => {
          const onEventsChange = vi.fn();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [allDayEvent],
            eventModelStructure: readOnlyPropertiesStructure,
            onEventsChange,
          });

          store.updateEvent({
            id: '1',
            title: 'Event 1 updated',
            resource: 'resource-2',
            allDay: true,
          });

          expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
            { ...allDayEvent, myTitle: 'Event 1 updated' },
          ]);
        });

        it('should not call onEventsChange for an update that only changes them', () => {
          const onEventsChange = vi.fn();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [allDayEvent],
            eventModelStructure: readOnlyPropertiesStructure,
            onEventsChange,
          });

          const result = store.updateEvent({ id: '1', resource: 'resource-2', allDay: false });

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(result).to.deep.equal({ applied: true, changes: { id: '1' } });
        });

        it('should update custom fields that share a name with an inherited property', () => {
          const onEventsChange = vi.fn();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [allDayEvent],
            eventModelStructure: readOnlyPropertiesStructure,
            onEventsChange,
          });

          const changes = { id: '1', constructor: 'ACME' };
          store.updateEvent(changes);

          expect(onEventsChange.mock.calls[0][0][0]).to.deep.equal({
            ...allDayEvent,
            constructor: 'ACME',
          });
        });

        it.each([
          { property: 'resource', changes: { resource: 'resource-2' } },
          { property: 'allDay', changes: { allDay: false } },
        ])(
          'should refuse a paste that would change a read-only $property',
          ({ property, changes }) => {
            const onEventsChange = vi.fn();
            const store = new storeClass.Value({
              resources: TEST_RESOURCES,
              events: [allDayEvent],
              eventModelStructure: readOnlyPropertiesStructure,
              onEventsChange,
            });
            store.cutEvent('1');

            expect(() => {
              expect(store.pasteEvent(changes)).to.equal(null);
            }).toWarnDev(`eventModelStructure.${property}`);
            expect(store.state.copiedEvent).to.deep.equal({ id: '1', action: 'cut' });
            expect(onEventsChange).not.toHaveBeenCalled();
          },
        );

        it('should keep them out of a created event', () => {
          const onEventsChange = vi.fn();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [],
            eventModelStructure: readOnlyPropertiesStructure,
            onEventsChange,
          });

          const createdId = store.createEvent({
            title: 'New event',
            start: createDate('2025-07-01T09:00:00.000Z'),
            end: createDate('2025-07-01T10:00:00.000Z'),
            resource: 'resource-2',
            allDay: false,
          });

          expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
            {
              myId: createdId,
              myTitle: 'New event',
              myStart: '2025-07-01T09:00:00.000Z',
              myEnd: '2025-07-01T10:00:00.000Z',
            },
          ]);
        });
      });

      it('should only re-compute event models affected by updated processing parameters', () => {
        interface MyEvent2 {
          myId: string;
          title: string;
          start: string;
          end: string;
        }

        const idGetter = vi.fn((event: MyEvent2) => event.myId);

        const eventModelStructure2: SchedulerEventModelStructure<MyEvent2> = {
          id: {
            getter: idGetter,
            setter: (event, value) => {
              event.myId = value.toString();
              return event;
            },
          },
        };

        const events: MyEvent2[] = [
          {
            myId: '1',
            title: 'Event 1',
            start: '2025-07-01T09:00:00.000Z',
            end: '2025-07-01T10:00:00.000Z',
          },
        ];

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events,
          eventModelStructure: eventModelStructure2,
          showCurrentTimeIndicator: false,
        });

        // Called to convert Event 1 on mount.
        expect(idGetter.mock.calls.length).to.equal(1);
        const processedEvent1 = schedulerEventSelectors.processedEvent(store.state, '1');
        const initialEventIdList = store.state.eventIdList;
        const initialEventModelLookup = store.state.eventModelLookup;
        const initialProcessedEventLookup = store.state.processedEventLookup;

        store.updateStateFromParameters({
          resources: TEST_RESOURCES,
          events,
          eventModelStructure: eventModelStructure2,
          showCurrentTimeIndicator: true,
        });

        // Not called again when updating a non-related parameter.
        expect(idGetter.mock.calls.length).to.equal(1);

        store.updateStateFromParameters({
          resources: TEST_RESOURCES,
          events: [...events],
          eventModelStructure: eventModelStructure2,
          showCurrentTimeIndicator: true,
        });

        expect(idGetter.mock.calls.length).to.equal(1);
        expect(store.state.eventIdList).to.equal(initialEventIdList);
        expect(store.state.eventModelLookup).to.equal(initialEventModelLookup);
        expect(store.state.processedEventLookup).to.equal(initialProcessedEventLookup);

        const events2: MyEvent2[] = [
          events[0],
          {
            myId: '2',
            title: 'Event 2',
            start: '2025-07-01T10:00:00.000Z',
            end: '2025-07-01T11:00:00.000Z',
          },
        ];

        store.updateStateFromParameters({
          resources: TEST_RESOURCES,
          events: events2,
          eventModelStructure: eventModelStructure2,
          showCurrentTimeIndicator: true,
        });

        // Only the new model is processed.
        expect(idGetter.mock.calls.length).to.equal(2);
        expect(schedulerEventSelectors.processedEvent(store.state, '1')).to.equal(processedEvent1);
        const processedEvent2 = schedulerEventSelectors.processedEvent(store.state, '2');

        const events3 = [events2[0], { ...events2[1], title: 'Event 2 updated' }];
        store.updateStateFromParameters({
          resources: TEST_RESOURCES,
          events: events3,
          eventModelStructure: eventModelStructure2,
          showCurrentTimeIndicator: true,
        });

        expect(idGetter.mock.calls.length).to.equal(3);
        expect(schedulerEventSelectors.processedEvent(store.state, '1')).to.equal(processedEvent1);
        expect(schedulerEventSelectors.processedEvent(store.state, '2')).not.to.equal(
          processedEvent2,
        );

        const event2BeforeTimezoneChange = schedulerEventSelectors.processedEvent(store.state, '2');
        store.updateStateFromParameters({
          resources: TEST_RESOURCES,
          events: events3,
          eventModelStructure: eventModelStructure2,
          displayTimezone: 'Europe/Paris',
          showCurrentTimeIndicator: true,
        });

        // The display timezone affects every processed event.
        expect(idGetter.mock.calls.length).to.equal(5);
        expect(schedulerEventSelectors.processedEvent(store.state, '1')).not.to.equal(
          processedEvent1,
        );
        expect(schedulerEventSelectors.processedEvent(store.state, '2')).not.to.equal(
          event2BeforeTimezoneChange,
        );

        const updatedEventModelStructure = { ...eventModelStructure2 };
        store.updateStateFromParameters({
          resources: TEST_RESOURCES,
          events: events3,
          eventModelStructure: updatedEventModelStructure,
          displayTimezone: 'Europe/Paris',
          showCurrentTimeIndicator: true,
        });

        // Called again to convert Event 1 and Event 2 because props.eventModelStructure changed.
        expect(idGetter.mock.calls.length).to.equal(7);

        const processedEventsBeforeReorder = store.state.processedEventLookup;
        store.updateStateFromParameters({
          resources: TEST_RESOURCES,
          events: [events3[1], events3[0]],
          eventModelStructure: updatedEventModelStructure,
          displayTimezone: 'Europe/Paris',
          showCurrentTimeIndicator: true,
        });

        expect(idGetter.mock.calls.length).to.equal(7);
        expect(store.state.eventIdList).to.deep.equal(['2', '1']);
        expect(store.state.processedEventLookup.get('1')).to.equal(
          processedEventsBeforeReorder.get('1'),
        );
        expect(store.state.processedEventLookup.get('2')).to.equal(
          processedEventsBeforeReorder.get('2'),
        );
      });
    });

    describe('Event id validation', () => {
      it('should skip an event that has no id', () => {
        const validEvent = EventBuilder.new().id('1').build();
        const eventWithoutId = {
          ...EventBuilder.new().build(),
          id: undefined,
        } as unknown as SchedulerEvent;

        const createStore = () =>
          new storeClass.Value({ resources: TEST_RESOURCES, events: [validEvent, eventWithoutId] });

        let store!: ReturnType<typeof createStore>;
        expect(() => {
          store = createStore();
        }).toErrorDev('MUI X Scheduler: All events must have a unique `id`.');

        expect(store.state.eventIdList).to.deep.equal(['1']);
      });

      it('should keep the last event and warn in dev when two events share the same id', () => {
        const first = EventBuilder.new().id('1').title('First').build();
        const second = EventBuilder.new().id('1').title('Second').build();

        const createStore = () =>
          new storeClass.Value({ resources: TEST_RESOURCES, events: [first, second] });

        let store!: ReturnType<typeof createStore>;
        expect(() => {
          store = createStore();
        }).toWarnDev(['MUI X Scheduler: Two or more events share the same id "1".']);

        expect(schedulerEventSelectors.idList(store.state)).to.deep.equal([second.id]);
        expect(schedulerEventSelectors.processedEvent(store.state, second.id)!.title).to.equal(
          second.title,
        );

        const initialEventIdList = store.state.eventIdList;
        const initialEventModelLookup = store.state.eventModelLookup;
        const initialProcessedEventLookup = store.state.processedEventLookup;

        store.updateStateFromParameters({ resources: TEST_RESOURCES, events: [first, second] });

        expect(store.state.eventIdList).to.equal(initialEventIdList);
        expect(store.state.eventModelLookup).to.equal(initialEventModelLookup);
        expect(store.state.processedEventLookup).to.equal(initialProcessedEventLookup);
      });
    });

    describe('Events that cannot be processed', () => {
      const firstEvent = EventBuilder.new().id('first').build();
      const lastEvent = EventBuilder.new().id('last').build();
      const invalidEvent = { ...EventBuilder.new().id('invalid').build(), start: 'not-a-date' };
      const INVALID_START_ERROR =
        'MUI X Scheduler: The start "not-a-date" of the event "invalid" is not a valid date.';

      function createStore(
        parameters: {
          onEventsChange?: (events: SchedulerEvent[]) => void;
          eventModelStructure?: SchedulerEventModelStructure<SchedulerEvent>;
        } = {},
      ) {
        const createStoreWithError = () =>
          new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [firstEvent, invalidEvent, lastEvent],
            ...parameters,
          });

        let store!: ReturnType<typeof createStoreWithError>;
        expect(() => {
          store = createStoreWithError();
        }).toErrorDev(INVALID_START_ERROR);
        return store;
      }

      it('should skip the event and keep the others', () => {
        const store = createStore();

        expect(schedulerEventSelectors.idList(store.state)).to.deep.equal(['first', 'last']);
        expect(schedulerEventSelectors.processedEvent(store.state, 'invalid')).to.equal(undefined);
      });

      it('should not process the event again when the events are the same', () => {
        const getTitle = vi.fn((event: SchedulerEvent) => event.title);
        const eventModelStructure = { title: { getter: getTitle } };
        const store = createStore({ eventModelStructure });
        getTitle.mockClear();

        store.updateStateFromParameters({
          resources: TEST_RESOURCES,
          events: [firstEvent, invalidEvent, lastEvent],
          eventModelStructure,
        });

        expect(getTitle.mock.calls.length).to.equal(0);
      });

      it('should process the event once its date is fixed', () => {
        const store = createStore();

        store.updateStateFromParameters({
          resources: TEST_RESOURCES,
          events: [firstEvent, { ...invalidEvent, start: firstEvent.start }, lastEvent],
        });

        expect(schedulerEventSelectors.idList(store.state)).to.deep.equal([
          'first',
          'invalid',
          'last',
        ]);
      });

      it('should keep the event in onEventsChange when another event is updated', () => {
        const onEventsChange = vi.fn();
        const store = createStore({ onEventsChange });

        store.updateEvent({ id: 'last', title: 'Updated' });

        const events: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
        expect(events).to.have.length(3);
        expect(events[0]).to.equal(firstEvent);
        expect(events[1]).to.equal(invalidEvent);
        expect(events[2].title).to.equal('Updated');
      });

      it('should keep the event in onEventsChange when another event is deleted', () => {
        const onEventsChange = vi.fn();
        const store = createStore({ onEventsChange });

        store.deleteEvent('first');

        expect(onEventsChange.mock.lastCall![0]).to.deep.equal([invalidEvent, lastEvent]);
      });

      it('should keep the event in onEventsChange when an event is created', () => {
        const onEventsChange = vi.fn();
        const store = createStore({ onEventsChange });

        store.createEvent({ title: 'Created', start: firstEvent.start, end: firstEvent.end });

        const events: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
        expect(events).to.have.length(4);
        expect(events.slice(0, 3)).to.deep.equal([firstEvent, invalidEvent, lastEvent]);
        expect(events[3].title).to.equal('Created');
      });

      it('should keep an event without an id in onEventsChange when another event is updated', () => {
        const onEventsChange = vi.fn();
        const eventWithoutId = {
          ...EventBuilder.new().build(),
          id: undefined,
        } as unknown as SchedulerEvent;
        const createStoreWithError = () =>
          new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [eventWithoutId, firstEvent],
            onEventsChange,
          });
        let store!: ReturnType<typeof createStoreWithError>;
        expect(() => {
          store = createStoreWithError();
        }).toErrorDev('MUI X Scheduler: All events must have a unique `id`.');

        store.updateEvent({ id: 'first', title: 'Updated' });

        const events: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
        expect(events).to.have.length(2);
        expect(events[0]).to.equal(eventWithoutId);
        expect(events[1].title).to.equal('Updated');
      });

      it('should keep the position of the events that share an id when another event is updated', () => {
        const onEventsChange = vi.fn();
        const duplicate = EventBuilder.new().id('first').title('Duplicate').build();
        const createStoreWithWarning = () =>
          new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [firstEvent, lastEvent, duplicate],
            onEventsChange,
          });
        let store!: ReturnType<typeof createStoreWithWarning>;
        expect(() => {
          store = createStoreWithWarning();
        }).toWarnDev(['MUI X Scheduler: Two or more events share the same id "first".']);

        store.updateEvent({ id: 'last', title: 'Updated' });

        const events: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
        expect(events).to.have.length(2);
        expect(events[0]).to.equal(duplicate);
        expect(events[1].title).to.equal('Updated');
      });
    });

    describe('Method: updateEvent', () => {
      it('should remove a property that is not a date when passed as undefined', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().description('To remove').build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        store.updateEvent({ id: event.id, description: undefined });

        const updated = onEventsChange.mock.lastCall?.[0][0];
        expect(updated).to.not.have.property('description');
      });

      it('should replace matching id and emit onEventsChange with the updated events', () => {
        const onEventsChange = vi.fn();
        const event1 = EventBuilder.new().build();
        const event2 = EventBuilder.new().build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event1, event2],
          onEventsChange,
        });

        store.updateEvent({
          id: event2.id,
          title: 'Event 2 updated',
          description: 'Event 2 description',
          allDay: false,
          start: createDate('2025-07-01T11:30:00Z'),
          end: createDate('2025-07-01T12:30:00Z'),
        });

        expect(onEventsChange.mock.calls.length).to.equal(1);
        const updatedEvents = onEventsChange.mock.lastCall?.[0];

        expect(updatedEvents).to.have.length(2);
        expect(updatedEvents[0].title).to.equal(event1.title);
        expect(updatedEvents[1].title).to.equal('Event 2 updated');
        expect(updatedEvents[1].description).to.equal('Event 2 description');
        expect(updatedEvents[1].start).to.equal('2025-07-01T11:30:00.000Z');
        expect(updatedEvents[1].end).to.equal('2025-07-01T12:30:00.000Z');
      });

      it('should update start/end as instants, preserve unrelated properties, and keep event.timezone', () => {
        const onEventsChange = vi.fn();

        const dataTimezone = 'America/New_York';
        const displayTimezone = 'Europe/Paris';

        const event = EventBuilder.new()
          .title('Original title')
          .description('Original description')
          .span('2025-03-10T09:00:00Z', '2025-03-10T10:00:00Z')
          .withDataTimezone(dataTimezone)
          .build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
          displayTimezone,
        });

        // New instants (what the UI would provide as absolute values)
        const newStart = createDate('2025-03-10T14:00:00Z');
        const newEnd = createDate('2025-03-10T15:00:00Z');

        store.updateEvent({
          id: event.id,
          title: 'Updated title',
          start: newStart,
          end: newEnd,
        });

        const updated = onEventsChange.mock.lastCall?.[0][0];

        expect(updated.title).to.equal('Updated title');
        expect(updated.description).to.equal(event.description);

        // Keep the event conceptual timezone
        expect(updated.timezone).to.equal(dataTimezone);
        // Persist the new instants as strings
        expect(updated.start).to.equal(newStart.toISOString());
        expect(updated.end).to.equal(newEnd.toISOString());
      });

      it('should preserve unknown custom properties on the event model', () => {
        const onEventsChange = vi.fn();
        const event = {
          ...EventBuilder.new().title('Original title').build(),
          priority: 'high',
        } as SchedulerEvent;

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        store.updateEvent({ id: event.id, title: 'Updated title' });

        const updated = onEventsChange.mock.lastCall?.[0][0];
        expect(updated.title).to.equal('Updated title');
        expect(updated.priority).to.equal('high');
      });

      it.skipIf(storeClass.name !== 'EventCalendarStore')(
        'should not throw when updating an event that had rrule on input',
        () => {
          const event = EventBuilder.new().recurrent('DAILY').build();

          let store: any;
          expect(() => {
            store = new storeClass.Value({
              resources: TEST_RESOURCES,
              events: [event],
              onEventsChange: () => {},
            });
          }).toWarnDev([
            'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
          ]);

          expect(() => {
            store.updateEvent({ id: event.id, title: 'updated' });
          }).not.to.throw();
        },
      );

      it.skipIf(storeClass.name !== 'EventCalendarStore')(
        'should keep the stored rrule when updating with a new rrule without the recurring events plugin',
        () => {
          const onEventsChange = vi.fn();
          const event = EventBuilder.new().recurrent('DAILY').build();

          let store: any;
          expect(() => {
            store = new storeClass.Value({
              resources: TEST_RESOURCES,
              events: [event],
              onEventsChange,
            });
          }).toWarnDev([
            'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
          ]);

          store.updateEvent({ id: event.id, title: 'updated', rrule: { freq: 'WEEKLY' } });

          const updated = onEventsChange.mock.lastCall?.[0][0];
          expect(updated.title).to.equal('updated');
          expect(updated.rrule).to.deep.equal(event.rrule);
        },
      );

      it.skipIf(storeClass.name !== 'EventCalendarStore')(
        'should warn and ignore the rrule of the changes of a non-recurring event without the recurring events plugin',
        () => {
          const onEventsChange = vi.fn();
          const event = EventBuilder.new().build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            onEventsChange,
          });

          expect(() => {
            store.updateEvent({ id: event.id, title: 'updated', rrule: 'FREQ=DAILY' });
          }).toWarnDev([
            'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
          ]);

          const updated = onEventsChange.mock.lastCall?.[0][0];
          expect(updated.title).to.equal('updated');
          expect(updated.rrule).to.equal(undefined);
        },
      );

      it('should warn in dev when the same id is in both `deleted` and `updated`', () => {
        const event = EventBuilder.new().build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange: () => {},
        });

        expect(() => {
          (store as any).updateEvents({
            deleted: [event.id],
            updated: [{ id: event.id, title: 'will be ignored' }],
          });
        }).toWarnDev([
          `MUI X Scheduler: id "${event.id}" appears in both \`deleted\` and \`updated\`.`,
        ]);
      });
    });

    describe('Method: deleteOccurrence', () => {
      it('should open the delete confirmation dialog by default instead of deleting immediately', () => {
        const onEventsChange = vi.fn();
        const onDelete = vi.fn();
        const builder = EventBuilder.new();
        const event = builder.build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        store.deleteOccurrence(builder.toOccurrence(), onDelete);
        expect(onDelete.mock.calls.length).to.equal(0);
        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(store.state.pendingDeleteConfirmation).to.deep.equal({
          eventId: event.id,
          onSubmit: onDelete,
        });
      });

      it.skipIf(storeClass.name !== 'EventCalendarStore')(
        'should open the delete confirmation dialog by default for a recurring occurrence without the recurring events plugin',
        () => {
          const onEventsChange = vi.fn();
          const onDelete = vi.fn();
          const builder = EventBuilder.new().recurrent('DAILY');
          const event = builder.build();

          let store: any;
          expect(() => {
            store = new storeClass.Value({
              resources: TEST_RESOURCES,
              events: [event],
              onEventsChange,
            });
          }).toWarnDev([
            'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
          ]);

          // No plugin to open a scope dialog with, so this goes through the confirmation dialog
          // like any other non-recurring delete, not straight to `deleteEvent`.
          store.deleteOccurrence(builder.toOccurrence(), onDelete);
          expect(onDelete.mock.calls.length).to.equal(0);
          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.pendingRecurringEventOperation).to.equal(null);
          expect(store.state.pendingDeleteConfirmation).to.deep.equal({
            eventId: event.id,
            onSubmit: onDelete,
          });

          store.resolveEventDeletion(true);

          expect(onDelete.mock.calls.length).to.equal(1);
          expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([]);
        },
      );

      it.skipIf(storeClass.name === 'EventCalendarStore')(
        'should open the recurring scope dialog and delete on scope submit',
        async () => {
          const onEventsChange = vi.fn();
          const onDelete = vi.fn();
          const builder = EventBuilder.new().recurrent('DAILY');
          const event = builder.build();

          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            onEventsChange,
          });
          const occurrence = builder.toOccurrence();

          // Nothing is deleted until the user picks a scope; `onDelete` waits for it too.
          store.deleteOccurrence(occurrence, onDelete);
          expect(onDelete.mock.calls.length).to.equal(0);
          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.pendingRecurringEventOperation).to.deep.include({
            kind: 'delete',
            occurrence,
          });

          store.selectRecurringEventScope('only-this');
          // `onSubmit` is deferred to a microtask.
          await Promise.resolve();

          expect(onDelete.mock.calls.length).to.equal(1);
          // `onSubmit` must receive the picked scope, not just fire.
          expect(onDelete.mock.calls[0]).to.deep.equal(['only-this']);
          const series = onEventsChange.mock.lastCall![0][0];
          expect(series.exDates).to.have.length(1);
        },
      );

      it.skipIf(storeClass.name === 'EventCalendarStore')(
        'should trust the store over the occurrence snapshot when the event is loaded',
        () => {
          const onEventsChange = vi.fn();
          // The store holds the event without a rule; the snapshot still carries one.
          const event = EventBuilder.new().id('meeting').build();
          const staleOccurrence = EventBuilder.new()
            .id('meeting')
            .recurrent('DAILY')
            .toOccurrence();

          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            onEventsChange,
            eventDeletion: { confirmation: false },
          });

          store.deleteOccurrence(staleOccurrence);
          expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([]);
        },
      );

      it('should reject the delete of an event the store does not hold yet', () => {
        const onEventsChange = vi.fn();
        const onDelete = vi.fn();
        // A `this-and-following` split re-points the armed occurrence at the created event
        // before a `dataSource` persist feeds it back.
        const pendingOccurrence = EventBuilder.new().id('split').recurrent('DAILY').toOccurrence();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [],
          onEventsChange,
        });

        store.deleteOccurrence(pendingOccurrence, onDelete);
        expect(onDelete.mock.calls.length).to.equal(0);
        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(store.state.pendingRecurringEventOperation).to.equal(null);
        expect(store.state.errors.map((entry) => entry.code)).to.deep.equal([
          'eventNotLoadedError',
        ]);
      });
    });

    describe('Method: selectRecurringEventScope', () => {
      it.skipIf(storeClass.name === 'EventCalendarStore')(
        'should drop the pending operation with an error when the event left the store',
        () => {
          const onEventsChange = vi.fn();
          const onSubmit = vi.fn();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [],
            onEventsChange,
          });
          store.deleteRecurringEvent({
            occurrence: EventBuilder.new().id('gone').toOccurrence(),
            onSubmit,
          });
          expect(store.state.pendingRecurringEventOperation).to.not.equal(null);

          expect(() => store.selectRecurringEventScope('all')).not.to.throw();

          expect(store.state.pendingRecurringEventOperation).to.equal(null);
          expect(onSubmit.mock.calls.length).to.equal(0);
          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.errors.map((entry) => entry.code)).to.deep.equal([
            'eventNotLoadedError',
          ]);
        },
      );
    });

    describe('Method: deleteEvent', () => {
      it('should remove by id and call onEventsChange with the updated events', () => {
        const onEventsChange = vi.fn();
        const event1 = EventBuilder.new().build();
        const event2 = EventBuilder.new().build();
        const event3 = EventBuilder.new().build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event1, event2, event3],
          onEventsChange,
        });
        store.deleteEvent(event2.id);

        expect(onEventsChange.mock.calls.length).to.equal(1);
        const updatedEvents = onEventsChange.mock.lastCall?.[0];
        expect(updatedEvents).to.deep.equal([event1, event3]);
      });
    });

    describe('Method: requestEventDeletion / resolveEventDeletion', () => {
      it('should default `eventDeletion.confirmation` to `true`, including when explicitly `undefined`', () => {
        const defaultStore = new storeClass.Value({ resources: TEST_RESOURCES, events: [] });
        expect(defaultStore.state.eventDeletion).to.deep.equal({ confirmation: true });

        const undefinedStore = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [],
          eventDeletion: { confirmation: undefined },
        });
        expect(undefinedStore.state.eventDeletion).to.deep.equal({ confirmation: true });
      });

      it('should open the delete confirmation dialog instead of deleting immediately by default', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        store.requestEventDeletion({ eventId: event.id });

        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(store.state.pendingDeleteConfirmation).to.deep.equal({
          eventId: event.id,
          onSubmit: undefined,
        });
      });

      it('should delete the event and call onSubmit once the deletion is confirmed', () => {
        const onEventsChange = vi.fn();
        const onSubmit = vi.fn();
        const event = EventBuilder.new().build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        store.requestEventDeletion({ eventId: event.id, onSubmit });
        store.resolveEventDeletion(true);

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([]);
        expect(onSubmit.mock.calls.length).to.equal(1);
        expect(store.state.pendingDeleteConfirmation).to.equal(null);
      });

      it('should push a transient error and not call onSubmit when the event left the store while the dialog was open', () => {
        const onEventsChange = vi.fn();
        const onSubmit = vi.fn();
        const event = EventBuilder.new().build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        store.requestEventDeletion({ eventId: event.id, onSubmit });
        // A controlled `events` change (or a dataSource refetch) can drop the event while the
        // confirmation dialog is still open.
        store.updateStateFromParameters({ resources: TEST_RESOURCES, events: [], onEventsChange });

        store.resolveEventDeletion(true);

        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(onSubmit.mock.calls.length).to.equal(0);
        expect(store.state.errors.map((entry) => entry.code)).to.deep.equal([
          'eventNotLoadedError',
        ]);
      });

      it('should push a transient error and not call onSubmit when the event became read-only while the dialog was open', () => {
        const onEventsChange = vi.fn();
        const onSubmit = vi.fn();
        const event = EventBuilder.new().build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        store.requestEventDeletion({ eventId: event.id, onSubmit });
        // The confirmation was requested for a flat delete; a controlled `events` update can turn
        // the event read-only while the dialog is still open.
        store.updateStateFromParameters({
          resources: TEST_RESOURCES,
          events: [{ ...event, readOnly: true }],
          onEventsChange,
        });

        store.resolveEventDeletion(true);

        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(onSubmit.mock.calls.length).to.equal(0);
        expect(store.state.errors.map((entry) => entry.code)).to.deep.equal([
          'eventChangedWhileConfirmingError',
        ]);
      });

      it.skipIf(storeClass.name === 'EventCalendarStore')(
        'should push a transient error and not call onSubmit when the event gained a recurrence rule while the dialog was open',
        () => {
          const onEventsChange = vi.fn();
          const onSubmit = vi.fn();
          const event = EventBuilder.new().id('meeting').build();
          const recurringEvent = EventBuilder.new().id('meeting').recurrent('DAILY').build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            onEventsChange,
          });

          store.requestEventDeletion({ eventId: event.id, onSubmit });
          // The confirmation was requested for a flat delete; a controlled `events` update can
          // give the event a recurrence rule while the dialog is open, which now needs a scope
          // choice instead.
          store.updateStateFromParameters({
            resources: TEST_RESOURCES,
            events: [recurringEvent],
            onEventsChange,
          });

          store.resolveEventDeletion(true);

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(onSubmit.mock.calls.length).to.equal(0);
          expect(store.state.errors.map((entry) => entry.code)).to.deep.equal([
            'eventChangedWhileConfirmingError',
          ]);
        },
      );

      (
        [
          ['update', 'eventNotLoadedError'],
          ['delete', 'eventChangedWhileConfirmingError'],
        ] as const
      ).forEach(([kind, code]) => {
        it.skipIf(storeClass.name === 'EventCalendarStore')(
          `should push a transient error when the event lost its recurrence rule before the scope of its ${kind} is picked`,
          () => {
            const onEventsChange = vi.fn();
            const builder = EventBuilder.new().id('meeting').recurrent('DAILY');
            const event = EventBuilder.new().id('meeting').build();
            const store = new storeClass.Value({
              resources: TEST_RESOURCES,
              events: [builder.build()],
              onEventsChange,
            });
            const occurrence = builder.toOccurrence();
            if (kind === 'update') {
              store.updateRecurringEvent({ occurrence, changes: { id: 'meeting', title: 'new' } });
            } else {
              store.deleteRecurringEvent({ occurrence });
            }
            store.updateStateFromParameters({
              resources: TEST_RESOURCES,
              events: [event],
              onEventsChange,
            });
            store.selectRecurringEventScope('all');

            expect(onEventsChange.mock.calls.length).to.equal(0);
            expect(store.state.errors.map((entry) => entry.code)).to.deep.equal([code]);
          },
        );
      });

      it('should keep the event and not call onSubmit when the deletion is canceled', () => {
        const onEventsChange = vi.fn();
        const onSubmit = vi.fn();
        const event = EventBuilder.new().build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        store.requestEventDeletion({ eventId: event.id, onSubmit });
        store.resolveEventDeletion(false);

        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(onSubmit.mock.calls.length).to.equal(0);
        expect(store.state.pendingDeleteConfirmation).to.equal(null);
      });

      it('should be a no-op when resolved with no pending deletion', () => {
        const onEventsChange = vi.fn();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [],
          onEventsChange,
        });

        store.resolveEventDeletion(true);

        expect(onEventsChange.mock.calls.length).to.equal(0);
      });

      it('should delete immediately and skip the dialog when eventDeletion.confirmation is false', () => {
        const onEventsChange = vi.fn();
        const onSubmit = vi.fn();
        const event = EventBuilder.new().build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
          eventDeletion: { confirmation: false },
        });

        store.requestEventDeletion({ eventId: event.id, onSubmit });

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([]);
        expect(onSubmit.mock.calls.length).to.equal(1);
        expect(store.state.pendingDeleteConfirmation).to.equal(null);
      });

      it('should pick up a new `eventDeletion` prop applied through `updateStateFromParameters`', () => {
        const onEventsChange = vi.fn();
        const onSubmit = vi.fn();
        const event = EventBuilder.new().build();
        const params = { resources: TEST_RESOURCES, events: [event], onEventsChange };
        const store = new storeClass.Value(params);

        // Confirmation is on by default; requesting a deletion now would only open the dialog.
        store.updateStateFromParameters({ ...params, eventDeletion: { confirmation: false } });

        store.requestEventDeletion({ eventId: event.id, onSubmit });

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([]);
        expect(onSubmit.mock.calls.length).to.equal(1);
        expect(store.state.pendingDeleteConfirmation).to.equal(null);
      });

      it('should keep the same `eventDeletion` reference when an unrelated update leaves `confirmation` unchanged', () => {
        const params = { resources: TEST_RESOURCES, events: [], onEventsChange: vi.fn() };
        const store = new storeClass.Value(params);
        const eventDeletionBefore = store.state.eventDeletion;

        // A parent re-rendering for an unrelated reason (e.g. a fresh inline callback) shouldn't
        // make the store treat an unchanged `confirmation` as a change: `Store.update()` compares
        // each key by reference, so a fresh object here would spuriously notify every subscriber.
        store.updateStateFromParameters({ ...params, onEventsChange: vi.fn() });

        expect(store.state.eventDeletion).to.equal(eventDeletionBefore);
      });

      it('should normalize `eventDeletion={false}` to `false` and `eventDeletion={true}` to the default config', () => {
        const disabledStore = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [],
          eventDeletion: false,
        });
        expect(disabledStore.state.eventDeletion).to.equal(false);

        const enabledStore = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [],
          eventDeletion: true,
        });
        expect(enabledStore.state.eventDeletion).to.deep.equal({ confirmation: true });
      });

      it('should toggle `eventDeletion` between `false` and enabled through `updateStateFromParameters`', () => {
        const params = { resources: TEST_RESOURCES, events: [], onEventsChange: vi.fn() };
        const store = new storeClass.Value({ ...params, eventDeletion: false });

        store.updateStateFromParameters({ ...params, eventDeletion: true });
        expect(store.state.eventDeletion).to.deep.equal({ confirmation: true });

        store.updateStateFromParameters({ ...params, eventDeletion: false });
        expect(store.state.eventDeletion).to.equal(false);
      });

      it('should still delete immediately, with no dialog, when `eventDeletion` is `false`', () => {
        const onEventsChange = vi.fn();
        const onSubmit = vi.fn();
        const event = EventBuilder.new().build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
          eventDeletion: false,
        });

        // `eventDeletion={false}` only removes the UI affordances, a programmatic request still applies.
        store.requestEventDeletion({ eventId: event.id, onSubmit });

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([]);
        expect(onSubmit.mock.calls.length).to.equal(1);
        expect(store.state.pendingDeleteConfirmation).to.equal(null);
      });

      it('should not block `deleteEvent` when `eventDeletion` is `false`', () => {
        const onEventsChange = vi.fn();
        const event1 = EventBuilder.new().build();
        const event2 = EventBuilder.new().build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event1, event2],
          onEventsChange,
          eventDeletion: false,
        });

        store.deleteEvent(event1.id);

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([event2]);
      });
    });

    describe('Method: createEvent', () => {
      it('should append the new event and emit onEventsChange with the updated list', () => {
        const onEventsChange = vi.fn();
        const event1 = EventBuilder.new().build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event1],
          onEventsChange,
        });

        const newEvent = EventBuilder.new().toCreationProperties();

        const createdId = store.createEvent(newEvent);

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
          event1,
          { ...newEvent, id: createdId },
        ]);
      });

      it('should not inject timezone into the created event model', () => {
        const onEventsChange = vi.fn();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [],
          displayTimezone: 'Europe/Paris',
          onEventsChange,
        });

        const newEvent = EventBuilder.new().toCreationProperties();
        const createdId = store.createEvent(newEvent);

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([{ ...newEvent, id: createdId }]);
      });

      it.skipIf(storeClass.name !== 'EventCalendarStore')(
        'should warn and strip the rrule without the recurring events plugin',
        () => {
          const onEventsChange = vi.fn();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [],
            onEventsChange,
          });

          expect(() => {
            store.createEvent({
              ...EventBuilder.new().toCreationProperties(),
              rrule: 'FREQ=DAILY',
            });
          }).toWarnDev([
            'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
          ]);

          expect(onEventsChange.mock.lastCall?.[0][0].rrule).to.equal(undefined);
        },
      );
    });

    describe('Method: duplicateEventOccurrence', () => {
      it('should duplicate the event occurrence and emit onEventsChange with the updated list', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        const start = createDate('2025-07-01T09:00:00Z');
        const end = createDate('2025-07-01T10:00:00Z');
        const duplicatedId = store.duplicateEventOccurrence(event.id, start, end);

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
          event,
          {
            ...event,
            id: duplicatedId,
            extractedFromId: event.id,
            start: start.toISOString(),
            end: end.toISOString(),
          },
        ]);
      });

      it.skipIf(storeClass.name === 'EventCalendarStore')(
        'should remove rrule and exDates from the original event',
        () => {
          const onEventsChange = vi.fn();
          const event = EventBuilder.new().recurrent('DAILY').exDates(['2025-07-14Z']).build();

          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            onEventsChange,
          });

          const start = createDate('2025-07-01T09:00:00Z');
          const end = createDate('2025-07-01T10:00:00Z');
          const duplicatedId = store.duplicateEventOccurrence(event.id, start, end);

          const originalEventWithoutRecurrence = { ...event };
          delete originalEventWithoutRecurrence.rrule;
          delete originalEventWithoutRecurrence.exDates;

          expect(onEventsChange.mock.calls.length).to.equal(1);
          expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
            event,
            {
              ...originalEventWithoutRecurrence,
              id: duplicatedId,
              extractedFromId: event.id,
              start: start.toISOString(),
              end: end.toISOString(),
            },
          ]);
        },
      );

      it('should carry unknown custom properties onto the duplicated event', () => {
        const onEventsChange = vi.fn();
        const event = {
          ...EventBuilder.new().build(),
          priority: 'high',
        } as SchedulerEvent;

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        const start = createDate('2025-07-01T09:00:00Z');
        const end = createDate('2025-07-01T10:00:00Z');
        const duplicatedId = store.duplicateEventOccurrence(event.id, start, end);

        const duplicated = onEventsChange.mock.lastCall?.[0].find(
          (event) => event.id === duplicatedId,
        );
        expect(duplicated.priority).to.equal('high');
      });
    });

    describe('Method: pasteEvent', () => {
      it('should do nothing if there is no copiedEvent', () => {
        const event = EventBuilder.new().build();
        const store = new storeClass.Value({ resources: TEST_RESOURCES, events: [event] });
        const oldState = store.state;
        store.pasteEvent({ start: createDate('2025-07-01T09:00:00Z') });
        expect(store.state).to.deep.equal(oldState);
      });

      it('should paste a copied event and emit onEventsChange with the updated list (only changes start date)', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.copyEvent(event.id);

        const createdEventId = store.pasteEvent({
          start: createDate('2025-07-01T09:00:00Z'),
        });

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
          event,
          {
            ...event,
            id: createdEventId,
            start: '2025-07-01T09:00:00.000Z',
            end: '2025-07-01T10:00:00.000Z',
            extractedFromId: event.id,
          },
        ]);
      });

      it('should copy the original values behind getter-only fields and generate a new id', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().title('Standup').resource(TEST_RESOURCES[0]).build();
        const eventModelStructure: SchedulerEventModelStructure<SchedulerEvent> = {
          id: { getter: (item) => String(item.id) },
          title: { getter: (item) => item.title.toUpperCase() },
          resource: { getter: (item) => item.resource },
        };
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          eventModelStructure,
          onEventsChange,
        });

        store.copyEvent(event.id);
        const id = store.pasteEvent({ start: createDate('2025-07-01T09:00:00Z') });

        expect(id).not.to.equal(event.id);
        expect(onEventsChange.mock.calls[0][0][1]).to.deep.include({
          id,
          title: event.title,
          resource: event.resource,
        });
      });

      it('should carry unknown custom properties onto the pasted event (copy)', () => {
        const onEventsChange = vi.fn();
        const event = {
          ...EventBuilder.new().build(),
          priority: 'high',
        } as SchedulerEvent;

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.copyEvent(event.id);

        const createdEventId = store.pasteEvent({
          start: createDate('2025-07-01T09:00:00Z'),
        });

        const pasted = onEventsChange.mock.lastCall?.[0].find(
          (event) => event.id === createdEventId,
        );
        expect(pasted.priority).to.equal('high');
      });

      it('should paste a copied event and emit onEventsChange with the updated list (only changes resource)', () => {
        const onEventsChange = vi.fn();
        const resource1 = ResourceBuilder.new().build();
        const resource2 = ResourceBuilder.new().build();
        const event = EventBuilder.new().resource(resource1).build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.copyEvent(event.id);

        const createdEventId = store.pasteEvent({
          resource: resource2.id,
        });

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
          event,
          {
            ...event,
            id: createdEventId,
            resource: resource2.id,
            extractedFromId: event.id,
          },
        ]);
      });

      it('should paste a copied event and emit onEventsChange with the updated list (only changes allDay)', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.copyEvent(event.id);

        const createdEventId = store.pasteEvent({
          allDay: true,
        });

        // A timed event pasted as all-day covers its own day.
        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
          event,
          {
            ...event,
            id: createdEventId,
            allDay: true,
            start: '2025-07-03',
            end: '2025-07-04',
            extractedFromId: event.id,
          },
        ]);
      });

      it('should paste a cut event and emit onEventsChange with the updated list (only changes start date)', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.cutEvent(event.id);

        const createdEventId = store.pasteEvent({
          start: createDate('2025-07-01T09:00:00Z'),
        });

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
          {
            ...event,
            id: createdEventId,
            start: '2025-07-01T09:00:00.000Z',
            end: '2025-07-01T10:00:00.000Z',
          },
        ]);
      });

      it('should paste a cut event and emit onEventsChange with the updated list (only changes resource)', () => {
        const onEventsChange = vi.fn();
        const resource1 = ResourceBuilder.new().build();
        const resource2 = ResourceBuilder.new().build();
        const event = EventBuilder.new().resource(resource1).build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.cutEvent(event.id);

        const createdEventId = store.pasteEvent({
          resource: resource2.id,
        });

        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
          {
            ...event,
            id: createdEventId,
            resource: resource2.id,
          },
        ]);
      });

      it('should paste a cut event and emit onEventsChange with the updated list (only changes allDay)', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.cutEvent(event.id);

        const createdEventId = store.pasteEvent({
          allDay: true,
        });

        // A timed event pasted as all-day covers its own day.
        expect(onEventsChange.mock.calls.length).to.equal(1);
        expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([
          {
            ...event,
            id: createdEventId,
            allDay: true,
            start: '2025-07-03',
            end: '2025-07-04',
          },
        ]);
      });

      it('should clear the clipboard after pasting a cut event so a second paste is a no-op', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.cutEvent(event.id);

        store.pasteEvent({ start: createDate('2025-07-01T09:00:00Z') });

        expect(store.state.copiedEvent).to.equal(null);
        expect(onEventsChange.mock.calls.length).to.equal(1);

        const result = store.pasteEvent({
          start: createDate('2025-07-02T09:00:00Z'),
        });

        expect(result).to.equal(null);
        expect(onEventsChange.mock.calls.length).to.equal(1);
      });

      it('should keep the clipboard after pasting a copied event so it can be pasted again', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().build();

        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.copyEvent(event.id);

        const firstPastedId = store.pasteEvent({
          start: createDate('2025-07-01T09:00:00Z'),
        });
        const secondPastedId = store.pasteEvent({
          start: createDate('2025-07-02T09:00:00Z'),
        });

        expect(store.state.copiedEvent).to.deep.equal({ id: event.id, action: 'copy' });
        expect(firstPastedId).not.to.equal(null);
        expect(secondPastedId).not.to.equal(null);
        expect(firstPastedId).not.to.equal(secondPastedId);
        expect(onEventsChange.mock.calls.length).to.equal(2);
      });

      // A normal (fully writable) structure throughout, so every case here isolates the `readOnly`
      // business rule from the `eventModelStructure` one covered above.
      describe('read-only event', () => {
        const readOnlyEvent = EventBuilder.new()
          .id('1')
          .title('Event 1')
          .span('2025-07-01T09:00:00.000Z', '2025-07-01T10:00:00.000Z')
          .readOnly()
          .build();

        const createStore = (onEventsChange: (...args: any[]) => void, extra?: object) =>
          new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [readOnlyEvent],
            onEventsChange,
            ...extra,
          });

        // `readOnly` has always been a UI-only gate (it disables the drag/resize gestures and the
        // dialog's fields) — `updateEvent()` itself doesn't enforce it, matching every other
        // property. Only a date `eventModelStructure` can't write back is refused by the store.
        it('should still apply a direct updateEvent call on a read-only event', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);

          expect(() => {
            store.updateEvent({
              id: '1',
              start: createDate('2025-07-02T09:00:00.000Z'),
              end: createDate('2025-07-02T10:00:00.000Z'),
            });
          }).not.toWarnDev();

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.lastCall?.[0][0];
          expect(updated.start).to.equal('2025-07-02T09:00:00.000Z');
          expect(updated.end).to.equal('2025-07-02T10:00:00.000Z');
        });

        it('should refuse to paste a cut of the event onto a new date and keep it in the clipboard', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);
          store.cutEvent('1');

          expect(() => {
            expect(store.pasteEvent({ start: createDate('2025-07-02T09:00:00.000Z') })).to.equal(
              null,
            );
          }).toWarnDev([
            `MUI X Scheduler: The event with id="1" was not pasted.\n${READ_ONLY_EVENT_REASON}`,
          ]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.copiedEvent).to.deep.equal({ id: '1', action: 'cut' });
        });

        it('should still paste a cut of the event when the paste moves no date', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);
          store.cutEvent('1');

          expect(() => {
            store.pasteEvent({ resource: null });
          }).not.toWarnDev();

          expect(onEventsChange.mock.lastCall?.[0][0].resource).to.equal(null);
        });

        // A copy never touches the source event, so its own `readOnly` flag doesn't gate it.
        it('should still paste a copy of a read-only event', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange);
          store.copyEvent('1');

          expect(() => {
            store.pasteEvent({ start: createDate('2025-07-02T09:00:00.000Z') });
          }).not.toWarnDev();

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const pasted = onEventsChange.mock.lastCall?.[0].find((event: any) => event.id !== '1');
          expect(pasted.start).to.equal('2025-07-02T09:00:00.000Z');
        });

        it('should refuse to paste a copy when the scheduler itself is read-only and keep it in the clipboard', () => {
          const onEventsChange = vi.fn();
          const store = createStore(onEventsChange, { readOnly: true });
          store.copyEvent('1');

          expect(() => {
            expect(store.pasteEvent({ allDay: true })).to.equal(null);
          }).toWarnDev([
            `MUI X Scheduler: The event with id="1" was not pasted.\n${READ_ONLY_RESOURCE_REASON}`,
          ]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.copiedEvent).to.deep.equal({ id: '1', action: 'copy' });
        });
      });

      // A writable event throughout, so a refusal here can only come from the destination — not
      // from folding in the source event's own `readOnly` (which a copy never touches).
      describe('paste destination', () => {
        const writableEvent = EventBuilder.new()
          .id('1')
          .title('Event 1')
          .span('2025-07-01T09:00:00.000Z', '2025-07-01T10:00:00.000Z')
          .build();

        const createStoreWithWritableEvent = (
          onEventsChange: (...args: any[]) => void,
          extra?: object,
        ) =>
          new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [writableEvent],
            onEventsChange,
            ...extra,
          });

        // Shared by the fallback tests below: the event already sits on the read-only resource, so
        // a paste that doesn't name a destination still resolves and checks one.
        const readOnlyResource = ResourceBuilder.new().areEventsReadOnly().build();
        const eventOnReadOnlyResource = EventBuilder.new()
          .id('2')
          .title('Event 2')
          .span('2025-07-01T09:00:00.000Z', '2025-07-01T10:00:00.000Z')
          .resource(readOnlyResource)
          .build();
        const createStoreWithEventOnReadOnlyResource = (onEventsChange: (...args: any[]) => void) =>
          new storeClass.Value({
            resources: [readOnlyResource],
            events: [eventOnReadOnlyResource],
            onEventsChange,
          });

        it('should refuse to paste a copy when the destination resource is read-only and keep it in the clipboard', () => {
          const onEventsChange = vi.fn();
          const store = createStoreWithWritableEvent(onEventsChange, {
            resources: [readOnlyResource],
          });
          store.copyEvent('1');

          expect(() => {
            expect(store.pasteEvent({ resource: readOnlyResource.id })).to.equal(null);
          }).toWarnDev([
            `MUI X Scheduler: The event with id="1" was not pasted.\n${READ_ONLY_RESOURCE_REASON}`,
          ]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.copiedEvent).to.deep.equal({ id: '1', action: 'copy' });
        });

        // No `resource` in the paste falls back to the source's own resource — the destination is
        // still resolved and checked, not treated as "no resource" (which would skip the resource
        // hierarchy and read only the scheduler's `readOnly`).
        it('should refuse to paste a copy without a resource when the event is already on a read-only resource', () => {
          const onEventsChange = vi.fn();
          const store = createStoreWithEventOnReadOnlyResource(onEventsChange);
          store.copyEvent('2');

          expect(() => {
            expect(store.pasteEvent({ allDay: true })).to.equal(null);
          }).toWarnDev([
            `MUI X Scheduler: The event with id="2" was not pasted.\n${READ_ONLY_RESOURCE_REASON}`,
          ]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
        });

        // The same fallback applies to a cut, which is why the destination check runs regardless
        // of `isMovingDates`: an `allDay`-only paste still lands on the event's own resource.
        it('should refuse to paste a cut onto a read-only destination resource, even moving no date', () => {
          const onEventsChange = vi.fn();
          const store = createStoreWithEventOnReadOnlyResource(onEventsChange);
          store.cutEvent('2');

          expect(() => {
            expect(store.pasteEvent({ allDay: true })).to.equal(null);
          }).toWarnDev([
            `MUI X Scheduler: The event with id="2" was not pasted.\n${READ_ONLY_CUT_DESTINATION_REASON}`,
          ]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.copiedEvent).to.deep.equal({ id: '2', action: 'cut' });
        });

        // `resource: null` is the documented "no resource" value — distinct from omitting the key,
        // which falls back to the source's own (read-only) resource per the test above. Landing on
        // no resource has no resource-level `readOnly` to check, so the paste goes through.
        it('should paste onto no resource when the paste explicitly clears a read-only resource', () => {
          const onEventsChange = vi.fn();
          const store = createStoreWithEventOnReadOnlyResource(onEventsChange);
          store.copyEvent('2');

          expect(() => {
            store.pasteEvent({ resource: null });
          }).not.toWarnDev();

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const pasted = onEventsChange.mock.lastCall?.[0].find((event: any) => event.id !== '2');
          expect(pasted.resource).to.equal(null);
        });

        // The scheduler-level fallback, not a resource override — covered above only for a copy.
        it('should refuse to paste a cut when the scheduler itself is read-only and keep it in the clipboard', () => {
          const onEventsChange = vi.fn();
          const store = createStoreWithWritableEvent(onEventsChange, { readOnly: true });
          store.cutEvent('1');

          expect(() => {
            expect(store.pasteEvent({ allDay: true })).to.equal(null);
          }).toWarnDev([
            `MUI X Scheduler: The event with id="1" was not pasted.\n${READ_ONLY_CUT_DESTINATION_REASON}`,
          ]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.copiedEvent).to.deep.equal({ id: '1', action: 'cut' });
        });

        // A cut with nothing left to apply (no change at all, not even one an `eventModelStructure`
        // restriction strips away) is still a no-op the same way `updateEvent()` treats one — see
        // `toUpdateEventResult`. The clipboard clears regardless, since the cut target was resolved.
        it('should clear the clipboard and return the id when a cut-paste leaves nothing to write', () => {
          const onEventsChange = vi.fn();
          const store = createStoreWithWritableEvent(onEventsChange);
          store.cutEvent('1');

          let pastedId: ReturnType<typeof store.pasteEvent>;
          expect(() => {
            pastedId = store.pasteEvent({});
          }).not.toWarnDev();

          // A no-op, not a rejection: still the pasted event's own id, not `null`.
          expect(pastedId!).to.equal('1');
          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.copiedEvent).to.equal(null);
        });

        describe('event with `readOnly: false`', () => {
          const editableEvent = { ...writableEvent, readOnly: false };

          it('should paste a cut of the event onto a new date when the scheduler is read-only', () => {
            const onEventsChange = vi.fn();
            const store = createStoreWithWritableEvent(onEventsChange, {
              events: [editableEvent],
              readOnly: true,
            });
            store.cutEvent('1');

            expect(() => {
              expect(store.pasteEvent({ start: createDate('2025-07-02T09:00:00.000Z') })).to.equal(
                '1',
              );
            }).not.toWarnDev();

            const pasted = onEventsChange.mock.lastCall?.[0][0];
            expect(pasted.start).to.equal('2025-07-02T09:00:00.000Z');
            expect(pasted.end).to.equal('2025-07-02T10:00:00.000Z');
          });

          it('should paste a cut of the event onto a read-only resource', () => {
            const onEventsChange = vi.fn();
            const store = createStoreWithWritableEvent(onEventsChange, {
              events: [editableEvent],
              resources: [readOnlyResource],
            });
            store.cutEvent('1');

            expect(() => {
              expect(store.pasteEvent({ resource: readOnlyResource.id })).to.equal('1');
            }).not.toWarnDev();

            expect(onEventsChange.mock.lastCall?.[0][0].resource).to.equal(readOnlyResource.id);
          });

          // A copy creates a new event, which the `readOnly` prop forbids whatever the source says.
          it('should refuse to paste a copy of the event when the scheduler is read-only', () => {
            const onEventsChange = vi.fn();
            const store = createStoreWithWritableEvent(onEventsChange, {
              events: [editableEvent],
              readOnly: true,
            });
            store.copyEvent('1');

            expect(() => {
              expect(store.pasteEvent({ start: createDate('2025-07-02T09:00:00.000Z') })).to.equal(
                null,
              );
            }).toWarnDev([
              `MUI X Scheduler: The event with id="1" was not pasted.\n${READ_ONLY_RESOURCE_REASON}`,
            ]);

            expect(onEventsChange.mock.calls.length).to.equal(0);
            expect(store.state.copiedEvent).to.deep.equal({ id: '1', action: 'copy' });
          });
        });
      });
    });

    describe('Method: updateRecurringEvent', () => {
      it.skipIf(storeClass.name !== 'EventCalendarStore')(
        'should warn and ignore the update without the recurring events plugin',
        () => {
          const onEventsChange = vi.fn();
          const builder = EventBuilder.new();
          const event = builder.build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            onEventsChange,
          });

          expect(() => {
            store.updateRecurringEvent({
              occurrence: builder.toOccurrence(),
              changes: { id: event.id, title: 'updated' },
            });
          }).toWarnDev([
            'MUI X Scheduler: Recurring events are not enabled. The recurring event update will be ignored.',
          ]);

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(store.state.pendingRecurringEventOperation).to.equal(null);
        },
      );
    });

    describe('all-day events', () => {
      it('should write an all-day update as dates in the display timezone with an exclusive end', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('trip')
          .span('2025-07-04', '2025-07-05', { allDay: true })
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'Asia/Tokyo',
          onEventsChange,
        });

        store.updateEvent({
          id: 'trip',
          start: createDate('2025-07-10T00:00:00', 'Asia/Tokyo'),
          end: createDate('2025-07-12T00:00:00', 'Asia/Tokyo'),
        });

        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated.start).to.equal('2025-07-10');
        expect(updated.end).to.equal('2025-07-12');
        expect(processEvent(updated, 'Asia/Tokyo')!.start.toPlainDateTime().toString()).to.equal(
          '2025-07-10T00:00:00',
        );
      });

      it('should create an all-day event from dates read in the display timezone', () => {
        const onEventsChange = vi.fn();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [],
          displayTimezone: 'America/New_York',
          onEventsChange,
        });

        store.createEvent({
          title: 'Trip',
          allDay: true,
          start: createDate('2025-07-04T00:00:00', 'America/New_York'),
          end: createDate('2025-07-05T00:00:00', 'America/New_York'),
        });

        const created: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(created.start).to.equal('2025-07-04');
        expect(created.end).to.equal('2025-07-05');
      });

      it('should keep date-only creation strings as they are', () => {
        const onEventsChange = vi.fn();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [],
          displayTimezone: 'America/New_York',
          onEventsChange,
        });

        store.createEvent({ title: 'Trip', allDay: true, start: '2025-07-04', end: '2025-07-05' });

        const created: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(created.start).to.equal('2025-07-04');
        expect(created.end).to.equal('2025-07-05');
      });

      it('should refuse an all-day Date that is not the first instant of a day', () => {
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [],
          displayTimezone: 'America/New_York',
          onEventsChange: vi.fn(),
        });

        // `new Date('YYYY-MM-DD')` is midnight in UTC: 20:00 of the previous day in New York.
        expect(() =>
          store.createEvent({
            title: 'Trip',
            allDay: true,
            start: new Date('2025-07-04'),
            end: new Date('2025-07-06'),
          }),
        ).to.throw(/first instant of a day/);
      });

      it('should refuse the inclusive end of the last day of an all-day event', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('trip')
          .span('2025-07-04', '2025-07-06', { allDay: true })
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        expect(() =>
          store.updateEvent({ id: 'trip', end: createDate('2025-07-05T23:59:59.999Z') }),
        ).to.throw(/first instant of a day/);
        expect(onEventsChange.mock.calls.length).to.equal(0);
      });

      it('should paste an all-day event on the pasted day with its day count', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('trip')
          .span('2025-07-04', '2025-07-07', { allDay: true })
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.copyEvent('trip');

        store.pasteEvent({ start: createDate('2025-07-20T00:00:00') });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        expect(pasted.start).to.equal('2025-07-20');
        expect(pasted.end).to.equal('2025-07-23');
      });

      it('should paste an all-day event on the pasted day of the display timezone', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('trip')
          .span('2025-07-04', '2025-07-07', { allDay: true })
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'Asia/Tokyo',
          onEventsChange,
        });
        store.copyEvent('trip');

        store.pasteEvent({ start: createDate('2025-07-20T00:00:00', 'Asia/Tokyo') });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        expect(pasted.start).to.equal('2025-07-20');
        expect(pasted.end).to.equal('2025-07-23');
      });

      it('should paste a timed event as a one-day all-day event', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().id('standup').singleDay('2025-07-04T09:00:00Z').build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.copyEvent('standup');

        store.pasteEvent({ start: createDate('2025-07-20T00:00:00'), allDay: true });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        expect(pasted.allDay).to.equal(true);
        expect(pasted.start).to.equal('2025-07-20');
        expect(pasted.end).to.equal('2025-07-21');
      });

      it('should paste a timed event as an all-day event on its own day when no start is given', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new().id('standup').singleDay('2025-07-04T09:00:00Z').build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.cutEvent('standup');

        store.pasteEvent({ allDay: true });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(pasted.allDay).to.equal(true);
        expect(pasted.start).to.equal('2025-07-04');
        expect(pasted.end).to.equal('2025-07-05');
      });

      it('should paste an all-day event as a timed event with the default duration', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('trip')
          .span('2025-07-04', '2025-07-07', { allDay: true })
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          eventCreation: { duration: 60 },
          onEventsChange,
        });
        store.copyEvent('trip');

        store.pasteEvent({ start: createDate('2025-07-20T14:00:00'), allDay: false });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        expect(pasted.allDay).to.equal(false);
        expect(pasted.start).to.equal('2025-07-20T14:00:00');
        expect(pasted.end).to.equal('2025-07-20T15:00:00');
        // The default display timezone follows the timezone of the system, like the source.
        expect(pasted).not.to.have.property('timezone');
      });

      it('should paste an all-day event as a timed event with the default duration in its unit', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('trip')
          .span('2026-10-04', '2026-10-07', { allDay: true })
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'Europe/Paris',
          eventCreation: { duration: 2, durationUnit: 'day' },
          onEventsChange,
        });
        store.copyEvent('trip');

        // Europe/Paris falls back from 03:00 to 02:00 on October 25th, 2026.
        store.pasteEvent({ start: createDate('2026-10-24T07:00:00Z'), allDay: false });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        // The same time of day in Paris, 49 hours later.
        expect(pasted.start).to.equal('2026-10-24T09:00:00');
        expect(pasted.end).to.equal('2026-10-26T09:00:00');
      });

      it('should paste an all-day event as a timed event on its first day of the display timezone when no start is given', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('trip')
          .span('2025-07-04', '2025-07-07', { allDay: true })
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'Asia/Tokyo',
          onEventsChange,
        });
        store.cutEvent('trip');

        store.pasteEvent({ allDay: false });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(Boolean(pasted.allDay)).to.equal(false);
        expect(pasted.timezone).to.equal('Asia/Tokyo');
        expect(pasted.start).to.equal('2025-07-04T00:00:00');
        expect(pasted.end).to.equal('2025-07-04T00:30:00');
      });

      it.each(['cut', 'copy'] as const)(
        'should keep a %s in the clipboard when a timed paste cannot write the timezone',
        (action) => {
          const onEventsChange = vi.fn();
          const event = utcJuly4AllDayBuilder().id('trip').build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [{ ...event, zone: 'UTC' }],
            eventModelStructure: { timezone: { getter: (model) => model.zone } },
            displayTimezone: 'America/New_York',
            onEventsChange,
          });
          if (action === 'cut') {
            store.cutEvent('trip');
          } else {
            store.copyEvent('trip');
          }

          const destination = { start: new Date('2025-07-03T18:00:00Z'), allDay: false };
          expect(store.canPasteEvent(destination)).to.equal(false);
          expect(store.pasteEvent(destination)).to.equal(null);
          expect(onEventsChange).not.toHaveBeenCalled();
          expect(store.state.copiedEvent).to.deep.equal({ id: 'trip', action });

          const retry = { start: new Date('2025-07-03T00:00:00-04:00'), allDay: true };
          expect(store.canPasteEvent(retry)).to.equal(true);
          expect(store.pasteEvent(retry)).not.to.equal(null);
          expect(onEventsChange).toHaveBeenCalledOnce();
          expect(onEventsChange.mock.lastCall![0].at(-1).start).to.equal('2025-07-03');
        },
      );

      it('should only require an allDay setter when changing the event type', () => {
        const onEventsChange = vi.fn();
        const event = utcJuly4AllDayBuilder().id('trip').build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          eventModelStructure: { allDay: { getter: () => true } },
          displayTimezone: 'UTC',
          onEventsChange,
        });
        store.cutEvent('trip');

        const start = new Date('2025-07-03T00:00:00Z');
        expect(store.canPasteEvent({ start, allDay: false })).to.equal(false);
        expect(() => {
          expect(store.pasteEvent({ start, allDay: false })).to.equal(null);
        }).toWarnDev('eventModelStructure.allDay');
        expect(onEventsChange).not.toHaveBeenCalled();

        expect(store.canPasteEvent({ start, allDay: true })).to.equal(true);
        expect(store.pasteEvent({ start, allDay: true })).to.equal('trip');
        expect(onEventsChange.mock.lastCall![0][0].start).to.equal('2025-07-03');
      });

      it('should allow a timed paste when a read-only timezone already matches the display', () => {
        const onEventsChange = vi.fn();
        const event = utcJuly4AllDayBuilder().id('trip').build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          eventModelStructure: { timezone: { getter: () => 'America/New_York' } },
          displayTimezone: 'America/New_York',
          onEventsChange,
        });
        store.cutEvent('trip');

        const destination = { start: new Date('2025-07-03T18:00:00Z'), allDay: false };
        expect(store.canPasteEvent(destination)).to.equal(true);
        expect(store.pasteEvent(destination)).to.equal('trip');
        expect(onEventsChange.mock.lastCall![0][0].start).to.equal('2025-07-03T14:00:00');
      });

      it('should read the pasted time back in the timezone written by the model setter', () => {
        const onEventsChange = vi.fn();
        const event = { ...utcJuly4AllDayBuilder().id('trip').build(), zone: 'UTC' };
        const eventModelStructure: SchedulerEventModelStructure<typeof event> = {
          timezone: {
            getter: (model) => model.zone,
            setter: (model, zone) => ({ ...model, zone }),
          },
        };
        const params = {
          resources: TEST_RESOURCES,
          eventModelStructure,
          displayTimezone: 'America/New_York',
          onEventsChange,
        };
        const store = new storeClass.Value({ ...params, events: [event] });
        store.cutEvent('trip');

        const destination = { start: new Date('2025-07-03T18:00:00Z'), allDay: false };
        expect(store.canPasteEvent(destination)).to.equal(true);
        expect(store.pasteEvent(destination)).to.equal('trip');

        const events = onEventsChange.mock.lastCall![0];
        expect(events[0].zone).to.equal('America/New_York');
        const reopened = new storeClass.Value({ ...params, events });
        const pasted = schedulerEventSelectors.processedEventRequired(reopened.state, 'trip');
        expect(pasted.start.epochMilliseconds).to.equal(destination.start.getTime());
      });

      it('should refuse to paste a cut read-only all-day event as a timed event', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('trip')
          .span('2025-07-04', '2025-07-07', { allDay: true })
          .readOnly()
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.cutEvent('trip');

        expect(() => {
          expect(store.pasteEvent({ allDay: false })).to.equal(null);
        }).toWarnDev([
          `MUI X Scheduler: The event with id="trip" was not pasted.\n${READ_ONLY_EVENT_REASON}`,
        ]);
        expect(onEventsChange.mock.calls.length).to.equal(0);
      });

      it('should make an all-day event timed on its displayed days in the display timezone', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('holiday')
          .withDataTimezone('America/New_York')
          .span('2025-07-04', '2025-07-05', { allDay: true })
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'Asia/Tokyo',
          onEventsChange,
        });

        store.updateEvent({ id: 'holiday', allDay: false });

        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated).not.to.have.property('allDay');
        expect(updated.timezone).to.equal('Asia/Tokyo');
        expect(updated.start).to.equal('2025-07-04T00:00:00');
        expect(updated.end).to.equal('2025-07-05T00:00:00');
      });

      it('should keep no timezone on an all-day event made timed in the default display timezone', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('holiday')
          .span('2025-07-04', '2025-07-05', { allDay: true })
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        store.updateEvent({ id: 'holiday', allDay: false });

        // It follows the timezone of the system, like the other events without a timezone.
        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated).not.to.have.property('timezone');
        expect(updated.start).to.equal('2025-07-04T00:00:00');
        expect(updated.end).to.equal('2025-07-05T00:00:00');
      });

      it('should duplicate an all-day occurrence as dates', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('trip')
          .span('2025-07-04', '2025-07-07', { allDay: true })
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });

        store.duplicateEventOccurrence(
          'trip',
          createDate('2025-07-20T00:00:00'),
          createDate('2025-07-23T00:00:00'),
        );

        const duplicated: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        expect(duplicated.start).to.equal('2025-07-20');
        expect(duplicated.end).to.equal('2025-07-23');
      });
    });

    describe('dev warnings', () => {
      it('should warn in dev when events are updated without onEventsChange nor dataSource', () => {
        const event = EventBuilder.new().build();
        const store = new storeClass.Value({ resources: TEST_RESOURCES, events: [event] });

        expect(() => {
          store.updateEvent({ id: event.id, title: 'updated' });
        }).toWarnDev([
          'MUI X Scheduler: An event update was ignored because no `onEventsChange` handler nor `dataSource` is provided.',
        ]);
      });
    });
  });
});

// `dataSource` is a Premium-only parameter: only the Premium stores attach the lazy-loading
// plugin, so the community store is not expected to honor it.
premiumStoreClasses.forEach((storeClass) => {
  describe(`Event - ${storeClass.name}`, () => {
    describe('Events with an invalid recurrence rule', () => {
      const INVALID_RULE_ERROR =
        'MUI X Scheduler: The recurrence rule of the event "event-1" is not valid, so the event is rendered without its recurrence.';

      function createStore(
        event: SchedulerEvent,
        onEventsChange: (events: SchedulerEvent[]) => void,
      ) {
        const createStoreWithError = () =>
          new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            displayTimezone: 'UTC',
            onEventsChange,
          });

        let store!: ReturnType<typeof createStoreWithError>;
        expect(() => {
          store = createStoreWithError();
        }).toErrorDev(INVALID_RULE_ERROR);
        return store;
      }

      it.each([
        ['an object with an until that is not a date', { freq: 'DAILY', until: 'not-a-date' }],
        [
          'a string with an until that is not an existing date',
          'FREQ=DAILY;UNTIL=20251340T000000Z',
        ],
        ['a string with an until in the month 00', 'FREQ=DAILY;UNTIL=20250010T000000Z'],
      ] as const)('should keep the rule when the event becomes all-day, for %s', (_, rrule) => {
        const onEventsChange = vi.fn();
        const event = {
          ...EventBuilder.new()
            .id('event-1')
            .withDataTimezone('UTC')
            .singleDay('2025-07-04T09:00:00Z')
            .build(),
          rrule,
        };
        const store = createStore(event, onEventsChange);

        store.updateEvent({
          id: 'event-1',
          allDay: true,
          start: new Date('2025-07-04T00:00:00Z'),
          end: new Date('2025-07-05T00:00:00Z'),
        });

        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated.start).to.equal('2025-07-04');
        expect(updated.rrule).to.deep.equal(rrule);
      });

      it.each([
        ['an all-day event', true, {}],
        ['a timed event pasted as all-day', false, { allDay: true }],
      ] as const)('should keep the rule in a pasted copy, for %s', (_, allDay, changes) => {
        const onEventsChange = vi.fn();
        const builder = EventBuilder.new().id('event-1').withDataTimezone('UTC');
        const rrule = { freq: 'DAILY', until: 'not-a-date' } as const;
        const event = {
          ...(allDay
            ? builder.fullDay('2025-07-04')
            : builder.singleDay('2025-07-04T09:00:00Z')
          ).build(),
          rrule,
        };
        const store = createStore(event, onEventsChange);
        store.copyEvent('event-1');

        store.pasteEvent({ start: new Date('2025-07-10T00:00:00Z'), ...changes });

        const events: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
        expect(events).to.have.length(2);
        expect(events[1].rrule).to.deep.equal(rrule);
      });

      it.each([
        [
          'an object with an until that is not an existing date',
          { freq: 'DAILY', until: '2025-02-30' },
        ],
        ['a string with an until that is not an existing date', 'FREQ=DAILY;UNTIL=20251340'],
        ['a string with an until on the day 00', 'FREQ=DAILY;UNTIL=20250100'],
      ] as const)('should keep the rule when the event becomes timed, for %s', (_, rrule) => {
        const onEventsChange = vi.fn();
        const event = {
          ...EventBuilder.new().id('event-1').fullDay('2025-07-04').build(),
          rrule,
        };
        const store = createStore(event, onEventsChange);

        store.updateEvent({
          id: 'event-1',
          allDay: false,
          start: new Date('2025-07-04T09:00:00Z'),
          end: new Date('2025-07-04T10:00:00Z'),
        });

        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated.start).to.match(/T09:00/);
        expect(updated.rrule).to.deep.equal(rrule);
      });
    });

    describe('Method: pasteEvent', () => {
      it('should move the weekday, skipped occurrence and cutoff together across a DST change', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('standup')
          .withDataTimezone('America/New_York')
          .singleDay('2025-02-26T09:00:00')
          .rrule({ freq: 'WEEKLY', byDay: ['WE'], until: '2025-03-12T09:00:00' })
          .exDates(['2025-03-05T09:00:00'])
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'UTC',
          onEventsChange,
        });
        store.cutEvent('standup');

        // 14:00 in New York, before the clocks move forward on March 9.
        store.pasteEvent({ start: new Date('2025-03-06T19:00:00Z') });

        const [moved] = onEventsChange.mock.lastCall![0];
        expect(moved.rrule).to.deep.equal({
          freq: 'WEEKLY',
          byDay: ['TH'],
          until: '2025-03-20T14:00:00',
        });
        expect(moved.exDates).to.deep.equal(['2025-03-13T14:00:00']);
      });

      it('should move the cutoff of a weekly copy without changing the original series', () => {
        const onEventsChange = vi.fn();
        const event: SchedulerEvent = {
          ...EventBuilder.new().id('standup').singleDay('2025-07-07T09:00:00Z').build(),
          rrule: 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20250721T090000Z',
        };
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'UTC',
          onEventsChange,
        });
        const source = schedulerEventSelectors.processedEventRequired(store.state, 'standup');
        const until = source.rrule!.until;
        store.copyEvent('standup');

        const destination = { start: new Date('2025-07-14T09:00:00Z') };
        expect(store.canPasteEvent(destination)).to.equal(true);
        expect(onEventsChange).not.toHaveBeenCalled();
        expect(source.rrule!.until).to.equal(until);

        store.pasteEvent(destination);

        const [original, pasted] = onEventsChange.mock.lastCall![0];
        expect(source.rrule!.until).to.equal(until);
        expect(original.rrule).to.equal(event.rrule);
        expect(pasted.rrule).to.equal('FREQ=WEEKLY;BYDAY=MO;UNTIL=20250728T090000Z');
      });

      it('should shift all weekdays of a filtered daily series with an interval', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('standup')
          .span('2025-07-07', '2025-07-08', { allDay: true })
          .rrule({ freq: 'DAILY', interval: 2, byDay: ['MO', 'WE'], count: 4 })
          .exDates(['2025-07-09'])
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'UTC',
          onEventsChange,
        });
        store.cutEvent('standup');

        const destination = { start: new Date('2025-07-08T00:00:00Z') };
        expect(store.canPasteEvent(destination)).to.equal(true);
        expect(store.pasteEvent(destination)).to.equal('standup');

        const [moved] = onEventsChange.mock.lastCall![0];
        expect(moved.rrule).to.deep.equal({
          freq: 'DAILY',
          interval: 2,
          byDay: ['TU', 'TH'],
          count: 4,
        });
        expect(moved.exDates).to.deep.equal(['2025-07-10']);

        const occurrences = schedulerRecurringEventsPlugin.getOccurrencesForVisibleDays(
          processEvent(moved, 'UTC', schedulerRecurringEventsPlugin)!,
          createDate('2025-07-01T00:00:00', 'UTC').getTime(),
          createDate('2025-08-01T00:00:00', 'UTC').getTime(),
          'UTC',
        );
        expect(occurrences.map((occurrence) => occurrence.key)).to.deep.equal([
          'standup::2025-07-08',
          'standup::2025-07-22',
          'standup::2025-07-24',
        ]);
      });

      it('should keep the last occurrence when pasting later in the day', () => {
        const onEventsChange = vi.fn();
        const event: SchedulerEvent = {
          ...EventBuilder.new().id('standup').singleDay('2025-07-01T09:00:00Z').build(),
          rrule: 'FREQ=DAILY;UNTIL=20250705T090000Z',
        };
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'UTC',
          onEventsChange,
        });
        store.copyEvent('standup');

        store.pasteEvent({ start: new Date('2025-07-01T14:00:00Z') });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        expect(pasted.rrule).to.equal('FREQ=DAILY;UNTIL=20250705T140000Z');
      });

      it('should keep a single occurrence when its start has more precision than UNTIL', () => {
        const onEventsChange = vi.fn();
        const event: SchedulerEvent = {
          ...EventBuilder.new().id('standup').singleDay('2025-07-01T09:00:00.500Z').build(),
          rrule: 'FREQ=DAILY;UNTIL=20250701T100000Z',
        };
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'UTC',
          onEventsChange,
        });
        store.cutEvent('standup');

        store.pasteEvent({ start: new Date('2025-07-08T09:00:00.500Z') });

        const [moved] = onEventsChange.mock.lastCall![0];
        expect(moved.rrule).to.equal('FREQ=DAILY;UNTIL=20250708T090001Z');
      });

      it('should keep the clipboard if rounding UNTIL would move it before the last occurrence', () => {
        const onEventsChange = vi.fn();
        const event: SchedulerEvent = {
          ...EventBuilder.new()
            .id('standup')
            .withDataTimezone('America/New_York')
            .singleDay('2025-07-01T09:00:00Z')
            .build(),
          rrule: 'FREQ=DAILY;UNTIL=20250701T100000Z',
        };
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.cutEvent('standup');

        // Rounding up in New York would cross the clock change from 01:59 EDT to 01:00 EST.
        const destination = { start: new Date('2025-11-02T05:59:59.500Z') };
        expect(store.canPasteEvent(destination)).to.equal(false);
        expect(store.pasteEvent(destination)).to.equal(null);
        expect(onEventsChange).not.toHaveBeenCalled();
        expect(store.state.copiedEvent).to.deep.equal({ id: 'standup', action: 'cut' });
      });

      it('should skip the same occurrence when the months have different lengths', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('review')
          .span('2025-01-13', '2025-01-14', { allDay: true })
          .rrule({ freq: 'MONTHLY', byDay: ['2MO'], count: 3 })
          .exDates(['2025-02-10'])
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'UTC',
          onEventsChange,
        });
        store.copyEvent('review');

        store.pasteEvent({ start: new Date('2025-02-11T00:00:00Z') });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        expect(pasted.rrule).to.deep.equal({ freq: 'MONTHLY', byDay: ['2TU'], count: 3 });
        expect(pasted.exDates).to.deep.equal(['2025-03-11']);
      });

      it('should keep the cut series on the clipboard if two weekdays would collapse into one', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('standup')
          .singleDay('2025-07-07T09:00:00Z')
          .rrule({ freq: 'WEEKLY', byDay: ['MO', 'WE'], count: 4 })
          .exDates(['2025-07-09T09:00:00Z'])
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'UTC',
          onEventsChange,
        });
        store.cutEvent('standup');

        const wednesday = { start: new Date('2025-07-16T09:00:00Z') };
        expect(store.canPasteEvent(wednesday)).to.equal(false);
        expect(store.pasteEvent(wednesday)).to.equal(null);
        expect(onEventsChange).not.toHaveBeenCalled();
        expect(store.state.copiedEvent).to.deep.equal({ id: 'standup', action: 'cut' });

        const tuesday = { start: new Date('2025-07-15T09:00:00Z') };
        expect(store.canPasteEvent(tuesday)).to.equal(true);
        expect(store.pasteEvent(tuesday)).to.equal('standup');

        const [moved] = onEventsChange.mock.lastCall![0];
        expect(moved.rrule.byDay).to.deep.equal(['TU', 'WE']);
        expect(moved.exDates).to.deep.equal(['2025-07-16T09:00:00.000Z']);
      });

      it.each(['rrule', 'exDates'] as const)(
        'should refuse to paste when the model cannot write the new %s',
        (property) => {
          const onEventsChange = vi.fn();
          const event = EventBuilder.new()
            .id('standup')
            .singleDay('2025-07-01T09:00:00Z')
            .rrule({ freq: 'DAILY', until: '2025-07-05T09:00:00Z' })
            .exDates(['2025-07-02T09:00:00Z'])
            .build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            eventModelStructure: {
              [property]: { getter: (model: SchedulerEvent) => model[property] },
            },
            onEventsChange,
          });
          store.copyEvent('standup');

          const destination = { start: new Date('2025-07-08T14:00:00Z') };
          expect(store.canPasteEvent(destination)).to.equal(false);
          expect(store.pasteEvent(destination)).to.equal(null);
          expect(onEventsChange).not.toHaveBeenCalled();
          expect(store.state.copiedEvent).to.deep.equal({ id: 'standup', action: 'copy' });

          // A conversion on the same day writes the rule and exceptions as dates too.
          expect(store.canPasteEvent({ allDay: true })).to.equal(false);
          expect(store.pasteEvent({ allDay: true })).to.equal(null);
          expect(onEventsChange).not.toHaveBeenCalled();
        },
      );

      it('should paste a copy of a timed series as an all-day series with its exceptions as dates', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('standup')
          .withDataTimezone('UTC')
          .singleDay('2025-07-04T09:00:00Z')
          .rrule({ freq: 'DAILY' })
          .exDates(['2025-07-05T09:00:00Z'])
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'UTC',
          onEventsChange,
        });
        store.copyEvent('standup');

        store.pasteEvent({ allDay: true });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        expect(pasted.allDay).to.equal(true);
        expect(pasted.start).to.equal('2025-07-04');
        expect(pasted.end).to.equal('2025-07-05');
        expect(pasted.exDates).to.deep.equal(['2025-07-05']);
        expect(processEvent(pasted, 'UTC', schedulerRecurringEventsPlugin)).not.to.equal(null);
      });

      it('should paste a timed series as an all-day series on the days of its timezone', () => {
        const onEventsChange = vi.fn();
        // Fridays at 20:00 in New York are Saturdays in Tokyo: the series stays on Fridays.
        const event = EventBuilder.new()
          .id('standup')
          .withDataTimezone('America/New_York')
          .singleDay('2025-07-04T20:00:00')
          .rrule({ freq: 'WEEKLY', byDay: ['FR'], until: '2025-07-25T20:00:00' })
          .exDates(['2025-07-11T20:00:00'])
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'Asia/Tokyo',
          onEventsChange,
        });
        store.copyEvent('standup');

        store.pasteEvent({ allDay: true });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        expect(pasted.start).to.equal('2025-07-04');
        expect(pasted.end).to.equal('2025-07-05');
        // The until is written as its day in the event timezone, July 25th.
        expect(pasted.rrule).to.deep.equal({ freq: 'WEEKLY', byDay: ['FR'], until: '2025-07-25' });
        expect(pasted.exDates).to.deep.equal(['2025-07-11']);
      });

      it('should paste an all-day series whose rule has time parts as a timed series without them', () => {
        const onEventsChange = vi.fn();
        // Calendar apps can export BYHOUR on an all-day rule, where RFC 5545 ignores it.
        const event: SchedulerEvent = {
          ...EventBuilder.new()
            .id('holiday')
            .span('2025-07-01', '2025-07-02', { allDay: true })
            .build(),
          rrule: 'FREQ=DAILY;BYHOUR=9;BYMINUTE=30;COUNT=5',
        };
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          onEventsChange,
        });
        store.copyEvent('holiday');

        store.pasteEvent({ allDay: false, start: createDate('2025-07-01T09:00:00') });

        const pasted: SchedulerEvent = onEventsChange.mock.lastCall![0][1];
        expect(pasted.rrule).to.equal('FREQ=DAILY;COUNT=5');
        expect(processEvent(pasted, 'UTC', schedulerRecurringEventsPlugin)).not.to.equal(null);
      });
    });

    describe('Method: updateRecurringEvent', () => {
      ['2025-07-01', '2025-07-03'].forEach((day) => {
        it(`should drop the time parts of the rule of an all-day series dropped on the time grid on ${day}`, () => {
          const onEventsChange = vi.fn();
          const event: SchedulerEvent = {
            ...EventBuilder.new()
              .id('holiday')
              .span('2025-07-01', '2025-07-02', { allDay: true })
              .build(),
            rrule: 'FREQ=DAILY;BYHOUR=9;COUNT=5',
          };
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            onEventsChange,
          });

          store.updateRecurringEvent({
            occurrence: createStoreOccurrence(store, 'holiday', createDate(`${day}T00:00:00`)),
            changes: {
              id: 'holiday',
              allDay: false,
              start: createDate(`${day}T09:00:00`),
              end: createDate(`${day}T09:30:00`),
            },
          });
          store.selectRecurringEventScope('all');

          const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
          // The series keeps its first day, at the time of the drop.
          expect(updated.start).to.equal('2025-07-01T09:00:00');
          expect(processEvent(updated, 'UTC', schedulerRecurringEventsPlugin)).not.to.equal(null);
        });
      });

      it('should rewrite the exception dates when an update makes a series all-day', () => {
        const onEventsChange = vi.fn();
        const event = EventBuilder.new()
          .id('standup')
          .withDataTimezone('UTC')
          .singleDay('2025-07-04T09:00:00Z')
          .rrule({ freq: 'DAILY' })
          .exDates(['2025-07-11T09:00:00Z'])
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'UTC',
          onEventsChange,
        });

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(store, 'standup', createDate('2025-07-04T09:00:00Z')),
          changes: {
            id: 'standup',
            allDay: true,
            start: createDate('2025-07-04T00:00:00', 'UTC'),
            end: createDate('2025-07-05T00:00:00', 'UTC'),
          },
        });
        store.selectRecurringEventScope('all');

        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated.allDay).to.equal(true);
        expect(updated.start).to.equal('2025-07-04');
        expect(updated.end).to.equal('2025-07-05');
        expect(updated.exDates).to.deep.equal(['2025-07-11']);
        expect(processEvent(updated, 'UTC', schedulerRecurringEventsPlugin)).not.to.equal(null);
      });

      it('should make a series all-day on the days of its timezone when no day is given', () => {
        const onEventsChange = vi.fn();
        // Fridays at 20:00 in New York, until July 18th, are Saturdays in Tokyo.
        const event = EventBuilder.new()
          .id('standup')
          .withDataTimezone('America/New_York')
          .singleDay('2025-07-04T20:00:00')
          .rrule({ freq: 'WEEKLY', byDay: ['FR'], until: '2025-07-18T20:00:00' })
          .exDates(['2025-07-11T20:00:00'])
          .build();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'Asia/Tokyo',
          onEventsChange,
        });

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(
            store,
            'standup',
            createDate('2025-07-18T20:00:00', 'America/New_York'),
          ),
          changes: { id: 'standup', allDay: true },
        });
        store.selectRecurringEventScope('all');

        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated.start).to.equal('2025-07-04');
        expect(updated.end).to.equal('2025-07-05');
        // The rule keeps its days: its until is written as its day in the event timezone, July 18th.
        expect(updated.rrule).to.deep.equal({ freq: 'WEEKLY', byDay: ['FR'], until: '2025-07-18' });
        expect(updated.exDates).to.deep.equal(['2025-07-11']);
        expect(processEvent(updated, 'Asia/Tokyo', schedulerRecurringEventsPlugin)).not.to.equal(
          null,
        );
      });

      it.each(['only-this', 'this-and-following', 'all'] as const)(
        'should keep no timezone on an all-day series made timed in the default display timezone with scope %s',
        (scope) => {
          const onEventsChange = vi.fn();
          const event = EventBuilder.new()
            .id('holiday')
            .span('2025-07-01', '2025-07-02', { allDay: true })
            .rrule({ freq: 'DAILY' })
            .build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            onEventsChange,
          });

          store.updateRecurringEvent({
            occurrence: createStoreOccurrence(store, 'holiday', createDate('2025-07-03T00:00:00')),
            changes: {
              id: 'holiday',
              allDay: false,
              start: createDate('2025-07-03T09:00:00'),
              end: createDate('2025-07-03T10:00:00'),
            },
          });
          store.selectRecurringEventScope(scope);

          // The event the change writes: the series itself, or the event split or detached from
          // it on the changed occurrence.
          const updatedEvents: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
          const updated = updatedEvents.find((item) =>
            scope === 'all' ? item.id === 'holiday' : item.id !== 'holiday',
          )!;
          expect(updated).not.to.have.property('timezone');
          expect(updated.start).to.equal(`2025-07-0${scope === 'all' ? 1 : 3}T09:00:00`);
        },
      );

      (['all', 'this-and-following'] as const).forEach((scope) => {
        it(`should make a series all-day on its displayed days when a day is given with scope '${scope}'`, () => {
          const onEventsChange = vi.fn();
          // Fridays at 08:00 in Tokyo are Thursdays in New York; July 18th is July 17th there.
          const event = EventBuilder.new()
            .id('standup')
            .withDataTimezone('Asia/Tokyo')
            .singleDay('2025-07-04T08:00:00')
            .rrule({ freq: 'WEEKLY', byDay: ['FR'] })
            .exDates(['2025-07-18T08:00:00'])
            .build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            displayTimezone: 'America/New_York',
            onEventsChange,
          });

          // The occurrence shown on Thursday, July 10th, dropped on the all-day row of that day.
          store.updateRecurringEvent({
            occurrence: createStoreOccurrence(
              store,
              'standup',
              createDate('2025-07-11T08:00:00', 'Asia/Tokyo'),
            ),
            changes: {
              id: 'standup',
              allDay: true,
              start: createDate('2025-07-10T00:00:00', 'America/New_York'),
              end: createDate('2025-07-11T00:00:00', 'America/New_York'),
            },
          });
          store.selectRecurringEventScope(scope);

          const updatedEvents: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
          const updated = updatedEvents.find((item) =>
            scope === 'all' ? item.id === 'standup' : item.id !== 'standup',
          )!;
          expect(updated.start).to.equal(scope === 'all' ? '2025-07-03' : '2025-07-10');
          expect((updated.rrule as SchedulerEventRecurrenceRule).byDay).to.deep.equal(['TH']);
          expect(updated.exDates).to.deep.equal(['2025-07-17']);
        });

        (
          [
            { freq: 'WEEKLY', byDay: ['FR'], until: '2025-07-25T23:59:59' },
            'FREQ=WEEKLY;BYDAY=FR;UNTIL=20250726T030000Z',
          ] as const
        ).forEach((rrule) => {
          it(`should move the last day of a series made all-day on a given day with scope '${scope}' and the rule ${JSON.stringify(rrule)}`, () => {
            const onEventsChange = vi.fn();
            // Fridays at 23:00 in New York until July 25th are Saturdays in Tokyo, until July 26th.
            const event: SchedulerEvent = {
              ...EventBuilder.new()
                .id('standup')
                .withDataTimezone('America/New_York')
                .singleDay('2025-07-04T23:00:00')
                .build(),
              rrule: rrule as SchedulerEvent['rrule'],
            };
            const store = new storeClass.Value({
              resources: TEST_RESOURCES,
              events: [event],
              displayTimezone: 'Asia/Tokyo',
              onEventsChange,
            });

            // The occurrence shown on Saturday, July 12th, dropped on the all-day row of that day.
            store.updateRecurringEvent({
              occurrence: createStoreOccurrence(
                store,
                'standup',
                createDate('2025-07-11T23:00:00', 'America/New_York'),
              ),
              changes: {
                id: 'standup',
                allDay: true,
                start: createDate('2025-07-12T00:00:00', 'Asia/Tokyo'),
                end: createDate('2025-07-13T00:00:00', 'Asia/Tokyo'),
              },
            });
            store.selectRecurringEventScope(scope);

            const updatedEvents: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
            const updated = updatedEvents.find((item) =>
              scope === 'all' ? item.id === 'standup' : item.id !== 'standup',
            )!;
            const processed = processEvent(updated, 'Asia/Tokyo', schedulerRecurringEventsPlugin)!;
            expect(processed.rrule!.byDay).to.deep.equal(['SA']);
            expect(processed.rrule!.until!.toString()).to.match(/^2025-07-26/);
          });
        });

        it(`should write the until of a timed series made all-day as its date with scope '${scope}'`, () => {
          const onEventsChange = vi.fn();
          const event = EventBuilder.new()
            .id('standup')
            .withDataTimezone('America/New_York')
            .span('2025-07-01T09:00:00', '2025-07-01T09:30:00')
            .rrule({ freq: 'DAILY', until: '2025-07-08T09:00:00' })
            .build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            displayTimezone: 'America/New_York',
            onEventsChange,
          });

          store.updateRecurringEvent({
            occurrence: createStoreOccurrence(
              store,
              'standup',
              createDate('2025-07-03T09:00:00', 'America/New_York'),
            ),
            changes: { id: 'standup', allDay: true },
          });
          store.selectRecurringEventScope(scope);

          const updatedEvents: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
          const updated = updatedEvents.find((item) =>
            scope === 'all' ? item.id === 'standup' : item.id !== 'standup',
          )!;
          expect((updated.rrule as SchedulerEventRecurrenceRule).until).to.equal('2025-07-08');
          expect(
            processEvent(updated, 'America/New_York', schedulerRecurringEventsPlugin),
          ).not.to.equal(null);
        });

        it(`should write the until of a rule given with a timed series made all-day as its date with scope '${scope}'`, () => {
          const onEventsChange = vi.fn();
          // Before 09:00, the last occurrence is the one of July 7th.
          const event = EventBuilder.new()
            .id('standup')
            .withDataTimezone('America/New_York')
            .span('2025-07-01T09:00:00', '2025-07-01T09:30:00')
            .rrule({ freq: 'DAILY', until: '2025-07-08T08:00:00' })
            .build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            displayTimezone: 'America/New_York',
            onEventsChange,
          });
          const rule = schedulerEventSelectors.processedEventRequired(
            store.state,
            'standup',
          ).rrule!;

          // Like the dialog: the rule is edited, its until is the one of the timed series.
          store.updateRecurringEvent({
            occurrence: createStoreOccurrence(
              store,
              'standup',
              createDate('2025-07-03T09:00:00', 'America/New_York'),
            ),
            changes: { id: 'standup', allDay: true, rrule: { ...rule, interval: 2 } },
          });
          store.selectRecurringEventScope(scope);

          const updatedEvents: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
          const updated = updatedEvents.find((item) =>
            scope === 'all' ? item.id === 'standup' : item.id !== 'standup',
          )!;
          const written = updated.rrule as SchedulerEventRecurrenceRule;
          expect(written.interval).to.equal(2);
          expect(written.until).to.equal('2025-07-07');
          expect(
            processEvent(updated, 'America/New_York', schedulerRecurringEventsPlugin),
          ).not.to.equal(null);
        });

        (
          [
            { until: '2025-07-25T23:00:00', expected: '2025-07-26' },
            // Before 23:00, the last Friday is July 18th, July 19th in Tokyo.
            { until: '2025-07-25T22:00:00', expected: '2025-07-24' },
          ] as const
        ).forEach(({ until, expected }) => {
          it(`should write the moved until ${until} of a series made all-day on a given day as a date with scope '${scope}'`, () => {
            const onEventsChange = vi.fn();
            const event = EventBuilder.new()
              .id('standup')
              .withDataTimezone('America/New_York')
              .singleDay('2025-07-04T23:00:00')
              .rrule({ freq: 'WEEKLY', byDay: ['FR'], until })
              .build();
            const store = new storeClass.Value({
              resources: TEST_RESOURCES,
              events: [event],
              displayTimezone: 'Asia/Tokyo',
              onEventsChange,
            });

            // The occurrence shown on Saturday, July 12th, dropped on the all-day row of that day.
            store.updateRecurringEvent({
              occurrence: createStoreOccurrence(
                store,
                'standup',
                createDate('2025-07-11T23:00:00', 'America/New_York'),
              ),
              changes: {
                id: 'standup',
                allDay: true,
                start: createDate('2025-07-12T00:00:00', 'Asia/Tokyo'),
                end: createDate('2025-07-13T00:00:00', 'Asia/Tokyo'),
              },
            });
            store.selectRecurringEventScope(scope);

            const updatedEvents: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
            const updated = updatedEvents.find((item) =>
              scope === 'all' ? item.id === 'standup' : item.id !== 'standup',
            )!;
            expect((updated.rrule as SchedulerEventRecurrenceRule).until).to.equal(expected);
            expect(
              processEvent(updated, 'Asia/Tokyo', schedulerRecurringEventsPlugin),
            ).not.to.equal(null);
          });
        });

        it(`should write the until of an all-day series made timed on a given time as a date-time with scope '${scope}'`, () => {
          const onEventsChange = vi.fn();
          const event = EventBuilder.new()
            .id('holiday')
            .span('2025-07-01', '2025-07-02', { allDay: true })
            .rrule({ freq: 'DAILY', until: '2025-07-08' })
            .build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            displayTimezone: 'Asia/Tokyo',
            onEventsChange,
          });

          store.updateRecurringEvent({
            occurrence: createStoreOccurrence(
              store,
              'holiday',
              createDate('2025-07-03T00:00:00', 'Asia/Tokyo'),
            ),
            changes: {
              id: 'holiday',
              allDay: false,
              start: createDate('2025-07-03T09:00:00', 'Asia/Tokyo'),
              end: createDate('2025-07-03T10:00:00', 'Asia/Tokyo'),
            },
          });
          store.selectRecurringEventScope(scope);

          const updatedEvents: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
          const updated = updatedEvents.find((item) =>
            scope === 'all' ? item.id === 'holiday' : item.id !== 'holiday',
          )!;
          expect((updated.rrule as SchedulerEventRecurrenceRule).until).to.equal(
            '2025-07-08T23:59:59',
          );
          expect(processEvent(updated, 'Asia/Tokyo', schedulerRecurringEventsPlugin)).not.to.equal(
            null,
          );
        });
      });

      it('should keep the last day of an all-day series with a date-time until made timed in another timezone', () => {
        const onEventsChange = vi.fn();
        // Its until, 03:00 UTC on July 9th, is July 8th in New York: the series ends on July 8th.
        const event = EventBuilder.new()
          .id('trip')
          .withDataTimezone('America/New_York')
          .span('2025-07-04', '2025-07-05', { allDay: true })
          .rrule({ freq: 'DAILY', until: '2025-07-09T03:00:00Z' })
          .build();
        const createStore = () =>
          new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            displayTimezone: 'Asia/Tokyo',
            onEventsChange,
          });
        clearWarningsCache();
        let store!: ReturnType<typeof createStore>;
        expect(() => {
          store = createStore();
        }).toWarnDev('of the recurrence rule of an all-day event is not a date.');

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(
            store,
            'trip',
            createDate('2025-07-04T00:00:00', 'Asia/Tokyo'),
          ),
          changes: {
            id: 'trip',
            allDay: false,
            start: createDate('2025-07-04T09:00:00', 'Asia/Tokyo'),
            end: createDate('2025-07-04T10:00:00', 'Asia/Tokyo'),
          },
        });
        store.selectRecurringEventScope('all');

        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated.timezone).to.equal('Asia/Tokyo');
        expect((updated.rrule as SchedulerEventRecurrenceRule).until).to.equal(
          '2025-07-08T23:59:59',
        );
      });

      it('should keep the last day of an all-day RRULE string with a date-time until made timed in another timezone', () => {
        const onEventsChange = vi.fn();
        // 00:00 UTC on July 19th is July 18th in New York: the series ends on Friday, July 18th.
        const event: SchedulerEvent = {
          ...EventBuilder.new()
            .id('review')
            .withDataTimezone('America/New_York')
            .span('2025-07-04', '2025-07-05', { allDay: true })
            .build(),
          rrule: 'FREQ=WEEKLY;BYDAY=FR;UNTIL=20250719T000000Z',
        };
        const createStore = () =>
          new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            displayTimezone: 'America/Los_Angeles',
            onEventsChange,
          });
        clearWarningsCache();
        let store!: ReturnType<typeof createStore>;
        expect(() => {
          store = createStore();
        }).toWarnDev('of the recurrence rule of an all-day event is not a date.');

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(
            store,
            'review',
            createDate('2025-07-11T00:00:00', 'America/Los_Angeles'),
          ),
          changes: {
            id: 'review',
            allDay: false,
            start: createDate('2025-07-11T18:00:00', 'America/Los_Angeles'),
            end: createDate('2025-07-11T19:00:00', 'America/Los_Angeles'),
          },
        });
        store.selectRecurringEventScope('all');

        // The last instant of July 18th in Los Angeles, after its occurrence at 18:00.
        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=FR;UNTIL=20250719T065959Z');
      });

      it("should keep the times of the series when allDay is read-only and the scope is 'all'", () => {
        const onEventsChange = vi.fn();
        const event = {
          ...EventBuilder.new().id('standup').singleDay('2025-07-01T09:00:00Z', 30).build(),
          rrule: 'FREQ=DAILY;UNTIL=20250708T090000Z',
        };
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          eventModelStructure: { allDay: { getter: () => false } },
          onEventsChange,
        });

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(store, 'standup', createDate('2025-07-03T09:00:00Z')),
          changes: { id: 'standup', title: 'Updated', allDay: true },
        });
        store.selectRecurringEventScope('all');

        const updated = onEventsChange.mock.calls[0][0][0];
        expect(updated).to.deep.equal({ ...event, title: 'Updated' });
      });

      it("should keep the RRULE string of a timed series made all-day with scope 'all'", () => {
        const onEventsChange = vi.fn();
        // 13:00 UTC is 09:00 in New York, the time of the series.
        const event: SchedulerEvent = {
          ...EventBuilder.new()
            .id('standup')
            .withDataTimezone('America/New_York')
            .span('2025-07-01T09:00:00', '2025-07-01T09:30:00')
            .build(),
          rrule: 'FREQ=DAILY;UNTIL=20250708T130000Z',
        };
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'America/New_York',
          onEventsChange,
        });

        store.updateRecurringEvent({
          occurrence: createStoreOccurrence(
            store,
            'standup',
            createDate('2025-07-03T09:00:00', 'America/New_York'),
          ),
          changes: { id: 'standup', allDay: true },
        });
        store.selectRecurringEventScope('all');

        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated.rrule).to.equal('FREQ=DAILY;UNTIL=20250708');
      });

      it('should keep the stored BYMONTHDAY when only the count changes from another timezone', () => {
        // The rule is passed through as is: saving it with a new count keeps the 3rd.
        const event = utcJuly4AllDayBuilder()
          .id('report')
          .recurrent('MONTHLY', { byMonthDay: [3] })
          .build();
        const onEventsChange = vi.fn();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [event],
          displayTimezone: 'America/New_York',
          onEventsChange,
        });
        const occurrence = schedulerEventSelectors.processedEventRequired(store.state, 'report');
        expect(occurrence.rrule!.byMonthDay).to.deep.equal([3]);

        store.updateRecurringEvent({
          // The occurrence of August 3rd: the series starts on July 4th, which isn't a 3rd.
          occurrence: createOccurrence(occurrence, new Date('2025-08-03T00:00:00Z')),
          changes: {
            id: 'report',
            rrule: { ...occurrence.rrule!, count: 5 },
          },
        });
        store.selectRecurringEventScope('all');

        const updated = onEventsChange.mock.lastCall![0].find(
          (item: SchedulerEvent) => item.id === 'report',
        );
        expect(updated.rrule).to.deep.equal({
          freq: 'MONTHLY',
          interval: 1,
          byMonthDay: [3],
          count: 5,
        });
      });

      (['all', 'this-and-following'] as const).forEach((scope) => {
        it(`should store the submitted rule as is with scope '${scope}' from another timezone`, () => {
          // The rule is picked in the data timezone (RFC 5545 evaluates it in the DTSTART
          // timezone): the July 20 occurrence of a daily UTC series shows on July 19 in New
          // York, and a monthly rule on the 20th picked from it is stored on the 20th.
          const event = EventBuilder.new()
            .id('report')
            .withDataTimezone('UTC')
            .singleDay('2025-07-04T00:00:00Z', 60)
            .recurrent('DAILY')
            .build();
          const onEventsChange = vi.fn();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            displayTimezone: 'America/New_York',
            onEventsChange,
          });

          store.updateRecurringEvent({
            occurrence: createStoreOccurrence(
              store,
              'report',
              createDate('2025-07-20T00:00:00', 'UTC'),
            ),
            changes: {
              id: 'report',
              rrule: { freq: 'MONTHLY', interval: 1, byMonthDay: [20] },
            },
          });
          store.selectRecurringEventScope(scope);

          const updatedEvents: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
          const updated =
            updatedEvents.find((item) => item.rrule != null && item.id !== 'report') ??
            updatedEvents.find((item) => item.id === 'report')!;
          expect(updated.rrule).to.deep.equal({ freq: 'MONTHLY', interval: 1, byMonthDay: [20] });
        });
      });
    });

    describe('Series with an exception date that cannot be read', () => {
      const INVALID_EXDATE_ERROR =
        'MUI X Scheduler: The exception date "not-a-date" of the event "standup" is not a valid date.';

      function createStore(onEventsChange: (events: SchedulerEvent[]) => void) {
        const createStoreWithError = () =>
          new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [
              EventBuilder.new()
                .id('standup')
                .withDataTimezone('UTC')
                .singleDay('2025-07-01T09:00:00Z')
                .rrule({ freq: 'DAILY' })
                .exDates(['not-a-date', '2025-07-02T09:00:00Z'])
                .build(),
            ],
            displayTimezone: 'UTC',
            onEventsChange,
          });

        let store!: ReturnType<typeof createStoreWithError>;
        expect(() => {
          store = createStoreWithError();
        }).toErrorDev(INVALID_EXDATE_ERROR);
        return store;
      }

      it("should drop the exception date when an occurrence is deleted with scope 'only-this'", () => {
        const onEventsChange = vi.fn();
        const store = createStore(onEventsChange);
        const occurrence = createStoreOccurrence(
          store,
          'standup',
          createDate('2025-07-04T09:00:00Z'),
        );

        store.deleteRecurringEvent({ occurrence });
        store.selectRecurringEventScope('only-this');

        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(
          updated.exDates!.map((exDate) => resolveEventTimestamp(exDate, 'UTC')),
        ).to.deep.equal([Date.UTC(2025, 6, 2, 9), Date.UTC(2025, 6, 4)]);
      });

      it("should drop the exception date when the series becomes all-day with scope 'all'", () => {
        const onEventsChange = vi.fn();
        const store = createStore(onEventsChange);
        const occurrence = createStoreOccurrence(
          store,
          'standup',
          createDate('2025-07-04T09:00:00Z'),
        );

        store.updateRecurringEvent({
          occurrence,
          changes: {
            id: 'standup',
            allDay: true,
            start: createDate('2025-07-04T00:00:00Z'),
            end: createDate('2025-07-05T00:00:00Z'),
          },
        });
        store.selectRecurringEventScope('all');

        const updated: SchedulerEvent = onEventsChange.mock.lastCall![0][0];
        expect(updated.exDates).to.deep.equal(['2025-07-02']);
      });
    });

    describe('Method: deleteRecurringEvent', () => {
      it.each([
        { scope: 'only-this', property: 'exDates' },
        { scope: 'this-and-following', property: 'rrule' },
      ] as const)(
        'should refuse deletion with scope $scope when $property is read-only',
        async ({ scope, property }) => {
          const onEventsChange = vi.fn();
          const onSubmit = vi.fn();
          const event = EventBuilder.new()
            .id('meeting')
            .singleDay('2025-07-01T09:00:00Z', 60)
            .recurrent('DAILY')
            .build();
          const store = new storeClass.Value({
            resources: TEST_RESOURCES,
            events: [event],
            eventModelStructure: {
              [property]: { getter: (item: SchedulerEvent) => item[property] },
            },
            onEventsChange,
          });
          store.deleteRecurringEvent({
            occurrence: createStoreOccurrence(store, 'meeting', createDate('2025-07-02T09:00:00Z')),
            onSubmit,
          });
          store.selectRecurringEventScope(scope);
          await Promise.resolve();

          expect(onSubmit).not.toHaveBeenCalled();
          expect(onEventsChange).not.toHaveBeenCalled();
          expect(store.state.errors.map((error) => error.code)).to.deep.equal([
            'recurrenceNotWritableError',
          ]);
        },
      );

      // December 30th, 2011 does not exist in Pacific/Apia: the two-day occurrence of that date,
      // from a weekly series of Fridays, only shows on December 31st.
      const createApiaStore = (onEventsChange: (events: SchedulerEvent[]) => void) =>
        new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [
            EventBuilder.new()
              .id('trip')
              .span('2011-12-23', '2011-12-25', { allDay: true })
              .rrule({ freq: 'WEEKLY' })
              .build(),
          ],
          displayTimezone: 'Pacific/Apia',
          onEventsChange,
        });

      const deleteSkippedDayOccurrence = (scope: RecurringEventScope) => {
        const onEventsChange = vi.fn();
        const store = createApiaStore(onEventsChange);
        const occurrence = createStoreOccurrence(
          store,
          'trip',
          createDate('2011-12-31T00:00:00', 'Pacific/Apia'),
        );
        expect(occurrence.key).to.equal('trip::2011-12-30');

        store.deleteRecurringEvent({ occurrence });
        store.selectRecurringEventScope(scope);

        return onEventsChange.mock.lastCall![0][0] as SchedulerEvent;
      };

      it("should exclude the occurrence of a date the display timezone skips with scope 'only-this'", () => {
        const updated = deleteSkippedDayOccurrence('only-this');

        expect(updated.exDates).to.deep.equal(['2011-12-30']);
        const keys = schedulerRecurringEventsPlugin
          .getOccurrencesForVisibleDays(
            processEvent(updated, 'Pacific/Apia', schedulerRecurringEventsPlugin)!,
            createDate('2011-12-31T00:00:00', 'Pacific/Apia').getTime(),
            createDate('2011-12-31T00:00:00', 'Pacific/Apia').getTime(),
            'Pacific/Apia',
          )
          .map((occurrence) => occurrence.key);
        expect(keys).to.deep.equal([]);
      });

      it("should end the series before the occurrence of a date the display timezone skips with scope 'this-and-following'", () => {
        const updated = deleteSkippedDayOccurrence('this-and-following');

        expect((updated.rrule as SchedulerEventRecurrenceRule).until).to.equal('2011-12-29');
      });
    });

    describe('Method: updateRecurringEvent on a date the display timezone skips', () => {
      // A daily series of 6 dates from December 28th, 2011: December 30th doesn't exist in
      // Pacific/Apia, where its occurrence starts at the same instant as the one of the 31st.
      const editSkippedDayOccurrence = (scope: RecurringEventScope) => {
        const onEventsChange = vi.fn();
        const store = new storeClass.Value({
          resources: TEST_RESOURCES,
          events: [
            EventBuilder.new()
              .id('trip')
              .span('2011-12-28', '2011-12-29', { allDay: true })
              .rrule({ freq: 'DAILY', count: 6 })
              .build(),
          ],
          displayTimezone: 'Pacific/Apia',
          onEventsChange,
        });
        const occurrence = schedulerRecurringEventsPlugin
          .getOccurrencesForVisibleDays(
            schedulerEventSelectors.processedEventRequired(store.state, 'trip'),
            createDate('2011-12-28T00:00:00', 'Pacific/Apia').getTime(),
            createDate('2012-01-02T00:00:00', 'Pacific/Apia').getTime(),
            'Pacific/Apia',
          )
          .find((item) => item.key === 'trip::2011-12-30')!;

        store.updateRecurringEvent({ occurrence, changes: { id: 'trip', title: 'Renamed' } });
        store.selectRecurringEventScope(scope);

        const events: SchedulerEvent[] = onEventsChange.mock.lastCall![0];
        return {
          series: events.find((item) => item.id === 'trip')!,
          created: events.find((item) => item.id !== 'trip')!,
        };
      };

      it("should split the series on the date the display timezone skips with scope 'this-and-following'", () => {
        const { series, created } = editSkippedDayOccurrence('this-and-following');

        expect((series.rrule as SchedulerEventRecurrenceRule).until).to.equal('2011-12-29');
        expect(created.start).to.equal('2011-12-30');
        expect(created.end).to.equal('2011-12-31');
        // 2 occurrences before the split and 4 after it: the 6 of the series.
        expect((created.rrule as SchedulerEventRecurrenceRule).count).to.equal(4);
      });

      it("should detach the occurrence on the date the display timezone skips with scope 'only-this'", () => {
        const { series, created } = editSkippedDayOccurrence('only-this');

        expect(series.exDates).to.deep.equal(['2011-12-30']);
        expect(created.start).to.equal('2011-12-30');
        expect(created.end).to.equal('2011-12-31');
        expect(created.title).to.equal('Renamed');
      });
    });

    describe('dev warnings', () => {
      it('should not warn about a missing onEventsChange when a dataSource is provided', () => {
        const event = EventBuilder.new().build();
        const dataSource = {
          getEvents: async () => ({ events: [event] }),
          capabilities: {
            editing: {
              persist: async () => {},
            },
          },
        };
        const store = new storeClass.Value({ resources: TEST_RESOURCES, events: [], dataSource });

        expect(() => {
          store.createEvent(EventBuilder.new().toCreationProperties());
        }).not.toWarnDev();
      });
    });
  });
});
