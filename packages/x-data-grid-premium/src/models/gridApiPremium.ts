import type { GridPrivateOnlyApiCommon } from '@mui/x-data-grid/internals';
import type {
  GridApiCommon,
  GridCallbackDetails,
  GridColumnPinningApi,
  GridControlledStateReasonLookup,
  GridDetailPanelApi,
  GridDetailPanelPrivateApi,
  GridRowPinningApi,
  GridRowMultiSelectionApi,
  GridColumnReorderApi,
  GridRowProApi,
} from '@mui/x-data-grid-pro';
import type {
  GridKeyboardReorderPrivateApi,
  GridRowReorderPrivateApi,
} from '@mui/x-data-grid-pro/internals';
import type { GridInitialStatePremium, GridStatePremium } from './gridStatePremium';
import type { GridRowGroupingApi, GridExcelExportApi, GridAggregationApi } from '../hooks';
import type { GridCellSelectionApi } from '../hooks/features/cellSelection/gridCellSelectionInterfaces';
import type { DataGridPremiumProcessedProps } from './dataGridPremiumProps';
import type {
  GridDataSourcePremiumPrivateApi,
  GridDataSourceApiPremium,
} from '../hooks/features/dataSource/models';
import type { GridAggregationPrivateApi } from '../hooks/features/aggregation/gridAggregationInterfaces';
import type { GridFormulaPrivateApi } from '../hooks/features/formula/gridFormulaInterfaces';
import type {
  GridPivotingApi,
  GridPivotingPrivateApi,
} from '../hooks/features/pivoting/gridPivotingInterfaces';
import type { GridAiAssistantApi } from '../hooks/features/aiAssistant/gridAiAssistantInterfaces';
import type { GridSidebarApi } from '../hooks/features/sidebar/gridSidebarInterfaces';
import type {
  GridChartsIntegrationApi,
  GridChartsIntegrationPrivateApi,
} from '../hooks/features/chartsIntegration/gridChartsIntegrationInterfaces';
import type { GridClipboardImportApi } from '../hooks/features/clipboard/gridClipboardImportInterfaces';
import type { GridHistoryApi } from '../hooks/features/history/gridHistoryInterfaces';
import type {
  GridComputedColumnsApi,
  GridComputedColumnsPrivateApi,
} from '../hooks/features/computedColumns/gridComputedColumnsInterfaces';
import type { GridConditionalFormattingApi } from '../hooks/features/conditionalFormatting/gridConditionalFormattingInterfaces';
import type { GridCellConditionPrivateApi } from '../hooks/features/cellCondition/gridCellConditionInterfaces';

/**
 * The api of Data Grid Premium.
 * TODO: Do not redefine manually the pro features
 */
export interface GridApiPremium
  extends
    GridApiCommon<GridStatePremium, GridInitialStatePremium>,
    GridRowProApi,
    GridColumnPinningApi,
    GridDetailPanelApi,
    GridRowGroupingApi,
    GridExcelExportApi,
    GridAggregationApi,
    GridRowPinningApi,
    GridDataSourceApiPremium,
    GridCellSelectionApi,
    GridClipboardImportApi,
    GridPivotingApi,
    GridAiAssistantApi,
    GridSidebarApi,
    GridChartsIntegrationApi,
    GridHistoryApi,
    GridComputedColumnsApi,
    GridConditionalFormattingApi,
    // APIs that are private in Community plan, but public in Pro and Premium plans
    GridRowMultiSelectionApi,
    GridColumnReorderApi {}

export interface GridPrivateApiPremium
  extends
    GridApiPremium,
    GridPrivateOnlyApiCommon<GridApiPremium, GridPrivateApiPremium, DataGridPremiumProcessedProps>,
    GridDataSourcePremiumPrivateApi,
    GridAggregationPrivateApi,
    // The formula feature is injectable — its private API methods only exist
    // when the feature is provided through `featureDependencies`.
    Partial<GridFormulaPrivateApi>,
    // Registered by the formula feature as well: validation needs the engine.
    Partial<GridComputedColumnsPrivateApi>,
    // Registered by the formula feature: formula conditions need the engine.
    Partial<GridCellConditionPrivateApi>,
    GridDetailPanelPrivateApi,
    GridRowReorderPrivateApi,
    GridKeyboardReorderPrivateApi,
    GridPivotingPrivateApi,
    GridChartsIntegrationPrivateApi {}

/**
 * The details passed to the callbacks of Data Grid Premium, with `apiRef` typed to `GridApiPremium`.
 */
export type GridCallbackDetailsPremium<K extends keyof GridControlledStateReasonLookup = any> =
  GridCallbackDetails<K, GridApiPremium>;
