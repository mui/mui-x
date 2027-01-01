import { useDemoData } from '@mui/x-data-grid-generator';
import { DataGrid } from '@mui/x-data-grid';
import { deDE } from '@mui/x-data-grid/locales';

const localeText = {
  ...deDE.components.MuiDataGrid.defaultProps.localeText,
  // Swiss separators, for example 100'000
  formatNumber: new Intl.NumberFormat('de-CH').format,
};

export default function NumberFormatting() {
  const { data } = useDemoData({
    dataSet: 'Commodity',
    rowLength: 100000,
    maxColumns: 6,
  });
  return (
    <div style={{ height: 400, width: '100%' }}>
      {/* @focus-start */}
      <DataGrid {...data} localeText={localeText} />
      {/* @focus-end */}
    </div>
  );
}
