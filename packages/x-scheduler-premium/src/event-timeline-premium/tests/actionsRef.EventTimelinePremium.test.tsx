import * as React from 'react';
import { act } from '@mui/internal-test-utils';
import {
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  ResourceBuilder,
} from 'test/utils/scheduler';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import type { EventTimelinePremiumActions } from '@mui/x-scheduler-premium/event-timeline-premium';
import { vi, describe, it, expect } from 'vitest';

const resource = ResourceBuilder.new().build();

describe('EventTimelinePremium - actionsRef', () => {
  const { renderSettled } = createSchedulerRenderer();

  async function renderTimeline() {
    const actionsRef = React.createRef<EventTimelinePremiumActions>();
    const onVisibleDateChange = vi.fn();
    const view = await renderSettled(
      <EventTimelinePremium
        actionsRef={actionsRef}
        events={[]}
        resources={[resource]}
        defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        onVisibleDateChange={onVisibleDateChange}
      />,
    );
    return { actionsRef, onVisibleDateChange, ...view };
  }

  it('should set the visible date and report an imperative action', async () => {
    const { actionsRef, onVisibleDateChange } = await renderTimeline();

    const visibleDate = new Date('2025-09-10T12:00:00Z');
    act(() => {
      actionsRef.current!.setVisibleDate(visibleDate);
    });

    expect(onVisibleDateChange).toHaveBeenCalledOnce();
    expect(onVisibleDateChange.mock.calls[0][0]).to.equal(visibleDate);
    expect(onVisibleDateChange.mock.calls[0][1].reason).to.equal('imperative-action');
  });

  it('should go to the next visible date', async () => {
    const { actionsRef, onVisibleDateChange } = await renderTimeline();

    act(() => {
      actionsRef.current!.goToNextVisibleDate();
    });

    expect(onVisibleDateChange).toHaveBeenCalledOnce();
    expect(onVisibleDateChange.mock.calls[0][0].getTime()).to.be.greaterThan(
      DEFAULT_TESTING_VISIBLE_DATE.getTime(),
    );
    expect(onVisibleDateChange.mock.calls[0][1].reason).to.equal('imperative-action');
  });

  it('should go to the previous visible date', async () => {
    const { actionsRef, onVisibleDateChange } = await renderTimeline();

    act(() => {
      actionsRef.current!.goToPreviousVisibleDate();
    });

    expect(onVisibleDateChange).toHaveBeenCalledOnce();
    expect(onVisibleDateChange.mock.calls[0][0].getTime()).to.be.lessThan(
      DEFAULT_TESTING_VISIBLE_DATE.getTime(),
    );
    expect(onVisibleDateChange.mock.calls[0][1].reason).to.equal('imperative-action');
  });

  it('should set the ref back to null when the timeline unmounts', async () => {
    const { actionsRef, unmount } = await renderTimeline();
    expect(actionsRef.current).not.to.equal(null);

    unmount();
    expect(actionsRef.current).to.equal(null);
  });
});
