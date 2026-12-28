import { act, screen, waitFor, within } from '@mui/internal-test-utils';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
} from 'test/utils/scheduler';
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { eventCalendarClasses } from '@mui/x-scheduler/event-calendar';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { vi, describe, it, expect } from 'vitest';
import { dataSourceFeature } from '@mui/x-scheduler-premium/data-source';

// Renders the component rather than constructing the store, to cover the
// `useExtractEventCalendarPremiumParameters` wiring.
describe('<EventCalendarPremium /> - Data Source', () => {
  const { renderSettled } = createSchedulerRenderer();

  it('should fetch the events through the data source on mount', async () => {
    const event = EventBuilder.new().title('Fetched Event').build();
    const dataSource = {
      getEvents: vi.fn(async () => ({ events: [event] })),
      capabilities: {
        editing: {
          persist: async () => {},
        },
      },
    };

    await renderSettled(
      <EventCalendarPremium
        features={{ dataSource: dataSourceFeature }}
        dataSource={dataSource}
        defaultView="day"
        defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
      />,
    );

    await waitFor(() => expect(dataSource.getEvents.mock.calls.length).to.equal(1));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Fetched Event/i })).not.to.equal(null),
    );
  });

  it('should render the skeleton while events are loading and remove it once they resolve', async () => {
    const event = EventBuilder.new().title('Fetched Event').build();
    let resolveFetch: (value: { events: SchedulerEvent[] }) => void = () => {};
    const dataSource = {
      getEvents: () =>
        new Promise<{ events: SchedulerEvent[] }>((resolve) => {
          resolveFetch = resolve;
        }),
      capabilities: {
        editing: {
          persist: async () => {},
        },
      },
    };

    await renderSettled(
      <EventCalendarPremium
        features={{ dataSource: dataSourceFeature }}
        dataSource={dataSource}
        defaultView="day"
        defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
      />,
    );

    await waitFor(() => {
      expect(
        document.querySelectorAll(`.${eventCalendarClasses.eventSkeleton}`).length,
      ).to.be.greaterThan(0);
    });
    expect(screen.queryByRole('button', { name: /Fetched Event/i })).to.equal(null);

    resolveFetch({ events: [event] });

    await waitFor(() => {
      expect(document.querySelectorAll(`.${eventCalendarClasses.eventSkeleton}`).length).to.equal(
        0,
      );
    });
    expect(screen.getByRole('button', { name: /Fetched Event/i })).not.to.equal(null);
  });

  it('should render the agenda empty state next to the error when the fetch fails while hiding empty days', async () => {
    const dataSource = {
      getEvents: async () => {
        throw new Error('Network down');
      },
      capabilities: {
        editing: {
          persist: async () => {},
        },
      },
    };

    await expect(async () => {
      await renderSettled(
        <EventCalendarPremium
          features={{ dataSource: dataSourceFeature }}
          dataSource={dataSource}
          defaultView="agenda"
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          defaultPreferences={{ showEmptyDaysInAgenda: false }}
        />,
      );
      await waitFor(() => {
        expect(screen.getByText('The events could not be loaded.')).not.to.equal(null);
      });
    }).toErrorDev([
      'MUI X Scheduler: The user was shown the `loadingError` error, caused by: Error: Network down',
    ]);
    // The calendar has another status region, for its announcements.
    const content = within(screen.getByRole('region', { name: 'Calendar content' }));
    expect(content.getByRole('status')).to.have.text('No upcoming events');
  });

  it('should render the data source error from the localeText', async () => {
    const dataSource = {
      getEvents: async () => {
        throw new Error('Network down');
      },
      capabilities: {
        editing: {
          persist: async () => {},
        },
      },
    };

    await expect(async () => {
      await renderSettled(
        <EventCalendarPremium
          features={{ dataSource: dataSourceFeature }}
          dataSource={dataSource}
          defaultView="day"
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          localeText={{ loadingError: 'Algo salió mal.' }}
        />,
      );
      await waitFor(() => {
        expect(screen.getByText('Algo salió mal.')).not.to.equal(null);
      });
    }).toErrorDev([
      'MUI X Scheduler: The user was shown the `loadingError` error, caused by: Error: Network down',
    ]);
  });

  it('should not forward the dataSource prop to the root element', async () => {
    const dataSource = {
      getEvents: async () => ({ events: [] }),
      capabilities: {
        editing: {
          persist: async () => {},
        },
      },
    };

    await renderSettled(
      <EventCalendarPremium
        features={{ dataSource: dataSourceFeature }}
        dataSource={dataSource}
        defaultView="day"
        defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
      />,
    );

    // React lowercases unknown props it forwards to the DOM.
    expect(document.querySelectorAll('[datasource]').length).to.equal(0);
  });

  it('should keep what the user typed when the event of the open dialog gets its server id', async () => {
    const series = EventBuilder.new()
      .id('series')
      .title('Standup')
      .singleDay(DEFAULT_TESTING_VISIBLE_DATE_STR)
      .recurrent('DAILY')
      .build();
    const saves: { changes: any; resolve: (result?: any) => void }[] = [];
    const dataSource = {
      getEvents: async () => ({ events: [series] }),
      capabilities: {
        editing: {
          persist: ({ changes }: any) =>
            new Promise<any>((resolve) => {
              saves.push({ changes, resolve });
            }),
        },
      },
    };
    const { user } = await renderSettled(
      <EventCalendarPremium
        features={{ dataSource: dataSourceFeature, recurringEvents: recurringEventsFeature }}
        dataSource={dataSource}
        defaultView="day"
        defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
      />,
    );

    // Editing one occurrence creates an event, with a temporary id.
    await user.click(await screen.findByRole('button', { name: /Standup/ }));
    await user.type(await screen.findByLabelText(/event title/i), ' one');
    await user.click(screen.getByRole('button', { name: /save/i }));
    await user.click(await screen.findByRole('radio', { name: /only this event/i }));
    await user.click(screen.getByRole('button', { name: /confirm/i }));
    await waitFor(() => expect(saves).to.have.length(1));
    await screen.findByRole('button', { name: 'Saving' });
    // Closed before the server answers, so the event is on screen with its temporary id.
    await user.keyboard('{Escape}');

    await user.click(await screen.findByRole('button', { name: /Standup one/ }));
    await user.type(await screen.findByLabelText(/event title/i), ' two');
    await act(async () => {
      saves[0].resolve({
        action: 'accept',
        events: { created: [{ ...saves[0].changes.events.created[0], id: 'server-1' }] },
      });
    });
    expect(screen.getByLabelText(/event title/i)).to.have.value('Standup one two');

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saves).to.have.length(2));
    expect(saves[1].changes.events.updated[0].model).to.include({
      id: 'server-1',
      title: 'Standup one two',
    });
  });
});
