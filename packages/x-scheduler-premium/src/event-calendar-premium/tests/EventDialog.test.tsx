import { toPlainDate } from '@mui/x-scheduler-internals/internals';
import * as React from 'react';
import { isJSDOM } from 'test/utils/skipIf';
import type { AnyEventCalendarStore } from 'test/utils/scheduler';
import {
  addDays,
  createDate,
  createSchedulerRenderer,
  EventBuilder,
  ResourceBuilder,
  SchedulerStoreRunner,
  setSystemTimezone,
  StateWatcher,
  StoreSpy,
  utcJuly4AllDayBuilder,
} from 'test/utils/scheduler';
import { act, fireEvent, screen, waitFor, within } from '@mui/internal-test-utils';
import type {
  SchedulerResource,
  SchedulerEventOccurrence,
  SchedulerEventRecurrenceRule,
  SchedulerOccurrencePlaceholderCreation,
} from '@mui/x-scheduler-internals/models';
import { useStore } from '@base-ui/utils/store';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { schedulerOtherSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import { ExtendableEventCalendarStore } from '@mui/x-scheduler-internals/use-event-calendar';
import { schedulerRecurringEventsPlugin } from '@mui/x-scheduler-internals-premium/internals';
import { processEvent } from '@mui/x-scheduler-internals/process-event';
import { EventCalendarPremiumStore } from '@mui/x-scheduler-internals-premium/use-event-calendar-premium';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { eventCalendarClasses } from '@mui/x-scheduler/event-calendar';
import {
  EventCalendarProvider,
  EventDialogContent,
  EventEditingOptionalRenderersContext,
  SchedulerSlotsProvider,
} from '@mui/x-scheduler/internals';
import {
  EventDialogGeneralTabContent,
  useEventDialogFormField,
} from '@mui/x-scheduler/event-dialog';
import { describe, it, expect, vi } from 'vitest';
import type { Mock, MockInstance } from 'vitest';
import { PREMIUM_EVENT_DIALOG_OPTIONAL_RENDERERS } from '../../internals/eventDialogOptionalRenderers';
import { RecurringScopeDialog } from '../../internals/components/recurring-scope-dialog/RecurringScopeDialog';

/**
 * Wraps EventDialogContent with the premium renderers the production code supplies
 * at runtime. Tests render EventDialogContent in isolation (without
 * EventCalendarPremium), so we provide the renderers manually here.
 */
function TestEventDialogContent(props: React.ComponentProps<typeof EventDialogContent>) {
  return (
    <EventEditingOptionalRenderersContext.Provider value={PREMIUM_EVENT_DIALOG_OPTIONAL_RENDERERS}>
      <EventDialogContent {...props} />
    </EventEditingOptionalRenderersContext.Provider>
  );
}

/**
 * A test store that behaves like a premium store, enabling recurring event features.
 */
class PremiumTestStore extends ExtendableEventCalendarStore<any, any> {
  public constructor(parameters: any) {
    super(parameters, 'EventCalendarPremiumStore', schedulerRecurringEventsPlugin);
  }
}

const workResource = ResourceBuilder.new().title('Work').eventColor('blue').build();
const personalResource = ResourceBuilder.new().title('Personal').eventColor('teal').build();

const DEFAULT_EVENT: SchedulerEvent = EventBuilder.new()
  .title('Running')
  .description('Morning run')
  .singleDay('2025-05-26T07:30:00Z', 45)
  .resource(personalResource)
  .build();

const resources: SchedulerResource[] = [workResource, personalResource];

describe('<EventDialogContent open />', () => {
  const anchor = document.createElement('button');
  document.body.appendChild(anchor);

  const defaultProps = {
    anchor,
    container: document.body,
    occurrence: EventBuilder.new()
      .id(DEFAULT_EVENT.id)
      .title(DEFAULT_EVENT.title)
      .description(DEFAULT_EVENT.description)
      .span(DEFAULT_EVENT.start, DEFAULT_EVENT.end)
      .resource(personalResource)
      .toOccurrence(),
    onClose: () => {},
  };

  const { render } = createSchedulerRenderer();

  // An event opened from a calendar displayed in another timezone.
  function renderCrossTimezoneDialog(
    builder: EventBuilder,
    displayTimezone: string,
    providerProps?: Partial<React.ComponentProps<typeof EventCalendarProvider>>,
  ) {
    const onEventsChange = vi.fn();
    const event = builder.withDisplayTimezone(displayTimezone).build();
    const { user, setProps } = render(
      <EventCalendarProvider
        events={[event]}
        resources={resources}
        storeClass={PremiumTestStore}
        displayTimezone={displayTimezone}
        onEventsChange={onEventsChange}
        {...providerProps}
      >
        <TestEventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
      </EventCalendarProvider>,
    );
    return { user, setProps, event, onEventsChange };
  }

  // A New York event at 07:30, opened from Tokyo where it shows at 20:30.
  const runningInNewYorkBuilder = () =>
    EventBuilder.new()
      .title('Running')
      .withDataTimezone('America/New_York')
      .span('2025-05-26T07:30:00', '2025-05-26T08:15:00');

  // A UTC event on Friday July 4 at 00:00, opened from New York where it shows on Thursday 20:00.
  const lateCallBuilder = () =>
    EventBuilder.new()
      .title('Late call')
      .withDataTimezone('UTC')
      .span('2025-07-04T00:00:00', '2025-07-04T01:00:00');

  // A creation draft on Friday July 4 00:00 UTC, opened from New York (Thursday 20:00); the
  // event is created in the default timezone, UTC in the tests.
  function renderNewYorkCreationDialog() {
    const displayTimezone = 'America/New_York';
    const start = createDate('2025-07-04T00:00:00Z');
    const end = createDate('2025-07-04T01:00:00Z');
    const placeholder: SchedulerOccurrencePlaceholderCreation = {
      type: 'creation',
      surfaceType: 'time-grid' as const,
      start: start.getTime(),
      end: end.getTime(),
      lockSurfaceType: false,
      resourceId: null,
    };
    const creationOccurrence = EventBuilder.new()
      .id('placeholder-id')
      .withDisplayTimezone(displayTimezone)
      .span(start.toISOString(), end.toISOString())
      .title('')
      .toOccurrence();
    let createEventSpy: MockInstance | undefined;

    const { user } = render(
      <EventCalendarProvider
        events={[]}
        resources={resources}
        onEventsChange={() => {}}
        displayTimezone={displayTimezone}
        storeClass={PremiumTestStore}
      >
        <SchedulerStoreRunner<AnyEventCalendarStore>
          context={SchedulerStoreContext}
          onMount={(store) => store.setOccurrencePlaceholder(placeholder)}
        />
        <StoreSpy
          Context={SchedulerStoreContext}
          method="createEvent"
          onSpyReady={(sp) => {
            createEventSpy = sp;
          }}
        />
        <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />
      </EventCalendarProvider>,
    );
    return { user, lastCreatedEvent: () => createEventSpy!.mock.lastCall![0] };
  }

  it('should return to the General tab when the submit fails from the Recurrence tab', async () => {
    const onEventsChange = vi.fn();
    const noResourceEvent = EventBuilder.new()
      .title('Running')
      .singleDay('2025-05-26T07:30:00Z', 45)
      .build();
    const noResourceOccurrence = EventBuilder.new()
      .id(noResourceEvent.id)
      .title(noResourceEvent.title)
      .span(noResourceEvent.start, noResourceEvent.end)
      .toOccurrence();

    const { user } = render(
      <EventCalendarProvider
        events={[noResourceEvent]}
        onEventsChange={onEventsChange}
        resources={resources}
        shouldEventRequireResource
        storeClass={PremiumTestStore}
      >
        <TestEventDialogContent open {...defaultProps} occurrence={noResourceOccurrence} />
      </EventCalendarProvider>,
    );

    const generalPanel = screen.getByRole('tabpanel', { name: /general/i });
    await user.click(screen.getByRole('tab', { name: /recurrence/i }));
    expect(generalPanel).to.have.attribute('hidden');

    await user.click(screen.getByRole('button', { name: /save/i }));

    expect(onEventsChange.mock.calls.length).to.equal(0);
    // The failing field lives in the General tab, so the dialog switches back to it.
    expect(generalPanel).not.to.have.attribute('hidden');
    expect(screen.getByText(/a resource is required/i)).not.to.equal(null);
    expect(document.activeElement).to.equal(screen.getByRole('combobox', { name: /resource/i }));
  });

  it('should return to the General tab when only a custom validator fails', async () => {
    const onEventsChange = vi.fn();
    function FailingSection() {
      const client = useEventDialogFormField('client', {
        defaultValue: '',
        validate: () => 'Nope',
      });
      return client.error ? <p role="alert">{client.error}</p> : null;
    }

    const { user } = render(
      <EventCalendarProvider
        events={[DEFAULT_EVENT]}
        onEventsChange={onEventsChange}
        resources={resources}
        storeClass={PremiumTestStore}
      >
        <SchedulerSlotsProvider
          slots={{ eventDialogGeneralTab: FailingSection }}
          slotProps={undefined}
        >
          <TestEventDialogContent open {...defaultProps} />
        </SchedulerSlotsProvider>
      </EventCalendarProvider>,
    );

    const generalPanel = screen.getByRole('tabpanel', { name: /general/i });
    await user.click(screen.getByRole('tab', { name: /recurrence/i }));
    expect(generalPanel).to.have.attribute('hidden');

    await user.click(screen.getByRole('button', { name: /save/i }));

    expect(onEventsChange.mock.calls.length).to.equal(0);
    expect(generalPanel).not.to.have.attribute('hidden');
    expect(screen.getByRole('alert')).to.have.text('Nope');
  });

  it('should return to the General tab when a validator throws', async () => {
    const onEventsChange = vi.fn();
    function ThrowingSection() {
      useEventDialogFormField('client', {
        defaultValue: '',
        validate: () => {
          throw new Error('validator exploded');
        },
      });
      return null;
    }

    const { user } = render(
      <EventCalendarProvider
        events={[DEFAULT_EVENT]}
        onEventsChange={onEventsChange}
        resources={resources}
        storeClass={PremiumTestStore}
      >
        <SchedulerSlotsProvider
          slots={{ eventDialogGeneralTab: ThrowingSection }}
          slotProps={undefined}
        >
          <TestEventDialogContent open {...defaultProps} />
        </SchedulerSlotsProvider>
      </EventCalendarProvider>,
    );

    const generalPanel = screen.getByRole('tabpanel', { name: /general/i });
    await user.click(screen.getByRole('tab', { name: /recurrence/i }));

    await expect(() => user.click(screen.getByRole('button', { name: /save/i }))).toWarnDev([
      'MUI X Scheduler: A form field validator threw or rejected during the submit.',
    ]);

    expect(onEventsChange.mock.calls.length).to.equal(0);
    expect(generalPanel).not.to.have.attribute('hidden');
  });

  it('should return to the General tab when the native validation blocks the submit', async () => {
    const onEventsChange = vi.fn();
    function EndDateClearer() {
      const endDate = useEventDialogFormField('endDate');
      return (
        <React.Fragment>
          <EventDialogGeneralTabContent />
          <button type="button" onClick={() => endDate.setValue('')}>
            Clear end date
          </button>
        </React.Fragment>
      );
    }

    const { user } = render(
      <EventCalendarProvider
        events={[DEFAULT_EVENT]}
        onEventsChange={onEventsChange}
        resources={resources}
        storeClass={PremiumTestStore}
      >
        <SchedulerSlotsProvider
          slots={{ eventDialogGeneralTab: EndDateClearer }}
          slotProps={undefined}
        >
          <TestEventDialogContent open {...defaultProps} />
        </SchedulerSlotsProvider>
      </EventCalendarProvider>,
    );

    const generalPanel = screen.getByRole('tabpanel', { name: /general/i });
    await user.click(screen.getByRole('button', { name: 'Clear end date' }));
    await user.click(screen.getByRole('tab', { name: /recurrence/i }));
    expect(generalPanel).to.have.attribute('hidden');

    await user.click(screen.getByRole('button', { name: /save/i }));

    // The browser refuses the submit over the hidden invalid control; the form
    // must at least bring the failing field back into view.
    expect(onEventsChange.mock.calls.length).to.equal(0);
    expect(generalPanel).not.to.have.attribute('hidden');
  });

  it('should render the event data in the form fields', async () => {
    const { user } = render(
      <EventCalendarProvider
        events={[DEFAULT_EVENT]}
        resources={resources}
        storeClass={PremiumTestStore}
      >
        <TestEventDialogContent open {...defaultProps} />
      </EventCalendarProvider>,
    );
    expect(screen.getByDisplayValue(DEFAULT_EVENT.title)).not.to.equal(null);
    expect(screen.getByDisplayValue(DEFAULT_EVENT.description ?? '')).not.to.equal(null);
    expect(screen.getByLabelText(/start date/i)).to.have.value('2025-05-26');
    expect(screen.getByLabelText(/end date/i)).to.have.value('2025-05-26');
    expect(screen.getByLabelText(/start time/i)).to.have.value('07:30');
    expect(screen.getByLabelText(/end time/i)).to.have.value('08:15');
    expect((screen.getByRole('switch', { name: /all day/i }) as HTMLInputElement).checked).to.equal(
      false,
    );
    expect(screen.getByRole('combobox', { name: /resource/i }).textContent).to.match(/personal/i);
    expect(screen.getByRole('group', { name: /date & time/i })).to.not.equal(null);
    expect(screen.getByRole('group', { name: /resource & color/i })).to.not.equal(null);
    // Verify recurrence tab is clickable (recurrence value tested in other tests)
    await user.click(screen.getByRole('tab', { name: /recurrence/i }));
    expect(screen.getByRole('combobox', { name: /recurrence/i })).to.not.equal(null);
  });

  describe('retargeting the dialog to another occurrence', () => {
    const weeklyEventBuilder = EventBuilder.new()
      .title('Weekly sync')
      .singleDay('2025-05-26T09:00:00Z', 30)
      .recurrent('WEEKLY');

    const firstOccurrence = weeklyEventBuilder.toOccurrence();
    const secondOccurrence = weeklyEventBuilder.toOccurrence('2025-06-02T09:00:00Z');

    function Wrapper(props: { occurrence: SchedulerEventOccurrence }) {
      return (
        <EventCalendarProvider
          events={[weeklyEventBuilder.build()]}
          resources={resources}
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent open {...defaultProps} occurrence={props.occurrence} />
        </EventCalendarProvider>
      );
    }

    // In a real browser, the remount moves the focus to the new title input through a
    // natively dispatched focus event that lands outside `act()` and trips fail-on-console.
    it.skipIf(!isJSDOM)(
      'should re-seed the form when the dialog is retargeted to another occurrence of the same event',
      async () => {
        const { user, setProps } = render(<Wrapper occurrence={firstOccurrence} />);

        await user.type(screen.getByLabelText(/event title/i), ' edited');

        setProps({ occurrence: secondOccurrence });

        // Both occurrences share the event id, so the remount is keyed by the
        // occurrence key: the form is re-seeded and the previous draft discarded.
        expect(screen.getByLabelText(/event title/i)).to.have.value('Weekly sync');
        expect(screen.getByLabelText(/start date/i)).to.have.value('2025-06-02');
      },
    );

    it.skipIf(isJSDOM)(
      'should move focus to the title input of the remounted form when the dialog is retargeted',
      async () => {
        const { setProps } = render(<Wrapper occurrence={firstOccurrence} />);

        const firstInput = screen.getByLabelText(/event title/i);
        await waitFor(() => expect(document.activeElement).to.equal(firstInput));

        await act(async () => {
          setProps({ occurrence: secondOccurrence });
        });

        // The remount must not strand focus on the detached input: the new
        // title input takes it over so keyboard users keep their place.
        await waitFor(() => {
          const input = screen.getByLabelText(/event title/i);
          expect(input).to.have.value('Weekly sync');
          expect(document.activeElement).to.equal(input);
        });
      },
    );
  });

  it('should call "onEventsChange" with updated values on submit', async () => {
    const onEventsChange = vi.fn();
    const { user } = render(
      <EventCalendarProvider
        events={[DEFAULT_EVENT]}
        onEventsChange={onEventsChange}
        resources={resources}
        storeClass={PremiumTestStore}
      >
        <TestEventDialogContent open {...defaultProps} />
      </EventCalendarProvider>,
    );
    await user.type(screen.getByLabelText(/event title/i), ' test');
    await user.click(screen.getByRole('switch', { name: /all day/i }));
    await user.click(screen.getByRole('tab', { name: /recurrence/i }));
    await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
    await user.click(await screen.findByRole('option', { name: /repeats daily/i }));
    await user.click(screen.getByRole('tab', { name: /general/i }));
    await user.click(screen.getByRole('combobox', { name: /resource/i }));
    await user.click(await screen.findByRole('option', { name: /work/i }));
    await user.click(screen.getByRole('button', { name: /pink/i }));
    await user.click(screen.getByRole('button', { name: /save/i }));

    expect(onEventsChange.mock.calls.length).to.equal(1);
    const updated = onEventsChange.mock.calls[0][0][0];

    const expectedUpdatedEvent = {
      id: DEFAULT_EVENT.id,
      title: 'Running test',
      description: DEFAULT_EVENT.description,
      // An all-day event is a span of dates with an exclusive end.
      start: '2025-05-26',
      end: '2025-05-27',
      allDay: true,
      rrule: 'FREQ=DAILY',
      // DEFAULT_EVENT's resource is a plain string (single-resource mode), so picking Work
      // replaces the selection and is written back as a plain id, not an array.
      resource: workResource.id,
      color: 'pink',
    };

    expect(updated).to.deep.equal(expectedUpdatedEvent);
  }, 10_000);

  it('should keep an invalid recurrence rule when another field is saved', async () => {
    const onEventsChange = vi.fn();
    const eventWithInvalidRule = { ...DEFAULT_EVENT, rrule: 'FREQ=HOURLY' };
    let user!: ReturnType<typeof render>['user'];
    expect(() => {
      ({ user } = render(
        <EventCalendarProvider
          events={[eventWithInvalidRule]}
          onEventsChange={onEventsChange}
          resources={resources}
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      ));
    }).toErrorDev(
      `MUI X Scheduler: The recurrence rule of the event "${DEFAULT_EVENT.id}" is not valid, so the event is rendered without its recurrence.`,
    );

    await user.type(screen.getByLabelText(/event title/i), ' test');
    await user.click(screen.getByRole('button', { name: /save/i }));

    const updated = onEventsChange.mock.calls[0][0][0];
    expect(updated.title).to.equal('Running test');
    expect(updated.rrule).to.equal('FREQ=HOURLY');
  });

  it('should build the recurrence preset of an all-day event on its displayed day', async () => {
    // An all-day Monday stored with a New York timezone, displayed in Paris: its day is the same
    // everywhere.
    const builder = EventBuilder.new()
      .title('Holiday')
      .withDataTimezone('America/New_York')
      .span('2025-07-07', '2025-07-08', { allDay: true });
    const { user, onEventsChange } = renderCrossTimezoneDialog(builder, 'Europe/Paris');

    await user.click(screen.getByRole('tab', { name: /recurrence/i }));
    await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
    await user.click(await screen.findByRole('option', { name: /repeats weekly/i }));
    await user.click(screen.getByRole('button', { name: /save/i }));

    const updated = onEventsChange.mock.calls[0][0][0];
    expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=MO');
  });

  it('should build the recurrence preset of an all-day event made timed in the display timezone', async () => {
    // An all-day Friday stored with a New York timezone, made timed from Tokyo: it moves to Tokyo,
    // where 09:00 on Friday is still Thursday in New York.
    const builder = EventBuilder.new()
      .title('Holiday')
      .withDataTimezone('America/New_York')
      .span('2025-07-04', '2025-07-05', { allDay: true });
    const { user, onEventsChange } = renderCrossTimezoneDialog(builder, 'Asia/Tokyo');

    await user.click(screen.getByRole('switch', { name: /all day/i }));
    const startTimeInput = screen.getByLabelText(/start time/i);
    await user.clear(startTimeInput);
    await user.type(startTimeInput, '09:00');
    const endTimeInput = screen.getByLabelText(/end time/i);
    await user.clear(endTimeInput);
    await user.type(endTimeInput, '10:00');
    await user.click(screen.getByRole('tab', { name: /recurrence/i }));
    await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
    await user.click(await screen.findByRole('option', { name: /repeats weekly/i }));
    await user.click(screen.getByRole('button', { name: /save/i }));

    const updated = onEventsChange.mock.calls[0][0][0];
    expect(updated.timezone).to.equal('Asia/Tokyo');
    expect(updated.start).to.equal('2025-07-04T09:00:00');
    expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=FR');
  });

  it('should clear the color when clicking the active color toggle', async () => {
    const onEventsChange = vi.fn();
    const { user } = render(
      <EventCalendarProvider
        events={[DEFAULT_EVENT]}
        onEventsChange={onEventsChange}
        resources={resources}
        storeClass={PremiumTestStore}
      >
        <TestEventDialogContent open {...defaultProps} />
      </EventCalendarProvider>,
    );
    const pinkToggle = screen.getByRole('button', { name: /pink/i });
    await user.click(pinkToggle);
    expect(pinkToggle).to.have.attribute('aria-pressed', 'true');
    await user.click(pinkToggle);
    expect(pinkToggle).to.have.attribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: /save/i }));

    expect(onEventsChange.mock.calls.length).to.equal(1);
    expect(onEventsChange.mock.calls[0][0][0].color).to.not.equal('pink');
  });

  describe('range validation', () => {
    function renderDialog() {
      const onEventsChange = vi.fn();
      const { user } = render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          onEventsChange={onEventsChange}
          resources={resources}
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      return { user, onEventsChange };
    }

    it('should not show error on the End date field if end date is equal to start date', async () => {
      const { user, onEventsChange } = renderDialog();
      await user.clear(screen.getByLabelText(/start date/i));
      await user.type(screen.getByLabelText(/start date/i), '2025-05-27');
      await user.clear(screen.getByLabelText(/end date/i));
      await user.type(screen.getByLabelText(/end date/i), '2025-05-27');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(screen.queryDescriptionOf(screen.getByLabelText(/end date/i))).to.equal(null);
      expect(onEventsChange.mock.calls.length).to.equal(1);
    });

    it('should show error on the End time field and block submit if end time is before start time on the same day', async () => {
      const { user, onEventsChange } = renderDialog();
      await user.clear(screen.getByLabelText(/start time/i));
      await user.type(screen.getByLabelText(/start time/i), '10:00');
      await user.clear(screen.getByLabelText(/end time/i));
      await user.type(screen.getByLabelText(/end time/i), '09:00');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getDescriptionOf(screen.getByLabelText(/end time/i)).textContent).to.match(
        /end time.*after.*start time/i,
      );
    });

    it('should validate an untouched start on its stored instant in a repeated DST hour', async () => {
      // 06:30Z is the second 01:30 of November 2 in New York; the form re-reads "01:30" as the
      // first one, an hour earlier. Ending at 01:45 must be rejected against the stored start.
      const builder = EventBuilder.new()
        .id('fall-back')
        .title('Fall back')
        .withDataTimezone('UTC')
        .withDisplayTimezone('America/New_York')
        .span('2025-11-02T06:30:00Z', '2025-11-02T07:30:00Z');
      const onEventsChange = vi.fn();
      const { user } = render(
        <EventCalendarProvider
          events={[builder.build()]}
          onEventsChange={onEventsChange}
          resources={resources}
          storeClass={PremiumTestStore}
          displayTimezone="America/New_York"
        >
          <TestEventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
        </EventCalendarProvider>,
      );
      expect(screen.getByLabelText(/start time/i)).to.have.value('01:30');
      await user.clear(screen.getByLabelText(/end time/i));
      await user.type(screen.getByLabelText(/end time/i), '01:45');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getDescriptionOf(screen.getByLabelText(/end time/i)).textContent).to.match(
        /end time.*after.*start time/i,
      );
    });

    it('should show error on the End time field and block submit if end time is equal to start time on the same day', async () => {
      const { user, onEventsChange } = renderDialog();
      await user.clear(screen.getByLabelText(/start time/i));
      await user.type(screen.getByLabelText(/start time/i), '10:00');
      await user.clear(screen.getByLabelText(/end time/i));
      await user.type(screen.getByLabelText(/end time/i), '10:00');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getDescriptionOf(screen.getByLabelText(/end time/i)).textContent).to.match(
        /end time.*after.*start time/i,
      );
    });
  });

  it('should delete a non-recurring event directly without opening the scope dialog', async () => {
    // `TestEventDialogContent` doesn't mount `DeleteConfirmationDialog` (that only happens through
    // `EventDialogProvider`), so the confirmation is opted out of here to keep testing this
    // component's own direct wiring to the store.
    const onEventsChange = vi.fn();
    const { user } = render(
      <EventCalendarProvider
        events={[DEFAULT_EVENT]}
        resources={resources}
        storeClass={PremiumTestStore}
        onEventsChange={onEventsChange}
        eventDeletion={{ confirmation: false }}
      >
        <TestEventDialogContent open {...defaultProps} />
        <RecurringScopeDialog />
      </EventCalendarProvider>,
    );

    await user.click(screen.getByRole('button', { name: /delete event/i }));

    expect(onEventsChange.mock.calls.length).to.equal(1);
    expect(onEventsChange.mock.calls[0][0]).to.deep.equal([]);
    expect(screen.queryByText(/Apply this change to:/i)).to.equal(null);
  });

  describe('read-only events', () => {
    it('should render ReadonlyContent', () => {
      const readOnlyEvent = { ...DEFAULT_EVENT, readOnly: true };

      const readOnlyOccurrence = EventBuilder.new()
        .id(readOnlyEvent.id)
        .title(readOnlyEvent.title)
        .description(readOnlyEvent.description)
        .span(readOnlyEvent.start, readOnlyEvent.end)
        .readOnly(true)
        .toOccurrence();

      render(
        <EventCalendarProvider
          events={[readOnlyEvent]}
          resources={resources}
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent open {...defaultProps} occurrence={readOnlyOccurrence} />
        </EventCalendarProvider>,
      );

      const dialogs = screen.getAllByRole('dialog');
      const dialog = within(dialogs[dialogs.length - 1]);

      // Should display title as text, not in an input
      expect(dialog.getByText(DEFAULT_EVENT.title)).not.to.equal(null);
      expect(dialog.queryByLabelText(/event title/i)).to.equal(null);

      // Should display description as text, not in an input
      expect(dialog.getByText(DEFAULT_EVENT.description ?? '')).not.to.equal(null);
      expect(dialog.queryByLabelText(/description/i)).to.equal(null);

      // Should not have date/time inputs
      expect(dialog.queryByLabelText(/start date/i)).to.equal(null);
      expect(dialog.queryByLabelText(/end date/i)).to.equal(null);
      expect(dialog.queryByLabelText(/start time/i)).to.equal(null);
      expect(dialog.queryByLabelText(/end time/i)).to.equal(null);

      // Should not have all-day checkbox
      expect(dialog.queryByRole('switch', { name: /all day/i })).to.equal(null);

      // Should not have resource/recurrence comboboxes
      expect(dialog.queryByRole('combobox', { name: /resource/i })).to.equal(null);
      expect(dialog.queryByRole('combobox', { name: /recurrence/i })).to.equal(null);
    });

    it('should display recurrence label for recurring events', () => {
      const recurringEventBuilder = EventBuilder.new()
        .title('Daily Standup')
        .singleDay('2025-05-26T09:00:00Z', 30)
        .recurrent('DAILY')
        .readOnly(true);

      const recurringOccurrence = recurringEventBuilder.toOccurrence();

      render(
        <EventCalendarProvider
          events={[recurringEventBuilder.build()]}
          resources={resources}
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent open {...defaultProps} occurrence={recurringOccurrence} />
        </EventCalendarProvider>,
      );

      const dialogs = screen.getAllByRole('dialog');
      const dialog = within(dialogs[dialogs.length - 1]);

      expect(dialog.getByText(/repeats daily/i)).not.to.equal(null);
    });

    it("should name the event's timezone next to the recurrence label when it is not the display one", () => {
      // A UTC series displayed in New York: the label describes the rule in UTC.
      const recurringEventBuilder = EventBuilder.new()
        .title('Standup')
        .withDataTimezone('UTC')
        .singleDay('2025-07-04T09:00:00Z', 30)
        .recurrent('WEEKLY')
        .readOnly(true)
        .withDisplayTimezone('America/New_York');

      render(
        <EventCalendarProvider
          events={[recurringEventBuilder.build()]}
          resources={resources}
          storeClass={PremiumTestStore}
          displayTimezone="America/New_York"
        >
          <TestEventDialogContent
            open
            {...defaultProps}
            occurrence={recurringEventBuilder.toOccurrence()}
          />
        </EventCalendarProvider>,
      );

      const dialogs = screen.getAllByRole('dialog');
      const dialog = within(dialogs[dialogs.length - 1]);

      expect(dialog.getByText(/repeats weekly on friday/i).textContent).to.equal(
        'Repeats weekly on Friday (UTC)',
      );
    });

    it('should describe the rule of an all-day series on its displayed days without a timezone', () => {
      // An all-day series is the same dates everywhere: its rule has no timezone to name.
      const recurringEventBuilder = utcJuly4AllDayBuilder()
        .title('Holiday')
        .recurrent('WEEKLY')
        .readOnly(true)
        .withDisplayTimezone('Asia/Tokyo');

      render(
        <EventCalendarProvider
          events={[recurringEventBuilder.build()]}
          resources={resources}
          storeClass={PremiumTestStore}
          displayTimezone="Asia/Tokyo"
        >
          <TestEventDialogContent
            open
            {...defaultProps}
            occurrence={recurringEventBuilder.toOccurrence()}
          />
        </EventCalendarProvider>,
      );

      const dialogs = screen.getAllByRole('dialog');
      const dialog = within(dialogs[dialogs.length - 1]);

      expect(dialog.getByText(/repeats weekly/i).textContent).to.equal('Repeats weekly on Friday');
    });

    it('should not display recurrence label for non-recurring events', () => {
      const readOnlyEvent = { ...DEFAULT_EVENT, readOnly: true };

      const readOnlyOccurrence = EventBuilder.new()
        .id(readOnlyEvent.id)
        .title(readOnlyEvent.title)
        .description(readOnlyEvent.description)
        .span(readOnlyEvent.start, readOnlyEvent.end)
        .readOnly(true)
        .toOccurrence();

      render(
        <EventCalendarProvider
          events={[readOnlyEvent]}
          resources={resources}
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent open {...defaultProps} occurrence={readOnlyOccurrence} />
        </EventCalendarProvider>,
      );

      const dialogs = screen.getAllByRole('dialog');
      const dialog = within(dialogs[dialogs.length - 1]);

      expect(dialog.queryByText(/repeats daily/i)).to.equal(null);
      expect(dialog.queryByText(/repeats weekly/i)).to.equal(null);
      expect(dialog.queryByText(/repeats monthly/i)).to.equal(null);
      expect(dialog.queryByText(/repeats annually/i)).to.equal(null);
      expect(dialog.queryByText(/custom repeat/i)).to.equal(null);
      expect(dialog.queryByText(/don.?t repeat/i)).to.equal(null);
    });

    it('should render ReadonlyContent if EventCalendar is read-only', () => {
      const readOnlyOccurrence = EventBuilder.new()
        .id(DEFAULT_EVENT.id)
        .title(DEFAULT_EVENT.title)
        .description(DEFAULT_EVENT.description)
        .span(DEFAULT_EVENT.start, DEFAULT_EVENT.end)
        .readOnly(true)
        .toOccurrence();

      render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          readOnly
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent open {...defaultProps} occurrence={readOnlyOccurrence} />
        </EventCalendarProvider>,
      );

      const dialogs = screen.getAllByRole('dialog');
      const dialog = within(dialogs[dialogs.length - 1]);

      // Should display title as text, not in an input
      expect(dialog.getByText(DEFAULT_EVENT.title)).not.to.equal(null);
      expect(dialog.queryByLabelText(/event title/i)).to.equal(null);

      // Should display description as text, not in an input
      expect(dialog.getByText(DEFAULT_EVENT.description ?? '')).not.to.equal(null);
      expect(dialog.queryByLabelText(/description/i)).to.equal(null);

      // Should not have date/time inputs
      expect(dialog.queryByLabelText(/start date/i)).to.equal(null);
      expect(dialog.queryByLabelText(/end date/i)).to.equal(null);
      expect(dialog.queryByLabelText(/start time/i)).to.equal(null);
      expect(dialog.queryByLabelText(/end time/i)).to.equal(null);

      // Should not have all-day checkbox
      expect(dialog.queryByRole('switch', { name: /all day/i })).to.equal(null);

      // Should not have resource/recurrence comboboxes
      expect(dialog.queryByRole('combobox', { name: /resource/i })).to.equal(null);
      expect(dialog.queryByRole('combobox', { name: /recurrence/i })).to.equal(null);
    });
  });

  it('should handle a resource without an eventColor (fallback to default)', async () => {
    const onEventsChange = vi.fn();

    const noColorResource = ResourceBuilder.new().title('NoColor').build();
    const resourcesNoColor: SchedulerResource[] = [workResource, personalResource, noColorResource];

    const eventWithNoResourceColor: SchedulerEvent = {
      ...DEFAULT_EVENT,
      resource: noColorResource.id,
    };

    const eventWithNoResourceColorOccurrence = EventBuilder.new()
      .id(eventWithNoResourceColor.id)
      .title(eventWithNoResourceColor.title)
      .description(eventWithNoResourceColor.description)
      .span(eventWithNoResourceColor.start, eventWithNoResourceColor.end)
      .resource(noColorResource)
      .toOccurrence();

    render(
      <EventCalendarProvider
        events={[eventWithNoResourceColor]}
        onEventsChange={onEventsChange}
        resources={resourcesNoColor}
        storeClass={PremiumTestStore}
      >
        <TestEventDialogContent
          open
          {...defaultProps}
          occurrence={eventWithNoResourceColorOccurrence}
        />
      </EventCalendarProvider>,
    );

    const dialogs = screen.getAllByRole('dialog');
    const currentDialog = dialogs[dialogs.length - 1];

    expect(within(currentDialog).getByRole('combobox', { name: /resource/i }).textContent).to.match(
      /NoColor/i,
    );
    expect(
      currentDialog.querySelector(`.${eventCalendarClasses.eventDialogResourceMenuColorDot}`),
    ).to.have.attribute('data-palette', 'teal');
  });

  it('should not render the "no resource" dashed dot for an event referencing an unknown resource id', async () => {
    // A resource that isn't in the `resources` list passed to the provider — simulates an
    // event still pointing at a resource that has since been deleted.
    const deletedResource = ResourceBuilder.new().id('deleted-team').build();

    const eventWithUnknownResource: SchedulerEvent = {
      ...DEFAULT_EVENT,
      resource: deletedResource.id,
    };

    const eventWithUnknownResourceOccurrence = EventBuilder.new()
      .id(eventWithUnknownResource.id)
      .title(eventWithUnknownResource.title)
      .description(eventWithUnknownResource.description)
      .span(eventWithUnknownResource.start, eventWithUnknownResource.end)
      .resource(deletedResource)
      .toOccurrence();

    // MUI's Select itself warns in dev that `deleted-team` doesn't match any rendered option
    // (single-select mode has no item for an id outside `resources`) — pre-existing behavior,
    // orthogonal to the dashed-dot bug under test here. Stubbed rather than asserted via
    // `toWarnDev` because the exact number of times it fires isn't stable.
    const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      render(
        <EventCalendarProvider
          events={[eventWithUnknownResource]}
          resources={resources}
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent
            open
            {...defaultProps}
            occurrence={eventWithUnknownResourceOccurrence}
          />
        </EventCalendarProvider>,
      );
    } finally {
      consoleWarnSpy.mockRestore();
    }

    const dialogs = screen.getAllByRole('dialog');
    const currentDialog = dialogs[dialogs.length - 1];

    // The trigger shows "Invalid resource" (a selection exists, it just doesn't resolve)...
    expect(within(currentDialog).getByRole('combobox', { name: /resource/i }).textContent).to.match(
      /invalid resource/i,
    );
    // ...so the swatch must not fall back to the dashed "no resource" styling, which would
    // contradict that label by implying nothing is selected at all.
    expect(
      currentDialog.querySelector(`.${eventCalendarClasses.eventDialogResourceMenuColorDot}`),
    ).to.have.attribute('data-no-resource', 'false');
  });

  it('should fallback to "No resource" with default color when the event has no resource', async () => {
    const onEventsChange = vi.fn();

    const eventWithoutResource: SchedulerEvent = {
      ...DEFAULT_EVENT,
      resource: undefined,
    };

    const eventWithoutResourceOccurrence = EventBuilder.new()
      .id(eventWithoutResource.id)
      .title(eventWithoutResource.title)
      .description(eventWithoutResource.description)
      .span(eventWithoutResource.start, eventWithoutResource.end)
      .toOccurrence();

    const { user } = render(
      <EventCalendarProvider
        events={[eventWithoutResource]}
        onEventsChange={onEventsChange}
        resources={resources}
        storeClass={PremiumTestStore}
      >
        <TestEventDialogContent
          open
          {...defaultProps}
          occurrence={eventWithoutResourceOccurrence}
        />
      </EventCalendarProvider>,
    );

    const dialogs = screen.getAllByRole('dialog');
    const currentDialog = dialogs[dialogs.length - 1];

    expect(within(currentDialog).getByRole('combobox', { name: /resource/i }).textContent).to.match(
      /no resource/i,
    );

    expect(
      currentDialog.querySelector(`.${eventCalendarClasses.eventDialogResourceMenuColorDot}`),
    ).to.have.attribute('data-palette', 'teal');

    await user.click(screen.getByRole('button', { name: /save/i }));

    expect(onEventsChange.mock.calls.length).to.equal(1);
    const updated = onEventsChange.mock.calls[0][0][0];
    // A never-assigned event defaults to an empty resource selection, not `undefined`.
    expect(updated.resource).to.deep.equal([]);
  });

  describe('shouldEventRequireResource', () => {
    const eventWithoutResource: SchedulerEvent = { ...DEFAULT_EVENT, resource: undefined };
    const eventWithoutResourceOccurrence = EventBuilder.new()
      .id(eventWithoutResource.id)
      .title(eventWithoutResource.title)
      .description(eventWithoutResource.description)
      .span(eventWithoutResource.start, eventWithoutResource.end)
      .toOccurrence();

    it('should hide the "No resource" option from the dropdown when `shouldEventRequireResource` is true', async () => {
      const { user } = render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          shouldEventRequireResource
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      await user.click(screen.getByRole('combobox', { name: /resource/i }));

      // DEFAULT_EVENT's resource is a plain string, so the picker is single-select here: the
      // "No resource" item still renders in the DOM (so the Select doesn't warn about an
      // out-of-range value), but is hidden via `display: none` — excluded from the
      // accessibility tree — while the requirement is on.
      expect(screen.queryByRole('option', { name: /no resource/i })).to.equal(null);
      expect(screen.getByRole('option', { name: /work/i })).not.to.equal(null);
      expect(screen.getByRole('option', { name: /personal/i })).not.to.equal(null);
    });

    it('should show "No resource" in the combobox after picking the "No resource" option (single-select mode)', async () => {
      let updateEventSpy: MockInstance | undefined;

      const { user } = render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          shouldEventRequireResource={false}
          storeClass={PremiumTestStore}
          onEventsChange={() => {}}
        >
          <StoreSpy
            Context={SchedulerStoreContext}
            method="updateEvent"
            onSpyReady={(sp) => {
              updateEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      // DEFAULT_EVENT's resource is a plain string, so the picker is single-select here: there
      // is no toggle-off, clearing it means picking the dedicated "No resource" option.
      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /no resource/i }));

      expect(screen.getByRole('combobox', { name: /resource/i }).textContent).to.match(
        /no resource/i,
      );

      await user.click(screen.getByRole('button', { name: /save/i }));

      // Single mode writes the plain id, or `undefined` once cleared — never `[]` or `null`,
      // which would silently widen the shape for an app that never opted into arrays.
      expect(updateEventSpy?.mock.calls.length).to.equal(1);
      expect(updateEventSpy?.mock.calls[0][0].resource).to.equal(undefined);
    });

    it('should block submit and not call `onEventsChange` when `shouldEventRequireResource={true}` and the event has no resource', async () => {
      const onEventsChange = vi.fn();

      const { user } = render(
        <EventCalendarProvider
          events={[eventWithoutResource]}
          onEventsChange={onEventsChange}
          resources={resources}
          shouldEventRequireResource
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent
            open
            {...defaultProps}
            occurrence={eventWithoutResourceOccurrence}
          />
        </EventCalendarProvider>,
      );

      expect(screen.queryByText(/a resource is required/i)).to.equal(null);
      // An unassigned resource is not the same as an invalid one: the Select reflects
      // the current state ("No resource") and the error label flags the validation.
      expect(screen.queryByText(/invalid resource/i)).to.equal(null);
      expect(screen.getByRole('combobox', { name: /resource/i }).textContent).to.match(
        /no resource/i,
      );

      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByText(/a resource is required/i)).not.to.equal(null);
    });

    it('should unblock submit and clear the error after a resource is selected', async () => {
      const onEventsChange = vi.fn();

      const { user } = render(
        <EventCalendarProvider
          events={[eventWithoutResource]}
          onEventsChange={onEventsChange}
          resources={resources}
          shouldEventRequireResource
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent
            open
            {...defaultProps}
            occurrence={eventWithoutResourceOccurrence}
          />
        </EventCalendarProvider>,
      );

      await user.click(screen.getByRole('button', { name: /save/i }));
      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByText(/a resource is required/i)).not.to.equal(null);

      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));
      await user.keyboard('{Escape}');

      // The error should clear as soon as a valid resource is picked, not only after the next save.
      expect(screen.queryByText(/a resource is required/i)).to.equal(null);

      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      expect(onEventsChange.mock.calls[0][0][0].resource).to.deep.equal([workResource.id]);
    });

    it('should show the range error and the resource error at the same time', async () => {
      const onEventsChange = vi.fn();

      const { user } = render(
        <EventCalendarProvider
          events={[eventWithoutResource]}
          onEventsChange={onEventsChange}
          resources={resources}
          shouldEventRequireResource
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent
            open
            {...defaultProps}
            occurrence={eventWithoutResourceOccurrence}
          />
        </EventCalendarProvider>,
      );

      await user.clear(screen.getByLabelText(/start date/i));
      await user.type(screen.getByLabelText(/start date/i), '2025-05-27');
      await user.clear(screen.getByLabelText(/end date/i));
      await user.type(screen.getByLabelText(/end date/i), '2025-05-26');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getDescriptionOf(screen.getByLabelText(/end date/i)).textContent).to.match(
        /end date.*before.*start date/i,
      );
      expect(screen.getByText(/a resource is required/i)).not.to.equal(null);

      // Editing a date field only invalidates the range error, not the other sections' errors.
      await user.clear(screen.getByLabelText(/end date/i));
      await user.type(screen.getByLabelText(/end date/i), '2025-05-28');

      expect(screen.queryByText(/end date.*before.*start date/i)).to.equal(null);
      expect(screen.getByText(/a resource is required/i)).not.to.equal(null);
    });

    it('should keep validating the general tab fields when submitting from the recurrence tab', async () => {
      const onEventsChange = vi.fn();

      const { user } = render(
        <EventCalendarProvider
          events={[eventWithoutResource]}
          onEventsChange={onEventsChange}
          resources={resources}
          shouldEventRequireResource
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent
            open
            {...defaultProps}
            occurrence={eventWithoutResourceOccurrence}
          />
        </EventCalendarProvider>,
      );

      await user.click(screen.getByRole('tab', { name: /recurrence/i }));
      await user.click(screen.getByRole('button', { name: /save/i }));

      // The general tab is hidden, not unmounted, so its validators still run and block the submit.
      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByText(/a resource is required/i)).not.to.equal(null);
    });

    it('should block submit on a Calendar creation placeholder when `shouldEventRequireResource={true}` and no resource is selected', async () => {
      const onEventsChange = vi.fn();
      const start = createDate('2025-05-26T07:30:00Z');
      const end = createDate('2025-05-26T08:30:00Z');

      const creationOccurrence = EventBuilder.new()
        .id('tmp')
        .span(start.toISOString(), end.toISOString())
        .toOccurrence();

      const { user } = render(
        <EventCalendarProvider
          events={[]}
          onEventsChange={onEventsChange}
          resources={resources}
          shouldEventRequireResource
          storeClass={PremiumTestStore}
        >
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) =>
              store.setOccurrencePlaceholder({
                type: 'creation',
                surfaceType: 'time-grid',
                start: start.getTime(),
                end: end.getTime(),
                lockSurfaceType: false,
                resourceId: null,
              })
            }
          />
          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />
        </EventCalendarProvider>,
      );

      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByText(/a resource is required/i)).not.to.equal(null);
    });
  });

  describe('resource selection mode (single vs multiple)', () => {
    const eventWithArrayResource: SchedulerEvent = EventBuilder.new()
      .title('Array event')
      .resources([workResource, personalResource])
      .build();

    const eventWithEmptyArrayResource: SchedulerEvent = EventBuilder.new()
      .title('Empty array event')
      .resources([])
      .build();

    function creationSetup() {
      const start = createDate('2025-06-10T09:00:00Z');
      const end = createDate('2025-06-10T09:30:00Z');
      const placeholder: SchedulerOccurrencePlaceholderCreation = {
        type: 'creation',
        surfaceType: 'time-grid' as const,
        start: start.getTime(),
        end: end.getTime(),
        lockSurfaceType: false,
        resourceId: null,
      };
      const creationOccurrence = EventBuilder.new()
        .id('placeholder-id')
        .span(start.toISOString(), end.toISOString())
        .title('')
        .toOccurrence();
      return { placeholder, creationOccurrence };
    }

    it('should create with a multi-select picker when `canHaveMultipleResources` is true, even if other events in the data are single-resource', async () => {
      const { placeholder, creationOccurrence } = creationSetup();
      let createEventSpy;

      const { user } = render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          onEventsChange={() => {}}
          eventCreation={{ canHaveMultipleResources: true }}
          storeClass={PremiumTestStore}
        >
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) => store.setOccurrencePlaceholder(placeholder)}
          />
          <StoreSpy
            Context={SchedulerStoreContext}
            method="createEvent"
            onSpyReady={(sp) => {
              createEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />
        </EventCalendarProvider>,
      );

      await user.type(screen.getByLabelText(/event title/i), 'New title');
      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));
      await user.click(await screen.findByRole('option', { name: /personal/i }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(createEventSpy?.mock.calls.length).to.equal(1);
      expect(createEventSpy.mock.lastCall?.[0].resource).to.deep.equal([
        workResource.id,
        personalResource.id,
      ]);
    });

    it('should create with a single-select picker when `canHaveMultipleResources` is false, even if other events in the data are multi-resource', async () => {
      const { placeholder, creationOccurrence } = creationSetup();
      let createEventSpy;

      const { user } = render(
        <EventCalendarProvider
          events={[eventWithArrayResource]}
          resources={resources}
          onEventsChange={() => {}}
          eventCreation={{ canHaveMultipleResources: false }}
          storeClass={PremiumTestStore}
        >
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) => store.setOccurrencePlaceholder(placeholder)}
          />
          <StoreSpy
            Context={SchedulerStoreContext}
            method="createEvent"
            onSpyReady={(sp) => {
              createEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />
        </EventCalendarProvider>,
      );

      await user.type(screen.getByLabelText(/event title/i), 'New title');
      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(createEventSpy?.mock.calls.length).to.equal(1);
      expect(createEventSpy.mock.lastCall?.[0].resource).to.equal(workResource.id);
    });

    it('should infer a multi-select picker for creation when the first event with a resource in the data has an array', async () => {
      const { placeholder, creationOccurrence } = creationSetup();
      let createEventSpy;

      const { user } = render(
        <EventCalendarProvider
          // The array-resource event comes first: inference scans in order and stops there.
          events={[eventWithArrayResource, DEFAULT_EVENT]}
          resources={resources}
          onEventsChange={() => {}}
          storeClass={PremiumTestStore}
        >
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) => store.setOccurrencePlaceholder(placeholder)}
          />
          <StoreSpy
            Context={SchedulerStoreContext}
            method="createEvent"
            onSpyReady={(sp) => {
              createEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />
        </EventCalendarProvider>,
      );

      await user.type(screen.getByLabelText(/event title/i), 'New title');
      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));
      await user.click(await screen.findByRole('option', { name: /personal/i }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(createEventSpy?.mock.calls.length).to.equal(1);
      expect(createEventSpy.mock.lastCall?.[0].resource).to.deep.equal([
        workResource.id,
        personalResource.id,
      ]);
    });

    it('should infer a single-select picker for creation when the first event with a resource in the data has a string', async () => {
      const { placeholder, creationOccurrence } = creationSetup();
      let createEventSpy;

      const { user } = render(
        <EventCalendarProvider
          // DEFAULT_EVENT (string resource) comes first: inference stops there.
          events={[DEFAULT_EVENT, eventWithArrayResource]}
          resources={resources}
          onEventsChange={() => {}}
          storeClass={PremiumTestStore}
        >
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) => store.setOccurrencePlaceholder(placeholder)}
          />
          <StoreSpy
            Context={SchedulerStoreContext}
            method="createEvent"
            onSpyReady={(sp) => {
              createEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />
        </EventCalendarProvider>,
      );

      await user.type(screen.getByLabelText(/event title/i), 'New title');
      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(createEventSpy?.mock.calls.length).to.equal(1);
      expect(createEventSpy.mock.lastCall?.[0].resource).to.equal(workResource.id);
    });

    it('should edit an event with an array resource as multi-select even when `canHaveMultipleResources` is false', async () => {
      let updateEventSpy;
      const occurrence = EventBuilder.new()
        .id(eventWithArrayResource.id)
        .title(eventWithArrayResource.title)
        .span(eventWithArrayResource.start, eventWithArrayResource.end)
        .resources([workResource, personalResource])
        .toOccurrence();

      const { user } = render(
        <EventCalendarProvider
          events={[eventWithArrayResource]}
          resources={resources}
          eventCreation={{ canHaveMultipleResources: false }}
          storeClass={PremiumTestStore}
          onEventsChange={() => {}}
        >
          <StoreSpy
            Context={SchedulerStoreContext}
            method="updateEvent"
            onSpyReady={(sp) => {
              updateEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} occurrence={occurrence} />
        </EventCalendarProvider>,
      );

      // Both resources start selected; multi-select lets us deselect just one of them.
      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(updateEventSpy?.mock.calls.length).to.equal(1);
      expect(updateEventSpy.mock.lastCall?.[0].resource).to.deep.equal([personalResource.id]);
    });

    it('should keep every resource of a multi-resource event when saving without touching the resource picker', async () => {
      // Regression test for #23016: a multi-resource event opened in the dialog and saved
      // through an unrelated field (e.g. the title) used to collapse `resource` down to its
      // primary entry. It must round-trip unchanged.
      let updateEventSpy;

      const multiResourceEvent: SchedulerEvent = {
        ...DEFAULT_EVENT,
        resource: [personalResource.id, workResource.id],
      };
      const multiResourceOccurrence = EventBuilder.new()
        .id(multiResourceEvent.id)
        .title(multiResourceEvent.title)
        .description(multiResourceEvent.description)
        .span(multiResourceEvent.start, multiResourceEvent.end)
        .resources([personalResource, workResource])
        .toOccurrence();

      const { user } = render(
        <EventCalendarProvider
          events={[multiResourceEvent]}
          resources={resources}
          storeClass={PremiumTestStore}
          onEventsChange={() => {}}
        >
          <StoreSpy
            Context={SchedulerStoreContext}
            method="updateEvent"
            onSpyReady={(sp) => {
              updateEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} occurrence={multiResourceOccurrence} />
        </EventCalendarProvider>,
      );

      const dialogs = screen.getAllByRole('dialog');
      const currentDialog = dialogs[dialogs.length - 1];
      const comboboxText = within(currentDialog).getByRole('combobox', {
        name: /resource/i,
      }).textContent;
      expect(comboboxText).to.match(/personal/i);
      expect(comboboxText).to.match(/work/i);

      await user.type(screen.getByLabelText(/event title/i), ' updated');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(updateEventSpy?.mock.calls.length).to.equal(1);
      expect(updateEventSpy.mock.lastCall?.[0].resource).to.deep.equal([
        personalResource.id,
        workResource.id,
      ]);
    });

    it('should edit an event with a string resource as single-select even when `canHaveMultipleResources` is true', async () => {
      let updateEventSpy;

      const { user } = render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          eventCreation={{ canHaveMultipleResources: true }}
          storeClass={PremiumTestStore}
          onEventsChange={() => {}}
        >
          <StoreSpy
            Context={SchedulerStoreContext}
            method="updateEvent"
            onSpyReady={(sp) => {
              updateEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(updateEventSpy?.mock.calls.length).to.equal(1);
      expect(updateEventSpy.mock.lastCall?.[0].resource).to.equal(workResource.id);
    });

    it('should edit an event with resource: [] as multi-select with nothing selected', async () => {
      let updateEventSpy;

      const occurrence = EventBuilder.new()
        .id(eventWithEmptyArrayResource.id)
        .title(eventWithEmptyArrayResource.title)
        .span(eventWithEmptyArrayResource.start, eventWithEmptyArrayResource.end)
        .resources([])
        .toOccurrence();

      const { user } = render(
        <EventCalendarProvider
          events={[eventWithEmptyArrayResource]}
          resources={resources}
          eventCreation={{ canHaveMultipleResources: false }}
          storeClass={PremiumTestStore}
          onEventsChange={() => {}}
        >
          <StoreSpy
            Context={SchedulerStoreContext}
            method="updateEvent"
            onSpyReady={(sp) => {
              updateEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} occurrence={occurrence} />
        </EventCalendarProvider>,
      );

      expect(screen.getByRole('combobox', { name: /resource/i }).textContent).to.match(
        /no resource/i,
      );

      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));
      await user.click(await screen.findByRole('option', { name: /personal/i }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(updateEventSpy?.mock.calls.length).to.equal(1);
      expect(updateEventSpy.mock.lastCall?.[0].resource).to.deep.equal([
        workResource.id,
        personalResource.id,
      ]);
    });

    it('should still resolve the fallback for editing a resourceless event when event creation is disabled', async () => {
      let updateEventSpy;

      const eventWithoutResource: SchedulerEvent = {
        ...DEFAULT_EVENT,
        id: 'no-resource-event',
        resource: undefined,
      };
      const occurrence = EventBuilder.new()
        .id(eventWithoutResource.id)
        .title(eventWithoutResource.title)
        .span(eventWithoutResource.start, eventWithoutResource.end)
        .toOccurrence();

      const { user } = render(
        <EventCalendarProvider
          // `eventCreation={false}` makes `creationConfig` resolve to `false`, but editing
          // still needs a fallback mode; the array-resource sibling makes inference pick
          // "multiple" for it.
          events={[eventWithoutResource, eventWithArrayResource]}
          resources={resources}
          eventCreation={false}
          storeClass={PremiumTestStore}
          onEventsChange={() => {}}
        >
          <StoreSpy
            Context={SchedulerStoreContext}
            method="updateEvent"
            onSpyReady={(sp) => {
              updateEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} occurrence={occurrence} />
        </EventCalendarProvider>,
      );

      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));
      await user.click(await screen.findByRole('option', { name: /personal/i }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(updateEventSpy?.mock.calls.length).to.equal(1);
      expect(updateEventSpy.mock.lastCall?.[0].resource).to.deep.equal([
        workResource.id,
        personalResource.id,
      ]);
    });
  });

  describe('Event creation', () => {
    it('should not push the placeholder when a field that does not affect it is edited', async () => {
      const start = createDate('2025-05-26T07:30:00Z');
      const end = createDate('2025-05-26T08:30:00Z');
      let pushSpy;

      const creationOccurrence = EventBuilder.new()
        .id('tmp')
        .span(start.toISOString(), end.toISOString())
        .title('')
        .description('')
        .toOccurrence();

      const { user } = render(
        <EventCalendarProvider events={[]} resources={resources} storeClass={PremiumTestStore}>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) =>
              store.setOccurrencePlaceholder({
                type: 'creation',
                surfaceType: 'time-grid',
                start: start.getTime(),
                end: end.getTime(),
                lockSurfaceType: false,
                resourceId: null,
              })
            }
          />
          <StoreSpy
            Context={SchedulerStoreContext}
            method="setOccurrencePlaceholder"
            onSpyReady={(sp) => {
              pushSpy = sp;
            }}
          />

          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />
        </EventCalendarProvider>,
      );

      const callCountAfterMount = pushSpy!.mock.calls.length;

      await user.type(screen.getByLabelText(/event title/i), 'My event');
      await user.type(screen.getByLabelText(/description/i), 'Some details');

      expect(pushSpy!.mock.calls.length).to.equal(callCountAfterMount);
    });

    it('should change surface of the placeholder to day-grid when all-day is changed to true', async () => {
      const start = createDate('2025-05-26T07:30:00Z');
      const end = createDate('2025-05-26T08:30:00Z');
      const handleSurfaceChange = vi.fn();

      const creationOccurrence = EventBuilder.new()
        .id('tmp')
        .span(start.toISOString(), end.toISOString())
        .toOccurrence();

      const { user } = render(
        <EventCalendarProvider events={[]} resources={resources} storeClass={PremiumTestStore}>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) =>
              store.setOccurrencePlaceholder({
                type: 'creation',
                surfaceType: 'time-grid',
                start: start.getTime(),
                end: end.getTime(),
                lockSurfaceType: false,
                resourceId: null,
              })
            }
          />

          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />

          <StateWatcher
            Context={SchedulerStoreContext}
            selector={(s) => s.occurrencePlaceholder?.surfaceType}
            onValueChange={handleSurfaceChange}
          />
        </EventCalendarProvider>,
      );

      expect(handleSurfaceChange.mock.lastCall?.[0]).to.equal('time-grid');

      await user.click(screen.getByRole('switch', { name: /all day/i }));

      expect(handleSurfaceChange.mock.lastCall?.[0]).to.equal('day-grid');
    });

    it('should change surface of the placeholder to time-grid when all-day is changed to false', async () => {
      const start = createDate('2025-05-26T07:30:00Z');
      const end = createDate('2025-05-26T08:30:00Z');
      const handleSurfaceChange = vi.fn();

      const creationOccurrence = EventBuilder.new()
        .id('tmp')
        .span('2025-05-26', '2025-05-27', { allDay: true })
        .toOccurrence();

      const { user } = render(
        <EventCalendarProvider events={[]} resources={resources} storeClass={PremiumTestStore}>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) =>
              store.setOccurrencePlaceholder({
                type: 'creation',
                surfaceType: 'day-grid',
                start: start.getTime(),
                end: end.getTime(),
                lockSurfaceType: false,
                resourceId: null,
              })
            }
          />

          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />

          <StateWatcher
            Context={SchedulerStoreContext}
            selector={(s) => s.occurrencePlaceholder?.surfaceType}
            onValueChange={handleSurfaceChange}
          />
        </EventCalendarProvider>,
      );

      expect(handleSurfaceChange.mock.lastCall?.[0]).to.equal('day-grid');

      await user.click(screen.getByRole('switch', { name: /all day/i }));

      expect(handleSurfaceChange.mock.lastCall?.[0]).to.equal('time-grid');
    });

    it('should not change surfaceType when all day changed to true and lockSurfaceType=true', async () => {
      const start = createDate('2025-05-26T07:30:00Z');
      const end = createDate('2025-05-26T08:30:00Z');
      const handleSurfaceChange = vi.fn();

      const creationOccurrence = EventBuilder.new()
        .id('tmp')
        .span(start.toISOString(), end.toISOString())
        .toOccurrence();

      const { user } = render(
        <EventCalendarProvider events={[]} resources={resources} storeClass={PremiumTestStore}>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) =>
              store.setOccurrencePlaceholder({
                type: 'creation',
                surfaceType: 'time-grid',
                start: start.getTime(),
                end: end.getTime(),
                lockSurfaceType: true,
                resourceId: null,
              })
            }
          />

          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence as any} />

          <StateWatcher
            Context={SchedulerStoreContext}
            selector={(s) => s.occurrencePlaceholder?.surfaceType}
            onValueChange={handleSurfaceChange}
          />
        </EventCalendarProvider>,
      );
      expect(handleSurfaceChange.mock.lastCall?.[0]).to.equal('time-grid');

      await user.click(screen.getByRole('switch', { name: /all day/i }));

      expect(handleSurfaceChange.mock.lastCall?.[0]).to.equal('time-grid');
    });

    it('should write the selected resource into the creation placeholder', async () => {
      const start = createDate('2025-05-26T07:30:00Z');
      const end = createDate('2025-05-26T08:30:00Z');
      const handleResourceIdChange = vi.fn();

      const creationOccurrence = EventBuilder.new()
        .id('tmp')
        .span(start.toISOString(), end.toISOString())
        .toOccurrence();

      const { user } = render(
        <EventCalendarProvider events={[]} resources={resources} storeClass={PremiumTestStore}>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) =>
              store.setOccurrencePlaceholder({
                type: 'creation',
                surfaceType: 'time-grid',
                start: start.getTime(),
                end: end.getTime(),
                lockSurfaceType: false,
                resourceId: null,
              })
            }
          />

          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />

          <StateWatcher
            Context={SchedulerStoreContext}
            selector={(s) => s.occurrencePlaceholder?.resourceId}
            onValueChange={handleResourceIdChange}
          />
        </EventCalendarProvider>,
      );

      expect(handleResourceIdChange.mock.lastCall?.[0]).to.equal(null);

      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));

      expect(handleResourceIdChange.mock.lastCall?.[0]).to.equal(workResource.id);
    });

    it('should call createEvent with metaChanges + computed start/end on Submit', async () => {
      const start = createDate('2025-06-10T09:00:00Z');
      const end = createDate('2025-06-10T09:30:00Z');
      const placeholder: SchedulerOccurrencePlaceholderCreation = {
        type: 'creation',
        surfaceType: 'time-grid' as const,
        start: start.getTime(),
        end: end.getTime(),
        lockSurfaceType: false,
        resourceId: null,
      };

      const creationOccurrence = EventBuilder.new()
        .id('placeholder-id')
        .span(start.toISOString(), end.toISOString())
        .title('')
        .description('')
        .toOccurrence();

      const onEventsChange = vi.fn();
      let createEventSpy;

      const { user } = render(
        <EventCalendarProvider
          events={[]}
          resources={resources}
          onEventsChange={onEventsChange}
          storeClass={PremiumTestStore}
        >
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) => store.setOccurrencePlaceholder(placeholder)}
          />
          <StoreSpy
            Context={SchedulerStoreContext}
            method="createEvent"
            onSpyReady={(sp) => {
              createEventSpy = sp;
            }}
          />

          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />
        </EventCalendarProvider>,
      );

      await user.type(screen.getByLabelText(/event title/i), ' New title ');
      await user.type(screen.getByLabelText(/description/i), ' Some details ');
      await user.click(screen.getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: /work/i }));
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('tab', { name: /recurrence/i }));
      await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
      await user.click(await screen.findByRole('option', { name: /daily/i }));
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(createEventSpy?.mock.calls.length).to.equal(1);
      const payload = createEventSpy.mock.lastCall?.[0];

      expect(payload.title).to.equal('New title');
      expect(payload.description).to.equal('Some details');
      expect(payload.allDay).to.equal(false);
      expect(payload.resource).to.deep.equal([workResource.id]);
      expect(payload.start).toEqualDateTime(start);
      expect(payload.end).toEqualDateTime(end);
      expect(payload.rrule).to.deep.equal({ freq: 'DAILY', interval: 1 });
    });

    it('should interpret form date/time in the displayTimezone when creating an event', async () => {
      const displayTimezone = 'Pacific/Kiritimati';

      const start = createDate('2025-06-10T09:00:00Z');
      const end = createDate('2025-06-10T09:30:00Z');

      const placeholder: SchedulerOccurrencePlaceholderCreation = {
        type: 'creation',
        surfaceType: 'time-grid' as const,
        start: start.getTime(),
        end: end.getTime(),
        lockSurfaceType: false,
        resourceId: null,
      };

      const creationOccurrence = EventBuilder.new()
        .id('placeholder-id')
        .span(start.toISOString(), end.toISOString())
        .title('')
        .toOccurrence();

      const onEventsChange = vi.fn();
      let createEventSpy;

      const { user } = render(
        <EventCalendarProvider
          events={[]}
          resources={resources}
          onEventsChange={onEventsChange}
          displayTimezone={displayTimezone}
          storeClass={PremiumTestStore}
        >
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) => store.setOccurrencePlaceholder(placeholder)}
          />
          <StoreSpy
            Context={SchedulerStoreContext}
            method="createEvent"
            onSpyReady={(sp) => {
              createEventSpy = sp;
            }}
          />
          <TestEventDialogContent open {...defaultProps} occurrence={creationOccurrence} />
        </EventCalendarProvider>,
      );

      await user.type(screen.getByLabelText(/event title/i), 'My event');

      await user.clear(screen.getByLabelText(/start date/i));
      await user.type(screen.getByLabelText(/start date/i), '2025-06-10');
      await user.clear(screen.getByLabelText(/start time/i));
      await user.type(screen.getByLabelText(/start time/i), '09:00');

      await user.clear(screen.getByLabelText(/end date/i));
      await user.type(screen.getByLabelText(/end date/i), '2025-06-10');
      await user.clear(screen.getByLabelText(/end time/i));
      await user.type(screen.getByLabelText(/end time/i), '10:00');

      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(createEventSpy?.mock.calls.length).to.equal(1);
      const payload = createEventSpy.mock.lastCall?.[0];

      // Form inputs are wall-time values.
      // They must be interpreted in displayTimezone, not in 'default'.
      const expectedStart = createDate('2025-06-10T09:00:00', displayTimezone);
      const expectedEnd = createDate('2025-06-10T10:00:00', displayTimezone);

      expect(payload.start.getTime()).to.equal(expectedStart.getTime());
      expect(payload.end.getTime()).to.equal(expectedEnd.getTime());
    });

    it("should anchor a weekly rule on the created event's own weekday from another timezone", async () => {
      const { user, lastCreatedEvent } = renderNewYorkCreationDialog();

      await user.type(screen.getByLabelText(/event title/i), 'My event');
      await user.click(screen.getByRole('tab', { name: /recurrence/i }));
      await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
      await user.click(await screen.findByRole('option', { name: 'Repeats weekly on Friday' }));
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(lastCreatedEvent().rrule.byDay).to.deep.equal(['FR']);
    });

    it("should offer the created event's own ordinal weekday from another timezone", async () => {
      const { user, lastCreatedEvent } = renderNewYorkCreationDialog();

      await user.type(screen.getByLabelText(/event title/i), 'My event');
      await user.click(screen.getByRole('tab', { name: /recurrence/i }));
      expect(screen.getByText('Timezone: UTC')).not.to.equal(null);
      await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
      await user.click(await screen.findByRole('option', { name: /custom/i }));
      const repeatGroup = screen.getByRole('group', { name: /repeat/i });
      await user.click(within(repeatGroup).getByRole('combobox'));
      await user.click(await screen.findByRole('option', { name: /months/i }));
      expect(screen.queryByRole('button', { name: /thu.*week 1/i })).to.equal(null);
      await user.click(screen.getByRole('button', { name: /fri.*week 1/i }));
      await user.click(screen.getByRole('button', { name: /save/i }));

      expect(lastCreatedEvent().rrule.byDay).to.deep.equal(['1FR']);
    });
  });
  describe('Event editing', () => {
    describe('Recurring events', () => {
      const originalRecurringEvent = EventBuilder.new()
        .title('Daily standup')
        .description('sync')
        .singleDay('2025-06-11T10:00:00Z', 30)
        .resource(personalResource)
        .recurrent('DAILY')
        .build();
      const originalRecurringEventOccurrence = EventBuilder.new()
        .id(originalRecurringEvent.id)
        .title(originalRecurringEvent.title)
        .description(originalRecurringEvent.description)
        .span(originalRecurringEvent.start, originalRecurringEvent.end)
        .recurrent('DAILY')
        .toOccurrence();

      // A UTC all-day weekly series viewed from New York: resending the display-day
      // range on a rename used to shift the series and realign its BYDAY. The builder
      // is not mutated after setup, so the fixture is shared by the cross-timezone tests.
      const weeklyBuilder = utcJuly4AllDayBuilder()
        .title('Weekly sync')
        .recurrent('WEEKLY')
        .withDisplayTimezone('America/New_York');
      const weeklyEvent = weeklyBuilder.build();

      it('should not call updateRecurringEvent if the user cancels the scope dialog', async () => {
        let updateRecurringEventSpy, selectRecurringEventScopeSpy;
        const containerRef = React.createRef<HTMLDivElement>();

        const { user } = render(
          <React.Fragment>
            <div ref={containerRef} />
            <EventCalendarProvider
              events={[originalRecurringEvent]}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <StoreSpy
                Context={SchedulerStoreContext}
                method="updateRecurringEvent"
                onSpyReady={(sp) => {
                  updateRecurringEventSpy = sp;
                }}
              />
              <StoreSpy
                Context={SchedulerStoreContext}
                method="selectRecurringEventScope"
                onSpyReady={(sp) => {
                  selectRecurringEventScopeSpy = sp;
                }}
              />

              <TestEventDialogContent
                open
                {...defaultProps}
                occurrence={originalRecurringEventOccurrence}
              />

              <RecurringScopeDialog />
            </EventCalendarProvider>
          </React.Fragment>,
        );

        await user.clear(screen.getByLabelText(/start time/i));
        await user.type(screen.getByLabelText(/start time/i), '10:05');
        await user.clear(screen.getByLabelText(/end time/i));
        await user.type(screen.getByLabelText(/end time/i), '10:35');
        await user.click(screen.getByRole('button', { name: /save/i }));

        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/All events/i));
        await user.click(screen.getByRole('button', { name: /Cancel/i }));

        expect(updateRecurringEventSpy?.mock.calls.length).to.equal(1);
        expect(selectRecurringEventScopeSpy?.mock.calls.length).to.be.greaterThan(0);
        expect(selectRecurringEventScopeSpy?.mock.lastCall?.[0]).to.equal(null);
      });

      it("should call updateRecurringEvent with scope 'all' and not include rrule if not modified on Submit", async () => {
        let updateRecurringEventSpy, selectRecurringEventScopeSpy;
        const containerRef = React.createRef<HTMLDivElement>();

        const { user } = render(
          <React.Fragment>
            <div ref={containerRef} />
            <EventCalendarProvider
              events={[originalRecurringEvent]}
              resources={resources}
              storeClass={PremiumTestStore}
              onEventsChange={() => {}}
            >
              <StoreSpy
                Context={SchedulerStoreContext}
                method="updateRecurringEvent"
                onSpyReady={(sp) => {
                  updateRecurringEventSpy = sp;
                }}
              />
              <StoreSpy
                Context={SchedulerStoreContext}
                method="selectRecurringEventScope"
                onSpyReady={(sp) => {
                  selectRecurringEventScopeSpy = sp;
                }}
              />

              <TestEventDialogContent
                open
                {...defaultProps}
                occurrence={originalRecurringEventOccurrence}
              />

              <RecurringScopeDialog />
            </EventCalendarProvider>
          </React.Fragment>,
        );

        await user.clear(screen.getByLabelText(/start time/i));
        await user.type(screen.getByLabelText(/start time/i), '10:05');
        await user.clear(screen.getByLabelText(/end time/i));
        await user.type(screen.getByLabelText(/end time/i), '10:35');
        await user.click(screen.getByRole('button', { name: /save/i }));

        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/All events/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        expect(updateRecurringEventSpy?.mock.calls.length).to.equal(1);
        const openPayload = updateRecurringEventSpy.mock.lastCall?.[0];

        expect(openPayload.changes.id).to.equal(originalRecurringEvent.id);
        expect(openPayload.changes.title).to.equal('Daily standup');
        expect(openPayload.changes.description).to.equal('sync');
        expect(openPayload.changes.allDay).to.equal(false);
        expect(openPayload.changes.start).to.toEqualDateTime(createDate('2025-06-11T10:05:00'));
        expect(openPayload.changes.end).to.toEqualDateTime(createDate('2025-06-11T10:35:00'));
        expect(openPayload.changes).to.not.have.property('rrule');

        expect(selectRecurringEventScopeSpy?.mock.calls.length).to.equal(1);
        expect(selectRecurringEventScopeSpy?.mock.lastCall?.[0]).to.equal('all');
      });

      it('should apply a rename to the whole series without resending or moving its dates', async () => {
        let updateRecurringEventSpy;
        const onEventsChange = vi.fn();
        const { user } = render(
          <EventCalendarProvider
            events={[weeklyEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
            onEventsChange={onEventsChange}
          >
            <StoreSpy
              Context={SchedulerStoreContext}
              method="updateRecurringEvent"
              onSpyReady={(sp) => {
                updateRecurringEventSpy = sp;
              }}
            />

            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={weeklyBuilder.toOccurrence()}
            />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        await user.type(screen.getByLabelText(/event title/i), ' renamed');
        await user.click(screen.getByRole('button', { name: /save/i }));

        // An untouched range must not enter the pattern-based recurring update:
        // a start re-read in the display timezone could shift the series' days.
        expect(updateRecurringEventSpy?.mock.calls.length).to.equal(1);
        const payload = updateRecurringEventSpy.mock.lastCall[0];
        expect(payload.changes).to.not.have.property('start');
        expect(payload.changes).to.not.have.property('end');

        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/All events/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        const updated = onEventsChange.mock.lastCall?.[0].find(
          (event: SchedulerEvent) => event.id === weeklyEvent.id,
        )!;
        expect(updated.title).to.equal('Weekly sync renamed');
        expect(updated.start).to.equal(weeklyEvent.start);
        expect(updated.end).to.equal(weeklyEvent.end);
        expect(updated.rrule).to.deep.equal(weeklyEvent.rrule);
      });

      it("should detach the renamed occurrence on its own day with scope 'only this' from another timezone", async () => {
        const onEventsChange = vi.fn();
        const { user } = render(
          <EventCalendarProvider
            events={[weeklyEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={weeklyBuilder.toOccurrence()}
            />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        await user.type(screen.getByLabelText(/event title/i), ' renamed');
        await user.click(screen.getByRole('button', { name: /save/i }));
        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/Only this event/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        // The occurrence is identified by its data-timezone start: the exception and
        // the detached event must land on the event's own July 4th, not on the day
        // its display bounds normalize to in New York.
        const newEvents: SchedulerEvent[] = onEventsChange.mock.lastCall?.[0];
        const series = newEvents.find((event) => event.id === weeklyEvent.id)!;
        expect(series.exDates).to.have.length(1);
        expect(
          toPlainDate(createDate(String(series.exDates![0]), 'UTC').getTime(), 'UTC'),
        ).toEqualPlainDate('2025-07-04');

        const detached = newEvents.find((event) => event.id !== weeklyEvent.id)!;
        expect(detached.title).to.equal('Weekly sync renamed');
        expect(detached.rrule).to.equal(undefined);
        expect(
          toPlainDate(createDate(String(detached.start), 'UTC').getTime(), 'UTC'),
        ).toEqualPlainDate('2025-07-04');
      });

      it("should move the whole series to the edited day as displayed with scope 'all'", async () => {
        const onEventsChange = vi.fn();

        const { user } = render(
          <EventCalendarProvider
            events={[weeklyEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={weeklyBuilder.toOccurrence()}
            />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        // The dialog shows the series on July 4th; move it one day later.
        const startDateInput = screen.getByLabelText(/start date/i);
        await user.clear(startDateInput);
        await user.type(startDateInput, '2025-07-05');
        const endDateInput = screen.getByLabelText(/end date/i);
        await user.clear(endDateInput);
        await user.type(endDateInput, '2025-07-05');
        await user.click(screen.getByRole('button', { name: /save/i }));

        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/All events/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        // The picked day is the day the user was looking at: the series moves to July 5th,
        // written as dates with an exclusive end.
        const updated = onEventsChange.mock.lastCall?.[0].find(
          (event: SchedulerEvent) => event.id === weeklyEvent.id,
        )!;
        expect(updated.start).to.equal('2025-07-05');
        expect(updated.end).to.equal('2025-07-06');
        // The series moved from a Friday to a Saturday.
        expect(updated.rrule).to.deep.equal({ freq: 'WEEKLY', interval: 1, byDay: ['SA'] });
      });

      it.each([
        // The occurrences start at 09:00: the last one before 08:00 on July 10th is on July 9th.
        { allDay: false, until: '2025-07-10T08:00:00', expectedUntil: '2025-07-09' },
        // The last day becomes its last instant in the display timezone, UTC.
        { allDay: true, until: '2025-07-10', expectedUntil: '2025-07-10T23:59:59' },
      ])(
        "should keep the last day of a series when toggling all-day from allDay=$allDay with scope 'all'",
        async ({ allDay, until, expectedUntil }) => {
          const onEventsChange = vi.fn();
          const builder = EventBuilder.new()
            .withDataTimezone('UTC')
            .span(
              allDay ? '2025-07-01' : '2025-07-01T09:00:00',
              allDay ? '2025-07-02' : '2025-07-01T10:00:00',
              { allDay },
            )
            .rrule({ freq: 'DAILY', until });
          const event = builder.build();

          const { user } = render(
            <EventCalendarProvider
              events={[event]}
              resources={resources}
              storeClass={PremiumTestStore}
              displayTimezone="UTC"
              onEventsChange={onEventsChange}
            >
              <TestEventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
              <RecurringScopeDialog />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('switch', { name: /all day/i }));
          await user.click(screen.getByRole('button', { name: /save/i }));
          await screen.findByText(/Apply this change to:/i);
          await user.click(screen.getByText(/All events/i));
          await user.click(screen.getByRole('button', { name: /Confirm/i }));

          // A timed cutoff becomes the last day it covers, and a day stays the whole day.
          const updated = onEventsChange.mock.lastCall?.[0].find(
            (item: SchedulerEvent) => item.id === event.id,
          )!;
          expect(Boolean(updated.allDay)).to.equal(!allDay);
          expect(updated.rrule).to.deep.equal({ freq: 'DAILY', until: expectedUntil });
        },
      );

      it.each([/All events/i, /This and following events/i])(
        'should write the until of a series made all-day with an edited rule as a date with the scope %s',
        async (scopeLabel) => {
          const onEventsChange = vi.fn();
          // The occurrences start at 09:00: the last one before 08:00 on July 10th is on July 9th.
          const builder = EventBuilder.new()
            .withDataTimezone('UTC')
            .span('2025-07-01T09:00:00', '2025-07-01T10:00:00')
            .rrule({ freq: 'DAILY', until: '2025-07-10T08:00:00' });
          const event = builder.build();

          const { user } = render(
            <EventCalendarProvider
              events={[event]}
              resources={resources}
              storeClass={PremiumTestStore}
              displayTimezone="UTC"
              onEventsChange={onEventsChange}
            >
              <TestEventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
              <RecurringScopeDialog />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('switch', { name: /all day/i }));
          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          const intervalInput = within(screen.getByRole('group', { name: /repeat/i })).getByRole(
            'spinbutton',
          );
          // The field puts back 1 when cleared.
          fireEvent.change(intervalInput, { target: { value: '2' } });
          await user.click(screen.getByRole('button', { name: /save/i }));
          await screen.findByText(/Apply this change to:/i);
          await user.click(screen.getByText(scopeLabel));
          await user.click(screen.getByRole('button', { name: /Confirm/i }));

          const updated: SchedulerEvent = onEventsChange.mock.lastCall?.[0].find(
            (item: SchedulerEvent) => item.allDay,
          )!;
          expect(updated.rrule).to.deep.include({ interval: 2, until: '2025-07-09' });
          expect(processEvent(updated, 'UTC', schedulerRecurringEventsPlugin)).not.to.equal(null);
        },
      );

      it('should anchor the BYDAY to the displayed day when moved from a timezone ahead of UTC', async () => {
        const onEventsChange = vi.fn();
        // Tokyo is ahead of UTC: the days of an all-day series are the displayed ones, whatever
        // the timezone of the event.
        const tokyoBuilder = utcJuly4AllDayBuilder()
          .title('Weekly sync')
          .recurrent('WEEKLY')
          .withDisplayTimezone('Asia/Tokyo');
        const tokyoEvent = tokyoBuilder.build();

        const { user } = render(
          <EventCalendarProvider
            events={[tokyoEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="Asia/Tokyo"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={tokyoBuilder.toOccurrence()}
            />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        // The dialog shows the series on July 4th; move it one day later.
        const startDateInput = screen.getByLabelText(/start date/i);
        await user.clear(startDateInput);
        await user.type(startDateInput, '2025-07-05');
        const endDateInput = screen.getByLabelText(/end date/i);
        await user.clear(endDateInput);
        await user.type(endDateInput, '2025-07-05');
        await user.click(screen.getByRole('button', { name: /save/i }));

        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/All events/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        const updated = onEventsChange.mock.lastCall?.[0].find(
          (event: SchedulerEvent) => event.id === tokyoEvent.id,
        )!;
        // The picked July 5th is a Saturday: the BYDAY follows it.
        expect(updated.rrule).to.deep.equal({ freq: 'WEEKLY', interval: 1, byDay: ['SA'] });
        expect(updated.start).to.equal('2025-07-05');
      });

      it("should keep the untouched end byte-identical when only the start date is edited with scope 'all'", async () => {
        const onEventsChange = vi.fn();

        const { user } = render(
          <EventCalendarProvider
            events={[weeklyEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={weeklyBuilder.toOccurrence()}
            />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        // The mirror of the end-only case: the recurring payload gates each bound on its
        // own, and a missing end must default to the occurrence's, not to the series'.
        const startDateInput = screen.getByLabelText(/start date/i);
        await user.clear(startDateInput);
        await user.type(startDateInput, '2025-07-02');
        await user.click(screen.getByRole('button', { name: /save/i }));

        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/All events/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        const updated = onEventsChange.mock.lastCall?.[0].find(
          (event: SchedulerEvent) => event.id === weeklyEvent.id,
        )!;
        expect(updated.end).to.equal(weeklyEvent.end);
      });

      it("should keep the untouched start byte-identical when only the end date is edited with scope 'all'", async () => {
        const onEventsChange = vi.fn();

        const { user } = render(
          <EventCalendarProvider
            events={[weeklyEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={weeklyBuilder.toOccurrence()}
            />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        // The dialog shows the series on July 4th; extend only the end to July 5th.
        const endDateInput = screen.getByLabelText(/end date/i);
        await user.clear(endDateInput);
        await user.type(endDateInput, '2025-07-05');
        await user.click(screen.getByRole('button', { name: /save/i }));

        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/All events/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        const updated = onEventsChange.mock.lastCall?.[0].find(
          (event: SchedulerEvent) => event.id === weeklyEvent.id,
        )!;
        // The untouched start must not enter the pattern math: no DTSTART move, no BYDAY realign.
        expect(updated.start).to.equal(weeklyEvent.start);
        expect(updated.rrule).to.deep.equal(weeklyEvent.rrule);
        // The edited end applies as the day the user was looking at, stored as the day after it.
        expect(updated.end).to.equal('2025-07-06');
      });

      it('should delete the occurrence of its displayed day when deleted from another timezone', async () => {
        let deleteRecurringEventSpy;

        const { user } = render(
          <EventCalendarProvider
            events={[weeklyEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            onEventsChange={() => {}}
            displayTimezone="America/New_York"
          >
            <StoreSpy
              Context={SchedulerStoreContext}
              method="deleteRecurringEvent"
              onSpyReady={(sp) => {
                deleteRecurringEventSpy = sp;
              }}
            />

            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={weeklyBuilder.toOccurrence()}
            />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        await user.click(screen.getByRole('button', { name: /delete/i }));

        // An all-day occurrence is identified by the day it is displayed on: July 4th in New York.
        expect(deleteRecurringEventSpy?.mock.calls.length).to.equal(1);
        const payload = deleteRecurringEventSpy.mock.lastCall[0];
        expect(payload.occurrence.start.epochMilliseconds).to.equal(
          createDate('2025-07-04T00:00:00', 'America/New_York').getTime(),
        );
      });

      it("should split the series on its own day with scope 'this and following' from another timezone", async () => {
        const onEventsChange = vi.fn();
        const { user } = render(
          <EventCalendarProvider
            events={[weeklyEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={weeklyBuilder.toOccurrence('2025-07-11')}
            />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        await user.type(screen.getByLabelText(/event title/i), ' renamed');
        await user.click(screen.getByRole('button', { name: /save/i }));
        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/This and following events/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        // The split boundary derives from the displayed day of the occurrence, July 11th: the
        // original series truncates the day before, and the split series starts on the 11th.
        const newEvents: SchedulerEvent[] = onEventsChange.mock.lastCall?.[0];
        const series = newEvents.find((event) => event.id === weeklyEvent.id)!;
        expect(
          toPlainDate(createDate(String((series.rrule as any).until), 'UTC').getTime(), 'UTC'),
        ).toEqualPlainDate('2025-07-10');

        const split = newEvents.find((event) => event.id !== weeklyEvent.id)!;
        expect(split.title).to.equal('Weekly sync renamed');
        expect(split.rrule).to.not.equal(undefined);
        expect(
          toPlainDate(createDate(String(split.start), 'UTC').getTime(), 'UTC'),
        ).toEqualPlainDate('2025-07-11');
      });

      it('should identify an occurrence across a DST transition of its timezone by its displayed day', async () => {
        // A DST-observing event timezone: the series starts in EDT (UTC-4) and the targeted
        // occurrence falls after the 2025-11-02 fall-back (EST, UTC-5). All-day events ignore
        // their timezone: the occurrence is the displayed day.
        const dstBuilder = EventBuilder.new()
          .title('Weekly sync')
          .withDataTimezone('America/New_York')
          .span('2025-10-31', '2025-11-01', { allDay: true })
          .recurrent('WEEKLY')
          .withDisplayTimezone('UTC');
        const dstEvent = dstBuilder.build();

        let deleteRecurringEventSpy;

        const { user } = render(
          <EventCalendarProvider
            events={[dstEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            onEventsChange={() => {}}
            displayTimezone="UTC"
          >
            <StoreSpy
              Context={SchedulerStoreContext}
              method="deleteRecurringEvent"
              onSpyReady={(sp) => {
                deleteRecurringEventSpy = sp;
              }}
            />

            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={dstBuilder.toOccurrence('2025-11-07')}
            />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        await user.click(screen.getByRole('button', { name: /delete/i }));

        // November 7th in UTC, the display timezone, whatever the New York offset.
        expect(deleteRecurringEventSpy?.mock.calls.length).to.equal(1);
        const payload = deleteRecurringEventSpy!.mock.lastCall![0];
        expect(payload.occurrence.start.epochMilliseconds).to.equal(
          createDate('2025-11-07T00:00:00', 'UTC').getTime(),
        );
      });

      it('should keep a series in a DST-observing timezone byte-identical on a rename across the transition', async () => {
        const dstBuilder = EventBuilder.new()
          .title('Weekly sync')
          .withDataTimezone('America/New_York')
          .span('2025-10-31', '2025-11-01', { allDay: true })
          .recurrent('WEEKLY')
          .withDisplayTimezone('UTC');
        const dstEvent = dstBuilder.build();
        const onEventsChange = vi.fn();

        const { user } = render(
          <EventCalendarProvider
            events={[dstEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="UTC"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={dstBuilder.toOccurrence('2025-11-07T05:00:00Z')}
            />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        const titleInput = screen.getByLabelText(/title/i);
        await user.clear(titleInput);
        await user.type(titleInput, 'Renamed weekly');
        await user.click(screen.getByRole('button', { name: /save/i }));

        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/All events/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        const updated = onEventsChange.mock.lastCall?.[0].find(
          (event: SchedulerEvent) => event.id === dstEvent.id,
        )!;
        expect(updated.title).to.equal('Renamed weekly');
        expect(updated.start).to.equal(dstEvent.start);
        expect(updated.end).to.equal(dstEvent.end);
        expect(updated.rrule).to.deep.equal(dstEvent.rrule);
      });

      it('should resend both bounds of a series when the display timezone moved since the form was seeded', async () => {
        let updateRecurringEventSpy;
        const utcBuilder = utcJuly4AllDayBuilder()
          .title('Weekly sync')
          .recurrent('WEEKLY')
          .withDisplayTimezone('UTC');
        const { user, setProps } = render(
          <EventCalendarProvider
            events={[utcBuilder.build()]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="UTC"
            onEventsChange={() => {}}
          >
            <StoreSpy
              Context={SchedulerStoreContext}
              method="updateRecurringEvent"
              onSpyReady={(sp) => {
                updateRecurringEventSpy = sp;
              }}
            />

            <TestEventDialogContent open {...defaultProps} occurrence={utcBuilder.toOccurrence()} />

            <RecurringScopeDialog />
          </EventCalendarProvider>,
        );

        // The form was seeded in UTC; the host moves the display timezone while it is open.
        setProps({ displayTimezone: 'America/New_York' });
        const endDateInput = screen.getByLabelText(/end date/i);
        await user.clear(endDateInput);
        await user.type(endDateInput, '2025-07-05');
        await user.click(screen.getByRole('button', { name: /save/i }));

        // The range was validated as a pair in New York, so the untouched start follows the
        // edited end instead of keeping its UTC instant next to a New York end.
        const payload = updateRecurringEventSpy!.mock.lastCall![0];
        expect(payload.changes.start).toEqualDateTime('2025-07-04T04:00:00.000Z'); // July 4th 00:00 EDT
        expect(payload.changes.end).toEqualDateTime('2025-07-06T04:00:00.000Z'); // July 6th 00:00 EDT
      });

      it('should build a preset on the stored start when only the display timezone moved', async () => {
        // Friday 23:30 in New York is Saturday in Honolulu once re-read there; the untouched
        // start is not resent, so the preset stays on the stored Friday.
        const { user, setProps, event, onEventsChange } = renderCrossTimezoneDialog(
          EventBuilder.new()
            .title('Late call')
            .withDataTimezone('America/New_York')
            .span('2025-05-30T23:30:00', '2025-05-30T23:45:00'),
          'America/New_York',
        );

        setProps({ displayTimezone: 'Pacific/Honolulu' });
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: 'Repeats weekly on Friday' }));
        await user.click(screen.getByRole('button', { name: /save/i }));

        const updated = onEventsChange.mock.lastCall![0].find(
          (item: SchedulerEvent) => item.id === event.id,
        );
        expect(updated.start).to.equal('2025-05-30T23:30:00');
        expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=FR');
      });

      it('should label each weekday once when the timezone skips a day of the week', async () => {
        // Pacific/Apia skips Friday, December 30th, 2011.
        const { user } = renderCrossTimezoneDialog(
          EventBuilder.new()
            .title('Standup')
            .withDataTimezone('Pacific/Apia')
            .span('2011-12-28T09:00:00', '2011-12-28T09:30:00'),
          'Pacific/Apia',
          { visibleDate: createDate('2011-12-28T12:00:00', 'Pacific/Apia') },
        );

        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(
          await screen.findByRole('option', { name: 'Repeats weekly on Wednesday' }),
        );

        expect(screen.getAllByRole('checkbox', { name: 'Friday' })).to.have.length(1);
        expect(screen.getAllByRole('checkbox', { name: 'Saturday' })).to.have.length(1);
      });

      it('should re-anchor the weekday of a picked preset when the start is edited afterwards', async () => {
        const { user, event, onEventsChange } = renderCrossTimezoneDialog(
          lateCallBuilder(),
          'America/New_York',
        );

        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: 'Repeats weekly on Friday' }));
        expect(screen.getByRole('checkbox', { name: /friday/i })).to.have.property('checked', true);

        // Thursday 10:00 in New York is Thursday 14:00 UTC.
        await user.click(screen.getByRole('tab', { name: /general/i }));
        await user.clear(screen.getByLabelText(/start time/i));
        await user.type(screen.getByLabelText(/start time/i), '10:00');
        await user.clear(screen.getByLabelText(/end time/i));
        await user.type(screen.getByLabelText(/end time/i), '11:00');
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));

        expect(screen.getByRole('checkbox', { name: /thursday/i })).to.have.property(
          'checked',
          true,
        );
        // The checked weekday is the pin: the save rebuilds the preset from the start anyway.
        expect(screen.getByRole('checkbox', { name: /friday/i })).to.have.property(
          'checked',
          false,
        );
        await user.click(screen.getByRole('button', { name: /save/i }));

        const updated = onEventsChange.mock.lastCall![0].find(
          (item: SchedulerEvent) => item.id === event.id,
        );
        expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=TH');
      });

      it('should re-anchor the day of month of a picked preset when the start is edited afterwards', async () => {
        const { user, onEventsChange } = renderCrossTimezoneDialog(
          lateCallBuilder(),
          'America/New_York',
        );

        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: 'Repeats monthly on day 4' }));

        // July 10 20:00 in New York is July 11 00:00 UTC.
        await user.click(screen.getByRole('tab', { name: /general/i }));
        await user.clear(screen.getByLabelText(/start date/i));
        await user.type(screen.getByLabelText(/start date/i), '2025-07-10');
        await user.clear(screen.getByLabelText(/end date/i));
        await user.type(screen.getByLabelText(/end date/i), '2025-07-10');
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));

        expect(screen.getByRole('combobox', { name: /recurrence/i }).textContent).to.equal(
          'Repeats monthly on day 11',
        );
        await user.click(screen.getByRole('button', { name: /save/i }));

        const updated = onEventsChange.mock.lastCall![0][0];
        expect(updated.rrule).to.equal('FREQ=MONTHLY;BYMONTHDAY=11');
      });

      it('should keep a custom rule as picked when the start is edited afterwards', async () => {
        const { user, onEventsChange } = renderCrossTimezoneDialog(
          lateCallBuilder(),
          'America/New_York',
        );

        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: /custom/i }));
        await user.click(screen.getByRole('checkbox', { name: /monday/i }));

        await user.click(screen.getByRole('tab', { name: /general/i }));
        await user.clear(screen.getByLabelText(/start time/i));
        await user.type(screen.getByLabelText(/start time/i), '10:00');
        await user.clear(screen.getByLabelText(/end time/i));
        await user.type(screen.getByLabelText(/end time/i), '11:00');
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));

        // The pick stands: no Thursday added, no day removed.
        expect(screen.getByRole('checkbox', { name: /monday/i })).to.have.property('checked', true);
        expect(screen.getByRole('checkbox', { name: /thursday/i })).to.have.property(
          'checked',
          false,
        );
        await user.click(screen.getByRole('button', { name: /save/i }));

        const updated = onEventsChange.mock.lastCall![0][0];
        expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=MO');
      });

      it('should anchor a rule added to a non-recurring event on its data-timezone weekday', async () => {
        const onEventsChange = vi.fn();
        // A UTC all-day Friday viewed from New York, where it shows on Thursday.
        const fridayBuilder = utcJuly4AllDayBuilder()
          .title('Independence day')
          .withDisplayTimezone('America/New_York');
        const fridayEvent = fridayBuilder.build();

        const { user } = render(
          <EventCalendarProvider
            events={[fridayEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={fridayBuilder.toOccurrence()}
            />
          </EventCalendarProvider>,
        );

        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: /repeats weekly/i }));
        await user.click(screen.getByRole('button', { name: /save/i }));

        // The rule is expressed in UTC, where the untouched start is a Friday: the preset reads
        // "weekly on Friday" and the series keeps showing on Thursdays in New York.
        const updated = onEventsChange.mock.lastCall?.[0].find(
          (event: SchedulerEvent) => event.id === fridayEvent.id,
        )!;
        expect(updated.start).to.equal(fridayEvent.start);
        expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=FR');
      });

      it('should anchor a rule added to a non-recurring event on the edited start when the edit moves its data-timezone weekday', async () => {
        const onEventsChange = vi.fn();
        // A UTC event on Friday July 4th at 00:00, displayed on Thursday at 20:00 in New York.
        const lateCallBuilder = EventBuilder.new()
          .title('Late call')
          .withDataTimezone('UTC')
          .span('2025-07-04T00:00:00', '2025-07-04T01:00:00')
          .withDisplayTimezone('America/New_York');
        const lateCallEvent = lateCallBuilder.build();

        const { user } = render(
          <EventCalendarProvider
            events={[lateCallEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={lateCallBuilder.toOccurrence()}
            />
          </EventCalendarProvider>,
        );

        // Still Thursday as displayed, but Thursday 14:00 UTC instead of Friday 00:00 UTC.
        await user.clear(screen.getByLabelText(/start time/i));
        await user.type(screen.getByLabelText(/start time/i), '10:00');
        await user.clear(screen.getByLabelText(/end time/i));
        await user.type(screen.getByLabelText(/end time/i), '11:00');
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        // The presets follow the edited start: the tab offers the same rule the save stores.
        expect(
          await screen.findByRole('option', { name: 'Repeats monthly on day 3' }),
        ).not.to.equal(null);
        await user.click(screen.getByRole('option', { name: 'Repeats weekly on Thursday' }));
        await user.click(screen.getByRole('button', { name: /save/i }));

        const updated = onEventsChange.mock.lastCall?.[0].find(
          (event: SchedulerEvent) => event.id === lateCallEvent.id,
        )!;
        expect(createDate(updated.start, 'UTC')).toEqualDateTime(
          createDate('2025-07-03T14:00:00', 'UTC'),
        );
        // Built on the new start, not the Friday the stored one fell on.
        expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=TH');
      });

      it('should resend a bound the editing snapshot moved while its persist is still pending', async () => {
        const event = EventBuilder.new()
          .title('Running')
          .withDataTimezone('UTC')
          .span('2025-05-26T10:00:00', '2025-05-26T11:00:00')
          .build();
        const persistCalls: { updated: SchedulerEvent[] }[] = [];
        const dataSource = {
          getEvents: async () => [event],
          persistEvents: (params: { updated: SchedulerEvent[] }) => {
            persistCalls.push(params);
            // The host never answers within the test: every write stays in flight.
            return new Promise<{ success: boolean }>(() => {});
          },
        };
        let store: AnyEventCalendarStore;
        const resizedEnd = createDate('2025-05-26T16:00:00', 'UTC');
        // The snapshot after the resize, as the store hands it to the dialog.
        const resizedOccurrence = EventBuilder.new()
          .id(event.id)
          .title(event.title)
          .withDataTimezone('UTC')
          .span('2025-05-26T10:00:00', '2025-05-26T16:00:00')
          .toOccurrence();

        const { user } = render(
          <EventCalendarProvider
            {...({
              dataSource,
              storeFeatures: { recurringEvents: schedulerRecurringEventsPlugin },
            } as {})}
            resources={resources}
            storeClass={EventCalendarPremiumStore}
          >
            <SchedulerStoreRunner<AnyEventCalendarStore>
              context={SchedulerStoreContext}
              onMount={(mountedStore) => {
                store = mountedStore;
                (mountedStore as any).lazyLoading.queueDataFetchForRange(
                  { start: Date.UTC(2025, 4, 26), end: Date.UTC(2025, 4, 26) },
                  true,
                );
              }}
            />
            <TestEventDialogContent open {...defaultProps} occurrence={resizedOccurrence} />
          </EventCalendarProvider>,
        );

        await waitFor(() => expect(store.state.eventIdList).to.have.length(1));
        // The resize, as the drop target commits it from the armed state: the write goes out,
        // the stored model keeps 11:00 until the host answers.
        await act(async () => {
          store.startEditing(resizedOccurrence, 'edit');
          store.updateEvent({ id: event.id, end: resizedEnd });
          store.setEditingOccurrenceTimes({ end: resizedEnd });
        });
        await waitFor(() => expect(persistCalls).to.have.length(1));

        await user.clear(screen.getByLabelText(/event title/i));
        await user.type(screen.getByLabelText(/event title/i), 'Renamed');
        await user.click(screen.getByRole('button', { name: /save/i }));

        await waitFor(() => expect(persistCalls).to.have.length(2));
        const renamed = persistCalls[1].updated[0];
        expect(renamed.title).to.equal('Renamed');
        // Without the end, the write would carry the stale 11:00 and undo the resize.
        expect(createDate(renamed.end, 'UTC')).toEqualDateTime(resizedEnd);
      });

      it('should keep a bound the host moved while the dialog is open', async () => {
        const builder = EventBuilder.new()
          .id('meeting')
          .title('Meeting')
          .withDataTimezone('UTC')
          .span('2025-05-26T10:00:00', '2025-05-26T11:00:00');
        const event = builder.build();
        const occurrence = builder.toOccurrence();
        const movedEvent = EventBuilder.new()
          .id('meeting')
          .title('Meeting')
          .withDataTimezone('UTC')
          .span('2025-05-26T10:00:00', '2025-05-26T12:00:00')
          .build();
        const onEventsChange = vi.fn();

        const { user, setProps } = render(
          <EventCalendarProvider
            events={[event]}
            resources={resources}
            storeClass={PremiumTestStore}
            onEventsChange={onEventsChange}
          >
            <SchedulerStoreRunner<AnyEventCalendarStore>
              context={SchedulerStoreContext}
              onMount={(store) => store.startEditing(occurrence, 'edit')}
            />
            <TestEventDialogContent open {...defaultProps} occurrence={occurrence} />
          </EventCalendarProvider>,
        );
        // The host moves the end while the dialog shows the 11:00 snapshot.
        setProps({ events: [movedEvent] });

        await user.clear(screen.getByLabelText(/event title/i));
        await user.type(screen.getByLabelText(/event title/i), 'Renamed');
        await user.click(screen.getByRole('button', { name: /save/i }));

        const updated = onEventsChange.mock.lastCall![0].find(
          (item: SchedulerEvent) => item.id === 'meeting',
        );
        expect(updated.title).to.equal('Renamed');
        expect(updated.end).to.equal(movedEvent.end);
      });

      it('should validate an edited bound against the one the host moved while the dialog is open', async () => {
        const builder = EventBuilder.new()
          .id('meeting')
          .title('Meeting')
          .withDataTimezone('UTC')
          .withDisplayTimezone('UTC')
          .span('2025-05-26T10:00:00', '2025-05-26T11:00:00');
        const event = builder.build();
        const occurrence = builder.toOccurrence();
        const shortenedEvent = EventBuilder.new()
          .id('meeting')
          .title('Meeting')
          .withDataTimezone('UTC')
          .span('2025-05-26T10:00:00', '2025-05-26T10:15:00')
          .build();
        const onEventsChange = vi.fn();

        const { user, setProps } = render(
          <EventCalendarProvider
            events={[event]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="UTC"
            onEventsChange={onEventsChange}
          >
            <SchedulerStoreRunner<AnyEventCalendarStore>
              context={SchedulerStoreContext}
              onMount={(store) => store.startEditing(occurrence, 'edit')}
            />
            <TestEventDialogContent open {...defaultProps} occurrence={occurrence} />
          </EventCalendarProvider>,
        );
        // The host shortens the event to 10:15 while the dialog still shows 11:00.
        setProps({ events: [shortenedEvent] });

        // 10:30 is before the stored end, whatever the snapshot says.
        await user.clear(screen.getByLabelText(/start time/i));
        await user.type(screen.getByLabelText(/start time/i), '10:30');
        await user.click(screen.getByRole('button', { name: /save/i }));

        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(screen.getDescriptionOf(screen.getByLabelText(/end time/i)).textContent).to.match(
          /end time.*after.*start time/i,
        );
      });

      it("should call updateRecurringEvent with scope 'only-this' and include rrule if modified on Submit", async () => {
        let updateRecurringEventSpy, selectRecurringEventScopeSpy;
        const containerRef = React.createRef<HTMLDivElement>();

        const { user } = render(
          <React.Fragment>
            <div ref={containerRef} />
            <EventCalendarProvider
              events={[originalRecurringEvent]}
              resources={resources}
              storeClass={PremiumTestStore}
              onEventsChange={() => {}}
            >
              <StoreSpy
                Context={SchedulerStoreContext}
                method="updateRecurringEvent"
                onSpyReady={(sp) => {
                  updateRecurringEventSpy = sp;
                }}
              />
              <StoreSpy
                Context={SchedulerStoreContext}
                method="selectRecurringEventScope"
                onSpyReady={(sp) => {
                  selectRecurringEventScopeSpy = sp;
                }}
              />

              <TestEventDialogContent
                open
                {...defaultProps}
                occurrence={originalRecurringEventOccurrence}
              />

              <RecurringScopeDialog />
            </EventCalendarProvider>
          </React.Fragment>,
        );
        // We update the recurrence from daily to weekly
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: /repeats weekly/i }));
        await user.click(screen.getByRole('button', { name: /save/i }));

        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/Only this event/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        expect(updateRecurringEventSpy?.mock.calls.length).to.equal(1);
        const openPayload = updateRecurringEventSpy.mock.lastCall?.[0];

        expect(openPayload.changes.id).to.equal(originalRecurringEvent.id);
        expect(openPayload.changes.title).to.equal(originalRecurringEventOccurrence.title);
        expect(openPayload.changes.description).to.equal(
          originalRecurringEventOccurrence.description,
        );
        expect(openPayload.changes.allDay).to.equal(originalRecurringEventOccurrence.allDay);
        expect(openPayload.changes.rrule).to.deep.equal({
          freq: 'WEEKLY',
          interval: 1,
          byDay: ['WE'],
        });
        expect(selectRecurringEventScopeSpy?.mock.calls.length).to.equal(1);
        expect(selectRecurringEventScopeSpy?.mock.lastCall?.[0]).to.equal('only-this');
      });

      it('should call updateRecurringEvent with scope "this-and-following" and send rrule as undefined when "no repeat" is selected on Submit', async () => {
        let updateRecurringEventSpy, selectRecurringEventScopeSpy;
        const containerRef = React.createRef<HTMLDivElement>();

        const { user } = render(
          <React.Fragment>
            <div ref={containerRef} />
            <EventCalendarProvider
              events={[originalRecurringEvent]}
              resources={resources}
              storeClass={PremiumTestStore}
              onEventsChange={() => {}}
            >
              <StoreSpy
                Context={SchedulerStoreContext}
                method="updateRecurringEvent"
                onSpyReady={(sp) => {
                  updateRecurringEventSpy = sp;
                }}
              />
              <StoreSpy
                Context={SchedulerStoreContext}
                method="selectRecurringEventScope"
                onSpyReady={(sp) => {
                  selectRecurringEventScopeSpy = sp;
                }}
              />

              <TestEventDialogContent
                open
                {...defaultProps}
                occurrence={originalRecurringEventOccurrence}
              />

              <RecurringScopeDialog />
            </EventCalendarProvider>
          </React.Fragment>,
        );

        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: /don.?t repeat/i }));
        await user.click(screen.getByRole('button', { name: /save/i }));

        await screen.findByText(/Apply this change to:/i);
        await user.click(screen.getByText(/This and following events/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        expect(updateRecurringEventSpy?.mock.calls.length).to.equal(1);
        const openPayload = updateRecurringEventSpy.mock.lastCall?.[0];

        expect(openPayload.changes.id).to.equal(originalRecurringEvent.id);
        expect(openPayload.changes.rrule).to.equal(undefined);

        expect(selectRecurringEventScopeSpy?.mock.calls.length).to.equal(1);
        expect(selectRecurringEventScopeSpy?.mock.lastCall?.[0]).to.equal('this-and-following');
      });

      describe('Deletion', () => {
        it('should not delete anything if the user cancels the scope dialog', async () => {
          const onEventsChange = vi.fn();
          let selectRecurringEventScopeSpy;

          const { user } = render(
            <EventCalendarProvider
              events={[originalRecurringEvent]}
              onEventsChange={onEventsChange}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <StoreSpy
                Context={SchedulerStoreContext}
                method="selectRecurringEventScope"
                onSpyReady={(sp) => {
                  selectRecurringEventScopeSpy = sp;
                }}
              />

              <TestEventDialogContent
                open
                {...defaultProps}
                occurrence={originalRecurringEventOccurrence}
              />

              <RecurringScopeDialog />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('button', { name: /delete event/i }));
          await screen.findByText(/Apply this change to:/i);
          await user.click(screen.getByText(/All events/i));
          await user.click(screen.getByRole('button', { name: /Cancel/i }));

          expect(selectRecurringEventScopeSpy?.mock.lastCall?.[0]).to.equal(null);
          expect(onEventsChange.mock.calls.length).to.equal(0);
        });

        it("should delete the whole series with scope 'all' on Confirm", async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[originalRecurringEvent]}
              onEventsChange={onEventsChange}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent
                open
                {...defaultProps}
                occurrence={originalRecurringEventOccurrence}
              />

              <RecurringScopeDialog />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('button', { name: /delete event/i }));
          await screen.findByText(/Apply this change to:/i);
          await user.click(screen.getByText(/All events/i));
          await user.click(screen.getByRole('button', { name: /Confirm/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          expect(onEventsChange.mock.lastCall?.[0]).to.deep.equal([]);
        });

        it("should delete only the selected occurrence with scope 'only-this' on Confirm", async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[originalRecurringEvent]}
              onEventsChange={onEventsChange}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent
                open
                {...defaultProps}
                occurrence={originalRecurringEventOccurrence}
              />

              <RecurringScopeDialog />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('button', { name: /delete event/i }));
          await screen.findByText(/Apply this change to:/i);
          await user.click(screen.getByText(/Only this event/i));
          await user.click(screen.getByRole('button', { name: /Confirm/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updatedEvents = onEventsChange.mock.lastCall?.[0];
          expect(updatedEvents).to.have.length(1);
          expect(updatedEvents[0].exDates).to.have.length(1);
        });

        it("should truncate the series with scope 'this-and-following' on Confirm", async () => {
          const onEventsChange = vi.fn();
          const laterOccurrence = EventBuilder.new()
            .id(originalRecurringEvent.id)
            .title(originalRecurringEvent.title)
            .description(originalRecurringEvent.description)
            .span(originalRecurringEvent.start, originalRecurringEvent.end)
            .recurrent('DAILY')
            .toOccurrence('2025-06-13T10:00:00Z');

          const { user } = render(
            <EventCalendarProvider
              events={[originalRecurringEvent]}
              onEventsChange={onEventsChange}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} occurrence={laterOccurrence} />

              <RecurringScopeDialog />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('button', { name: /delete event/i }));
          await screen.findByText(/Apply this change to:/i);
          await user.click(screen.getByText(/This and following events/i));
          await user.click(screen.getByRole('button', { name: /Confirm/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updatedEvents = onEventsChange.mock.lastCall?.[0];
          expect(updatedEvents).to.have.length(1);
          expect(updatedEvents[0].rrule.until).not.to.equal(undefined);
        });
      });

      describe('Recurrence Custom behavior', () => {
        async function openCustomMonthly(user: ReturnType<typeof render>['user']) {
          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          const repeatGroup = screen.getByRole('group', { name: /repeat/i });
          await user.click(within(repeatGroup).getByRole('combobox'));
          await user.click(await screen.findByRole('option', { name: /months/i }));
        }

        it('should render recurrence fields as disabled when not recurrent', async () => {
          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));

          expect(screen.getByRole('combobox', { name: /recurrence/i })).to.not.equal(null);

          // MUI FormControl with disabled disables the child inputs
          const repeatFieldset = screen.getByRole('group', { name: /repeat/i });
          const intervalInput = within(repeatFieldset).getByRole('spinbutton');
          expect(intervalInput).to.have.attribute('disabled');
          const freqCombobox = within(repeatFieldset).getByRole('combobox');
          expect(freqCombobox).to.have.attribute('aria-disabled', 'true');
        });

        it('should enable recurrence fields when a preset is selected', async () => {
          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /repeats daily/i }));

          // Selecting a preset enables the fields (only null/no-repeat disables them)
          const repeatFieldset = screen.getByRole('group', { name: /repeat/i });
          const intervalInput = within(repeatFieldset).getByRole('spinbutton');
          expect(intervalInput).not.to.have.attribute('disabled');
          const freqCombobox = within(repeatFieldset).getByRole('combobox');
          expect(freqCombobox).not.to.have.attribute('aria-disabled');
        });

        it('should enable recurrence fields when selecting the custom repeat rule option', async () => {
          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom repeat rule/i }));

          // MUI FormControl without disabled renders enabled child inputs
          const repeatFieldset = screen.getByRole('group', { name: /repeat/i });
          const intervalInput = within(repeatFieldset).getByRole('spinbutton');
          expect(intervalInput).not.to.have.attribute('disabled');
          const freqCombobox = within(repeatFieldset).getByRole('combobox');
          expect(freqCombobox).not.to.have.attribute('aria-disabled');
        });

        it('should give the "After" count input and "Until" date input accessible names', async () => {
          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom repeat rule/i }));

          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          const countInput = within(endsFieldset).getByRole('spinbutton', { name: /after/i });
          expect(countInput).to.not.equal(null);
          const describedById = countInput.getAttribute('aria-describedby');
          expect(describedById).to.not.equal(null);
          expect(endsFieldset.querySelector(`[id="${describedById}"]`)?.textContent).to.equal(
            'times',
          );

          const untilDate = endsFieldset.querySelector(
            'input[type="date"]',
          ) as HTMLInputElement | null;
          expect(untilDate).to.not.equal(null);
          const untilLabelledBy = untilDate!.getAttribute('aria-labelledby');
          expect(untilLabelledBy).to.not.equal(null);
          expect(endsFieldset.querySelector(`[id="${untilLabelledBy}"]`)?.textContent).to.equal(
            'Until',
          );
        });

        it('should default the "Until" date of an all-day event to its last day', async () => {
          const builder = EventBuilder.new()
            .title('Holiday')
            .span('2025-07-04', '2025-07-05', { allDay: true });
          const { user } = render(
            <EventCalendarProvider
              events={[builder.build()]}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom repeat rule/i }));

          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          await user.click(within(endsFieldset).getByText('Until'));

          const untilDate = endsFieldset.querySelector('input[type="date"]') as HTMLInputElement;
          expect(untilDate.value).to.equal('2025-07-04');
        });

        it('should submit custom recurrence with Ends: after', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          // Every: set interval = 2
          const repeatGroup = screen.getByRole('group', { name: /repeat/i });
          const intervalInput = within(repeatGroup).getByRole('spinbutton');
          await user.click(intervalInput);
          await user.keyboard('{Control>}a{/Control}2');

          // Frequency: weeks
          const freqCombo = within(repeatGroup).getByRole('combobox');
          await user.click(freqCombo);
          await user.click(await screen.findByRole('option', { name: /weeks/i }));

          // Ends: select "After"
          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          const afterRadio = within(endsFieldset).getByText('After');
          await user.click(afterRadio);

          // Set count = 5
          const countInput = within(endsFieldset).getByRole('spinbutton');
          await user.click(countInput);
          await user.keyboard('{Control>}a{/Control}5');

          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.calls[0][0][0];

          expect(updated.rrule).to.equal('FREQ=WEEKLY;INTERVAL=2;COUNT=5');
        });

        [
          { field: 'interval', name: '0', keys: '0', value: '0' },
          { field: 'interval', name: '1.5', keys: '1.5', value: '1.5' },
          { field: 'interval', name: '-1', keys: '-1', value: '-1' },
          { field: 'interval', name: 'empty', keys: '{Backspace}', value: '' },
          { field: 'count', name: '0', keys: '0', value: '0' },
          { field: 'count', name: '1.5', keys: '1.5', value: '1.5' },
          { field: 'count', name: '-1', keys: '-1', value: '-1' },
          { field: 'count', name: 'empty', keys: '{Backspace}', value: '' },
        ].forEach(({ field, name, keys, value }) => {
          it(`should not submit a custom recurrence with the ${field} ${name}`, async () => {
            const onEventsChange = vi.fn();

            const { user } = render(
              <EventCalendarProvider
                events={[DEFAULT_EVENT]}
                resources={resources}
                onEventsChange={onEventsChange}
                storeClass={PremiumTestStore}
              >
                <TestEventDialogContent open {...defaultProps} />
              </EventCalendarProvider>,
            );

            await user.click(screen.getByRole('tab', { name: /recurrence/i }));
            await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
            await user.click(await screen.findByRole('option', { name: /custom/i }));
            const endsFieldset = screen.getByRole('group', { name: /ends/i });
            await user.click(within(endsFieldset).getByText('After'));

            const group =
              field === 'count' ? endsFieldset : screen.getByRole('group', { name: /repeat/i });
            const input = within(group).getByRole('spinbutton') as HTMLInputElement;
            await user.click(input);
            await user.keyboard(`{Control>}a{/Control}${keys}`);
            expect(input.value).to.equal(value);

            await user.click(screen.getByRole('button', { name: /save/i }));
            expect(onEventsChange.mock.calls.length).to.equal(0);
            expect(input.validity.valid).to.equal(false);

            await user.click(input);
            await user.keyboard('{Control>}a{/Control}{Backspace}3');
            await user.click(screen.getByRole('button', { name: /save/i }));
            expect(onEventsChange.mock.calls.length).to.equal(1);
            expect(onEventsChange.mock.calls[0][0][0].rrule).to.equal(
              field === 'count' ? 'FREQ=WEEKLY;COUNT=3' : 'FREQ=WEEKLY;INTERVAL=3;COUNT=1',
            );
          });
        });

        it('should submit custom recurrence with Ends: never', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          // Every: set interval = 2, frequency = months
          const repeatGroup = screen.getByRole('group', { name: /repeat/i });
          const intervalInput = within(repeatGroup).getByRole('spinbutton');
          await user.click(intervalInput);
          await user.keyboard('{Control>}a{/Control}2');

          const freqCombo = within(repeatGroup).getByRole('combobox');
          await user.click(freqCombo);
          await user.click(await screen.findByRole('option', { name: /months/i }));

          // Ends: keep Never (default)
          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          // MUI Radio uses native radio inputs, not aria-checked
          const neverRadio = within(endsFieldset).getByRole('radio', {
            name: /never/i,
          }) as HTMLInputElement;
          expect(neverRadio.checked).to.equal(true);

          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.calls[0][0][0];

          // DEFAULT_EVENT is 2025-05-26, so byMonthDay defaults to [26]
          expect(updated.rrule).to.equal('FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=26');
        });

        it('should submit custom recurrence with Ends: until and selected date', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          // Every: set interval = 3, frequency = years
          const repeatGroup = screen.getByRole('group', { name: /repeat/i });
          const intervalInput = within(repeatGroup).getByRole('spinbutton');
          await user.click(intervalInput);
          await user.keyboard('{Control>}a{/Control}3');

          const freqCombo = within(repeatGroup).getByRole('combobox');
          await user.click(freqCombo);
          await user.click(await screen.findByRole('option', { name: /years/i }));

          // Ends: "Until" and date 2025-07-20
          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          const untilRadio = within(endsFieldset).getByRole('radio', { name: /until/i });
          await user.click(untilRadio);
          // In MUI, the date input is a sibling TextField, not inside the label
          const dateInput = endsFieldset.querySelector('input[type="date"]') as HTMLInputElement;
          await user.click(dateInput);
          await user.clear(dateInput);
          await user.type(dateInput, '2025-07-20');

          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.calls[0][0][0];

          expect(updated.rrule).to.equal('FREQ=YEARLY;INTERVAL=3;UNTIL=20250720T235959Z');
        });

        it('should pre-fill "Until" with the end of the event\'s last day in its own timezone', async () => {
          // The pre-filled day is the event's own May 26, not the Tokyo midnight read in
          // New York (May 25).
          const { user, onEventsChange } = renderCrossTimezoneDialog(
            runningInNewYorkBuilder(),
            'Asia/Tokyo',
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));
          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          await user.click(within(endsFieldset).getByRole('radio', { name: /until/i }));

          const dateInput = endsFieldset.querySelector('input[type="date"]') as HTMLInputElement;
          expect(dateInput.value).to.equal('2025-05-26');
          await user.click(screen.getByRole('button', { name: /save/i }));

          const updated = onEventsChange.mock.calls[0][0][0];
          expect(updated.rrule).to.equal('FREQ=WEEKLY;UNTIL=20250527T035959Z');
        });

        it('should pre-fill "Until" with the edited end day in the event timezone', async () => {
          // June 2 20:30 in Tokyo is June 2 07:30 in New York.
          const { user, onEventsChange } = renderCrossTimezoneDialog(
            runningInNewYorkBuilder(),
            'Asia/Tokyo',
          );

          await user.clear(screen.getByLabelText(/end date/i));
          await user.type(screen.getByLabelText(/end date/i), '2025-06-02');
          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));
          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          await user.click(within(endsFieldset).getByRole('radio', { name: /until/i }));

          const dateInput = endsFieldset.querySelector('input[type="date"]') as HTMLInputElement;
          expect(dateInput.value).to.equal('2025-06-02');
          await user.click(screen.getByRole('button', { name: /save/i }));

          const updated = onEventsChange.mock.calls[0][0][0];
          expect(updated.rrule).to.equal('FREQ=WEEKLY;UNTIL=20250603T035959Z');
        });

        it('should pre-fill "Until" with the last day of the edited all-day event', async () => {
          // An all-day event is the same dates in every timezone: the series ends on July 5.
          const { user, onEventsChange } = renderCrossTimezoneDialog(
            utcJuly4AllDayBuilder().title('Holiday'),
            'America/New_York',
          );

          await user.clear(screen.getByLabelText(/end date/i));
          await user.type(screen.getByLabelText(/end date/i), '2025-07-05');
          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));
          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          await user.click(within(endsFieldset).getByRole('radio', { name: /until/i }));

          const dateInput = endsFieldset.querySelector('input[type="date"]') as HTMLInputElement;
          expect(dateInput.value).to.equal('2025-07-05');
          await user.click(screen.getByRole('button', { name: /save/i }));

          // Written as a date, like the start of the all-day series.
          const updated = onEventsChange.mock.calls[0][0][0];
          expect(updated.rrule).to.equal('FREQ=WEEKLY;UNTIL=20250705');
        });

        describe('on a day whose last hour a DST transition repeats', () => {
          // Santiago leaves summer time at the end of April 4th, 2026, when 24:00 becomes 23:00.
          // The event is stored as instants, in the default timezone of the system.
          async function renderSantiagoSystemDialog(start: string, end: string) {
            setSystemTimezone('America/Santiago');
            const { user, onEventsChange } = renderCrossTimezoneDialog(
              EventBuilder.new().title('Run').span(start, end),
              'default',
            );
            await user.click(screen.getByRole('tab', { name: /recurrence/i }));
            await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
            await user.click(await screen.findByRole('option', { name: /custom/i }));
            return { user, onEventsChange };
          }

          it.skipIf(!isJSDOM)(
            'should pre-fill "Until" with the later 23:59:59.999 of the last day',
            async () => {
              const { user, onEventsChange } = await renderSantiagoSystemDialog(
                '2026-04-04T14:00:00Z',
                '2026-04-04T15:00:00Z',
              );
              const endsFieldset = screen.getByRole('group', { name: /ends/i });
              await user.click(within(endsFieldset).getByRole('radio', { name: /until/i }));
              const dateInput = endsFieldset.querySelector(
                'input[type="date"]',
              ) as HTMLInputElement;
              expect(dateInput.value).to.equal('2026-04-04');
              await user.click(screen.getByRole('button', { name: /save/i }));

              const updated = onEventsChange.mock.calls[0][0][0];
              expect(updated.rrule).to.equal('FREQ=WEEKLY;UNTIL=20260405T035959Z');
            },
          );

          it.skipIf(!isJSDOM)(
            'should end the series on the later 23:59:59.999 of the "Until" day',
            async () => {
              // On April 3rd, so that the pre-filled day differs from the typed one.
              const { user, onEventsChange } = await renderSantiagoSystemDialog(
                '2026-04-03T14:00:00Z',
                '2026-04-03T15:00:00Z',
              );
              const endsFieldset = screen.getByRole('group', { name: /ends/i });
              await user.click(within(endsFieldset).getByRole('radio', { name: /until/i }));
              const dateInput = endsFieldset.querySelector(
                'input[type="date"]',
              ) as HTMLInputElement;
              await user.clear(dateInput);
              await user.type(dateInput, '2026-04-04');
              await user.click(screen.getByRole('button', { name: /save/i }));

              const updated = onEventsChange.mock.calls[0][0][0];
              expect(updated.rrule).to.equal('FREQ=WEEKLY;UNTIL=20260405T035959Z');
            },
          );
        });

        it('should pre-fill the "Until" input with the stored day in the event timezone', async () => {
          // A New York rule ending on July 20 opened from Tokyo, where that instant is July 21.
          const { user } = renderCrossTimezoneDialog(
            runningInNewYorkBuilder().rrule({ freq: 'WEEKLY', until: '2025-07-20T23:59:59' }),
            'Asia/Tokyo',
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          const dateInput = endsFieldset.querySelector('input[type="date"]') as HTMLInputElement;
          expect(dateInput.value).to.equal('2025-07-20');
        });

        it('should end the series at the end of the "Until" day in the event timezone', async () => {
          // The rule lives in the event's timezone, so the chosen day is a New York day even
          // though the calendar is displayed in Tokyo.
          const { user, onEventsChange } = renderCrossTimezoneDialog(
            runningInNewYorkBuilder(),
            'Asia/Tokyo',
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          await user.click(within(endsFieldset).getByRole('radio', { name: /until/i }));
          const dateInput = endsFieldset.querySelector('input[type="date"]') as HTMLInputElement;
          await user.click(dateInput);
          await user.clear(dateInput);
          await user.type(dateInput, '2025-07-20');

          await user.click(screen.getByRole('button', { name: /save/i }));

          // The end of July 20 in New York.
          const updated = onEventsChange.mock.calls[0][0][0];
          expect(updated.rrule).to.equal('FREQ=WEEKLY;UNTIL=20250721T035959Z');
        });

        it('should block saving a custom recurrence with Ends: until and no date', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          await user.click(within(endsFieldset).getByRole('radio', { name: /until/i }));
          const dateInput = endsFieldset.querySelector('input[type="date"]') as HTMLInputElement;
          await user.clear(dateInput);

          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(0);
          // The failing field lives in the Recurrence tab, so it must stay visible.
          expect(screen.getByRole('tabpanel', { name: /recurrence/i })).not.to.have.attribute(
            'hidden',
          );
        });

        it('should block a programmatic submit when the Ends until date is invalid', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          const endsFieldset = screen.getByRole('group', { name: /ends/i });
          await user.click(within(endsFieldset).getByRole('radio', { name: /until/i }));
          const dateInput = endsFieldset.querySelector('input[type="date"]') as HTMLInputElement;
          await user.clear(dateInput);

          // Bypass the native `required` so the form-store validator is what blocks.
          fireEvent.submit(screen.getByRole('button', { name: /save/i }).closest('form')!);
          await waitFor(() => expect(dateInput).to.have.attribute('aria-invalid', 'true'));

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(screen.getByRole('tabpanel', { name: /recurrence/i })).not.to.have.attribute(
            'hidden',
          );
          expect(document.activeElement).to.equal(dateInput);
        });

        it('should keep the Recurrence tab visible when a recurrence control is natively invalid', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          // `min: 1` makes the value 0 natively invalid, but the change handler keeps it.
          const repeatGroup = screen.getByRole('group', { name: /repeat/i });
          const intervalInput = within(repeatGroup).getByRole('spinbutton');
          await user.click(intervalInput);
          await user.keyboard('{Control>}a{/Control}0');

          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(0);
          expect(screen.getByRole('tabpanel', { name: /recurrence/i })).not.to.have.attribute(
            'hidden',
          );
        });

        it('should submit custom weekly with selected weekdays', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          const repeatGroup = screen.getByRole('group', { name: /repeat/i });
          const freqCombo = within(repeatGroup).getByRole('combobox');
          await user.click(freqCombo);
          await user.click(await screen.findByRole('option', { name: /weeks/i }));

          // Select Monday and Friday in the weekly day checkboxes
          await user.click(screen.getByRole('checkbox', { name: /monday/i }));
          await user.click(screen.getByRole('checkbox', { name: /friday/i }));

          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.calls[0][0][0];

          expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=MO,FR');
        });

        it('should submit custom monthly with "day of month" option', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          const repeatGroup = screen.getByRole('group', { name: /repeat/i });
          const freqCombo = within(repeatGroup).getByRole('combobox');
          await user.click(freqCombo);
          await user.click(await screen.findByRole('option', { name: /months/i }));

          // The "Day 26" button is selected by default when switching to MONTHLY mode
          // Verify it's selected
          const dayButton = screen.getByRole('button', { name: /day 26/i }); // DEFAULT_EVENT is 2025-05-26
          expect(dayButton).to.have.attribute('aria-pressed', 'true');

          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.calls[0][0][0];

          expect(updated.rrule).to.equal('FREQ=MONTHLY;BYMONTHDAY=26');
        });

        it('should submit custom monthly with "ordinal weekday" option', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom/i }));

          const repeatGroup = screen.getByRole('group', { name: /repeat/i });
          const freqCombo = within(repeatGroup).getByRole('combobox');
          await user.click(freqCombo);
          await user.click(await screen.findByRole('option', { name: /months/i }));

          // The DEFAULT_EVENT (2025-05-26 Mon) is the last Monday of the month ("-1MO")
          await user.click(screen.getByRole('button', { name: /mon.*last week/i }));

          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.calls[0][0][0];

          expect(updated.rrule).to.equal('FREQ=MONTHLY;BYDAY=-1MO');
        });

        it('should build the monthly last week labels from the date locale, not from the weekday token', async () => {
          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              dateLocale="fr-FR"
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await openCustomMonthly(user);

          // The aria label takes the full weekday name, the visible label the 3-letter one.
          const toggle = screen.getByRole('button', {
            name: 'lundi of the last week of the month',
          });
          expect(toggle).to.have.text('lun. last week');
        });

        it('should pass the weekday token and name to the monthly last week locale callbacks', async () => {
          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              localeText={{
                recurrenceMonthlyLastWeekAriaLabel: ({ weekday, weekdayName }) =>
                  `aria:${weekday}:${weekdayName}`,
                recurrenceMonthlyLastWeekLabel: ({ weekday, weekdayName }) =>
                  `label:${weekday}:${weekdayName}`,
              }}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await openCustomMonthly(user);

          // DEFAULT_EVENT is on Monday 2025-05-26, the last Monday of the month.
          const toggle = screen.getByRole('button', { name: 'aria:monday:Monday' });
          expect(toggle).to.have.text('label:monday:Mon');
        });

        it('should pass the weekday token and name to the monthly week number locale callbacks', async () => {
          // 2025-05-05 is the first Monday of the month, so the ordinal is 1 instead of -1.
          const builder = EventBuilder.new()
            .title('Running')
            .singleDay('2025-05-05T07:30:00Z', 45)
            .resource(personalResource);

          const { user } = render(
            <EventCalendarProvider
              events={[builder.build()]}
              resources={resources}
              localeText={{
                recurrenceMonthlyWeekNumberAriaLabel: ({ ord, weekday, weekdayName }) =>
                  `aria:${ord}:${weekday}:${weekdayName}`,
                recurrenceMonthlyWeekNumberLabel: ({ ord, weekday, weekdayName }) =>
                  `label:${ord}:${weekday}:${weekdayName}`,
              }}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
            </EventCalendarProvider>,
          );

          await openCustomMonthly(user);

          const toggle = screen.getByRole('button', { name: 'aria:1:monday:Monday' });
          expect(toggle).to.have.text('label:1:monday:Mon');
        });

        it('should derive the weekday token, name and saved rule from the event timezone', async () => {
          // Tuesday 01:00 in Auckland is Monday 13:00 in UTC, both the display and the test timezone.
          const builder = EventBuilder.new()
            .title('Early call')
            .withDataTimezone('Pacific/Auckland')
            .span('2025-05-27T01:00:00', '2025-05-27T01:45:00')
            .resource(personalResource);

          const { user, onEventsChange } = renderCrossTimezoneDialog(builder, 'UTC', {
            localeText: {
              recurrenceMonthlyLastWeekAriaLabel: ({ weekday, weekdayName }) =>
                `aria:${weekday}:${weekdayName}`,
              recurrenceMonthlyLastWeekLabel: ({ weekday, weekdayName }) =>
                `label:${weekday}:${weekdayName}`,
            },
          });

          await openCustomMonthly(user);

          // 2025-05-27 is the last Tuesday of May.
          const toggle = screen.getByRole('button', { name: 'aria:tuesday:Tuesday' });
          expect(toggle).to.have.text('label:tuesday:Tue');

          await user.click(toggle);
          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          expect(onEventsChange.mock.calls[0][0][0].rrule).to.equal('FREQ=MONTHLY;BYDAY=-1TU');
        });

        it('should flip the recurrence Select to "Custom" when a detail field is edited', async () => {
          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /repeats daily/i }));

          // Editing the interval should flip the Select from "Repeats daily" to "Custom repeat rule"
          const repeatGroup = screen.getByRole('group', { name: /repeat/i });
          const intervalInput = within(repeatGroup).getByRole('spinbutton');
          await user.click(intervalInput);
          await user.keyboard('{Control>}a{/Control}2');

          expect(screen.getByRole('combobox', { name: /recurrence/i }).textContent).to.match(
            /custom repeat rule/i,
          );
        });

        [
          { preset: 'DAILY', label: /repeats daily/i, rrule: 'FREQ=DAILY;INTERVAL=2' },
          { preset: 'WEEKLY', label: /repeats weekly/i, rrule: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO' },
          {
            preset: 'MONTHLY',
            label: /repeats monthly/i,
            rrule: 'FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=26',
          },
          { preset: 'YEARLY', label: /repeats annually/i, rrule: 'FREQ=YEARLY;INTERVAL=2' },
        ].forEach(({ preset, label, rrule }) => {
          it(`should preserve the ${preset} draft when editing its interval and saving`, async () => {
            const onEventsChange = vi.fn();
            const { user } = render(
              <EventCalendarProvider
                events={[DEFAULT_EVENT]}
                resources={resources}
                onEventsChange={onEventsChange}
                storeClass={PremiumTestStore}
              >
                <TestEventDialogContent open {...defaultProps} />
              </EventCalendarProvider>,
            );

            await user.click(screen.getByRole('tab', { name: /recurrence/i }));
            await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
            await user.click(await screen.findByRole('option', { name: label }));

            const intervalInput = within(screen.getByRole('group', { name: /repeat/i })).getByRole(
              'spinbutton',
            );
            await user.click(intervalInput);
            await user.keyboard('{Control>}a{/Control}2');
            expect(screen.getByRole('combobox', { name: /recurrence/i }).textContent).to.match(
              /custom repeat rule/i,
            );
            await user.click(screen.getByRole('button', { name: /save/i }));

            expect(onEventsChange.mock.calls.length).to.equal(1);
            expect(onEventsChange.mock.calls[0][0][0].rrule).to.equal(rrule);
          });
        });

        it('should pre-fill WEEKLY preset with the event weekday code', async () => {
          const onEventsChange = vi.fn();

          // DEFAULT_EVENT falls on Monday 2025-05-26
          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /repeats weekly/i }));
          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.calls[0][0][0];

          // WEEKLY preset must pre-fill byDay with the event's weekday (Monday → 'MO')
          expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=MO');
        });

        it('should pre-fill MONTHLY preset with the event day-of-month', async () => {
          const onEventsChange = vi.fn();

          // DEFAULT_EVENT is on the 26th → byMonthDay should be [26]
          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /repeats monthly/i }));
          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.calls[0][0][0];

          // MONTHLY preset must never produce an empty byMonthDay array
          expect(updated.rrule).to.equal('FREQ=MONTHLY;BYMONTHDAY=26');
        });

        it('should disable recurrence detail fields when the rrule property is read-only', async () => {
          // Supply a getter-only rrule in eventModelStructure so that isPropertyReadOnly('rrule')
          // returns true even though the event itself is not fully read-only.
          const rruleReadOnlyModelStructure = {
            rrule: { getter: (event: typeof DEFAULT_EVENT) => event.rrule },
          };

          const recurringEvent = EventBuilder.new()
            .id(DEFAULT_EVENT.id)
            .title(DEFAULT_EVENT.title)
            .singleDay('2025-05-26T07:30:00Z', 45)
            .resource(personalResource)
            .recurrent('DAILY')
            .build();

          const recurringOccurrence = EventBuilder.new()
            .id(recurringEvent.id)
            .title(recurringEvent.title)
            .span(recurringEvent.start, recurringEvent.end)
            .recurrent('DAILY')
            .toOccurrence();

          const { user } = render(
            <EventCalendarProvider
              events={[recurringEvent]}
              resources={resources}
              storeClass={PremiumTestStore}
              eventModelStructure={rruleReadOnlyModelStructure}
            >
              <TestEventDialogContent open {...defaultProps} occurrence={recurringOccurrence} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));

          // Even though a recurrence is active, the detail fields must be disabled because rrule is read-only
          const repeatFieldset = screen.getByRole('group', { name: /repeat/i });
          expect(within(repeatFieldset).getByRole('spinbutton')).to.have.attribute('disabled');
          expect(within(repeatFieldset).getByRole('combobox')).to.have.attribute(
            'aria-disabled',
            'true',
          );
        });

        it('should not allow unchecking the last selected weekday in WEEKLY mode', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          // WEEKLY preset pre-fills byDay with ['MO'] (DEFAULT_EVENT is on Monday 2025-05-26)
          await user.click(await screen.findByRole('option', { name: /repeats weekly/i }));

          const mondayCheckbox = screen.getByRole('checkbox', {
            name: /monday/i,
          }) as HTMLInputElement;
          expect(mondayCheckbox.checked).to.equal(true);

          // Attempting to uncheck the only selected day should be blocked
          await user.click(mondayCheckbox);
          expect(mondayCheckbox.checked).to.equal(true);

          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.calls[0][0][0];
          expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=MO');
        });

        describe('daily rule with BYDAY', () => {
          const weekdays: SchedulerEventRecurrenceRule['byDay'] = ['MO', 'TU', 'WE', 'TH', 'FR'];

          async function openDailySeries(rrule: SchedulerEventRecurrenceRule) {
            // A series starting on Monday, June 9th, 2025.
            const builder = EventBuilder.new()
              .title('Standup')
              .singleDay('2025-06-09T10:00:00Z', 30)
              .rrule(rrule);
            let updateRecurringEventSpy: MockInstance | undefined;

            const { user } = render(
              <EventCalendarProvider
                events={[builder.build()]}
                resources={resources}
                storeClass={PremiumTestStore}
                onEventsChange={() => {}}
              >
                <StoreSpy
                  Context={SchedulerStoreContext}
                  method="updateRecurringEvent"
                  onSpyReady={(spy) => {
                    updateRecurringEventSpy = spy;
                  }}
                />
                <TestEventDialogContent
                  open
                  {...defaultProps}
                  occurrence={builder.toOccurrence()}
                />
              </EventCalendarProvider>,
            );
            await user.click(screen.getByRole('tab', { name: /recurrence/i }));

            return {
              user,
              getSavedRule: () => updateRecurringEventSpy?.mock.lastCall?.[0].changes.rrule,
            };
          }

          const getWeekdayCheckbox = (name: RegExp) =>
            screen.getByRole<HTMLInputElement>('checkbox', { name });

          it('should show the weekdays of a daily rule that has a BYDAY', async () => {
            await openDailySeries({ freq: 'DAILY', byDay: weekdays });

            for (const name of [/monday/i, /tuesday/i, /wednesday/i, /thursday/i, /friday/i]) {
              expect(getWeekdayCheckbox(name).checked).to.equal(true);
            }
            expect(getWeekdayCheckbox(/saturday/i).checked).to.equal(false);
            expect(getWeekdayCheckbox(/sunday/i).checked).to.equal(false);
          });

          it('should not show the weekdays of a daily rule without BYDAY', async () => {
            await openDailySeries({ freq: 'DAILY', interval: 2 });

            expect(screen.queryByRole('checkbox', { name: /monday/i })).to.equal(null);
          });

          it('should save the edited weekdays of a daily rule', async () => {
            const { user, getSavedRule } = await openDailySeries({
              freq: 'DAILY',
              byDay: weekdays,
            });

            await user.click(getWeekdayCheckbox(/friday/i));
            await user.click(screen.getByRole('button', { name: /save/i }));

            expect(getSavedRule()).to.deep.equal({
              freq: 'DAILY',
              interval: 1,
              byDay: ['MO', 'TU', 'WE', 'TH'],
              byMonthDay: [],
            });
          });

          it('should keep the BYDAY of a daily rule when its interval changes', async () => {
            const { user, getSavedRule } = await openDailySeries({
              freq: 'DAILY',
              byDay: weekdays,
            });

            const intervalInput = within(screen.getByRole('group', { name: /repeat/i })).getByRole(
              'spinbutton',
            );
            await user.click(intervalInput);
            await user.keyboard('{Control>}a{/Control}2');
            await user.click(screen.getByRole('button', { name: /save/i }));

            expect(getSavedRule()).to.deep.equal({
              freq: 'DAILY',
              interval: 2,
              byDay: weekdays,
              byMonthDay: [],
            });
          });

          it('should not allow unchecking the last selected weekday of a daily rule', async () => {
            const { user } = await openDailySeries({ freq: 'DAILY', byDay: ['MO'] });

            await user.click(getWeekdayCheckbox(/monday/i));

            expect(getWeekdayCheckbox(/monday/i).checked).to.equal(true);
          });
        });

        it('should pre-fill byDay with the event weekday when switching frequency to WEEKLY', async () => {
          const onEventsChange = vi.fn();

          const { user } = render(
            <EventCalendarProvider
              events={[DEFAULT_EVENT]}
              resources={resources}
              onEventsChange={onEventsChange}
              storeClass={PremiumTestStore}
            >
              <TestEventDialogContent open {...defaultProps} />
            </EventCalendarProvider>,
          );

          await user.click(screen.getByRole('tab', { name: /recurrence/i }));
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          // Start with DAILY preset so byDay is cleared
          await user.click(await screen.findByRole('option', { name: /repeats daily/i }));

          // Switch to custom so the inner frequency select becomes editable
          await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /custom repeat rule/i }));

          // Switch frequency to WEEKLY via the inner combobox
          const repeatGroup = screen.getByRole('group', { name: /repeat/i });
          const freqCombo = within(repeatGroup).getByRole('combobox');
          await user.click(freqCombo);
          await user.click(await screen.findByRole('option', { name: /weeks/i }));

          await user.click(screen.getByRole('button', { name: /save/i }));

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.calls[0][0][0];
          // byDay must be pre-filled with the event's weekday (Monday → 'MO'), not left empty
          expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=MO');
        });
      });
    });

    describe('Non-recurring events', () => {
      const nonRecurringEvent: SchedulerEvent = EventBuilder.new()
        .id('non-recurring-1')
        .title('Task')
        .description('description')
        .singleDay('2025-06-12T14:00:00Z')
        .build();
      const nonRecurringEventOccurrence = EventBuilder.new()
        .id(nonRecurringEvent.id)
        .title(nonRecurringEvent.title)
        .description(nonRecurringEvent.description)
        .singleDay('2025-06-12T14:00:00Z')
        .toOccurrence();

      it('should call updateEvent with updated values on Submit', async () => {
        let updateEventSpy;

        const { user } = render(
          <EventCalendarProvider
            events={[nonRecurringEvent]}
            resources={resources}
            storeClass={PremiumTestStore}
            onEventsChange={() => {}}
          >
            <StoreSpy
              Context={SchedulerStoreContext}
              method="updateEvent"
              onSpyReady={(sp) => {
                updateEventSpy = sp;
              }}
            />

            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={nonRecurringEventOccurrence}
            />
          </EventCalendarProvider>,
        );
        await user.type(screen.getByLabelText(/event title/i), ' updated ');
        await user.clear(screen.getByLabelText(/description/i));
        await user.type(screen.getByLabelText(/description/i), '  new description  ');
        await user.click(screen.getByRole('combobox', { name: /resource/i }));
        await user.click(await screen.findByRole('option', { name: /work/i }));
        await user.keyboard('{Escape}');
        await user.click(screen.getByRole('button', { name: /save/i }));

        expect(updateEventSpy?.mock.calls.length).to.equal(1);
        const payload = updateEventSpy.mock.lastCall?.[0];

        expect(payload.id).to.equal(nonRecurringEvent.id);
        expect(payload.title).to.equal('Task updated');
        expect(payload.description).to.equal('new description');
        expect(payload.resource).to.deep.equal([workResource.id]);
        expect(payload.allDay).to.equal(false);
        // The date fields were not edited, so the payload leaves the range out
        // and the stored dates cannot shift.
        expect(payload.start).to.equal(undefined);
        expect(payload.end).to.equal(undefined);
        expect(payload.rrule).to.equal(undefined);
      });

      it("should describe the rule in the event's timezone and name it when it is not the display one", async () => {
        // Friday July 4 00:00 UTC shows on Thursday July 3 in New York.
        const builder = EventBuilder.new()
          .title('Standup')
          .withDataTimezone('UTC')
          .singleDay('2025-07-04T00:00:00Z', 60)
          .withDisplayTimezone('America/New_York');

        const { user } = render(
          <EventCalendarProvider
            events={[builder.build()]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
          >
            <TestEventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
          </EventCalendarProvider>,
        );
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));

        expect(screen.getByText('Timezone: UTC')).not.to.equal(null);
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        expect(
          await screen.findByRole('option', { name: 'Repeats weekly on Friday' }),
        ).not.to.equal(null);
        expect(screen.getByRole('option', { name: 'Repeats monthly on day 4' })).not.to.equal(null);
      });

      it('should describe the rule of an all-day event on its displayed day without naming a timezone', async () => {
        // An all-day Friday July 4 stored in UTC is Friday July 4 in Tokyo too.
        const builder = utcJuly4AllDayBuilder().title('Holiday').withDisplayTimezone('Asia/Tokyo');

        const { user } = render(
          <EventCalendarProvider
            events={[builder.build()]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="Asia/Tokyo"
          >
            <TestEventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
          </EventCalendarProvider>,
        );
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));

        expect(screen.queryByText(/^Timezone:/)).to.equal(null);
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        expect(
          await screen.findByRole('option', { name: 'Repeats weekly on Friday' }),
        ).not.to.equal(null);
        expect(screen.getByRole('option', { name: 'Repeats monthly on day 4' })).not.to.equal(null);
      });

      it("should not name the event's timezone when it is the display one", async () => {
        const { user } = render(
          <EventCalendarProvider
            events={[DEFAULT_EVENT]}
            resources={resources}
            storeClass={PremiumTestStore}
          >
            <TestEventDialogContent open {...defaultProps} />
          </EventCalendarProvider>,
        );
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));

        expect(screen.queryByText(/^Timezone:/)).to.equal(null);
      });

      it('should offer the ordinal weekday of the edited start', async () => {
        // Moved to Thursday 14:00 UTC as edited from New York.
        const { user, event, onEventsChange } = renderCrossTimezoneDialog(
          lateCallBuilder(),
          'America/New_York',
        );

        await user.clear(screen.getByLabelText(/start time/i));
        await user.type(screen.getByLabelText(/start time/i), '10:00');
        await user.clear(screen.getByLabelText(/end time/i));
        await user.type(screen.getByLabelText(/end time/i), '11:00');
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: /custom/i }));
        const repeatGroup = screen.getByRole('group', { name: /repeat/i });
        await user.click(within(repeatGroup).getByRole('combobox'));
        await user.click(await screen.findByRole('option', { name: /months/i }));
        expect(screen.queryByRole('button', { name: /fri.*week 1/i })).to.equal(null);
        await user.click(screen.getByRole('button', { name: /thu.*week 1/i }));
        await user.click(screen.getByRole('button', { name: /save/i }));

        const updated = onEventsChange.mock.lastCall![0].find(
          (item: SchedulerEvent) => item.id === event.id,
        );
        expect(updated.rrule).to.equal('FREQ=MONTHLY;BYDAY=1TH');
      });

      it('should name the default timezone of an event without one when the display timezone differs', async () => {
        // The tests run in UTC, the default timezone of an event with no `timezone`.
        const { user } = render(
          <EventCalendarProvider
            events={[DEFAULT_EVENT]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
          >
            <TestEventDialogContent open {...defaultProps} />
          </EventCalendarProvider>,
        );
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));

        expect(screen.getByText('Timezone: UTC')).not.to.equal(null);
      });

      it("should offer the ordinal weekday of the event's timezone and store it as is", async () => {
        // Friday July 4 00:00 UTC shows on Thursday July 3 in New York: the rule is expressed in
        // UTC, so the tab offers "first Friday" and stores it as is.
        const builder = utcJuly4AllDayBuilder()
          .title('Holiday')
          .withDisplayTimezone('America/New_York');
        const event = builder.build();
        const onEventsChange = vi.fn();

        const { user } = render(
          <EventCalendarProvider
            events={[event]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
          </EventCalendarProvider>,
        );
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: /custom/i }));
        const repeatGroup = screen.getByRole('group', { name: /repeat/i });
        await user.click(within(repeatGroup).getByRole('combobox'));
        await user.click(await screen.findByRole('option', { name: /months/i }));
        expect(screen.queryByRole('button', { name: /thu.*week 1/i })).to.equal(null);
        await user.click(screen.getByRole('button', { name: /fri.*week 1/i }));
        await user.click(screen.getByRole('button', { name: /save/i }));

        const updated = onEventsChange.mock.lastCall![0].find(
          (item: SchedulerEvent) => item.id === event.id,
        );
        expect(updated.start).to.equal(event.start);
        expect(updated.rrule).to.equal('FREQ=MONTHLY;BYDAY=1FR');
      });

      it('should anchor a new monthly rule on the untouched start as stored from another timezone', async () => {
        // July 4 00:00 UTC shows on July 3 in New York: the preset offers the 4th, the day of
        // the untouched start in UTC, and stores it.
        const builder = utcJuly4AllDayBuilder()
          .title('Holiday')
          .withDisplayTimezone('America/New_York');
        const event = builder.build();
        const onEventsChange = vi.fn();

        const { user } = render(
          <EventCalendarProvider
            events={[event]}
            resources={resources}
            storeClass={PremiumTestStore}
            displayTimezone="America/New_York"
            onEventsChange={onEventsChange}
          >
            <TestEventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
          </EventCalendarProvider>,
        );
        await user.click(screen.getByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: /repeats monthly/i }));
        await user.click(screen.getByRole('button', { name: /save/i }));

        expect(onEventsChange.mock.calls.length).to.equal(1);
        const updated = onEventsChange.mock.lastCall![0].find(
          (item: SchedulerEvent) => item.id === event.id,
        );
        expect(updated.start).to.equal(event.start);
        expect(updated.rrule).to.equal('FREQ=MONTHLY;BYMONTHDAY=4');
      });

      /**
       * Renders the dialog opened from the armed toolbar once `commitResize` applied a resize
       * from the armed state, as the drop target does.
       */
      function renderEditedAfterResize(parameters: {
        event: SchedulerEvent;
        commitResize: (store: AnyEventCalendarStore) => void;
        onEventsChange: Mock;
      }) {
        const { event, commitResize, onEventsChange } = parameters;

        function EditedOccurrenceDialog() {
          const store = React.useContext(SchedulerStoreContext)!;
          const occurrence = useStore(store, schedulerOtherSelectors.editingOccurrence);
          const mode = useStore(store, schedulerOtherSelectors.editingMode);
          if (mode !== 'edit' || occurrence == null) {
            return null;
          }
          return <TestEventDialogContent open {...defaultProps} occurrence={occurrence} />;
        }

        function Calendar() {
          const [events, setEvents] = React.useState<SchedulerEvent[]>([event]);
          return (
            <EventCalendarProvider
              events={events}
              resources={resources}
              storeClass={PremiumTestStore}
              displayTimezone="America/New_York"
              onEventsChange={(next) => {
                setEvents(next);
                onEventsChange(next);
              }}
            >
              <SchedulerStoreRunner<AnyEventCalendarStore>
                context={SchedulerStoreContext}
                onMount={commitResize}
              />
              <EditedOccurrenceDialog />
            </EventCalendarProvider>
          );
        }

        return render(<Calendar />);
      }

      it('should anchor a new weekly rule on the resized start when edited from the armed toolbar', async () => {
        // Tuesday 19:00 in New York is Tuesday 23:00 UTC; resized to 21:00 it is Wednesday 01:00 UTC.
        const builder = EventBuilder.new()
          .id('evening-call')
          .title('Evening call')
          .withDataTimezone('UTC')
          .withDisplayTimezone('America/New_York')
          .singleDay('2025-07-08T23:00:00Z', 60);
        const event = builder.build();
        const resizedStart = createDate('2025-07-08T21:00:00', 'America/New_York');
        const resizedEnd = createDate('2025-07-08T22:00:00', 'America/New_York');
        const onEventsChange = vi.fn();

        const { user } = renderEditedAfterResize({
          event,
          onEventsChange,
          commitResize: (store) => {
            store.startEditing(builder.toOccurrence(), 'armed');
            store.updateEvent({ id: event.id, start: resizedStart, end: resizedEnd });
            store.setEditingOccurrenceTimes({ start: resizedStart, end: resizedEnd });
            store.setEditingMode('edit');
          },
        });
        await user.click(await screen.findByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: /repeats weekly/i }));
        await user.click(screen.getByRole('button', { name: /save/i }));

        const updated = onEventsChange.mock.lastCall![0].find(
          (item: SchedulerEvent) => item.id === event.id,
        );
        expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=WE');
      });

      it('should anchor a new weekly rule on the untouched start after an end-only resize from another timezone', async () => {
        // Friday July 4th displayed in New York: extending only the end must keep the rule on the
        // stored Friday.
        const builder = utcJuly4AllDayBuilder()
          .title('Holiday')
          .withDisplayTimezone('America/New_York');
        const event = builder.build();
        const occurrence = builder.toOccurrence();
        // One more day.
        const resizedEnd = addDays(new Date(occurrence.end.epochMilliseconds), 1);
        const onEventsChange = vi.fn();

        const { user } = renderEditedAfterResize({
          event,
          onEventsChange,
          commitResize: (store) => {
            store.startEditing(occurrence, 'armed');
            store.updateEvent({ id: event.id, end: resizedEnd });
            store.setEditingOccurrenceTimes({ end: resizedEnd });
            store.setEditingMode('edit');
          },
        });
        await user.click(await screen.findByRole('tab', { name: /recurrence/i }));
        await user.click(screen.getByRole('combobox', { name: /recurrence/i }));
        await user.click(await screen.findByRole('option', { name: /repeats weekly/i }));
        await user.click(screen.getByRole('button', { name: /save/i }));

        const updated = onEventsChange.mock.lastCall![0].find(
          (item: SchedulerEvent) => item.id === event.id,
        );
        expect(updated.start).to.equal(event.start);
        expect(updated.rrule).to.equal('FREQ=WEEKLY;BYDAY=FR');
      });
    });

    describe('Custom event data', () => {
      const recurringEventWithCustomData = {
        ...EventBuilder.new()
          .id('recurring-custom-1')
          .title('Daily standup')
          .description('sync')
          .singleDay('2025-06-11T10:00:00Z', 30)
          .resource(personalResource)
          .recurrent('DAILY')
          .build(),
        customField: 'preserve-me',
      } as SchedulerEvent;
      const recurringEventWithCustomDataOccurrence = EventBuilder.new()
        .id(recurringEventWithCustomData.id)
        .title(recurringEventWithCustomData.title)
        .description(recurringEventWithCustomData.description)
        .span(recurringEventWithCustomData.start, recurringEventWithCustomData.end)
        .recurrent('DAILY')
        .toOccurrence();

      const nonRecurringEventWithCustomData = {
        ...EventBuilder.new()
          .id('non-recurring-custom-1')
          .title('Task')
          .singleDay('2025-06-12T14:00:00Z')
          .build(),
        customField: 'preserve-me',
        untouchedField: 'keep-me',
      } as SchedulerEvent;
      const nonRecurringEventWithCustomDataOccurrence = EventBuilder.new()
        .id(nonRecurringEventWithCustomData.id)
        .title(nonRecurringEventWithCustomData.title)
        .singleDay('2025-06-12T14:00:00Z')
        .toOccurrence();

      describe('custom fields through the eventDialogGeneralTab slot', () => {
        function CustomFieldSection() {
          const { value, setValue } = useEventDialogFormField<'customField', string>('customField');
          return (
            <input
              aria-label="custom field"
              value={value ?? ''}
              onChange={(event) => setValue(event.target.value)}
            />
          );
        }
        function CustomGeneralTab() {
          return (
            <React.Fragment>
              <EventDialogGeneralTabContent />
              <CustomFieldSection />
            </React.Fragment>
          );
        }

        const recurringEventWithUntouchedData = {
          ...EventBuilder.new()
            .id('recurring-custom-2')
            .title('Daily standup')
            .description('sync')
            .singleDay('2025-06-11T10:00:00Z', 30)
            .resource(personalResource)
            .recurrent('DAILY')
            .build(),
          customField: 'preserve-me',
          untouchedField: 'keep-me',
        } as SchedulerEvent;
        const recurringEventWithUntouchedDataOccurrence = EventBuilder.new()
          .id(recurringEventWithUntouchedData.id)
          .title(recurringEventWithUntouchedData.title)
          .description(recurringEventWithUntouchedData.description)
          .span(recurringEventWithUntouchedData.start, recurringEventWithUntouchedData.end)
          .recurrent('DAILY')
          .toOccurrence();

        function renderWithCustomFieldSlot(
          event: SchedulerEvent,
          occurrence: ReturnType<typeof EventBuilder.prototype.toOccurrence>,
          onEventsChange: Mock,
          onSpyReady: (sp: any) => void,
          // Recurring saves go through `updateRecurringEvent`, non-recurring through `updateEvent`.
          method: 'updateEvent' | 'updateRecurringEvent' = 'updateEvent',
        ) {
          return render(
            <EventCalendarProvider
              events={[event]}
              onEventsChange={onEventsChange}
              resources={resources}
              storeClass={PremiumTestStore}
            >
              <StoreSpy Context={SchedulerStoreContext} method={method} onSpyReady={onSpyReady} />
              <SchedulerSlotsProvider
                slots={{ eventDialogGeneralTab: CustomGeneralTab }}
                slotProps={undefined}
              >
                <TestEventDialogContent open {...defaultProps} occurrence={occurrence} />
              </SchedulerSlotsProvider>
              <RecurringScopeDialog />
            </EventCalendarProvider>,
          );
        }

        async function editCustomFieldAndSave(user: any) {
          await user.clear(screen.getByLabelText('custom field'));
          await user.type(screen.getByLabelText('custom field'), 'edited');
          await user.click(screen.getByRole('button', { name: /save/i }));
        }

        it('should save a custom field edited through useEventDialogFormField', async () => {
          const onEventsChange = vi.fn();
          let updateEventSpy;
          const { user } = renderWithCustomFieldSlot(
            nonRecurringEventWithCustomData,
            nonRecurringEventWithCustomDataOccurrence,
            onEventsChange,
            (sp) => {
              updateEventSpy = sp;
            },
          );

          // The custom field is seeded from the event model.
          expect(screen.getByLabelText('custom field')).to.have.value('preserve-me');

          await editCustomFieldAndSave(user);

          expect(onEventsChange.mock.calls.length).to.equal(1);
          const updated = onEventsChange.mock.lastCall?.[0].find(
            (event) => event.id === nonRecurringEventWithCustomData.id,
          );
          expect(updated.customField).to.equal('edited');

          // Only the edited custom field enters the changes payload — an untouched
          // seeded field keeps resolving against the live model instead.
          const changes = updateEventSpy!.mock.lastCall?.[0];
          expect(changes.customField).to.equal('edited');
          expect(changes).not.to.have.property('untouchedField');
          expect(updated.untouchedField).to.equal('keep-me');
        });

        const scopeScenarios = [
          {
            scope: 'all',
            optionText: /All events/i,
            // Scope 'all' updates the original event in place...
            findSavedEvent: (events: any[]) =>
              events.find((event) => event.id === recurringEventWithUntouchedData.id),
          },
          {
            scope: 'only-this',
            optionText: /Only this event/i,
            // ...while the other scopes extract a new event from the series.
            findSavedEvent: (events: any[]) =>
              events.find((event) => event.extractedFromId === recurringEventWithUntouchedData.id),
          },
          {
            scope: 'this-and-following',
            optionText: /This and following events/i,
            findSavedEvent: (events: any[]) =>
              events.find((event) => event.extractedFromId === recurringEventWithUntouchedData.id),
          },
        ];

        scopeScenarios.forEach(({ scope, optionText, findSavedEvent }) => {
          it(`should save a custom field edited through the slot with scope '${scope}'`, async () => {
            const onEventsChange = vi.fn();
            let updateEventSpy;
            const { user } = renderWithCustomFieldSlot(
              recurringEventWithUntouchedData,
              recurringEventWithUntouchedDataOccurrence,
              onEventsChange,
              (sp) => {
                updateEventSpy = sp;
              },
              'updateRecurringEvent',
            );

            await editCustomFieldAndSave(user);

            await screen.findByText(/Apply this change to:/i);
            await user.click(screen.getByText(optionText));
            await user.click(screen.getByRole('button', { name: /Confirm/i }));

            const saved = findSavedEvent(onEventsChange.mock.lastCall?.[0]);
            expect(saved).to.not.equal(undefined);
            expect(saved.customField).to.equal('edited');
            expect(saved.untouchedField).to.equal('keep-me');
            expect(updateEventSpy?.mock.calls.length).to.equal(1);
            const { changes } = updateEventSpy?.mock.lastCall?.[0] ?? {};
            expect(changes.customField).to.equal('edited');
            expect(changes).not.to.have.property('untouchedField');
          });
        });
      });

      it('should use the latest custom data when it changes while the scope dialog is open', async () => {
        const onEventsChange = vi.fn();
        const eventBefore = {
          ...recurringEventWithCustomData,
          customField: 'before',
        } as SchedulerEvent;
        const eventAfter = {
          ...recurringEventWithCustomData,
          customField: 'after',
        } as SchedulerEvent;

        const renderDialog = (events: SchedulerEvent[]) => (
          <EventCalendarProvider
            events={events}
            onEventsChange={onEventsChange}
            resources={resources}
            storeClass={PremiumTestStore}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={recurringEventWithCustomDataOccurrence}
            />
            <RecurringScopeDialog />
          </EventCalendarProvider>
        );

        const { user, rerender } = render(renderDialog([eventBefore]));

        await user.clear(screen.getByLabelText(/start time/i));
        await user.type(screen.getByLabelText(/start time/i), '10:05');
        await user.click(screen.getByRole('button', { name: /save/i }));
        await screen.findByText(/Apply this change to:/i);

        // The events prop updates while the scope dialog is open.
        rerender(renderDialog([eventAfter]));

        await user.click(screen.getByText(/All events/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        const updated = onEventsChange.mock.lastCall?.[0].find(
          (event) => event.id === recurringEventWithCustomData.id,
        );
        expect(updated.customField).to.equal('after');
      });

      it('should carry the latest custom data onto the new event when it changes while the scope dialog is open', async () => {
        const onEventsChange = vi.fn();
        const eventBefore = {
          ...recurringEventWithCustomData,
          customField: 'before',
        } as SchedulerEvent;
        const eventAfter = {
          ...recurringEventWithCustomData,
          customField: 'after',
        } as SchedulerEvent;

        const renderDialog = (events: SchedulerEvent[]) => (
          <EventCalendarProvider
            events={events}
            onEventsChange={onEventsChange}
            resources={resources}
            storeClass={PremiumTestStore}
          >
            <TestEventDialogContent
              open
              {...defaultProps}
              occurrence={recurringEventWithCustomDataOccurrence}
            />
            <RecurringScopeDialog />
          </EventCalendarProvider>
        );

        const { user, rerender } = render(renderDialog([eventBefore]));

        await user.clear(screen.getByLabelText(/start time/i));
        await user.type(screen.getByLabelText(/start time/i), '10:05');
        await user.click(screen.getByRole('button', { name: /save/i }));
        await screen.findByText(/Apply this change to:/i);

        // The events prop updates while the scope dialog is open.
        rerender(renderDialog([eventAfter]));

        await user.click(screen.getByText(/Only this event/i));
        await user.click(screen.getByRole('button', { name: /Confirm/i }));

        const created = onEventsChange.mock.lastCall?.[0].find(
          (event) => event.extractedFromId === recurringEventWithCustomData.id,
        );
        expect(created.customField).to.equal('after');
      });
    });
  });

  describe('Event dialog classes', () => {
    it('should apply built-in classes to dialog elements', () => {
      render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      expect(document.querySelector('.MuiEventCalendar-eventDialog')).not.to.equal(null);
      expect(document.querySelector('.MuiEventCalendar-eventDialogCloseButton')).not.to.equal(null);
      expect(document.querySelector('.MuiEventCalendar-eventDialogHeader')).not.to.equal(null);
      expect(document.querySelector('.MuiEventCalendar-eventDialogContent')).not.to.equal(null);
      expect(document.querySelector('.MuiEventCalendar-eventDialogTabPanel')).not.to.equal(null);
      expect(document.querySelector('.MuiEventCalendar-eventDialogTabContent')).not.to.equal(null);
      expect(
        document.querySelector('.MuiEventCalendar-eventDialogDateTimeFieldsContainer'),
      ).not.to.equal(null);
      expect(document.querySelector('.MuiEventCalendar-eventDialogDateTimeFieldsRow')).not.to.equal(
        null,
      );
      expect(document.querySelector('.MuiEventCalendar-eventDialogFormActions')).not.to.equal(null);
    });

    it('should apply built-in classes to readonly dialog elements', () => {
      const readOnlyEvent = { ...DEFAULT_EVENT, readOnly: true };
      const readOnlyOccurrence = EventBuilder.new()
        .id(readOnlyEvent.id)
        .title(readOnlyEvent.title)
        .description(readOnlyEvent.description)
        .span(readOnlyEvent.start, readOnlyEvent.end)
        .readOnly(true)
        .toOccurrence();

      render(
        <EventCalendarProvider
          events={[readOnlyEvent]}
          resources={resources}
          storeClass={PremiumTestStore}
        >
          <TestEventDialogContent open {...defaultProps} occurrence={readOnlyOccurrence} />
        </EventCalendarProvider>,
      );

      expect(document.querySelector('.MuiEventCalendar-eventDialog')).not.to.equal(null);
      expect(document.querySelector('.MuiEventCalendar-eventDialogHeader')).not.to.equal(null);
      expect(document.querySelector('.MuiEventCalendar-eventDialogReadonlyContent')).not.to.equal(
        null,
      );
      expect(document.querySelector('.MuiEventCalendar-eventDialogActions')).not.to.equal(null);
      expect(document.querySelector('.MuiEventCalendar-eventDialogTitle')).not.to.equal(null);
      expect(document.querySelector('.MuiEventCalendar-eventDialogDateTimeContainer')).not.to.equal(
        null,
      );
    });
  });

  describe('editingOccurrence state', () => {
    it('should leave editingOccurrence null when the content is rendered directly', () => {
      const handleEditingChange = vi.fn();

      render(
        <EventCalendarProvider events={[DEFAULT_EVENT]} resources={resources}>
          <StateWatcher
            Context={SchedulerStoreContext}
            selector={(s) => s.editingOccurrence?.occurrence.id ?? null}
            onValueChange={handleEditingChange}
          />
          <TestEventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      // `onOpen` sets editingOccurrence; rendering content directly (no trigger flow) leaves it null.
      expect(handleEditingChange.mock.lastCall?.[0]).to.equal(null);
    });
  });
});
