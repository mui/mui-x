import * as React from 'react';
import { screen, waitFor, within } from '@mui/internal-test-utils';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
} from 'test/utils/scheduler';
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { describe, it, expect } from 'vitest';

describe('<EventCalendarPremium /> - Agenda view recurring event editing', () => {
  const { render } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  it('should move focus to the event once an edit with "Only this event" moves it out of the series', async () => {
    const initialEvent = EventBuilder.new()
      .id('event-1')
      .title('Daily Standup')
      .recurrent('DAILY')
      .build();

    function StatefulAgenda() {
      const [events, setEvents] = React.useState<SchedulerEvent[]>([initialEvent]);
      return (
        <EventCalendarPremium
          features={{ recurringEvents: recurringEventsFeature }}
          events={events}
          onEventsChange={setEvents}
          defaultView="agenda"
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        />
      );
    }

    const { user } = render(<StatefulAgenda />);
    const event = screen.getAllByRole('button', { name: /Daily Standup/i })[0];

    await user.click(event);
    await user.type(screen.getByRole('textbox', { name: /Event title/i }), ' (edited)');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('radio', { name: 'Only this event' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).to.equal(null);
    });
    expect(event.isConnected).to.equal(false);
    await waitFor(() => {
      expect(document.activeElement).to.equal(
        screen.getByRole('button', { name: /Daily Standup \(edited\)/i }),
      );
    });
  });

  it('should move focus to the event in the day it was opened from when it spans several days', async () => {
    const initialEvent = EventBuilder.new()
      .id('event-1')
      .title('Retreat')
      .span('2025-07-03T10:00:00Z', '2025-07-05T11:00:00Z')
      .recurrent('MONTHLY')
      .build();

    function StatefulAgenda() {
      const [events, setEvents] = React.useState<SchedulerEvent[]>([initialEvent]);
      return (
        <EventCalendarPremium
          features={{ recurringEvents: recurringEventsFeature }}
          events={events}
          onEventsChange={setEvents}
          defaultView="agenda"
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        />
      );
    }

    const { user } = render(<StatefulAgenda />);
    const events = screen.getAllByRole('button', { name: /Retreat/i });
    expect(events.length).to.be.greaterThan(1);
    const lastEvent = events[events.length - 1];
    const day = lastEvent.closest<HTMLElement>('[aria-labelledby]')!;

    await user.click(lastEvent);
    await user.type(screen.getByRole('textbox', { name: /Event title/i }), ' (edited)');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('radio', { name: 'Only this event' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).to.equal(null);
    });
    expect(lastEvent.isConnected).to.equal(false);
    await waitFor(() => {
      expect(document.activeElement).to.equal(
        within(day).getByRole('button', { name: /Retreat \(edited\)/i }),
      );
    });
  });
});
