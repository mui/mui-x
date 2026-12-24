import { createStoreOccurrence, premiumStoreClasses, ResourceBuilder } from 'test/utils/scheduler';
import type {
  RecurringEventScope,
  SchedulerEvent,
  SchedulerEventUpdatedProperties,
  SchedulerProcessedEventRecurrenceRule,
} from '@mui/x-scheduler-internals/models';
import { BaseTemporal } from '@mui/x-scheduler-internals/internals';
import { vi, describe, it, expect } from 'vitest';

type TestStore = InstanceType<(typeof premiumStoreClasses)[number]['Value']>;

const RESOURCES = [ResourceBuilder.new().build()];

const SERIES_ID = 'site-meeting';
// A Tuesday at 08:00 UTC.
const SERIES: SchedulerEvent = {
  id: SERIES_ID,
  title: 'Weekly site meeting',
  start: '2027-01-05T08:00:00Z',
  end: '2027-01-05T08:45:00Z',
  resource: RESOURCES[0].id,
};
// The third occurrence.
const OCCURRENCE_START = new Date('2027-01-19T08:00:00Z');

const RULES: { shape: 'string' | 'object'; rrule: NonNullable<SchedulerEvent['rrule']> }[] = [
  { shape: 'string', rrule: 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270903T215959Z' },
  {
    shape: 'object',
    rrule: { freq: 'WEEKLY', byDay: ['TU'], until: '2027-09-03T21:59:59Z' },
  },
];

function updateSeries(
  store: TestStore,
  changes: Omit<SchedulerEventUpdatedProperties, 'id'>,
  scope: RecurringEventScope,
  occurrenceStart = OCCURRENCE_START,
) {
  store.updateRecurringEvent({
    occurrence: createStoreOccurrence(store, SERIES_ID, occurrenceStart),
    changes: { id: SERIES_ID, ...changes },
  });
  store.selectRecurringEventScope(scope);
}

function deleteFromSeries(store: TestStore, scope: RecurringEventScope) {
  store.deleteRecurringEvent({
    occurrence: createStoreOccurrence(store, SERIES_ID, OCCURRENCE_START),
  });
  store.selectRecurringEventScope(scope);
}

const SCOPES: RecurringEventScope[] = ['all', 'this-and-following', 'only-this'];

const NEW_RULE: SchedulerProcessedEventRecurrenceRule = {
  freq: 'WEEKLY',
  byDay: ['TU'],
  count: 10,
};
const NEW_RULE_WITH_UNTIL: SchedulerProcessedEventRecurrenceRule = {
  freq: 'WEEKLY',
  byDay: ['TU'],
  until: BaseTemporal.PlainDate.from('2027-03-02'),
};

// Every edit that writes the rule of a series, and how many events with a rule it leaves.
const OPERATIONS: {
  name: string;
  run: (store: TestStore) => void;
  expectedRuleCount: number;
}[] = [
  ...SCOPES.flatMap((scope) => {
    // "Only this event" detaches a non-recurring event; the other scopes keep or add a series.
    const expectedRuleCount = scope === 'this-and-following' ? 2 : 1;
    return [
      {
        name: `change the title with scope '${scope}'`,
        run: (store: TestStore) => updateSeries(store, { title: 'Renamed' }, scope),
        expectedRuleCount,
      },
      {
        name: `move to another weekday with scope '${scope}'`,
        run: (store: TestStore) =>
          updateSeries(
            store,
            {
              start: new Date('2027-01-20T08:00:00Z'),
              end: new Date('2027-01-20T08:45:00Z'),
            },
            scope,
          ),
        expectedRuleCount,
      },
      {
        name: `make all-day with scope '${scope}'`,
        run: (store: TestStore) => updateSeries(store, { allDay: true }, scope),
        expectedRuleCount,
      },
    ];
  }),
  ...(['this-and-following', 'only-this'] as const).map((scope) => ({
    name: `delete with scope '${scope}'`,
    run: (store: TestStore) => deleteFromSeries(store, scope),
    expectedRuleCount: 1,
  })),
  ...(['all', 'this-and-following'] as const).flatMap((scope) => [
    {
      name: `give a new rule with scope '${scope}'`,
      run: (store: TestStore) => updateSeries(store, { rrule: NEW_RULE }, scope),
      expectedRuleCount: scope === 'all' ? 1 : 2,
    },
    {
      name: `give a new rule with an end date with scope '${scope}'`,
      run: (store: TestStore) => updateSeries(store, { rrule: NEW_RULE_WITH_UNTIL }, scope),
      expectedRuleCount: scope === 'all' ? 1 : 2,
    },
  ]),
  {
    name: 'copy and paste',
    run: (store) => {
      store.copyEvent(SERIES_ID);
      store.pasteEvent({ start: new Date('2027-01-07T08:00:00Z') });
    },
    expectedRuleCount: 2,
  },
];

premiumStoreClasses.forEach((storeClass) => {
  describe(`Shape of the recurrence rule - ${storeClass.name}`, () => {
    const createStore = (events: SchedulerEvent[]) => {
      const onEventsChange = vi.fn();
      const store = new storeClass.Value({
        events,
        resources: RESOURCES,
        onEventsChange,
      }) as TestStore;
      const getEvents = (): SchedulerEvent[] => onEventsChange.mock.lastCall![0];
      return { store, getEvents };
    };

    RULES.forEach(({ shape, rrule }) => {
      describe(`rule given as ${shape === 'string' ? 'a string' : 'an object'}`, () => {
        OPERATIONS.forEach(({ name, run, expectedRuleCount }) => {
          it(`should return every rule as ${shape} after: ${name}`, () => {
            const { store, getEvents } = createStore([{ ...SERIES, rrule }]);

            run(store);

            const rules = getEvents()
              .map((event) => event.rrule)
              .filter((rule) => rule != null);
            expect(rules).to.have.length(expectedRuleCount);
            expect(rules.map((rule) => typeof rule)).to.deep.equal(
              rules.map(() => shape),
              JSON.stringify(rules),
            );
            // No date object in a rule.
            expect(JSON.parse(JSON.stringify(rules))).to.deep.equal(rules);
          });
        });
      });
    });

    describe('written values', () => {
      it('should return the string of a rule that is not rewritten as it was given', () => {
        const givenRule = 'freq=weekly;byday=TU;interval=1';
        const { store, getEvents } = createStore([{ ...SERIES, rrule: givenRule }]);

        updateSeries(store, { title: 'Renamed' }, 'all');

        expect(getEvents()[0].rrule).to.equal(givenRule);
      });

      it('should write the new end date of a rule given as a string', () => {
        const { store, getEvents } = createStore([{ ...SERIES, rrule: RULES[0].rrule }]);

        updateSeries(store, { rrule: NEW_RULE_WITH_UNTIL }, 'all');

        // The whole of March 2nd.
        expect(getEvents()[0].rrule).to.equal('FREQ=WEEKLY;BYDAY=TU;UNTIL=20270302T235959Z');
      });

      it('should write the new end date of a rule given as an object', () => {
        const { store, getEvents } = createStore([{ ...SERIES, rrule: RULES[1].rrule }]);

        updateSeries(store, { rrule: NEW_RULE_WITH_UNTIL }, 'all');

        expect(getEvents()[0].rrule).to.deep.equal({
          freq: 'WEEKLY',
          byDay: ['TU'],
          until: '2027-03-02T23:59:59.999Z',
        });
      });

      it("should write both series of a string rule split with scope 'this-and-following'", () => {
        const { store, getEvents } = createStore([{ ...SERIES, rrule: RULES[0].rrule }]);

        updateSeries(store, { title: 'Renamed' }, 'this-and-following');

        expect(getEvents().map((event) => event.rrule)).to.deep.equal([
          // The day before the edited occurrence.
          'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270118T235959Z',
          'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270903T215959Z',
        ]);
      });
    });

    describe('other written values', () => {
      it('should return the string of a daily rule moved to another day as it was given', () => {
        const givenRule = 'freq=daily;interval=1';
        const { store, getEvents } = createStore([{ ...SERIES, rrule: givenRule }]);

        updateSeries(
          store,
          { start: new Date('2027-01-20T08:00:00Z'), end: new Date('2027-01-20T08:45:00Z') },
          'all',
        );

        expect(getEvents()[0].rrule).to.equal(givenRule);
      });

      it('should return the string of a weekly rule moved by a week as it was given', () => {
        const givenRule = 'freq=weekly;interval=1;byday=TU';
        const { store, getEvents } = createStore([{ ...SERIES, rrule: givenRule }]);

        updateSeries(
          store,
          { start: new Date('2027-01-26T08:00:00Z'), end: new Date('2027-01-26T08:45:00Z') },
          'all',
        );

        expect(getEvents()[0].rrule).to.equal(givenRule);
      });

      it('should write a string given to a series whose rule is an object as an object', () => {
        const { store, getEvents } = createStore([{ ...SERIES, rrule: RULES[1].rrule }]);

        updateSeries(store, { rrule: 'FREQ=WEEKLY;BYDAY=TU;COUNT=3' }, 'all');

        expect(getEvents()[0].rrule).to.deep.equal({ freq: 'WEEKLY', byDay: ['TU'], count: 3 });
      });

      it('should write the new end date of a string rule in the timezone of the event', () => {
        const { store, getEvents } = createStore([
          {
            ...SERIES,
            start: '2027-01-05T08:00:00',
            end: '2027-01-05T08:45:00',
            timezone: 'America/New_York',
            rrule: 'FREQ=WEEKLY;BYDAY=TU',
          },
        ]);

        updateSeries(
          store,
          { rrule: NEW_RULE_WITH_UNTIL },
          'all',
          new Date('2027-01-19T13:00:00Z'),
        );

        // The whole of March 2nd in New York.
        expect(getEvents()[0].rrule).to.equal('FREQ=WEEKLY;BYDAY=TU;UNTIL=20270303T045959Z');
      });

      it("should write both series of an all-day string rule split with scope 'this-and-following'", () => {
        const { store, getEvents } = createStore([
          {
            ...SERIES,
            start: '2027-01-05',
            end: '2027-01-06',
            allDay: true,
            rrule: 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270903',
          },
        ]);

        updateSeries(
          store,
          { title: 'Renamed' },
          'this-and-following',
          new Date('2027-01-19T00:00:00'),
        );

        expect(getEvents().map((event) => event.rrule)).to.deep.equal([
          'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270118',
          'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270903',
        ]);
      });

      it("should write the until of an object rule with offsets as instants when split with scope 'this-and-following'", () => {
        const { store, getEvents } = createStore([
          {
            ...SERIES,
            start: '2025-01-01T09:00:00+01:00',
            end: '2025-01-01T10:00:00+01:00',
            timezone: 'Europe/Paris',
            rrule: { freq: 'DAILY', until: '2025-01-10T09:00:00+01:00' },
          },
        ]);

        updateSeries(
          store,
          { title: 'Renamed' },
          'this-and-following',
          new Date('2025-01-05T08:00:00Z'),
        );

        expect(getEvents().map((event) => event.rrule)).to.deep.equal([
          // The day before the edited occurrence, in Paris.
          { freq: 'DAILY', until: '2025-01-04T22:59:59.999Z' },
          { freq: 'DAILY', until: '2025-01-10T08:00:00.000Z' },
        ]);
      });
    });

    describe('event without a rule', () => {
      it('should create the event with an invalid rule object as it is', () => {
        const { store, getEvents } = createStore([]);
        const rrule = { freq: 'DAILY' as const, interval: 0 };

        store.createEvent({ title: 'Stand-up', start: SERIES.start, end: SERIES.end, rrule });

        expect(getEvents().map((event) => event.rrule)).to.deep.equal([rrule]);
      });

      it('should return the rule of a new event as a string', () => {
        const { store, getEvents } = createStore([]);

        store.createEvent({
          title: 'New',
          resource: RESOURCES[0].id,
          start: new Date('2027-01-05T08:00:00Z'),
          end: new Date('2027-01-05T08:45:00Z'),
          rrule: NEW_RULE_WITH_UNTIL,
        });

        expect(getEvents()[0].rrule).to.equal('FREQ=WEEKLY;BYDAY=TU;UNTIL=20270302T235959Z');
      });

      it('should return the rule added to an event whose rule is null as a string', () => {
        const { store, getEvents } = createStore([
          { ...SERIES, rrule: null } as unknown as SchedulerEvent,
        ]);

        store.updateEvent({ id: SERIES_ID, rrule: NEW_RULE });

        expect(getEvents()[0].rrule).to.equal('FREQ=WEEKLY;BYDAY=TU;COUNT=10');
      });

      it('should return the rule added to an event as a string', () => {
        const { store, getEvents } = createStore([SERIES]);

        store.updateEvent({ id: SERIES_ID, rrule: NEW_RULE });

        expect(getEvents()[0].rrule).to.equal('FREQ=WEEKLY;BYDAY=TU;COUNT=10');
      });
    });
  });
});
