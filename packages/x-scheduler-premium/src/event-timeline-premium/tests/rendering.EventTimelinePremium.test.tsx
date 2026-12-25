import { ThemeProvider, createTheme } from '@mui/material/styles';
import { act } from '@mui/internal-test-utils';
import {
  absorbObserverFrames,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
  ResourceBuilder,
} from 'test/utils/scheduler';
import { isJSDOM } from 'test/utils/skipIf';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { vi, describe, it, expect } from 'vitest';

type GetEventAriaLabel = NonNullable<
  React.ComponentProps<typeof EventTimelinePremium>['getEventAriaLabel']
>;

describe('EventTimelinePremium - Rendering', () => {
  const { renderSettled } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  const theme = createTheme();
  const resource = ResourceBuilder.new().title('Engineering').build();

  // `getEventAriaLabel` runs each time an event renders.
  function createEventRenderSpy() {
    const getEventAriaLabel = vi.fn<GetEventAriaLabel>(({ defaultAriaLabel }) => defaultAriaLabel);
    const getEventIds = () =>
      new Set(getEventAriaLabel.mock.calls.map(([{ occurrence }]) => occurrence.id));
    return { getEventAriaLabel, getEventIds };
  }

  it('should not re-render the rows and their events when the parent re-renders', async () => {
    const { getEventAriaLabel } = createEventRenderSpy();
    const timelineResourceTitle = vi.fn(() => null);
    const slots = { timelineResourceTitle };
    const resources = [resource];
    const events = [
      EventBuilder.new().singleDay('2025-07-03T09:00:00Z').resource(resource).build(),
    ];
    const createTimeline = () => (
      <EventTimelinePremium
        resources={resources}
        events={events}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        getEventAriaLabel={getEventAriaLabel}
        slots={slots}
        onEventsChange={() => {}}
      />
    );
    const { setProps } = await renderSettled(
      <ThemeProvider theme={theme}>{createTimeline()}</ThemeProvider>,
    );
    expect(getEventAriaLabel).toHaveBeenCalled();
    expect(timelineResourceTitle).toHaveBeenCalled();
    getEventAriaLabel.mockClear();
    timelineResourceTitle.mockClear();

    setProps({ children: createTimeline() });
    await absorbObserverFrames();

    expect(getEventAriaLabel).not.toHaveBeenCalled();
    expect(timelineResourceTitle).not.toHaveBeenCalled();
  });

  // jsdom has no layout, so nothing is virtualized.
  it.skipIf(isJSDOM)('should only render the events entering the view when scrolling', async () => {
    const { getEventAriaLabel, getEventIds } = createEventRenderSpy();
    const start = Date.parse(DEFAULT_TESTING_VISIBLE_DATE_STR);
    // One event every two hours, over two days.
    const events = Array.from({ length: 24 }, (_, index) =>
      EventBuilder.new()
        .id(`event-${index}`)
        .singleDay(new Date(start + index * 2 * 60 * 60_000).toISOString())
        .resource(resource)
        .build(),
    );
    await renderSettled(
      <div style={{ width: 800, height: 400 }}>
        <EventTimelinePremium
          resources={[resource]}
          events={events}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndHour"
          getEventAriaLabel={getEventAriaLabel}
        />
      </div>,
    );
    const initialEventIds = getEventIds();
    expect(initialEventIds.size).to.be.greaterThan(0);
    getEventAriaLabel.mockClear();

    await act(async () => {
      document.querySelector('[role="grid"]')!.scrollLeft = 6 * 64;
    });
    await absorbObserverFrames();

    const eventIds = Array.from(getEventIds());
    expect(eventIds.length).to.be.greaterThan(0);
    expect(eventIds.filter((id) => initialEventIds.has(id))).to.deep.equal([]);
  });
});
