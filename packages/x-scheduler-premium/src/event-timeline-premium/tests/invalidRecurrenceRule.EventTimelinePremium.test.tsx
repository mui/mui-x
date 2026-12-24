import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
  getAllEventsByTitle,
  ResourceBuilder,
} from 'test/utils/scheduler';
import { describe, it, expect } from 'vitest';

describe('EventTimelinePremium - invalid recurrence rule', () => {
  const { render } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  it('should render the event without its recurrence, and the other events', () => {
    const resource = ResourceBuilder.new().build();
    const regularEvent = EventBuilder.new()
      .title('Regular')
      .singleDay('2025-07-03T09:00:00Z')
      .resource(resource)
      .build();
    const invalidEvent = {
      ...EventBuilder.new()
        .id('invalid')
        .title('Invalid')
        .singleDay('2025-07-03T11:00:00Z')
        .resource(resource)
        .build(),
      rrule: 'FREQ=DAILY;COUNT=0',
    };

    expect(() => {
      render(
        <EventTimelinePremium
          resources={[resource]}
          events={[invalidEvent, regularEvent]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndMonth"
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
