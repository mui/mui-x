import { BarChartPremium } from '@mui/x-charts-premium/BarChartPremium';
import type { ChartsAxisData } from '@mui/x-charts/models';
import type { Equal, Expect } from '../../utils/typeUtils.js';

export const rangeChart = <BarChartPremium series={[{ type: 'rangeBar', data: [[1, 4]] }]} />;
export type PremiumTypes = [
  // Importing Premium alone must not opt into the range-bar callback override.
  Expect<Equal<ChartsAxisData['seriesValues'][string], number | null | undefined>>,
];
