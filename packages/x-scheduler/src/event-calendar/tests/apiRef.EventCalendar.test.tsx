import { act, screen } from '@mui/internal-test-utils';
import { createSchedulerRenderer } from 'test/utils/scheduler';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import type { EventCalendarApiRef } from '@mui/x-scheduler/event-calendar';
import { describe, it, expect } from 'vitest';

describe('EventCalendar - apiRef', () => {
  const { render } = createSchedulerRenderer({ clockConfig: new Date('2025-05-26') });

  it('should navigate the mounted calendar after a keyed remount', () => {
    const apiRef: EventCalendarApiRef = { current: undefined };

    const { rerender } = render(
      <EventCalendar key="first" apiRef={apiRef} events={[]} defaultView="day" />,
    );
    rerender(<EventCalendar key="second" apiRef={apiRef} events={[]} defaultView="day" />);

    act(() => {
      apiRef.current!.setVisibleDate!({ visibleDate: new Date('2025-06-10T12:00:00Z') });
    });

    expect(screen.getByRole('columnheader', { name: 'Tuesday, June 10' })).not.to.equal(null);
  });

  it('should fill a ref that was not created with the hook', () => {
    const apiRef: EventCalendarApiRef = { current: {} };

    render(<EventCalendar apiRef={apiRef} events={[]} defaultView="day" />);

    act(() => {
      apiRef.current!.setVisibleDate!({ visibleDate: new Date('2025-06-10T12:00:00Z') });
    });

    expect(screen.getByRole('columnheader', { name: 'Tuesday, June 10' })).not.to.equal(null);
  });
});
