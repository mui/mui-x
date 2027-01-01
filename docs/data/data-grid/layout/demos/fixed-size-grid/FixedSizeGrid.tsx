import { DataGrid } from '@mui/x-data-grid';
import { useDemoData } from '@mui/x-data-grid-generator';

export default function FixedSizeGrid() {
  const { data } = useDemoData({
    dataSet: 'Commodity',
    rowLength: 5,
    maxColumns: 6,
  });

  return (
    <div style={{ width: '100%' }}>
      {/* @focus-start */}
      <div style={{ height: 350, width: '100%' }}>
        <DataGrid {...data} />
      </div>
      {/* @focus-end */}
    </div>
  );
}
