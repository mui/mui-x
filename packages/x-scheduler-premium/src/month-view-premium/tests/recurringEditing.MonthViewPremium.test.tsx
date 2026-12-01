import * as React from 'react';
import { act, screen, waitFor, within } from '@mui/internal-test-utils';
import Dialog from '@mui/material/Dialog';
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

  const dailyEvent = EventBuilder.new()
    .id('event-1')
    .title('Daily Standup')
    .recurrent('DAILY')
    .build();

  function renderStatefulEvent(
    initialEvent: SchedulerEvent = dailyEvent,
    filterEvents: (events: SchedulerEvent[]) => SchedulerEvent[] = (events) => events,
    renderApp: (monthView: React.ReactElement, hasSaved: boolean) => React.ReactElement = (
      monthView,
    ) => monthView,
  ) {
    function StatefulMonthView() {
      const [events, setEvents] = React.useState<SchedulerEvent[]>([initialEvent]);
      const [hasSaved, setHasSaved] = React.useState(false);
      return renderApp(
        <StandaloneMonthViewPremium
          features={{ recurringEvents: recurringEventsFeature }}
          events={events}
          onEventsChange={(newEvents) => {
            setEvents(filterEvents(newEvents));
            setHasSaved(true);
          }}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        />,
        hasSaved,
      );
    }

    return render(<StatefulMonthView />);
  }

  type User = ReturnType<typeof renderStatefulEvent>['user'];

  async function submitTitleEdit(user: User, event: HTMLElement, scope: string) {
    await act(async () => {
      event.focus();
    });
    await user.keyboard('{Enter}');
    await user.type(screen.getByRole('textbox', { name: /Event title/i }), ' (edited)');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('radio', { name: scope }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
  }

  async function editTitle(user: User, event: HTMLElement, scope: string) {
    await submitTitleEdit(user, event, scope);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).to.equal(null);
    });
  }

  it.each(['Only this event', 'This and following events'])(
    'should move focus to the event once an edit with "%s" moves it out of the series',
    async (scope) => {
      const { user } = renderStatefulEvent();
      const event = screen.getAllByRole('button', { name: /Daily Standup/i })[0];
      const cell = event.closest<HTMLElement>('[role="gridcell"]')!;

      await editTitle(user, event, scope);

      expect(event.isConnected).to.equal(false);
      await waitFor(() => {
        expect(document.activeElement).to.equal(
          within(cell).getByRole('button', { name: /Daily Standup \(edited\)/i }),
        );
      });
    },
  );

  it('should move focus to the event in the cell it was opened from when the event spans several weeks', async () => {
    // Thursday to Tuesday: one segment per week.
    const { user } = renderStatefulEvent(
      EventBuilder.new()
        .id('event-1')
        .title('Retreat')
        .span('2025-07-10T10:00:00Z', '2025-07-15T11:00:00Z')
        .recurrent('MONTHLY')
        .build(),
    );
    const event = screen.getAllByRole('button', { name: /^Retreat/i })[0];
    const cell = event.closest<HTMLElement>('[role="gridcell"]')!;

    await editTitle(user, event, 'Only this event');

    expect(screen.getAllByRole('button', { name: /^Retreat \(edited\)/i })).to.have.length(2);
    await waitFor(() => {
      expect(document.activeElement).to.equal(
        within(cell).getByRole('button', { name: /^Retreat \(edited\)/i }),
      );
    });
  });

  it('should move focus to the cell of the event when it is not rendered once an edit moves it out of the series', async () => {
    // The event created by the edit never reaches the view.
    const { user } = renderStatefulEvent(dailyEvent, (events) =>
      events.filter((event) => event.id === 'event-1'),
    );
    const event = screen.getAllByRole('button', { name: /Daily Standup/i })[0];
    const cell = event.closest<HTMLElement>('[role="gridcell"]')!;

    await editTitle(user, event, 'Only this event');

    expect(event.isConnected).to.equal(false);
    await waitFor(() => {
      expect(document.activeElement).to.equal(cell);
    });
  });

  it('should move focus back to the event once an edit with "All events" closes the dialog', async () => {
    const { user } = renderStatefulEvent();
    const event = screen.getAllByRole('button', { name: /Daily Standup/i })[0];

    await editTitle(user, event, 'All events');

    expect(document.activeElement).to.equal(event);
  });

  it('should move focus to the event when the view is rendered inside a dialog of the app', async () => {
    const { user } = renderStatefulEvent(dailyEvent, undefined, (monthView) => (
      <Dialog open fullScreen>
        {monthView}
      </Dialog>
    ));
    const event = screen.getAllByRole('button', { name: /Daily Standup/i })[0];
    const cell = event.closest<HTMLElement>('[role="gridcell"]')!;

    await submitTitleEdit(user, event, 'Only this event');

    await waitFor(() => {
      expect(document.activeElement).to.equal(
        within(cell).getByRole('button', { name: /Daily Standup \(edited\)/i }),
      );
    });
  });

  it('should leave focus in a dialog the app opens once the edit is saved', async () => {
    const { user } = renderStatefulEvent(dailyEvent, undefined, (monthView, hasSaved) => (
      <React.Fragment>
        {monthView}
        <Dialog open={hasSaved}>
          <button type="button" autoFocus>
            Got it
          </button>
        </Dialog>
      </React.Fragment>
    ));
    const event = screen.getAllByRole('button', { name: /Daily Standup/i })[0];

    await submitTitleEdit(user, event, 'Only this event');

    // The dialogs of the scheduler are done closing, so its deferred focus move has run.
    await waitFor(() => {
      expect(screen.queryByRole('radio', { name: 'Only this event' })).to.equal(null);
    });
    expect(document.activeElement).to.equal(screen.getByRole('button', { name: 'Got it' }));
  });
});
