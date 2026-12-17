import type {
  GridGroupingColDefOverride,
  GridValidRowModel,
} from '@mui/x-data-grid-premium';
import {
  DataGridPremium,
  useGridApiRef,
  useKeepGroupedColumnsHidden,
} from '@mui/x-data-grid-premium';
import { formulaFeature } from '@mui/x-data-grid-premium/formula';
import { useMovieData } from '@mui/x-data-grid-generator';

const groupingColDef: GridGroupingColDefOverride<GridValidRowModel> = {
  leafField: 'title',
};

export default function ColumnMenuGridPremium() {
  const apiRef = useGridApiRef();
  const data = useMovieData();

  const initialState = useKeepGroupedColumnsHidden({
    apiRef,
    initialState: {
      aggregation: {
        model: {
          gross: 'avg',
        },
      },
      columns: {
        columnVisibilityModel: {
          cinematicUniverse: false,
          title: false,
        },
      },
      rowGrouping: {
        model: ['company'],
      },
      computedColumns: {
        model: [
          {
            field: 'grossMillions',
            headerName: 'Gross (millions)',
            formula: '=ROUND(gross / 1000000, 1)',
            type: 'number',
          },
        ],
      },
    },
  });

  return (
    <div style={{ height: 400, width: '100%' }}>
      {/* @focus-start */}
      <DataGridPremium
        {...data}
        apiRef={apiRef}
        featureDependencies={{ formula: formulaFeature }}
        groupingColDef={groupingColDef}
        initialState={initialState}
      />
      {/* @focus-end */}
    </div>
  );
}
