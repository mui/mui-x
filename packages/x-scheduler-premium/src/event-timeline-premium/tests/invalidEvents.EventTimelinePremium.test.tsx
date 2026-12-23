import { screen } from '@mui/internal-test-utils';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  EventBuilder,
  getAllEventsByTitle,
  ResourceBuilder,
} from 'test/utils/scheduler';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { describe, it, expect } from 'vitest';

describe('EventTimelinePremium - Invalid events', () => {
  const { render } = createSchedulerRenderer({ clockConfig: DEFAULT_TESTING_VISIBLE_DATE });

  const resource = ResourceBuilder.new().build();

  it('should render the other events when an all-day event has date-time bounds', () => {
    const validEvent = EventBuilder.new()
      .title('Valid')
      .singleDay('2025-07-03T09:00:00Z')
      .resource(resource)
      .build();
    const invalidEvent = {
      ...EventBuilder.new()
        .id('invalid')
        .title('Invalid')
        .fullDay('2025-07-03')
        .resource(resource)
        .build(),
      end: '2025-07-03T23:59:59',
    };

    expect(() => {
      render(
        <EventTimelinePremium
          events={[invalidEvent, validEvent]}
          resources={[resource]}
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        />,
      );
    }).toErrorDev(
      'MUI X Scheduler: The end "2025-07-03T23:59:59" of the all-day event "invalid" is not an existing date in the YYYY-MM-DD format.',
    );

    expect(getAllEventsByTitle('Valid')).to.have.length(1);
    expect(screen.queryByText('Invalid')).to.equal(null);
  });
});
