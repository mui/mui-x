import { createTheme, ThemeProvider } from '@mui/material/styles';
import { act } from '@mui/internal-test-utils';
import type { AnyEventCalendarStore } from 'test/utils/scheduler';
import { createSchedulerRenderer, EventBuilder, SchedulerStoreRunner } from 'test/utils/scheduler';
import { EventCalendar, eventCalendarClasses } from '@mui/x-scheduler/event-calendar';
import { MonthView } from '@mui/x-scheduler/month-view';
import { WeekView } from '@mui/x-scheduler/week-view';
import type {
  EventSurfaceType,
  SchedulerOccurrencePlaceholderCreation,
} from '@mui/x-scheduler-internals/models';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import { vi, describe, it, expect } from 'vitest';
import { EventCalendarProvider } from '../../internals/components/EventCalendarProvider';
import { EventDialogProvider } from '../../internals/components/event-dialog';

describe('EventCalendar - Rendering', () => {
  const { renderSettled } = createSchedulerRenderer({ clockConfig: new Date('2025-05-26') });

  const events = [
    EventBuilder.new().title('Timed').singleDay('2025-05-27T08:00:00Z').build(),
    EventBuilder.new().title('All day').span('2025-05-27', '2025-05-28', { allDay: true }).build(),
  ];

  // The theme overrides run each time a component of the calendar renders, whatever its slot.
  function createEventRenderSpy() {
    const onEventRender = vi.fn();
    const handleRender = ({ className = '' }: { className?: string }) => {
      const classNames = className.split(' ');
      if (
        classNames.includes(eventCalendarClasses.timeGridEvent) ||
        classNames.includes(eventCalendarClasses.dayGridEvent)
      ) {
        onEventRender(className);
      }
      return {};
    };
    const theme = createTheme({
      components: { MuiEventCalendar: { styleOverrides: { root: handleRender } } },
    });
    return { onEventRender, theme };
  }

  it.each(['week', 'month'] as const)(
    'should not re-render the events when the parent of the %s view re-renders',
    async (view) => {
      const { onEventRender, theme } = createEventRenderSpy();
      const createCalendar = () => (
        <EventCalendar events={events} defaultView={view} onEventsChange={() => {}} />
      );
      const { setProps } = await renderSettled(
        <ThemeProvider theme={theme}>{createCalendar()}</ThemeProvider>,
      );
      expect(onEventRender).toHaveBeenCalled();
      onEventRender.mockClear();

      setProps({ children: createCalendar() });

      expect(onEventRender).not.toHaveBeenCalled();
    },
  );

  it.each<{
    name: string;
    View: React.ComponentType;
    surfaceType: EventSurfaceType;
    placeholderClass: string;
  }>([
    {
      name: 'a time column',
      View: WeekView,
      surfaceType: 'time-grid',
      placeholderClass: eventCalendarClasses.timeGridEventPlaceholder,
    },
    {
      name: 'an all-day cell',
      View: WeekView,
      surfaceType: 'day-grid',
      placeholderClass: eventCalendarClasses.dayGridEventPlaceholder,
    },
    {
      name: 'a month cell',
      View: MonthView,
      surfaceType: 'day-grid',
      placeholderClass: eventCalendarClasses.dayGridEventPlaceholder,
    },
  ])(
    'should not re-render the events of $name when a placeholder moves in it',
    async ({ View, surfaceType, placeholderClass }) => {
      const { onEventRender, theme } = createEventRenderSpy();
      let store: AnyEventCalendarStore;
      const placeholder: SchedulerOccurrencePlaceholderCreation = {
        type: 'creation',
        surfaceType,
        start: Date.parse('2025-05-27T12:00:00Z'),
        end: Date.parse('2025-05-27T13:00:00Z'),
        resourceId: null,
      };
      await renderSettled(
        <ThemeProvider theme={theme}>
          <EventCalendarProvider events={events}>
            <EventDialogProvider>
              <View />
            </EventDialogProvider>
            <SchedulerStoreRunner<AnyEventCalendarStore>
              context={SchedulerStoreContext}
              onMount={(mountedStore) => {
                store = mountedStore;
              }}
            />
          </EventCalendarProvider>
        </ThemeProvider>,
      );
      act(() => {
        store.setOccurrencePlaceholder(placeholder);
      });
      expect(document.querySelector(`.${placeholderClass}`)).not.to.equal(null);
      expect(onEventRender).toHaveBeenCalled();
      onEventRender.mockClear();

      act(() => {
        store.setOccurrencePlaceholder({
          ...placeholder,
          end: Date.parse('2025-05-27T14:00:00Z'),
        });
      });

      expect(onEventRender).not.toHaveBeenCalled();
    },
  );
});
