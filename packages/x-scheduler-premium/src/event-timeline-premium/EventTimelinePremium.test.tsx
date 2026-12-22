import * as React from 'react';
import { act, fireEvent, screen, waitFor, within } from '@mui/internal-test-utils';
import {
  EventTimelinePremium,
  eventTimelinePremiumClasses,
} from '@mui/x-scheduler-premium/event-timeline-premium';
import type { EventTimelinePremiumProps } from '@mui/x-scheduler-premium/event-timeline-premium';
import { recurringEventsFeature } from '@mui/x-scheduler-premium/recurring-events';
import { EVENT_TIMELINE_DEFAULT_LOCALE_TEXT } from '@mui/x-scheduler/internals';
import { getMinutesInDay, toLocalDayNumber } from '@mui/x-scheduler-internals/internals';
import {
  addDays,
  createDate,
  createSchedulerRenderer,
  DEFAULT_TESTING_VISIBLE_DATE,
  DEFAULT_TESTING_VISIBLE_DATE_STR,
  EventBuilder,
  getAllEventsByTitle,
  getEventByTitle,
  ResourceBuilder,
  startOfWeek,
} from 'test/utils/scheduler';
import type { SchedulerEvent, SchedulerResource } from '@mui/x-scheduler-internals/models';
import type { EventTimelinePremiumPreset } from '@mui/x-scheduler-internals-premium/models';
import type { EventTimelineLocaleText } from '@mui/x-scheduler/models';
import type {
  EventTimelinePremiumSlotProps,
  EventTimelinePremiumSlots,
  TimelineEventContentProps,
  TimelineEventContentPropsOverrides,
  TimelineResourceTitleProps,
  TimelineResourceTitlePropsOverrides,
} from '@mui/x-scheduler-premium/models';
import { vi, describe, it, expect } from 'vitest';
import { getEventRow, mockAllEventRowBounds } from './tests/dependencyTestUtils';

const engineering = ResourceBuilder.new().build();
const design = ResourceBuilder.new().build();

const baseResources: SchedulerResource[] = [engineering, design];

const event1 = EventBuilder.new().singleDay('2025-07-03T09:00:00Z').resource(engineering).build();
const event2 = EventBuilder.new()
  .span('2025-07-03T11:00:00Z', '2025-07-06T12:00:00Z')
  .resource(design)
  .build();
const event3 = EventBuilder.new()
  .span('2025-07-04T13:00:00Z', '2025-08-04T14:30:00Z')
  .resource(engineering)
  .build();

const baseEvents = [event1, event2, event3];

describe('<EventTimelinePremium />', () => {
  const { renderSettled } = createSchedulerRenderer({
    clockConfig: new Date(DEFAULT_TESTING_VISIBLE_DATE_STR),
  });

  async function renderTimeline(options?: {
    resources?: SchedulerResource[];
    events?: SchedulerEvent[];
    preset?: EventTimelinePremiumPreset;
    presets?: EventTimelinePremiumPreset[];
    visibleDate?: Date;
    displayTimezone?: string;
    showCurrentTimeIndicator?: boolean;
    resourceColumnLabel?: string;
    localeText?: Partial<EventTimelineLocaleText>;
    collapsedResources?: Record<string, boolean>;
    defaultCollapsedResources?: Record<string, boolean>;
    onCollapsedResourcesChange?: (collapsedResources: Record<string, boolean>) => void;
    defaultVisibleResources?: Record<string, boolean>;
    onEventEditingStart?: React.ComponentProps<typeof EventTimelinePremium>['onEventEditingStart'];
    slots?: EventTimelinePremiumSlots;
    slotProps?: EventTimelinePremiumSlotProps;
    getEventAriaLabel?: EventTimelinePremiumProps<any, any>['getEventAriaLabel'];
    readOnly?: boolean;
  }) {
    const view = await renderSettled(
      <EventTimelinePremium
        resources={options?.resources ?? baseResources}
        events={options?.events ?? baseEvents}
        visibleDate={options?.visibleDate ?? DEFAULT_TESTING_VISIBLE_DATE}
        displayTimezone={options?.displayTimezone}
        preset={options?.preset ?? 'dayAndMonth'}
        presets={
          options?.presets ?? ['dayAndHour', 'dayAndMonth', 'dayAndWeek', 'monthAndYear', 'year']
        }
        showCurrentTimeIndicator={options?.showCurrentTimeIndicator}
        resourceColumnLabel={options?.resourceColumnLabel}
        localeText={options?.localeText}
        collapsedResources={options?.collapsedResources}
        defaultCollapsedResources={options?.defaultCollapsedResources}
        onCollapsedResourcesChange={options?.onCollapsedResourcesChange}
        defaultVisibleResources={options?.defaultVisibleResources}
        onEventEditingStart={options?.onEventEditingStart}
        slots={options?.slots}
        slotProps={options?.slotProps}
        getEventAriaLabel={options?.getEventAriaLabel}
        readOnly={options?.readOnly}
        features={{ recurringEvents: recurringEventsFeature }}
      />,
    );
    return view;
  }

  describe('event creation', () => {
    async function createEventAt333(
      preset: EventTimelinePremiumPreset,
      toggleAllDay = false,
    ): Promise<SchedulerEvent> {
      const handleEventsChange = vi.fn();
      const { user } = await renderSettled(
        <EventTimelinePremium
          resources={[engineering]}
          events={[]}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          displayTimezone="UTC"
          preset={preset}
          presets={[preset]}
          eventCreation={{ duration: 2, durationUnit: 'day' }}
          onEventsChange={handleEventsChange}
        />,
      );
      mockAllEventRowBounds(1000);
      fireEvent.click(getEventRow(String(engineering.id)), { clientX: 333 });

      const dialogs = await screen.findAllByRole('dialog');
      const dialog = within(dialogs[dialogs.length - 1]);
      if (toggleAllDay) {
        await user.click(dialog.getByRole('switch', { name: /all day/i }));
      }
      await user.type(dialog.getByLabelText(/event title/i), 'Phase');
      await user.click(dialog.getByRole('button', { name: /save/i }));
      return handleEventsChange.mock.lastCall![0][0];
    }

    it('should create an all-day event of the days of the duration when the preset shows no hours', async () => {
      const created = await createEventAt333('dayAndMonth');

      expect(created.allDay).to.equal(true);
      expect(created.start).to.equal('2025-07-21');
      expect(created.end).to.equal('2025-07-23');
    });

    it.each([
      { property: 'allDay', getter: () => false, allowsTimedCreation: true },
      { property: 'resource', getter: () => undefined, allowsTimedCreation: false },
    ])(
      'should disable creation where a new event needs a read-only $property',
      async ({ property, getter, allowsTimedCreation }) => {
        const onEventEditingStart = vi.fn();
        const { setProps } = await renderSettled(
          <EventTimelinePremium
            resources={[engineering]}
            events={[]}
            eventModelStructure={{ [property]: { getter } }}
            visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            preset="dayAndMonth"
            presets={['dayAndMonth', 'dayAndHour']}
            onEventEditingStart={onEventEditingStart}
          />,
        );

        mockAllEventRowBounds(1000);
        const row = getEventRow(String(engineering.id));
        expect(row).to.have.attribute('data-creation-disabled');
        fireEvent.click(row, { clientX: 333 });
        expect(onEventEditingStart.mock.calls.length).to.equal(0);

        act(() => row.focus());
        fireEvent.keyDown(row, { key: 'Enter' });
        expect(onEventEditingStart.mock.calls.length).to.equal(0);

        setProps({ preset: 'dayAndHour' });
        mockAllEventRowBounds(1000);
        const timedRow = getEventRow(String(engineering.id));
        expect(timedRow.hasAttribute('data-creation-disabled')).to.equal(!allowsTimedCreation);
        fireEvent.click(timedRow, { clientX: 333 });
        expect(onEventEditingStart).toHaveBeenCalledTimes(allowsTimedCreation ? 1 : 0);
      },
    );

    it('should create a timed event that lasts the duration when the preset shows hours', async () => {
      const created = await createEventAt333('dayAndHour');

      expect(created.allDay).not.to.equal(true);
      expect(Date.parse(created.end as string) - Date.parse(created.start as string)).to.equal(
        48 * 3_600_000,
      );
    });

    it('should create a timed event when the all-day switch is turned off in a preset without hours', async () => {
      const created = await createEventAt333('dayAndMonth', true);

      expect(created.allDay).not.to.equal(true);
      expect(created.start).to.have.length.greaterThan(10);
    });
  });

  describe('resources', () => {
    it('renders all resource titles', async () => {
      await renderTimeline();

      baseResources.forEach((resourceItem) => {
        expect(screen.getByText(resourceItem.title)).not.to.equal(null);
      });
      // Check that we have one title cell per resource by counting the cells with IDs
      const resourceTitleCells = baseResources.map((resource) =>
        document.querySelector(`[id$="-EventTimelinePremiumTitleCell-${resource.id}"]`),
      );
      expect(resourceTitleCells.filter(Boolean).length).to.equal(baseResources.length);
    });

    it('does render resources with no events', async () => {
      const extendedResources: SchedulerResource[] = [
        ...baseResources,
        { id: 'resource-3', title: 'QA', eventColor: 'red' },
      ];
      await renderTimeline({ resources: extendedResources });

      expect(screen.queryByText('QA')).to.not.equal(null);
    });
  });

  describe('event color', () => {
    const red = ResourceBuilder.new().title('Red team').eventColor('red').build();
    const blue = ResourceBuilder.new().title('Blue team').eventColor('blue').build();
    const multiResourceResources: SchedulerResource[] = [red, blue];

    const getEventInRow = (resourceId: string, title: string) => {
      const row = document.querySelector(`[data-resource-id="${resourceId}"]`) as HTMLElement;
      expect(row).not.to.equal(null);
      return within(row)
        .getByText(title)
        .closest(`.${eventTimelinePremiumClasses.event}`) as HTMLElement;
    };

    it('should resolve a colorless multi-resource event against each row resource, not just the primary one', async () => {
      const multiResourceEvent = EventBuilder.new()
        .title('Shared event')
        .singleDay('2025-07-03T09:00:00Z')
        .resources([red, blue])
        .build();

      await renderTimeline({ resources: multiResourceResources, events: [multiResourceEvent] });

      expect(getEventInRow(red.id, 'Shared event')).to.have.attribute('data-palette', 'red');
      expect(getEventInRow(blue.id, 'Shared event')).to.have.attribute('data-palette', 'blue');
    });

    it("should keep the event's own color in every row of a multi-resource event", async () => {
      const multiResourceEvent = EventBuilder.new()
        .title('Shared event')
        .singleDay('2025-07-03T09:00:00Z')
        .resources([red, blue])
        .color('purple')
        .build();

      await renderTimeline({ resources: multiResourceResources, events: [multiResourceEvent] });

      expect(getEventInRow(red.id, 'Shared event')).to.have.attribute('data-palette', 'purple');
      expect(getEventInRow(blue.id, 'Shared event')).to.have.attribute('data-palette', 'purple');
    });
  });

  describe('collapsible resources', () => {
    const child = ResourceBuilder.new().title('Child').build();
    const parent = ResourceBuilder.new().title('Parent').children([child]).build();
    const nestedResources: SchedulerResource[] = [parent];

    const getTitleCell = (resourceId: string) =>
      document.querySelector(
        `[id$="-EventTimelinePremiumTitleCell-${resourceId}"]`,
      ) as HTMLElement | null;
    const getRow = (resourceId: string) => getTitleCell(resourceId)!.closest('[role="row"]')!;
    const getToggle = (resourceId: string) => within(getTitleCell(resourceId)!).getByRole('button');

    it('should not mark a leaf resource as collapsible', async () => {
      await renderTimeline({ resources: nestedResources, events: [] });

      const childCell = getTitleCell(child.id);
      expect(childCell).not.to.equal(null);
      expect(childCell!.getAttribute('data-collapsible')).to.equal(null);
      expect(getRow(child.id).getAttribute('aria-expanded')).to.equal(null);
      expect(within(childCell!).queryByRole('button')).to.equal(null);
    });

    it('should not mark a parent collapsible when all children are hidden', async () => {
      await renderTimeline({
        resources: nestedResources,
        events: [],
        defaultVisibleResources: { [child.id]: false },
      });

      expect(getTitleCell(parent.id)!.getAttribute('data-collapsible')).to.equal(null);
    });

    it('should mark a collapsible parent row as expanded', async () => {
      await renderTimeline({ resources: nestedResources, events: [] });

      expect(getRow(parent.id).getAttribute('aria-expanded')).to.equal('true');
      expect(getTitleCell(parent.id)!.getAttribute('aria-expanded')).to.equal(null);
    });

    it('should render the title cell as the row header', async () => {
      await renderTimeline({ resources: nestedResources, events: [] });

      expect(getTitleCell(parent.id)!.getAttribute('role')).to.equal('rowheader');
      expect(getTitleCell(child.id)!.getAttribute('role')).to.equal('rowheader');
    });

    it('should expose the nesting level on the rows of a treegrid', async () => {
      await renderTimeline({ resources: nestedResources, events: [] });

      expect(screen.getByRole('treegrid')).not.to.equal(null);
      expect(getRow(parent.id).getAttribute('aria-level')).to.equal('1');
      expect(getRow(child.id).getAttribute('aria-level')).to.equal('2');
    });

    it('should not expose a nesting level on a flat timeline', async () => {
      await renderTimeline({ resources: baseResources, events: [] });

      expect(screen.queryByRole('treegrid')).to.equal(null);
      expect(getRow(baseResources[0].id).getAttribute('aria-level')).to.equal(null);
    });

    it('should label the collapse toggle and keep it out of the tab order', async () => {
      const { user } = await renderTimeline({ resources: nestedResources, events: [] });

      const toggle = getToggle(parent.id);
      expect(toggle.getAttribute('aria-label')).to.equal('Collapse resource');
      expect(toggle.getAttribute('tabindex')).to.equal('-1');

      await user.click(toggle);

      expect(getToggle(parent.id).getAttribute('aria-label')).to.equal('Expand resource');
    });

    it('should move the focus back to the cell after a click on the toggle', async () => {
      const sibling = ResourceBuilder.new().title('Sibling').build();
      const { user } = await renderTimeline({ resources: [parent, sibling], events: [] });

      await user.click(getToggle(parent.id));

      expect(document.activeElement).to.equal(getTitleCell(parent.id));

      await user.keyboard('{ArrowDown}');

      expect(document.activeElement).to.equal(getTitleCell(sibling.id));
    });

    it('should not collapse a parent when the rest of the cell is clicked', async () => {
      const onCollapsedResourcesChange = vi.fn();
      const { user } = await renderTimeline({
        resources: nestedResources,
        events: [],
        onCollapsedResourcesChange,
      });

      await user.click(getTitleCell(parent.id)!);
      await user.click(within(getTitleCell(parent.id)!).getByText(parent.title));

      expect(onCollapsedResourcesChange.mock.calls.length).to.equal(0);
      expect(screen.getByText(child.title)).not.to.equal(null);
      expect(getRow(parent.id).getAttribute('aria-expanded')).to.equal('true');
    });

    it('should reserve the toggle column when the timeline has nested resources', async () => {
      await renderTimeline({ resources: nestedResources, events: [] });

      expect(screen.getByRole('treegrid').closest('[data-flat]')).to.equal(null);
    });

    it('should not reserve the toggle column on a flat timeline', async () => {
      await renderTimeline({ resources: baseResources, events: [] });

      expect(screen.getByRole('grid').closest('[data-flat]')).not.to.equal(null);
    });

    it('should collapse a parent and hide its children when the toggle is clicked', async () => {
      const { user } = await renderTimeline({ resources: nestedResources, events: [] });

      expect(screen.getByText(child.title)).not.to.equal(null);

      await user.click(getToggle(parent.id));

      expect(screen.queryByText(child.title)).to.equal(null);
      expect(getRow(parent.id).getAttribute('aria-expanded')).to.equal('false');
    });

    it('should hide children initially when collapsedResources is controlled', async () => {
      await renderTimeline({
        resources: nestedResources,
        events: [],
        collapsedResources: { [parent.id]: true },
      });

      expect(screen.queryByText(child.title)).to.equal(null);
    });

    it('should hide children initially from defaultCollapsedResources', async () => {
      await renderTimeline({
        resources: nestedResources,
        events: [],
        defaultCollapsedResources: { [parent.id]: true },
      });

      expect(screen.queryByText(child.title)).to.equal(null);
    });

    it('should call onCollapsedResourcesChange when the toggle is clicked', async () => {
      const onCollapsedResourcesChange = vi.fn();
      const { user } = await renderTimeline({
        resources: nestedResources,
        events: [],
        onCollapsedResourcesChange,
      });

      await user.click(getToggle(parent.id));

      expect(onCollapsedResourcesChange.mock.calls.length).to.equal(1);
      expect(onCollapsedResourcesChange.mock.lastCall?.[0]).to.deep.equal({ [parent.id]: true });
    });

    it('should toggle collapse with the keyboard', async () => {
      const { user } = await renderTimeline({ resources: nestedResources, events: [] });

      const parentCell = getTitleCell(parent.id)!;
      act(() => {
        parentCell.focus();
      });
      await user.keyboard('{Enter}');

      await waitFor(() => {
        expect(screen.queryByText(child.title)).to.equal(null);
      });
    });

    it('should toggle collapse with the Space key and emit the shared collapsed state', async () => {
      const onCollapsedResourcesChange = vi.fn();
      const { user } = await renderTimeline({
        resources: nestedResources,
        events: [],
        onCollapsedResourcesChange,
      });

      const parentCell = getTitleCell(parent.id)!;
      act(() => {
        parentCell.focus();
      });
      await user.keyboard('[Space]');

      await waitFor(() => {
        expect(screen.queryByText(child.title)).to.equal(null);
      });
      expect(getRow(parent.id).getAttribute('aria-expanded')).to.equal('false');
      expect(onCollapsedResourcesChange.mock.lastCall?.[0]).to.deep.equal({ [parent.id]: true });
    });

    it('should move focus to the parent when a controlled collapse removes the focused child row', async () => {
      const { setProps } = await renderTimeline({
        resources: nestedResources,
        events: [],
        collapsedResources: {},
      });

      const childCell = getTitleCell(child.id)!;
      act(() => {
        childCell.focus();
      });
      expect(document.activeElement).to.equal(childCell);

      setProps({ collapsedResources: { [parent.id]: true } });

      await waitFor(() => {
        expect(screen.queryByText(child.title)).to.equal(null);
      });
      // Focus is re-homed to the surviving parent row instead of falling to <body>.
      expect(document.activeElement).to.equal(getTitleCell(parent.id));
    });

    it('should re-home focus to the positionally-nearest row on a mid-tree collapse', async () => {
      const a1 = ResourceBuilder.new().title('A1').build();
      const a2 = ResourceBuilder.new().title('A2').build();
      const parentA = ResourceBuilder.new().title('Parent A').children([a1, a2]).build();
      const b1 = ResourceBuilder.new().title('B1').build();
      const b2 = ResourceBuilder.new().title('B2').build();
      const parentB = ResourceBuilder.new().title('Parent B').children([b1, b2]).build();

      const { setProps } = await renderTimeline({
        resources: [parentA, parentB],
        events: [],
        collapsedResources: {},
      });

      // Rows: [Parent A, A1, A2, Parent B, B1, B2]. Focus a child of Parent A (index 2).
      const a2Cell = getTitleCell(a2.id)!;
      act(() => {
        a2Cell.focus();
      });
      expect(document.activeElement).to.equal(a2Cell);

      setProps({ collapsedResources: { [parentA.id]: true } });

      await waitFor(() => {
        expect(screen.queryByText(a2.title)).to.equal(null);
      });
      // Rows become [Parent A, Parent B, B1, B2]; clamping the old index (2) lands
      // on B1 — the row now at that position, not the collapsed Parent A.
      expect(document.activeElement).to.equal(getTitleCell(b1.id));
    });
  });

  describe('events', () => {
    it('does not render events out of range', async () => {
      const outOfRangeEvent = EventBuilder.new()
        .title('Out of range')
        .span('2050-07-04T13:00:00Z', '2050-08-04T14:30:00Z')
        .build();

      await renderTimeline({ events: [...baseEvents, outOfRangeEvent] });
      baseEvents.forEach((eventItem) => {
        expect(screen.getByText(eventItem.title)).not.to.equal(null);
      });

      expect(screen.queryByText(outOfRangeEvent.title)).to.equal(null);
    });

    it('should keep events visible after rerender', async () => {
      const { rerender: localRerender } = await renderTimeline();
      localRerender(
        <EventTimelinePremium
          resources={baseResources}
          events={baseEvents}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndMonth"
          presets={['dayAndMonth', 'dayAndWeek']}
          features={{ recurringEvents: recurringEventsFeature }}
        />,
      );
      baseEvents.forEach((eventItem) => {
        expect(screen.getByText(eventItem.title)).not.to.equal(null);
      });
    });

    it('should display recurrence icon only for recurring events', async () => {
      const recurringEvent = EventBuilder.new()
        .title('Recurring timeline event')
        .singleDay('2025-07-03T09:00:00Z')
        .resource(engineering)
        .recurrent('DAILY')
        .build();
      const singleEvent = EventBuilder.new()
        .title('Single timeline event')
        .singleDay('2025-07-03T11:00:00Z')
        .resource(engineering)
        .build();

      await renderTimeline({ events: [recurringEvent, singleEvent], preset: 'dayAndMonth' });

      const recurringEventElements = getAllEventsByTitle(recurringEvent.title);
      expect(recurringEventElements.length).to.be.greaterThan(0);
      recurringEventElements.forEach((element) => {
        expect(
          element.querySelector(`.${eventTimelinePremiumClasses.eventRecurringIcon}`),
        ).not.to.equal(null);
      });

      const singleEventElement = getEventByTitle(singleEvent.title);
      expect(
        singleEventElement.querySelector(`.${eventTimelinePremiumClasses.eventRecurringIcon}`),
      ).to.equal(null);
    });

    it('should highlight only the clicked occurrence of a recurring event', async () => {
      const recurringEvent = EventBuilder.new()
        .title('Recurring standup')
        .singleDay('2025-07-03T09:00:00Z')
        .resource(engineering)
        .recurrent('DAILY')
        .build();

      const { user } = await renderTimeline({ events: [recurringEvent], preset: 'dayAndMonth' });

      const occurrences = getAllEventsByTitle(recurringEvent.title);
      expect(occurrences.length).to.be.greaterThan(1);
      const clickedOccurrenceKey = occurrences[0].getAttribute('data-occurrence-key');
      expect(clickedOccurrenceKey).not.to.equal(null);

      await user.click(occurrences[0]);

      const editedOccurrences = getAllEventsByTitle(recurringEvent.title).filter((occurrence) =>
        occurrence.hasAttribute('data-editing'),
      );
      expect(editedOccurrences).to.have.length(1);
      expect(editedOccurrences[0].getAttribute('data-occurrence-key')).to.equal(
        clickedOccurrenceKey,
      );
    });

    it('should clear the highlight when the edit dialog is closed', async () => {
      const recurringEvent = EventBuilder.new()
        .title('Recurring standup')
        .singleDay('2025-07-03T09:00:00Z')
        .resource(engineering)
        .recurrent('DAILY')
        .build();

      const { user } = await renderTimeline({ events: [recurringEvent], preset: 'dayAndMonth' });

      const occurrences = getAllEventsByTitle(recurringEvent.title);
      await user.click(occurrences[0]);
      expect(
        getAllEventsByTitle(recurringEvent.title).filter((occurrence) =>
          occurrence.hasAttribute('data-editing'),
        ),
      ).to.have.length(1);

      await user.click(screen.getByRole('button', { name: 'Close' }));

      expect(
        getAllEventsByTitle(recurringEvent.title).filter((occurrence) =>
          occurrence.hasAttribute('data-editing'),
        ),
      ).to.have.length(0);
    });

    it('should render events correctly in the dayAndHour preset', async () => {
      const totalWidth = 6144; // 96 hours * 64px
      const hourBoundaries = { start: 9 * 64, end: 10 * 64 }; // 9:00 - 10:00
      await renderTimeline({ preset: 'dayAndHour' });

      const eventElement = getEventByTitle(event1.title);
      expect(eventElement).not.to.equal(null);
      const xPositioning = eventElement.style.getPropertyValue('--x-position');

      const eventPosition = (totalWidth * parseFloat(xPositioning)) / 100;

      expect(eventPosition).to.be.greaterThanOrEqual(hourBoundaries.start);
      expect(eventPosition).to.be.lessThanOrEqual(hourBoundaries.end);
    });

    it('should render events correctly in the dayAndMonth preset', async () => {
      const totalWidth = 6720; // 56 days * 120px
      const dayBoundaries = { start: 1 * 120, end: 2 * 120 }; // 4th - 5th
      await renderTimeline({ preset: 'dayAndMonth' });

      const eventElement = getEventByTitle(event3.title);
      expect(eventElement).not.to.equal(null);
      const xPositioning = eventElement.style.getPropertyValue('--x-position');

      const eventPosition = (totalWidth * parseFloat(xPositioning)) / 100;

      expect(eventPosition).to.be.greaterThanOrEqual(dayBoundaries.start);
      expect(eventPosition).to.be.lessThanOrEqual(dayBoundaries.end);
    });

    it('should render events correctly in the dayAndWeek preset', async () => {
      const totalWidth = 64 * 7 * 16; // 64px * 7 days * 16 weeks
      const weekStart = startOfWeek(DEFAULT_TESTING_VISIBLE_DATE);
      const weekDayNumber =
        toLocalDayNumber(Date.parse(baseEvents[0].start), 'default') -
        toLocalDayNumber(weekStart.getTime(), 'default');
      const dayBoundaries = { start: weekDayNumber * 64, end: (weekDayNumber + 1) * 64 };

      await renderTimeline({ preset: 'dayAndWeek' });

      const eventElement = getEventByTitle(event1.title);
      expect(eventElement).not.to.equal(null);
      const xPositioning = eventElement.style.getPropertyValue('--x-position');

      const eventPosition = (totalWidth * parseFloat(xPositioning)) / 100;

      expect(eventPosition).to.be.greaterThanOrEqual(dayBoundaries.start);
      expect(eventPosition).to.be.lessThanOrEqual(dayBoundaries.end);
    });

    it('should render events correctly in the monthAndYear preset', async () => {
      const nextMonthEvent = EventBuilder.new()
        .title('Next month')
        .span('2025-08-04T13:00:00Z', '2025-09-04T14:30:00Z')
        .resource(engineering)
        .build();
      const extendedEvents: SchedulerEvent[] = [...baseEvents, nextMonthEvent];

      await renderTimeline({ events: extendedEvents, preset: 'monthAndYear' });

      // monthAndYear ticks per day (6px), so the total width depends on the actual
      // calendar days in the visible range — read it from the grid CSS variables.
      const grid = screen.getByRole('grid');
      const container = grid.closest('section')!;
      const totalWidth =
        parseFloat(container.style.getPropertyValue('--unit-width')) *
        parseFloat(grid.style.getPropertyValue('--unit-count'));
      const monthWidth = totalWidth / 36;

      const event1Element = getEventByTitle(event1.title);
      expect(event1Element).not.to.equal(null);
      const xPositioning = event1Element.style.getPropertyValue('--x-position');

      const eventPosition = (totalWidth * parseFloat(xPositioning)) / 100;

      expect(eventPosition).to.be.lessThanOrEqual(monthWidth); // first month

      const nextMonthEventElement = getEventByTitle('Next month');
      expect(nextMonthEventElement).not.to.equal(null);
      const xPositioning2 = nextMonthEventElement.style.getPropertyValue('--x-position');

      const eventPosition2 = (totalWidth * parseFloat(xPositioning2)) / 100;

      expect(eventPosition2).to.be.greaterThanOrEqual(monthWidth); // second month
      expect(eventPosition2).to.be.lessThanOrEqual(monthWidth * 2); // second month
    });

    it('should render events correctly in the year preset', async () => {
      const thisYearEvent = EventBuilder.new()
        .span('2025-08-03T13:00:00Z', '2025-09-04T14:30:00Z')
        .resource(engineering)
        .build();
      const nextYearEvent = EventBuilder.new()
        .span('2026-08-03T13:00:00Z', '2026-09-04T14:30:00Z')
        .resource(engineering)
        .build();

      await renderTimeline({ events: [thisYearEvent, nextYearEvent], preset: 'year' });

      const totalWidth = 30 * 200;
      const thisYearEventElement = getEventByTitle(thisYearEvent.title);
      expect(thisYearEventElement).not.to.equal(null);
      const xPositioning = thisYearEventElement.style.getPropertyValue('--x-position');

      const eventPosition = (totalWidth * parseFloat(xPositioning)) / 100;

      expect(eventPosition).to.be.lessThanOrEqual(200); // 2025

      const nextYearEventElement = getEventByTitle(nextYearEvent.title);
      expect(nextYearEventElement).not.to.equal(null);
      const xPositioning2 = nextYearEventElement.style.getPropertyValue('--x-position');

      const eventPosition2 = (totalWidth * parseFloat(xPositioning2)) / 100;

      expect(eventPosition2).to.be.greaterThanOrEqual(200); // 2026
      expect(eventPosition2).to.be.lessThanOrEqual(400); // 2026
    });
  });

  describe('content slots', () => {
    const child = ResourceBuilder.new().title('Child').build();
    const parent = ResourceBuilder.new().title('Parent').children([child]).build();

    const getTitleCell = (resourceId: string) =>
      document.querySelector(`[id$="-EventTimelinePremiumTitleCell-${resourceId}"]`) as HTMLElement;

    // The overrides interfaces are only populated through module augmentation on the consumer side.
    const asEventContentSlot = (component: React.ComponentType<any>) =>
      component as React.ComponentType<
        TimelineEventContentProps & TimelineEventContentPropsOverrides
      >;
    const asResourceTitleSlot = (component: React.ComponentType<any>) =>
      component as React.ComponentType<
        TimelineResourceTitleProps & TimelineResourceTitlePropsOverrides
      >;

    it('should render the timelineEventContent slot instead of the title, with the row resource and the variant', async () => {
      function CustomEventContent(props: TimelineEventContentProps & { marker?: string }) {
        return (
          <span
            data-testid="custom-event-content"
            data-resource={props.resource.id}
            data-variant={props.variant}
          >
            {props.marker} {props.occurrence.title}
          </span>
        );
      }

      await renderTimeline({
        events: [event1],
        slots: { timelineEventContent: asEventContentSlot(CustomEventContent) },
        slotProps: {
          timelineEventContent: { marker: 'custom' } as TimelineEventContentPropsOverrides,
        },
      });

      const content = screen.getByTestId('custom-event-content');
      expect(content.textContent).to.equal(`custom ${event1.title}`);
      expect(content.getAttribute('data-resource')).to.equal(String(engineering.id));
      expect(content.getAttribute('data-variant')).to.equal('regular');
      expect(content.closest(`.${eventTimelinePremiumClasses.eventLinesClamp}`)).not.to.equal(null);
      expect(screen.queryByText(event1.title, { exact: true })).to.equal(null);
    });

    it('should pass the resource of each row to the timelineEventContent slot of a multi-resource event', async () => {
      function CustomEventContent(props: TimelineEventContentProps) {
        return <span data-testid="custom-event-content" data-resource={props.resource.id} />;
      }
      const multiResourceEvent = EventBuilder.new()
        .singleDay('2025-07-03T09:00:00Z')
        .resources([engineering, design])
        .build();

      await renderTimeline({
        events: [multiResourceEvent],
        slots: { timelineEventContent: asEventContentSlot(CustomEventContent) },
      });

      const resourceIds = screen
        .getAllByTestId('custom-event-content')
        .map((element) => element.getAttribute('data-resource'))
        .sort();
      expect(resourceIds).to.deep.equal([engineering.id, design.id].sort());
    });

    it('should pass the event with its custom fields to the timelineEventContent slot', async () => {
      function CustomEventContent(props: TimelineEventContentProps<{ code: string }>) {
        return <span data-testid="custom-event-content">{props.eventModel?.code}</span>;
      }
      const slots = { timelineEventContent: asEventContentSlot(CustomEventContent) };

      const ticket = { ...event1, code: 'WEB-101' };

      const { setProps } = await renderTimeline({ events: [ticket], slots });
      expect(screen.getByTestId('custom-event-content').textContent).to.equal('WEB-101');

      const updatedTicket = { ...event1, code: 'WEB-102' };
      setProps({ events: [updatedTicket] });
      await waitFor(() => {
        expect(screen.getByTestId('custom-event-content').textContent).to.equal('WEB-102');
      });
    });

    it('should pass the series to the timelineEventContent slot of each occurrence of a recurring event', async () => {
      function CustomEventContent(props: TimelineEventContentProps<{ code: string }>) {
        return <span data-testid="custom-event-content">{props.eventModel?.code}</span>;
      }
      const series = {
        ...EventBuilder.new()
          .singleDay('2025-07-03T09:00:00Z')
          .resource(engineering)
          .recurrent('DAILY')
          .build(),
        code: 'WEB-101',
      };

      await renderTimeline({
        events: [series],
        slots: { timelineEventContent: asEventContentSlot(CustomEventContent) },
      });

      const contents = screen.getAllByTestId('custom-event-content');
      expect(contents.length).to.be.greaterThan(1);
      contents.forEach((content) => {
        expect(content.textContent).to.equal('WEB-101');
      });
    });

    it('should pass a null event to the timelineEventContent slot of a creation placeholder', async () => {
      function CustomEventContent(props: TimelineEventContentProps) {
        return (
          <span data-testid="custom-event-content" data-variant={props.variant}>
            {props.eventModel === null ? 'no event' : 'event'}
          </span>
        );
      }

      await renderTimeline({
        events: [],
        slots: { timelineEventContent: asEventContentSlot(CustomEventContent) },
      });

      const row = getEventRow(String(engineering.id));
      act(() => row.focus());
      fireEvent.keyDown(row, { key: 'F10', shiftKey: true });
      fireEvent.click(screen.getByRole('menuitem', { name: 'New event' }));

      const content = await screen.findByTestId('custom-event-content');
      expect(content.getAttribute('data-variant')).to.equal('placeholder');
      expect(content.textContent).to.equal('no event');
    });

    it('should pass the event in the shape it was given when eventModelStructure remaps its properties', async () => {
      interface Ticket {
        id: string;
        start: string;
        end: string;
        name: string;
        resource: string;
        code: string;
      }
      const ticket: Ticket = {
        id: 'ticket-1',
        start: '2025-07-03T09:00:00Z',
        end: '2025-07-03T10:00:00Z',
        name: 'Ticket',
        resource: String(engineering.id),
        code: 'WEB-101',
      };
      function CustomEventContent(props: TimelineEventContentProps<Ticket>) {
        return (
          <span data-testid="custom-event-content">
            {props.eventModel?.name} {props.eventModel?.code}
          </span>
        );
      }

      await renderSettled(
        <EventTimelinePremium
          resources={baseResources}
          events={[ticket]}
          eventModelStructure={{ title: { getter: (event) => event.name } }}
          visibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          preset="dayAndMonth"
          presets={['dayAndMonth']}
          slots={{ timelineEventContent: asEventContentSlot(CustomEventContent) }}
        />,
      );

      expect(screen.getByTestId('custom-event-content').textContent).to.equal('Ticket WEB-101');
    });

    it('should render the timelineResourceTitle slot instead of the title', async () => {
      function CustomResourceTitle(props: TimelineResourceTitleProps & { marker?: string }) {
        return (
          <span data-testid="custom-resource-title">
            {props.marker} {props.resource.title}
          </span>
        );
      }

      await renderTimeline({
        resources: [engineering],
        events: [],
        slots: { timelineResourceTitle: asResourceTitleSlot(CustomResourceTitle) },
        slotProps: {
          timelineResourceTitle: { marker: 'custom' } as TimelineResourceTitlePropsOverrides,
        },
      });

      const content = screen.getByTestId('custom-resource-title');
      expect(content.textContent).to.equal(`custom ${engineering.title}`);
      expect(content.closest(`.${eventTimelinePremiumClasses.titleCellContent}`)).not.to.equal(
        null,
      );
      expect(screen.queryByText(engineering.title, { exact: true })).to.equal(null);
    });

    it('should not toggle the collapse when clicking the text of the timelineResourceTitle slot', async () => {
      const onCollapsedResourcesChange = vi.fn();
      function CustomResourceTitle(props: TimelineResourceTitleProps) {
        return (
          <span data-testid={`custom-title-${props.resource.id}`}>{props.resource.title}</span>
        );
      }

      const { user } = await renderTimeline({
        resources: [parent],
        events: [],
        onCollapsedResourcesChange,
        slots: { timelineResourceTitle: asResourceTitleSlot(CustomResourceTitle) },
      });

      await user.click(screen.getByTestId(`custom-title-${parent.id}`));

      expect(onCollapsedResourcesChange.mock.calls.length).to.equal(0);
    });

    it('should leave clicks and keys to interactive content rendered by the timelineResourceTitle slot', async () => {
      const onCollapsedResourcesChange = vi.fn();
      const onButtonClick = vi.fn();
      function CustomResourceTitle(props: TimelineResourceTitleProps) {
        return (
          <button type="button" data-testid="title-button" onClick={onButtonClick}>
            {props.resource.title}
          </button>
        );
      }

      const { user } = await renderTimeline({
        resources: [parent],
        events: [],
        onCollapsedResourcesChange,
        slots: { timelineResourceTitle: asResourceTitleSlot(CustomResourceTitle) },
      });

      const button = within(getTitleCell(parent.id)).getByTestId('title-button');
      await user.click(button);
      expect(onButtonClick.mock.calls.length).to.equal(1);

      act(() => {
        button.focus();
      });
      await user.keyboard('{Enter}');
      expect(onButtonClick.mock.calls.length).to.equal(2);

      expect(onCollapsedResourcesChange.mock.calls.length).to.equal(0);
      expect(
        getTitleCell(parent.id).closest('[role="row"]')!.getAttribute('aria-expanded'),
      ).to.equal('true');
    });

    it('should not toggle the collapse when clicking the label of an input rendered by the timelineResourceTitle slot', async () => {
      const onCollapsedResourcesChange = vi.fn();
      function CustomResourceTitle(props: TimelineResourceTitleProps) {
        return (
          <label>
            <input type="checkbox" data-testid="title-checkbox" />
            {props.resource.title}
          </label>
        );
      }

      const { user } = await renderTimeline({
        resources: [parent],
        events: [],
        onCollapsedResourcesChange,
        slots: { timelineResourceTitle: asResourceTitleSlot(CustomResourceTitle) },
      });

      await user.click(within(getTitleCell(parent.id)).getByText(parent.title));
      expect(
        within(getTitleCell(parent.id)).getByTestId<HTMLInputElement>('title-checkbox').checked,
      ).to.equal(true);
      expect(onCollapsedResourcesChange.mock.calls.length).to.equal(0);
      expect(
        getTitleCell(parent.id).closest('[role="row"]')!.getAttribute('aria-expanded'),
      ).to.equal('true');
    });

    it('should leave the arrow keys to an input rendered by the timelineResourceTitle slot', async () => {
      function CustomResourceTitle() {
        return <input data-testid="title-input" />;
      }

      const { user } = await renderTimeline({
        resources: [engineering, design],
        events: [],
        slots: { timelineResourceTitle: asResourceTitleSlot(CustomResourceTitle) },
      });

      const input = within(getTitleCell(engineering.id)).getByTestId('title-input');
      act(() => {
        input.focus();
      });
      await user.keyboard('{ArrowDown}{ArrowRight}{ArrowLeft}{ArrowUp}');

      expect(document.activeElement).to.equal(input);
    });

    it('should leave the arrow keys to an input rendered by the timelineEventContent slot', async () => {
      function CustomEventContent() {
        return <input data-testid="event-input" />;
      }

      const { user } = await renderTimeline({
        events: [event1],
        slots: { timelineEventContent: asEventContentSlot(CustomEventContent) },
      });

      const input = screen.getByTestId('event-input');
      act(() => {
        input.focus();
      });
      await user.keyboard('{ArrowDown}{ArrowRight}{ArrowLeft}{ArrowUp}');

      expect(document.activeElement).to.equal(input);
    });

    it('should not start editing from interactive content rendered by the timelineEventContent slot', async () => {
      const onEventEditingStart = vi.fn();
      const onButtonClick = vi.fn();
      function CustomEventContent(props: TimelineEventContentProps) {
        return (
          <React.Fragment>
            <span data-testid="event-text">{props.occurrence.title}</span>
            <button type="button" data-testid="event-button" onClick={onButtonClick} />
          </React.Fragment>
        );
      }

      const { user } = await renderTimeline({
        events: [event1],
        onEventEditingStart,
        slots: { timelineEventContent: asEventContentSlot(CustomEventContent) },
      });

      await user.click(screen.getByTestId('event-button'));
      expect(onButtonClick.mock.calls.length).to.equal(1);
      expect(onEventEditingStart.mock.calls.length).to.equal(0);

      await user.click(screen.getByTestId('event-text'));
      expect(onEventEditingStart.mock.calls.length).to.equal(1);
    });
  });

  describe('current time indicator', () => {
    it('should render the indicator when today is in view', async () => {
      await renderTimeline();

      const indicators = document.querySelectorAll(
        `.${eventTimelinePremiumClasses.currentTimeIndicator}`,
      );
      expect(indicators.length).to.be.greaterThan(0);
    });

    it('should not render the indicator when today is not in view', async () => {
      const visibleDate = createDate('2030-01-01T00:00:00Z');
      await renderTimeline({ visibleDate });

      const indicators = document.querySelectorAll(
        `.${eventTimelinePremiumClasses.currentTimeIndicator}`,
      );
      expect(indicators.length).to.equal(0);
    });

    it('should not render the indicator when showCurrentTimeIndicator is false', async () => {
      await renderTimeline({ showCurrentTimeIndicator: false });

      const indicators = document.querySelectorAll(
        `.${eventTimelinePremiumClasses.currentTimeIndicator}`,
      );
      expect(indicators.length).to.equal(0);
    });
  });

  describe('resourceColumnLabel', () => {
    it('should display "Resource title" by default', async () => {
      await renderTimeline();

      expect(screen.getByText('Resource title')).not.to.equal(null);
    });

    it('should display resourceColumnLabel value when provided', async () => {
      await renderTimeline({ resourceColumnLabel: 'Team' });

      expect(screen.getByText('Team')).not.to.equal(null);
      expect(screen.queryByText('Resource title')).to.equal(null);
    });

    it('should take priority over localeText.timelineResourceTitleHeader', async () => {
      await renderTimeline({
        resourceColumnLabel: 'My Label',
        localeText: { timelineResourceTitleHeader: 'Locale Label' },
      });

      expect(screen.getByText('My Label')).not.to.equal(null);
      expect(screen.queryByText('Locale Label')).to.equal(null);
    });

    it('should fall back to localeText.timelineResourceTitleHeader when not set', async () => {
      await renderTimeline({
        localeText: { timelineResourceTitleHeader: 'Custom Locale' },
      });

      expect(screen.getByText('Custom Locale')).not.to.equal(null);
    });
  });

  describe('lazy loading', () => {
    it('should call dataSource.getEvents when the timeline mounts', async () => {
      const dataSource = {
        getEvents: vi.fn(async () => baseEvents),
        persistEvents: async () => ({ success: true }),
      };

      await renderSettled(
        <EventTimelinePremium
          resources={baseResources}
          dataSource={dataSource}
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          defaultPreset="dayAndMonth"
        />,
      );

      await waitFor(() => expect(dataSource.getEvents.mock.calls.length).to.equal(1));
    });

    it('should call dataSource.getEvents again when navigating to a different range', async () => {
      const dataSource = {
        getEvents: vi.fn(async () => baseEvents),
        persistEvents: async () => ({ success: true }),
      };

      function Test() {
        const [visibleDate, setVisibleDate] = React.useState(DEFAULT_TESTING_VISIBLE_DATE);
        return (
          <React.Fragment>
            <EventTimelinePremium
              resources={baseResources}
              dataSource={dataSource}
              visibleDate={visibleDate}
              defaultPreset="dayAndMonth"
            />
            <button type="button" onClick={() => setVisibleDate(addDays(visibleDate, 56))}>
              Next
            </button>
          </React.Fragment>
        );
      }

      const { user } = await renderSettled(<Test />);
      await waitFor(() => {
        expect(screen.getByText(event1.title)).not.to.equal(null);
        expect(
          document.querySelectorAll(`.${eventTimelinePremiumClasses.eventSkeleton}`).length,
        ).to.equal(0);
      });

      const initialCount = dataSource.getEvents.mock.calls.length;
      await user.click(screen.getByRole('button', { name: 'Next' }));

      await waitFor(() =>
        expect(dataSource.getEvents.mock.calls.length).to.be.greaterThan(initialCount),
      );
    });

    it('should render the skeleton while events are loading and remove it once they resolve', async () => {
      let resolveFetch: (value: SchedulerEvent[]) => void = () => {};
      const dataSource = {
        getEvents: () =>
          new Promise<SchedulerEvent[]>((resolve) => {
            resolveFetch = resolve;
          }),
        persistEvents: async () => ({ success: true }),
      };

      await renderSettled(
        <EventTimelinePremium
          resources={baseResources}
          dataSource={dataSource}
          defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
          defaultPreset="dayAndMonth"
        />,
      );

      await waitFor(() => {
        expect(
          document.querySelectorAll(`.${eventTimelinePremiumClasses.eventSkeleton}`).length,
        ).to.be.greaterThan(0);
      });
      // The timeline renders the `timeline-row` variant, which drives its own CSS.
      expect(
        document.querySelectorAll(
          `.${eventTimelinePremiumClasses.eventSkeleton}[data-variant="timeline-row"]`,
        ).length,
      ).to.be.greaterThan(0);
      expect(screen.queryByText(event1.title)).to.equal(null);

      resolveFetch(baseEvents);

      await waitFor(() => {
        expect(
          document.querySelectorAll(`.${eventTimelinePremiumClasses.eventSkeleton}`).length,
        ).to.equal(0);
      });
      expect(screen.getByText(event1.title)).not.to.equal(null);
    });
  });

  describe('error handling', () => {
    const failure = EVENT_TIMELINE_DEFAULT_LOCALE_TEXT.somethingWentWrongError;

    it('should render the generic error and log the original one when dataSource.getEvents rejects', async () => {
      const dataSource = {
        getEvents: () => Promise.reject(new Error('Network error')),
        persistEvents: async () => ({ success: true }),
      };

      await expect(async () => {
        await renderSettled(
          <EventTimelinePremium
            resources={baseResources}
            dataSource={dataSource}
            defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            defaultPreset="dayAndMonth"
          />,
        );
        await waitFor(() => {
          expect(screen.getByText(failure)).not.to.equal(null);
        });
      }).toErrorDev([
        'MUI X Scheduler: The user was shown the `somethingWentWrongError` error, caused by: Error: Network error',
      ]);
      expect(screen.queryByText('Network error')).to.equal(null);
    });

    it('should clear the error alert when a subsequent fetch succeeds', async () => {
      let callCount = 0;
      const dataSource = {
        getEvents: () => {
          callCount += 1;
          if (callCount === 1) {
            return Promise.reject(new Error('Transient error'));
          }
          return Promise.resolve(baseEvents);
        },
        persistEvents: async () => ({ success: true }),
      };

      function Test() {
        const [visibleDate, setVisibleDate] = React.useState(DEFAULT_TESTING_VISIBLE_DATE);
        return (
          <React.Fragment>
            <EventTimelinePremium
              resources={baseResources}
              dataSource={dataSource}
              visibleDate={visibleDate}
              defaultPreset="dayAndMonth"
            />
            <button type="button" onClick={() => setVisibleDate(addDays(visibleDate, 56))}>
              Next
            </button>
          </React.Fragment>
        );
      }

      let user!: Awaited<ReturnType<typeof renderSettled>>['user'];
      await expect(async () => {
        ({ user } = await renderSettled(<Test />));
        await waitFor(() => {
          expect(screen.getByText(failure)).not.to.equal(null);
          expect(
            document.querySelectorAll(`.${eventTimelinePremiumClasses.eventSkeleton}`).length,
          ).to.equal(0);
        });
      }).toErrorDev([
        'MUI X Scheduler: The user was shown the `somethingWentWrongError` error, caused by: Error: Transient error',
      ]);

      await user.click(screen.getByRole('button', { name: 'Next' }));

      await waitFor(() => {
        expect(screen.queryByText(failure)).to.equal(null);
      });
    });

    it('should clear the error alert when navigating back to a cached range', async () => {
      let callCount = 0;
      const dataSource = {
        getEvents: async () => {
          callCount += 1;
          // The second call (the navigation that follows the initial mount fetch) fails.
          // The third call would normally re-fetch range A — but it's cached, so the
          // plugin's cache-hit branch must clear `state.errors` without going to the
          // network.
          if (callCount === 2) {
            throw new Error('Network failure');
          }
          return baseEvents;
        },
        persistEvents: async () => ({ success: true }),
      };

      function Test() {
        const [visibleDate, setVisibleDate] = React.useState(DEFAULT_TESTING_VISIBLE_DATE);
        return (
          <React.Fragment>
            <EventTimelinePremium
              resources={baseResources}
              dataSource={dataSource}
              visibleDate={visibleDate}
              defaultPreset="dayAndMonth"
            />
            <button type="button" onClick={() => setVisibleDate(addDays(visibleDate, 56))}>
              Next
            </button>
            <button type="button" onClick={() => setVisibleDate(addDays(visibleDate, -56))}>
              Prev
            </button>
          </React.Fragment>
        );
      }

      const { user } = await renderSettled(<Test />);

      await waitFor(() => {
        expect(screen.getByText(event1.title)).not.to.equal(null);
        expect(
          document.querySelectorAll(`.${eventTimelinePremiumClasses.eventSkeleton}`).length,
        ).to.equal(0);
      });

      await expect(async () => {
        await user.click(screen.getByRole('button', { name: 'Next' }));
        await waitFor(() => {
          expect(screen.getByText(failure)).not.to.equal(null);
        });
      }).toErrorDev([
        'MUI X Scheduler: The user was shown the `somethingWentWrongError` error, caused by: Error: Network failure',
      ]);

      await user.click(screen.getByRole('button', { name: 'Prev' }));
      await waitFor(() => {
        expect(screen.queryByText(failure)).to.equal(null);
      });
    });

    it('should render the data source error from the localeText', async () => {
      const dataSource = {
        getEvents: () => Promise.reject(new Error('Network error')),
        persistEvents: async () => ({ success: true }),
      };

      await expect(async () => {
        await renderSettled(
          <EventTimelinePremium
            resources={baseResources}
            dataSource={dataSource}
            defaultVisibleDate={DEFAULT_TESTING_VISIBLE_DATE}
            defaultPreset="dayAndMonth"
            localeText={{ somethingWentWrongError: 'Algo salió mal.' }}
          />,
        );
        await waitFor(() => {
          expect(screen.getByText('Algo salió mal.')).not.to.equal(null);
        });
      }).toErrorDev([
        'MUI X Scheduler: The user was shown the `somethingWentWrongError` error, caused by: Error: Network error',
      ]);
    });
  });

  describe('presets', () => {
    it('should show the days of the visible date in the display timezone', async () => {
      await renderTimeline({
        preset: 'dayAndHour',
        // July 1st at midnight in UTC is June 30th at 20:00 in New York.
        visibleDate: createDate('2025-07-01T00:00:00', 'UTC'),
        displayTimezone: 'America/New_York',
      });

      // The four days start on June 30th, not on July 1st, the day of the visible date in UTC.
      expect(screen.queryByText('Mon, Jun 30')).not.to.equal(null);
      expect(screen.queryByText('Fri, Jul 4')).to.equal(null);
    });

    it('should name the grid after the visible range in the display timezone', async () => {
      await renderTimeline({
        preset: 'dayAndHour',
        // July 1st at midnight in UTC is June 30th at 20:00 in New York.
        visibleDate: createDate('2025-07-01T00:00:00', 'UTC'),
        displayTimezone: 'America/New_York',
      });

      // The range separator depends on the ICU version.
      expect(
        screen.getByRole('grid', { name: /^June 30\s–\sJuly 3, 2025, events timeline$/ }),
      ).not.to.equal(null);
    });
  });

  describe('onEventEditingStart', () => {
    const standupEvent = EventBuilder.new()
      .singleDay('2025-07-03T09:00:00Z')
      .resource(engineering)
      .title('Standup')
      .build();

    it('should be called with the occurrence when activating an event and still open the built-in dialog', async () => {
      const onEventEditingStart = vi.fn();
      const { user } = await renderTimeline({ events: [standupEvent], onEventEditingStart });

      await user.click(screen.getByText('Standup'));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.to.equal(null);
      });
      expect(onEventEditingStart.mock.calls.length).to.equal(1);
      expect(onEventEditingStart.mock.lastCall?.[0].id).to.equal(standupEvent.id);
      expect(onEventEditingStart.mock.lastCall?.[1].reason).to.equal('edit');
      expect(onEventEditingStart.mock.lastCall?.[1].event.type).to.equal('click');
    });

    it('should keep the built-in dialog closed when the handler cancels', async () => {
      const onEventEditingStart = vi.fn((_occurrence, eventDetails) => eventDetails.cancel());
      const { user } = await renderTimeline({ events: [standupEvent], onEventEditingStart });

      await user.click(screen.getByText('Standup'));

      expect(onEventEditingStart.mock.calls.length).to.equal(1);
      expect(screen.queryByRole('dialog')).to.equal(null);
    });

    it('should fire once with the shared occurrence when activating one appearance of a multi-resource event', async () => {
      const sharedEvent = EventBuilder.new()
        .title('Shared event')
        .singleDay('2025-07-03T09:00:00Z')
        .resources([engineering, design])
        .build();
      const onEventEditingStart = vi.fn((_occurrence, eventDetails) => eventDetails.cancel());
      const { user } = await renderTimeline({ events: [sharedEvent], onEventEditingStart });

      const designRow = document.querySelector(`[data-resource-id="${design.id}"]`) as HTMLElement;
      await user.click(within(designRow).getByText('Shared event'));

      expect(onEventEditingStart.mock.calls.length).to.equal(1);
      expect(onEventEditingStart.mock.lastCall?.[0].id).to.equal(sharedEvent.id);
      expect(screen.queryByRole('dialog')).to.equal(null);
    });

    it('should report a `view` reason when the event belongs to a read-only resource', async () => {
      const readOnlyResource = ResourceBuilder.new().areEventsReadOnly().build();
      const lockedEvent = EventBuilder.new()
        .singleDay('2025-07-03T09:00:00Z')
        .resource(readOnlyResource)
        .title('Locked')
        .build();
      const onEventEditingStart = vi.fn();
      const { user } = await renderTimeline({
        resources: [readOnlyResource],
        events: [lockedEvent],
        onEventEditingStart,
      });

      await user.click(screen.getByText('Locked'));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.to.equal(null);
      });
      expect(onEventEditingStart.mock.lastCall?.[1].reason).to.equal('view');
    });

    it('should expose the persistent row as `anchor` when the handler cancels an event creation', async () => {
      const onEventEditingStart = vi.fn((_occurrence, eventDetails) => eventDetails.cancel());
      const { user } = await renderTimeline({ events: [standupEvent], onEventEditingStart });

      const row = document.querySelector(`[data-resource-id="${engineering.id}"]`) as HTMLElement;
      await act(async () => row.focus());
      await user.keyboard('{Enter}');

      expect(onEventEditingStart.mock.calls.length).to.equal(1);
      expect(onEventEditingStart.mock.lastCall?.[1].reason).to.equal('creation');
      expect(screen.queryByRole('dialog')).to.equal(null);

      expect(onEventEditingStart.mock.lastCall?.[1].trigger.isConnected).to.equal(false);
      expect(onEventEditingStart.mock.lastCall?.[1].anchor).to.equal(row);
      expect(row.isConnected).to.equal(true);
    });

    it.each([
      // Without a display timezone, the creation keeps the `'default'` timezone of the occurrences.
      { displayTimezone: undefined, timezone: 'default' },
      { displayTimezone: 'America/New_York', timezone: 'America/New_York' },
    ])(
      'should pass a creation to `onEventEditingStart` in the display timezone ($timezone)',
      async ({ displayTimezone }) => {
        const onEventEditingStart = vi.fn((_occurrence, eventDetails) => eventDetails.cancel());
        const { user } = await renderTimeline({
          events: [],
          visibleDate: createDate('2025-07-03T12:00:00Z'),
          displayTimezone,
          onEventEditingStart,
        });

        const row = document.querySelector(`[data-resource-id="${engineering.id}"]`) as HTMLElement;
        await act(async () => row.focus());
        await user.keyboard('{Enter}');

        expect(onEventEditingStart.mock.calls.length).to.equal(1);
        const occurrence = onEventEditingStart.mock.lastCall![0];
        // The creation starts at the first instant of the preset, at midnight.
        expect(getMinutesInDay(occurrence.start)).to.equal(0);
      },
    );
  });

  describe('accessible name', () => {
    it('should name each event with its title, time range, date and the resource of its row', async () => {
      const team = ResourceBuilder.new().id('team').title('Team').build();
      const standup = EventBuilder.new()
        .title('Standup')
        .singleDay('2025-07-03T09:00:00Z')
        .resource(team)
        .build();

      await renderTimeline({ resources: [team], events: [standup] });

      expect(
        screen.getByRole('button', {
          name: 'Standup, 9:00 AM to 10:00 AM, Thursday, July 3, 2025, Resource: Team',
        }),
      ).not.to.equal(null);
    });

    it('should announce the resource of the row an event is rendered in', async () => {
      const shared = EventBuilder.new()
        .title('Shared')
        .singleDay('2025-07-03T09:00:00Z')
        .resources([engineering, design])
        .build();

      await renderTimeline({ events: [shared] });

      const inEngineering = within(
        document.querySelector(`[data-resource-id="${engineering.id}"]`) as HTMLElement,
      ).getByRole('button');
      const inDesign = within(
        document.querySelector(`[data-resource-id="${design.id}"]`) as HTMLElement,
      ).getByRole('button');

      expect(inEngineering).toHaveAccessibleName(
        `Shared, 9:00 AM to 10:00 AM, Thursday, July 3, 2025, Resource: ${engineering.title}`,
      );
      expect(inDesign).toHaveAccessibleName(
        `Shared, 9:00 AM to 10:00 AM, Thursday, July 3, 2025, Resource: ${design.title}`,
      );
    });

    it('should name a multi-day event with a single date and time range', async () => {
      const trip = EventBuilder.new()
        .title('Trip')
        .span('2025-07-03T07:30:00Z', '2025-07-05T17:00:00Z')
        .resource(engineering)
        .build();

      await renderTimeline({ events: [trip], preset: 'dayAndMonth' });

      expect(getEventByTitle('Trip')).toHaveAccessibleName(
        `Trip, From Thursday, July 3, 2025 7:30 AM to Saturday, July 5, 2025 5:00 PM, Resource: ${engineering.title}`,
      );
    });

    it('should name an all-day event with its date range instead of a time range', async () => {
      const conference = EventBuilder.new()
        .title('Conference')
        .span('2025-07-03', '2025-07-06', { allDay: true })
        .resource(engineering)
        .build();

      await renderTimeline({ events: [conference], preset: 'dayAndMonth' });

      expect(getEventByTitle('Conference')).toHaveAccessibleName(
        `Conference, All day, From Thursday, July 3, 2025 to Saturday, July 5, 2025, Resource: ${engineering.title}`,
      );
    });

    it('should announce a read-only event and mark it with data-readonly', async () => {
      const booked = EventBuilder.new()
        .title('Booked')
        .singleDay('2025-07-03T09:00:00Z')
        .resource(engineering)
        .readOnly()
        .build();
      const standup = EventBuilder.new()
        .title('Standup')
        .singleDay('2025-07-04T09:00:00Z')
        .resource(engineering)
        .build();

      await renderTimeline({ events: [booked, standup] });

      expect(getEventByTitle('Booked')).toHaveAccessibleName(
        `Booked, 9:00 AM to 10:00 AM, Thursday, July 3, 2025, Resource: ${engineering.title}, Read-only`,
      );
      expect(getEventByTitle('Booked')).to.have.attribute('data-readonly');
      expect(getEventByTitle('Standup')).not.to.have.attribute('data-readonly');
    });

    it('should treat every event as read-only when the timeline is read-only', async () => {
      const standup = EventBuilder.new()
        .title('Standup')
        .singleDay('2025-07-03T09:00:00Z')
        .resource(engineering)
        .build();

      await renderTimeline({ events: [standup], readOnly: true });

      expect(getEventByTitle('Standup')).toHaveAccessibleName(
        `Standup, 9:00 AM to 10:00 AM, Thursday, July 3, 2025, Resource: ${engineering.title}, Read-only`,
      );
      expect(getEventByTitle('Standup')).to.have.attribute('data-readonly');
    });

    it('should name events with the locale text of the timeline', async () => {
      const standup = EventBuilder.new()
        .title('Reunión')
        .singleDay('2025-07-03T09:00:00Z')
        .resource(engineering)
        .build();

      await renderTimeline({
        events: [standup],
        localeText: { eventAriaLabelTimeRange: (start, end) => `de ${start} a ${end}` },
      });

      expect(getEventByTitle('Reunión')).toHaveAccessibleName(
        `Reunión, de 9:00 AM a 10:00 AM, Thursday, July 3, 2025, Resource: ${engineering.title}`,
      );
    });

    it('should name events with getEventAriaLabel, given the occurrence, the row resource and the default name', async () => {
      const shared = EventBuilder.new()
        .id('ticket-1')
        .title('Shared')
        .singleDay('2025-07-03T09:00:00Z')
        .resources([engineering, design])
        .build();

      await renderTimeline({
        events: [shared],
        getEventAriaLabel: ({ occurrence, resource, defaultAriaLabel }) =>
          `${defaultAriaLabel}, ${occurrence.id} in ${resource.title}`,
      });

      const defaultName = 'Shared, 9:00 AM to 10:00 AM, Thursday, July 3, 2025';
      const inEngineering = within(
        document.querySelector(`[data-resource-id="${engineering.id}"]`) as HTMLElement,
      ).getByRole('button');
      const inDesign = within(
        document.querySelector(`[data-resource-id="${design.id}"]`) as HTMLElement,
      ).getByRole('button');

      expect(inEngineering).toHaveAccessibleName(
        `${defaultName}, Resource: ${engineering.title}, ticket-1 in ${engineering.title}`,
      );
      expect(inDesign).toHaveAccessibleName(
        `${defaultName}, Resource: ${design.title}, ticket-1 in ${design.title}`,
      );
    });

    it('should pass the event with its custom fields to getEventAriaLabel', async () => {
      const ticket = {
        ...EventBuilder.new()
          .title('Ticket')
          .singleDay('2025-07-03T09:00:00Z')
          .resource(engineering)
          .build(),
        code: 'WEB-101',
      };

      await renderTimeline({
        events: [ticket],
        getEventAriaLabel: ({ eventModel, defaultAriaLabel }) =>
          `${defaultAriaLabel}, ${eventModel.code}`,
      });

      expect(getEventByTitle('Ticket')).toHaveAccessibleName(
        `Ticket, 9:00 AM to 10:00 AM, Thursday, July 3, 2025, Resource: ${engineering.title}, WEB-101`,
      );
    });

    it('should append "Recurring" to the name of a recurring event only', async () => {
      const recurringEvent = EventBuilder.new()
        .title('Recurring timeline event')
        .singleDay('2025-07-03T09:00:00Z')
        .resource(engineering)
        .recurrent('DAILY')
        .build();
      const singleEvent = EventBuilder.new()
        .title('Single timeline event')
        .singleDay('2025-07-03T11:00:00Z')
        .resource(engineering)
        .build();

      await renderTimeline({ events: [recurringEvent, singleEvent], preset: 'dayAndMonth' });

      expect(
        screen.getByRole('button', {
          name: `${recurringEvent.title}, 9:00 AM to 10:00 AM, Thursday, July 3, 2025, Resource: ${engineering.title}, Recurring`,
        }),
      ).not.to.equal(null);
      expect(getEventByTitle(singleEvent.title)).toHaveAccessibleName(
        `${singleEvent.title}, 11:00 AM to 12:00 PM, Thursday, July 3, 2025, Resource: ${engineering.title}`,
      );
      // Each occurrence announces its own date, not the date of the series.
      expect(
        screen.getByRole('button', {
          name: `${recurringEvent.title}, 9:00 AM to 10:00 AM, Friday, July 4, 2025, Resource: ${engineering.title}, Recurring`,
        }),
      ).not.to.equal(null);
    });
  });
});
