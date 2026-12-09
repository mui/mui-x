import * as React from 'react';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import { RichTreeView } from '@mui/x-tree-view/RichTreeView';
import type { TreeViewDefaultItemModelProperties } from '@mui/x-tree-view/models';

const MUI_X_PRODUCTS: TreeViewDefaultItemModelProperties[] = [
  {
    id: 'grid',
    label: 'Data Grid',
    children: [
      { id: 'grid-community', label: '@mui/x-data-grid' },
      { id: 'grid-pro', label: '@mui/x-data-grid-pro' },
    ],
  },
  { id: 'pickers', label: 'Date and Time Pickers' },
];

export default function RootElementRef() {
  // `RichTreeView` forwards its `ref` to the root `<ul>` element
  const rootRef = React.useRef<HTMLUListElement>(null);
  const highlightTimeout = React.useRef<ReturnType<typeof setTimeout>>(undefined);

  // Cancel the pending timeout when the component unmounts.
  React.useEffect(() => () => clearTimeout(highlightTimeout.current), []);

  const handleHighlight = () => {
    const rootElement = rootRef.current;
    if (!rootElement) {
      return;
    }

    // Re-arm the timer on repeated clicks, so the highlight always lasts 1s.
    clearTimeout(highlightTimeout.current);
    rootElement.style.outline = '2px solid red';
    highlightTimeout.current = setTimeout(() => {
      rootElement.style.outline = '';
    }, 1000);
  };

  return (
    <Stack spacing={2}>
      {/* @focus-start */}
      <div>
        <Button onClick={handleHighlight}>Highlight the root element</Button>
      </div>
      <Box sx={{ minWidth: 250 }}>
        <RichTreeView
          ref={rootRef}
          items={MUI_X_PRODUCTS}
          defaultExpandedItems={['grid']}
        />
      </Box>
      {/* @focus-end */}
    </Stack>
  );
}
