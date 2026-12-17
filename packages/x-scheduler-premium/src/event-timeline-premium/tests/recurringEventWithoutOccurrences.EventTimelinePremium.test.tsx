import * as React from 'react';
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
import type { SchedulerEvent } from '@mui/x-scheduler-internals/models';
import { screen } from '@mui/internal-test-utils';
import { describe, it, expect } from 'vitest';

const resource = ResourceBuilder.new().build();

const START = '2025-07-03T09:00:00Z';

const regularEvent = EventBuilder.new()
  .title('Regular')
  .singleDay('2025-07-03T09:00:00Z')
  .resource(resource)
  .build();

// Recurring events whose rule yields no occurrence at all.
const eventsWithoutOccurrences: Record<string, SchedulerEvent> = {
  'its only occurrence is an exception': EventBuilder.new()
    .title('Ghost')
    .singleDay(START, 60)
    .resource(resource)
    .recurrent('DAILY', { count: 1 })
    .exDates([START])
    .build(),
  'all of its occurrences are exceptions': EventBuilder.new()
    .title('Ghost')
    .singleDay(START, 60)
    .resource(resource)
    .recurrent('DAILY', { count: 3 })
    .exDates([START, '2025-07-04T09:00:00Z', '2025-07-05T09:00:00Z'])
    .build(),
  'its rule ends before it starts': EventBuilder.new()
    .title('Ghost')
    .singleDay(START, 60)
    .resource(resource)
    .recurrent('DAILY', { until: '2025-06-01T00:00:00Z' })
    .build(),
  'its rule is a string and its only occurrence is an exception': {
    ...EventBuilder.new()
      .title('Ghost')
      .singleDay(START, 60)
      .resource(resource)
      .exDates([START])
      .build(),
    rrule: 'FREQ=DAILY;COUNT=1',
  },
};

describe('EventTimelinePremium - recurring event without occurrences', () => {
  const { renderSettled } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  Object.entries(eventsWithoutOccurrences).forEach(([description, event]) => {
    it(`should render without a recurring event when ${description}`, async () => {
      await renderSettled(
        <EventTimelinePremium
          resources={[resource]}
          events={[event, regularEvent]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndMonth"
          features={{ recurringEvents: recurringEventsFeature }}
        />,
      );

      expect(screen.queryByText('Ghost')).to.equal(null);
      expect(getAllEventsByTitle('Regular')).to.have.length(1);
    });
  });
});
