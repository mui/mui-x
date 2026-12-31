import * as React from 'react';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  EventBuilder,
} from 'test/utils/scheduler';
import { StandaloneCompactWeekViewPremium } from '@mui/x-scheduler-premium/compact-week-view-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { describe, it, expect } from 'vitest';

const features = { recurringEvents: recurringEventsFeature };

const dailyEvent = EventBuilder.new()
  .title('Daily sync')
  .singleDay('2025-06-30T09:00:00Z', 60)
  .recurrent('DAILY')
  .build();

function StatefulWeekView() {
  const [events, setEvents] = React.useState<SchedulerEvent[]>([dailyEvent]);
  return (
    <StandaloneCompactWeekViewPremium
      features={features}
      events={events}
      onEventsChange={setEvents}
      defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
    />
  );
}

describe('<StandaloneCompactWeekViewPremium /> - event toolbar', () => {
  const { render } = createSchedulerRenderer();

  it.each([
    { scope: 'Only this event', isOpen: true },
    { scope: 'This and following events', isOpen: false },
    { scope: 'All events', isOpen: false },
  ])(
    'should have the toolbar of a later occurrence open: $isOpen, after deleting with the scope "$scope"',
    async ({ scope, isOpen }) => {
      render(<StatefulWeekView />);
      const occurrences = screen.getAllByRole('button', { name: /^Daily sync,/ });
      fireEvent.click(occurrences[2]);
      expect(screen.getByRole('button', { name: 'Edit event' })).not.to.equal(null);

      act(() => occurrences[1].focus());
      fireEvent.keyDown(occurrences[1], { key: 'Delete' });
      fireEvent.click(await screen.findByLabelText(scope));
      fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).to.equal(null);
      });

      expect(screen.queryAllByRole('button', { name: 'Edit event' })).to.have.length(
        isOpen ? 1 : 0,
      );
    },
  );
});
