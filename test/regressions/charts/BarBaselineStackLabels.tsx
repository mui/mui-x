import * as React from 'react';
import Typography from '@mui/material/Typography';
import type { BarSeries, BarChartProps } from '@mui/x-charts/BarChart';
import { BarChart } from '@mui/x-charts/BarChart';
import { ChartsReferenceLine } from '@mui/x-charts/ChartsReferenceLine';

const categories = ['A', 'B', 'C'];

type Placement = BarSeries['barLabelPlacement'];

const label = (placement: Placement) =>
  ({ barLabel: 'value', barLabelPlacement: placement }) as const;

const positiveStack = (placement: Placement): BarSeries[] => [
  { data: [5, 1.8, 3], stack: 'a', ...label(placement) },
  { data: [2, 3, 1], stack: 'a', ...label(placement) },
];

const mixedStack = (placement: Placement): BarSeries[] => [
  { data: [4, -2, 3], stack: 'a', ...label(placement) },
  { data: [-3, 3, -1], stack: 'a', ...label(placement) },
  { data: [2, -6, -2], stack: 'a', ...label(placement) },
];

const negativeStack = (placement: Placement): BarSeries[] => [
  { data: [-5, -1.8, -3], stack: 'a', ...label(placement) },
  { data: [-2, -3, -1], stack: 'a', ...label(placement) },
];

const unstacked: BarSeries[] = [{ data: [2, 6, 1], ...label('outside') }];

const withBaseline = (series: BarSeries[], baseline: BarSeries['baseline']) =>
  series.map((item, index) => (index === 0 ? { ...item, baseline } : item));

const horizontal = (series: BarSeries[]) =>
  series.map((item) => ({ ...item, layout: 'horizontal' as const }));

const rows: {
  title: string;
  series: BarSeries[];
  baseline: BarSeries['baseline'];
  layout?: 'horizontal';
  min?: number;
  max?: number;
}[] = [
  { title: 'Positive stack, baseline 2, outside', series: positiveStack('outside'), baseline: 2 },
  { title: 'Positive stack, baseline 2, center', series: positiveStack('center'), baseline: 2 },
  { title: 'Negative stack, baseline -2', series: negativeStack('outside'), baseline: -2, min: -9 },
  {
    title: 'Positive stack, baseline -2',
    series: positiveStack('outside'),
    baseline: -2,
    min: -3,
    max: 9,
  },
  {
    title: 'Mixed stack, baseline 1.5 (center line)',
    series: mixedStack('outside'),
    baseline: 1.5,
  },
  {
    title: 'Mixed stack, baseline -1.5 (center line)',
    series: mixedStack('outside'),
    baseline: -1.5,
  },
  { title: "Mixed stack, 'min' (no effect)", series: mixedStack('outside'), baseline: 'min' },
  { title: "Positive stack, 'max' (no effect)", series: positiveStack('outside'), baseline: 'max' },
  {
    title: 'Horizontal positive stack, baseline 2',
    series: horizontal(positiveStack('outside')),
    baseline: 2,
    layout: 'horizontal',
    max: 9,
  },
  { title: 'Unstacked, baseline 3', series: unstacked, baseline: 3, max: 8 },
];

function Chart({
  series,
  layout,
  min,
  max,
  referenceLine,
}: {
  series: BarSeries[];
  layout?: 'horizontal';
  min?: number;
  max?: number;
  referenceLine?: number;
}) {
  const axes: Pick<BarChartProps, 'xAxis' | 'yAxis'> =
    layout === 'horizontal'
      ? { xAxis: [{ min, max }], yAxis: [{ data: categories, width: 30 }] }
      : { xAxis: [{ data: categories }], yAxis: [{ width: 30, min, max }] };

  return (
    <BarChart
      {...axes}
      series={series}
      width={260}
      height={180}
      margin={{ top: 15, right: 15, bottom: 0, left: 0 }}
      hideLegend
    >
      {referenceLine !== undefined &&
        (layout === 'horizontal' ? (
          <ChartsReferenceLine x={referenceLine} lineStyle={{ strokeDasharray: '4 2' }} />
        ) : (
          <ChartsReferenceLine y={referenceLine} lineStyle={{ strokeDasharray: '4 2' }} />
        ))}
    </BarChart>
  );
}

export default function BarBaselineStackLabels() {
  return (
    <div style={{ display: 'grid', gap: 4, gridTemplateColumns: 'auto 260px 260px' }}>
      <div />
      <Typography sx={{ justifySelf: 'center' }}>Without baseline</Typography>
      <Typography sx={{ justifySelf: 'center' }}>With baseline</Typography>
      {rows.map(({ title, series, baseline, layout, min, max }) => (
        <React.Fragment key={title}>
          <Typography variant="body2" sx={{ alignSelf: 'center', maxWidth: 120 }}>
            {title}
          </Typography>
          <Chart series={series} layout={layout} min={min} max={max} />
          <Chart
            series={withBaseline(series, baseline)}
            layout={layout}
            min={min}
            max={max}
            referenceLine={typeof baseline === 'number' ? baseline : undefined}
          />
        </React.Fragment>
      ))}
    </div>
  );
}
