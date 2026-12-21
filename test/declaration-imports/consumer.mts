import type * as React from 'react';
import type proSlots from '@mui/x-data-grid-pro/material';
import type premiumSlots from '@mui/x-data-grid-premium/material';
import '@mui/x-date-pickers-pro';
import type { useRichTreeViewProApiRef } from '@mui/x-tree-view-pro';

// Keep the Grid roots out of this fixture. Their module augmentations can mask errors in /material.
declare function renderPin(
  props: React.ComponentProps<typeof proSlots.columnMenuPinLeftIcon>,
): void;
declare function renderPivot(props: React.ComponentProps<typeof premiumSlots.pivotIcon>): void;

renderPin({ fontSize: 'small' });
renderPivot({ titleAccess: 'Pivot' });
// @ts-expect-error The icon size must remain typed when consumers skip library checks.
renderPin({ fontSize: 42 });
// @ts-expect-error The icon title must be a string.
renderPivot({ titleAccess: 42 });

interface Item {
  id: string;
  label: string;
  children?: Item[];
}

declare const api: NonNullable<ReturnType<typeof useRichTreeViewProApiRef<Item>>['current']>;
api.addItems({ items: [{ id: '1', label: 'One' }] });
api.updateItemChildren('1');
// @ts-expect-error addItems requires an object containing an items array.
api.addItems('wrong');
// @ts-expect-error The item model requires a label.
api.addItems({ items: [{ id: '1' }] });
