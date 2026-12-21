import * as React from 'react';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { CalendarGrid } from '@mui/x-scheduler-internals/calendar-grid';
import { EventCalendarProvider } from '@mui/x-scheduler-internals/event-calendar-provider';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import type { AnyEventCalendarStore } from 'test/utils/scheduler';
import {
  createSchedulerRenderer,
  describeConformance,
  mockElementBounds,
  SchedulerStoreRunner,
} from 'test/utils/scheduler';
import { describe, it, expect } from 'vitest';
import { BaseTemporal, toPlainDate } from '@mui/x-scheduler-internals/internals';

describe('<CalendarGrid.TimeColumn />', () => {
  const { render } = createSchedulerRenderer();

  const plainDate = toPlainDate(Date.now(), 'default');

  function TimeColumnWrapper({
    children,
    ...providerProps
  }: { children: React.ReactNode } & Partial<React.ComponentProps<typeof EventCalendarProvider>>) {
    return (
      <EventCalendarProvider events={[]} {...providerProps}>
        <CalendarGrid.Root>{children}</CalendarGrid.Root>
      </EventCalendarProvider>
    );
  }

  describeConformance(<CalendarGrid.TimeColumn value={plainDate} />, () => ({
    refInstanceof: window.HTMLDivElement,
    render: (node) => render(<TimeColumnWrapper>{node}</TimeColumnWrapper>),
  }));

  describe('pointer interactions', () => {
    it('should start a creation on the previous half hour of the wall clock of the display timezone', () => {
      let store: AnyEventCalendarStore | null = null;
      // Asia/Kathmandu is 5:45 ahead of UTC, so its half hours aren't the half hours of UTC.
      const timezone = 'Asia/Kathmandu';

      render(
        <TimeColumnWrapper displayTimezone={timezone}>
          {/* July 3rd starts at 18:15 UTC on July 2nd in Kathmandu. */}
          <CalendarGrid.TimeColumn value={BaseTemporal.PlainDate.from('2025-07-03')} />
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext as any}
            onMount={(s) => {
              store = s;
            }}
          />
        </TimeColumnWrapper>,
      );

      const cell = screen.getByRole('gridcell');
      // 1px per minute of the day.
      mockElementBounds(cell, { top: 0, height: 24 * 60 });
      fireEvent.click(cell, { clientY: 10 * 60 + 47 });

      expect(store!.state.occurrencePlaceholder?.type).to.equal('creation');
      expect(new Date(store!.state.occurrencePlaceholder!.start).toISOString()).to.equal(
        '2025-07-03T04:45:00.000Z', // 10:30 in Kathmandu
      );
    });

    it('should end a creation after the duration of the `eventCreation` prop in its unit', () => {
      let store: AnyEventCalendarStore | null = null;

      render(
        <TimeColumnWrapper
          displayTimezone="Europe/Paris"
          eventCreation={{ duration: 1, durationUnit: 'day' }}
        >
          {/* Europe/Paris falls back from 03:00 to 02:00 on October 25th, 2026. */}
          <CalendarGrid.TimeColumn value={BaseTemporal.PlainDate.from('2026-10-24')} />
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext as any}
            onMount={(s) => {
              store = s;
            }}
          />
        </TimeColumnWrapper>,
      );

      const cell = screen.getByRole('gridcell');
      mockElementBounds(cell, { top: 0, height: 24 * 60 });
      fireEvent.click(cell, { clientY: 10 * 60 });

      const placeholder = store!.state.occurrencePlaceholder!;
      expect(new Date(placeholder.start).toISOString()).to.equal('2026-10-24T08:00:00.000Z');
      // 10:00 on the next day, 25 hours later.
      expect(new Date(placeholder.end).toISOString()).to.equal('2026-10-25T09:00:00.000Z');
    });
  });

  describe('keyboard interactions', () => {
    it('should end a creation on C after the duration of the `eventCreation` prop in its unit', async () => {
      let store: AnyEventCalendarStore | null = null;

      const { user } = render(
        <TimeColumnWrapper eventCreation={{ duration: 2, durationUnit: 'hour' }}>
          <CalendarGrid.TimeColumn value={plainDate} />
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext as any}
            onMount={(s) => {
              store = s;
            }}
          />
        </TimeColumnWrapper>,
      );

      act(() => {
        screen.getByRole('gridcell').focus();
      });
      await user.keyboard('c');

      const placeholder = store!.state.occurrencePlaceholder!;
      expect(placeholder.end - placeholder.start).to.equal(2 * 3_600_000);
    });

    it('should create a timed event placeholder on C', async () => {
      let store: AnyEventCalendarStore | null = null;

      const { user } = render(
        <TimeColumnWrapper>
          <CalendarGrid.TimeColumn value={plainDate} />
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext as any}
            onMount={(s) => {
              store = s;
            }}
          />
        </TimeColumnWrapper>,
      );

      const cell = screen.getByRole('gridcell');
      // Focus without clicking, so the key press is the only creation trigger.
      act(() => {
        cell.focus();
      });
      expect(store!.state.occurrencePlaceholder).to.equal(null);
      await user.keyboard('c');

      expect(store!.state.occurrencePlaceholder).not.to.equal(null);
      expect(store!.state.occurrencePlaceholder?.type).to.equal('creation');
      expect(store!.state.occurrencePlaceholder?.surfaceType).to.equal('time-grid');
    });

    it('should not create an event on C when eventCreation is false', async () => {
      let store: AnyEventCalendarStore | null = null;

      const { user } = render(
        <TimeColumnWrapper eventCreation={false}>
          <CalendarGrid.TimeColumn value={plainDate} />
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext as any}
            onMount={(s) => {
              store = s;
            }}
          />
        </TimeColumnWrapper>,
      );

      const cell = screen.getByRole('gridcell');
      await user.click(cell);
      await user.keyboard('c');

      expect(store!.state.occurrencePlaceholder).to.equal(null);
    });
  });
});
