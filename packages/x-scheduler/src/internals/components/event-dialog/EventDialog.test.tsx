import * as React from 'react';
import type { AnyEventCalendarStore } from 'test/utils/scheduler';
import {
  createDate,
  createMatchMedia,
  createSchedulerRenderer,
  dropDrag,
  moveDrag,
  moveDragAndWait,
  startDrag,
  startLongPressDrag,
  EventBuilder,
  ResourceBuilder,
  SchedulerStoreRunner,
  setSystemTimezone,
  utcJuly4AllDayBuilder,
} from 'test/utils/scheduler';
import { isJSDOM } from 'test/utils/skipIf';
import { act, fireEvent, screen, waitFor, within } from '@mui/internal-test-utils';
import { clearWarningsCache } from '@mui/x-internals/warning';
import type { SchedulerResource } from '@mui/x-scheduler-internals/models';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { toPlainDate, toZonedDateTime } from '@mui/x-scheduler-internals/internals';
import { schedulerOccurrencePlaceholderSelectors } from '@mui/x-scheduler-internals/scheduler-selectors';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import {
  EventDialogDateTimeSection,
  EventDialogDescriptionSection,
  EventDialogResourceAndColorSection,
  EventDialogSectionFieldset,
  EventDialogSectionHeaderTitle,
  useEventDialogFormField,
  useEventDialogOccurrence,
} from '@mui/x-scheduler/event-dialog';
import { vi, describe, it, expect, afterEach, beforeEach } from 'vitest';
import type { SchedulerSlotProps, SchedulerSlots } from '../../../models/slots';
import { MonthView } from '../../../month-view';
import { EventDialogContent, EventDialogProvider } from './EventDialog';
import { EventCalendarProvider } from '../EventCalendarProvider';
import { SchedulerSlotsProvider } from '../SchedulerSlotsContext';
import { eventCalendarClasses } from '../../../event-calendar/eventCalendarClasses';

const personalResource = ResourceBuilder.new().title('Personal').eventColor('teal').build();

const DEFAULT_EVENT: SchedulerEvent = EventBuilder.new()
  .title('Running')
  .description('Morning run')
  .singleDay('2025-05-26T07:30:00Z', 45)
  .resource(personalResource)
  .build();

const resources: SchedulerResource[] = [personalResource];

describe('<EventDialogContent /> — community (no recurring-events plugin)', () => {
  const anchor = document.createElement('button');
  document.body.appendChild(anchor);

  const defaultProps = {
    anchor,
    container: document.body,
    occurrence: EventBuilder.new()
      .id(DEFAULT_EVENT.id)
      .title(DEFAULT_EVENT.title)
      .span(DEFAULT_EVENT.start, DEFAULT_EVENT.end)
      .resource(personalResource)
      .toOccurrence(),
    onClose: () => {},
  };

  const { render } = createSchedulerRenderer();

  beforeEach(() => clearWarningsCache());

  it('should render the general tab sections in the default order', () => {
    render(
      <EventCalendarProvider events={[DEFAULT_EVENT]} resources={resources}>
        <EventDialogContent open {...defaultProps} />
      </EventCalendarProvider>,
    );

    const tabContent = document.querySelector(`.${eventCalendarClasses.eventDialogTabContent}`)!;
    const legends = Array.from(
      tabContent.getElementsByClassName(eventCalendarClasses.eventDialogSectionHeaderTitle),
    );
    expect(legends.map((legend) => legend.textContent)).to.deep.equal([
      'Date & time',
      'Resource & color',
    ]);

    // The description section has no legend, so check it renders after the other sections.
    const description = screen.getByRole('textbox', { name: 'Description' });
    expect(legends[1].compareDocumentPosition(description)).to.equal(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );

    // Pin the other side of the "hide the resource select when there are no resources"
    // condition: with resources configured, the select must still render.
    expect(screen.getByRole('combobox', { name: 'Resource' })).not.to.equal(null);
  });

  describe('events viewed from another display timezone', () => {
    function renderEditDialog(
      builder: EventBuilder,
      displayTimezone: string,
      providerProps?: Partial<React.ComponentProps<typeof EventCalendarProvider>>,
    ) {
      const onEventsChange = vi.fn();
      const event: SchedulerEvent = builder.withDisplayTimezone(displayTimezone).build();

      const { user } = render(
        <EventCalendarProvider
          events={[event]}
          displayTimezone={displayTimezone}
          onEventsChange={onEventsChange}
          {...providerProps}
        >
          <EventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
        </EventCalendarProvider>,
      );

      function getUpdatedEvent(): SchedulerEvent {
        expect(onEventsChange.mock.calls.length).to.equal(1);
        return onEventsChange.mock.calls[0][0].find(
          (updated: SchedulerEvent) => updated.id === event.id,
        )!;
      }

      return { user, event, getUpdatedEvent };
    }

    // The builder mutates in place, so each test builds its own instance.
    const independenceDay = () => utcJuly4AllDayBuilder().title('Independence day');

    it('should keep the dates of an all-day event untouched when only the title is edited', async () => {
      // New York is behind UTC: the dialog shows this event as July 3rd → 4th.
      const { user, event, getUpdatedEvent } = renderEditDialog(
        independenceDay(),
        'America/New_York',
      );

      await user.type(screen.getByRole('textbox', { name: /event title/i }), ' (renamed)');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      const updated = getUpdatedEvent();
      expect(updated.title).to.equal('Independence day (renamed)');
      expect(updated.start).to.equal(event.start);
      expect(updated.end).to.equal(event.end);
    });

    it('should keep the dates of a multi-day all-day event untouched when only the title is edited', async () => {
      // Tokyo is ahead of UTC: the dialog shows this two-day event as July 4th → 6th.
      const { user, event, getUpdatedEvent } = renderEditDialog(
        EventBuilder.new()
          .title('Conference')
          .withDataTimezone('UTC')
          .span('2025-07-04', '2025-07-06', { allDay: true }),
        'Asia/Tokyo',
      );

      await user.type(screen.getByRole('textbox', { name: /event title/i }), ' (renamed)');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      const updated = getUpdatedEvent();
      expect(updated.start).to.equal(event.start);
      expect(updated.end).to.equal(event.end);
    });

    it('should keep the dates of an all-day event untouched when its snapshot sits on a raw drop instant', async () => {
      // An all-day drop keeps the instant it landed on (10:15 in Tokyo) in the armed snapshot,
      // while the event displays from the start of the day. That difference is not a pending
      // resize, so a rename must not resend the bounds.
      const displayTimezone = 'Asia/Tokyo';
      const builder = EventBuilder.new()
        .title('Offsite')
        .withDataTimezone('UTC')
        .span('2025-07-04', '2025-07-05', { allDay: true });
      const onEventsChange = vi.fn();
      const event: SchedulerEvent = builder.withDisplayTimezone(displayTimezone).build();
      const occurrence = builder.toOccurrence();
      // The drop landed at 10:15 in Tokyo.
      const dropInstant = occurrence.start.epochMilliseconds + (10 * 60 + 15) * 60_000;
      const snapshot = {
        ...occurrence,
        start: toZonedDateTime(dropInstant, displayTimezone),
        end: toZonedDateTime(occurrence.end.epochMilliseconds, displayTimezone),
      };

      const { user } = render(
        <EventCalendarProvider
          events={[event]}
          displayTimezone={displayTimezone}
          onEventsChange={onEventsChange}
        >
          <EventDialogContent open {...defaultProps} occurrence={snapshot} />
        </EventCalendarProvider>,
      );

      await user.type(screen.getByRole('textbox', { name: /event title/i }), ' (renamed)');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      const updated = onEventsChange.mock.calls[0][0].find(
        (item: SchedulerEvent) => item.id === event.id,
      )!;
      expect(updated.title).to.equal('Offsite (renamed)');
      expect(updated.start).to.equal(event.start);
      expect(updated.end).to.equal(event.end);
    });

    it('should keep the dates of a timed event untouched when only the title is edited', async () => {
      // Seconds the `HH:mm` form fields cannot carry: a resend of the displayed range would
      // drop them, so byte-identity proves the range was left out of the payload.
      const { user, event, getUpdatedEvent } = renderEditDialog(
        EventBuilder.new()
          .title('Standup')
          .withDataTimezone('UTC')
          .span('2025-07-04T09:00:30', '2025-07-04T09:30:30'),
        'America/New_York',
      );

      await user.type(screen.getByRole('textbox', { name: /event title/i }), ' (renamed)');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      const updated = getUpdatedEvent();
      expect(updated.start).to.equal(event.start);
      expect(updated.end).to.equal(event.end);
    });

    it('should interpret an edited day in the display timezone', async () => {
      const { user, getUpdatedEvent } = renderEditDialog(independenceDay(), 'America/New_York');

      const startDateInput = screen.getByLabelText(/start date/i);
      await user.clear(startDateInput);
      await user.type(startDateInput, '2025-07-05');
      const endDateInput = screen.getByLabelText(/end date/i);
      await user.clear(endDateInput);
      await user.type(endDateInput, '2025-07-05');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // The picked day means the day the user was looking at (New York's July 5th),
      // matching how the grid renders all-day events in the display timezone.
      const updated = getUpdatedEvent();
      expect(updated.start).to.equal('2025-07-05');
      // The end field shows the last day; the model stores the day after it.
      expect(updated.end).to.equal('2025-07-06');
    });

    it('should show the last day of an all-day event and save the day after it', async () => {
      const { user, getUpdatedEvent } = renderEditDialog(
        EventBuilder.new().title('Trip').span('2025-07-04', '2025-07-06', { allDay: true }),
        'America/New_York',
      );

      const endDateInput = screen.getByLabelText(/end date/i) as HTMLInputElement;
      expect(endDateInput.value).to.equal('2025-07-05');
      await user.clear(endDateInput);
      await user.type(endDateInput, '2025-07-07');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(getUpdatedEvent().end).to.equal('2025-07-08');
    });

    it('should show the last day of an all-day event whose exclusive end is a skipped day', () => {
      // Samoa skipped December 30th, 2011: an event stored from the 28th to the 30th covers the
      // 28th and the 29th.
      renderEditDialog(
        EventBuilder.new().title('Trip').span('2011-12-28', '2011-12-30', { allDay: true }),
        'Pacific/Apia',
      );

      expect((screen.getByLabelText(/end date/i) as HTMLInputElement).value).to.equal('2011-12-29');
    });

    it('should save a one-day all-day event whose end field equals its start field', async () => {
      const { user, getUpdatedEvent } = renderEditDialog(
        EventBuilder.new().title('Trip').span('2025-07-04', '2025-07-06', { allDay: true }),
        'America/New_York',
      );

      const endDateInput = screen.getByLabelText(/end date/i);
      await user.clear(endDateInput);
      await user.type(endDateInput, '2025-07-04');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(getUpdatedEvent().end).to.equal('2025-07-05');
    });

    it('should ignore a time edit orphaned by toggling all-day back on', async () => {
      const { user, event, getUpdatedEvent } = renderEditDialog(
        independenceDay(),
        'America/New_York',
      );

      // The time typed while all-day was off stays dirty after the toggle reverts,
      // but an all-day range does not read it — the dates must not move.
      const allDaySwitch = screen.getByRole('switch', { name: /all day/i });
      await user.click(allDaySwitch);
      const startTimeInput = screen.getByLabelText(/start time/i);
      await user.clear(startTimeInput);
      await user.type(startTimeInput, '09:00');
      await user.click(allDaySwitch);
      await user.click(screen.getByRole('button', { name: 'Save' }));

      const updated = getUpdatedEvent();
      expect(updated.start).to.equal(event.start);
      expect(updated.end).to.equal(event.end);
    });

    it('should keep the untouched end byte-identical when only the start date is edited', async () => {
      const { user, event, getUpdatedEvent } = renderEditDialog(
        independenceDay(),
        'America/New_York',
      );

      // The mirror of the end-only case: the two bounds are gated independently, so a
      // mis-wired spread would only show up from this direction.
      const startDateInput = screen.getByLabelText(/start date/i);
      await user.clear(startDateInput);
      await user.type(startDateInput, '2025-07-02');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      const updated = getUpdatedEvent();
      expect(updated.end).to.equal(event.end);
      // The picked day means the day the user was looking at (New York July 2nd).
      expect(updated.start).to.equal('2025-07-02');
    });

    it('should submit only the edited bound of the displayed range', async () => {
      const { user, event, getUpdatedEvent } = renderEditDialog(
        independenceDay(),
        'America/New_York',
      );

      const endDateInput = screen.getByLabelText(/end date/i);
      await user.clear(endDateInput);
      await user.type(endDateInput, '2025-07-05');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      const updated = getUpdatedEvent();
      // The untouched start keeps its stored value: re-anchoring it to the display
      // timezone would move the event for anyone reading it from another one.
      expect(updated.start).to.equal(event.start);
      // The edited end applies as the day the user was looking at (New York July 5th), stored
      // as the day after it.
      expect(updated.end).to.equal('2025-07-06');
      // The built-in form keys never leak onto the event model as custom fields.
      expect(updated).to.not.have.property('startDate');
      expect(updated).to.not.have.property('endDate');
    });

    it('should convert an all-day event to timed with the entered display times', async () => {
      const { user, getUpdatedEvent } = renderEditDialog(independenceDay(), 'America/New_York');

      await user.click(screen.getByRole('switch', { name: /all day/i }));
      const startTimeInput = screen.getByLabelText(/start time/i);
      await user.clear(startTimeInput);
      await user.type(startTimeInput, '09:00');
      const endTimeInput = screen.getByLabelText(/end time/i);
      await user.clear(endTimeInput);
      await user.type(endTimeInput, '10:00');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // The typed times mean the times the user was looking at: the seeded New York day
      // (July 4th) at 09:00 and 10:00 New York time, the timezone the event moves to.
      const updated = getUpdatedEvent();
      expect(Boolean(updated.allDay)).to.equal(false);
      expect(updated.timezone).to.equal('America/New_York');
      expect(updated.start).to.equal('2025-07-04T09:00:00');
      expect(updated.end).to.equal('2025-07-04T10:00:00');
    });

    describe('toggling all-day', () => {
      const runningInNewYork = () =>
        EventBuilder.new()
          .title('Running')
          .withDataTimezone('America/New_York')
          .span('2025-05-26T07:30:00', '2025-05-26T08:15:00');

      beforeEach(() => {
        // 06:20 in New York.
        vi.setSystemTime(new Date('2025-07-04T10:20:00Z'));
      });

      it('should fill the times of an all-day event made timed with the next display hour and the default duration', async () => {
        const { user, getUpdatedEvent } = renderEditDialog(
          EventBuilder.new().title('Trip').span('2025-07-04', '2025-07-05', { allDay: true }),
          'America/New_York',
        );

        await user.click(screen.getByRole('switch', { name: /all day/i }));

        expect(screen.getByLabelText(/start time/i)).to.have.value('07:00');
        expect(screen.getByLabelText(/end time/i)).to.have.value('07:30');
        expect(screen.getByLabelText(/start date/i)).to.have.value('2025-07-04');
        expect(screen.getByLabelText(/end date/i)).to.have.value('2025-07-04');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        const updated = getUpdatedEvent();
        expect(Boolean(updated.allDay)).to.equal(false);
        expect(updated.timezone).to.equal('America/New_York');
        expect(updated.start).to.equal('2025-07-04T07:00:00');
        expect(updated.end).to.equal('2025-07-04T07:30:00');
      });

      it('should keep both dates of a multi-day all-day event made timed', async () => {
        const { user, getUpdatedEvent } = renderEditDialog(
          EventBuilder.new().title('Trip').span('2025-07-04', '2025-07-06', { allDay: true }),
          'UTC',
        );

        await user.click(screen.getByRole('switch', { name: /all day/i }));
        await user.click(screen.getByRole('button', { name: 'Save' }));

        const updated = getUpdatedEvent();
        expect(updated.start).to.equal('2025-07-04T11:00:00');
        expect(updated.end).to.equal('2025-07-05T11:30:00');
      });

      it('should restore the times of a timed event made all-day and timed again', async () => {
        const { user, event, getUpdatedEvent } = renderEditDialog(
          runningInNewYork(),
          'America/New_York',
        );

        const allDaySwitch = screen.getByRole('switch', { name: /all day/i });
        await user.click(allDaySwitch);
        await user.click(allDaySwitch);

        expect(screen.getByLabelText(/start time/i)).to.have.value('07:30');
        expect(screen.getByLabelText(/end time/i)).to.have.value('08:15');
        await user.click(screen.getByRole('button', { name: 'Save' }));

        const updated = getUpdatedEvent();
        expect(updated.start).to.equal(event.start);
        expect(updated.end).to.equal(event.end);
      });

      it('should save a timed event made all-day on its dates', async () => {
        const { user, getUpdatedEvent } = renderEditDialog(runningInNewYork(), 'America/New_York');

        await user.click(screen.getByRole('switch', { name: /all day/i }));
        await user.click(screen.getByRole('button', { name: 'Save' }));

        const updated = getUpdatedEvent();
        expect(updated.allDay).to.equal(true);
        expect(updated.start).to.equal('2025-05-26');
        expect(updated.end).to.equal('2025-05-27');
      });

      it('should make a timed event all-day on the day the form shows', async () => {
        // 23:00 in New York on July 4th is displayed on July 5th in Tokyo, the day the form shows.
        const { user, getUpdatedEvent } = renderEditDialog(
          EventBuilder.new()
            .title('Call')
            .withDataTimezone('America/New_York')
            .span('2025-07-04T23:00:00', '2025-07-04T23:30:00'),
          'Asia/Tokyo',
        );

        await user.click(screen.getByRole('switch', { name: /all day/i }));
        await user.click(screen.getByRole('button', { name: 'Save' }));

        const updated = getUpdatedEvent();
        expect(updated.allDay).to.equal(true);
        expect(updated.start).to.equal('2025-07-05');
        expect(updated.end).to.equal('2025-07-06');
      });

      it('should fill the default times only once in a session', async () => {
        const { user } = renderEditDialog(
          EventBuilder.new().title('Trip').span('2025-07-04', '2025-07-05', { allDay: true }),
          'UTC',
        );

        const allDaySwitch = screen.getByRole('switch', { name: /all day/i });
        await user.click(allDaySwitch);
        const startTimeInput = screen.getByLabelText(/start time/i);
        const endTimeInput = screen.getByLabelText(/end time/i);
        expect(startTimeInput).to.have.value('11:00');
        expect(endTimeInput).to.have.value('11:30');
        // The same times as the placeholders of the all-day event, so they are not dirty values.
        await user.clear(startTimeInput);
        await user.type(startTimeInput, '00:00');
        await user.clear(endTimeInput);
        await user.type(endTimeInput, '23:59');
        await user.click(allDaySwitch);
        await user.click(allDaySwitch);

        expect(screen.getByLabelText(/start time/i)).to.have.value('00:00');
        expect(screen.getByLabelText(/end time/i)).to.have.value('23:59');
      });

      it('should keep the dates of an all-day event made timed late in the day and all-day again', async () => {
        vi.setSystemTime(new Date('2025-07-04T22:10:00Z'));
        const { user, event, getUpdatedEvent } = renderEditDialog(
          EventBuilder.new().title('Trip').span('2025-07-04', '2025-07-05', { allDay: true }),
          'UTC',
          { eventCreation: { duration: 60 } },
        );

        const allDaySwitch = screen.getByRole('switch', { name: /all day/i });
        await user.click(allDaySwitch);

        expect(screen.getByLabelText(/start time/i)).to.have.value('23:00');
        expect(screen.getByLabelText(/end time/i)).to.have.value('23:59');
        expect(screen.getByLabelText(/end date/i)).to.have.value('2025-07-04');
        await user.click(allDaySwitch);
        await user.click(screen.getByRole('button', { name: 'Save' }));

        const updated = getUpdatedEvent();
        expect(updated.start).to.equal(event.start);
        expect(updated.end).to.equal(event.end);
      });

      it('should save an all-day event made timed late in the day on its own day', async () => {
        vi.setSystemTime(new Date('2025-07-04T22:10:00Z'));
        const { user, getUpdatedEvent } = renderEditDialog(
          EventBuilder.new().title('Trip').span('2025-07-04', '2025-07-05', { allDay: true }),
          'UTC',
          { eventCreation: { duration: 60 } },
        );

        await user.click(screen.getByRole('switch', { name: /all day/i }));
        await user.click(screen.getByRole('button', { name: 'Save' }));

        const updated = getUpdatedEvent();
        expect(updated.start).to.equal('2025-07-04T23:00:00');
        expect(updated.end).to.equal('2025-07-04T23:59:00');
      });
    });

    describe('across DST transitions', () => {
      async function editAndSave(
        user: ReturnType<typeof renderEditDialog>['user'],
        fields: [RegExp, string][],
      ) {
        for (const [label, value] of fields) {
          const input = screen.getByLabelText(label);
          // eslint-disable-next-line no-await-in-loop
          await user.clear(input);
          // eslint-disable-next-line no-await-in-loop
          await user.type(input, value);
        }
        await user.click(screen.getByRole('button', { name: 'Save' }));
      }

      // Santiago leaves summer time at the end of April 4th, 2026, when 24:00 becomes 23:00.
      it('should end an all-day event on the day after a day whose last hour is repeated', async () => {
        const { user, getUpdatedEvent } = renderEditDialog(
          EventBuilder.new()
            .withDataTimezone('UTC')
            .span('2026-04-02', '2026-04-04', { allDay: true }),
          'America/Santiago',
        );

        await editAndSave(user, [[/end date/i, '2026-04-04']]);

        expect(getUpdatedEvent().end).to.equal('2026-04-05');
      });

      it.skipIf(!isJSDOM)(
        'should read the edited days of an all-day event in the display timezone, whatever the timezone of the system',
        async () => {
          setSystemTimezone('Australia/Lord_Howe');
          const { user, getUpdatedEvent } = renderEditDialog(
            EventBuilder.new()
              .withDataTimezone('UTC')
              .span('2026-04-02', '2026-04-04', { allDay: true }),
            'America/Santiago',
          );

          await editAndSave(user, [
            [/end date/i, '2026-04-05'],
            [/start date/i, '2026-04-05'],
          ]);

          // April 5th in Santiago.
          const updated = getUpdatedEvent();
          expect(updated.start).to.equal('2026-04-05');
          expect(updated.end).to.equal('2026-04-06');
        },
      );

      // Paris leaves summer time on October 25th, 2026, when 03:00 becomes 02:00.
      it('should resolve a time a DST transition repeats to its first occurrence', async () => {
        const { user, getUpdatedEvent } = renderEditDialog(
          EventBuilder.new()
            .withDataTimezone('UTC')
            .span('2026-10-25T08:00:00', '2026-10-25T09:00:00'),
          'Europe/Paris',
        );

        await editAndSave(user, [[/start time/i, '02:30']]);

        // 02:30 +02:00, before the clocks go back.
        expect(getUpdatedEvent().start).to.equal('2026-10-25T00:30:00');
      });
    });
  });

  it('should not render the resource select when there are no resources, but should keep the color picker', () => {
    const noResourceEvent: SchedulerEvent = EventBuilder.new()
      .title('Running')
      .description('Morning run')
      .singleDay('2025-05-26T07:30:00Z', 45)
      .build();

    render(
      <EventCalendarProvider events={[noResourceEvent]}>
        <EventDialogContent
          open
          {...defaultProps}
          occurrence={EventBuilder.new()
            .id(noResourceEvent.id)
            .title(noResourceEvent.title)
            .span(noResourceEvent.start, noResourceEvent.end)
            .toOccurrence()}
        />
      </EventCalendarProvider>,
    );

    // The section still renders with a header matching its actual contents, and the color
    // picker is still there...
    expect(screen.queryByText('Resource & color')).to.equal(null);
    expect(screen.getByText('Color')).not.to.equal(null);
    expect(screen.getByRole('group', { name: 'Event color' })).not.to.equal(null);

    // ...but the resource select itself is gone since there are no resources to pick from.
    expect(screen.queryByRole('combobox', { name: 'Resource' })).to.equal(null);
    expect(screen.queryByText('No resource')).to.equal(null);
  });

  it('should allow saving when shouldEventRequireResource is true but no resources are configured', async () => {
    const onClose = vi.fn();
    const onEventsChange = vi.fn();
    const noResourceEvent: SchedulerEvent = EventBuilder.new()
      .title('Running')
      .description('Morning run')
      .singleDay('2025-05-26T07:30:00Z', 45)
      .build();

    // The store itself warns in dev about this contradictory configuration; what this test
    // guards against is that warning turning into a silent, unrecoverable submit failure now
    // that the resource picker (and its error message) no longer renders.
    await expect(async () => {
      const { user } = render(
        <EventCalendarProvider
          events={[noResourceEvent]}
          shouldEventRequireResource
          onEventsChange={onEventsChange}
        >
          <EventDialogContent
            open
            {...defaultProps}
            onClose={onClose}
            occurrence={EventBuilder.new()
              .id(noResourceEvent.id)
              .title(noResourceEvent.title)
              .span(noResourceEvent.start, noResourceEvent.end)
              .toOccurrence()}
          />
        </EventCalendarProvider>,
      );

      await user.click(screen.getByRole('button', { name: 'Save' }));
    }).toWarnDev([
      'MUI X Scheduler: `shouldEventRequireResource` is `true` but no resources are configured.',
    ]);

    expect(onClose.mock.calls.length).to.equal(1);
    expect(onEventsChange.mock.calls.length).to.equal(1);
    expect(screen.queryByRole('alert')).to.equal(null);
  });

  it('should discard the draft when the dialog is closed and reopened', async () => {
    const { user } = render(
      <EventCalendarProvider
        events={[DEFAULT_EVENT]}
        resources={resources}
        visibleDate={createDate('2025-05-26T00:00:00Z')}
      >
        <EventDialogProvider>
          <MonthView />
        </EventDialogProvider>
      </EventCalendarProvider>,
    );

    const eventButton = screen.getByRole('button', { name: /^Running,/ });
    await user.click(eventButton);
    const titleInput = await screen.findByLabelText(/event title/i);
    await user.type(titleInput, ' edited');
    expect(titleInput).to.have.value('Running edited');

    // Escape unmounts the focused input. Let the grid finish restoring focus
    // before reopening the dialog so its update settles in both React 18 and 19.
    await user.keyboard('{Escape}');
    await waitFor(() => expect(eventButton).toHaveFocus());
    expect(screen.queryByLabelText(/event title/i)).to.equal(null);

    await user.click(eventButton);
    expect(await screen.findByLabelText(/event title/i)).to.have.value(DEFAULT_EVENT.title);
  });

  describe('Deletion', () => {
    function renderDialogProvider(providerProps: Record<string, unknown> = {}) {
      return render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          visibleDate={createDate('2025-05-26T00:00:00Z')}
          {...providerProps}
        >
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );
    }

    // `renderDialogProvider`'s fixed `events` array never actually removes the event from the DOM
    // on delete (the store warns if nothing feeds `onEventsChange` back into it), which can't
    // exercise what happens to focus once an occurrence really unmounts. This one is controlled.
    function renderStatefulDialogProvider(providerProps: Record<string, unknown> = {}) {
      function StatefulProvider() {
        const [events, setEvents] = React.useState<SchedulerEvent[]>([DEFAULT_EVENT]);
        return (
          <EventCalendarProvider
            events={events}
            onEventsChange={setEvents}
            resources={resources}
            visibleDate={createDate('2025-05-26T00:00:00Z')}
            {...providerProps}
          >
            <EventDialogProvider>
              <MonthView />
            </EventDialogProvider>
          </EventCalendarProvider>
        );
      }

      return render(<StatefulProvider />);
    }

    it('should open the delete confirmation dialog instead of deleting immediately when the dialog Delete event is clicked', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderDialogProvider({ onEventsChange });

      await user.click(screen.getByText(DEFAULT_EVENT.title));
      await user.click(await screen.findByRole('button', { name: 'Delete event' }));

      expect(screen.getByRole('dialog', { name: /delete this event/i })).not.to.equal(null);
      expect(onEventsChange.mock.calls.length).to.equal(0);
    });

    it('should delete the event and close the dialog once Delete event is confirmed', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderDialogProvider({ onEventsChange });

      await user.click(screen.getByText(DEFAULT_EVENT.title));
      await user.click(await screen.findByRole('button', { name: 'Delete event' }));
      // The event dialog's own delete button shares the same accessible name, so the confirm
      // click is scoped to the confirmation dialog.
      const dialog = screen.getByRole('dialog', { name: /delete this event/i });
      await user.click(within(dialog).getByRole('button', { name: 'Delete event' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      expect(onEventsChange.mock.calls[0][0]).to.have.length(0);
      await waitFor(() => {
        expect(screen.queryByLabelText(/event title/i)).to.equal(null);
      });
    });

    it('should keep the event and the dialog open when Cancel is clicked in the confirmation dialog', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderDialogProvider({ onEventsChange });

      await user.click(screen.getByText(DEFAULT_EVENT.title));
      await user.click(await screen.findByRole('button', { name: 'Delete event' }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: /delete this event/i })).to.equal(null);
      });
      expect(screen.getByLabelText(/event title/i)).to.have.value(DEFAULT_EVENT.title);
    });

    it('should move focus to the owning grid cell after a confirmed Delete', async () => {
      const { user } = renderStatefulDialogProvider();
      const cell = screen.getByText(DEFAULT_EVENT.title).closest<HTMLElement>('[role="gridcell"]')!;

      await user.click(screen.getByText(DEFAULT_EVENT.title));
      await user.click(await screen.findByRole('button', { name: 'Delete event' }));
      const dialog = screen.getByRole('dialog', { name: /delete this event/i });
      await user.click(within(dialog).getByRole('button', { name: 'Delete event' }));

      // Confirms the event actually unmounts here, so the assertion below exercises the real
      // focus-loss scenario, not a no-op.
      await waitFor(() => {
        expect(screen.queryByText(DEFAULT_EVENT.title)).to.equal(null);
      });
      // The fallback focus is deferred past the dialog's own focus trap releasing.
      await waitFor(() => {
        expect(document.activeElement).to.equal(cell);
      });
    });

    it('should move focus to the owning grid cell after a delete with no confirmation', async () => {
      const { user } = renderStatefulDialogProvider({ eventDeletion: { confirmation: false } });
      const cell = screen.getByText(DEFAULT_EVENT.title).closest<HTMLElement>('[role="gridcell"]')!;

      await user.click(screen.getByText(DEFAULT_EVENT.title));
      await user.click(await screen.findByRole('button', { name: 'Delete event' }));

      await waitFor(() => {
        expect(screen.queryByText(DEFAULT_EVENT.title)).to.equal(null);
      });
      await waitFor(() => {
        expect(document.activeElement).to.equal(cell);
      });
    });

    it('should return focus to the dialog Delete event button after Cancel', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderDialogProvider({ onEventsChange });

      await user.click(screen.getByText(DEFAULT_EVENT.title));
      const deleteButton = await screen.findByRole('button', { name: 'Delete event' });
      await user.click(deleteButton);
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      // The dialog closes through an exit transition, so it lingers in the DOM for a tick —
      // asserting before it's gone would only catch focus still sitting inside it.
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: /delete this event/i })).to.equal(null);
      });
      // Nothing was deleted, so MUI's own restore-on-close returns focus to the dialog's Delete
      // event button — the element that had it when the confirmation dialog opened.
      expect(document.activeElement).to.equal(deleteButton);
    });

    it('should delete the event immediately, with no confirmation, when `eventDeletion.confirmation` is `false`', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderDialogProvider({
        onEventsChange,
        eventDeletion: { confirmation: false },
      });

      await user.click(screen.getByText(DEFAULT_EVENT.title));
      await user.click(await screen.findByRole('button', { name: 'Delete event' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      expect(onEventsChange.mock.calls[0][0]).to.have.length(0);
      expect(screen.queryByRole('dialog', { name: /delete this event/i })).to.equal(null);
      expect(screen.queryByLabelText(/event title/i)).to.equal(null);
    });

    it('should not render the Delete event button when `eventDeletion` is `false`, while Save still applies the changes', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderDialogProvider({ onEventsChange, eventDeletion: false });

      await user.click(screen.getByText(DEFAULT_EVENT.title));
      const titleInput = await screen.findByRole('textbox', { name: /event title/i });

      expect(screen.queryByRole('button', { name: 'Delete event' })).to.equal(null);

      await user.type(titleInput, ' (renamed)');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      expect(onEventsChange.mock.lastCall?.[0][0].title).to.equal(
        `${DEFAULT_EVENT.title} (renamed)`,
      );
    });

    it('should not render the Delete event button when creating an event', async () => {
      const { user } = renderDialogProvider({ onEventsChange: vi.fn() });
      const cell = screen.getByRole('gridcell', { name: /May 27,/ });

      act(() => {
        cell.focus();
      });
      await user.keyboard('c');

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByRole('button', { name: 'Save' })).not.to.equal(null);
      expect(within(dialog).queryByRole('button', { name: 'Delete event' })).to.equal(null);
    });
  });

  it('should not render the recurrence tab when no slot is provided', () => {
    render(
      <EventCalendarProvider events={[DEFAULT_EVENT]} resources={resources}>
        <EventDialogContent open {...defaultProps} />
      </EventCalendarProvider>,
    );

    expect(screen.queryByRole('tab', { name: /recurrence/i })).to.equal(null);
    expect(screen.queryByRole('tab', { name: /general/i })).to.equal(null);
  });

  it('should not render the recurrence label on a readonly event with rrule', () => {
    const readonlyRecurringEvent: SchedulerEvent = EventBuilder.new()
      .title('Weekly standup')
      .singleDay('2025-05-26T07:30:00Z', 45)
      .resource(personalResource)
      .recurrent('DAILY')
      .readOnly()
      .build();

    expect(() => {
      render(
        <EventCalendarProvider events={[readonlyRecurringEvent]} resources={resources}>
          <EventDialogContent
            open
            {...defaultProps}
            occurrence={EventBuilder.new()
              .id(readonlyRecurringEvent.id)
              .title(readonlyRecurringEvent.title)
              .span(readonlyRecurringEvent.start, readonlyRecurringEvent.end)
              .resource(personalResource)
              .recurrent('DAILY')
              .toOccurrence()}
          />
        </EventCalendarProvider>,
      );
    }).toWarnDev([
      'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
    ]);

    expect(screen.queryByText(/repeats/i)).to.equal(null);
  });

  it('should keep the rrule of an event when only the title is edited', async () => {
    const recurringEvent: SchedulerEvent = EventBuilder.new()
      .title('Weekly standup')
      .singleDay('2025-05-26T07:30:00Z', 45)
      .resource(personalResource)
      .recurrent('DAILY')
      .build();
    const onEventsChange = vi.fn();

    let user!: ReturnType<typeof render>['user'];
    expect(() => {
      ({ user } = render(
        <EventCalendarProvider
          events={[recurringEvent]}
          resources={resources}
          onEventsChange={onEventsChange}
        >
          <EventDialogContent
            open
            {...defaultProps}
            occurrence={EventBuilder.new()
              .id(recurringEvent.id)
              .title(recurringEvent.title)
              .span(recurringEvent.start, recurringEvent.end)
              .resource(personalResource)
              .toOccurrence()}
          />
        </EventCalendarProvider>,
      ));
    }).toWarnDev([
      'MUI X Scheduler: Recurring events are not enabled. The `rrule` property will be ignored.',
    ]);

    await user.type(screen.getByRole('textbox', { name: /event title/i }), ' (renamed)');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onEventsChange.mock.calls.length).to.equal(1);
    const [updated] = onEventsChange.mock.calls[0][0];
    expect(updated.title).to.equal('Weekly standup (renamed)');
    expect(updated.rrule).to.deep.equal(recurringEvent.rrule);
  });

  describe('drag', () => {
    const originalMatchMedia = window.matchMedia;
    afterEach(() => {
      window.matchMedia = originalMatchMedia;
    });

    function renderDialog(props: Partial<typeof defaultProps> = {}) {
      render(
        <EventCalendarProvider events={[DEFAULT_EVENT]} resources={resources}>
          <EventDialogContent open {...defaultProps} {...props} />
        </EventCalendarProvider>,
      );
      return { dialog: screen.getByRole('dialog'), header: document.querySelector('header')! };
    }

    function renderReadonlyDialog() {
      const readonlyEvent: SchedulerEvent = EventBuilder.new()
        .title('Running')
        .description('Morning run')
        .singleDay('2025-05-26T07:30:00Z', 45)
        .resource(personalResource)
        .readOnly()
        .build();

      render(
        <EventCalendarProvider events={[readonlyEvent]} resources={resources}>
          <EventDialogContent
            open
            {...defaultProps}
            occurrence={EventBuilder.new()
              .id(readonlyEvent.id)
              .title(readonlyEvent.title)
              .description('Morning run')
              .span(readonlyEvent.start, readonlyEvent.end)
              .resource(personalResource)
              .toOccurrence()}
          />
        </EventCalendarProvider>,
      );
      return {
        dialog: screen.getByRole('dialog'),
        header: document.querySelector('header')!,
        details: screen.getByText('Morning run'),
      };
    }

    it('should move from its header', () => {
      const { dialog, header } = renderDialog();

      startDrag(header);
      dropDrag(header, { clientX: 30, clientY: 20 });

      expect(dialog.style.transform).to.equal('translate(30px, 20px)');
    });

    it('should move from its header on touch after a long press', async () => {
      const { dialog, header } = renderDialog();

      await startLongPressDrag(header, { clientX: 0, clientY: 0 });
      moveDrag(header, { pointerType: 'touch', clientX: 30, clientY: 20 });
      dropDrag(header, { pointerType: 'touch', clientX: 30, clientY: 20 });

      expect(dialog.style.transform).to.equal('translate(30px, 20px)');
    });

    it('should not move from the title field on touch', async () => {
      const { dialog } = renderDialog();
      const titleInput = screen.getByRole('textbox', { name: /event title/i });

      await startLongPressDrag(titleInput, { expectDrag: false });
      dropDrag(titleInput, { pointerType: 'touch', clientX: 30, clientY: 20 });

      expect(dialog.style.transform).to.equal('none');
    });

    it.skipIf(isJSDOM)('should keep the title field selectable inside the header handle', () => {
      renderDialog();

      // The engine makes the handle unselectable, and Safari then refuses typing in the field.
      expect(
        getComputedStyle(screen.getByRole('textbox', { name: /event title/i })).userSelect,
      ).to.equal('text');
    });

    it('should not move from its content, so the form keeps its own pointer gestures', () => {
      const { dialog } = renderDialog();
      const form = dialog.querySelector('form')!;

      startDrag(form, { expectDrag: false });
      dropDrag(form, { clientX: 30, clientY: 20 });

      // Positioned at its anchor, and not moved.
      expect(dialog.style.transform).to.equal('none');
    });

    it('should cancel the drag on Escape without closing the dialog', async () => {
      const onClose = vi.fn();
      const { dialog, header } = renderDialog({ onClose });
      // The focused field, inside the dialog, receives the key press.
      const titleInput = screen.getByRole('textbox', { name: /event title/i });
      startDrag(header);
      dropDrag(header, { clientX: 30, clientY: 20 });

      startDrag(header);
      await moveDragAndWait(header, { clientX: 100, clientY: 100 });
      expect(dialog.style.transform).to.equal('translate(130px, 120px)');

      fireEvent.keyDown(titleInput, { key: 'Escape' });

      expect(dialog.style.transform).to.equal('translate(30px, 20px)');
      expect(onClose.mock.calls.length).to.equal(0);

      // Once no drag is active, Escape closes the dialog again.
      fireEvent.keyDown(titleInput, { key: 'Escape' });
      expect(onClose.mock.calls.length).to.equal(1);
    });

    it('should return to its anchored position when the window is resized', () => {
      const { dialog, header } = renderDialog();
      startDrag(header);
      dropDrag(header, { clientX: 30, clientY: 20 });

      act(() => {
        window.dispatchEvent(new Event('resize'));
      });

      expect(dialog.style.transform).to.equal('none');
    });

    it('should move a read-only dialog from its details with a fine pointer', () => {
      window.matchMedia = createMatchMedia(false);
      const { dialog, details } = renderReadonlyDialog();

      startDrag(details);
      dropDrag(details, { clientX: 30, clientY: 20 });

      expect(dialog.style.transform).to.equal('translate(30px, 20px)');
    });

    it('should move a read-only dialog only from its header on a coarse pointer', async () => {
      window.matchMedia = createMatchMedia(true);
      const { dialog, header, details } = renderReadonlyDialog();

      // A long press on the details selects their text instead.
      await startLongPressDrag(details, { expectDrag: false });
      dropDrag(details, { pointerType: 'touch', clientX: 30, clientY: 20 });
      expect(dialog.style.transform).to.equal('none');

      await startLongPressDrag(header, { clientX: 0, clientY: 0 });
      moveDrag(header, { pointerType: 'touch', clientX: 30, clientY: 20 });
      dropDrag(header, { pointerType: 'touch', clientX: 30, clientY: 20 });
      expect(dialog.style.transform).to.equal('translate(30px, 20px)');
    });

    it.skipIf(isJSDOM)('should keep the details of a readonly event selectable', () => {
      const { details } = renderReadonlyDialog();

      // The whole content of the dialog is a drag handle, which the engine makes unselectable.
      expect(getComputedStyle(details).userSelect).to.equal('text');
    });
  });

  it('should warn when a custom event property collides with a built-in form key', () => {
    const eventWithCollidingProperty = {
      ...DEFAULT_EVENT,
      startDate: 'project-kickoff',
    } as SchedulerEvent;

    expect(() => {
      render(
        <EventCalendarProvider events={[eventWithCollidingProperty]} resources={resources}>
          <EventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );
    }).toWarnDev([
      'MUI X Scheduler: The event model contains a custom property "startDate" that collides with a built-in form key.',
    ]);
  });

  describe('read-only date and time', () => {
    function renderReadonlyDetails(builder: EventBuilder, displayTimezone?: string) {
      if (displayTimezone) {
        builder.withDisplayTimezone(displayTimezone);
      }
      const event: SchedulerEvent = builder.readOnly().build();

      render(
        <EventCalendarProvider events={[event]} displayTimezone={displayTimezone}>
          <EventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
        </EventCalendarProvider>,
      );

      const label = document.querySelector<HTMLElement>(
        `.${eventCalendarClasses.eventDialogDateTimeLabel}`,
      )!;
      const times = Array.from(label.querySelectorAll('time')).map((time) =>
        time.getAttribute('datetime'),
      );
      return { text: label.textContent, times };
    }

    it('should show the date and the time range of a single-day event', () => {
      const { text, times } = renderReadonlyDetails(
        EventBuilder.new().span('2025-05-26T07:30:00Z', '2025-05-26T08:15:00Z'),
      );

      expect(text).to.equal('Monday, May 26, 2025, 7:30 AM - 8:15 AM');
      expect(times).to.deep.equal(['2025-05-26T07:30:00', '2025-05-26T08:15:00']);
    });

    it('should show the end date of a multi-day timed event', () => {
      const { text, times } = renderReadonlyDetails(
        EventBuilder.new().span('2025-05-03T13:30:00Z', '2025-05-05T14:15:00Z'),
      );

      expect(text).to.equal('Saturday, May 3, 2025, 1:30 PM - Monday, May 5, 2025, 2:15 PM');
      expect(times).to.deep.equal(['2025-05-03T13:30:00', '2025-05-05T14:15:00']);
    });

    it('should show a timed event ending at midnight as a multi-day event, like the grid', () => {
      const { text } = renderReadonlyDetails(
        EventBuilder.new().span('2025-05-26T22:00:00Z', '2025-05-27T00:00:00Z'),
      );

      expect(text).to.equal('Monday, May 26, 2025, 10:00 PM - Tuesday, May 27, 2025, 12:00 AM');
    });

    it('should show the dates and times in the display timezone', () => {
      const { text, times } = renderReadonlyDetails(
        EventBuilder.new().span('2025-05-26T07:30:00Z', '2025-05-26T08:15:00Z'),
        'Asia/Tokyo',
      );

      expect(text).to.equal('Monday, May 26, 2025, 4:30 PM - 5:15 PM');
      expect(times).to.deep.equal(['2025-05-26T16:30:00', '2025-05-26T17:15:00']);
    });

    it('should show both dates when the event crosses midnight only in the display timezone', () => {
      const { text } = renderReadonlyDetails(
        EventBuilder.new().span('2025-05-26T14:30:00Z', '2025-05-26T15:15:00Z'),
        'Asia/Tokyo',
      );

      expect(text).to.equal('Monday, May 26, 2025, 11:30 PM - Tuesday, May 27, 2025, 12:15 AM');
    });

    // Browsers cannot change their timezone through process.env.TZ.
    it.skipIf(!isJSDOM)(
      'should show both dates of an event on two days of the display timezone, whatever the timezone of the system',
      () => {
        // Pacific/Apia skipped December 30th, 2011.
        setSystemTimezone('Pacific/Apia');
        const { text } = renderReadonlyDetails(
          EventBuilder.new().span('2011-12-30T15:00:00Z', '2011-12-31T15:00:00Z'),
          'America/New_York',
        );

        expect(text).to.equal(
          'Friday, December 30, 2011, 10:00 AM - Saturday, December 31, 2011, 10:00 AM',
        );
      },
    );

    it('should show a single date when the event crosses midnight only in its own timezone', () => {
      const { text } = renderReadonlyDetails(
        EventBuilder.new().span('2025-05-26T23:30:00Z', '2025-05-27T00:15:00Z'),
        'Asia/Tokyo',
      );

      expect(text).to.equal('Tuesday, May 27, 2025, 8:30 AM - 9:15 AM');
    });

    it('should show the date of a single-day all-day event', () => {
      const { text, times } = renderReadonlyDetails(
        EventBuilder.new().span('2025-05-26', '2025-05-27', { allDay: true }),
      );

      expect(text).to.equal('Monday, May 26, 2025, All Day');
      expect(times).to.deep.equal(['2025-05-26']);
    });

    it('should show the date range of a multi-day all-day event', () => {
      const { text, times } = renderReadonlyDetails(
        EventBuilder.new().span('2025-05-03', '2025-05-06', { allDay: true }),
      );

      expect(text).to.equal('Saturday, May 3, 2025 - Monday, May 5, 2025, All Day');
      expect(times).to.deep.equal(['2025-05-03', '2025-05-05']);
    });
  });

  describe('read-only description', () => {
    // The line breaks only show with a real layout.
    it.skipIf(isJSDOM)('should keep the line breaks of the description', () => {
      const builder = EventBuilder.new()
        .span('2025-05-26T07:30:00Z', '2025-05-26T08:15:00Z')
        .description('Summary\n\nBring a laptop.')
        .readOnly();

      render(
        <EventCalendarProvider events={[builder.build()]}>
          <EventDialogContent open {...defaultProps} occurrence={builder.toOccurrence()} />
        </EventCalendarProvider>,
      );

      const description = document.querySelector<HTMLElement>(
        `.${eventCalendarClasses.eventDialogDescriptionLabel}`,
      )!;
      expect(description.innerText).to.equal('Summary\n\nBring a laptop.');
    });
  });

  describe('eventDialogGeneralTab slot', () => {
    // `defaultProps.occurrence` has no description, and the seeding assertions below need one.
    const occurrenceWithDescription = EventBuilder.new()
      .id(DEFAULT_EVENT.id)
      .title(DEFAULT_EVENT.title)
      .description('Morning run')
      .span(DEFAULT_EVENT.start, DEFAULT_EVENT.end)
      .resource(personalResource)
      .toOccurrence();

    function CustomSection() {
      const priority = useEventDialogFormField('priority', { defaultValue: 'normal' });
      return (
        <input
          aria-label="Priority"
          value={priority.value}
          onChange={(event) => priority.setValue(event.target.value)}
        />
      );
    }

    function renderWithSlot(
      slots: SchedulerSlots,
      providerProps?: Partial<React.ComponentProps<typeof EventCalendarProvider>>,
      occurrence = occurrenceWithDescription,
      slotProps?: SchedulerSlotProps,
    ) {
      return render(
        <EventCalendarProvider events={[DEFAULT_EVENT]} resources={resources} {...providerProps}>
          <SchedulerSlotsProvider slots={slots} slotProps={slotProps}>
            <EventDialogContent open {...defaultProps} occurrence={occurrence} />
          </SchedulerSlotsProvider>
        </EventCalendarProvider>,
      );
    }

    it('should render the slot content instead of the default sections', () => {
      renderWithSlot({ eventDialogGeneralTab: CustomSection });

      expect(screen.getByRole('textbox', { name: 'Priority' })).not.to.equal(null);
      expect(screen.queryByText('Date & time')).to.equal(null);
      expect(screen.queryByRole('textbox', { name: 'Description' })).to.equal(null);
    });

    function renderCreation(
      generalTab: React.ComponentType,
      onEventsChange: (events: SchedulerEvent[]) => void = () => {},
    ) {
      const start = createDate('2025-05-26T07:30:00Z');
      const end = createDate('2025-05-26T08:15:00Z');
      const creationOccurrence = EventBuilder.new()
        .id('placeholder-id')
        .title('')
        .span('2025-05-26T07:30:00Z', '2025-05-26T08:15:00Z')
        .toOccurrence();

      let schedulerStore!: AnyEventCalendarStore;
      const view = render(
        <EventCalendarProvider events={[]} resources={resources} onEventsChange={onEventsChange}>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) => {
              schedulerStore = store;
              store.setOccurrencePlaceholder({
                type: 'creation',
                surfaceType: 'time-grid',
                start: start.getTime(),
                end: end.getTime(),
                lockSurfaceType: false,
                resourceId: null,
              });
            }}
          />
          <SchedulerSlotsProvider
            slots={{ eventDialogGeneralTab: generalTab }}
            slotProps={undefined}
          >
            <EventDialogContent open {...defaultProps} occurrence={creationOccurrence} />
          </SchedulerSlotsProvider>
        </EventCalendarProvider>,
      );
      const getPlaceholder = () =>
        schedulerOccurrencePlaceholderSelectors.value(schedulerStore.state)!;
      return { ...view, getPlaceholder };
    }

    it('should save an edited custom field when creating an event', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderCreation(CustomSection, onEventsChange);

      await user.type(screen.getByRole('textbox', { name: /event title/i }), 'Meeting');
      const priority = screen.getByRole('textbox', { name: 'Priority' });
      await user.clear(priority);
      await user.type(priority, 'high');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      const [created] = onEventsChange.mock.calls[0][0];
      expect(created.priority).to.equal('high');
    });

    it('should omit an untouched default when creating an event', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderCreation(CustomSection, onEventsChange);

      expect(screen.getByRole('textbox', { name: 'Priority' })).to.have.value('normal');
      await user.type(screen.getByRole('textbox', { name: /event title/i }), 'Meeting');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      const [created] = onEventsChange.mock.calls[0][0];
      expect(created).not.to.have.property('priority');
    });

    it('should not re-render the slot content when a creation keystroke pushes the placeholder', () => {
      const onRender = vi.fn();
      function RenderProbe() {
        const priority = useEventDialogFormField('priority', { defaultValue: 'normal' });
        onRender();
        return (
          <input
            aria-label="Priority"
            value={priority.value}
            onChange={(event) => priority.setValue(event.target.value)}
          />
        );
      }
      function CreationSections() {
        return (
          <React.Fragment>
            <EventDialogDateTimeSection />
            <RenderProbe />
          </React.Fragment>
        );
      }
      const { getPlaceholder } = renderCreation(CreationSections);

      const rendersBefore = onRender.mock.calls.length;
      fireEvent.change(screen.getByLabelText(/start date/i), { target: { value: '2025-05-27' } });

      // The write pushes a placeholder into the scheduler store; the dialog must not
      // re-render wholesale for it, only the fields bound to the written keys.
      expect(screen.getByLabelText(/start date/i)).to.have.value('2025-05-27');
      expect(onRender.mock.calls.length).to.equal(rendersBefore);

      expect(toPlainDate(getPlaceholder().start, 'default')).toEqualPlainDate('2025-05-27');
    });

    it('should keep the placeholder in place while a custom field holds a date that does not exist', () => {
      function CustomEndDateField() {
        const endDate = useEventDialogFormField('endDate');
        return (
          <input
            aria-label="End date"
            value={endDate.value}
            onChange={(event) => endDate.setValue(event.target.value)}
          />
        );
      }
      const { getPlaceholder } = renderCreation(CustomEndDateField);
      const placeholderBefore = getPlaceholder();

      fireEvent.change(screen.getByRole('textbox', { name: 'End date' }), {
        target: { value: '2025-06-31' },
      });

      expect(getPlaceholder()).to.deep.equal(placeholderBefore);
    });

    it('should open the dialog for an event with a property named hasOwnProperty', () => {
      const shadowingEvent = { ...DEFAULT_EVENT, hasOwnProperty: 'shadowed' } as SchedulerEvent;
      renderWithSlot({ eventDialogGeneralTab: CustomSection }, { events: [shadowingEvent] });

      expect(screen.getByRole('textbox', { name: 'Priority' })).not.to.equal(null);
    });

    it('should apply the default value when the model carries the key with an explicit undefined', () => {
      // e.g. `{ ...event, priority: maybeValue }` with an undefined `maybeValue`
      const eventWithExplicitUndefined = {
        ...DEFAULT_EVENT,
        priority: undefined,
      } as SchedulerEvent;
      renderWithSlot(
        { eventDialogGeneralTab: CustomSection },
        { events: [eventWithExplicitUndefined] },
      );

      expect(screen.getByRole('textbox', { name: 'Priority' })).to.have.value('normal');
    });

    it('should not let an edited custom field rewrite a built-in event property', async () => {
      const onEventsChange = vi.fn();
      function CollidingSection() {
        // The wide `string` models a JS consumer: the literal is a type error.
        const readOnlyField = useEventDialogFormField('readOnly' as string);
        const notes = useEventDialogFormField('notes', { defaultValue: '' });
        return (
          <React.Fragment>
            <input
              aria-label="Read only"
              value={(readOnlyField.value as string) ?? ''}
              onChange={(event) => readOnlyField.setValue(event.target.value)}
            />
            <input
              aria-label="Notes"
              value={notes.value}
              onChange={(event) => notes.setValue(event.target.value)}
            />
          </React.Fragment>
        );
      }

      await expect(async () => {
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: CollidingSection },
          { onEventsChange },
        );
        await user.type(screen.getByRole('textbox', { name: 'Read only' }), 'x');
        await user.type(screen.getByRole('textbox', { name: 'Notes' }), 'kept');
        await user.click(screen.getByRole('button', { name: 'Save' }));
      }).toWarnDev(['MUI X Scheduler: useEventDialogFormField() received the key "readOnly"']);

      expect(onEventsChange.mock.calls.length).to.equal(1);
      const saved = onEventsChange.mock.calls[0][0].find((event) => event.id === DEFAULT_EVENT.id);
      expect(saved).not.to.have.property('readOnly');
      expect(saved.notes).to.equal('kept');
    });

    it('should not claim tab semantics when the dialog renders no tabs', () => {
      renderWithSlot({ eventDialogGeneralTab: CustomSection });

      // The community dialog has no Recurrence tab, so a tabpanel would be
      // orphaned: no role, no dangling aria-labelledby.
      const panel = document.querySelector(`.${eventCalendarClasses.eventDialogTabPanel}`)!;
      expect(panel).not.to.have.attribute('role');
      expect(panel).not.to.have.attribute('aria-labelledby');
      // The slot owns the content, not the panel, so the content wrapper is still there.
      expect(panel.querySelector(`.${eventCalendarClasses.eventDialogTabContent}`)).not.to.equal(
        null,
      );
    });

    it('should expose the edited occurrence to a custom section through useEventDialogOccurrence', () => {
      function OccurrenceProbe() {
        const occurrence = useEventDialogOccurrence();
        return <span data-testid="occurrence-probe">{`${occurrence.id}:${occurrence.title}`}</span>;
      }
      renderWithSlot({ eventDialogGeneralTab: OccurrenceProbe });

      expect(screen.getByTestId('occurrence-probe').textContent).to.equal(
        `${occurrenceWithDescription.id}:${occurrenceWithDescription.title}`,
      );
    });

    it('should apply the theme classes to EventDialogSectionFieldset and EventDialogSectionHeaderTitle in a custom section', () => {
      function CustomFieldsetSection() {
        return (
          <EventDialogSectionFieldset className="custom-fieldset">
            <EventDialogSectionHeaderTitle className="custom-title">
              Priority
            </EventDialogSectionHeaderTitle>
          </EventDialogSectionFieldset>
        );
      }
      renderWithSlot({ eventDialogGeneralTab: CustomFieldsetSection });

      const fieldset = document.querySelector(
        `.${eventCalendarClasses.eventDialogSectionFieldset}`,
      );
      expect(fieldset).not.to.equal(null);
      expect(fieldset!.classList.contains('custom-fieldset')).to.equal(true);
      const legend = document.querySelector(
        `.${eventCalendarClasses.eventDialogSectionHeaderTitle}`,
      );
      expect(legend).not.to.equal(null);
      expect(legend!.classList.contains('custom-title')).to.equal(true);
    });

    it('should forward the refs of EventDialogSectionFieldset and EventDialogSectionHeaderTitle to their DOM nodes', () => {
      const fieldsetRef = React.createRef<HTMLFieldSetElement>();
      const legendRef = React.createRef<HTMLLegendElement>();
      function RefSection() {
        return (
          <EventDialogSectionFieldset ref={fieldsetRef}>
            <EventDialogSectionHeaderTitle ref={legendRef}>Priority</EventDialogSectionHeaderTitle>
          </EventDialogSectionFieldset>
        );
      }
      renderWithSlot({ eventDialogGeneralTab: RefSection });

      expect(fieldsetRef.current).not.to.equal(null);
      expect(fieldsetRef.current!.tagName).to.equal('FIELDSET');
      expect(legendRef.current).not.to.equal(null);
      expect(legendRef.current!.tagName).to.equal('LEGEND');
    });

    it('should render the built-in sections in the order the slot returns them', () => {
      function ReorderedSections() {
        return (
          <React.Fragment>
            <EventDialogDescriptionSection />
            <EventDialogDateTimeSection />
          </React.Fragment>
        );
      }
      renderWithSlot({ eventDialogGeneralTab: ReorderedSections });

      const description = screen.getByRole('textbox', { name: 'Description' });
      const dateTimeLegend = screen.getByText('Date & time');
      expect(description.compareDocumentPosition(dateTimeLegend)).to.equal(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      // Reordering must not affect seeding.
      expect(description).to.have.value('Morning run');
      expect(screen.getByLabelText(/start date/i)).to.have.value('2025-05-26');
    });

    it('should render a custom section inserted between two built-in sections', () => {
      function MixedSections() {
        return (
          <React.Fragment>
            <EventDialogDateTimeSection />
            <CustomSection />
            <EventDialogDescriptionSection />
          </React.Fragment>
        );
      }
      renderWithSlot({ eventDialogGeneralTab: MixedSections });

      const priority = screen.getByRole('textbox', { name: 'Priority' });
      expect(screen.getByText('Date & time').compareDocumentPosition(priority)).to.equal(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(
        priority.compareDocumentPosition(screen.getByRole('textbox', { name: 'Description' })),
      ).to.equal(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('should keep the fields reachable when the sections are wrapped in arbitrary JSX', () => {
      function WrappedSections() {
        return (
          <section aria-label="More options">
            <EventDialogDescriptionSection />
          </section>
        );
      }
      renderWithSlot({ eventDialogGeneralTab: WrappedSections });

      expect(screen.getByRole('region', { name: 'More options' })).not.to.equal(null);
      expect(screen.getByRole('textbox', { name: 'Description' })).to.have.value('Morning run');
    });

    it('should keep the form usable when the slot renders no section at all', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderWithSlot({ eventDialogGeneralTab: () => null }, { onEventsChange });

      expect(screen.getByLabelText(/event title/i)).not.to.equal(null);
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(onEventsChange.mock.calls.length).to.equal(1);
    });

    it('should save a custom field edited from a section rendered by the slot', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderWithSlot({ eventDialogGeneralTab: CustomSection }, { onEventsChange });

      await user.clear(screen.getByRole('textbox', { name: 'Priority' }));
      await user.type(screen.getByRole('textbox', { name: 'Priority' }), 'high');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      expect(onEventsChange.mock.lastCall?.[0][0]).to.have.property('priority', 'high');
    });

    it('should still submit a value written in a section the slot conditionally unmounted', async () => {
      // `getDirtyValues` iterates the whole values bag: unmounting a section removes its
      // validator, not its written value.
      function ToggleableSections() {
        const [showPriority, setShowPriority] = React.useState(true);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setShowPriority(false)}>
              Hide priority
            </button>
            {showPriority ? <CustomSection /> : null}
          </React.Fragment>
        );
      }

      const onEventsChange = vi.fn();
      const { user } = renderWithSlot(
        { eventDialogGeneralTab: ToggleableSections },
        { onEventsChange },
      );

      await user.clear(screen.getByRole('textbox', { name: 'Priority' }));
      await user.type(screen.getByRole('textbox', { name: 'Priority' }), 'high');
      await user.click(screen.getByRole('button', { name: 'Hide priority' }));
      expect(screen.queryByRole('textbox', { name: 'Priority' })).to.equal(null);

      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      expect(onEventsChange.mock.lastCall?.[0][0]).to.have.property('priority', 'high');
    });

    it('should block the submit when a validator of a section rendered by the slot fails', async () => {
      const onEventsChange = vi.fn();
      function RequiredCustomSection() {
        const client = useEventDialogFormField('client', {
          defaultValue: '',
          validate: (value) => (value ? null : 'Client is required'),
        });
        return (
          <React.Fragment>
            <input
              aria-label="Client"
              value={client.value}
              onChange={(event) => client.setValue(event.target.value)}
            />
            {client.error && <p role="alert">{client.error}</p>}
          </React.Fragment>
        );
      }

      const { user } = renderWithSlot(
        { eventDialogGeneralTab: RequiredCustomSection },
        { onEventsChange },
      );

      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByRole('alert')).to.have.text('Client is required');

      await user.type(screen.getByRole('textbox', { name: 'Client' }), 'Acme');
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(onEventsChange.mock.calls.length).to.equal(1);
    });

    it('should warn when the resource section is omitted while shouldEventRequireResource is enabled', async () => {
      await expect(async () => {
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: CustomSection },
          { shouldEventRequireResource: true, onEventsChange: () => {} },
        );
        await user.click(screen.getByRole('button', { name: 'Save' }));
      }).toWarnDev([
        'MUI X Scheduler: `shouldEventRequireResource` is enabled but no field of the event dialog validates the resource.',
      ]);
    });

    it('should not warn and save the assigned resource when the slot keeps the resource section', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderWithSlot(
        { eventDialogGeneralTab: () => <EventDialogResourceAndColorSection /> },
        { shouldEventRequireResource: true, onEventsChange },
      );

      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
      expect(onEventsChange.mock.lastCall?.[0][0]).to.have.property(
        'resource',
        personalResource.id,
      );
    });

    it('should not warn when a section rendered by the slot validates the resource itself', async () => {
      function CustomResourceSection() {
        useEventDialogFormField('resourceIds', {
          validate: (value) => (value.length > 0 ? null : 'Required'),
        });
        return null;
      }

      const { user } = renderWithSlot(
        { eventDialogGeneralTab: CustomResourceSection },
        { shouldEventRequireResource: true, onEventsChange: () => {} },
      );

      await user.click(screen.getByRole('button', { name: 'Save' }));
    });

    it('should block the submit of an event without resource when the slot omits the resource section', async () => {
      const onEventsChange = vi.fn();
      const noResourceEvent: SchedulerEvent = EventBuilder.new()
        .title('Running')
        .singleDay('2025-05-26T07:30:00Z', 45)
        .build();
      const noResourceOccurrence = EventBuilder.new()
        .id(noResourceEvent.id)
        .title(noResourceEvent.title)
        .span(noResourceEvent.start, noResourceEvent.end)
        .toOccurrence();

      await expect(async () => {
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: CustomSection },
          { events: [noResourceEvent], shouldEventRequireResource: true, onEventsChange },
          noResourceOccurrence,
        );
        await user.click(screen.getByRole('button', { name: 'Save' }));
      }).toWarnDev([
        'MUI X Scheduler: `shouldEventRequireResource` is enabled but no field of the event dialog validates the resource.',
      ]);

      expect(onEventsChange.mock.calls.length).to.equal(0);
    });

    it('should surface the required-resource error on a custom field bound to resourceIds', async () => {
      const onEventsChange = vi.fn();
      const noResourceEvent: SchedulerEvent = EventBuilder.new()
        .title('Running')
        .singleDay('2025-05-26T07:30:00Z', 45)
        .build();
      const noResourceOccurrence = EventBuilder.new()
        .id(noResourceEvent.id)
        .title(noResourceEvent.title)
        .span(noResourceEvent.start, noResourceEvent.end)
        .toOccurrence();

      // No validator registered, so the message can only come from the submit-level check.
      function CustomResourceField() {
        const resourceField = useEventDialogFormField('resourceIds');
        return resourceField.error ? <p role="alert">{resourceField.error}</p> : null;
      }

      await expect(async () => {
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: CustomResourceField },
          { events: [noResourceEvent], shouldEventRequireResource: true, onEventsChange },
          noResourceOccurrence,
        );
        await user.click(screen.getByRole('button', { name: 'Save' }));
      }).toWarnDev([
        'MUI X Scheduler: `shouldEventRequireResource` is enabled but no field of the event dialog validates the resource.',
      ]);

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByRole('alert')).to.have.text('A resource is required.');
    });

    // No validator registered in these fields (the date and time section owns them), so
    // blocking, the message, and the dev warning can only come from the submit-level check.
    function createRangeField(
      key: 'endDate' | 'endTime',
      label: string,
      validate?: (value: string) => string | null,
    ) {
      return function CustomRangeField() {
        const field = useEventDialogFormField(key, { validate });
        return (
          <React.Fragment>
            <input
              aria-label={label}
              value={field.value}
              onChange={(event) => field.setValue(event.target.value)}
            />
            {field.error && <p role="alert">{field.error}</p>}
          </React.Fragment>
        );
      };
    }

    const invertedRangeScenarios = [
      {
        key: 'endDate' as const,
        label: 'End date',
        typed: '2025-05-20',
        alert: 'End date cannot be before start date.',
      },
      {
        key: 'endTime' as const,
        label: 'End time',
        typed: '07:00',
        alert: 'End time must be after start time.',
      },
    ];

    invertedRangeScenarios.forEach(({ key, label, typed, alert }) => {
      it(`should block the submit of an inverted ${key} when the slot omits the date and time section`, async () => {
        const onEventsChange = vi.fn();

        await expect(async () => {
          const { user } = renderWithSlot(
            { eventDialogGeneralTab: createRangeField(key, label) },
            { onEventsChange },
          );

          const input = screen.getByRole('textbox', { name: label });
          await user.clear(input);
          await user.type(input, typed);
          await user.click(screen.getByRole('button', { name: 'Save' }));
        }).toWarnDev([
          `MUI X Scheduler: The date range is invalid but no field of the event dialog validates the "${key}" field.`,
        ]);

        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(screen.getByRole('alert')).to.have.text(alert);
      });
    });

    it('should block the submit of a start after the untouched end of an all-day event when the slot omits the date and time section', async () => {
      const onEventsChange = vi.fn();
      const builder = EventBuilder.new()
        .title('Trip')
        .span('2025-05-26', '2025-05-28', { allDay: true });
      const allDayEvent = builder.build();

      function CustomStartDateField() {
        const field = useEventDialogFormField('startDate');
        return (
          <input
            aria-label="Start date"
            value={field.value}
            onChange={(event) => field.setValue(event.target.value)}
          />
        );
      }

      await expect(async () => {
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: CustomStartDateField },
          { events: [allDayEvent], onEventsChange },
          builder.toOccurrence(),
        );

        // The untouched end is the day after the last day, May 28: a start on May 28 leaves no day.
        const input = screen.getByRole('textbox', { name: 'Start date' });
        await user.clear(input);
        await user.type(input, '2025-05-28');
        await user.click(screen.getByRole('button', { name: 'Save' }));
      }).toWarnDev([
        'MUI X Scheduler: The date range is invalid but no field of the event dialog validates the "endDate" field.',
      ]);

      expect(onEventsChange.mock.calls.length).to.equal(0);
    });

    async function submitInvertedRange(user: ReturnType<typeof render>['user']) {
      const endDateInput = screen.getByLabelText(/end date/i);
      await user.clear(endDateInput);
      await user.type(endDateInput, '2025-05-20');
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(screen.getByLabelText(/end date/i)).toHaveAccessibleDescription(
        'End date cannot be before start date.',
      );
    }

    it('should focus the field with the range error on save', async () => {
      const { user } = renderWithSlot({}, { onEventsChange: () => {} });
      await submitInvertedRange(user);

      expect(document.activeElement).to.equal(screen.getByLabelText(/end date/i));
    });

    it('should clear the range error when the range is fixed through the start date', async () => {
      const { user } = renderWithSlot({}, { onEventsChange: () => {} });
      await submitInvertedRange(user);

      // Fixing the range through the other field must also clear the error.
      const startDateInput = screen.getByLabelText(/start date/i);
      await user.clear(startDateInput);
      await user.type(startDateInput, '2025-05-19');
      expect(screen.queryByText('End date cannot be before start date.')).to.equal(null);
    });

    it('should clear the range error when the all-day switch is toggled', async () => {
      const { user } = renderWithSlot({}, { onEventsChange: () => {} });
      await submitInvertedRange(user);

      await user.click(screen.getByRole('switch', { name: /all day/i }));
      expect(screen.queryByText('End date cannot be before start date.')).to.equal(null);
    });

    it('should block the submit of an unparseable date from a custom field', async () => {
      const onEventsChange = vi.fn();

      await expect(async () => {
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: createRangeField('endDate', 'End date') },
          { onEventsChange },
        );
        const endDateInput = screen.getByRole('textbox', { name: 'End date' });
        await user.clear(endDateInput);
        await user.type(endDateInput, 'tomorrow');
        await user.click(screen.getByRole('button', { name: 'Save' }));
      }).toWarnDev([
        'MUI X Scheduler: The value cannot be parsed into a date but no field of the event dialog validates the "endDate" field.',
      ]);

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByRole('alert')).to.have.text('Enter a valid date.');
    });

    it('should block the submit of an overflowing date from a custom field', async () => {
      const onEventsChange = vi.fn();

      await expect(async () => {
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: createRangeField('endDate', 'End date') },
          { onEventsChange },
        );
        const endDateInput = screen.getByRole('textbox', { name: 'End date' });
        await user.clear(endDateInput);
        // `new Date` would roll June 31 over to July 1 instead of rejecting it.
        await user.type(endDateInput, '2025-06-31');
        await user.click(screen.getByRole('button', { name: 'Save' }));
      }).toWarnDev([
        'MUI X Scheduler: The value cannot be parsed into a date but no field of the event dialog validates the "endDate" field.',
      ]);

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByRole('alert')).to.have.text('Enter a valid date.');
    });

    it('should block the submit of an emptied time from a custom field', async () => {
      const onEventsChange = vi.fn();

      await expect(async () => {
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: createRangeField('endTime', 'End time') },
          { onEventsChange },
        );
        await user.clear(screen.getByRole('textbox', { name: 'End time' }));
        await user.click(screen.getByRole('button', { name: 'Save' }));
      }).toWarnDev([
        'MUI X Scheduler: The value cannot be parsed into a date but no field of the event dialog validates the "endTime" field.',
      ]);

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByRole('alert')).to.have.text('Enter a valid time.');
    });

    it('should show the invalid-date error on the mounted start field without warning', async () => {
      const onEventsChange = vi.fn();
      // A sibling section empties the built-in key; the mounted date and time
      // section must surface the error itself.
      function StartDateClearer() {
        const startDate = useEventDialogFormField('startDate');
        return (
          <React.Fragment>
            <EventDialogDateTimeSection />
            <button type="button" onClick={() => startDate.setValue('')}>
              Clear start date
            </button>
          </React.Fragment>
        );
      }
      const { user } = renderWithSlot(
        { eventDialogGeneralTab: StartDateClearer },
        { onEventsChange },
      );

      await user.click(screen.getByRole('button', { name: 'Clear start date' }));
      // The native `required` on the section's input already blocks a UI submit,
      // so exercise the programmatic path that reaches the form contract.
      fireEvent.submit(screen.getByRole('button', { name: 'Save' }).closest('form')!);
      await screen.findByText('Enter a valid date.');

      expect(onEventsChange.mock.calls.length).to.equal(0);
      // On the start date only.
      expect(screen.getAllByText(/^Enter a valid/)).to.have.length(1);
      expect(screen.getByLabelText(/start date/i)).toHaveAccessibleDescription(
        'Enter a valid date.',
      );
    });

    it('should ignore the time fields of an all-day event when validating', async () => {
      const onEventsChange = vi.fn();
      function TimeClearer() {
        const startTime = useEventDialogFormField('startTime');
        return (
          <React.Fragment>
            <EventDialogDateTimeSection />
            <button type="button" onClick={() => startTime.setValue('')}>
              Clear start time
            </button>
          </React.Fragment>
        );
      }
      const { user } = renderWithSlot({ eventDialogGeneralTab: TimeClearer }, { onEventsChange });

      await user.click(screen.getByRole('button', { name: 'Clear start time' }));
      await user.click(screen.getByRole('switch', { name: /all day/i }));
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(1);
    });

    it('should keep a custom required-resource message over the generic one', async () => {
      const onEventsChange = vi.fn();
      const noResourceEvent: SchedulerEvent = EventBuilder.new()
        .title('Running')
        .singleDay('2025-05-26T07:30:00Z', 45)
        .build();
      const noResourceOccurrence = EventBuilder.new()
        .id(noResourceEvent.id)
        .title(noResourceEvent.title)
        .span(noResourceEvent.start, noResourceEvent.end)
        .toOccurrence();

      function CustomResourceField() {
        const resourceField = useEventDialogFormField('resourceIds', {
          validate: (value) => (value.length > 0 ? null : 'Pick at least one room'),
        });
        return resourceField.error ? <p role="alert">{resourceField.error}</p> : null;
      }

      const { user } = renderWithSlot(
        { eventDialogGeneralTab: CustomResourceField },
        { events: [noResourceEvent], shouldEventRequireResource: true, onEventsChange },
        noResourceOccurrence,
      );
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByRole('alert')).to.have.text('Pick at least one room');
    });

    it('should recover the dialog when a validator throws', async () => {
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
      const { user } = renderWithSlot(
        { eventDialogGeneralTab: ThrowingSection },
        { onEventsChange },
      );

      const saveButton = screen.getByRole('button', { name: 'Save' });
      await expect(() => user.click(saveButton)).toWarnDev([
        'MUI X Scheduler: A form field validator threw or rejected during the submit.',
      ]);

      expect(onEventsChange.mock.calls.length).to.equal(0);
      // The dialog stays usable: the pending state is released.
      expect(saveButton).not.to.have.attribute('disabled');
    });

    it('should store the generic range error when a registered validator passes', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderWithSlot(
        { eventDialogGeneralTab: createRangeField('endDate', 'End date', () => null) },
        { onEventsChange },
      );

      const endDateInput = screen.getByRole('textbox', { name: 'End date' });
      await user.clear(endDateInput);
      await user.type(endDateInput, '2025-05-20');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByRole('alert')).to.have.text('End date cannot be before start date.');
    });

    it('should keep the first registered failing validator message for a shared key', async () => {
      const onEventsChange = vi.fn();
      function CustomEndDateValidator() {
        useEventDialogFormField('endDate', {
          validate: () => 'Must stay within the project period',
        });
        return null;
      }
      function SectionPlusCustomValidator() {
        return (
          <React.Fragment>
            <CustomEndDateValidator />
            <EventDialogDateTimeSection />
          </React.Fragment>
        );
      }
      const { user } = renderWithSlot(
        { eventDialogGeneralTab: SectionPlusCustomValidator },
        { onEventsChange },
      );

      const endDateInput = screen.getByLabelText(/end date/i);
      await user.clear(endDateInput);
      await user.type(endDateInput, '2025-05-20');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      // Effects register in tree order, so the earlier sibling's validator wins.
      expect(screen.getByLabelText(/end date/i)).toHaveAccessibleDescription(
        'Must stay within the project period',
      );
    });

    it('should mark the date and time inputs required', () => {
      renderWithSlot({});

      // The native semantics back the empty-field contract for UI submits.
      expect(screen.getByLabelText(/start date/i)).to.have.attribute('required');
      expect(screen.getByLabelText(/start time/i)).to.have.attribute('required');
      expect(screen.getByLabelText(/end date/i)).to.have.attribute('required');
      expect(screen.getByLabelText(/end time/i)).to.have.attribute('required');
    });

    it('should keep a more specific validator message over the generic range error', async () => {
      const onEventsChange = vi.fn();
      const { user } = renderWithSlot(
        {
          eventDialogGeneralTab: createRangeField(
            'endDate',
            'End date',
            () => 'Must stay within the project period',
          ),
        },
        { onEventsChange },
      );

      const endDateInput = screen.getByRole('textbox', { name: 'End date' });
      await user.clear(endDateInput);
      await user.type(endDateInput, '2025-05-20');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(onEventsChange.mock.calls.length).to.equal(0);
      expect(screen.getByRole('alert')).to.have.text('Must stay within the project period');
    });

    it('should keep a section rendered twice in sync through the shared form store', async () => {
      function DuplicatedSections() {
        return (
          <React.Fragment>
            <EventDialogDescriptionSection />
            <EventDialogDescriptionSection />
          </React.Fragment>
        );
      }
      const { user } = renderWithSlot({ eventDialogGeneralTab: DuplicatedSections });

      const [first, second] = screen.getAllByRole('textbox', { name: 'Description' });
      expect(second).to.have.value('Morning run');

      await user.clear(first);
      await user.type(first, 'Evening run');
      expect(second).to.have.value('Evening run');
    });

    it('should keep the DOM ids unique when a section is rendered twice', () => {
      function DuplicatedSections() {
        return (
          <React.Fragment>
            <EventDialogDateTimeSection />
            <EventDialogDateTimeSection />
            <EventDialogResourceAndColorSection />
            <EventDialogResourceAndColorSection />
          </React.Fragment>
        );
      }
      renderWithSlot({ eventDialogGeneralTab: DuplicatedSections });

      const switches = screen.getAllByRole('switch', { name: /all day/i });
      expect(switches.length).to.equal(2);
      expect(switches[0].id).not.to.equal(switches[1].id);

      // Each resource select must be labelled by its own label element, not the other
      // instance's — duplicate label ids would make both resolve to the first one.
      const selects = screen.getAllByRole('combobox', { name: 'Resource' });
      expect(selects.length).to.equal(2);
      const labelIds = selects.map((select) => select.getAttribute('aria-labelledby'));
      expect(labelIds[0]).not.to.equal(labelIds[1]);
    });

    it('should fill the default times once per session when the date and time section is rendered twice', async () => {
      function DuplicatedDateTimeSections() {
        return (
          <React.Fragment>
            <EventDialogDateTimeSection />
            <EventDialogDateTimeSection />
          </React.Fragment>
        );
      }
      const trip = EventBuilder.new().title('Trip').span('2025-07-04', '2025-07-05', {
        allDay: true,
      });
      const { user } = renderWithSlot(
        { eventDialogGeneralTab: DuplicatedDateTimeSections },
        { events: [trip.build()] },
        trip.toOccurrence(),
      );

      const [firstSwitch, secondSwitch] = screen.getAllByRole('switch', { name: /all day/i });
      await user.click(firstSwitch);
      const startTimeInput = screen.getAllByLabelText(/start time/i)[0];
      const endTimeInput = screen.getAllByLabelText(/end time/i)[0];
      // The same times as the placeholders of the all-day event, so they are not dirty values.
      await user.clear(startTimeInput);
      await user.type(startTimeInput, '00:00');
      await user.clear(endTimeInput);
      await user.type(endTimeInput, '23:59');
      await user.click(secondSwitch);
      await user.click(secondSwitch);

      screen.getAllByLabelText(/start time/i).forEach((input) => {
        expect(input).to.have.value('00:00');
      });
      screen.getAllByLabelText(/end time/i).forEach((input) => {
        expect(input).to.have.value('23:59');
      });
    });

    it('should not fill the default times over times written by a custom field', async () => {
      function WorkHoursButton() {
        const allDay = useEventDialogFormField('allDay');
        const startTime = useEventDialogFormField('startTime');
        const endTime = useEventDialogFormField('endTime');
        return (
          <button
            type="button"
            onClick={() => {
              allDay.setValue(false);
              startTime.setValue('09:15');
              endTime.setValue('17:15');
            }}
          >
            Work hours
          </button>
        );
      }
      function TabWithWorkHours() {
        return (
          <React.Fragment>
            <EventDialogDateTimeSection />
            <WorkHoursButton />
          </React.Fragment>
        );
      }
      const trip = EventBuilder.new().title('Trip').span('2025-07-04', '2025-07-05', {
        allDay: true,
      });
      const { user } = renderWithSlot(
        { eventDialogGeneralTab: TabWithWorkHours },
        { events: [trip.build()] },
        trip.toOccurrence(),
      );

      await user.click(screen.getByRole('button', { name: 'Work hours' }));
      const allDaySwitch = screen.getByRole('switch', { name: /all day/i });
      await user.click(allDaySwitch);
      await user.click(allDaySwitch);

      expect(screen.getByLabelText(/start time/i)).to.have.value('09:15');
      expect(screen.getByLabelText(/end time/i)).to.have.value('17:15');
    });

    it('should keep the draft when the slot component identity changes', async () => {
      function SlotA() {
        return <CustomSection />;
      }
      function SlotB() {
        return <CustomSection />;
      }
      function Harness(harnessProps: { slot: React.ComponentType }) {
        return (
          <EventCalendarProvider events={[DEFAULT_EVENT]} resources={resources}>
            <SchedulerSlotsProvider
              slots={{ eventDialogGeneralTab: harnessProps.slot }}
              slotProps={undefined}
            >
              <EventDialogContent open {...defaultProps} occurrence={occurrenceWithDescription} />
            </SchedulerSlotsProvider>
          </EventCalendarProvider>
        );
      }
      const { user, setProps } = render(<Harness slot={SlotA} />);

      const priority = screen.getByRole('textbox', { name: 'Priority' });
      await user.clear(priority);
      await user.type(priority, 'high');
      expect(priority).to.have.value('high');

      // Typing leaves the input focused, and unmounting a typed-in focused node dispatches
      // events inside the remount's own `act`, which React then reports as an un-awaited
      // `act` warning. Blurring first keeps the remount free of them.
      act(() => {
        priority.blur();
      });

      // The new identity remounts the slot content, but the draft lives in the form store above it.
      setProps({ slot: SlotB });
      expect(screen.getByRole('textbox', { name: 'Priority' })).to.have.value('high');
    });

    describe('async validation', () => {
      function createDeferred() {
        let resolve!: (value: null) => void;
        const promise = new Promise<null>((internalResolve) => {
          resolve = internalResolve;
        });
        return { promise, resolve };
      }

      it('should validate the values as they are when the async validation settles, not as they were on submit', async () => {
        const onEventsChange = vi.fn();
        const deferred = createDeferred();
        function AsyncValidatedSection() {
          const client = useEventDialogFormField('client', {
            defaultValue: 'Acme',
            validate: (value) => (value === '' ? 'Client is required' : deferred.promise),
          });
          return (
            <React.Fragment>
              <input
                aria-label="Client"
                value={client.value}
                onChange={(event) => client.setValue(event.target.value)}
              />
              {client.error && <p role="alert">{client.error}</p>}
            </React.Fragment>
          );
        }
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: AsyncValidatedSection },
          { onEventsChange },
        );

        // The validation of "Acme" is now pending on the deferred promise.
        await user.click(screen.getByRole('button', { name: 'Save' }));
        await user.clear(screen.getByRole('textbox', { name: 'Client' }));
        await act(async () => deferred.resolve(null));

        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(screen.getByRole('alert')).to.have.text('Client is required');
      });

      it('should re-validate with the rule current when the async validation settles, not the one on submit', async () => {
        const onEventsChange = vi.fn();
        const deferred = createDeferred();
        function TighteningSection() {
          const [strict, setStrict] = React.useState(false);
          const client = useEventDialogFormField('client', {
            defaultValue: 'Acme',
            validate: strict ? () => 'Blocked by the new rule' : () => deferred.promise,
          });
          return (
            <React.Fragment>
              <button type="button" onClick={() => setStrict(true)}>
                Tighten
              </button>
              {client.error && <p role="alert">{client.error}</p>}
            </React.Fragment>
          );
        }
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: TighteningSection },
          { onEventsChange },
        );

        // The validation of the old rule is now pending on the deferred promise.
        await user.click(screen.getByRole('button', { name: 'Save' }));
        await user.click(screen.getByRole('button', { name: 'Tighten' }));
        await act(async () => deferred.resolve(null));

        expect(onEventsChange.mock.calls.length).to.equal(0);
        expect(screen.getByRole('alert')).to.have.text('Blocked by the new rule');
      });

      it('should only run an async validator once for an uneventful submit', async () => {
        const deferred = createDeferred();
        const validator = vi.fn(() => deferred.promise);
        function AsyncValidatedSection() {
          useEventDialogFormField('client', {
            defaultValue: 'Acme',
            // Inline on purpose: the closure gets a new identity on every render.
            validate: () => validator(),
          });
          return null;
        }
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: AsyncValidatedSection },
          { onEventsChange: () => {} },
        );

        // The isSubmitting re-render must not count as a rule change: the inline
        // closure has a new identity but the same behavior.
        await user.click(screen.getByRole('button', { name: 'Save' }));
        await act(async () => deferred.resolve(null));

        expect(validator.mock.calls.length).to.equal(1);
      });

      it('should serialize with the display timezone current when the async validation settles', async () => {
        const onEventsChange = vi.fn();
        const deferred = createDeferred();
        function AsyncValidatedSection() {
          useEventDialogFormField('client', {
            defaultValue: 'Acme',
            validate: () => deferred.promise,
          });
          const startTime = useEventDialogFormField('startTime');
          return (
            <button type="button" onClick={() => startTime.setValue('07:45')}>
              Shift start
            </button>
          );
        }
        const { user, setProps } = renderWithSlot(
          { eventDialogGeneralTab: AsyncValidatedSection },
          { onEventsChange, displayTimezone: 'UTC' },
        );

        // The start was seeded as 07:30 UTC and edited to 07:45; while the validation
        // is pending, the display timezone changes, so the edited wall time must
        // serialize as a New York time.
        await user.click(screen.getByRole('button', { name: 'Shift start' }));
        await user.click(screen.getByRole('button', { name: 'Save' }));
        setProps({ displayTimezone: 'America/New_York' });
        await act(async () => deferred.resolve(null));

        expect(onEventsChange.mock.calls.length).to.equal(1);
        const updated = onEventsChange.mock.calls[0][0][0];
        expect(updated.start).to.equal('2025-05-26T11:45:00.000Z');
        // The untouched end was validated as a New York time too: persisting its stored
        // 08:15Z would invert the range, so it follows the start into the new timezone.
        expect(updated.end).to.equal('2025-05-26T12:15:00.000Z');
      });

      it('should keep an untouched range byte-identical when the display timezone changes while the async validation is pending', async () => {
        const onEventsChange = vi.fn();
        const deferred = createDeferred();
        function AsyncValidatedSection() {
          useEventDialogFormField('client', {
            defaultValue: 'Acme',
            validate: () => deferred.promise,
          });
          return null;
        }
        const { user, setProps } = renderWithSlot(
          { eventDialogGeneralTab: AsyncValidatedSection },
          { onEventsChange, displayTimezone: 'UTC' },
        );

        // No range field was edited: the flip while the validation is pending must not
        // re-anchor the stored dates to the new display timezone.
        await user.click(screen.getByRole('button', { name: 'Save' }));
        setProps({ displayTimezone: 'America/New_York' });
        await act(async () => deferred.resolve(null));

        expect(onEventsChange.mock.calls.length).to.equal(1);
        const updated = onEventsChange.mock.calls[0][0][0];
        expect(updated.start).to.equal(DEFAULT_EVENT.start);
        expect(updated.end).to.equal(DEFAULT_EVENT.end);
      });

      it('should enforce a resource requirement enabled while the async validation was pending', async () => {
        const onEventsChange = vi.fn();
        const deferred = createDeferred();
        const noResourceEvent: SchedulerEvent = EventBuilder.new()
          .title('Running')
          .singleDay('2025-05-26T07:30:00Z', 45)
          .build();
        const noResourceOccurrence = EventBuilder.new()
          .id(noResourceEvent.id)
          .title(noResourceEvent.title)
          .span(noResourceEvent.start, noResourceEvent.end)
          .toOccurrence();
        function AsyncValidatedSection() {
          useEventDialogFormField('client', {
            defaultValue: 'Acme',
            validate: () => deferred.promise,
          });
          return null;
        }
        const { user, setProps } = renderWithSlot(
          { eventDialogGeneralTab: AsyncValidatedSection },
          { onEventsChange, events: [noResourceEvent] },
          noResourceOccurrence,
        );

        await user.click(screen.getByRole('button', { name: 'Save' }));
        setProps({ shouldEventRequireResource: true });
        await act(async () => deferred.resolve(null));

        expect(onEventsChange.mock.calls.length).to.equal(0);
      });

      it('should ignore a submission that settles after its editing session ended', async () => {
        const onEventsChange = vi.fn();
        const deferred = createDeferred();
        function AsyncValidatedSection() {
          useEventDialogFormField('client', {
            defaultValue: 'Acme',
            validate: () => deferred.promise,
          });
          return null;
        }
        const { user, unmount } = renderWithSlot(
          { eventDialogGeneralTab: AsyncValidatedSection },
          { onEventsChange },
        );

        await user.click(screen.getByRole('button', { name: 'Save' }));
        // Both editing surfaces unmount the form when the session stops.
        unmount();
        await act(async () => deferred.resolve(null));

        expect(onEventsChange.mock.calls.length).to.equal(0);
      });

      it('should disable the Save button while the submission is pending', async () => {
        const deferred = createDeferred();
        function AsyncValidatedSection() {
          useEventDialogFormField('client', {
            defaultValue: 'Acme',
            validate: () => deferred.promise,
          });
          return null;
        }
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: AsyncValidatedSection },
          { onEventsChange: () => {} },
        );

        const saveButton = screen.getByRole('button', { name: 'Save' });
        await user.click(saveButton);
        expect(saveButton).to.have.attribute('disabled');
        // A delete during the pending submit would race the resolving update.
        expect(screen.getByRole('button', { name: 'Delete event' })).to.have.attribute('disabled');

        await act(async () => deferred.resolve(null));
        expect(saveButton).not.to.have.attribute('disabled');
      });

      it('should re-enable the buttons when the async validation fails', async () => {
        const deferred = createDeferred();
        function AsyncValidatedSection() {
          const client = useEventDialogFormField('client', {
            defaultValue: 'Acme',
            validate: () => deferred.promise,
          });
          return client.error ? <p role="alert">{client.error}</p> : null;
        }
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: AsyncValidatedSection },
          { onEventsChange: () => {} },
        );

        const saveButton = screen.getByRole('button', { name: 'Save' });
        await user.click(saveButton);
        expect(saveButton).to.have.attribute('disabled');

        await act(async () => deferred.resolve('Nope' as never));

        expect(screen.getByRole('alert')).to.have.text('Nope');
        expect(saveButton).not.to.have.attribute('disabled');
        expect(screen.getByRole('button', { name: 'Delete event' })).not.to.have.attribute(
          'disabled',
        );
      });

      it('should submit only once when Save is pressed twice while the validation is pending', async () => {
        const onEventsChange = vi.fn();
        const deferred = createDeferred();
        function AsyncValidatedSection() {
          useEventDialogFormField('client', {
            defaultValue: 'Acme',
            validate: () => deferred.promise,
          });
          return null;
        }
        const { user } = renderWithSlot(
          { eventDialogGeneralTab: AsyncValidatedSection },
          { onEventsChange },
        );

        const saveButton = screen.getByRole('button', { name: 'Save' });
        await user.click(saveButton);
        // The pending submit disables the button, so a second press can only come
        // from another submit path; the store still guards that re-entry.
        fireEvent.submit(saveButton.closest('form')!);
        await act(async () => deferred.resolve(null));

        expect(onEventsChange.mock.calls.length).to.equal(1);
      });
    });
  });

  // The sections read the occurrence from context instead of receiving it as a prop, so they
  // resolve their own per-property read-only state. A property is read-only when the event model
  // structure declares a getter without a setter.
  describe('per-property read-only state', () => {
    it('should mark the description field read-only when the description property has no setter', () => {
      render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          eventModelStructure={{ description: { getter: (event) => event.description } }}
        >
          <EventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      expect(screen.getByRole('textbox', { name: 'Description' })).to.have.attribute('readonly');
    });

    it('should map the start fields and the end fields to their own event property', () => {
      render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          eventModelStructure={{ start: { getter: (event) => event.start } }}
        >
          <EventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      expect(screen.getByLabelText(/start date/i)).to.have.attribute('readonly');
      expect(screen.getByLabelText(/start time/i)).to.have.attribute('readonly');
      expect(screen.getByLabelText(/end date/i)).not.to.have.attribute('readonly');
      expect(screen.getByLabelText(/end time/i)).not.to.have.attribute('readonly');
    });

    it('should mark the date and time fields read-only when the start and end properties have no setter', () => {
      render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          eventModelStructure={{
            start: { getter: (event) => event.start },
            end: { getter: (event) => event.end },
          }}
        >
          <EventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      expect(screen.getByLabelText(/start date/i)).to.have.attribute('readonly');
      expect(screen.getByLabelText(/start time/i)).to.have.attribute('readonly');
      expect(screen.getByLabelText(/end date/i)).to.have.attribute('readonly');
      expect(screen.getByLabelText(/end time/i)).to.have.attribute('readonly');
    });

    it('should disable the all-day switch when the allDay property has no setter', () => {
      render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          eventModelStructure={{ allDay: { getter: (event) => event.allDay } }}
        >
          <EventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      expect(screen.getByRole('switch', { name: /all day/i })).to.have.attribute('disabled');
    });

    it('should mark the resource select read-only but keep the color picker enabled when only the resource property has no setter', () => {
      render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          eventModelStructure={{ resource: { getter: (event) => event.resource } }}
        >
          <EventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      expect(screen.getByRole('combobox', { name: 'Resource' })).to.have.attribute(
        'aria-readonly',
        'true',
      );
      expect(screen.getByRole('group', { name: 'Event color' })).not.to.have.attribute(
        'data-disabled',
      );
    });

    it('should expose the resolved read-only state on the public field hook', () => {
      function ReadOnlyProbe() {
        const color = useEventDialogFormField('color');
        const custom = useEventDialogFormField('room');
        return <span data-testid="read-only-probe">{`${color.readOnly}:${custom.readOnly}`}</span>;
      }
      render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          eventModelStructure={{ color: { getter: (event) => event.color } }}
        >
          <SchedulerSlotsProvider
            slots={{ eventDialogGeneralTab: ReadOnlyProbe }}
            slotProps={undefined}
          >
            <EventDialogContent open {...defaultProps} />
          </SchedulerSlotsProvider>
        </EventCalendarProvider>,
      );

      expect(screen.getByTestId('read-only-probe').textContent).to.equal('true:false');
    });

    it('should disable the color picker but keep the resource select writable when only the color property has no setter', () => {
      render(
        <EventCalendarProvider
          events={[DEFAULT_EVENT]}
          resources={resources}
          eventModelStructure={{ color: { getter: (event) => event.color } }}
        >
          <EventDialogContent open {...defaultProps} />
        </EventCalendarProvider>,
      );

      expect(screen.getByRole('group', { name: 'Event color' })).to.have.attribute('data-disabled');
      expect(screen.getByRole('combobox', { name: 'Resource' })).not.to.have.attribute(
        'aria-readonly',
      );
    });
  });
});
