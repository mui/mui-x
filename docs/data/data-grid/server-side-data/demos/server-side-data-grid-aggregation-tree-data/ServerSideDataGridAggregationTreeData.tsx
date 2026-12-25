import * as React from 'react';
import type { GridDataSource, GridGetRowsResponse } from '@mui/x-data-grid-premium';
import { DataGridPremium, useGridApiRef } from '@mui/x-data-grid-premium';
import { useMockServer } from '@mui/x-data-grid-generator';

const dataSetOptions = {
  dataSet: 'Employee' as const,
  rowLength: 1000,
  editable: true,
  treeData: { maxDepth: 3, groupingField: 'name', averageChildren: 5 },
};

const aggregationFunctions = {
  sum: { columnTypes: ['number'] },
  avg: { columnTypes: ['number'] },
  min: { columnTypes: ['number', 'date', 'dateTime'] },
  max: { columnTypes: ['number', 'date', 'dateTime'] },
  size: {},
};

export default function ServerSideDataGridAggregationTreeData() {
  const apiRef = useGridApiRef();
  const { fetchRows, editRow, columns, initialState } =
    useMockServer<GridGetRowsResponse>(dataSetOptions);

  const dataSource: GridDataSource = React.useMemo(
    () => ({
      getRows: async (params) => {
        const urlParams = new URLSearchParams({
          paginationModel: JSON.stringify(params.paginationModel),
          filterModel: JSON.stringify(params.filterModel),
          sortModel: JSON.stringify(params.sortModel),
          groupKeys: JSON.stringify(params.groupKeys),
          aggregationModel: JSON.stringify(params.aggregationModel),
        });
        const getRowsResponse = await fetchRows(
          `https://mui.com/x/api/data-grid?${urlParams.toString()}`,
        );
        return {
          rows: getRowsResponse.rows,
          rowCount: getRowsResponse.rowCount,
          aggregateRow: getRowsResponse.aggregateRow,
        };
      },
      updateRow: (params) => editRow(params.rowId, params.updatedRow),
      getGroupKey: (row) => row[dataSetOptions.treeData.groupingField],
      getChildrenCount: (row) => row.descendantCount,
      getAggregatedValue: (row, field) => row[field],
    }),
    [fetchRows, editRow],
  );

  return (
    <div style={{ width: '100%', height: 400 }}>
      {/* @focus-start */}
      <DataGridPremium
        columns={columns}
        dataSource={dataSource}
        treeData
        apiRef={apiRef}
        initialState={{
          ...initialState,
          aggregation: {
            model: { rating: 'avg', website: 'size' },
          },
        }}
        aggregationFunctions={aggregationFunctions}
        disablePivoting
      />
      {/* @focus-end */}
    </div>
  );
}
