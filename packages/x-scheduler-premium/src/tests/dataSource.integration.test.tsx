import * as React from 'react';
import * as ReactDOMServer from 'react-dom/server';
import { act, fireEvent, screen, waitFor, within } from '@mui/internal-test-utils';
import {
  addDays,
  createDate,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  EventBuilder,
  ResourceBuilder,
} from 'test/utils/scheduler';
import { applyInternalDragOrResizeOccurrencePlaceholder } from '@mui/x-scheduler-internals/internals';
import { EventCalendarPremium } from '@mui/x-scheduler-premium/event-calendar-premium';
import {
  EventTimelinePremium,
  eventTimelinePremiumClasses,
} from '@mui/x-scheduler-premium/event-timeline-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { StandaloneDayViewPremium } from '@mui/x-scheduler-premium/day-view-premium';
import { StandaloneWeekViewPremium } from '@mui/x-scheduler-premium/week-view-premium';
import { StandaloneMonthViewPremium } from '@mui/x-scheduler-premium/month-view-premium';
import { StandaloneCompactDayViewPremium } from '@mui/x-scheduler-premium/compact-day-view-premium';
import { StandaloneAgendaViewPremium } from '@mui/x-scheduler-premium/agenda-view-premium';
import { createCachedDataSource, dataSourceFeature } from '@mui/x-scheduler-premium/data-source';
import type { SchedulerDataSource } from '@mui/x-scheduler-premium/models';
import type { SchedulerEvent } from '@mui/x-scheduler/models';
import { eventCalendarClasses } from '@mui/x-scheduler/event-calendar';
import {
  EventDialogResourceAndColorSection,
  useEventDialogFormField,
} from '@mui/x-scheduler/event-dialog';
import { describe, expect, it, vi } from 'vitest';

const resource = ResourceBuilder.new().id('r1').title('Room').build();
const otherResource = ResourceBuilder.new().id('r2').title('Studio').build();
const event = EventBuilder.new()
  .id('meeting')
  .title('Meeting')
  .singleDay('2025-07-03T09:00:00Z')
  .resource(resource)
  .build();

const getSkeletons = () =>
  document.querySelectorAll(
    `.${eventCalendarClasses.eventSkeleton}, .${eventTimelinePremiumClasses.eventSkeleton}`,
  );

const getAnnouncements = () =>
  screen.getAllByRole('status', { hidden: true }).map((region) => region.textContent);

function createServer(initialEvents: SchedulerEvent[]) {
  const listeners = new Set<() => void>();
  const server = {
    events: initialEvents,
    change(events: SchedulerEvent[]) {
      server.events = events;
      listeners.forEach((listener) => listener());
    },
    source: {
      getEvents: vi.fn(async () => ({ events: server.events })),
      capabilities: {
        editing: {
          persist: vi.fn(async ({ changes: { events } }: any) => {
            server.events = server.events
              .filter(({ id }) => !events.deleted.some((deleted: any) => deleted.id === id))
              .map(
                (current) =>
                  events.updated.find(({ model }: any) => model.id === current.id)?.model ??
                  current,
              );
          }),
        },
      },
      subscribe: (_type: 'change', listener: () => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    } satisfies SchedulerDataSource<SchedulerEvent>,
    listeners,
  };
  return server;
}

const props = {
  features: { dataSource: dataSourceFeature },
  resources: [resource],
  defaultVisibleDate: DEFAULT_TESTING_VISIBLE_DATE,
};

describe('Data source integration', () => {
  const { render, renderSettled } = createSchedulerRenderer();

  [
    {
      name: 'EventCalendarPremium',
      renderComponent: (dataSource: SchedulerDataSource<SchedulerEvent>) => (
        <EventCalendarPremium {...props} dataSource={dataSource} defaultView="week" />
      ),
    },
    {
      name: 'EventTimelinePremium',
      renderComponent: (dataSource: SchedulerDataSource<SchedulerEvent>) => (
        <EventTimelinePremium {...props} dataSource={dataSource} defaultPreset="dayAndMonth" />
      ),
    },
  ].forEach(({ name, renderComponent }) => {
    describe(`${name}`, () => {
      const createLoadedSource = () => {
        const server = createServer([event]);
        return {
          server,
          dataSource: createCachedDataSource(server.source, {
            initialData: {
              events: [event],
              range: {
                start: addDays(DEFAULT_TESTING_VISIBLE_DATE, -400),
                end: addDays(DEFAULT_TESTING_VISIBLE_DATE, 400),
              },
            },
          }),
        };
      };

      it('should render the initial data on the server, without skeletons nor subscription', () => {
        const { dataSource, server } = createLoadedSource();
        const container = document.createElement('div');
        container.innerHTML = ReactDOMServer.renderToString(renderComponent(dataSource));
        expect(container.innerHTML).not.to.include('eventSkeleton');
        // The timeline measures its size to know which rows to render.
        const isRenderedOnServer = name === 'EventCalendarPremium';
        expect(container.textContent!.includes('Meeting')).to.equal(isRenderedOnServer);
        expect(server.source.getEvents.mock.calls).to.have.length(0);
        expect(server.listeners.size).to.equal(0);
      });

      it('should hydrate the initial data without mismatch nor skeletons, and load it again', async () => {
        const { dataSource, server } = createLoadedSource();
        const container = document.createElement('div');
        document.body.appendChild(container);
        container.innerHTML = ReactDOMServer.renderToString(renderComponent(dataSource));
        // The page can be displayed long after the server rendered it.
        server.events = [{ ...event, title: 'Moved outside' }];
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
          const { unmount } = await renderSettled(renderComponent(dataSource), {
            container,
            hydrate: true,
          } as any);
          expect(getSkeletons()).to.have.length(0);
          await waitFor(() => expect(container.textContent).to.include('Moved outside'));
          expect(server.source.getEvents.mock.calls).to.have.length(1);
          expect(consoleError.mock.calls.map(([message]) => String(message))).to.deep.equal([]);
          unmount();
        } finally {
          consoleError.mockRestore();
          container.remove();
        }
      });

      it('should load once and listen once in StrictMode, and stop on unmount', async () => {
        const server = createServer([event]);
        const { unmount } = await renderSettled(
          <React.StrictMode>{renderComponent(server.source)}</React.StrictMode>,
        );
        await screen.findAllByText('Meeting');
        expect(server.source.getEvents.mock.calls).to.have.length(1);
        expect(server.listeners.size).to.equal(1);
        unmount();
        expect(server.listeners.size).to.equal(0);
      });
    });
  });

  it('should show in both components a change saved by one of them, with a single request', async () => {
    const server = createServer([event]);
    const dataSource = createCachedDataSource(server.source);
    const { user } = await renderSettled(
      <React.Fragment>
        <div data-testid="calendar">
          <EventCalendarPremium {...props} dataSource={dataSource} defaultView="day" />
        </div>
        <div data-testid="timeline">
          <EventTimelinePremium {...props} dataSource={dataSource} defaultPreset="dayAndMonth" />
        </div>
      </React.Fragment>,
    );
    const calendar = screen.getByTestId('calendar');
    const timeline = screen.getByTestId('timeline');
    await waitFor(() => {
      expect(calendar.textContent).to.include('Meeting');
      expect(timeline.textContent).to.include('Meeting');
    });
    const requestCount = server.source.getEvents.mock.calls.length;

    await user.click(
      calendar.querySelector<HTMLElement>('[role="button"][aria-label^="Meeting"]')!,
    );
    await user.type(await screen.findByLabelText(/event title/i), ' moved');
    await user.click(screen.getByRole('button', { name: /save/i }));

    await waitFor(() => {
      expect(calendar.textContent).to.include('Meeting moved');
      expect(timeline.textContent).to.include('Meeting moved');
    });
    expect(server.source.capabilities.editing.persist.mock.calls).to.have.length(1);
    expect(server.source.getEvents.mock.calls).to.have.length(requestCount);
  });

  (['week', 'month', 'agenda'] as const).forEach((view) => {
    it(`should mark an event as pending while it is saving in the ${view} view`, async () => {
      const server = createServer([event]);
      let resolvePersist: () => void = () => {};
      server.source.capabilities.editing.persist.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            resolvePersist = resolve;
          }),
      );
      const { user } = await renderSettled(
        <EventCalendarPremium {...props} dataSource={server.source} defaultView={view} />,
      );
      await user.click(await screen.findByRole('button', { name: /^Meeting/ }));
      await user.type(await screen.findByLabelText(/event title/i), ' edited');
      await user.click(screen.getByRole('button', { name: /save/i }));
      // The dialog waits for the save, which goes on without it.
      await user.keyboard('{Escape}');
      const edited = await screen.findByRole('button', { name: /^Meeting edited/ });
      expect(edited).to.have.attribute('data-pending');
      await act(async () => resolvePersist());
      expect(edited).not.to.have.attribute('data-pending');
    });
  });

  describe('a load that fails', () => {
    [
      {
        name: 'EventCalendarPremium',
        renderComponent: (dataSource: SchedulerDataSource<SchedulerEvent>) => (
          <EventCalendarPremium {...props} dataSource={dataSource} defaultView="day" />
        ),
      },
      {
        name: 'EventTimelinePremium',
        renderComponent: (dataSource: SchedulerDataSource<SchedulerEvent>) => (
          <EventTimelinePremium {...props} dataSource={dataSource} defaultPreset="dayAndMonth" />
        ),
      },
    ].forEach(({ name, renderComponent }) => {
      it(`should load the events of the ${name} again from the error`, async () => {
        const server = createServer([event]);
        server.source.getEvents.mockRejectedValueOnce(new Error('Network down'));
        let user!: Awaited<ReturnType<typeof renderSettled>>['user'];
        await expect(async () => {
          ({ user } = await renderSettled(renderComponent(server.source)));
          await screen.findByText('The events could not be loaded.');
        }).toErrorDev([
          'MUI X Scheduler: The user was shown the `loadingError` error, caused by: Error: Network down',
        ]);
        const alert = within(screen.getByRole('alert'));
        // Without its message, the range would look free.
        expect(alert.queryByRole('button', { name: /close/i })).to.equal(null);

        act(() => alert.getByRole('button', { name: 'Try again' }).focus());
        await user.keyboard('{Enter}');
        expect(document.activeElement).not.to.equal(document.body);
        await screen.findAllByText('Meeting');
        expect(screen.queryByRole('alert')).to.equal(null);
        expect(server.source.getEvents.mock.calls).to.have.length(2);
      });
    });
  });

  it('should tell screen readers that an event is saving', async () => {
    const server = createServer([event]);
    let resolvePersist: () => void = () => {};
    server.source.capabilities.editing.persist.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolvePersist = resolve;
        }),
    );
    const { user } = await renderSettled(
      <EventCalendarPremium {...props} dataSource={server.source} defaultView="day" />,
    );
    const isAnnounced = () => getAnnouncements().includes('Saving');
    await user.click(await screen.findByRole('button', { name: /^Meeting/ }));
    await user.type(await screen.findByLabelText(/event title/i), ' edited');
    const savedAt = performance.now();
    await user.click(screen.getByRole('button', { name: /save/i }));
    await user.keyboard('{Escape}');

    const saving = await screen.findByRole('button', { name: /^Meeting edited.*, Saving$/ });
    await waitFor(() => expect(isAnnounced()).to.equal(true), { timeout: 2000 });
    // Only the saves that take long are announced.
    expect(performance.now() - savedAt).to.be.greaterThan(900);

    await act(async () => resolvePersist());
    expect(isAnnounced()).to.equal(false);
    expect(getAnnouncements()).to.include('Saved');
    expect(saving.getAttribute('aria-label')).not.to.include('Saving');
  });

  it('should not tell screen readers that a rejected event is saved', async () => {
    const server = createServer([event]);
    let settlePersist: (result: any) => void = () => {};
    server.source.capabilities.editing.persist.mockImplementation(
      () =>
        new Promise<any>((resolve) => {
          settlePersist = resolve;
        }),
    );
    const { user } = await renderSettled(
      <EventCalendarPremium {...props} dataSource={server.source} defaultView="day" />,
    );
    await user.click(await screen.findByRole('button', { name: /^Meeting/ }));
    await user.type(await screen.findByLabelText(/event title/i), ' edited');
    await user.click(screen.getByRole('button', { name: /save/i }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(getAnnouncements()).to.include('Saving'), { timeout: 2000 });
    await act(async () => settlePersist({ action: 'discard' }));
    expect(getAnnouncements()).not.to.include('Saving');
    expect(getAnnouncements()).not.to.include('Saved');
  });

  it('should tell screen readers that a deletion is saved, after another change was not', async () => {
    const server = createServer([event]);
    const settles: ((result?: any) => void)[] = [];
    server.source.capabilities.editing.persist.mockImplementation(
      () =>
        new Promise<any>((resolve) => {
          settles.push(resolve);
        }),
    );
    const { user } = await renderSettled(
      <EventCalendarPremium {...props} dataSource={server.source} defaultView="day" />,
    );
    const deleteEvent = async () => {
      await user.click(await screen.findByRole('button', { name: /^Meeting/ }));
      await user.click(await screen.findByRole('button', { name: 'Delete event' }));
      const confirmation = await screen.findByRole('dialog', { name: /delete this event/i });
      await user.click(within(confirmation).getByRole('button', { name: /delete/i }));
    };
    await deleteEvent();
    await act(async () => settles[0]({ action: 'discard' }));
    await deleteEvent();
    await waitFor(() => expect(getAnnouncements()).to.include('Saving'), { timeout: 2000 });
    await act(async () => settles[1]());
    expect(getAnnouncements()).to.include('Saved');
  });

  it('should tell screen readers that the events are loading, when it takes long', async () => {
    const server = createServer([event]);
    let resolveEvents: () => void = () => {};
    server.source.getEvents.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveEvents = () => resolve({ events: server.events });
        }),
    );
    await render(<EventCalendarPremium {...props} dataSource={server.source} defaultView="day" />);
    expect(getAnnouncements()).not.to.include('Loading events');
    await waitFor(() => expect(getAnnouncements()).to.include('Loading events'), {
      timeout: 2000,
    });
    await act(async () => resolveEvents());
    expect(getAnnouncements()).not.to.include('Loading events');
  });

  it('should save a deletion that failed again, or close its error', async () => {
    const server = createServer([event]);
    const { persist } = server.source.capabilities.editing;
    const { user } = await renderSettled(
      <EventCalendarPremium {...props} dataSource={server.source} defaultView="day" />,
    );
    const failDeletion = async () => {
      persist.mockRejectedValueOnce(new Error('Network down'));
      await user.click(await screen.findByRole('button', { name: /^Meeting/ }));
      await expect(async () => {
        await user.click(await screen.findByRole('button', { name: 'Delete event' }));
        const confirmation = await screen.findByRole('dialog', {
          name: /delete this event/i,
        });
        await user.click(within(confirmation).getByRole('button', { name: /delete/i }));
        await screen.findByText('The change could not be saved.');
      }).toErrorDev([
        'MUI X Scheduler: The user was shown the `savingError` error, caused by: Error: Network down',
      ]);
      // Hidden from screen readers until the dialog is gone.
      return within(await screen.findByRole('alert'));
    };
    await user.click((await failDeletion()).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('alert')).to.equal(null);
    expect(document.activeElement).toHaveAccessibleName('Errors');
    expect(persist.mock.calls).to.have.length(1);

    await user.click((await failDeletion()).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Meeting/ })).to.equal(null));
    expect(screen.queryByRole('alert')).to.equal(null);
    expect(persist.mock.calls).to.have.length(3);
  });

  describe('an event another user deletes', () => {
    it('should close the dialog opened on it', async () => {
      const server = createServer([event]);
      const { user } = await render(
        <EventCalendarPremium {...props} dataSource={server.source} defaultView="day" />,
      );
      await user.click(await screen.findByRole('button', { name: /^Meeting/ }));
      await user.type(await screen.findByLabelText(/event title/i), ' edited');
      // React suspends when it unmounts a focused input that was edited.
      act(() => screen.getByLabelText(/event title/i).blur());
      await act(async () => server.change([]));
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      expect(server.source.capabilities.editing.persist.mock.calls).to.have.length(0);
    });

    it('should show an error when dropping it', () => {
      const store = {
        state: {
          processedEventLookup: new Map(),
          eventCreationIds: new Map(),
          displayTimezone: 'UTC',
        },
        setOccurrencePlaceholder: vi.fn(),
        pushUserFacingError: vi.fn(),
        updateEvent: vi.fn(),
      } as any;
      applyInternalDragOrResizeOccurrencePlaceholder(store, {
        type: 'internal-drag',
        eventId: 'meeting',
        occurrenceKey: 'meeting',
        start: createDate('2025-07-04T09:00:00Z').getTime(),
        end: createDate('2025-07-04T10:00:00Z').getTime(),
        resourceId: 'r1',
        originalOccurrence: { id: 'meeting', key: 'meeting' },
      } as any);
      expect(store.updateEvent.mock.calls).to.have.length(0);
      expect(store.pushUserFacingError.mock.calls[0][0].code).to.equal('eventNotLoadedError');
    });
  });

  [
    { name: 'StandaloneDayViewPremium', Component: StandaloneDayViewPremium },
    { name: 'StandaloneWeekViewPremium', Component: StandaloneWeekViewPremium },
    { name: 'StandaloneMonthViewPremium', Component: StandaloneMonthViewPremium },
    { name: 'StandaloneAgendaViewPremium', Component: StandaloneAgendaViewPremium },
  ].forEach(({ name, Component }) => {
    it(`should show the error of a load and try again in ${name}`, async () => {
      const server = createServer([event]);
      server.source.getEvents.mockRejectedValueOnce(new Error('offline'));
      let user: any;
      await expect(async () => {
        ({ user } = await renderSettled(<Component {...props} dataSource={server.source} />));
        await screen.findByRole('alert');
      }).toErrorDev('The user was shown the `loadingError` error');
      await user.click(screen.getByRole('button', { name: 'Try again' }));
      await screen.findByRole('button', { name: /Meeting/ });
      expect(screen.queryByRole('alert')).to.equal(null);
      expect(document.activeElement).toHaveAccessibleName('Errors');
    });
  });

  describe('saving from the event dialog', () => {
    const createDeferred = () => {
      let settle: (result?: any) => void = () => {};
      let fail: (error: Error) => void = () => {};
      const promise = new Promise<any>((resolve, reject) => {
        settle = resolve;
        fail = reject;
      });
      return { promise, settle, fail };
    };
    // Holds the answer to the creation of an event, which gives it the id of the server.
    const holdCreation = (server: ReturnType<typeof createServer>) => {
      const creation = createDeferred();
      const { persist } = server.source.capabilities.editing;
      persist.mockImplementationOnce(() => creation.promise);
      return async () => {
        const created = persist.mock.calls[0][0].changes.events.created.map(
          (model: SchedulerEvent) => ({ ...model, id: 'server-1' }),
        );
        server.events = [...server.events, ...created];
        await act(async () => creation.settle({ action: 'accept', events: { created } }));
      };
    };
    const openDialog = async (
      persist: (changes: any) => Promise<any>,
      {
        edited = event,
        renderComponent = (dataSource: SchedulerDataSource<SchedulerEvent>) => (
          <EventCalendarPremium
            {...props}
            resources={[resource, otherResource]}
            features={{ dataSource: dataSourceFeature, recurringEvents: recurringEventsFeature }}
            dataSource={dataSource}
            defaultView="week"
          />
        ),
        openEditor,
        isCopy = false,
      }: {
        edited?: SchedulerEvent;
        renderComponent?: (dataSource: SchedulerDataSource<SchedulerEvent>) => React.ReactElement;
        openEditor?: (user: any) => Promise<void>;
        /**
         * Opens the dialog of a copy of the event, which then gets its id from the server.
         */
        isCopy?: boolean;
      } = {},
    ) => {
      const server = createServer([edited]);
      server.source.capabilities.editing.persist.mockImplementation(persist);
      const answerCreation = isCopy ? holdCreation(server) : null;
      const { user } = await renderSettled(renderComponent(server.source));
      if (isCopy) {
        fireEvent.contextMenu((await screen.findAllByRole('button', { name: /^Meeting/ }))[0]);
        await user.click(await screen.findByRole('menuitem', { name: 'Duplicate' }));
      }
      await user.click(
        (await screen.findAllByRole('button', { name: isCopy ? /, Saving$/ : /^Meeting/ }))[0],
      );
      await openEditor?.(user);
      const dialog = await screen.findByRole('dialog');
      await answerCreation?.();
      const title = within(dialog).getByLabelText(/event title/i);
      await user.clear(title);
      await user.type(title, 'Review');
      return { user, dialog, title, server };
    };

    it('should close the dialog once the change is accepted', async () => {
      const save = createDeferred();
      const { user, dialog, title } = await openDialog(() => save.promise);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      const button = within(dialog).getByRole('button', { name: 'Saving' });
      expect(button).to.have.attribute('aria-disabled', 'true');
      expect(document.activeElement).to.equal(button);
      // The dialog closes with what was sent.
      expect(title).to.have.attribute('readonly');
      await user.type(title, ' later');
      expect(title).to.have.value('Review');
      await act(async () => save.settle());
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      expect(screen.getByRole('button', { name: /^Review/ })).not.to.equal(null);
    });

    it('should close the dialog without saving when nothing changed', async () => {
      const { user, dialog, title, server } = await openDialog(async () => {});
      await user.clear(title);
      await user.type(title, event.title);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      expect(server.source.capabilities.editing.persist.mock.calls).to.have.length(0);
    });

    it('should keep the dialog open with the reason and the draft when the change is rejected', async () => {
      const { user, dialog, title, server } = await openDialog(async () => ({
        action: 'reject',
        errors: { message: 'The room is taken.', fields: { start: 'Pick another time.' } },
      }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect((await within(dialog).findByRole('alert')).textContent).to.equal('The room is taken.');
      expect(within(dialog).getByText('Pick another time.')).not.to.equal(null);
      expect(document.activeElement).to.equal(within(dialog).getByLabelText(/start time/i));
      expect(title).to.have.value('Review');
      expect(screen.getAllByRole('alert')).to.have.length(1);

      server.source.capabilities.editing.persist.mockImplementation(async () => {});
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      expect(screen.getByRole('button', { name: /^Review/ })).not.to.equal(null);
    });

    it('should keep the draft of a rejected change on the Event Timeline, and save it later', async () => {
      const { user, dialog, server } = await openDialog(
        async () => ({ action: 'reject', errors: { fields: { start: 'Pick another time.' } } }),
        {
          renderComponent: (dataSource) => (
            <EventTimelinePremium {...props} dataSource={dataSource} defaultPreset="dayAndMonth" />
          ),
        },
      );
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByText('Pick another time.');
      expect(within(dialog).getByLabelText(/event title/i)).to.have.value('Review');

      server.source.capabilities.editing.persist.mockImplementation(async () => {});
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      expect(screen.getByRole('button', { name: /^Review/ })).not.to.equal(null);
    });

    it('should close the dialog without an error when the change is discarded', async () => {
      const { user, dialog } = await openDialog(async () => ({ action: 'discard' }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      expect(screen.queryByRole('alert')).to.equal(null);
      expect(screen.getByRole('button', { name: /^Meeting/ })).not.to.equal(null);
    });

    it('should show the generic error when the change is rejected without a reason', async () => {
      const { user, dialog } = await openDialog(async () => ({
        action: 'reject',
        errors: { fields: { title: '' } },
      }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect((await within(dialog).findByRole('alert')).textContent).to.equal(
        'Something went wrong. Try again.',
      );
    });

    it('should show the error of the start on the date of an all-day event', async () => {
      const { user, dialog } = await openDialog(
        async () => ({ action: 'reject', errors: { fields: { start: 'Pick another day.' } } }),
        { edited: { ...event, start: '2025-07-03', end: '2025-07-04', allDay: true } },
      );
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByText('Pick another day.');
      expect(document.activeElement).to.equal(within(dialog).getByLabelText(/start date/i));
    });

    it('should show the error of the end on its time', async () => {
      const { user, dialog } = await openDialog(async () => ({
        action: 'reject',
        errors: { fields: { end: 'It closes earlier.' } },
      }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByText('It closes earlier.');
      expect(document.activeElement).to.equal(within(dialog).getByLabelText(/end time/i));
    });

    it('should show the error of a resource that is not required', async () => {
      const { user, dialog } = await openDialog(async () => ({
        action: 'reject',
        errors: { fields: { resource: 'The room is closed.' } },
      }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(await within(dialog).findByText('The room is closed.')).not.to.equal(null);
    });

    it('should hide the reason of a taken room once the time changes', async () => {
      const { user, dialog } = await openDialog(async () => ({
        action: 'reject',
        errors: {
          message: 'The change was refused.',
          fields: { resource: 'The room is taken.', title: 'Pick another title.' },
        },
      }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByText('The room is taken.');
      fireEvent.change(within(dialog).getByLabelText(/start time/i), {
        target: { value: '08:30' },
      });
      expect(within(dialog).queryByText('The room is taken.')).to.equal(null);
      expect(within(dialog).queryByText('The change was refused.')).to.equal(null);
      // It does not depend on the time.
      expect(within(dialog).queryByText('Pick another title.')).not.to.equal(null);
    });

    it('should hide the message once any field changes', async () => {
      const { user, dialog, title } = await openDialog(async () => ({
        action: 'reject',
        errors: { message: 'The title is taken.' },
      }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByRole('alert');
      await user.type(title, ' 2');
      expect(within(dialog).queryByRole('alert')).to.equal(null);
    });

    it('should show the error of the description on its field', async () => {
      const { user, dialog } = await openDialog(async () => ({
        action: 'reject',
        errors: { fields: { description: 'Too long.' } },
      }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByText('Too long.');
      expect(within(dialog).getByLabelText(/description/i)).toHaveAccessibleDescription(
        'Too long.',
      );
    });

    [
      { name: 'its event', isCopy: false },
      { name: 'its event, which got its id from the server,', isCopy: true },
    ].forEach(({ name, isCopy }) => {
      it(`should show the reason outside of the dialog when ${name} is gone after a rejection`, async () => {
        const save = createDeferred();
        const { user, dialog, server } = await openDialog(() => save.promise, { isCopy });
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));
        server.source.getEvents.mockImplementation(async () => ({ events: [] }));
        save.settle({ action: 'reject', errors: { message: 'The event was deleted.' } });
        await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
        expect((await screen.findByRole('alert')).textContent).to.equal('The event was deleted.');
      });
    });

    it('should not show the reason outside of the dialog when its recurring event is deleted after a rejection', async () => {
      const { user, dialog, server } = await openDialog(
        async () => ({ action: 'reject', errors: { message: 'The room is taken.' } }),
        { edited: { ...event, rrule: 'FREQ=DAILY;COUNT=2' } },
      );
      const confirmAllEvents = async () => {
        await user.click(await screen.findByText(/all events/i));
        await user.click(screen.getByRole('button', { name: /confirm/i }));
        await waitFor(() => expect(screen.queryByText(/all events/i)).to.equal(null));
      };
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await confirmAllEvents();
      await within(dialog).findByRole('alert');

      server.source.capabilities.editing.persist.mockImplementation(async () => {});
      await user.click(within(dialog).getByRole('button', { name: 'Delete event' }));
      await confirmAllEvents();
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      expect(screen.queryByRole('button', { name: /^Meeting/ })).to.equal(null);
      expect(screen.queryByRole('alert')).to.equal(null);
    });

    it('should go back to the General tab to show the error of a field', async () => {
      const { user, dialog, title } = await openDialog(async () => ({
        action: 'reject',
        errors: { fields: { title: 'Pick another title.' } },
      }));
      await user.click(within(dialog).getByRole('tab', { name: /recurrence/i }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByText('Pick another title.');
      expect(within(dialog).getByRole('tab', { name: /general/i })).to.have.attribute(
        'aria-selected',
        'true',
      );
      expect(document.activeElement).to.equal(title);
    });

    it('should stay on the Recurrence tab when no field shows the error', async () => {
      const { user, dialog } = await openDialog(async () => ({
        action: 'reject',
        errors: { fields: { rrule: 'Pick another recurrence.' } },
      }));
      const tab = within(dialog).getByRole('tab', { name: /recurrence/i });
      await user.click(tab);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect((await within(dialog).findByRole('alert')).textContent).to.equal(
        'Pick another recurrence.',
      );
      expect(tab).to.have.attribute('aria-selected', 'true');
    });

    it('should show in the message the error of a custom field that does not render it', async () => {
      function GeneralTab() {
        const { value } = useEventDialogFormField('attendees');
        return <span>{String(value)}</span>;
      }
      const { user, dialog } = await openDialog(
        async () => ({ action: 'reject', errors: { fields: { attendees: 'Too many people.' } } }),
        {
          renderComponent: (dataSource) => (
            <EventCalendarPremium
              {...props}
              dataSource={dataSource}
              defaultView="week"
              slots={{ eventDialogGeneralTab: GeneralTab }}
            />
          ),
        },
      );
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect((await within(dialog).findByRole('alert')).textContent).to.equal('Too many people.');
    });

    it('should show in the message the error of a custom field when another text of the form contains it', async () => {
      function GeneralTab() {
        const { value } = useEventDialogFormField('attendees');
        return <span>{String(value)} (Too many people. is an error)</span>;
      }
      const { user, dialog } = await openDialog(
        async () => ({ action: 'reject', errors: { fields: { attendees: 'Too many people.' } } }),
        {
          renderComponent: (dataSource) => (
            <EventCalendarPremium
              {...props}
              dataSource={dataSource}
              defaultView="week"
              slots={{ eventDialogGeneralTab: GeneralTab }}
            />
          ),
        },
      );
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect((await within(dialog).findByRole('alert')).textContent).to.equal('Too many people.');
    });

    it('should show in the message the error of a custom field when a built-in field shows its own', async () => {
      function GeneralTab() {
        const { value } = useEventDialogFormField('attendees');
        return <span>{String(value)}</span>;
      }
      const { user, dialog } = await openDialog(
        async () => ({
          action: 'reject',
          errors: { fields: { title: 'Pick another title.', attendees: 'Too many people.' } },
        }),
        {
          renderComponent: (dataSource) => (
            <EventCalendarPremium
              {...props}
              dataSource={dataSource}
              defaultView="week"
              slots={{ eventDialogGeneralTab: GeneralTab }}
            />
          ),
        },
      );
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect((await within(dialog).findByRole('alert')).textContent).to.equal('Too many people.');
      expect(within(dialog).getByText('Pick another title.')).not.to.equal(null);
    });

    it('should show the error only in its field when it replaces a warning with the same text', async () => {
      function GeneralTab() {
        const { error } = useEventDialogFormField('resourceIds');
        return (
          <React.Fragment>
            <EventDialogResourceAndColorSection />
            {error === undefined && <p>The room is taken.</p>}
          </React.Fragment>
        );
      }
      const { user, dialog } = await openDialog(
        async () => ({ action: 'reject', errors: { fields: { resource: 'The room is taken.' } } }),
        {
          renderComponent: (dataSource) => (
            <EventCalendarPremium
              {...props}
              dataSource={dataSource}
              defaultView="week"
              slots={{ eventDialogGeneralTab: GeneralTab }}
            />
          ),
        },
      );
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() =>
        expect(within(dialog).getByLabelText(/resource/i)).toHaveAccessibleDescription(
          'The room is taken.',
        ),
      );
      expect(within(dialog).queryByRole('alert')).to.equal(null);
    });

    it('should close the dialog when the event became recurring', async () => {
      const { server } = await openDialog(async () => {});
      act(() => screen.getByLabelText(/event title/i).blur());
      await act(async () => server.change([{ ...event, rrule: 'FREQ=DAILY;COUNT=1' }]));
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      expect(server.source.capabilities.editing.persist.mock.calls).to.have.length(0);
    });

    it('should hide the previous reason while saving again', async () => {
      const { user, dialog, server } = await openDialog(async () => ({
        action: 'reject',
        errors: { message: 'The room is taken.' },
      }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByRole('alert');
      const save = createDeferred();
      server.source.capabilities.editing.persist.mockImplementation(() => save.promise);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(within(dialog).queryByRole('alert')).to.equal(null);
      await act(async () => save.settle());
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
    });

    it('should not open the dialog again when the saved event left the view and comes back', async () => {
      const { user, dialog, server } = await openDialog(async ({ changes: { events } }) => {
        const updated = events.updated.map(({ model }: any) => ({
          ...model,
          start: '2025-07-20T09:00:00Z',
          end: '2025-07-20T10:00:00Z',
        }));
        return { action: 'accept', events: { updated } };
      });
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      await act(async () => server.change([event]));
      await screen.findByRole('button', { name: /^Meeting/ });
      expect(screen.queryByRole('dialog')).to.equal(null);
    });

    it('should not open the dialog again when the saved event, which got its id from the server meanwhile, left the view and comes back', async () => {
      const server = createServer([event]);
      server.source.capabilities.editing.persist.mockImplementation((async ({
        changes: { events },
      }: any) => {
        const updated = events.updated.map(({ model }: any) => ({
          ...model,
          start: '2025-07-20T09:00:00Z',
          end: '2025-07-20T10:00:00Z',
        }));
        return { action: 'accept', events: { updated } };
      }) as any);
      const answerCreation = holdCreation(server);
      const { user } = await renderSettled(
        <EventCalendarPremium {...props} dataSource={server.source} defaultView="week" />,
      );
      fireEvent.contextMenu((await screen.findAllByRole('button', { name: /^Meeting/ }))[0]);
      await user.click(await screen.findByRole('menuitem', { name: 'Duplicate' }));
      await user.click((await screen.findAllByRole('button', { name: /, Saving$/ }))[0]);
      const dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByLabelText(/event title/i), ' copy');
      // The change waits for the creation, which gives the event its id.
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await answerCreation();
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));

      await act(async () => server.change([{ ...event, id: 'server-1', title: 'Meeting copy' }]));
      await screen.findByRole('button', { name: /^Meeting copy/, hidden: true });
      expect(screen.queryByRole('dialog')).to.equal(null);
    });

    it('should show in the message the errors of the fields that are not in the dialog', async () => {
      const { user, dialog } = await openDialog(async () => ({
        action: 'reject',
        errors: { fields: { projector: 'The projector is taken.' } },
      }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect((await within(dialog).findByRole('alert')).textContent).to.equal(
        'The projector is taken.',
      );
    });

    it('should keep the dialog open with the draft when the save fails', async () => {
      const save = createDeferred();
      const { user, dialog, title } = await openDialog(() => save.promise);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await expect(async () => {
        save.fail(new Error('Network down'));
        await within(dialog).findByRole('alert');
      }).toErrorDev(
        'MUI X Scheduler: The user was shown the `somethingWentWrongError` error, caused by: Error: Network down',
      );
      expect((await within(dialog).findByRole('alert')).textContent).to.equal(
        'Something went wrong. Try again.',
      );
      expect(title).to.have.value('Review');
      expect(document.activeElement).to.equal(within(dialog).getByRole('button', { name: 'Save' }));
    });

    it('should keep the draft of a new event when it is rejected', async () => {
      const server = createServer([]);
      server.source.capabilities.editing.persist.mockImplementation((async () => ({
        action: 'reject',
        errors: { message: 'The room is taken.' },
      })) as any);
      const { user } = await renderSettled(
        <EventCalendarPremium
          {...props}
          dataSource={server.source}
          defaultView="month"
          defaultPreferences={{ isSidePanelOpen: false }}
        />,
      );
      await waitFor(() => expect(getSkeletons()).to.have.length(0));
      await user.click(screen.getAllByRole('gridcell')[10]);
      const dialog = await screen.findByRole('dialog');
      await user.type(within(dialog).getByLabelText(/event title/i), 'Workshop');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await within(dialog).findByRole('alert');
      expect(within(dialog).getByLabelText(/event title/i)).to.have.value('Workshop');

      server.source.capabilities.editing.persist.mockImplementation((async ({
        changes: { events },
      }: any) => ({
        action: 'accept',
        events: { created: events.created },
      })) as any);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      const { calls } = server.source.capabilities.editing.persist.mock;
      expect(calls).to.have.length(2);
      expect(calls[1][0].changes.events.created).to.have.length(1);
      expect(screen.getAllByRole('button', { name: /^Workshop/ })).to.have.length(1);
    });

    [
      { name: 'recognizes the event by its temporary id', keepsId: false },
      { name: 'saves the event with its temporary id', keepsId: true },
      { name: 'saves a recurring event with its temporary id', keepsId: true, isRecurring: true },
    ].forEach(({ name, keepsId, isRecurring }) => {
      it(`should not create an event twice when the response is lost and the server ${name}`, async () => {
        const server = createServer([]);
        const saved = new Map<string, SchedulerEvent>();
        let isResponseLost = true;
        server.source.capabilities.editing.persist.mockImplementation((async ({
          changes: { events },
        }: any) => {
          events.created.forEach((created: SchedulerEvent) => {
            const temporaryId = String(created.id);
            const id = keepsId ? temporaryId : `server-${saved.size}`;
            saved.set(temporaryId, { ...created, id: saved.get(temporaryId)?.id ?? id });
          });
          events.updated.forEach(({ model }: any) => {
            saved.set(String(model.id), model);
          });
          server.events = [...saved.values()];
          if (isResponseLost) {
            isResponseLost = false;
            throw new Error('Network down');
          }
          return {
            action: 'accept',
            events: { created: events.created.map(({ id }: any) => saved.get(String(id))) },
          };
        }) as any);
        const { user } = await renderSettled(
          <EventCalendarPremium
            {...props}
            features={{
              dataSource: dataSourceFeature,
              ...(isRecurring && { recurringEvents: recurringEventsFeature }),
            }}
            dataSource={server.source}
            defaultView="month"
            defaultPreferences={{ isSidePanelOpen: false }}
          />,
        );
        await waitFor(() => expect(getSkeletons()).to.have.length(0));
        await user.click(screen.getAllByRole('gridcell')[10]);
        const dialog = await screen.findByRole('dialog');
        const title = within(dialog).getByLabelText(/event title/i);
        await user.type(title, 'Workshop');
        if (isRecurring) {
          await user.click(within(dialog).getByRole('tab', { name: /recurrence/i }));
          await user.click(within(dialog).getByRole('combobox', { name: /recurrence/i }));
          await user.click(await screen.findByRole('option', { name: /repeats annually/i }));
          await user.click(within(dialog).getByRole('tab', { name: /general/i }));
        }
        await expect(async () => {
          await user.click(within(dialog).getByRole('button', { name: 'Save' }));
          await within(dialog).findByRole('alert');
        }).toErrorDev('caused by: Error: Network down');
        await waitFor(() => expect(server.source.getEvents.mock.calls).to.have.length(2));

        await user.type(title, ' 2');
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
        expect([...saved.values()].map((entry) => entry.title)).to.deep.equal(['Workshop 2']);
        expect([...saved.values()].map((entry) => entry.rrule)).to.deep.equal([
          isRecurring ? 'FREQ=YEARLY' : undefined,
        ]);
        expect(screen.getAllByRole('button', { name: /^Workshop/ })).to.have.length(1);
      });
    });

    it('should keep the custom fields of the dialog when the server replaces the id of its event', async () => {
      function GeneralTab() {
        const { value } = useEventDialogFormField('category');
        return <span>{String(value)}</span>;
      }
      const { dialog } = await openDialog(async () => {}, {
        edited: { ...event, category: 'Sales' } as SchedulerEvent,
        isCopy: true,
        renderComponent: (dataSource) => (
          <EventCalendarPremium
            {...props}
            dataSource={dataSource}
            defaultView="week"
            slots={{ eventDialogGeneralTab: GeneralTab }}
          />
        ),
      });
      expect(screen.queryByRole('button', { name: /, Saving$/ })).to.equal(null);
      expect(within(dialog).getByText('Sales')).not.to.equal(null);
    });

    it('should close the dialog of a deleted event when it was opened from a context menu shown before the server replaced the id', async () => {
      const server = createServer([]);
      const answerCreation = holdCreation(server);
      const { user } = await renderSettled(
        <EventCalendarPremium
          {...props}
          dataSource={server.source}
          defaultView="month"
          defaultPreferences={{ isSidePanelOpen: false }}
        />,
      );
      await waitFor(() => expect(getSkeletons()).to.have.length(0));
      await user.click(screen.getAllByRole('gridcell')[10]);
      await user.type(await screen.findByLabelText(/event title/i), 'Workshop');
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.keyboard('{Escape}');
      fireEvent.contextMenu(await screen.findByRole('button', { name: /^Workshop.*, Saving$/ }));
      const edit = await screen.findByRole('menuitem', { name: 'Edit event' });
      await answerCreation();
      await user.click(edit);
      await screen.findByRole('dialog');

      await act(async () => server.change([]));
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
    });

    describe('a change of another user while the dialog is open', () => {
      const getUpdates = (server: ReturnType<typeof createServer>) =>
        server.source.capabilities.editing.persist.mock.calls.map(
          ([{ changes }]) => changes.events.updated[0].model,
        );

      [
        { property: 'description', value: 'Bring the keys' },
        { property: 'resource', value: 'r2' },
        { property: 'resource', value: undefined },
        { property: 'color', value: 'pink' },
        { property: 'start', value: '2025-07-03T09:30:00Z' },
      ].forEach(({ property, value }) => {
        it(`should keep it when it sets "${property}" to ${value} and the user edits another field`, async () => {
          const { user, dialog, server } = await openDialog(async () => {});
          await act(async () => server.change([{ ...event, [property]: value }]));
          await user.click(within(dialog).getByRole('button', { name: 'Save' }));
          await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
          const [update] = getUpdates(server);
          expect(update.title).to.equal('Review');
          expect(update[property]).to.equal(value);
        });
      });

      it('should keep an event another user makes all-day', async () => {
        const { user, dialog, server } = await openDialog(async () => {});
        const dates = { start: '2025-07-03', end: '2025-07-04', allDay: true };
        await act(async () => server.change([{ ...event, ...dates }]));
        expect(within(dialog).getByLabelText(/all day/i)).to.have.property('checked', true);
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
        expect(getUpdates(server)[0]).to.include({ title: 'Review', ...dates });
      });

      it('should show it in the fields the user did not edit', async () => {
        const { user, dialog, title, server } = await openDialog(async () => {});
        await act(async () =>
          server.change([
            {
              ...event,
              title: 'Standup',
              description: 'Bring the keys',
              start: '2025-07-03T09:30:00Z',
            },
          ]),
        );
        expect(title).to.have.value('Review');
        expect(within(dialog).getByLabelText(/description/i)).to.have.value('Bring the keys');
        expect(within(dialog).getByLabelText(/start time/i)).to.have.value('09:30');

        // Back to the title the dialog was opened with, which is not the saved one anymore.
        await user.clear(title);
        await user.type(title, 'Meeting');
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));
        await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
        expect(getUpdates(server)[0].title).to.equal('Meeting');
      });

      it('should keep the reason of a rejected change when the event is loaded again', async () => {
        const { user, dialog, title, server } = await openDialog(async () => {
          server.events = [{ ...event, description: 'Bring the keys' }];
          return { action: 'reject', errors: { message: 'Someone else changed it.' } };
        });
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));
        await waitFor(() =>
          expect(within(dialog).getByLabelText(/description/i)).to.have.value('Bring the keys'),
        );
        expect(within(dialog).getByRole('alert').textContent).to.equal('Someone else changed it.');
        expect(title).to.have.value('Review');
      });

      it('should hide the reason of a rejected change once a field changes, when the event is loaded again at another time', async () => {
        const { user, dialog, title, server } = await openDialog(async () => {
          server.events = [
            { ...event, start: '2025-07-03T09:30:00Z', end: '2025-07-03T10:30:00Z' },
          ];
          return { action: 'reject', errors: { message: 'Someone else changed it.' } };
        });
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));
        await waitFor(() =>
          expect(within(dialog).getByLabelText(/start time/i)).to.have.value('09:30'),
        );
        expect(within(dialog).getByRole('alert').textContent).to.equal('Someone else changed it.');
        await user.type(title, ' 2');
        expect(within(dialog).queryByRole('alert')).to.equal(null);
      });
    });

    it('should wait for the save of a recurring event once the scope is picked', async () => {
      const server = createServer([{ ...event, rrule: 'FREQ=DAILY;COUNT=2' }]);
      const persist = server.source.capabilities.editing.persist;
      persist.mockImplementationOnce((async () => ({
        action: 'reject',
        errors: { fields: { title: 'Pick another title.' } },
      })) as any);
      const { user } = await renderSettled(
        <EventCalendarPremium
          {...props}
          features={{ dataSource: dataSourceFeature, recurringEvents: recurringEventsFeature }}
          dataSource={server.source}
          defaultView="week"
        />,
      );
      await user.click((await screen.findAllByRole('button', { name: /^Meeting/ }))[0]);
      const title = await screen.findByLabelText(/event title/i);
      await user.clear(title);
      await user.type(title, 'Review');
      const saveAll = async () => {
        await user.click(screen.getByRole('button', { name: 'Save' }));
        await user.click(await screen.findByText(/all events/i));
        await user.click(screen.getByRole('button', { name: /confirm/i }));
        await waitFor(() => expect(screen.queryByText(/all events/i)).to.equal(null));
      };
      await saveAll();
      await screen.findByText('Pick another title.');
      expect(title).to.have.value('Review');

      await saveAll();
      await waitFor(() => expect(screen.queryByLabelText(/event title/i)).to.equal(null));
      expect(persist.mock.calls).to.have.length(2);
      expect(screen.getAllByRole('button', { name: /^Review/ })).to.have.length(2);
    });

    ['Only this event', 'This and following events'].forEach((scope) => {
      it(`should move focus to the event once a save with "${scope}" moves it out of the series`, async () => {
        const save = createDeferred();
        const server = createServer([{ ...event, rrule: 'FREQ=DAILY;COUNT=3' }]);
        server.source.capabilities.editing.persist.mockImplementation(() => save.promise);
        const { user } = await renderSettled(
          <EventCalendarPremium
            {...props}
            features={{ dataSource: dataSourceFeature, recurringEvents: recurringEventsFeature }}
            dataSource={server.source}
            defaultView="month"
          />,
        );
        await user.click((await screen.findAllByRole('button', { name: /^Meeting/ }))[0]);
        await user.type(await screen.findByLabelText(/event title/i), ' edited');
        await user.click(screen.getByRole('button', { name: 'Save' }));
        await user.click(await screen.findByRole('radio', { name: scope }));
        await user.click(screen.getByRole('button', { name: 'Confirm' }));
        await screen.findByRole('button', { name: 'Saving' });
        const [
          {
            changes: { events },
          },
        ] = server.source.capabilities.editing.persist.mock.calls[0];
        const created = events.created.map((item: any) => ({ ...item, id: 'server-1' }));
        // Not in `act`, which delays the render of React 18 until after the dialog closes.
        save.settle({ action: 'accept', events: { created } });
        await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
        await waitFor(() =>
          expect(document.activeElement).to.equal(
            screen.getAllByRole('button', { name: /^Meeting edited/ })[0],
          ),
        );
      });
    });

    [
      { name: 'the all-day switch', getControl: () => screen.getByLabelText(/all day/i) },
      {
        name: 'the recurrence tab',
        getControl: () => screen.getByRole('radio', { name: 'Never' }),
        rrule: 'FREQ=DAILY;INTERVAL=2',
      },
    ].forEach(({ name, getControl, rrule }) => {
      it(`should keep the focus on ${name} when saving from it with the keyboard`, async () => {
        const save = createDeferred();
        const { user, dialog } = await openDialog(() => save.promise, {
          edited: rrule ? { ...event, rrule } : event,
        });
        if (rrule) {
          await user.click(within(dialog).getByRole('tab', { name: /recurrence/i }));
        }
        const control = getControl();
        await act(async () => control.focus());
        fireEvent.submit(control.closest('form')!);
        if (rrule) {
          await user.click(await screen.findByText(/all events/i));
          await user.click(screen.getByRole('button', { name: /confirm/i }));
          await act(async () => control.focus());
        }
        await screen.findByRole('button', { name: 'Saving' });
        expect(control).to.have.property('disabled', false);
        expect(document.activeElement).to.equal(control);
        await act(async () => save.settle({ action: 'reject', errors: { message: 'Taken' } }));
      });
    });

    it('should tell screen readers once that the drawer of the compact views is saving', async () => {
      const save = createDeferred();
      const { user, dialog } = await openDialog(() => save.promise, {
        renderComponent: (dataSource) => (
          <StandaloneCompactDayViewPremium {...props} dataSource={dataSource} />
        ),
        openEditor: async (openUser: any) =>
          openUser.click(await screen.findByRole('button', { name: /edit/i })),
      });
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(getAnnouncements()).to.include('Saving'), { timeout: 2000 });
      expect(getAnnouncements().filter((text) => text === 'Saving')).to.have.length(1);
      await act(async () => save.settle());
      await waitFor(() => expect(getAnnouncements()).to.include('Saved'));
    });

    it('should tell screen readers that the dialog is saving, when it takes long', async () => {
      const save = createDeferred();
      const { user, dialog } = await openDialog(() => save.promise);
      const status = within(dialog).getByRole('status');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(status.textContent).to.equal('');
      await waitFor(() => expect(status.textContent).to.equal('Saving'), { timeout: 2000 });
      await act(async () => save.settle({ action: 'reject', errors: { message: 'Taken' } }));
      expect(status.textContent).to.equal('');
    });

    it('should show the reason on the calendar when the scope is picked after the form is closed', async () => {
      const server = createServer([{ ...event, rrule: 'FREQ=DAILY;COUNT=20' }]);
      server.source.capabilities.editing.persist.mockImplementation((async () => ({
        action: 'reject',
        errors: { message: 'The room is taken.' },
      })) as any);
      const getCalendar = (isVisible: boolean) => (
        <EventCalendarPremium
          {...props}
          resources={[resource]}
          visibleResources={{ [resource.id]: isVisible }}
          features={{ dataSource: dataSourceFeature, recurringEvents: recurringEventsFeature }}
          dataSource={server.source}
          defaultView="week"
        />
      );
      const { user, rerender } = await renderSettled(getCalendar(true));
      await user.click((await screen.findAllByRole('button', { name: /^Meeting/ }))[0]);
      await user.type(await screen.findByLabelText(/event title/i), ' edited');
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.click(await screen.findByText(/all events/i));
      rerender(getCalendar(false));
      await waitFor(() => expect(screen.queryByLabelText(/event title/i)).to.equal(null));
      await user.click(screen.getByRole('button', { name: /confirm/i }));
      expect((await screen.findByRole('alert')).textContent).to.include('The room is taken.');
      rerender(getCalendar(true));
      await screen.findAllByRole('button', { name: /^Meeting/ });
      expect(screen.queryByLabelText(/event title/i)).to.equal(null);
    });

    it('should not open the dialog again when the scope is picked after the form is closed, for an event that got its id from the server', async () => {
      const server = createServer([]);
      server.source.capabilities.editing.persist.mockImplementation((async () => ({
        action: 'reject',
        errors: { message: 'The room is taken.' },
      })) as any);
      const answerCreation = holdCreation(server);
      const getCalendar = (isVisible: boolean) => (
        <EventCalendarPremium
          {...props}
          visibleResources={{ [resource.id]: isVisible }}
          features={{ dataSource: dataSourceFeature, recurringEvents: recurringEventsFeature }}
          dataSource={server.source}
          defaultView="month"
          defaultPreferences={{ isSidePanelOpen: false }}
        />
      );
      const { user, rerender } = await renderSettled(getCalendar(true));
      await waitFor(() => expect(getSkeletons()).to.have.length(0));
      await user.click(screen.getAllByRole('gridcell')[10]);
      const creationDialog = await screen.findByRole('dialog');
      await user.type(within(creationDialog).getByLabelText(/event title/i), 'Workshop');
      await user.click(within(creationDialog).getByRole('combobox', { name: /resource/i }));
      await user.click(await screen.findByRole('option', { name: 'Room' }));
      await user.keyboard('{Escape}');
      await user.click(await within(creationDialog).findByRole('tab', { name: /recurrence/i }));
      await user.click(within(creationDialog).getByRole('combobox', { name: /recurrence/i }));
      await user.click(await screen.findByRole('option', { name: /repeats daily/i }));
      await user.click(within(creationDialog).getByRole('button', { name: 'Save' }));
      await user.keyboard('{Escape}');
      // The form of the event opens before the server answers its creation.
      await user.click((await screen.findAllByRole('button', { name: /^Workshop.*, Saving$/ }))[0]);
      const title = await screen.findByLabelText(/event title/i);
      await answerCreation();

      await user.type(title, ' edited');
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await user.click(await screen.findByText(/all events/i));
      rerender(getCalendar(false));
      await waitFor(() => expect(screen.queryByLabelText(/event title/i)).to.equal(null));
      await user.click(screen.getByRole('button', { name: /confirm/i }));
      expect((await screen.findByRole('alert')).textContent).to.include('The room is taken.');
      rerender(getCalendar(true));
      await screen.findAllByRole('button', { name: /^Workshop/ });
      expect(screen.queryByLabelText(/event title/i)).to.equal(null);
    });

    it('should go on saving when the dialog is closed, and show the reason on the calendar', async () => {
      const save = createDeferred();
      const { user, dialog } = await openDialog(() => save.promise);
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      expect(screen.getByRole('button', { name: /^Review.*, Saving$/ })).not.to.equal(null);
      await act(async () =>
        save.settle({ action: 'reject', errors: { message: 'The room is taken.' } }),
      );
      expect((await screen.findByRole('alert')).textContent).to.include('The room is taken.');
      expect(screen.getByRole('button', { name: /^Meeting/ })).not.to.equal(null);
    });
  });
});
