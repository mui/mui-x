import { warnOnce } from '@mui/x-internals/warning';

export function warnMissingDataSourceFeature(dataSource: unknown) {
  if (process.env.NODE_ENV !== 'production' && dataSource) {
    warnOnce(
      [
        'MUI X Scheduler: A `dataSource` was provided, but the data source feature is missing.',
        'Without it, the `dataSource` is ignored: no events are loaded and no changes are saved.',
        'Pass `dataSourceFeature` from `@mui/x-scheduler-premium/data-source` to the `features` prop.',
      ].join('\n'),
    );
  }
}
