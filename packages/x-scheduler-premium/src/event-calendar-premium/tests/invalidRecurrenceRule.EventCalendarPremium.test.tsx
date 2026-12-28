import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
  getAllEventsByTitle,
} from 'test/utils/scheduler';
import { describe, it, expect } from 'vitest';

describe('EventCalendarPremium - invalid recurrence rule', () => {
  const { render } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  it('should render the event without its recurrence, and the other events', () => {
    const regularEvent = EventBuilder.new()
      .title('Regular')
      .singleDay('2025-07-03T09:00:00Z')
      .build();
    const invalidEvent = {
      ...EventBuilder.new()
        .id('invalid')
        .title('Invalid')
        .singleDay('2025-07-01T11:00:00Z')
        .build(),
      rrule: 'FREQ=DAILY;COUNT=0',
    };

    expect(() => {
      render(
        <EventCalendarPremium
          events={[invalidEvent, regularEvent]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          features={{ recurringEvents: recurringEventsFeature }}
        />,
      );
    }).toErrorDev(
      'MUI X Scheduler: The recurrence rule of the event "invalid" is not valid, so the event is rendered without its recurrence.',
    );

    expect(getAllEventsByTitle('Regular')).to.have.length(1);
    expect(getAllEventsByTitle('Invalid')).to.have.length(1);
  });
});
