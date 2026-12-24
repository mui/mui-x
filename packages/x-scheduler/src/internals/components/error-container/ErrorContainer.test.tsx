import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { EventCalendarStore } from '@mui/x-scheduler-internals/use-event-calendar';
import { createSchedulerRenderer } from 'test/utils/scheduler';
import { isJSDOM } from 'test/utils/skipIf';
import { EVENT_CALENDAR_DEFAULT_LOCALE_TEXT } from '../../constants/defaultLocaleText';
import { eventCalendarClasses } from '../../../event-calendar/eventCalendarClasses';
import { SharedComponentsStyledContext } from '../SharedComponentsStyledContext';
import { ErrorContainer } from './ErrorContainer';

describe('<ErrorContainer />', () => {
  const { render } = createSchedulerRenderer();

  function renderContainer() {
    const store = new EventCalendarStore({ events: [] });
    render(
      <div data-testid="page">
        <SchedulerStoreContext.Provider value={store as any}>
          <SharedComponentsStyledContext.Provider
            value={{
              classes: eventCalendarClasses,
              localeText: EVENT_CALENDAR_DEFAULT_LOCALE_TEXT,
            }}
          >
            <ErrorContainer />
          </SharedComponentsStyledContext.Provider>
        </SchedulerStoreContext.Provider>
      </div>,
    );
    return { store };
  }

  it('should add the errors again once the modal that hid them closes', async () => {
    const { store } = renderContainer();
    screen.getByTestId('page').setAttribute('aria-hidden', 'true');
    await act(async () => {
      store.pushUserFacingError({ code: 'somethingWentWrongError' });
    });
    const hiddenAlert = screen.getByRole('alert', { hidden: true });
    await act(async () => {
      screen.getByTestId('page').removeAttribute('aria-hidden');
    });
    await waitFor(() => expect(screen.getByRole('alert')).not.to.equal(hiddenAlert));
  });

  it('should only be a group for screen readers when there are errors', async () => {
    const { store } = renderContainer();
    expect(screen.queryByRole('group')).to.equal(null);
    await act(async () => {
      store.pushUserFacingError({ code: 'somethingWentWrongError' });
    });
    expect(screen.getByRole('group', { name: 'Errors' })).not.to.equal(null);
  });

  // jsdom has no layout.
  it.skipIf(isJSDOM)('should show a long reason of the data source in full', async () => {
    const { store } = renderContainer();
    const reason = 'The room is not available at that time. '.repeat(12).trim();
    await act(async () => {
      store.pushUserFacingError({ code: 'changeRejectedError', params: { messages: [reason] } });
    });
    const message = screen.getByText(reason);
    expect(message.scrollHeight).to.equal(message.clientHeight);
  });
});
