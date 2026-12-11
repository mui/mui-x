import { screen, waitFor, within } from '@mui/internal-test-utils';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
  ResourceBuilder,
} from 'test/utils/scheduler';
import { describe, it, expect } from 'vitest';

const engineering = ResourceBuilder.new().title('Engineering').build();
const design = ResourceBuilder.new().title('Design').build();

describe('EventTimelinePremium - event editing focus', () => {
  const { renderSettled } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  it.each([
    ['first', engineering],
    ['last', design],
  ])(
    'should move focus back to the event the dialog was opened from when it is in the %s of its rows',
    async (_, resource) => {
      const event = EventBuilder.new()
        .title('Shared event')
        .singleDay('2025-07-03T09:00:00Z', 60)
        .resources([engineering, design])
        .build();
      const { user } = await renderSettled(
        <EventTimelinePremium
          resources={[engineering, design]}
          events={[event]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        />,
      );
      const row = document.querySelector<HTMLElement>(`[data-resource-id="${resource.id}"]`)!;
      const trigger = within(row).getByRole('button', { name: /^Shared event,/ });

      await user.click(trigger);
      await screen.findByRole('dialog');
      await user.keyboard('{Escape}');

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).to.equal(null);
      });
      // Past the deferred focus move of the editing provider.
      await new Promise<void>((resolve) => {
        setTimeout(resolve);
      });
      expect(document.activeElement).to.equal(trigger);
    },
  );
});
