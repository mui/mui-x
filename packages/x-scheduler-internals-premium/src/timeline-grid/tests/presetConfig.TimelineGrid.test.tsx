import * as React from 'react';
import { screen, act, fireEvent } from '@mui/internal-test-utils';
import { TimelineGrid } from '@mui/x-scheduler-internals-premium/timeline-grid';
import { EventTimelinePremiumProvider } from '@mui/x-scheduler-internals-premium/event-timeline-premium-provider';
import { SchedulerStoreContext } from '@mui/x-scheduler-internals/use-scheduler-store-context';
import type { AnyEventCalendarStore } from 'test/utils/scheduler';
import {
  addDays,
  addHours,
  addMinutes,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
  mockElementBounds,
  ResourceBuilder,
  SchedulerStoreRunner,
} from 'test/utils/scheduler';
import { describe, it, expect } from 'vitest';

describe('TimelineGrid - presetConfig (startTime / endTime)', () => {
  const resource = ResourceBuilder.new().id('r1').build();
  const at = (hours: number) => addHours(DEFAULT_TESTING_VISIBLE_DATE, hours).toISOString();

  // dayAndHour: 4 days × 12 visible hours (8:00 → 20:00) = 2880 axis minutes.
  const PRESET_CONFIG = { dayAndHour: { startTime: 8, endTime: 20 } };
  const AXIS_MINUTES = 4 * 12 * 60;
  const FULL_DAY_AXIS_MINUTES = 4 * 24 * 60;

  function Grid({
    events,
    presetConfig,
    preset,
    eventCreation,
    onStoreMount,
  }: {
    preset?: React.ComponentProps<typeof EventTimelinePremiumProvider>['preset'];
    events: ReturnType<typeof EventBuilder.prototype.build>[];
    presetConfig?: typeof PRESET_CONFIG;
    eventCreation?: React.ComponentProps<typeof EventTimelinePremiumProvider>['eventCreation'];
    onStoreMount?: (store: AnyEventCalendarStore) => void;
  }) {
    return (
      <EventTimelinePremiumProvider
        events={events}
        resources={[resource]}
        visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
        presetConfig={presetConfig}
        preset={preset}
        eventCreation={eventCreation}
      >
        <TimelineGrid.Root>
          <TimelineGrid.BodyRow index={0}>
            <TimelineGrid.EventRow resourceId={resource.id} data-testid="events-row">
              {({ occurrences, placeholder }) => (
                <React.Fragment>
                  {occurrences.map((occurrence) => (
                    <TimelineGrid.Event
                      key={occurrence.key}
                      eventId={occurrence.id}
                      occurrenceKey={occurrence.key}
                      start={occurrence.start}
                      end={occurrence.end}
                      elementPosition={occurrence.timelinePosition}
                      renderDragPreview={() => null}
                      data-testid={`event-${occurrence.id}`}
                    >
                      <TimelineGrid.EventResizeHandler
                        side="start"
                        data-testid={`resize-start-${occurrence.id}`}
                      />
                      <TimelineGrid.EventResizeHandler
                        side="end"
                        data-testid={`resize-end-${occurrence.id}`}
                      />
                    </TimelineGrid.Event>
                  ))}
                  {placeholder != null && (
                    <TimelineGrid.EventPlaceholder
                      start={placeholder.start}
                      end={placeholder.end}
                      data-testid="placeholder"
                    />
                  )}
                </React.Fragment>
              )}
            </TimelineGrid.EventRow>
          </TimelineGrid.BodyRow>
        </TimelineGrid.Root>
        {onStoreMount && (
          <SchedulerStoreRunner<AnyEventCalendarStore>
            context={SchedulerStoreContext as any}
            onMount={onStoreMount}
          />
        )}
      </EventTimelinePremiumProvider>
    );
  }

  describe('event rendering', () => {
    const { render } = createSchedulerRenderer({
      clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
    });

    it('should position the events relative to the trimmed axis', () => {
      const event = EventBuilder.new()
        .id('visible')
        .resource(resource)
        .span(at(10), at(12))
        .build();
      render(<Grid events={[event]} presetConfig={PRESET_CONFIG} />);

      const element = screen.getByTestId('event-visible');
      expect(parseFloat(element.style.getPropertyValue('--x-position'))).to.be.closeTo(
        (120 / AXIS_MINUTES) * 100,
        0.001,
      );
      expect(parseFloat(element.style.getPropertyValue('--width'))).to.be.closeTo(
        (120 / AXIS_MINUTES) * 100,
        0.001,
      );
    });

    it('should update precomputed event positions when the preset config changes', () => {
      const event = EventBuilder.new()
        .id('visible')
        .resource(resource)
        .span(at(10), at(12))
        .build();
      const { rerender } = render(<Grid events={[event]} />);

      const element = screen.getByTestId('event-visible');
      expect(parseFloat(element.style.getPropertyValue('--x-position'))).to.be.closeTo(
        (600 / FULL_DAY_AXIS_MINUTES) * 100,
        0.001,
      );
      expect(parseFloat(element.style.getPropertyValue('--width'))).to.be.closeTo(
        (120 / FULL_DAY_AXIS_MINUTES) * 100,
        0.001,
      );

      rerender(<Grid events={[event]} presetConfig={PRESET_CONFIG} />);

      expect(parseFloat(element.style.getPropertyValue('--x-position'))).to.be.closeTo(
        (120 / AXIS_MINUTES) * 100,
        0.001,
      );
      expect(parseFloat(element.style.getPropertyValue('--width'))).to.be.closeTo(
        (120 / AXIS_MINUTES) * 100,
        0.001,
      );

      rerender(<Grid events={[event]} />);

      expect(parseFloat(element.style.getPropertyValue('--x-position'))).to.be.closeTo(
        (600 / FULL_DAY_AXIS_MINUTES) * 100,
        0.001,
      );
      expect(parseFloat(element.style.getPropertyValue('--width'))).to.be.closeTo(
        (120 / FULL_DAY_AXIS_MINUTES) * 100,
        0.001,
      );
    });

    it('should clamp an event ending in the hidden hours to the day edge and flag it', () => {
      const event = EventBuilder.new()
        .id('clamped')
        .resource(resource)
        .span(at(18), at(22))
        .build();
      render(<Grid events={[event]} presetConfig={PRESET_CONFIG} />);

      const element = screen.getByTestId('event-clamped');
      expect(parseFloat(element.style.getPropertyValue('--x-position'))).to.be.closeTo(
        (600 / AXIS_MINUTES) * 100,
        0.001,
      );
      expect(parseFloat(element.style.getPropertyValue('--width'))).to.be.closeTo(
        (120 / AXIS_MINUTES) * 100,
        0.001,
      );
      expect(element).to.have.attribute('data-ending-after-edge');
    });

    it('should flag an event starting exactly at the window end and hide its start resize handle', () => {
      // A night shift starting at 20:00 renders from the day seam (= next day 08:00):
      // the start does not sit at its real position, so exposing a resize handle there
      // would let a zero-movement click rewrite the event dates.
      const event = EventBuilder.new()
        .id('night-shift')
        .resource(resource)
        .span(at(20), at(34))
        .build();
      render(<Grid events={[event]} presetConfig={PRESET_CONFIG} />);

      const element = screen.getByTestId('event-night-shift');
      expect(element).to.have.attribute('data-starting-before-edge');
      expect(screen.queryByTestId('resize-start-night-shift')).to.equal(null);
      expect(screen.getByTestId('resize-end-night-shift')).not.to.equal(null);
    });

    it('should not render the occurrences fully inside the hidden hours', () => {
      const hidden = EventBuilder.new()
        .id('hidden')
        .resource(resource)
        .span(at(21), at(23))
        .build();
      const visible = EventBuilder.new()
        .id('visible')
        .resource(resource)
        .span(at(10), at(12))
        .build();
      render(<Grid events={[hidden, visible]} presetConfig={PRESET_CONFIG} />);

      expect(screen.getByTestId('event-visible')).not.to.equal(null);
      expect(screen.queryByTestId('event-hidden')).to.equal(null);
    });

    it('should not reserve a lane for a hidden occurrence overlapping a visible one', () => {
      // The two events overlap in real time (18→22 and 21→22), but the second one is
      // fully inside the hidden hours: only one lane must be reserved.
      const visible = EventBuilder.new()
        .id('visible')
        .resource(resource)
        .span(at(18), at(22))
        .build();
      const hidden = EventBuilder.new()
        .id('hidden')
        .resource(resource)
        .span(at(21), at(22))
        .build();
      render(<Grid events={[visible, hidden]} presetConfig={PRESET_CONFIG} />);

      const row = screen.getByTestId('events-row');
      expect(row.style.getPropertyValue('--lane-count')).to.equal('1');
    });

    it('should render all the occurrences when no presetConfig is provided', () => {
      const nightly = EventBuilder.new()
        .id('nightly')
        .resource(resource)
        .span(at(21), at(23))
        .build();
      render(<Grid events={[nightly]} />);

      expect(screen.getByTestId('event-nightly')).not.to.equal(null);
    });

    it('should position the placeholder relative to the trimmed axis', () => {
      let store: AnyEventCalendarStore | null = null;
      render(
        <Grid
          events={[]}
          presetConfig={PRESET_CONFIG}
          onStoreMount={(s) => {
            store = s;
          }}
        />,
      );

      act(() => {
        store!.set('occurrencePlaceholder', {
          type: 'creation',
          surfaceType: 'timeline',
          start: addHours(DEFAULT_TESTING_VISIBLE_DATE, 10).getTime(),
          end: addHours(DEFAULT_TESTING_VISIBLE_DATE, 12).getTime(),
          resourceId: resource.id,
          lockSurfaceType: true,
        });
      });

      const placeholder = screen.getByTestId('placeholder');
      // 10:00 sits 120 axis minutes into the 2880-minute axis, not 600 of 5760
      // (the full-day mapping).
      expect(parseFloat(placeholder.style.getPropertyValue('--x-position'))).to.be.closeTo(
        (120 / AXIS_MINUTES) * 100,
        0.001,
      );
      expect(parseFloat(placeholder.style.getPropertyValue('--width'))).to.be.closeTo(
        (120 / AXIS_MINUTES) * 100,
        0.001,
      );
    });

    it('should not render the placeholder while its range is fully inside the hidden hours', () => {
      let store: AnyEventCalendarStore | null = null;
      render(
        <Grid
          events={[]}
          presetConfig={PRESET_CONFIG}
          onStoreMount={(s) => {
            store = s;
          }}
        />,
      );

      const setPlaceholder = (startHour: number, endHour: number) => {
        act(() => {
          store!.set('occurrencePlaceholder', {
            type: 'creation',
            surfaceType: 'timeline',
            start: addHours(DEFAULT_TESTING_VISIBLE_DATE, startHour).getTime(),
            end: addHours(DEFAULT_TESTING_VISIBLE_DATE, endHour).getTime(),
            resourceId: resource.id,
            lockSurfaceType: true,
          });
        });
      };

      setPlaceholder(21, 23);
      expect(screen.queryByTestId('placeholder')).to.equal(null);

      setPlaceholder(10, 12);
      expect(screen.getByTestId('placeholder')).not.to.equal(null);
    });

    it('should not render the placeholder when it crosses the window edge by less than a minute', () => {
      let store: AnyEventCalendarStore | null = null;
      render(
        <Grid
          events={[]}
          presetConfig={PRESET_CONFIG}
          onStoreMount={(s) => {
            store = s;
          }}
        />,
      );

      // 07:59:30 → 08:00:30 against an 08:00 window start. Both bounds render at minute
      // 480, so the placeholder occupies no space at the precision it is drawn with.
      const windowStart = addHours(DEFAULT_TESTING_VISIBLE_DATE, 8);
      act(() => {
        store!.set('occurrencePlaceholder', {
          type: 'creation',
          surfaceType: 'timeline',
          start: windowStart.getTime() - 30_000,
          end: windowStart.getTime() + 30_000,
          resourceId: resource.id,
          lockSurfaceType: true,
        });
      });

      expect(screen.queryByTestId('placeholder')).to.equal(null);
    });

    it('should cap a pointer creation on the exact right edge to the last visible slot', () => {
      let store: AnyEventCalendarStore | null = null;
      render(
        <Grid
          events={[]}
          presetConfig={PRESET_CONFIG}
          onStoreMount={(s) => {
            store = s;
          }}
        />,
      );

      const row = screen.getByTestId('events-row');
      // 1px per axis minute.
      mockElementBounds(row, { left: 0, width: AXIS_MINUTES, height: 40 });

      // Axis minute 2880 is the seam after the last visible day: uncapped it would
      // resolve to July 7, outside the collection, where the event would not render.
      fireEvent.click(row, { clientX: AXIS_MINUTES });

      expect(store!.state.occurrencePlaceholder?.type).to.equal('creation');
      expect(store!.state.occurrencePlaceholder?.start).to.equal(
        addMinutes(addHours(addDays(DEFAULT_TESTING_VISIBLE_DATE, 3), 19), 30).getTime(),
      );
    });

    it('should start the keyboard event creation at the first visible hour', async () => {
      let store: AnyEventCalendarStore | null = null;
      const { user } = render(
        <Grid
          events={[]}
          presetConfig={PRESET_CONFIG}
          onStoreMount={(s) => {
            store = s;
          }}
        />,
      );

      const row = screen.getByTestId('events-row');
      act(() => {
        row.focus();
      });
      await user.keyboard('{Enter}');

      expect(store!.state.occurrencePlaceholder?.type).to.equal('creation');
      expect(store!.state.occurrencePlaceholder?.start).to.equal(
        addHours(DEFAULT_TESTING_VISIBLE_DATE, 8).getTime(),
      );
    });

    it('should start a pointer creation with a duration in days at the click when the preset shows hours', () => {
      let store: AnyEventCalendarStore | null = null;
      render(
        <Grid
          events={[]}
          presetConfig={PRESET_CONFIG}
          eventCreation={{ duration: 2, durationUnit: 'day' }}
          onStoreMount={(s) => {
            store = s;
          }}
        />,
      );

      const row = screen.getByTestId('events-row');
      mockElementBounds(row, { left: 0, width: AXIS_MINUTES, height: 40 });
      // Axis minute 120 is 10:00 on the first day.
      fireEvent.click(row, { clientX: 120 });

      const placeholder = store!.state.occurrencePlaceholder!;
      expect(placeholder.start).to.equal(addHours(DEFAULT_TESTING_VISIBLE_DATE, 10).getTime());
      expect(placeholder.end).to.equal(addDays(new Date(placeholder.start), 2).getTime());
      expect(placeholder).to.have.property('allDay', false);
    });

    it.each([
      [{ duration: 2, durationUnit: 'day' }, 2],
      [{ duration: 1, durationUnit: 'week' }, 7],
      [{ duration: 90 }, 1],
      [{ duration: 48, durationUnit: 'hour' }, 1],
    ] as const)(
      'should make a pointer creation with `eventCreation` %j an all-day event of %i day(s) when the preset shows no hours',
      (eventCreation, expectedDays) => {
        let store: AnyEventCalendarStore | null = null;
        render(
          <Grid
            events={[]}
            preset="dayAndMonth"
            eventCreation={eventCreation}
            onStoreMount={(s) => {
              store = s;
            }}
          />,
        );

        const row = screen.getByTestId('events-row');
        mockElementBounds(row, { left: 0, width: 1000, height: 40 });
        fireEvent.click(row, { clientX: 333 });

        const placeholder = store!.state.occurrencePlaceholder!;
        expect(placeholder).to.have.property('allDay', true);
        // The click is on the 19th of the 56 days of the preset.
        expect(placeholder.start).to.equal(addDays(DEFAULT_TESTING_VISIBLE_DATE, 18).getTime());
        expect(placeholder.end).to.equal(
          addDays(DEFAULT_TESTING_VISIBLE_DATE, 18 + expectedDays).getTime(),
        );
      },
    );

    it('should make the keyboard event creation an all-day event when the preset shows no hours', async () => {
      let store: AnyEventCalendarStore | null = null;
      const { user } = render(
        <Grid
          events={[]}
          preset="dayAndMonth"
          eventCreation={{ duration: 1, durationUnit: 'week' }}
          onStoreMount={(s) => {
            store = s;
          }}
        />,
      );

      const row = screen.getByTestId('events-row');
      act(() => {
        row.focus();
      });
      await user.keyboard('{Enter}');

      const placeholder = store!.state.occurrencePlaceholder!;
      expect(placeholder).to.have.property('allDay', true);
      expect(placeholder.start).to.equal(DEFAULT_TESTING_VISIBLE_DATE.getTime());
      expect(placeholder.end).to.equal(addDays(DEFAULT_TESTING_VISIBLE_DATE, 7).getTime());
    });

    it('should end the keyboard event creation after the duration of the `eventCreation` prop in its unit', async () => {
      let store: AnyEventCalendarStore | null = null;
      const { user } = render(
        <Grid
          events={[]}
          presetConfig={PRESET_CONFIG}
          eventCreation={{ duration: 3, durationUnit: 'hour' }}
          onStoreMount={(s) => {
            store = s;
          }}
        />,
      );

      const row = screen.getByTestId('events-row');
      act(() => {
        row.focus();
      });
      await user.keyboard('{Enter}');

      expect(store!.state.occurrencePlaceholder?.end).to.equal(
        addHours(DEFAULT_TESTING_VISIBLE_DATE, 11).getTime(),
      );
      expect(store!.state.occurrencePlaceholder).to.have.property('allDay', false);
    });
  });

  describe('header', () => {
    const { render } = createSchedulerRenderer({
      clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
    });

    it('should emit only the visible hour cells and span the day cells over them', () => {
      render(
        <EventTimelinePremiumProvider
          events={[]}
          resources={[resource]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          presetConfig={PRESET_CONFIG}
        >
          <TimelineGrid.Root>
            <TimelineGrid.Header data-testid="header" />
          </TimelineGrid.Root>
        </EventTimelinePremiumProvider>,
      );

      const header = screen.getByTestId('header');
      const hourCells = header.querySelectorAll<HTMLElement>('[data-unit="hour"]');
      expect(hourCells.length).to.equal(4 * 12);
      expect(hourCells[0].textContent).to.equal('8:00 AM');
      expect(hourCells[11].textContent).to.equal('7:00 PM');

      const dayCells = header.querySelectorAll<HTMLElement>('[data-unit="day"]');
      expect(dayCells.length).to.equal(4);
      for (const dayCell of dayCells) {
        expect(dayCell.style.getPropertyValue('--span')).to.equal('12');
      }
    });
  });

  describe('current time indicator', () => {
    describe('when the current time is inside the visible hours', () => {
      const { render } = createSchedulerRenderer({
        clockConfig: new Date('2025-07-03T10:00:00Z'),
      });

      it('should render the indicator at the trimmed-axis position', () => {
        render(
          <EventTimelinePremiumProvider
            events={[]}
            resources={[resource]}
            visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            presetConfig={PRESET_CONFIG}
          >
            <TimelineGrid.Root>
              <TimelineGrid.CurrentTimeIndicator data-testid="indicator" />
            </TimelineGrid.Root>
          </EventTimelinePremiumProvider>,
        );

        const indicator = screen.getByTestId('indicator');
        // 10:00 sits 120 axis minutes into the 2880-minute axis, not 600 of 5760
        // (the full-day mapping).
        expect(parseFloat(indicator.style.getPropertyValue('--x-position'))).to.be.closeTo(
          120 / AXIS_MINUTES,
          0.0001,
        );
      });
    });

    describe('when the current time is before the visible hours', () => {
      const { render } = createSchedulerRenderer({
        clockConfig: new Date('2025-07-03T06:00:00Z'),
      });

      it('should not render the indicator', () => {
        // Without the lower bound the indicator would sit pinned at x = 0 all morning.
        render(
          <EventTimelinePremiumProvider
            events={[]}
            resources={[resource]}
            visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            presetConfig={PRESET_CONFIG}
          >
            <TimelineGrid.Root>
              <TimelineGrid.CurrentTimeIndicator data-testid="indicator" />
            </TimelineGrid.Root>
          </EventTimelinePremiumProvider>,
        );

        expect(screen.queryByTestId('indicator')).to.equal(null);
      });
    });

    describe('when the current time is exactly at the exclusive end of the window', () => {
      const { render } = createSchedulerRenderer({
        clockConfig: new Date('2025-07-03T20:00:30Z'),
      });

      it('should not render the indicator', () => {
        // At 20:00 the indicator would render pinned to the day seam, i.e. on the
        // left edge of the next day.
        render(
          <EventTimelinePremiumProvider
            events={[]}
            resources={[resource]}
            visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            presetConfig={PRESET_CONFIG}
          >
            <TimelineGrid.Root>
              <TimelineGrid.CurrentTimeIndicator data-testid="indicator" />
            </TimelineGrid.Root>
          </EventTimelinePremiumProvider>,
        );

        expect(screen.queryByTestId('indicator')).to.equal(null);
      });
    });

    describe('when the current time is inside the hidden hours', () => {
      const { render } = createSchedulerRenderer({
        clockConfig: new Date('2025-07-03T22:00:00Z'),
      });

      it('should not render the indicator', () => {
        render(
          <EventTimelinePremiumProvider
            events={[]}
            resources={[resource]}
            visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            presetConfig={PRESET_CONFIG}
          >
            <TimelineGrid.Root>
              <TimelineGrid.CurrentTimeIndicator data-testid="indicator" />
            </TimelineGrid.Root>
          </EventTimelinePremiumProvider>,
        );

        expect(screen.queryByTestId('indicator')).to.equal(null);
      });
    });
  });
});
