import type { SchedulerDependenciesParameters, SchedulerLazyLoadingParameters } from '../../models';

/**
 * Whether the dependencies come from the `dataSource`, instead of the `dependencies` prop.
 */
export function areDependenciesFromSource({
  dataSource,
  dependencies,
  storeFeatures,
}: SchedulerLazyLoadingParameters<any> &
  SchedulerDependenciesParameters & { storeFeatures?: { dataSource?: object } }): boolean {
  return (
    Boolean(storeFeatures?.dataSource) &&
    dependencies === undefined &&
    dataSource?.capabilities?.dependencies !== undefined
  );
}
