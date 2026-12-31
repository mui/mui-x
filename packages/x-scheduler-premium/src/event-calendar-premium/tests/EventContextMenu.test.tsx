import * as React from 'react';
import { act, screen, fireEvent, waitFor, within } from '@mui/internal-test-utils';
import {
  createDate,
  createMatchMedia,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  EventBuilder,
  getMonthViewCell,
  StoreSpy,
  utcJuly4AllDayBuilder,
} from 'test/utils/scheduler';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { ExtendableEventCalendarStore } from '@mui/x-scheduler-internals/use-event-calendar';
import { schedulerRecurringEventsPlugin } from '@mui/x-scheduler-internals-premium/internals';
import {
  EventCalendarProvider,
  EventEditingProvider,
  EventContextMenuProvider,
  EventContextMenuTrigger,
} from '@mui/x-scheduler/internals';
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { RecurringScopeDialog } from '../../internals/components/recurring-scope-dialog/RecurringScopeDialog';

/**
 * A test store that behaves like a premium store, enabling recurring event features. Mirrors the
 * one in `event-calendar-premium/tests/EventDialog.test.tsx`.
 */
class PremiumTestStore extends ExtendableEventCalendarStore<any, any> {
  public constructor(parameters: any) {
    super(parameters, 'EventCalendarPremiumStore', schedulerRecurringEventsPlugin);
  }
}

describe('EventContextMenu - recurring events (Premium)', () => {
  const { render } = createSchedulerRenderer();

  it('should duplicate only the right-clicked occurrence at its displayed time', () => {
    const weeklyEvent = EventBuilder.new()
      .title('Weekly sync')
      .singleDay('2025-06-26T09:00:00Z', 30)
      .recurrent('WEEKLY')
      .build();
    const onEventsChange = vi.fn();
    render(
      <EventCalendarPremium
        features={{ recurringEvents: recurringEventsFeature }}
        events={[weeklyEvent]}
        resources={[]}
        defaultView="day"
        defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        displayTimezone="UTC"
        onEventsChange={onEventsChange}
      />,
    );

    fireEvent.contextMenu(screen.getByRole('button', { name: /^Weekly sync,/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));

    expect(onEventsChange).toHaveBeenCalledOnce();
    const [original, duplicate] = onEventsChange.mock.calls[0][0];
    expect(original).to.deep.equal(weeklyEvent);
    expect(duplicate.id).not.to.equal(weeklyEvent.id);
    expect(duplicate.rrule).to.equal(undefined);
    expect(duplicate.start).to.equal('2025-07-03T09:00:00.000Z');
    expect(duplicate.end).to.equal('2025-07-03T09:30:00.000Z');
  });

  it.each(['Copy', 'Cut'])(
    'should render the whole series after %s and Paste beyond its original end date',
    async (action) => {
      const dailyEvent = EventBuilder.new()
        .title('Daily sync')
        .singleDay('2025-07-01T09:00:00Z', 30)
        .rrule({ freq: 'DAILY', until: '2025-07-05T09:00:00Z' })
        .build();
      const onEventsChange = vi.fn();
      const { setProps } = render(
        <EventCalendarPremium
          features={{ recurringEvents: recurringEventsFeature }}
          events={[dailyEvent]}
          resources={[]}
          defaultView="month"
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          displayTimezone="UTC"
          onEventsChange={onEventsChange}
        />,
      );

      const occurrence = within(getMonthViewCell(3)).getByRole('button', { name: /^Daily sync,/ });
      fireEvent.contextMenu(occurrence);
      fireEvent.click(screen.getByRole('menuitem', { name: action }));
      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });

      fireEvent.contextMenu(getMonthViewCell(8));
      fireEvent.click(screen.getByRole('menuitem', { name: 'Paste' }));

      expect(onEventsChange).toHaveBeenCalledOnce();
      const events = onEventsChange.mock.calls[0][0];
      expect(events).to.have.length(action === 'Copy' ? 2 : 1);
      expect(events[0].id).to.equal(dailyEvent.id);
      expect(events.at(-1).id === dailyEvent.id).to.equal(action === 'Cut');

      setProps({ events });
      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });

      const occurrences = screen.getAllByRole('button', { name: /^Daily sync,/ });
      const days = action === 'Copy' ? [1, 2, 3, 4, 5, 8, 9, 10, 11, 12] : [8, 9, 10, 11, 12];
      expect(occurrences).to.have.length(days.length);
      days.forEach((day, index) => {
        expect(occurrences[index].getAttribute('aria-label')).to.contain(`July ${day}, 2025`);
      });
    },
  );

  it('should omit Duplicate when the model cannot clear a custom recurrence rule', () => {
    const { rrule, ...event } = EventBuilder.new()
      .title('Weekly sync')
      .singleDay('2025-06-26T09:00:00Z', 30)
      .recurrent('WEEKLY')
      .build();
    render(
      <EventCalendarPremium
        features={{ recurringEvents: recurringEventsFeature }}
        events={[{ ...event, recurrence: rrule }]}
        eventModelStructure={{ rrule: { getter: (item) => item.recurrence } }}
        resources={[]}
        defaultView="day"
        defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        displayTimezone="UTC"
      />,
    );

    fireEvent.contextMenu(screen.getByRole('button', { name: /^Weekly sync,/ }));

    expect(screen.queryByRole('menuitem', { name: 'Duplicate' })).to.equal(null);
    expect(screen.getByRole('menuitem', { name: 'Copy' })).not.to.equal(null);
    expect(screen.getByRole('menuitem', { name: 'Cut' })).not.to.equal(null);
  });

  it('should open the recurring scope dialog instead of deleting immediately when Delete is clicked on a recurring occurrence', () => {
    const weeklyEventBuilder = EventBuilder.new()
      .title('Weekly sync')
      .singleDay('2025-05-26T09:00:00Z', 30)
      .recurrent('WEEKLY');
    const occurrence = weeklyEventBuilder.toOccurrence();

    let deleteEventSpy: MockInstance | undefined;
    let deleteRecurringEventSpy: MockInstance | undefined;

    render(
      <EventCalendarProvider
        events={[weeklyEventBuilder.build()]}
        resources={[]}
        storeClass={PremiumTestStore}
      >
        <StoreSpy
          Context={SchedulerStoreContext}
          method="deleteEvent"
          onSpyReady={(sp) => {
            deleteEventSpy = sp;
          }}
        />
        <StoreSpy
          Context={SchedulerStoreContext}
          method="deleteRecurringEvent"
          onSpyReady={(sp) => {
            deleteRecurringEventSpy = sp;
          }}
        />
        <EventEditingProvider surface="dialog">
          <EventContextMenuProvider>
            <EventContextMenuTrigger occurrence={occurrence}>
              <button type="button">Weekly sync</button>
            </EventContextMenuTrigger>
          </EventContextMenuProvider>
        </EventEditingProvider>
        <RecurringScopeDialog />
      </EventCalendarProvider>,
    );

    fireEvent.contextMenu(screen.getByRole('button', { name: 'Weekly sync' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));

    expect(deleteRecurringEventSpy?.mock.calls.length).to.equal(1);
    expect(deleteEventSpy?.mock.calls.length).to.equal(0);
    expect(screen.getByText(/Apply this change to:/i)).not.to.equal(null);
  });

  it('should identify the deleted occurrence by its displayed day from another timezone', () => {
    const weeklyEventBuilder = utcJuly4AllDayBuilder()
      .title('Weekly sync')
      .recurrent('WEEKLY')
      .withDisplayTimezone('America/New_York');
    const occurrence = weeklyEventBuilder.toOccurrence();

    let deleteRecurringEventSpy: MockInstance | undefined;

    render(
      <EventCalendarProvider
        events={[weeklyEventBuilder.build()]}
        resources={[]}
        storeClass={PremiumTestStore}
        displayTimezone="America/New_York"
      >
        <StoreSpy
          Context={SchedulerStoreContext}
          method="deleteRecurringEvent"
          onSpyReady={(sp) => {
            deleteRecurringEventSpy = sp;
          }}
        />
        <EventEditingProvider surface="dialog">
          <EventContextMenuProvider>
            <EventContextMenuTrigger occurrence={occurrence}>
              <button type="button">Weekly sync</button>
            </EventContextMenuTrigger>
          </EventContextMenuProvider>
        </EventEditingProvider>
        <RecurringScopeDialog />
      </EventCalendarProvider>,
    );

    fireEvent.contextMenu(screen.getByRole('button', { name: 'Weekly sync' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));

    // An all-day occurrence is identified by the day it is displayed on: July 4th in New York.
    expect(deleteRecurringEventSpy?.mock.calls.length).to.equal(1);
    expect(deleteRecurringEventSpy!.mock.lastCall![0].occurrence.start.epochMilliseconds).to.equal(
      createDate('2025-07-04T00:00:00', 'America/New_York').getTime(),
    );
    // The recurring branch defers to the scope dialog instead of deleting right away.
    expect(screen.getByText(/Apply this change to:/i)).not.to.equal(null);
  });

  describe('focus', () => {
    const originalMatchMedia = window.matchMedia;
    beforeEach(() => {
      window.matchMedia = createMatchMedia(false);
    });
    afterEach(() => {
      window.matchMedia = originalMatchMedia;
    });

    it('should leave focus in the scope dialog once the menu has closed', async () => {
      const weeklyEvent = EventBuilder.new()
        .title('Weekly sync')
        .singleDay('2025-07-03T09:00:00Z', 30)
        .recurrent('WEEKLY')
        .build();
      render(
        <EventCalendarPremium
          features={{ recurringEvents: recurringEventsFeature }}
          events={[weeklyEvent]}
          resources={[]}
          defaultView="day"
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        />,
      );

      fireEvent.contextMenu(screen.getByRole('button', { name: /^Weekly sync,/ }));
      fireEvent.click(screen.getByRole('menuitem', { name: /delete/i }));
      const dialog = await screen.findByRole('dialog');

      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
      expect(dialog.contains(document.activeElement)).to.equal(true);
    });

    it('should open the scope dialog when Delete is pressed on a recurring occurrence', async () => {
      const weeklyEvent = EventBuilder.new()
        .title('Weekly sync')
        .singleDay('2025-07-03T09:00:00Z', 30)
        .recurrent('WEEKLY')
        .build();
      const onEventsChange = vi.fn();
      render(
        <EventCalendarPremium
          features={{ recurringEvents: recurringEventsFeature }}
          events={[weeklyEvent]}
          resources={[]}
          defaultView="day"
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          onEventsChange={onEventsChange}
        />,
      );
      const event = screen.getByRole('button', { name: /^Weekly sync,/ });

      act(() => event.focus());
      fireEvent.keyDown(event, { key: 'Delete' });

      expect(await screen.findByText(/Apply this change to:/i)).not.to.equal(null);
      expect(onEventsChange).not.toHaveBeenCalled();
    });

    // Feeds `onEventsChange` back into `events`, so a delete actually removes the event.
    function StatefulCalendar(props: { initialEvents: SchedulerEvent[] }) {
      const [events, setEvents] = React.useState(props.initialEvents);
      return (
        <EventCalendarPremium
          features={{ recurringEvents: recurringEventsFeature }}
          events={events}
          onEventsChange={setEvents}
          resources={[]}
          defaultView="month"
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        />
      );
    }

    async function deleteWithScope(
      user: ReturnType<typeof render>['user'],
      eventButton: HTMLElement,
      scope: RegExp,
    ) {
      await act(async () => {
        eventButton.focus();
      });
      await user.keyboard('{Shift>}{F10}{/Shift}');
      await user.click(await screen.findByRole('menuitem', { name: /delete/i }));
      const dialog = await screen.findByRole('dialog', { name: /apply this change to/i });
      await user.click(within(dialog).getByRole('radio', { name: scope }));
      await user.click(within(dialog).getByRole('button', { name: /confirm/i }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: /apply this change to/i })).to.equal(null);
      });
    }

    it('should move focus to the day cell once the scope dialog deletes the event in the month view', async () => {
      const weeklyEvent = EventBuilder.new()
        .title('Weekly sync')
        .singleDay('2025-07-03T09:00:00Z', 30)
        .recurrent('WEEKLY')
        .build();
      const { user } = render(<StatefulCalendar initialEvents={[weeklyEvent]} />);

      const [eventButton] = screen.getAllByRole('button', { name: /^Weekly sync,/ });
      const cell = eventButton.closest<HTMLElement>('[role="gridcell"]')!;
      await deleteWithScope(user, eventButton, /all events/i);

      expect(screen.queryAllByRole('button', { name: /^Weekly sync,/ })).to.have.length(0);
      await waitFor(() => {
        expect(document.activeElement).to.equal(cell);
      });
    });

    it('should move focus to the next event of the "+N more" popover once the scope dialog deletes the event', async () => {
      const otherEvents = [8, 10, 11, 12, 13].map((hour) =>
        EventBuilder.new()
          .title(`Event ${hour}`)
          .singleDay(`2025-07-03T${String(hour).padStart(2, '0')}:00:00Z`, 30)
          .build(),
      );
      const weeklyEvent = EventBuilder.new()
        .title('Weekly sync')
        .singleDay('2025-07-03T09:00:00Z', 30)
        .recurrent('WEEKLY')
        .build();
      const { user } = render(<StatefulCalendar initialEvents={[...otherEvents, weeklyEvent]} />);

      const [moreButton] = await screen.findAllByRole('button', { name: /more/i });
      await user.click(moreButton);
      const popover = await screen.findByRole('presentation');
      await deleteWithScope(
        user,
        within(popover).getByRole('button', { name: /^Weekly sync,/ }),
        /only this event/i,
      );

      await waitFor(() => {
        expect(document.activeElement).to.equal(
          within(popover).getByRole('button', { name: /^Event 10,/ }),
        );
      });
    });
  });

  describe('eventDeletion={false}', () => {
    const originalMatchMedia = window.matchMedia;
    afterEach(() => {
      window.matchMedia = originalMatchMedia;
    });

    function renderRecurringEvent() {
      const weeklyEvent = EventBuilder.new()
        .title('Weekly sync')
        .singleDay('2025-07-03T09:00:00Z', 30)
        .recurrent('WEEKLY')
        .build();
      render(
        <EventCalendarPremium
          features={{ recurringEvents: recurringEventsFeature }}
          events={[weeklyEvent]}
          resources={[]}
          defaultView="day"
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          eventDeletion={false}
        />,
      );
    }

    function getEvent() {
      return screen.getByRole('button', { name: /^Weekly sync,/ });
    }

    it('should not offer Delete in the context menu of a recurring occurrence', () => {
      window.matchMedia = createMatchMedia(false);
      renderRecurringEvent();

      fireEvent.contextMenu(getEvent());

      expect(screen.getByRole('menuitem', { name: /edit/i })).not.to.equal(null);
      expect(screen.queryByRole('menuitem', { name: /delete/i })).to.equal(null);
    });

    it('should not render the Delete event button in the editing dialog of a recurring occurrence', async () => {
      window.matchMedia = createMatchMedia(false);
      renderRecurringEvent();

      fireEvent.click(getEvent());

      expect(await screen.findByRole('button', { name: 'Save' })).not.to.equal(null);
      expect(screen.queryByRole('button', { name: 'Delete event' })).to.equal(null);
    });

    it('should not render the toolbar Delete button for a recurring occurrence', () => {
      window.matchMedia = createMatchMedia(true);
      renderRecurringEvent();

      fireEvent.click(getEvent());

      expect(screen.getByRole('button', { name: 'Edit event' })).not.to.equal(null);
      expect(screen.queryByRole('button', { name: 'Delete event' })).to.equal(null);
    });
  });
});
