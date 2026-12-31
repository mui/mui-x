import * as React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { BarChart } from '@mui/x-charts/BarChart';
import { PieChart } from '@mui/x-charts/PieChart';
import type { HighlightItemIdentifier } from '@mui/x-charts/models';
import type { GridColDef } from '@mui/x-data-grid';
import { DataGrid } from '@mui/x-data-grid';
import pullRequests from './mergedPullRequests2025.json';

type PullRequest = (typeof pullRequests)[number];

type Filters = { month?: string; product?: string };

const products = [
  'Charts',
  'Data Grid',
  'Scheduler',
  'Date and Time Pickers',
  'Tree View',
  'Docs',
  'Infrastructure',
];

const months = ['2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12'];

const monthFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: 'numeric',
});

const formatMonth = (month: string) =>
  monthFormatter.format(new Date(`${month}-01T00:00`));

const countBy = (rows: PullRequest[], predicate: (row: PullRequest) => boolean) =>
  rows.reduce((count, row) => (predicate(row) ? count + 1 : count), 0);

const barSeries = products.map((product) => ({
  id: product,
  label: product,
  stack: 'total',
  highlightScope: { highlight: 'item', fade: 'global' } as const,
  data: months.map((month) =>
    countBy(
      pullRequests,
      (row) => row.product === product && row.mergedAt.startsWith(month),
    ),
  ),
}));

const columns: GridColDef<PullRequest>[] = [
  {
    field: 'id',
    headerName: 'PR',
    width: 80,
    renderCell: ({ value }) => (
      <Link
        href={`https://github.com/mui/mui-x/pull/${value}`}
        target="_blank"
        rel="noopener"
      >
        #{value}
      </Link>
    ),
  },
  { field: 'title', headerName: 'Title', flex: 1, minWidth: 260 },
  {
    field: 'product',
    headerName: 'Product',
    type: 'singleSelect',
    valueOptions: products,
    width: 140,
  },
  {
    field: 'mergedAt',
    headerName: 'Merged',
    type: 'date',
    width: 110,
    valueGetter: (value: string) => new Date(`${value}T00:00`),
  },
  {
    field: 'changes',
    headerName: 'Lines changed',
    type: 'number',
    width: 130,
    valueGetter: (value, row) => row.additions + row.deletions,
    renderCell: ({ row }) => (
      <span>
        <Box component="span" sx={{ color: 'success.main' }}>
          +{row.additions}
        </Box>{' '}
        <Box component="span" sx={{ color: 'error.main' }}>
          −{row.deletions}
        </Box>
      </span>
    ),
  },
];

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="h6" component="p">
        {value}
      </Typography>
    </div>
  );
}

export default function ChartDrillDown() {
  const [filters, setFilters] = React.useState<Filters>({});

  const { month, product } = filters;
  const [barHighlight, setBarHighlight] =
    React.useState<HighlightItemIdentifier<'bar'> | null>(null);
  const [pieHighlight, setPieHighlight] =
    React.useState<HighlightItemIdentifier<'pie'> | null>(null);

  const monthRows = React.useMemo(
    () =>
      month
        ? pullRequests.filter((row) => row.mergedAt.startsWith(month))
        : pullRequests,
    [month],
  );

  const rows = React.useMemo(
    () => (product ? monthRows.filter((row) => row.product === product) : monthRows),
    [monthRows, product],
  );

  const pieData = products.map((name, index) => ({
    id: index,
    label: name,
    value: countBy(monthRows, (row) => row.product === name),
  }));

  const linesAdded = rows.reduce((sum, row) => sum + row.additions, 0);
  const linesRemoved = rows.reduce((sum, row) => sum + row.deletions, 0);

  return (
    <Stack spacing={2} sx={{ width: '100%' }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <Box sx={{ flex: 2, minWidth: 0 }}>
          <Typography variant="subtitle2">Merged pull requests per month</Typography>
          <BarChart
            height={320}
            series={barSeries}
            xAxis={[{ data: months, valueFormatter: formatMonth }]}
            yAxis={[{ width: 40 }]}
            highlightedItem={barHighlight}
            onHighlightChange={setBarHighlight}
            // `onAxisClick` fires before `onItemClick`, so a bar click keeps its product.
            onAxisClick={(event, data) => {
              if (data) {
                setFilters({ month: String(data.axisValue) });
              }
            }}
            onItemClick={(event, item) => {
              setFilters({
                month: months[item.dataIndex],
                product: String(item.seriesId),
              });
            }}
          />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle2">
            By product · {month ? formatMonth(month) : 'Jul–Dec 2025'}
          </Typography>
          <PieChart
            height={320}
            hideLegend
            highlightedItem={pieHighlight}
            onHighlightChange={setPieHighlight}
            series={[
              {
                id: 'products',
                data: pieData,
                innerRadius: 50,
                paddingAngle: 1,
                cornerRadius: 4,
                highlightScope: { highlight: 'item', fade: 'global' },
              },
            ]}
            onItemClick={(event, item) => {
              setFilters((prev) => ({ ...prev, product: products[item.dataIndex] }));
            }}
          />
        </Box>
      </Stack>

      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{ alignItems: 'center', flexWrap: 'wrap', minHeight: 32 }}
      >
        {!month && !product && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Click a bar, a month, or a slice to drill down into its pull requests.
            Click a row to find it in the charts.
          </Typography>
        )}
        {month && (
          <Chip
            label={`Month: ${formatMonth(month)}`}
            onDelete={() => setFilters((prev) => ({ ...prev, month: undefined }))}
          />
        )}
        {product && (
          <Chip
            label={`Product: ${product}`}
            onDelete={() => setFilters((prev) => ({ ...prev, product: undefined }))}
          />
        )}
        {month && product && (
          <Button size="small" onClick={() => setFilters({})}>
            Clear all
          </Button>
        )}
      </Stack>

      <Stack direction="row" spacing={4} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Stat label="Pull requests" value={rows.length} />
        <Stat label="Lines added" value={`+${linesAdded.toLocaleString('en-US')}`} />
        <Stat
          label="Lines removed"
          value={`−${linesRemoved.toLocaleString('en-US')}`}
        />
      </Stack>

      <Box sx={{ height: 420 }}>
        <DataGrid
          rows={rows}
          columns={columns}
          density="compact"
          showToolbar
          initialState={{
            sorting: { sortModel: [{ field: 'mergedAt', sort: 'desc' }] },
            pagination: { paginationModel: { pageSize: 25 } },
          }}
          pageSizeOptions={[25, 50, 100]}
          onRowSelectionModelChange={(selection) => {
            const [id] = selection.ids;
            const row = pullRequests.find((pullRequest) => pullRequest.id === id);
            if (!row) {
              setBarHighlight(null);
              setPieHighlight(null);
              return;
            }
            setBarHighlight({
              seriesId: row.product,
              dataIndex: months.indexOf(row.mergedAt.slice(0, 7)),
            });
            setPieHighlight({
              seriesId: 'products',
              dataIndex: products.indexOf(row.product),
            });
          }}
        />
      </Box>
    </Stack>
  );
}
