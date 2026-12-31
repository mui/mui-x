import * as React from 'react';
import {
  createTheme,
  ThemeProvider,
  unstable_enhanceDensity as enhanceMaterialDensity,
} from '@mui/material/styles';
import { RichTreeView } from '@mui/x-tree-view/RichTreeView';
import { useRichTreeViewApiRef } from '@mui/x-tree-view/hooks';
import { unstable_enhanceDensity as enhanceTreeViewDensity } from '@mui/x-tree-view/density';

const theme = enhanceTreeViewDensity(enhanceMaterialDensity(createTheme()));

const items = [
  {
    id: 'grid',
    label: 'Data Grid',
    children: [
      { id: 'grid-community', label: '@mui/x-data-grid' },
      {
        id: 'grid-pro',
        label: '@mui/x-data-grid-pro',
        children: [{ id: 'grid-pro-tree', label: 'Tree data' }],
      },
    ],
  },
  {
    id: 'pickers',
    label: 'Date and Time Pickers',
    children: [{ id: 'pickers-community', label: '@mui/x-date-pickers' }],
  },
  { id: 'charts', label: 'Charts' },
];

export default function DensityTreeView() {
  const apiRef = useRichTreeViewApiRef();

  React.useEffect(() => {
    apiRef.current?.setEditedItem('charts');
  }, [apiRef]);

  return (
    <ThemeProvider theme={theme}>
      <div style={{ width: 320 }}>
        <RichTreeView
          apiRef={apiRef}
          items={items}
          defaultExpandedItems={['grid', 'grid-pro', 'pickers']}
          checkboxSelection
          multiSelect
          defaultSelectedItems={['grid-community']}
          isItemEditable={(item) => item.id === 'charts'}
        />
      </div>
    </ThemeProvider>
  );
}
