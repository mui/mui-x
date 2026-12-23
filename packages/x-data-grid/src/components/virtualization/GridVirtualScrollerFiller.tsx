import type * as React from 'react';
import { styled } from '@mui/material/styles';
import composeClasses from '@mui/utils/composeClasses';
import { fastMemo } from '@mui/x-internals/fastMemo';
import { vars } from '../../constants/cssVariables';
import { useGridSelector } from '../../hooks/utils/useGridSelector';
import { useGridApiContext } from '../../hooks/utils/useGridApiContext';
import { gridDimensionsSelector } from '../../hooks/features/dimensions';
import { getDataGridUtilityClass } from '../../constants/gridClasses';
import { useGridRootProps } from '../../hooks/utils/useGridRootProps';
import type { DataGridProcessedProps } from '../../models/props/DataGridProps';

const Filler = styled('div', {
  slot: 'internal',
  shouldForwardProp: undefined,
})({
  display: 'flex',
  flexDirection: 'row',
  width: 'var(--DataGrid-rowWidth)',
  boxSizing: 'border-box',
});

const Pinned = styled('div', {
  slot: 'internal',
  shouldForwardProp: undefined,
})({
  position: 'sticky',
  height: '100%',
  boxSizing: 'border-box',
  borderTop: '1px solid var(--rowBorderColor)',
  backgroundColor: vars.cell.background.pinned,
});
const PinnedLeft = styled(Pinned, {
  slot: 'internal',
})({
  left: 0,
});
const PinnedRight = styled(Pinned, {
  slot: 'internal',
})({
  right: 0,
});

const Main = styled('div', {
  slot: 'internal',
  shouldForwardProp: undefined,
})({
  flexGrow: 1,
  borderTop: '1px solid var(--rowBorderColor)',
});

type Props = {
  /** The number of rows */
  rowsLength: number;
};

const useUtilityClasses = (ownerState: Pick<DataGridProcessedProps, 'classes'>) => {
  const { classes } = ownerState;
  const slots = {
    root: ['filler'],
    pinnedLeft: ['filler--pinnedLeft'],
    pinnedRight: ['filler--pinnedRight'],
  };

  return composeClasses(slots, getDataGridUtilityClass, classes);
};

function GridVirtualScrollerFiller({ rowsLength }: Props) {
  const rootProps = useGridRootProps();
  const classes = useUtilityClasses(rootProps);
  const apiRef = useGridApiContext();
  const {
    viewportOuterSize,
    minimumSize,
    hasScrollX,
    hasScrollY,
    scrollbarSize,
    leftPinnedWidth,
    rightPinnedWidth,
  } = useGridSelector(apiRef, gridDimensionsSelector);

  const height = hasScrollX ? scrollbarSize : 0;
  const needsLastRowBorder = viewportOuterSize.height - minimumSize.height > 0;

  if (height === 0 && !needsLastRowBorder) {
    return null;
  }

  return (
    <Filler
      className={classes.root}
      role="none"
      style={
        {
          height,
          '--rowBorderColor': rowsLength === 0 ? 'transparent' : 'var(--DataGrid-rowBorderColor)',
        } as React.CSSProperties
      }
    >
      {leftPinnedWidth > 0 && (
        <PinnedLeft className={classes.pinnedLeft} style={{ width: leftPinnedWidth }} />
      )}
      <Main />
      {rightPinnedWidth > 0 && (
        <PinnedRight
          className={classes.pinnedRight}
          style={{ width: rightPinnedWidth + (hasScrollY ? scrollbarSize : 0) }}
        />
      )}
    </Filler>
  );
}

const Memoized = fastMemo(GridVirtualScrollerFiller);

export { Memoized as GridVirtualScrollerFiller };
