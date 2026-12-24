import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { EventCalendarStore } from '@mui/x-scheduler-internals/use-event-calendar';
import { createSchedulerRenderer } from 'test/utils/scheduler';
import { EVENT_CALENDAR_DEFAULT_LOCALE_TEXT } from '../../constants/defaultLocaleText';
import { eventCalendarClasses } from '../../../event-calendar/eventCalendarClasses';
import { SharedComponentsStyledContext } from '../SharedComponentsStyledContext';
import { ErrorContainer } from './ErrorContainer';

describe('<ErrorContainer />', () => {
  const { render } = createSchedulerRenderer();

  it('should add the errors again once the modal that hid them closes', async () => {
    const store = new EventCalendarStore({ events: [] });
    render(
      <div data-testid="page" aria-hidden="true">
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
    await act(async () => {
      store.pushUserFacingError({ code: 'somethingWentWrongError' });
    });
    const hiddenAlert = screen.getByRole('alert', { hidden: true });
    await act(async () => {
      screen.getByTestId('page').removeAttribute('aria-hidden');
    });
    await waitFor(() => expect(screen.getByRole('alert')).not.to.equal(hiddenAlert));
  });
});
