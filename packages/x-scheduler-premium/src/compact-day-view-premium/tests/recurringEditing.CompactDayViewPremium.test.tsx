import * as React from 'react';
import { act, screen, waitFor, within } from '@mui/internal-test-utils';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
} from 'test/utils/scheduler';
import { StandaloneCompactDayViewPremium } from '@mui/x-scheduler-premium/compact-day-view-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { describe, it, expect } from 'vitest';

describe('CompactDayViewPremium - recurring event editing', () => {
  const { render, renderSettled } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  function renderStatefulEvent() {
    const initialEvent = EventBuilder.new()
      .id('event-1')
      .title('Daily Standup')
      .recurrent('DAILY')
      .build();

    function StatefulCompactDayView() {
      const [events, setEvents] = React.useState<SchedulerEvent[]>([initialEvent]);
      return (
        <StandaloneCompactDayViewPremium
          features={{ recurringEvents: recurringEventsFeature }}
          events={events}
          onEventsChange={setEvents}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        />
      );
    }

    return render(<StatefulCompactDayView />);
  }

  it.each(['Only this event', 'This and following events'])(
    'should move focus to the event once an edit with "%s" moves it out of the series',
    async (scope) => {
      const { user } = renderStatefulEvent();
      const event = screen.getByRole('button', { name: /Daily Standup/i });
      const column = event.closest<HTMLElement>('[role="gridcell"]')!;

      await user.click(event);
      await user.click(screen.getByRole('button', { name: 'Edit event' }));
      await user.type(screen.getByRole('textbox', { name: /Event title/i }), ' (edited)');
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.click(screen.getByRole('radio', { name: scope }));
      await user.click(screen.getByRole('button', { name: 'Confirm' }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).to.equal(null);
      });
      expect(event.isConnected).to.equal(false);
      expect(document.activeElement).to.equal(
        within(column).getByRole('button', { name: /Daily Standup \(edited\)/i }),
      );
    },
  );
  it('should move focus to the column of the event when the edit is saved after the drawer closes', async () => {
    const initialEvent = EventBuilder.new()
      .id('event-1')
      .title('Daily Standup')
      .recurrent('DAILY')
      .build();
    let resolvePersist: (result: { success: boolean }) => void = () => {};
    const dataSource = {
      getEvents: async () => [initialEvent],
      persistEvents: () =>
        new Promise<{ success: boolean }>((resolve) => {
          resolvePersist = resolve;
        }),
    };
    const { user } = await renderSettled(
      <StandaloneCompactDayViewPremium
        features={{ recurringEvents: recurringEventsFeature }}
        dataSource={dataSource}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
      />,
    );
    const event = await screen.findByRole('button', { name: /Daily Standup/i });
    const column = event.closest<HTMLElement>('[role="gridcell"]')!;

    await user.click(event);
    await user.click(screen.getByRole('button', { name: 'Edit event' }));
    await user.type(screen.getByRole('textbox', { name: /Event title/i }), ' (edited)');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('radio', { name: 'Only this event' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).to.equal(null);
    });
    // Still rendered while the save is pending.
    expect(document.activeElement).to.equal(event);

    await act(async () => {
      resolvePersist({ success: true });
    });
    await waitFor(() => {
      expect(document.activeElement).to.equal(column);
    });
  });
});
