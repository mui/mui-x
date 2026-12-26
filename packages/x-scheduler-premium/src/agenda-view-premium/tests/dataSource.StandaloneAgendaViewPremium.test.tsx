import * as React from 'react';
import { act, screen, waitFor, within } from '@mui/internal-test-utils';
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
import { eventCalendarClasses } from '@mui/x-scheduler/event-calendar';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { describe, it, expect, vi } from 'vitest';

describe('<StandaloneAgendaViewPremium /> - Data Source', () => {
  const { render } = createSchedulerRenderer();

  const pendingGetEvents = () => new Promise<SchedulerEvent[]>(() => {});

  function renderWithDataSource(
    getEvents: (start: Date, end: Date) => Promise<SchedulerEvent[]>,
    props: Partial<React.ComponentProps<typeof StandaloneAgendaViewPremium>> = {},
  ) {
    return render(
      <StandaloneAgendaViewPremium
        features={{ recurringEvents: recurringEventsFeature }}
        dataSource={{ getEvents, persistEvents: async () => ({ success: true }) }}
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
      expect(screen.queryByRole('status')).to.equal(null);
    });

    it('should replace the loading skeletons with the empty state once the data source resolves without events', async () => {
      renderWithDataSource(async () => [], hideEmptyDays);

      await waitFor(() => {
        expect(screen.getByRole('status')).to.have.text('No upcoming events');
      });
      expect(getSkeletons()).to.have.length(0);
    });

    it('should render the days with events and no empty state once the data source resolves with events', async () => {
      const event = EventBuilder.new()
        .title('Kickoff')
        .singleDay(DEFAULT_TESTING_VISIBLE_DATE_STR)
        .build();
      renderWithDataSource(async () => [event], hideEmptyDays);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Kickoff/ })).not.to.equal(null);
      });
      expect(getRows()).to.have.length(1);
      expect(screen.queryByRole('status')).to.equal(null);
    });

    it('should render the empty state when the data source fails', async () => {
      const getEvents = vi.fn(async () => {
        throw new Error('Network down');
      });

      await expect(async () => {
        renderWithDataSource(getEvents, hideEmptyDays);
        await waitFor(() => {
          expect(screen.getByRole('status')).to.have.text('No upcoming events');
        });
      }).toErrorDev([
        'MUI X Scheduler: The user was shown the `somethingWentWrongError` error, caused by: Error: Network down',
      ]);
      expect(getEvents.mock.calls).to.have.length(1);
      expect(getSkeletons()).to.have.length(0);
      expect(getRows()).to.have.length(0);
    });

    it('should settle on the empty state when the default window ends on a weekend and weekends are hidden', async () => {
      // Tuesday: the 12-day window ends on a Saturday
      const getEvents = vi.fn(async () => []);
      renderWithDataSource(getEvents, {
        defaultVisibleDate: createDate('2025-07-01T00:00:00Z'),
        defaultPreferences: { showEmptyDaysInAgenda: false, showWeekends: false },
      });

      await waitFor(() => {
        expect(screen.getByRole('status')).to.have.text('No upcoming events');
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
      const getEvents = vi.fn(async (_start: Date, _end: Date) => [weekly]);

      renderWithDataSource(getEvents, hideEmptyDays);

      await waitFor(() => {
        expect(screen.getAllByRole('button', { name: /Weekly sync/ })).to.have.length(12);
      });
      expect(getSkeletons()).to.have.length(0);
      expect(getEvents.mock.calls).to.have.length(1);
      const [start, end] = getEvents.mock.calls[0];
      expect(isSameDay(start, DEFAULT_TESTING_VISIBLE_DATE)).to.equal(true);
      expect(isSameDay(end, addDays(DEFAULT_TESTING_VISIBLE_DATE, 179))).to.equal(true);
    });

    it('should render an event beyond the first window without navigating', async () => {
      // 20 days after the default visible date, outside the first 12-day window
      const farEvent = EventBuilder.new()
        .title('Far away')
        .singleDay('2025-07-23T10:00:00Z')
        .build();
      const getEvents = vi.fn(async () => [farEvent]);

      renderWithDataSource(getEvents, hideEmptyDays);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Far away/ })).not.to.equal(null);
      });
      expect(getEvents.mock.calls).to.have.length(1);
      expect(screen.queryByRole('status')).to.equal(null);
    });

    it('should only fetch the days past the cached horizon when navigating forward', async () => {
      const getEvents = vi.fn(async (_start: Date, _end: Date) => []);

      function Test() {
        const [visibleDate, setVisibleDate] = React.useState(DEFAULT_TESTING_VISIBLE_DATE);
        return (
          <React.Fragment>
            <StandaloneAgendaViewPremium
              features={{ recurringEvents: recurringEventsFeature }}
              dataSource={{ getEvents, persistEvents: async () => ({ success: true }) }}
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
        expect(screen.getByRole('status')).to.have.text('No upcoming events');
      });
      expect(getEvents.mock.calls).to.have.length(1);

      await user.click(screen.getByRole('button', { name: 'Next' }));

      await waitFor(() => {
        expect(getEvents.mock.calls).to.have.length(2);
      });
      const [nextStart, nextEnd] = getEvents.mock.calls[1];
      expect(isSameDay(nextStart, addDays(DEFAULT_TESTING_VISIBLE_DATE, 180))).to.equal(true);
      expect(isSameDay(nextEnd, addDays(DEFAULT_TESTING_VISIBLE_DATE, 191))).to.equal(true);

      await waitFor(() => {
        expect(screen.getByRole('status')).to.have.text('No upcoming events');
      });
      expect(getSkeletons()).to.have.length(0);
    });
  });

  it('should render an empty agenda while loading when no day is visible', async () => {
    // Saturday 5 and Sunday 6, both hidden.
    renderWithDataSource(pendingGetEvents, {
      defaultVisibleDate: new Date('2025-07-05T00:00:00Z'),
      viewConfig: { agenda: { dayCount: 2 } },
      defaultPreferences: { showWeekends: false },
    });

    await waitFor(() => {
      expect(document.querySelector(`.${eventCalendarClasses.agendaView}`)).not.to.equal(null);
    });
    expect(getRows()).to.have.length(0);
    // A cell keeps a tab stop, without the empty state, as the events are not known yet.
    expect(within(screen.getByRole('grid')).getByRole('gridcell')).to.have.attribute(
      'tabindex',
      '0',
    );
    expect(document.querySelector(`.${eventCalendarClasses.agendaViewEmptyState}`)).to.equal(null);
  });

  it('should keep focus in the agenda when Page Down displays a month whose events are loading', async () => {
    const monthEvents = [
      EventBuilder.new()
        .id('july')
        .title('July talk')
        .singleDay('2025-07-03T09:00:00Z', 60)
        .build(),
      EventBuilder.new()
        .id('august')
        .title('August talk')
        .singleDay('2025-08-05T09:00:00Z', 60)
        .build(),
    ];
    const getEvents = (start: Date, end: Date) =>
      new Promise<SchedulerEvent[]>((resolve) => {
        setTimeout(() =>
          resolve(
            monthEvents.filter(
              (event) =>
                new Date(event.start as string) >= start && new Date(event.start as string) < end,
            ),
          ),
        );
      });
    const { user } = renderWithDataSource(getEvents, {
      defaultVisibleDate: new Date('2025-07-01T00:00:00Z'),
      viewConfig: { agenda: { dayCount: 'month' } },
      defaultPreferences: { showEmptyDaysInAgenda: false },
    });

    const julyDay = await screen.findByRole('gridcell', {
      name: /^Thursday, July 3, has 1 event$/,
    });
    act(() => julyDay.focus());
    await user.keyboard('{PageDown}');

    await waitFor(() => {
      expect(
        screen.getByRole('gridcell', { name: /^Tuesday, August 5, has 1 event$/ }),
      ).toHaveFocus();
    });
  });
});
