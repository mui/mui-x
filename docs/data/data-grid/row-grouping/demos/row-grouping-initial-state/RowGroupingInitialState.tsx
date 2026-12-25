import { DataGridPremium } from '@mui/x-data-grid-premium';
import { useMovieData } from '@mui/x-data-grid-generator';

export default function RowGroupingInitialState() {
  const data = useMovieData();

  return (
    <div style={{ height: 400, width: '100%' }}>
      {/* @focus-start */}
      <DataGridPremium
        {...data}
        disableRowSelectionOnClick
        initialState={{
          rowGrouping: {
            model: ['company', 'director'],
          },
        }}
      />
      {/* @focus-end */}
    </div>
  );
}
