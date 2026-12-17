import * as React from 'react';
import { DataGridPremium } from '@mui/x-data-grid-premium';
import type {
  DataGridPremiumProps,
  GridPremiumSlotProps,
  GridProSlotProps,
} from '@mui/x-data-grid-premium';
import type { Expect, Equal } from 'test/utils/typeUtils';

declare module '@mui/x-data-grid-premium' {
  interface GridChartsPanelPropsOverrides {
    chartsPanelCustomProp?: string;
  }

  interface HeaderFilterCellPropsOverrides {
    headerFilterCellCustomProp?: string;
  }
}

type SlotPropsArePremium = Expect<
  Equal<NonNullable<DataGridPremiumProps['slotProps']>, GridPremiumSlotProps>
>;

const proSlotProps: GridProSlotProps = { headerFilterCell: {} };

function SlotPropsTest() {
  return (
    <DataGridPremium
      rows={[]}
      columns={[]}
      slotProps={{
        chartsPanel: { chartsPanelCustomProp: 'charts' },
        headerFilterCell: { headerFilterCellCustomProp: 'filter' },
      }}
    />
  );
}

function ProSlotPropsTest() {
  return <DataGridPremium rows={[]} columns={[]} slotProps={proSlotProps} />;
}

function SlotPropsWithUnknownPropTest() {
  return (
    <DataGridPremium
      rows={[]}
      columns={[]}
      slotProps={{
        // @ts-expect-error unknownProp is not in the charts panel props or its overrides
        chartsPanel: { unknownProp: true },
      }}
    />
  );
}
