import * as React from 'react';
import { config } from 'react-transition-group';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import type { AnyEventCalendarStore } from 'test/utils/scheduler';
import {
  absorbObserverFrames,
  addMonths,
  createDate,
  createMatchMedia,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  endOfDay,
  EventBuilder,
  getAllEventsByTitle,
  ResourceBuilder,
  SchedulerStoreRunner,
  setSystemTimezone,
  startOfDay,
  startOfMonth,
  withinEventCalendarToolbar,
} from 'test/utils/scheduler';
import { act, screen, within, waitFor } from '@mui/internal-test-utils';
import { isJSDOM } from 'test/utils/skipIf';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { MonthView } from '@mui/x-scheduler/month-view';
import { vi, describe, it, expect } from 'vitest';
import { EventCalendarProvider } from '../../internals/components/EventCalendarProvider';
import { EventCalendar, eventCalendarClasses } from '../../event-calendar';
import { EventDialogProvider } from '../../internals/components/event-dialog';

describe('<MonthView />', () => {
  const { render } = createSchedulerRenderer({ clockConfig: createDate('2025-05-01') });

  const events = [
    EventBuilder.new().startAt('2025-05-01T09:00:00Z').title('Meeting').build(),
    EventBuilder.new().startAt('2025-05-15T14:00:00Z').title('Doctor Appointment').build(),
  ];

  const standaloneDefaults = {
    events,
    resources: [],
  };

  const manyEvents = [
    EventBuilder.new().singleDay('2025-05-01T08:00:00Z').title('Event 1').build(),
    EventBuilder.new().singleDay('2025-05-01T09:00:00Z').title('Event 2').build(),
    EventBuilder.new().singleDay('2025-05-01T10:00:00Z').title('Event 3').build(),
    EventBuilder.new().singleDay('2025-05-01T11:00:00Z').title('Event 4').build(),
    EventBuilder.new().singleDay('2025-05-01T12:00:00Z').title('Event 5').build(),
    EventBuilder.new().singleDay('2025-05-01T13:00:00Z').title('Event 6').build(),
  ];

  const nextDayEvents = [
    EventBuilder.new().singleDay('2025-05-02T08:00:00Z').title('Next day 1').build(),
    EventBuilder.new().singleDay('2025-05-02T09:00:00Z').title('Next day 2').build(),
    EventBuilder.new().singleDay('2025-05-02T10:00:00Z').title('Next day 3').build(),
    EventBuilder.new().singleDay('2025-05-02T11:00:00Z').title('Next day 4').build(),
  ];

  it('should render the weekday headers, a cell for each day, and show the abbreviated month for day 1', () => {
    render(
      <EventCalendarProvider
        {...standaloneDefaults}
        defaultVisibleDate={createDate('2025-09-01T12:00:00Z')}
        dateLocale="en-US"
      >
        <EventDialogProvider>
          <MonthView />
        </EventDialogProvider>
      </EventCalendarProvider>,
    );
    const headerTexts = screen.getAllByRole('columnheader').map((header) => header.textContent);
    const gridCells = screen.getAllByRole('gridcell');

    expect(headerTexts).to.include.members(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(gridCells.length).to.be.at.least(31);
    const september1 = screen.getByRole('gridcell', { name: /^Monday, September 1,/ });
    const button = within(september1).getByRole('button');
    expect(button.textContent).to.equal('Sep 1');
    expect(button).toHaveAccessibleName('Go to Sep 1');
  });

  it('should render events in the correct cell', () => {
    render(
      <EventCalendarProvider {...standaloneDefaults}>
        <EventDialogProvider>
          <MonthView />
        </EventDialogProvider>
      </EventCalendarProvider>,
    );

    const may1Cell = screen.getByRole('gridcell', { name: /^Thursday, May 1,/ });
    const may15Cell = screen.getByRole('gridcell', { name: /^Thursday, May 15,/ });

    expect(within(may1Cell).getByText('Meeting')).not.to.equal(null);
    expect(within(may15Cell).getByText('Doctor Appointment')).not.to.equal(null);
  });

  it.each([
    { dateLocale: 'en-US', buttonName: 'Go to May 15', cellName: 'Thursday, May 15, has 2 events' },
    { dateLocale: 'ja-JP', buttonName: 'Go to 5月15日', cellName: '5月15日木曜日, has 2 events' },
  ])(
    'should use the $dateLocale weekday and date order for the month cell',
    ({ dateLocale, buttonName, cellName }) => {
      render(
        <EventCalendarProvider {...standaloneDefaults} dateLocale={dateLocale}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const button = screen.getByRole('button', { name: buttonName });
      expect(button.closest('[role="gridcell"]')).toHaveAccessibleName(cellName);
    },
  );

  it('should name month cells and day buttons with their date, including adjacent months', () => {
    render(
      <EventCalendarProvider
        {...standaloneDefaults}
        defaultVisibleDate={createDate('2025-07-02T12:00:00Z')}
        dateLocale="fr-FR"
        localeText={{ goToDay: (date) => `Aller au ${date}` }}
      >
        <EventDialogProvider>
          <MonthView />
        </EventDialogProvider>
      </EventCalendarProvider>,
    );

    const june30 = screen.getByRole('gridcell', { name: /^lundi 30 juin,/ });
    const july1 = screen.getByRole('gridcell', { name: /^mardi 1 juillet,/ });
    const july2 = screen.getByRole('gridcell', { name: /^mercredi 2 juillet,/ });
    expect(within(june30).getByRole('button', { name: 'Aller au 30 juin' })).not.to.equal(null);
    const firstDayButton = within(july1).getByRole('button');
    expect(firstDayButton.textContent).to.equal('1 juil.');
    expect(firstDayButton).toHaveAccessibleName('Aller au 1 juil.');
    expect(within(july2).getByRole('button', { name: 'Aller au 2 juillet' })).not.to.equal(null);
  });

  it('should open the named day at midnight in the display timezone when clicked', async () => {
    const handleViewChange = vi.fn();
    const handleVisibleDateChange = vi.fn();
    const { user } = render(
      <EventCalendarProvider
        {...standaloneDefaults}
        displayTimezone="America/New_York"
        defaultVisibleDate={createDate('2025-05-01T12:00:00Z')}
        onViewChange={handleViewChange}
        onVisibleDateChange={handleVisibleDateChange}
      >
        <EventDialogProvider>
          <MonthView />
        </EventDialogProvider>
      </EventCalendarProvider>,
    );
    const button = screen.getByRole('button', { name: 'Go to May 15' });
    await user.click(button);

    expect(handleViewChange.mock.calls.length).to.equal(1);
    expect(handleViewChange.mock.calls[0][0]).to.equal('day');
    expect(handleVisibleDateChange.mock.calls.length).to.equal(1);
    expect(handleVisibleDateChange.mock.calls[0][0]).toEqualDateTime(
      createDate('2025-05-15', 'America/New_York'),
    );
  });

  it('should render day numbers as plain text when the day view is not enabled', () => {
    render(
      <EventCalendarProvider {...standaloneDefaults} views={['week', 'month']}>
        <EventDialogProvider>
          <MonthView />
        </EventDialogProvider>
      </EventCalendarProvider>,
    );
    const cell = screen.getByRole('gridcell', { name: /^Thursday, May 15,/ });
    expect(within(cell).getByText('15').closest('button')).to.equal(null);
  });

  it('should show "+N more..." when there are more events than fit in a cell', () => {
    render(
      <EventCalendarProvider events={manyEvents} resources={[]}>
        <EventDialogProvider>
          <MonthView />
        </EventDialogProvider>
      </EventCalendarProvider>,
    );
    expect(screen.getByText(/more/i)).not.to.equal(null);
  });

  describe('focus when an event is removed', () => {
    const singleDayEvents = [
      EventBuilder.new().singleDay('2025-05-01T09:00:00Z').title('Meeting').build(),
      EventBuilder.new().singleDay('2025-05-15T14:00:00Z').title('Doctor Appointment').build(),
    ];

    function renderMonthView() {
      return render(
        <EventCalendarProvider events={singleDayEvents} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );
    }

    it('should move focus to the day cell when the focused event is removed', async () => {
      const { setProps } = renderMonthView();
      const eventButton = screen.getByRole('button', { name: /^Meeting,/ });
      const cell = eventButton.closest<HTMLElement>('[role="gridcell"]')!;
      await act(async () => {
        eventButton.focus();
      });

      setProps({ events: singleDayEvents.slice(1) });

      await waitFor(() => {
        expect(document.activeElement).to.equal(cell);
      });
    });

    it('should leave focus alone when an event is removed while another one is focused', async () => {
      const { setProps } = renderMonthView();
      const otherEvent = screen.getByRole('button', { name: /^Doctor Appointment,/ });
      await act(async () => {
        otherEvent.focus();
      });

      setProps({ events: singleDayEvents.slice(1) });

      await waitFor(() => {
        expect(screen.queryByRole('button', { name: /^Meeting,/ })).to.equal(null);
      });
      expect(document.activeElement).to.equal(otherEvent);
    });
  });

  describe('Event keyboard accessibility in "more events" popover', () => {
    async function renderAndOpenPopover({
      theme,
      ...providerProps
    }: Partial<React.ComponentProps<typeof EventCalendarProvider>> & { theme?: Theme } = {}) {
      const calendar = (
        <EventCalendarProvider events={manyEvents} resources={[]} {...providerProps}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>
      );
      // The theme goes in a wrapper so `setProps` still reaches the calendar provider.
      const { user, setProps } = render(calendar, {
        wrapper: theme
          ? ({ children }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>
          : undefined,
      });
      // The first "+N more" button is May 1st's.
      const [moreButton] = await screen.findAllByRole('button', { name: /more/i });
      await user.click(moreButton);
      const popover = await screen.findByRole('presentation');
      return { user, setProps, popover };
    }

    // Feeds `onEventsChange` back into `events`, so a delete actually removes the event.
    async function renderAndOpenStatefulPopover(initialEvents = manyEvents) {
      let applyChange: (events: object[]) => void = () => {};
      const { setProps, ...other } = await renderAndOpenPopover({
        events: initialEvents,
        onEventsChange: (events) => applyChange(events),
      });
      applyChange = (events) => setProps({ events });

      async function openMenu(title: string) {
        await act(async () => {
          getPopoverEvent(other.popover, title).focus();
        });
        await other.user.keyboard('{Shift>}{F10}{/Shift}');
        await screen.findByRole('menu');
      }

      async function deleteEvent(title: string) {
        await openMenu(title);
        await other.user.click(screen.getByRole('menuitem', { name: /delete/i }));
        await other.user.click(await screen.findByRole('button', { name: 'Delete event' }));
        // The confirmation dialog hides the popover from queries until it is gone.
        await waitFor(() => {
          expect(screen.queryByRole('dialog', { name: /delete this event/i })).to.equal(null);
        });
      }

      return { setProps, openMenu, deleteEvent, ...other };
    }

    function getPopoverEvent(popover: HTMLElement, title: string) {
      return within(popover).getByRole('button', { name: new RegExp(`^${title},`) });
    }

    function getMoreButtonLabels() {
      return screen
        .queryAllByRole('button', { name: /more/i, hidden: true })
        .map((button) => button.textContent);
    }

    function getMay1Cell() {
      return screen.getByRole('gridcell', { name: /^Thursday, May 1,/ });
    }

    function getPopoverEventTitles(popover: HTMLElement) {
      return within(popover)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')!.split(',')[0]);
    }

    it('should have tabindex and role="button" on events in the popover', async () => {
      const { popover } = await renderAndOpenPopover();

      const eventButtons = within(popover).getAllByRole('button');
      expect(eventButtons.length).to.be.greaterThan(0);

      eventButtons.forEach((button) => {
        expect(button).to.have.attribute('tabindex', '0');
        expect(button).to.have.attribute('role', 'button');
      });
    });

    it.each([
      { name: 'Enter', keys: '{Enter}' },
      { name: 'Space', keys: ' ' },
    ])('should allow $name to activate events in the popover', async ({ keys }) => {
      const { user, popover } = await renderAndOpenPopover();

      const firstEventButton = within(popover).getAllByRole('button')[0];
      firstEventButton.focus();
      expect(firstEventButton).to.equal(document.activeElement);

      await user.keyboard(keys);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.to.equal(null);
      });
    });

    it('should open the event context menu on Shift+F10, and Edit from there activates the event', async () => {
      const { user, popover } = await renderAndOpenPopover();

      const firstEventButton = within(popover).getAllByRole('button')[0];
      firstEventButton.focus();
      expect(firstEventButton).to.equal(document.activeElement);

      await user.keyboard('{Shift>}{F10}{/Shift}');

      await waitFor(() => {
        expect(screen.queryByRole('menu')).not.to.equal(null);
      });
      expect(screen.queryByRole('dialog')).to.equal(null);

      await user.click(screen.getByRole('menuitem', { name: /edit/i }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.to.equal(null);
      });
    });

    it('should move between the events with the arrow keys, wrapping around', async () => {
      const { user, popover } = await renderAndOpenPopover();
      const eventButtons = within(popover).getAllByRole('button');

      await act(async () => {
        eventButtons[0].focus();
      });
      await user.keyboard('{ArrowDown}');
      expect(document.activeElement).to.equal(eventButtons[1]);

      await user.keyboard('{ArrowUp}{ArrowUp}');
      expect(document.activeElement).to.equal(eventButtons[eventButtons.length - 1]);

      await user.keyboard('{ArrowRight}');
      expect(document.activeElement).to.equal(eventButtons[0]);
    });

    it('should swap the inline arrow keys between the events in RTL', async () => {
      const { user, popover } = await renderAndOpenPopover({
        theme: createTheme({ direction: 'rtl' }),
      });
      const eventButtons = within(popover).getAllByRole('button');

      await act(async () => {
        eventButtons[0].focus();
      });
      await user.keyboard('{ArrowLeft}');
      expect(document.activeElement).to.equal(eventButtons[1]);

      await user.keyboard('{ArrowRight}');
      expect(document.activeElement).to.equal(eventButtons[0]);
    });

    it.each([
      { key: '{ArrowDown}', target: 'first' },
      { key: '{ArrowUp}', target: 'last' },
    ])(
      'should move from the popover itself to the $target event on $key',
      async ({ key, target }) => {
        const { user, popover } = await renderAndOpenPopover();
        const eventButtons = within(popover).getAllByRole('button');
        const paper = popover.querySelector(
          `.${eventCalendarClasses.moreEventsPopoverBody}`,
        )!.parentElement!;

        await act(async () => {
          paper.focus();
        });
        await user.keyboard(key);

        expect(document.activeElement).to.equal(
          target === 'first' ? eventButtons[0] : eventButtons[eventButtons.length - 1],
        );
      },
    );

    it('should focus the first event when the popover is opened with the keyboard', async () => {
      const { user } = render(
        <EventCalendarProvider events={manyEvents} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );
      const [moreButton] = await screen.findAllByRole('button', { name: /more/i });

      await act(async () => {
        moreButton.focus();
      });
      await user.keyboard('{Enter}');
      const popover = await screen.findByRole('presentation');

      await waitFor(() => {
        expect(document.activeElement).to.equal(within(popover).getAllByRole('button')[0]);
      });
    });

    it('should focus the first event when the popover opens', async () => {
      const { popover } = await renderAndOpenPopover();

      await waitFor(() => {
        expect(document.activeElement).to.equal(within(popover).getAllByRole('button')[0]);
      });
    });

    it('should focus the next event after deleting one with the Delete key', async () => {
      const { user, popover } = await renderAndOpenStatefulPopover();

      await act(async () => {
        getPopoverEvent(popover, 'Event 2').focus();
      });
      await user.keyboard('{Delete}');
      await user.click(await screen.findByRole('button', { name: 'Delete event' }));

      await waitFor(() => {
        expect(document.activeElement).to.equal(getPopoverEvent(popover, 'Event 3'));
      });
    });

    it('should name each event in the popover with its title, time range and date', async () => {
      const { popover } = await renderAndOpenPopover();

      const eventButtons = within(popover).getAllByRole('button');

      expect(eventButtons.map((button) => button.getAttribute('aria-label'))).to.deep.equal([
        'Event 1, 8:00 AM to 9:00 AM, Thursday, May 1, 2025',
        'Event 2, 9:00 AM to 10:00 AM, Thursday, May 1, 2025',
        'Event 3, 10:00 AM to 11:00 AM, Thursday, May 1, 2025',
        'Event 4, 11:00 AM to 12:00 PM, Thursday, May 1, 2025',
        'Event 5, 12:00 PM to 1:00 PM, Thursday, May 1, 2025',
        'Event 6, 1:00 PM to 2:00 PM, Thursday, May 1, 2025',
      ]);
      eventButtons.forEach((button) => {
        expect(button).not.to.have.attribute('aria-labelledby');
      });
    });

    it('should close the popover when `onEventEditingStart` cancels an activation from it', async () => {
      const onEventEditingStart = vi.fn((_occurrence: any, eventDetails: any) =>
        eventDetails.cancel(),
      );
      const { user, popover } = await renderAndOpenPopover({ onEventEditingStart });

      const firstEventButton = within(popover).getAllByRole('button')[0];
      await user.click(firstEventButton);

      expect(onEventEditingStart.mock.calls.length).to.equal(1);
      expect(screen.queryByRole('dialog')).to.equal(null);
      await waitFor(() => {
        expect(document.body.contains(popover)).to.equal(false);
      });

      expect(firstEventButton.isConnected).to.equal(false);
      const moreButton = screen.getByRole('button', { name: /more/i });
      expect(onEventEditingStart.mock.lastCall?.[1].trigger).to.equal(firstEventButton);
      expect(onEventEditingStart.mock.lastCall?.[1].anchor).to.equal(moreButton);
      expect(moreButton.isConnected).to.equal(true);
    });

    it('should keep the "+N more" button as `anchor` when the cancellation comes from the armed toolbar', async () => {
      // A coarse pointer arms first instead of opening the dialog, so the callback only fires
      // on the toolbar's Edit — after the popover item became the built-in toolbar's anchor.
      const originalMatchMedia = window.matchMedia;
      window.matchMedia = (() =>
        ({
          matches: true,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as any) as any;
      try {
        const onEventEditingStart = vi.fn((_occurrence: any, eventDetails: any) =>
          eventDetails.cancel(),
        );
        const { user, popover } = await renderAndOpenPopover({ onEventEditingStart });

        const firstEventButton = within(popover).getAllByRole('button')[0];
        await user.click(firstEventButton);
        expect(onEventEditingStart.mock.calls.length).to.equal(0);

        const editButton = screen.getByRole('button', { name: 'Edit event' });
        await user.click(editButton);

        expect(onEventEditingStart.mock.calls.length).to.equal(1);
        await waitFor(() => {
          expect(document.body.contains(popover)).to.equal(false);
        });

        expect(firstEventButton.isConnected).to.equal(false);
        const moreButton = screen.getByRole('button', { name: /more/i });
        expect(onEventEditingStart.mock.lastCall?.[1].trigger).to.equal(editButton);
        expect(onEventEditingStart.mock.lastCall?.[1].anchor).to.equal(moreButton);
        expect(moreButton.isConnected).to.equal(true);
      } finally {
        window.matchMedia = originalMatchMedia;
      }
    });

    it('should move focus between an armed event and its toolbar with Tab', async () => {
      const originalMatchMedia = window.matchMedia;
      window.matchMedia = createMatchMedia(true);
      try {
        const { user, popover } = await renderAndOpenPopover();
        const firstEventButton = within(popover).getAllByRole('button')[0];

        await act(async () => {
          firstEventButton.focus();
        });
        await user.keyboard('{Enter}');
        const editButton = screen.getByRole('button', { name: 'Edit event' });

        await user.keyboard('{Tab}');
        expect(document.activeElement).to.equal(editButton);

        await user.keyboard('{Tab}');
        expect(document.activeElement).to.equal(firstEventButton);
      } finally {
        window.matchMedia = originalMatchMedia;
      }
    });

    it('should stay open while editing and close once the editing surface closes', async () => {
      const { user, popover } = await renderAndOpenPopover();

      // Activating an event opens the editing dialog; the popover stays open behind it.
      const firstEventButton = within(popover).getAllByRole('button')[0];
      await user.click(firstEventButton);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.to.equal(null);
      });
      expect(document.body.contains(popover)).to.equal(true);

      // Closing the editing surface clears the store editing state, which closes the popover with it.
      const dialog = screen.getByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: /close/i }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).to.equal(null);
      });
      await waitFor(() => {
        expect(document.body.contains(popover)).to.equal(false);
      });
    });

    it('should return focus to the trigger when the editing dialog is submitted', async () => {
      const onEventsChange = vi.fn();
      const { user, popover } = await renderAndOpenPopover({ onEventsChange });

      const firstEventButton = within(popover).getAllByRole('button')[0];
      await user.click(firstEventButton);
      await screen.findByRole('dialog');

      // Typed into the title field rather than sent to whatever holds focus, which the dialog's
      // focus trap settles at different moments across React versions.
      const titleInput = await screen.findByLabelText(/event title/i);
      await user.type(titleInput, '{Enter}');

      // The dialog closing is only meaningful if the form actually submitted.
      await waitFor(() => {
        expect(onEventsChange.mock.calls.length).to.equal(1);
      });
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).to.equal(null);
      });

      // The popover closes with the editing surface, taking the focused event with it.
      await waitFor(() => {
        expect(document.body.contains(popover)).to.equal(false);
      });

      // Focus has to land back on the calendar, or the next Tab goes to the browser chrome.
      await waitFor(() => {
        expect(document.activeElement).to.equal(screen.getByRole('button', { name: /more/i }));
      });
    });

    it('should return focus to the day cell when the trigger is gone by the time the dialog is submitted', async () => {
      // Emptying the day on submit unmounts the "+N more" button. Assigned after the render
      // because it needs `setProps`.
      let emptyTheDay = () => {};
      const { user, setProps, popover } = await renderAndOpenPopover({
        onEventsChange: () => emptyTheDay(),
      });
      emptyTheDay = () => setProps({ events: manyEvents.slice(0, 1) });

      const firstEventButton = within(popover).getAllByRole('button')[0];
      await user.click(firstEventButton);
      await screen.findByRole('dialog');

      const titleInput = await screen.findByLabelText(/event title/i);
      await user.type(titleInput, '{Enter}');

      await waitFor(() => {
        expect(screen.queryByRole('button', { name: /more/i })).to.equal(null);
      });
      await waitFor(() => {
        expect(document.body.contains(popover)).to.equal(false);
      });

      const may1Cell = getMay1Cell();
      await waitFor(() => {
        expect(document.activeElement).to.equal(may1Cell);
      });
    });

    it('should leave focus alone when it moved out of the popover while it was closing', async () => {
      // Re-enable transitions and force a duration: the popover's `auto` duration measures 0 in
      // jsdom, and the exit has to last long enough to move focus while it plays.
      config.disabled = false;
      const { user, popover } = await renderAndOpenPopover({
        theme: createTheme({
          components: { MuiPopover: { defaultProps: { transitionDuration: 300 } } },
        }),
      });

      await user.keyboard('{Escape}');

      // The popover is on its way out but still mounted, and its focus trap is already released.
      expect(document.body.contains(popover), 'the popover exited too fast to move focus').to.equal(
        true,
      );
      const movedTo = screen.getByRole('button', { name: 'Go to May 15' });
      await act(async () => {
        movedTo.focus();
      });

      await waitFor(() => {
        expect(document.body.contains(popover)).to.equal(false);
      });
      expect(document.activeElement).to.equal(movedTo);
    });

    it('should stop listing an event once it is deleted from the popover', async () => {
      const { popover, deleteEvent } = await renderAndOpenStatefulPopover();

      await deleteEvent('Event 3');

      await waitFor(() => {
        expect(getPopoverEventTitles(popover)).to.deep.equal([
          'Event 1',
          'Event 2',
          'Event 4',
          'Event 5',
          'Event 6',
        ]);
      });
      expect(document.body.contains(popover)).to.equal(true);
    });

    it('should move focus to the next event after deleting one from the popover', async () => {
      const { popover, deleteEvent } = await renderAndOpenStatefulPopover();

      await deleteEvent('Event 3');

      await waitFor(() => {
        expect(document.activeElement).to.equal(
          within(popover).getByRole('button', { name: /^Event 4,/ }),
        );
      });
    });

    it('should move focus to the previous event after deleting the last one from the popover', async () => {
      const { popover, deleteEvent } = await renderAndOpenStatefulPopover();

      await deleteEvent('Event 6');

      await waitFor(() => {
        expect(document.activeElement).to.equal(
          within(popover).getByRole('button', { name: /^Event 5,/ }),
        );
      });
    });

    it('should close the popover and focus the day cell once every event fits in it', async () => {
      const { popover, deleteEvent } = await renderAndOpenStatefulPopover();

      // How many events fit in a cell depends on its measured height, which differs between
      // jsdom and the browser. `hidden` because the open popover hides the page from queries.
      while (screen.queryByRole('button', { name: /more/i, hidden: true })) {
        // eslint-disable-next-line no-await-in-loop
        await deleteEvent(getPopoverEventTitles(popover).at(-1)!);
      }

      await waitFor(() => {
        expect(document.body.contains(popover)).to.equal(false);
      });

      await waitFor(() => {
        expect(document.activeElement).to.equal(getMay1Cell());
      });
    });

    it('should move focus to the next event when the focused event is removed', async () => {
      const { popover, setProps } = await renderAndOpenStatefulPopover();
      await act(async () => {
        getPopoverEvent(popover, 'Event 3').focus();
      });

      setProps({ events: manyEvents.filter((event) => event.title !== 'Event 3') });

      await waitFor(() => {
        expect(document.activeElement).to.equal(getPopoverEvent(popover, 'Event 4'));
      });
    });

    it('should not move focus when an event is removed while the popover itself is focused', async () => {
      const { popover, setProps } = await renderAndOpenStatefulPopover();
      const paper = popover.querySelector(
        `.${eventCalendarClasses.moreEventsPopoverBody}`,
      )!.parentElement!;
      await act(async () => {
        paper.focus();
      });

      setProps({ events: manyEvents.filter((event) => event.title !== 'Event 3') });

      await waitFor(() => {
        expect(getPopoverEventTitles(popover)).not.to.include('Event 3');
      });
      expect(document.activeElement).to.equal(paper);
    });

    // jsdom doesn't lay out the page, so every position is the same.
    it.skipIf(isJSDOM)(
      'should keep the popover in place while it closes once every event fits in the cell',
      async () => {
        const { popover, deleteEvent } = await renderAndOpenStatefulPopover();
        const paper = popover.querySelector(
          `.${eventCalendarClasses.moreEventsPopoverBody}`,
        )!.parentElement!;
        const getPosition = () => `${paper.style.top} ${paper.style.left}`;
        // The popover moves while the list shrinks, so only the closing delete is checked.
        let positionBeforeDelete = getPosition();
        let positions: string[] = [];
        const observer = new MutationObserver(() => {
          positions.push(getPosition());
        });
        observer.observe(paper, { attributes: true, attributeFilter: ['style'] });

        try {
          while (screen.queryByRole('button', { name: /more/i, hidden: true })) {
            positionBeforeDelete = getPosition();
            positions = [];
            // eslint-disable-next-line no-await-in-loop
            await deleteEvent(getPopoverEventTitles(popover).at(-1)!);
          }
          await waitFor(() => {
            expect(document.body.contains(popover)).to.equal(false);
          });
        } finally {
          observer.disconnect();
        }

        expect(positions).to.deep.equal(positions.map(() => positionBeforeDelete));
      },
    );

    it('should move focus past every removed event when several are removed at once', async () => {
      const { popover, setProps } = await renderAndOpenStatefulPopover();
      await act(async () => {
        getPopoverEvent(popover, 'Event 4').focus();
      });

      setProps({
        events: manyEvents.filter(
          (event) => event.title !== 'Event 1' && event.title !== 'Event 4',
        ),
      });

      await waitFor(() => {
        expect(document.activeElement).to.equal(getPopoverEvent(popover, 'Event 5'));
      });
    });

    it('should move focus past every removed event when several are removed under an open context menu', async () => {
      const { popover, setProps, openMenu } = await renderAndOpenStatefulPopover();
      await openMenu('Event 4');

      setProps({
        events: manyEvents.filter(
          (event) => event.title !== 'Event 1' && event.title !== 'Event 4',
        ),
      });

      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
      await waitFor(() => {
        expect(document.activeElement).to.equal(getPopoverEvent(popover, 'Event 5'));
      });
    });

    it('should open the popover in the document the calendar is rendered in', async () => {
      const iframe = document.createElement('iframe');
      iframe.style.width = '1000px';
      iframe.style.height = '800px';
      document.body.appendChild(iframe);
      const iframeBody = iframe.contentDocument!.body;
      const { unmount } = render(
        <EventCalendarProvider events={manyEvents} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
        { container: iframeBody.appendChild(iframe.contentDocument!.createElement('div')) },
      );

      try {
        const [moreButton] = await within(iframeBody).findAllByRole('button', { name: /more/i });
        await act(async () => {
          moreButton.click();
        });

        expect(await within(iframeBody).findByRole('presentation')).not.to.equal(null);
      } finally {
        unmount();
        iframe.remove();
      }
    });

    it('should not move focus when an event is removed while another one is focused', async () => {
      const { popover, setProps } = await renderAndOpenStatefulPopover();
      const firstEvent = getPopoverEvent(popover, 'Event 1');
      await act(async () => {
        firstEvent.focus();
      });

      setProps({ events: manyEvents.filter((event) => event.title !== 'Event 3') });

      await waitFor(() => {
        expect(getPopoverEventTitles(popover)).not.to.include('Event 3');
      });
      expect(document.activeElement).to.equal(firstEvent);
    });

    it('should ignore changes to the events of another day that still overflows', async () => {
      const { popover, setProps } = await renderAndOpenStatefulPopover([
        ...manyEvents,
        ...nextDayEvents,
      ]);
      const labelsBefore = getMoreButtonLabels();

      setProps({ events: [...manyEvents, ...nextDayEvents.slice(1)] });

      await waitFor(() => {
        expect(getMoreButtonLabels()).not.to.deep.equal(labelsBefore);
      });
      expect(getMoreButtonLabels()).to.have.length(2);
      expect(getPopoverEventTitles(popover)).to.deep.equal([
        'Event 1',
        'Event 2',
        'Event 3',
        'Event 4',
        'Event 5',
        'Event 6',
      ]);
    });

    it('should ignore the "+N more" button of another day unmounting', async () => {
      const { popover, setProps } = await renderAndOpenStatefulPopover([
        ...manyEvents,
        ...nextDayEvents,
      ]);
      const labelsBefore = getMoreButtonLabels();

      // One event left, so the next day's "+N more" button unmounts.
      setProps({ events: [...manyEvents, ...nextDayEvents.slice(3)] });

      await waitFor(() => {
        expect(getMoreButtonLabels()).not.to.deep.equal(labelsBefore);
      });
      expect(document.body.contains(popover)).to.equal(true);
      expect(getPopoverEventTitles(popover)).to.deep.equal([
        'Event 1',
        'Event 2',
        'Event 3',
        'Event 4',
        'Event 5',
        'Event 6',
      ]);
    });

    it('should focus the first event of the new day when the popover is reopened for another day', async () => {
      const { user } = await renderAndOpenPopover({
        events: [...manyEvents, ...nextDayEvents],
      });
      // Reopened right away, while the previous popover is still on its way out.
      await user.keyboard('{Escape}');
      const nextDayMoreButton = screen.getAllByRole('button', { name: /more/i })[1];
      // Some browsers (Safari) don't focus a button on click, so focus stays on the document.
      await act(async () => {
        (document.activeElement as HTMLElement | null)?.blur();
      });
      const focusedElements: Element[] = [];
      const recordFocus = (event: FocusEvent) => {
        focusedElements.push(event.target as Element);
      };
      document.addEventListener('focusin', recordFocus);

      try {
        await act(async () => {
          nextDayMoreButton.click();
        });

        const nextDayPopover = await screen.findByRole('presentation');
        await waitFor(() => {
          expect(document.activeElement).to.equal(within(nextDayPopover).getAllByRole('button')[0]);
        });
        // Not even briefly on an event of the previous day or the "+N more" button.
        expect(
          focusedElements.filter((element) => !nextDayPopover.contains(element)),
        ).to.deep.equal([]);
      } finally {
        document.removeEventListener('focusin', recordFocus);
      }
    });

    it('should list an event added to the day while the popover is open', async () => {
      const { popover, setProps } = await renderAndOpenStatefulPopover();

      setProps({
        events: [
          ...manyEvents,
          EventBuilder.new().singleDay('2025-05-01T14:00:00Z').title('Event 7').build(),
        ],
      });

      await waitFor(() => {
        expect(getPopoverEventTitles(popover)).to.include('Event 7');
      });
    });

    it('should move focus to the next event when the event of an open context menu is removed', async () => {
      const { popover, setProps, openMenu } = await renderAndOpenStatefulPopover();
      await openMenu('Event 3');

      setProps({ events: manyEvents.filter((event) => event.title !== 'Event 3') });

      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
      await waitFor(() => {
        expect(document.activeElement).to.equal(getPopoverEvent(popover, 'Event 4'));
      });
    });

    it('should keep the next event as the focus target when another event is removed while the context menu closes', async () => {
      const { popover, setProps, openMenu } = await renderAndOpenStatefulPopover();
      await openMenu('Event 3');

      setProps({ events: manyEvents.filter((event) => event.title !== 'Event 3') });
      setProps({
        events: manyEvents.filter(
          (event) => event.title !== 'Event 3' && event.title !== 'Event 6',
        ),
      });

      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
      await waitFor(() => {
        expect(document.activeElement).to.equal(getPopoverEvent(popover, 'Event 4'));
      });
    });

    it('should focus the day cell when the popover closes under an open context menu', async () => {
      const { popover, setProps, openMenu } = await renderAndOpenStatefulPopover();
      await openMenu('Event 2');

      setProps({ events: manyEvents.slice(0, 1) });

      await waitFor(() => {
        expect(screen.queryByRole('menu')).to.equal(null);
      });
      await waitFor(() => {
        expect(document.body.contains(popover)).to.equal(false);
      });
      await waitFor(() => {
        expect(document.activeElement).to.equal(getMay1Cell());
      });
    });

    it('should return focus to the trigger when the popover is dismissed without editing', async () => {
      const { user, popover } = await renderAndOpenPopover();

      await user.keyboard('{Escape}');

      await waitFor(() => {
        expect(document.body.contains(popover)).to.equal(false);
      });
      await waitFor(() => {
        expect(document.activeElement).to.equal(screen.getByRole('button', { name: /more/i }));
      });
    });
  });

  describe('creation placeholder updates', () => {
    it('should not re-fire `onEventEditingStart` when the built-in form updates the creation placeholder', async () => {
      let store: AnyEventCalendarStore | null = null;
      const onEventEditingStart = vi.fn();
      const { user } = render(
        <EventCalendarProvider events={[]} resources={[]} onEventEditingStart={onEventEditingStart}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext as any}
            onMount={(s) => {
              store = s;
            }}
          />
        </EventCalendarProvider>,
      );

      await user.click(screen.getAllByRole('gridcell')[10]);
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.to.equal(null);
      });
      expect(onEventEditingStart.mock.calls.length).to.equal(1);

      // Mirrors the built-in form pushing a date change into the draft while the dialog is open.
      const placeholder = store!.state.occurrencePlaceholder!;
      await act(async () => {
        store!.setOccurrencePlaceholder({
          ...placeholder,
          end: placeholder.end - 60 * 60_000,
        });
      });

      expect(onEventEditingStart.mock.calls.length).to.equal(1);
      expect(screen.queryByRole('dialog')).not.to.equal(null);
    });

    it('should fill the times of a creation started on the grid when all-day is unticked', async () => {
      vi.setSystemTime(new Date('2025-05-01T09:20:00Z'));
      const { user } = render(
        <EventCalendarProvider events={[]} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      await user.click(screen.getAllByRole('gridcell')[10]);
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.to.equal(null);
      });
      const clickedDay = (screen.getByLabelText(/start date/i) as HTMLInputElement).value;

      await user.click(screen.getByRole('switch', { name: /all day/i }));

      expect(screen.getByLabelText(/start time/i)).to.have.value('10:00');
      expect(screen.getByLabelText(/end time/i)).to.have.value('10:30');
      expect(screen.getByLabelText(/start date/i)).to.have.value(clickedDay);
      expect(screen.getByLabelText(/end date/i)).to.have.value(clickedDay);
    });

    it('should clamp the span of a creation placeholder to each week row', () => {
      // Friday May 9 to Tuesday May 13: two days left in the first week row, three in the next.
      const start = startOfDay(createDate('2025-05-09T00:00:00Z'));
      const end = endOfDay(createDate('2025-05-13T00:00:00Z'));

      render(
        <EventCalendarProvider events={[]} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) =>
              store.setOccurrencePlaceholder({
                type: 'creation',
                surfaceType: 'day-grid',
                start: start.getTime(),
                end: end.getTime(),
                lockSurfaceType: false,
                resourceId: null,
              })
            }
          />
        </EventCalendarProvider>,
      );

      const spans = Array.from(
        document.querySelectorAll<HTMLElement>('[style*="--grid-column-span"]'),
      ).map((element) => element.style.getPropertyValue('--grid-column-span'));
      expect(spans).to.deep.equal(['2', '3']);
    });

    it('should span the cells of a creation placeholder in a row without weekends', () => {
      // Thursday July 10th to Monday July 14th, in the row Wed 9th, Thu 10th, Fri 11th, Mon 14th and Tue 15th.
      render(
        <EventCalendarProvider
          events={[]}
          resources={[]}
          displayTimezone="UTC"
          visibleDate={new Date('2025-07-15T00:00:00Z')}
          defaultPreferences={{ showWeekends: false, weekStartsOn: 3 }}
        >
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext}
            onMount={(store) =>
              store.setOccurrencePlaceholder({
                type: 'creation',
                surfaceType: 'day-grid',
                start: Date.parse('2025-07-10T00:00:00Z'),
                end: Date.parse('2025-07-15T00:00:00Z'),
                lockSurfaceType: false,
                resourceId: null,
              })
            }
          />
        </EventCalendarProvider>,
      );

      // Thursday, Friday and Monday.
      const spans = Array.from(
        document.querySelectorAll<HTMLElement>('[style*="--grid-column-span"]'),
      ).map((element) => element.style.getPropertyValue('--grid-column-span'));
      expect(spans).to.deep.equal(['3']);
    });
  });

  describe('All day events', () => {
    const allDayEvents = [
      EventBuilder.new()
        .span('2025-05-05', '2025-05-08', { allDay: true })
        .title('Multi-day Conference')
        .build(),
      EventBuilder.new()
        .span('2025-04-28', '2025-05-07', { allDay: true }) // Previos week - Current week
        .title('Long Event')
        .build(),
      EventBuilder.new()
        .span('2025-05-12', '2025-05-15', { allDay: true })
        .title('Grid Row Test')
        .build(),
      EventBuilder.new()
        .span('2025-05-08', '2025-05-11', { allDay: true })
        .title('Three Day Event')
        .build(),
      EventBuilder.new()
        .span('2025-05-19', '2025-05-28', { allDay: true })
        .title('Multiple week event')
        .build(),
    ];

    it('should announce a multi-day timed event as a single date and time range', () => {
      const trip = EventBuilder.new()
        .title('Trip')
        .span('2025-05-05T07:30:00Z', '2025-05-07T17:00:00Z')
        .build();

      render(
        <EventCalendarProvider events={[trip]} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      expect(
        screen.getByRole('button', {
          name: 'Trip, From Monday, May 5, 2025 7:30 AM to Wednesday, May 7, 2025 5:00 PM',
        }),
      ).not.to.equal(null);
    });

    it('should announce an all-day event as a date range instead of a time range', () => {
      render(
        <EventCalendarProvider events={allDayEvents} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      expect(
        screen.getByRole('button', {
          name: 'Multi-day Conference, All day, From Monday, May 5, 2025 to Wednesday, May 7, 2025',
        }),
      ).not.to.equal(null);
    });

    it('should render all-day events correctly with main event in start date cell', () => {
      render(
        <EventCalendarProvider
          events={[EventBuilder.new().span('2025-05-04', '2025-05-08', { allDay: true }).build()]}
          resources={[]}
        >
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const getEventsFromDate = (date: number) => {
        return screen
          .getAllByRole('gridcell')
          .find((cell) => within(cell).queryByText(new RegExp(`^${date.toString()}`)))!
          .querySelectorAll(`.${eventCalendarClasses.dayGridEvent}`);
      };

      // Main event should render in the start date cell
      expect(getEventsFromDate(5)).toHaveLength(1);

      // Invisible events should exist in the spanned cells
      // Also check that invisible events have aria-hidden attribute
      expect(getEventsFromDate(6)).toHaveLength(1);
      expect(getEventsFromDate(6)[0]).to.have.attribute('aria-hidden', 'true');
      expect(getEventsFromDate(7)).toHaveLength(1);
      expect(getEventsFromDate(7)[0]).to.have.attribute('aria-hidden', 'true');
    });

    it('should render all-day event in first cell of week when event starts before the week', () => {
      render(
        <EventCalendarProvider events={allDayEvents} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const firstCell = screen.getByRole('gridcell', { name: /^Sunday, May 4,/ });

      // Event should render in the first cell of the week since it started before
      expect(within(firstCell).getByText('Long Event')).not.to.equal(null);
    });

    it('should place invisible events on the same grid row as the main event', () => {
      render(
        <EventCalendarProvider events={allDayEvents} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const allEventOccurrences = getAllEventsByTitle('Grid Row Test');
      const mainEvent = allEventOccurrences.find(
        (event) => event.getAttribute('aria-hidden') !== 'true',
      );
      const invisibleEventOccurrences = allEventOccurrences.filter(
        (event) => event.getAttribute('aria-hidden') === 'true',
      );

      // Extract grid row from style attribute
      const mainEventStyle = mainEvent?.getAttribute('style') || '';
      const mainGridRow = mainEventStyle.match(/--grid-row:\s*(\d+)/)?.[1];

      invisibleEventOccurrences.forEach((invisibleOccurrence) => {
        const invisibleStyle = invisibleOccurrence.getAttribute('style') || '';
        const invisibleGridRow = invisibleStyle.match(/--grid-row:\s*(\d+)/)?.[1];
        expect(invisibleGridRow).to.equal(mainGridRow);
      });
    });

    it('should handle multiple overlapping all-day events with different grid rows', () => {
      const overlappingEvents = [
        EventBuilder.new()
          .span('2025-05-12', '2025-05-15', { allDay: true })
          .title('Event 1')
          .build(),
        EventBuilder.new()
          .span('2025-05-13', '2025-05-16', { allDay: true })
          .title('Event 2')
          .build(),
        EventBuilder.new()
          .span('2025-05-16', '2025-05-18', { allDay: true })
          .title('Event 3')
          .build(),
      ];

      render(
        <EventCalendarProvider events={overlappingEvents} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const event1Elements = getAllEventsByTitle('Event 1');
      const event2Elements = getAllEventsByTitle('Event 2');
      const event3Elements = getAllEventsByTitle('Event 3');

      const event1Main = event1Elements.find((el) => el.getAttribute('aria-hidden') !== 'true');
      const event2Main = event2Elements.find((el) => el.getAttribute('aria-hidden') !== 'true');
      const event3Main = event3Elements.find((el) => el.getAttribute('aria-hidden') !== 'true');

      // Extract grid rows
      const event1Style = event1Main?.getAttribute('style') || '';
      const event2Style = event2Main?.getAttribute('style') || '';
      const event3Style = event3Main?.getAttribute('style') || '';
      const event1GridRow = event1Style.match(/--grid-row:\s*(\d+)/)?.[1];
      const event2GridRow = event2Style.match(/--grid-row:\s*(\d+)/)?.[1];
      const event3GridRow = event3Style.match(/--grid-row:\s*(\d+)/)?.[1];

      expect(event1GridRow).to.equal('1');
      expect(event2GridRow).to.equal('2');
      expect(event3GridRow).to.equal('1');
    });

    it('should render all-day events with correct grid column span', () => {
      render(
        <EventCalendarProvider events={allDayEvents} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const mainEvent = getAllEventsByTitle('Three Day Event').find(
        (el) => el.getAttribute('aria-hidden') !== 'true',
      );
      const eventStyle = mainEvent?.getAttribute('style') || '';
      const gridColumnSpan = eventStyle.match(/--grid-column-span:\s*(\d+)/)?.[1];

      // Should span 3 columns (3 days)
      expect(gridColumnSpan).to.equal('3');
    });

    it('should render one visible event per row if event spans across multiple weeks', () => {
      render(
        <EventCalendarProvider events={allDayEvents} resources={[]}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const eventInstances = getAllEventsByTitle('Multiple week event');

      const visibleInstances = eventInstances.filter(
        (el) => el.getAttribute('aria-hidden') !== 'true',
      );

      expect(visibleInstances).toHaveLength(2);
      // Each segment announces the whole event, not the slice of it that its row shows.
      visibleInstances.forEach((instance) => {
        expect(instance).to.have.attribute(
          'aria-label',
          'Multiple week event, All day, From Monday, May 19, 2025 to Tuesday, May 27, 2025',
        );
      });
    });
  });

  describe('multi-resource events', () => {
    const resourceA = ResourceBuilder.new().title('Room A').build();
    const resourceB = ResourceBuilder.new().title('Room B').build();

    it('should render the event once when at least one of its assigned resources is visible', () => {
      const event = EventBuilder.new()
        .title('Team Sync')
        .singleDay('2025-05-01T09:00:00Z')
        .resources([resourceA, resourceB])
        .build();

      render(
        <EventCalendarProvider
          events={[event]}
          resources={[resourceA, resourceB]}
          defaultVisibleResources={{ [resourceB.id]: false }}
        >
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      expect(screen.getAllByText('Team Sync')).toHaveLength(1);
    });

    it('should not render the event when all of its assigned resources are hidden', () => {
      const event = EventBuilder.new()
        .title('Team Sync')
        .singleDay('2025-05-01T09:00:00Z')
        .resources([resourceA, resourceB])
        .build();

      render(
        <EventCalendarProvider
          events={[event]}
          resources={[resourceA, resourceB]}
          defaultVisibleResources={{ [resourceA.id]: false, [resourceB.id]: false }}
        >
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      expect(screen.queryByText('Team Sync')).to.equal(null);
    });
  });

  describe('time navigation', () => {
    it('should go to start of previous month when clicking on the Previous Month button', async () => {
      const onVisibleDateChange = vi.fn();

      const { user } = render(
        <EventCalendar
          events={[]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          onVisibleDateChange={onVisibleDateChange}
          view="month"
        />,
      );

      const toolbar = withinEventCalendarToolbar();
      // eslint-disable-next-line testing-library/prefer-screen-queries -- scoped query within toolbar
      await user.click(toolbar.getByRole('button', { name: /previous month/i }));
      expect(onVisibleDateChange.mock.lastCall?.[0]).toEqualDateTime(
        addMonths(startOfMonth(DEFAULT_TESTING_VISIBLE_DATE), -1),
      );
    });

    it('should go to start of next month when clicking on the Next Month button', async () => {
      const onVisibleDateChange = vi.fn();

      const { user } = render(
        <EventCalendar
          events={[]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          onVisibleDateChange={onVisibleDateChange}
          view="month"
        />,
      );

      const toolbar = withinEventCalendarToolbar();
      // eslint-disable-next-line testing-library/prefer-screen-queries -- scoped query within toolbar
      await user.click(toolbar.getByRole('button', { name: /next month/i }));
      expect(onVisibleDateChange.mock.lastCall?.[0]).toEqualDateTime(
        addMonths(startOfMonth(DEFAULT_TESTING_VISIBLE_DATE), 1),
      );
    });
  });

  describe('aria semantics', () => {
    it('should mark only the cell of today with aria-current="date"', () => {
      render(
        <EventCalendarProvider {...standaloneDefaults}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const currentElements = document.querySelectorAll('[aria-current]');
      expect(currentElements.length).to.equal(1);
      expect(currentElements[0]).to.have.attribute('role', 'gridcell');
      expect(
        currentElements[0].querySelector(`.${eventCalendarClasses.monthViewCellNumber}`),
      ).to.have.text('May 1');
      expect(currentElements[0]).to.have.attribute('aria-current', 'date');
      expect(currentElements[0]).to.have.attribute('data-current');
    });

    it('should set aria-rowcount and aria-colcount on the grid root and aria indexes on cells', () => {
      render(
        <EventCalendarProvider {...standaloneDefaults}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const grid = screen.getByRole('grid');
      expect(grid.getAttribute('aria-colcount')).to.equal('7');
      const rowCountAttr = Number(grid.getAttribute('aria-rowcount'));
      expect(rowCountAttr).to.be.greaterThan(1);

      const headerRow = within(grid)
        .getAllByRole('row')
        .find((row) => row.getAttribute('aria-rowindex') === '1');
      expect(headerRow).not.to.equal(undefined);

      const headerCells = within(headerRow!).getAllByRole('columnheader');
      expect(headerCells.length).to.equal(7);
      headerCells.forEach((cell, i) => {
        expect(cell.getAttribute('aria-colindex')).to.equal(String(i + 1));
      });

      const dataRows = within(grid)
        .getAllByRole('row')
        .filter((row) => row.getAttribute('aria-rowindex') !== '1');
      dataRows.forEach((row, weekIdx) => {
        expect(row.getAttribute('aria-rowindex')).to.equal(String(weekIdx + 2));
        const dayCells = within(row).getAllByRole('gridcell');
        dayCells.forEach((cell, dayIdx) => {
          expect(cell.getAttribute('aria-colindex')).to.equal(String(dayIdx + 1));
        });
      });
    });

    it('should keep aria-colcount=7 when showWeekNumber=true and reference the week number via aria-labelledby', () => {
      render(
        <EventCalendarProvider
          {...standaloneDefaults}
          defaultPreferences={{ showWeekNumber: true }}
        >
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const grid = screen.getByRole('grid');
      expect(grid.getAttribute('aria-colcount')).to.equal('7');

      const headerRow = within(grid)
        .getAllByRole('row')
        .find((row) => row.getAttribute('aria-rowindex') === '1');
      const headerCells = within(headerRow!).getAllByRole('columnheader');
      expect(headerCells.length).to.equal(7);
      headerCells.forEach((cell, i) => {
        expect(cell.getAttribute('aria-colindex')).to.equal(String(i + 1));
      });

      const weekNumberLabels = document.querySelectorAll<HTMLElement>(
        `.${eventCalendarClasses.monthViewWeekNumberCell}`,
      );
      expect(
        within(grid).getByRole('gridcell', { name: /^Thursday, May 1, .* Week 18$/ }),
      ).not.to.equal(null);
      expect(weekNumberLabels.length).to.be.greaterThan(0);
      weekNumberLabels.forEach((label) => {
        expect(label.getAttribute('aria-hidden')).to.equal('true');
        expect(label.getAttribute('role')).to.equal(null);
        expect(label.id).to.have.length.greaterThan(0);
      });

      const dataRows = within(grid)
        .getAllByRole('row')
        .filter((row) => row.getAttribute('aria-rowindex') !== '1');
      dataRows.forEach((row, weekIdx) => {
        const dayCells = within(row).getAllByRole('gridcell');
        expect(dayCells.length).to.equal(7);
        dayCells.forEach((cell, dayIdx) => {
          expect(cell.getAttribute('aria-colindex')).to.equal(String(dayIdx + 1));
          const labelledBy = cell.getAttribute('aria-labelledby') ?? '';
          expect(labelledBy.split(' ')).to.include(weekNumberLabels[weekIdx].id);
        });
      });
    });
  });

  describe('weekend of the date locale', () => {
    function getDataRows() {
      return within(screen.getByRole('grid'))
        .getAllByRole('row')
        .filter((row) => row.getAttribute('aria-rowindex') !== '1');
    }

    function getHeaderTexts() {
      return screen.getAllByRole('columnheader').map((header) => header.textContent);
    }

    function formatWeekdays(dateLocale: string, dates: string[]) {
      const formatter = new Intl.DateTimeFormat(dateLocale, { weekday: 'short', timeZone: 'UTC' });
      return dates.map((date) => formatter.format(new Date(date)));
    }

    function renderMonthView(dateLocale: string, showWeekends: boolean) {
      render(
        <EventCalendarProvider
          {...standaloneDefaults}
          dateLocale={dateLocale}
          defaultPreferences={{ showWeekends }}
        >
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );
    }

    it('should mark Saturday and Sunday as the weekend in the United States', () => {
      renderMonthView('en-US', true);

      // The weeks start on Sunday.
      getDataRows().forEach((row) => {
        const cells = within(row).getAllByRole('gridcell');
        expect(cells.map((cell) => cell.hasAttribute('data-weekend'))).to.deep.equal([
          true,
          false,
          false,
          false,
          false,
          false,
          true,
        ]);
      });
    });

    it('should mark Friday and Saturday as the weekend in Saudi Arabia', () => {
      renderMonthView('ar-SA', true);

      // The weeks start on Sunday.
      getDataRows().forEach((row) => {
        const cells = within(row).getAllByRole('gridcell');
        expect(cells.map((cell) => cell.hasAttribute('data-weekend'))).to.deep.equal([
          false,
          false,
          false,
          false,
          false,
          true,
          true,
        ]);
      });
    });

    it('should hide Friday and Saturday in Saudi Arabia when showWeekends=false', () => {
      renderMonthView('ar-SA', false);

      expect(screen.getByRole('grid')).to.have.attribute('aria-colcount', '5');
      getDataRows().forEach((row) => {
        const cells = within(row).getAllByRole('gridcell');
        expect(cells.length).to.equal(5);
        cells.forEach((cell) => expect(cell).not.to.have.attribute('data-weekend'));
      });
      // From Sunday, April 27th to Thursday, May 1st, 2025.
      expect(getHeaderTexts()).to.deep.equal(
        formatWeekdays('ar-SA', [
          '2025-04-27',
          '2025-04-28',
          '2025-04-29',
          '2025-04-30',
          '2025-05-01',
        ]),
      );
    });

    it('should keep 6 days per week when the weekend has one day and showWeekends=false', () => {
      // Iran: the weeks start on Saturday, and the weekend is Friday only.
      renderMonthView('fa-IR', false);

      expect(screen.getByRole('grid')).to.have.attribute('aria-colcount', '6');
      getDataRows().forEach((row) => {
        expect(within(row).getAllByRole('gridcell').length).to.equal(6);
      });
      // From Saturday, April 26th to Thursday, May 1st, 2025.
      expect(getHeaderTexts()).to.deep.equal(
        formatWeekdays('fa-IR', [
          '2025-04-26',
          '2025-04-27',
          '2025-04-28',
          '2025-04-29',
          '2025-04-30',
          '2025-05-01',
        ]),
      );
    });
  });

  describe('weekStartsOn preference', () => {
    it('should start each week row on Monday when weekStartsOn=1', () => {
      // May 2025: With weekStartsOn=1 the first week row starts on Monday Apr 28.
      // All week rows must have exactly 7 cells and the first cell of each row must be a Monday.
      render(
        <EventCalendarProvider {...standaloneDefaults} defaultPreferences={{ weekStartsOn: 1 }}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      const grid = screen.getByRole('grid');
      const dataRows = within(grid)
        .getAllByRole('row')
        .filter((row) => row.getAttribute('aria-rowindex') !== '1');

      // Every row must have exactly 7 gridcells — not 6 (the old getWeekNumber bug) — and end
      // on the Saturday and Sunday of the weekend of the United States.
      dataRows.forEach((row) => {
        const cells = within(row).getAllByRole('gridcell');
        expect(cells.map((cell) => cell.hasAttribute('data-weekend'))).to.deep.equal([
          false,
          false,
          false,
          false,
          false,
          true,
          true,
        ]);
      });
    });

    it('should end on the week of the last day of the month when the timezone skips that day', () => {
      // Pacific/Kiritimati skipped Saturday, December 31st, 1994, the last day of its week.
      render(
        <EventCalendar
          events={[]}
          view="month"
          visibleDate={new Date('1994-12-15T00:00:00Z')}
          displayTimezone="Pacific/Kiritimati"
        />,
      );

      const cellNumbers = document.querySelectorAll(
        `.${eventCalendarClasses.monthView} .${eventCalendarClasses.monthViewCellNumber}`,
      );
      expect(cellNumbers[cellNumbers.length - 1]).to.have.text('30');
    });

    // Browsers cannot change their timezone through process.env.TZ.
    it.skipIf(!isJSDOM)(
      'should fill an event on two days of the display timezone, whatever the timezone of the system',
      () => {
        // Pacific/Apia skipped December 30th, 2011.
        setSystemTimezone('Pacific/Apia');
        const event = EventBuilder.new()
          .title('Trip')
          .span('2011-12-30T15:00:00Z', '2011-12-31T15:00:00Z')
          .build();

        render(
          <EventCalendar
            events={[event]}
            view="month"
            visibleDate={new Date('2011-12-15T00:00:00Z')}
            displayTimezone="America/New_York"
          />,
        );

        // The day after the first one only holds the space of the event.
        const variants = getAllEventsByTitle('Trip').map((part) =>
          part.getAttribute('data-variant'),
        );
        expect(variants).to.deep.equal(['filled', 'invisible']);
      },
    );

    it('should display correct ISO week numbers when weekStartsOn=1 and showWeekNumber=true', () => {
      // May 2025 week 1 starts Mon Apr 28.
      // ISO week containing May 1 (Thu) = week 18.
      render(
        <EventCalendarProvider
          {...standaloneDefaults}
          defaultPreferences={{ weekStartsOn: 1, showWeekNumber: true }}
        >
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );

      // ISO week 18 of 2025: Mon Apr 28 – Sun May 4 (contains May 1).
      // The week number label for that row must be "18".
      const weekLabels = screen
        .getAllByRole('row')
        .filter((row) => row.getAttribute('aria-rowindex') !== '1')
        .map((row) => {
          const label = row.querySelector('[aria-hidden="true"]');
          return label ? label.textContent : null;
        })
        .filter(Boolean);

      expect(weekLabels[0]).to.equal('18');
    });
  });
  describe('keyboard navigation', () => {
    function renderMonthView(
      props: Partial<React.ComponentProps<typeof EventCalendarProvider>> = {},
    ) {
      return render(
        <EventCalendarProvider {...standaloneDefaults} {...props}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
        </EventCalendarProvider>,
      );
    }

    function getCell(name: RegExp) {
      return screen.getByRole('gridcell', { name });
    }

    it("should make today's cell the single tab stop", () => {
      renderMonthView();

      const tabbableCells = screen
        .getAllByRole('gridcell')
        .filter((cell) => cell.getAttribute('tabindex') === '0');
      expect(tabbableCells).to.deep.equal([getCell(/May 1,/)]);
    });

    function getTabStops() {
      return screen
        .getAllByRole('gridcell')
        .filter((cell) => cell.getAttribute('tabindex') === '0');
    }

    it('should make the first day of the visible month the tab stop when today is not visible', () => {
      renderMonthView({ visibleDate: new Date('2025-06-15T00:00:00Z') });

      expect(getTabStops()).to.deep.equal([getCell(/June 1,/)]);
    });

    it('should make the first visible day of the month the tab stop when the 1st is hidden', () => {
      // November 1st, 2025 is a Saturday.
      renderMonthView({
        visibleDate: new Date('2025-11-15T00:00:00Z'),
        defaultPreferences: { showWeekends: false },
      });

      expect(getTabStops()).to.deep.equal([getCell(/November 3,/)]);
    });

    it('should keep the tab stop when the visible date changes within the month', () => {
      const { setProps } = renderMonthView({ visibleDate: new Date('2025-05-01T00:00:00Z') });

      act(() => {
        getCell(/May 20,/).focus();
      });
      act(() => {
        (document.activeElement as HTMLElement).blur();
      });
      setProps({ visibleDate: new Date('2025-05-15T00:00:00Z') });

      expect(getTabStops()).to.deep.equal([getCell(/May 20,/)]);
    });

    it('should reset the tab stop when moving to another month', () => {
      const { setProps } = renderMonthView({ visibleDate: new Date('2025-05-01T00:00:00Z') });

      act(() => {
        getCell(/May 20,/).focus();
      });
      // Moved from the toolbar, outside of the grid.
      act(() => {
        (document.activeElement as HTMLElement).blur();
      });
      setProps({ visibleDate: new Date('2025-06-15T00:00:00Z') });

      expect(getTabStops()).to.deep.equal([getCell(/June 1,/)]);
    });

    it('should keep the tab stop when the current day changes', () => {
      let store!: AnyEventCalendarStore;
      render(
        <EventCalendarProvider {...standaloneDefaults}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext as any}
            onMount={(s) => {
              store = s;
            }}
          />
        </EventCalendarProvider>,
      );

      act(() => {
        getCell(/May 20,/).focus();
      });
      act(() => {
        (document.activeElement as HTMLElement).blur();
      });
      act(() => {
        store.set('nowTimestamp', Date.parse('2025-05-02T00:00:00Z'));
      });

      expect(getTabStops()).to.deep.equal([getCell(/May 20,/)]);
    });

    it('should name each cell with its date and its number of events', () => {
      renderMonthView({
        events: [EventBuilder.new().singleDay('2025-05-01T09:00:00Z').title('Meeting').build()],
      });

      expect(getCell(/^Thursday, May 1, has 1 event$/)).not.to.equal(null);
      expect(getCell(/^Friday, May 2, has no events$/)).not.to.equal(null);
    });

    it('should leave the number of events out of the cell names while loading', () => {
      let store: AnyEventCalendarStore | null = null;
      render(
        <EventCalendarProvider {...standaloneDefaults}>
          <EventDialogProvider>
            <MonthView />
          </EventDialogProvider>
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext as any}
            onMount={(s) => {
              store = s;
            }}
          />
        </EventCalendarProvider>,
      );

      act(() => {
        store!.set('isLoading', true);
      });

      expect(getCell(/^Friday, May 2$/)).not.to.equal(null);
    });

    it('should move through the day number button, the events and the "+N more" button', async () => {
      const { user } = renderMonthView({ events: manyEvents });
      // How many events fit depends on the height of the cell.
      await absorbObserverFrames();
      const cell = getCell(/May 1,/);

      act(() => {
        cell.focus();
      });
      await user.keyboard('{Enter}');

      const items = within(cell).getAllByRole('button');
      expect(items[0]).toHaveAccessibleName('Go to May 1');
      expect(items[items.length - 1].textContent).to.match(/more/i);
      expect(document.activeElement).to.equal(items[0]);
      for (const item of items.slice(1)) {
        // eslint-disable-next-line no-await-in-loop
        await user.keyboard('{ArrowDown}');
        expect(document.activeElement).to.equal(item);
      }

      // Wraps to the first item.
      await user.keyboard('{ArrowDown}');
      expect(document.activeElement).to.equal(items[0]);

      await user.keyboard('{Escape}');
      expect(cell).toHaveFocus();
    });

    it('should reach a multi-day event from a later day it covers', async () => {
      const onEventEditingStart = vi.fn((_occurrence: any, eventDetails: any) =>
        eventDetails.cancel(),
      );
      const { user } = renderMonthView({
        onEventEditingStart,
        events: [
          EventBuilder.new()
            .span('2025-05-05T09:00:00Z', '2025-05-07T17:00:00Z')
            .title('Conference')
            .build(),
        ],
      });
      const cell = getCell(/May 6, has 1 event$/);

      act(() => {
        cell.focus();
      });
      await user.keyboard('{Enter}{ArrowDown}');
      expect(document.activeElement).to.equal(screen.getByRole('button', { name: /^Conference,/ }));

      // The event is rendered in the cell of May 5, but C creates in the entered cell.
      await user.keyboard('c');
      expect(onEventEditingStart.mock.lastCall?.[1].reason).to.equal('creation');
      expect(onEventEditingStart.mock.lastCall?.[0].start.milliseconds).to.equal(
        new Date('2025-05-06T00:00:00Z').getTime(),
      );

      await user.keyboard('{Escape}');
      expect(cell).toHaveFocus();
    });

    it('should move to the same day of the next and the previous month with Page Down and Page Up', async () => {
      const { user } = renderMonthView();

      act(() => {
        getCell(/May 15,/).focus();
      });
      await user.keyboard('{PageDown}');

      const june15 = getCell(/June 15,/);
      expect(june15).toHaveFocus();
      expect(june15).to.have.attribute('tabindex', '0');

      await user.keyboard('{PageUp}{PageUp}');
      expect(getCell(/April 15,/)).toHaveFocus();
    });

    it('should move to the last day of a shorter month with Page Down', async () => {
      const { user } = renderMonthView({ defaultVisibleDate: new Date('2025-01-15T12:00:00Z') });

      act(() => {
        getCell(/January 31,/).focus();
      });
      await user.keyboard('{PageDown}');

      expect(getCell(/February 28,/)).toHaveFocus();
    });

    it('should move to the same day of the displayed month with Page Down from a day of the next month', async () => {
      const { user } = renderMonthView({ defaultVisibleDate: new Date('2025-03-15T12:00:00Z') });

      act(() => {
        getCell(/April 5,/).focus();
      });
      await user.keyboard('{PageDown}');

      expect(screen.getByRole('grid')).to.have.attribute(
        'aria-label',
        'April 2025, events calendar',
      );
      expect(getCell(/April 5,/)).toHaveFocus();
    });

    it('should move to the same day of the displayed month with Page Down from a day of the previous month', async () => {
      const { user } = renderMonthView();

      act(() => {
        getCell(/April 30,/).focus();
      });
      await user.keyboard('{PageDown}');

      expect(getCell(/June 30,/)).toHaveFocus();
    });

    it('should move to the last visible day with Page Down when the end of the month is hidden', async () => {
      const { user } = renderMonthView({
        defaultVisibleDate: new Date('2026-01-15T12:00:00Z'),
        defaultPreferences: { showWeekends: false },
      });

      act(() => {
        getCell(/January 30,/).focus();
      });
      await user.keyboard('{PageDown}');

      expect(getCell(/February 27,/)).toHaveFocus();
    });

    function ControlledMonthView() {
      const [visibleDate, setVisibleDate] = React.useState(() => new Date('2025-03-15T12:00:00Z'));
      return (
        <React.Fragment>
          <button type="button">Outside</button>
          <EventCalendarProvider
            {...standaloneDefaults}
            visibleDate={visibleDate}
            onVisibleDateChange={(date) => {
              setTimeout(() => setVisibleDate(date), 50);
            }}
          >
            <EventDialogProvider>
              <MonthView />
            </EventDialogProvider>
          </EventCalendarProvider>
        </React.Fragment>
      );
    }

    it('should move the focus with Page Down when the controlled visible date is updated later', async () => {
      const { user } = render(<ControlledMonthView />);

      act(() => {
        getCell(/March 15,/).focus();
      });
      await user.keyboard('{PageDown}');

      await waitFor(() => {
        expect(getCell(/April 15,/)).toHaveFocus();
      });
    });

    it('should not take the focus back when it left the grid before the visible date is updated', async () => {
      const { user } = render(<ControlledMonthView />);
      const outside = screen.getByRole('button', { name: 'Outside' });

      act(() => {
        getCell(/March 15,/).focus();
      });
      await user.keyboard('{PageDown}');
      act(() => {
        outside.focus();
      });

      await waitFor(() => {
        expect(getCell(/April 15,/)).not.to.equal(null);
      });
      expect(outside).toHaveFocus();
    });

    it('should keep the focus on the cell when the change of month is canceled', async () => {
      const { user } = renderMonthView({
        onVisibleDateChange: (_date, eventDetails) => eventDetails.cancel(),
      });
      const cell = getCell(/May 15,/);

      act(() => {
        cell.focus();
      });
      await user.keyboard('{PageDown}');

      expect(cell).toHaveFocus();
    });

    it('should not move the focus when the visible date changes after a canceled Page Down', async () => {
      const { user, setProps } = renderMonthView({
        visibleDate: new Date('2025-05-15T12:00:00Z'),
      });

      act(() => {
        getCell(/May 15,/).focus();
      });
      await user.keyboard('{PageDown}');
      // For example a click on an area that can't be focused.
      await act(async () => {
        (document.activeElement as HTMLElement).blur();
      });
      setProps({ visibleDate: new Date('2025-08-15T12:00:00Z') });

      expect(getCell(/August 15,/)).not.to.equal(null);
      expect(document.body).toHaveFocus();
    });

    it('should name each row of the grid', () => {
      renderMonthView();

      expect(screen.getAllByRole('row').map((row) => row.getAttribute('aria-label'))).to.deep.equal(
        ['Days', 'Week 18', 'Week 19', 'Week 20', 'Week 21', 'Week 22'],
      );
    });

    it('should name the grid with the visible month', () => {
      renderMonthView();

      expect(screen.getByRole('grid')).toHaveAccessibleName('May 2025, events calendar');
    });

    it('should name the dialog of a new event with its day', async () => {
      const { user } = renderMonthView();
      const cell = getCell(/May 2,/);

      act(() => {
        cell.focus();
      });
      await user.keyboard('c');

      expect(await screen.findByRole('dialog')).toHaveAccessibleName('New event, Friday, May 2');
    });

    it('should do nothing on Enter in an empty cell without items', async () => {
      const { user } = renderMonthView({
        events: [],
        views: ['month'],
        defaultView: 'month',
        readOnly: true,
      });
      const cell = getCell(/May 2, has no events$/);

      act(() => {
        cell.focus();
      });
      await user.keyboard('{Enter}');

      expect(cell).toHaveFocus();
    });
  });
});
