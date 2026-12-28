import * as React from 'react';
import { act, screen } from '@mui/internal-test-utils';
import { createSchedulerRenderer } from 'test/utils/scheduler';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import type { EventCalendarActions } from '@mui/x-scheduler/event-calendar';
import { vi, describe, it, expect } from 'vitest';

describe('EventCalendar - actionsRef', () => {
  const { renderSettled } = createSchedulerRenderer({ clockConfig: new Date('2025-05-26') });

  it('should set the visible date and report an imperative action', async () => {
    const actionsRef = React.createRef<EventCalendarActions>();
    const onVisibleDateChange = vi.fn();

    await renderSettled(
      <EventCalendar
        actionsRef={actionsRef}
        events={[]}
        defaultView="day"
        onVisibleDateChange={onVisibleDateChange}
      />,
    );

    const visibleDate = new Date('2025-06-10T12:00:00Z');
    act(() => {
      actionsRef.current!.setVisibleDate(visibleDate);
    });

    expect(screen.getByRole('columnheader', { name: 'Tuesday, June 10' })).not.to.equal(null);
    expect(onVisibleDateChange).toHaveBeenCalledOnce();
    expect(onVisibleDateChange.mock.calls[0][0]).to.equal(visibleDate);
    expect(onVisibleDateChange.mock.calls[0][1].reason).to.equal('imperative-action');
  });

  it('should set the ref back to null when the calendar unmounts', async () => {
    const actionsRef = React.createRef<EventCalendarActions>();

    const { unmount } = await renderSettled(<EventCalendar actionsRef={actionsRef} events={[]} />);
    expect(actionsRef.current).not.to.equal(null);

    unmount();
    expect(actionsRef.current).to.equal(null);
  });

  it('should navigate the mounted calendar after a keyed remount', async () => {
    const actionsRef = React.createRef<EventCalendarActions>();

    const { rerender } = await renderSettled(
      <EventCalendar key="first" actionsRef={actionsRef} events={[]} defaultView="day" />,
    );
    rerender(<EventCalendar key="second" actionsRef={actionsRef} events={[]} defaultView="day" />);

    act(() => {
      actionsRef.current!.setVisibleDate(new Date('2025-06-10T12:00:00Z'));
    });

    expect(screen.getByRole('columnheader', { name: 'Tuesday, June 10' })).not.to.equal(null);
  });
});
