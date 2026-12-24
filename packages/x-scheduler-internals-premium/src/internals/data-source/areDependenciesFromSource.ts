import type { SchedulerDependenciesParameters, SchedulerLazyLoadingParameters } from '../../models';

/**
 * Whether the dependencies come from the `dataSource`, instead of the `dependencies` prop.
 */
export function areDependenciesFromSource({
  dataSource,
  dependencies,
}: SchedulerLazyLoadingParameters<any> & SchedulerDependenciesParameters): boolean {
  return dependencies === undefined && dataSource?.capabilities?.dependencies !== undefined;
}
