export interface Test {
  path: string;
  suite: string;
  name: string;
  case: React.ComponentType;
}

const tests: Test[] = [];

const removeExtension = (filePath: string) => {
  const extStart = filePath.lastIndexOf('.');
  return extStart >= 0 ? filePath.slice(0, extStart) : filePath;
};

// Also use some of the demos to avoid code duplication.
const docsImports = import.meta.glob<React.ComponentType>(
  [
    'docs/data/**/[A-Z]*.js',
    // Hooks examples
    'docs/data/**/use[A-Z]*.js',
    // ================== Exclusions ==================
    '!docs/data/charts/lines/GDPperCapita.js',
    '!docs/data/data-grid/list-view/components/*.js',
    // Excludes demos that we don't want
    '!docs/data/**/*NoSnap.*',
    '!docs/data/data-grid/filtering/RemoveBuiltInOperators.js', // Needs interaction
    '!docs/data/data-grid/filtering/CustomRatingOperator.js', // Needs interaction
    '!docs/data/data-grid/filtering/CustomInputComponent.js', // Needs interaction
    '!docs/data/data-grid/server-side-data/ServerSideLazyLoadingRevalidation.js', // Flashes cause flaky argos screenshots
    '!docs/data/data-grid/server-side-data/ServerSideLazyLoadingTreeDataRevalidation.js', // Flashes cause flaky argos screenshots
    '!docs/data/data-grid/server-side-data/ServerSideLazyLoadingGroupingRevalidation.js', // Flashes cause flaky argos screenshots
    '!docs/data/data-grid/server-side-data/ServerSideLazyLoadingRevalidationTabs.js', // Flashes cause flaky argos screenshots
    '!docs/data/data-grid/server-side-data/ServerSideLazyLoadingFullyReplaced.js', // Flashes cause flaky argos screenshots
    '!docs/data/data-grid/server-side-data/ServerSideDataGridRevalidation.js', // Flashes cause flaky argos screenshots
    '!docs/data/data-grid/server-side-data/ServerSideTreeDataRevalidation.js', // Flashes cause flaky argos screenshots
    '!docs/data/date-pickers/date-calendar/DateCalendarServerRequest.js', // Has random behavior (TODO: Use seeded random)
    '!docs/data/charts/tooltip/Custom*', // Composition example
    '!docs/data/charts/tooltip/Item*', // Composition example
    '!docs/data/charts/tooltip/AxisFormatter.js',
    '!docs/data/charts/tooltip/Formatting.js',
    '!docs/data/charts/tooltip/SeriesFormatter.js',
    '!docs/data/charts/tooltip/TooltipStyle.js',
    '!docs/data/charts/brush/*',
    '!docs/data/data-grid/server-side-data/useNestedPagination.js',
    '!docs/data/data-grid/server-side-data/NestedPaginationGroupingCell.js',
    '!docs/data/data-grid/tree-data/utils/TreeDataSyncRowDataGroupingCell.js',
    '!docs/data/data-grid/tree-data/utils/DataStore.js',
    '!docs/data/data-grid/context-menu/GridContextMenu.js', // sub-component for demo purpose
    '!docs/data/data-grid/context-menu/useGridContextMenu.js', // hook for demo purpose
    '!docs/data/data-grid/find/GridFindBar.js', // sub-component for demo purpose
    '!docs/data/data-grid/find/useGridFind.js', // hook for demo purpose
    '!docs/data/charts/export/ExportOptionSelector.js', // sub-component for demo purpose
    '!docs/data/charts/axis-ticks/SelectTimeFrequency.js', // sub-component for demo purpose
    '!docs/data/charts/sankey/CustomNodeLabelPlot.js', // sub-component for demo purpose
    '!docs/data/charts/references/ReferenceArea.js', // sub-component for demo purpose
    '!docs/data/charts/references/ReferencePoint.js', // sub-component for demo purpose
    '!docs/data/charts/scatter/ScatterWebGLRenderer.js', // Timeout due to the large number of points.
    '!docs/data/charts/scatter/ScatterAsyncRenderer.js', // Progressive renderer paints over several animation frames, screenshots are unstable.
    '!docs/data/charts/range-bar/WebGLRangeBars.js', // Timeout due to the large number of bars.

    // Exclude shared utility files that don't have a default export
    '!docs/data/**/shared/*',

    // Streaming demos conflict with the fake timers (cancelAnimationFrame on native timer)
    '!docs/data/chat/core/state/ControlledStateHeadlessChat.js',

    // Exclude codesandbox embedded demos since they're not using packages built from the branch anyway.
    '!docs/data/migration/migration-pickers-v5/MobileKeyboardView.js',
    '!docs/data/migration/migration-data-grid-v4/CoreV5WithCoreV4.js',
    //
  ],
  { eager: true, import: 'default' },
);
Object.keys(docsImports).forEach((path: string) => {
  const [name, ...suiteArray] = path
    .replace('../../docs/data/', '')
    .replace('.js', '')
    .split('/')
    .reverse();
  const suite = `docs-${suiteArray.reverse().join('-')}`;

  if (docsImports[path] === undefined) {
    return;
  }

  tests.push({
    path,
    suite,
    name,
    case: docsImports[path],
  });
});

const regressionsImports = import.meta.glob<React.ComponentType>('./data-grid/**/*.{js,tsx}', {
  eager: true,
  import: 'default',
});
Object.keys(regressionsImports).forEach((path: string) => {
  const name = removeExtension(path.replace('./data-grid/', ''));
  const suite = `test-regressions-data-grid`;

  tests.push({
    path,
    suite,
    name,
    case: regressionsImports[path],
  });
});

const chartsImports = import.meta.glob<React.ComponentType>('./charts/**/*.{js,tsx}', {
  eager: true,
  import: 'default',
});
Object.keys(chartsImports).forEach((path: string) => {
  const name = removeExtension(path.replace('./charts/', ''));
  const suite = `test-regressions-charts`;

  tests.push({
    path,
    suite,
    name,
    case: chartsImports[path],
  });
});

const pickersImports = import.meta.glob<React.ComponentType>('./pickers/**/*.{js,tsx}', {
  eager: true,
  import: 'default',
});
Object.keys(pickersImports).forEach((path: string) => {
  const name = removeExtension(path.replace('./pickers/', ''));
  const suite = `test-regressions-pickers`;

  tests.push({
    path,
    suite,
    name,
    case: pickersImports[path],
  });
});

const treeViewImports = import.meta.glob<React.ComponentType>('./tree-view/**/*.{js,tsx}', {
  eager: true,
  import: 'default',
});
Object.keys(treeViewImports).forEach((path: string) => {
  const name = removeExtension(path.replace('./tree-view/', ''));
  const suite = `test-regressions-tree-view`;

  tests.push({
    path,
    suite,
    name,
    case: treeViewImports[path],
  });
});

const schedulerImports = import.meta.glob<React.ComponentType>('./scheduler/**/*.{js,tsx}', {
  eager: true,
  import: 'default',
});
Object.keys(schedulerImports).forEach((path: string) => {
  const name = removeExtension(path.replace('./scheduler/', ''));
  const suite = `test-regressions-scheduler`;

  tests.push({
    path,
    suite,
    name,
    case: schedulerImports[path],
  });
});

// Bespoke composites used to assemble the product overview pages
// (`/x/react-<product>`). They are not picked up by the `docs/data/**` glob
// above and otherwise have no Argos coverage.
const overviewsImports = import.meta.glob<React.ComponentType>(
  [
    // Charts
    'docs/src/modules/components/overview/charts/mainDemo/MainDemo.tsx',
    'docs/src/modules/components/overview/charts/featuresHighlight/FeaturesHighlight.tsx',
    'docs/src/modules/components/overview/charts/ChartsCommunityOrPro.tsx',
    'docs/src/modules/components/overview/charts/essentialCharts/EssentialCharts.tsx',
    'docs/src/modules/components/overview/charts/advancedCharts/AdvancedChartDemo.tsx',
    'docs/src/modules/components/overview/charts/advancedFeatures/AdvancedFeatures.tsx',
    // Date Pickers
    'docs/src/modules/components/overview/pickers/MainDemo.tsx',
    'docs/src/modules/components/overview/pickers/PickersFeatureHighlight.tsx',
    'docs/src/modules/components/overview/pickers/PickersCommunityOrPro.tsx',
    'docs/src/modules/components/overview/pickers/PickersCustomization.tsx',
    'docs/src/modules/components/overview/pickers/PickersKeyboard.tsx',
    'docs/src/modules/components/overview/pickers/Internationalization.tsx',
    'docs/src/modules/components/overview/pickers/DateLibraries.tsx',
    // Tree View
    'docs/src/modules/components/overview/tree-view/mainDemo/MainDemo.tsx',
    'docs/src/modules/components/overview/tree-view/TreeViewFeaturesHighlight.tsx',
    'docs/src/modules/components/overview/tree-view/TreeViewCommunityOrPro.tsx',
    'docs/src/modules/components/overview/tree-view/playground/Playground.tsx',
    'docs/src/modules/components/overview/tree-view/advancedFeatures/AdvancedFeatures.tsx',
    'docs/src/modules/components/overview/tree-view/TreeViewKeyboard.tsx',
    // Scheduler
    'docs/src/modules/components/overview/scheduler/mainDemo/MainDemo.tsx',
    'docs/src/modules/components/overview/scheduler/SchedulerFeaturesHighlight.tsx',
    'docs/src/modules/components/overview/scheduler/SchedulerCommunityOrPremium.tsx',
    // Chat
    'docs/src/modules/components/overview/chat/mainDemo/MainDemo.tsx',
    'docs/src/modules/components/overview/chat/ChatFeaturesHighlight.tsx',
    'docs/src/modules/components/overview/chat/ChatCommunityOrPro.tsx',
  ],
  { eager: true, import: 'default' },
);
Object.keys(overviewsImports).forEach((path: string) => {
  if (overviewsImports[path] === undefined) {
    return;
  }
  const product = path.split('/overview/')[1].split('/')[0];
  const name = removeExtension(path.split('/').pop()!);
  const suite = `test-regressions-overviews-${product}`;

  tests.push({
    path,
    suite,
    name,
    case: overviewsImports[path],
  });
});

export const testsBySuite = tests.reduce(
  (acc, test) => {
    if (!acc[test.suite]) {
      acc[test.suite] = [];
    }
    acc[test.suite].push(test);
    return acc;
  },
  {} as Record<string, Test[]>,
);
