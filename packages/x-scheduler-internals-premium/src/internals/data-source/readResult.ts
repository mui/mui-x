import type {
  SchedulerDataSourceDependenciesResult,
  SchedulerDataSourceEventsResult,
} from '../../models';

export function isPromise<T>(value: T | Promise<T>): value is Promise<T> {
  return typeof (value as Promise<T> | undefined)?.then === 'function';
}

function assertList(list: unknown, method: string, property: string) {
  if (!Array.isArray(list)) {
    throw /* minify-error-disabled */ new Error(
      `MUI X Scheduler: \`${method}\` should return an object with an \`${property}\` array. ` +
        'Without it, the range could be displayed as empty when it is not. ' +
        `Return \`{ ${property} }\` instead of the list alone.`,
    );
  }
}

export function readEvents<TEvent extends object>(result: SchedulerDataSourceEventsResult<TEvent>) {
  assertList(result?.events, 'dataSource.getEvents()', 'events');
  return result.events;
}

export function readDependencies(result: SchedulerDataSourceDependenciesResult) {
  assertList(
    result?.dependencies,
    'dataSource.capabilities.dependencies.getDependencies()',
    'dependencies',
  );
  return result.dependencies;
}
