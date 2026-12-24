import * as React from 'react';
import { screen, waitFor } from '@mui/internal-test-utils';
import {
  addDays,
  createDate,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
  isSameDay,
} from 'test/utils/scheduler';
import { StandaloneAgendaViewPremium } from '@mui/x-scheduler-premium/agenda-view-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { createCachedDataSource, dataSourceFeature } from '@mui/x-scheduler-premium/data-source';
import type { SchedulerDataSource } from '@mui/x-scheduler-premium/models';
import { eventCalendarClasses } from '@mui/x-scheduler/event-calendar';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { describe, it, expect, vi } from 'vitest';

type GetEventsRequest = Parameters<SchedulerDataSource<SchedulerEvent>['getEvents']>[0];

describe('<StandaloneAgendaViewPremium /> - Data Source', () => {
  const { render } = createSchedulerRenderer();

  const pendingGetEvents = () => new Promise<{ events: SchedulerEvent[] }>(() => {});

  function renderWithDataSource(
    getEvents: SchedulerDataSource<SchedulerEvent>['getEvents'],
    props: Partial<React.ComponentProps<typeof StandaloneAgendaViewPremium>> = {},
  ) {
    return render(
      <StandaloneAgendaViewPremium
        features={{ dataSource: dataSourceFeature, recurringEvents: recurringEventsFeature }}
        dataSource={{
          getEvents,
          capabilities: {
            editing: {
              persist: async () => {},
            },
          },
        }}
        defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        {...props}
      />,
    );
  }

  const getSkeletons = () => document.querySelectorAll(`.${eventCalendarClasses.eventSkeleton}`);
  const getRows = () => document.querySelectorAll(`.${eventCalendarClasses.agendaViewRow}`);

  // Regression test for https://github.com/mui/mui-x/pull/22676#pullrequestreview-4424947060
  // The standalone views render `EventSkeleton`, which reads `SharedComponentsStyledContext`.
  // `EventCalendarProvider` (the wrapper used by every standalone view) must supply that
  // context, otherwise rendering the data-source loading state throws.
  it('should render the skeleton in a standalone view while events are loading', async () => {
    renderWithDataSource(pendingGetEvents);

    await waitFor(() => {
      expect(getSkeletons().length).to.be.greaterThan(0);
    });
  });

  describe('showEmptyDaysInAgenda=false', () => {
    const hideEmptyDays = { defaultPreferences: { showEmptyDaysInAgenda: false } };

    it('should render the loading skeletons on the base days instead of the empty state while events are loading', async () => {
      renderWithDataSource(pendingGetEvents, hideEmptyDays);

      await waitFor(() => {
        expect(getSkeletons()).to.have.length(12);
      });
      expect(getRows()).to.have.length(12);
      expect(screen.queryByText('No upcoming events')).to.equal(null);
    });

    it('should replace the loading skeletons with the empty state once the data source resolves without events', async () => {
      renderWithDataSource(async () => ({ events: [] }), hideEmptyDays);

      await waitFor(() => {
        expect(screen.getByText('No upcoming events')).to.have.attribute('role', 'status');
      });
      expect(getSkeletons()).to.have.length(0);
    });

    it('should render the days with events and no empty state once the data source resolves with events', async () => {
      const event = EventBuilder.new()
        .title('Kickoff')
        .singleDay(DEFAULT_TESTING_VISIBLE_DATE_STR)
        .build();
      renderWithDataSource(async () => ({ events: [event] }), hideEmptyDays);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Kickoff/ })).not.to.equal(null);
      });
      expect(getRows()).to.have.length(1);
      expect(screen.queryByText('No upcoming events')).to.equal(null);
    });

    it('should render the empty state when the data source fails', async () => {
      const getEvents = vi.fn(async () => {
        throw new Error('Network down');
      });

      await expect(async () => {
        renderWithDataSource(getEvents, hideEmptyDays);
        await waitFor(() => {
          expect(screen.getByText('No upcoming events')).to.have.attribute('role', 'status');
        });
      }).toErrorDev([
        'MUI X Scheduler: The user was shown the `loadingError` error, caused by: Error: Network down',
      ]);
      expect(getEvents.mock.calls).to.have.length(1);
      expect(getSkeletons()).to.have.length(0);
      expect(getRows()).to.have.length(0);
    });

    it('should settle on the empty state when the default window ends on a weekend and weekends are hidden', async () => {
      // Tuesday: the 12-day window ends on a Saturday
      const getEvents = vi.fn(async () => ({ events: [] }));
      renderWithDataSource(getEvents, {
        defaultVisibleDate: createDate('2025-07-01T00:00:00Z'),
        defaultPreferences: { showEmptyDaysInAgenda: false, showWeekends: false },
      });

      await waitFor(() => {
        expect(screen.getByText('No upcoming events')).to.have.attribute('role', 'status');
      });
      expect(getEvents.mock.calls).to.have.length(1);
      expect(getSkeletons()).to.have.length(0);
    });

    it('should fetch the whole horizon in one request and render the events beyond the first window', async () => {
      const weekly = EventBuilder.new()
        .title('Weekly sync')
        .singleDay(DEFAULT_TESTING_VISIBLE_DATE_STR)
        .recurrent('WEEKLY')
        .build();
      const getEvents = vi.fn(async (_request: GetEventsRequest) => ({ events: [weekly] }));

      renderWithDataSource(getEvents, hideEmptyDays);

      await waitFor(() => {
        expect(screen.getAllByRole('button', { name: /Weekly sync/ })).to.have.length(12);
      });
      expect(getSkeletons()).to.have.length(0);
      expect(getEvents.mock.calls).to.have.length(1);
      const { start, end } = getEvents.mock.calls[0][0].query.range;
      expect(isSameDay(start, DEFAULT_TESTING_VISIBLE_DATE)).to.equal(true);
      expect(isSameDay(end, addDays(DEFAULT_TESTING_VISIBLE_DATE, 180))).to.equal(true);
    });

    it('should render an event beyond the first window without navigating', async () => {
      // 20 days after the default visible date, outside the first 12-day window
      const farEvent = EventBuilder.new()
        .title('Far away')
        .singleDay('2025-07-23T10:00:00Z')
        .build();
      const getEvents = vi.fn(async () => ({ events: [farEvent] }));

      renderWithDataSource(getEvents, hideEmptyDays);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Far away/ })).not.to.equal(null);
      });
      expect(getEvents.mock.calls).to.have.length(1);
      expect(screen.queryByText('No upcoming events')).to.equal(null);
    });

    it('should only fetch the days past the cached horizon when navigating forward', async () => {
      const getEvents = vi.fn(async (_request: GetEventsRequest) => ({ events: [] }));

      const dataSource = createCachedDataSource({
        getEvents,
        capabilities: {
          editing: {
            persist: async () => {},
          },
        },
      });

      function Test() {
        const [visibleDate, setVisibleDate] = React.useState(DEFAULT_TESTING_VISIBLE_DATE);
        return (
          <React.Fragment>
            <StandaloneAgendaViewPremium
              features={{ dataSource: dataSourceFeature, recurringEvents: recurringEventsFeature }}
              dataSource={dataSource}
              visibleDate={visibleDate}
              onVisibleDateChange={setVisibleDate}
              defaultPreferences={{ showEmptyDaysInAgenda: false }}
            />
            <button type="button" onClick={() => setVisibleDate(addDays(visibleDate, 12))}>
              Next
            </button>
          </React.Fragment>
        );
      }

      const { user } = render(<Test />);

      await waitFor(() => {
        expect(screen.getByText('No upcoming events')).to.have.attribute('role', 'status');
      });
      expect(getEvents.mock.calls).to.have.length(1);

      await user.click(screen.getByRole('button', { name: 'Next' }));

      await waitFor(() => {
        expect(getEvents.mock.calls).to.have.length(2);
      });
      const { start: nextStart, end: nextEnd } = getEvents.mock.calls[1][0].query.range;
      expect(isSameDay(nextStart, addDays(DEFAULT_TESTING_VISIBLE_DATE, 180))).to.equal(true);
      expect(isSameDay(nextEnd, addDays(DEFAULT_TESTING_VISIBLE_DATE, 192))).to.equal(true);

      await waitFor(() => {
        expect(screen.getByText('No upcoming events')).to.have.attribute('role', 'status');
      });
      expect(getSkeletons()).to.have.length(0);
    });
  });
});
