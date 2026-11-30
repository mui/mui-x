import * as React from 'react';
import { act, screen, waitFor, within } from '@mui/internal-test-utils';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
} from 'test/utils/scheduler';
import { StandaloneMonthViewPremium } from '@mui/x-scheduler-premium/month-view-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { describe, it, expect } from 'vitest';

describe('MonthViewPremium - recurring event editing', () => {
  const { render } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  function renderStatefulEvent(
    filterEvents: (events: SchedulerEvent[]) => SchedulerEvent[] = (events) => events,
  ) {
    const initialEvent = EventBuilder.new()
      .id('event-1')
      .title('Daily Standup')
      .recurrent('DAILY')
      .build();

    function StatefulMonthView() {
      const [events, setEvents] = React.useState<SchedulerEvent[]>([initialEvent]);
      return (
        <StandaloneMonthViewPremium
          features={{ recurringEvents: recurringEventsFeature }}
          events={events}
          onEventsChange={(newEvents) => setEvents(filterEvents(newEvents))}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        />
      );
    }

    return render(<StatefulMonthView />);
  }

  async function waitForDialogsToClose() {
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).to.equal(null);
    });
  }

  async function editTitle(user: ReturnType<typeof renderStatefulEvent>['user'], scope: string) {
    await user.keyboard('{Enter}');
    await user.type(screen.getByRole('textbox', { name: /Event title/i }), ' (edited)');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('radio', { name: scope }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitForDialogsToClose();
  }

  it.each(['Only this event', 'This and following events'])(
    'should move focus to the event once an edit with "%s" moves it out of the series',
    async (scope) => {
      const { user } = renderStatefulEvent();
      const event = screen.getAllByRole('button', { name: /Daily Standup/i })[0];
      const cell = event.closest<HTMLElement>('[role="gridcell"]')!;

      await act(async () => {
        event.focus();
      });
      await editTitle(user, scope);

      expect(event.isConnected).to.equal(false);
      expect(document.activeElement).to.equal(
        within(cell).getByRole('button', { name: /Daily Standup \(edited\)/i }),
      );
    },
  );

  it('should move focus to the cell of the event when it is not rendered once an edit moves it out of the series', async () => {
    // The event created by the edit never reaches the view.
    const { user } = renderStatefulEvent((events) =>
      events.filter((event) => event.id === 'event-1'),
    );
    const event = screen.getAllByRole('button', { name: /Daily Standup/i })[0];
    const cell = event.closest<HTMLElement>('[role="gridcell"]')!;

    await act(async () => {
      event.focus();
    });
    await editTitle(user, 'Only this event');

    expect(event.isConnected).to.equal(false);
    expect(document.activeElement).to.equal(cell);
  });

  it('should move focus back to the event once an edit with "All events" closes the dialog', async () => {
    const { user } = renderStatefulEvent();
    const event = screen.getAllByRole('button', { name: /Daily Standup/i })[0];

    await act(async () => {
      event.focus();
    });
    await editTitle(user, 'All events');

    expect(document.activeElement).to.equal(event);
  });
});
