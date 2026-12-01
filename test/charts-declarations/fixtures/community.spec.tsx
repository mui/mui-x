import { BarChart } from '@mui/x-charts/BarChart';
import type { ChartsAxisData } from '@mui/x-charts/models';
import FlatQueue from '@mui/x-charts-vendor/flatqueue';
import type { Equal, Expect } from '../../utils/typeUtils.js';

export const chart = (
  <BarChart height={300} xAxis={[{ data: ['A', 'B', 'C'] }]} series={[{ data: [4, 2, 5] }]} />
);

export type CommunityTypes = [
  Expect<Equal<ChartsAxisData['seriesValues'][string], number | null | undefined>>,
];

const queue = new FlatQueue<number>();
queue.push(1, 0);
// @ts-expect-error The vendor default export must retain its item type.
queue.push('invalid', 0);
