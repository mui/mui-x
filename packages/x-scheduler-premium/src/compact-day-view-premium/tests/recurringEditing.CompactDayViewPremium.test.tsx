import * as React from 'react';
import { screen, waitFor, within } from '@mui/internal-test-utils';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
} from 'test/utils/scheduler';
import { StandaloneCompactDayViewPremium } from '@mui/x-scheduler-premium/compact-day-view-premium';
import type { SchedulerDataSource } from '@mui/x-scheduler-premium/models';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { describe, it, expect } from 'vitest';
import { dataSourceFeature } from '@mui/x-scheduler-premium/data-source';

describe('CompactDayViewPremium - recurring event editing', () => {
  const { render, renderSettled } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  const initialEvent = EventBuilder.new()
    .id('event-1')
    .title('Daily Standup')
    .recurrent('DAILY')
    .build();

  function renderStatefulEvent() {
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

  async function submitTitle(
    user: ReturnType<typeof renderStatefulEvent>['user'],
    event: HTMLElement,
    scope: string,
  ) {
    await user.click(event);
    await user.click(screen.getByRole('button', { name: 'Edit event' }));
    await user.type(screen.getByRole('textbox', { name: /Event title/i }), ' (edited)');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('radio', { name: scope }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
  }

  async function editTitle(...parameters: Parameters<typeof submitTitle>) {
    await submitTitle(...parameters);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).to.equal(null);
    });
  }

  it.each(['Only this event', 'This and following events'])(
    'should move focus to the event once an edit with "%s" moves it out of the series',
    async (scope) => {
      const { user } = renderStatefulEvent();
      const event = screen.getByRole('button', { name: /Daily Standup/i });
      const column = event.closest<HTMLElement>('[role="gridcell"]')!;

      await editTitle(user, event, scope);

      expect(event.isConnected).to.equal(false);
      await waitFor(() => {
        expect(document.activeElement).to.equal(
          within(column).getByRole('button', { name: /Daily Standup \(edited\)/i }),
        );
      });
    },
  );

  it('should move focus to the event the server created once the edit is accepted', async () => {
    let resolvePersist: () => void = () => {};
    const dataSource: SchedulerDataSource<SchedulerEvent> = {
      getEvents: async () => ({ events: [initialEvent] }),
      capabilities: {
        editing: {
          persist: ({ changes: { events } }) =>
            new Promise((resolve) => {
              resolvePersist = () =>
                resolve({
                  action: 'accept',
                  events: {
                    created: events.created.map((created) => ({
                      ...created,
                      id: 'server-1',
                      title: 'Saved by the server',
                    })),
                  },
                });
            }),
        },
      },
    };
    const { user } = await renderSettled(
      <StandaloneCompactDayViewPremium
        features={{ dataSource: dataSourceFeature, recurringEvents: recurringEventsFeature }}
        dataSource={dataSource}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
      />,
    );
    const event = await screen.findByRole('button', { name: /Daily Standup/i });
    const column = event.closest<HTMLElement>('[role="gridcell"]')!;

    await submitTitle(user, event, 'Only this event');
    await screen.findByRole('button', { name: 'Saving' });
    // Not in `act`, which delays the render of React 18 until after the dialog closes.
    resolvePersist();

    await waitFor(() => {
      expect(document.activeElement).to.equal(
        within(column).getByRole('button', { name: /Saved by the server/i }),
      );
    });
  });
});
