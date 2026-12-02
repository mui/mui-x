import { BarChartPro } from '@mui/x-charts-pro/BarChartPro';
import type { ChartsAxisData } from '@mui/x-charts/models';
import type { Equal, Expect } from '../../utils/typeUtils.js';

export const chart = <BarChartPro series={[{ data: [1, 2] }]} />;
export type ProTypes = [
  Expect<Equal<ChartsAxisData['seriesValues'][string], number | null | undefined>>,
];
