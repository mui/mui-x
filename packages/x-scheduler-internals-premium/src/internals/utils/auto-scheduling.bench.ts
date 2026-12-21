import { describe, test } from 'vitest';
import { addDaysOnWallClock, toZonedDateTime } from '@mui/x-scheduler-internals/internals';
import { EventBuilder } from 'test/utils/scheduler';
import type { SchedulerDependency } from '../../models';
import { groupByEventId } from './dependency-utils';
import { computeAutoSchedulingCascade } from './auto-scheduling';

export const benchmarkResult = { value: undefined as unknown };

describe.each([
  ['default', false],
  ['America/New_York', false],
  ['America/New_York', true],
] as const)('data timezone %s, all-day %s', (timezone, allDay) => {
  // A chain of 300 tasks, each finishing one day before the next starts.
  const count = 300;
  const events = Array.from({ length: count }, (_, index) => {
    const builder = EventBuilder.new().id(index);
    const withTimezone = timezone === 'default' ? builder : builder.withDataTimezone(timezone);
    if (allDay) {
      // Every other day: the next task starts right after the lag.
      const dayStart = Date.UTC(2026, 0, 5) + index * 2 * 86_400_000;
      const day = new Date(dayStart).toISOString().slice(0, 10);
      const nextDay = new Date(dayStart + 86_400_000).toISOString().slice(0, 10);
      return withTimezone.span(day, nextDay, { allDay: true }).toProcessed();
    }
    // 8-hour tasks, each starting one day after the previous one ends.
    const start = new Date(Date.UTC(2026, 0, 5, 9) + index * 32 * 3_600_000);
    const end = new Date(start.getTime() + 8 * 3_600_000);
    return withTimezone
      .span(start.toISOString().slice(0, 19), end.toISOString().slice(0, 19))
      .toProcessed();
  });
  const dependencies: SchedulerDependency[] = events.slice(1).map((event, index) => ({
    id: `dep-${index}`,
    source: index,
    target: index + 1,
    type: 'FinishToStart',
    lag: 1,
    lagUnit: 'day',
  }));
  const moveThreeDays = (bound: 'start' | 'end') => {
    const { epochMilliseconds, timeZoneId } = events[0][bound];
    return toZonedDateTime(addDaysOnWallClock(epochMilliseconds, 3, timeZoneId), timeZoneId);
  };
  const parameters = {
    processedEventLookup: new Map(events.map((event) => [event.id, event])),
    activeDependenciesBySource: groupByEventId(dependencies, 'source'),
    activeDependenciesByTarget: groupByEventId(dependencies, 'target'),
    isEventReadOnly: () => false,
    deleted: new Set<number>(),
    displayTimezone: 'default',
    // Moving the first task 3 days later pushes the whole chain.
    updated: [{ id: 0, start: moveThreeDays('start'), end: moveThreeDays('end') }],
  };

  test('push a chain of 300 tasks', { timeout: 0 }, async ({ bench }) => {
    await bench('cascade', () => {
      benchmarkResult.value = computeAutoSchedulingCascade(parameters);
    }).run();
  });
});
