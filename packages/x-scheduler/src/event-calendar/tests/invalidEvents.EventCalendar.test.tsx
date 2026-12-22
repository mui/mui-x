import { screen } from '@mui/internal-test-utils';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  EventBuilder,
  getAllEventsByTitle,
} from 'test/utils/scheduler';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import { describe, it, expect } from 'vitest';

describe('EventCalendar - Invalid events', () => {
  const { render } = createSchedulerRenderer({ clockConfig: DEFAULT_TESTING_VISIBLE_DATE });

  const validEvent = EventBuilder.new().title('Valid').singleDay('2025-07-03T09:00:00Z').build();

  it('should render the other events when an event has an invalid date', () => {
    const invalidEvent = {
      ...EventBuilder.new()
        .id('invalid')
        .title('Invalid')
        .singleDay('2025-07-03T11:00:00Z')
        .build(),
      end: 'not-a-date',
    };

    expect(() => {
      render(
        <EventCalendar
          events={[invalidEvent, validEvent]}
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        />,
      );
    }).toErrorDev(
      'MUI X Scheduler: The end "not-a-date" of the event "invalid" is not a valid date.',
    );

    expect(getAllEventsByTitle('Valid')).to.have.length(1);
    expect(screen.queryByText('Invalid')).to.equal(null);
  });

  it('should render the other events when an all-day event has date-time bounds', () => {
    const invalidEvent = {
      ...EventBuilder.new().id('invalid').title('Invalid').fullDay('2025-07-03').build(),
      end: '2025-07-03T23:59:59',
    };

    expect(() => {
      render(
        <EventCalendar
          events={[invalidEvent, validEvent]}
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
