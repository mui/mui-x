import * as React from 'react';
import Typography from '@mui/material/Typography';
import type { BarSeries, BarChartProps } from '@mui/x-charts/BarChart';
import { BarChart } from '@mui/x-charts/BarChart';

const categories = ['A', 'B', 'C'];

const mixedStack = (placement: BarSeries['barLabelPlacement']) =>
  [
    { data: [4, -2, 3], stack: 'a', barLabel: 'value', barLabelPlacement: placement },
    { data: [-3, 3, -1], stack: 'a', barLabel: 'value', barLabelPlacement: placement },
    { data: [2, -6, -2], stack: 'a', barLabel: 'value', barLabelPlacement: placement },
  ] satisfies BarSeries[];

const positiveStack = [
  { data: [2, 4, 1], stack: 'a', barLabel: 'value', barLabelPlacement: 'outside' },
  { data: [3, 1, 2], stack: 'a', barLabel: 'value', barLabelPlacement: 'outside' },
] satisfies BarSeries[];

const unstacked = [
  { data: [2, 6, 1], barLabel: 'value', barLabelPlacement: 'outside' },
] satisfies BarSeries[];

const withBaseline = (series: BarSeries[], baseline: BarSeries['baseline']) =>
  series.map((item, index) => (index === 0 ? { ...item, baseline } : item));

const horizontal = (series: BarSeries[]) =>
  series.map((item) => ({ ...item, layout: 'horizontal' as const }));

const rows: {
  title: string;
  series: BarSeries[];
  baseline: BarSeries['baseline'];
  layout?: 'horizontal';
  max?: number;
}[] = [
  { title: "Mixed stack, 'min', outside", series: mixedStack('outside'), baseline: 'min' },
  { title: "Mixed stack, 'min', center", series: mixedStack('center'), baseline: 'min' },
  { title: "Positive stack, 'max', outside", series: positiveStack, baseline: 'max' },
  {
    title: "Horizontal mixed stack, 'min'",
    series: horizontal(mixedStack('outside')),
    baseline: 'min',
    layout: 'horizontal',
  },
  { title: 'Unstacked, baseline 3', series: unstacked, baseline: 3, max: 8 },
];

function Chart({
  series,
  layout,
  max,
}: {
  series: BarSeries[];
  layout?: 'horizontal';
  max?: number;
}) {
  const axes: Pick<BarChartProps, 'xAxis' | 'yAxis'> =
    layout === 'horizontal'
      ? { yAxis: [{ data: categories, width: 30 }] }
      : { xAxis: [{ data: categories }], yAxis: [{ width: 30, max }] };

  return (
    <BarChart
      {...axes}
      series={series}
      width={260}
      height={180}
      margin={{ top: 15, right: 15, bottom: 0, left: 0 }}
      hideLegend
    />
  );
}

export default function BarBaselineStackLabels() {
  return (
    <div style={{ display: 'grid', gap: 4, gridTemplateColumns: 'auto 260px 260px' }}>
      <div />
      <Typography sx={{ justifySelf: 'center' }}>Without baseline</Typography>
      <Typography sx={{ justifySelf: 'center' }}>With baseline</Typography>
      {rows.map(({ title, series, baseline, layout, max }) => (
        <React.Fragment key={title}>
          <Typography variant="body2" sx={{ alignSelf: 'center', maxWidth: 120 }}>
            {title}
          </Typography>
          <Chart series={series} layout={layout} max={max} />
          <Chart series={withBaseline(series, baseline)} layout={layout} max={max} />
        </React.Fragment>
      ))}
    </div>
  );
}
