import * as React from 'react';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import { BarChart } from '@mui/x-charts/BarChart';
import { DataGrid, GridColDef } from '@mui/x-data-grid';

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const regions = ['Europe', 'Americas', 'Asia'];
const products = ['Laptop', 'Monitor', 'Keyboard', 'Headset'];

type Order = {
  id: number;
  month: string;
  region: string;
  product: string;
  amount: number;
};

const orders: Order[] = months
  .flatMap((month, monthIndex) =>
    regions.flatMap((region, regionIndex) =>
      Array.from({ length: 2 + ((monthIndex * 5 + regionIndex * 3) % 6) }, () => ({
        month,
        region,
      })),
    ),
  )
  .map((order, index) => ({
    ...order,
    id: index + 1,
    product: products[(index * 5) % products.length],
    amount: 150 + ((index * 7919) % 1350),
  }));

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

const series = regions.map((region) => ({
  id: region,
  label: region,
  data: months.map((month) =>
    orders
      .filter((order) => order.month === month && order.region === region)
      .reduce((sum, order) => sum + order.amount, 0),
  ),
  valueFormatter: (value: number | null) =>
    value === null ? '' : currencyFormatter.format(value),
}));

const columns: GridColDef<Order>[] = [
  { field: 'id', headerName: 'Order', width: 90 },
  { field: 'month', headerName: 'Month', width: 100 },
  { field: 'region', headerName: 'Region', width: 120 },
  { field: 'product', headerName: 'Product', flex: 1 },
  {
    field: 'amount',
    headerName: 'Amount',
    type: 'number',
    width: 120,
    valueFormatter: (value: number) => currencyFormatter.format(value),
  },
];

type Selection = { month: string; region?: string };

export default function ChartDrillDown() {
  const [selection, setSelection] = React.useState<Selection | null>(null);

  const rows = React.useMemo(
    () =>
      selection
        ? orders.filter(
            (order) =>
              order.month === selection.month &&
              (!selection.region || order.region === selection.region),
          )
        : orders,
    [selection],
  );

  return (
    <Stack spacing={2} sx={{ width: '100%' }}>
      <BarChart
        height={300}
        series={series}
        xAxis={[{ data: months }]}
        yAxis={[
          { width: 60, valueFormatter: (value: number) => `$${value / 1000}k` },
        ]}
        onAxisClick={(event, data) => {
          if (data) {
            setSelection({ month: String(data.axisValue) });
          }
        }}
        onItemClick={(event, item) => {
          setSelection({
            month: months[item.dataIndex],
            region: String(item.seriesId),
          });
        }}
      />
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: 'center', minHeight: 32 }}
      >
        <Typography variant="body2">
          {selection
            ? `${rows.length} orders behind the selection`
            : 'Click a bar or a month to drill down into its orders'}
        </Typography>
        {selection && (
          <Chip
            size="small"
            label={[selection.month, selection.region].filter(Boolean).join(' · ')}
            onDelete={() => setSelection(null)}
          />
        )}
      </Stack>
      <div style={{ height: 320 }}>
        <DataGrid
          rows={rows}
          columns={columns}
          density="compact"
          showToolbar
          initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
          pageSizeOptions={[25]}
        />
      </div>
    </Stack>
  );
}
