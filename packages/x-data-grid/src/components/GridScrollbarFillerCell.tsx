import clsx from 'clsx';
import composeClasses from '@mui/utils/composeClasses';
import { getDataGridUtilityClass } from '../constants/gridClasses';
import { useGridRootProps } from '../hooks/utils/useGridRootProps';
import { useGridPrivateApiContext } from '../hooks/utils/useGridPrivateApiContext';
import { usePinnedScrollOffset } from '../hooks/utils/usePinnedScrollOffset';
import { PinnedColumnPosition } from '../internals/constants';
import type { DataGridProcessedProps } from '../models/props/DataGridProps';

const useUtilityClasses = (ownerState: Pick<DataGridProcessedProps, 'classes'>) => {
  const { classes } = ownerState;
  const slots = {
    root: ['scrollbarFiller'],
    pinnedRight: ['scrollbarFiller--pinnedRight'],
  };

  return composeClasses(slots, getDataGridUtilityClass, classes);
};

function GridScrollbarFillerCell({ pinnedRight }: { pinnedRight?: boolean }) {
  const rootProps = useGridRootProps();
  const classes = useUtilityClasses(rootProps);
  const apiRef = useGridPrivateApiContext();
  const pinnedScrollOffset = usePinnedScrollOffset(
    apiRef,
    pinnedRight ? PinnedColumnPosition.RIGHT : undefined,
  );

  return (
    <div
      role="none"
      className={clsx(classes.root, pinnedRight && classes.pinnedRight)}
      style={{ right: pinnedScrollOffset }}
    />
  );
}

export { GridScrollbarFillerCell };
