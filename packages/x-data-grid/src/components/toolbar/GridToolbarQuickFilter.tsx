import PropTypes from 'prop-types';
import composeClasses from '@mui/utils/composeClasses';
import { styled } from '@mui/material/styles';
import clsx from 'clsx';
import type { GridSlotProps } from '../../models/gridSlotsComponent';
import { getDataGridUtilityClass } from '../../constants';
import { useGridApiContext } from '../../hooks/utils/useGridApiContext';
import { useGridRootProps } from '../../hooks/utils/useGridRootProps';
import type { TextFieldProps } from '../../models/gridBaseSlots';
import type { GridFilterModel } from '../../models/gridFilterModel';
import type { DataGridProcessedProps } from '../../models/props/DataGridProps';
import {
  QuickFilter,
  QuickFilterClear,
  QuickFilterControl,
  QuickFilterTrigger,
} from '../quickFilter';
import { ToolbarButton } from '../toolbarV8';
import { vars } from '../../constants/cssVariables';

export type GridToolbarQuickFilterProps = {
  className?: string;
  /**
   * Function responsible for parsing text input in an array of independent values for quick filtering.
   * @param {string} input The value entered by the user
   * @returns {any[]} The array of value on which quick filter is applied
   * @default (searchText: string) => searchText
   *   .split(' ')
   *   .filter((word) => word !== '')
   */
  quickFilterParser?: (input: string) => any[];
  /**
   * Function responsible for formatting values of quick filter in a string when the model is modified
   * @param {any[]} values The new values passed to the quick filter model
   * @returns {string} The string to display in the text field
   * @default (values: string[]) => values.join(' ')
   */
  quickFilterFormatter?: (values: NonNullable<GridFilterModel['quickFilterValues']>) => string;
  /**
   * The debounce time in milliseconds.
   * @default 150
   */
  debounceMs?: number;
  /**
   * The props used for each slot inside.
   */
  slotProps?: {
    root: TextFieldProps;
  };
};

type OwnerState = Pick<DataGridProcessedProps, 'classes'> & {
  expanded: boolean;
};

const useUtilityClasses = (ownerState: OwnerState) => {
  const { classes } = ownerState;

  const slots = {
    root: ['toolbarQuickFilter'],
    trigger: ['toolbarQuickFilterTrigger'],
    control: ['toolbarQuickFilterControl'],
  };

  return composeClasses(slots, getDataGridUtilityClass, classes);
};

const GridQuickFilterRoot = styled('div', {
  name: 'MuiDataGrid',
  slot: 'ToolbarQuickFilter',
})({
  display: 'grid',
  alignItems: 'center',
});

const GridQuickFilterTrigger = styled(ToolbarButton, {
  name: 'MuiDataGrid',
  slot: 'ToolbarQuickFilterTrigger',
})(({ ownerState }: { ownerState: OwnerState }) => ({
  gridArea: '1 / 1',
  width: 'min-content',
  height: 'min-content',
  zIndex: 1,
  opacity: ownerState.expanded ? 0 : 1,
  pointerEvents: ownerState.expanded ? 'none' : 'auto',
  transition: vars.transition(['opacity']),
}));

// TODO: Use NotRendered from /utils/assert
// Currently causes react-docgen to fail
const GridQuickFilterTextField = styled(
  (_props: GridSlotProps['baseTextField']) => {
    throw new Error('MUI X: Failed assertion: should not be rendered');
  },
  {
    name: 'MuiDataGrid',
    slot: 'ToolbarQuickFilterControl',
  },
)(({ ownerState }: { ownerState: OwnerState }) => ({
  gridArea: '1 / 1',
  overflowX: 'clip',
  width: ownerState.expanded ? 260 : 'var(--trigger-width)',
  opacity: ownerState.expanded ? 1 : 0,
  transition: vars.transition(['width', 'opacity']),
}));

/**
 * @deprecated Use the {@link https://mui.com/x/react-data-grid/components/quick-filter/ Quick Filter} component instead. This component will be removed in a future major release.
 */
function GridToolbarQuickFilter(props: GridToolbarQuickFilterProps) {
  const apiRef = useGridApiContext();
  const rootProps = useGridRootProps();
  const ownerState = {
    classes: rootProps.classes,
    expanded: false,
  };
  const classes = useUtilityClasses(ownerState);

  const { quickFilterParser, quickFilterFormatter, debounceMs, className, slotProps, ...other } =
    props;

  return (
    <QuickFilter
      parser={quickFilterParser}
      formatter={quickFilterFormatter}
      debounceMs={debounceMs}
      render={(quickFilterProps, state) => {
        const currentOwnerState = {
          ...ownerState,
          expanded: state.expanded,
        };
        return (
          <GridQuickFilterRoot {...quickFilterProps} className={clsx(classes.root, className)}>
            <QuickFilterTrigger
              render={(triggerProps) => (
                <rootProps.slots.baseTooltip
                  title={apiRef.current.getLocaleText('toolbarQuickFilterLabel')}
                  enterDelay={0} // Prevents tooltip lagging behind transitioning trigger element
                >
                  <GridQuickFilterTrigger
                    {...triggerProps}
                    className={classes.trigger}
                    ownerState={currentOwnerState}
                    color="default"
                    aria-disabled={state.expanded}
                  >
                    <rootProps.slots.quickFilterIcon
                      fontSize="small"
                      {...rootProps.slotProps?.baseIcon}
                    />
                  </GridQuickFilterTrigger>
                </rootProps.slots.baseTooltip>
              )}
            />
            <QuickFilterControl
              render={({ ref, slotProps: controlSlotProps, ...controlProps }) => (
                <GridQuickFilterTextField
                  as={rootProps.slots.baseTextField}
                  ownerState={currentOwnerState}
                  inputRef={ref}
                  aria-label={apiRef.current.getLocaleText('toolbarQuickFilterLabel')}
                  placeholder={apiRef.current.getLocaleText('toolbarQuickFilterPlaceholder')}
                  size="small"
                  slotProps={{
                    input: {
                      startAdornment: (
                        <rootProps.slots.quickFilterIcon
                          fontSize="small"
                          {...rootProps.slotProps?.baseIcon}
                        />
                      ),
                      endAdornment: controlProps.value ? (
                        <QuickFilterClear
                          render={
                            <rootProps.slots.baseIconButton
                              size="small"
                              edge="end"
                              aria-label={apiRef.current.getLocaleText(
                                'toolbarQuickFilterDeleteIconLabel',
                              )}
                            >
                              <rootProps.slots.quickFilterClearIcon
                                fontSize="small"
                                {...rootProps.slotProps?.baseIcon}
                              />
                            </rootProps.slots.baseIconButton>
                          }
                        />
                      ) : null,
                      ...controlSlotProps?.input,
                    },
                    ...controlSlotProps,
                  }}
                  {...rootProps.slotProps?.baseTextField}
                  {...controlProps}
                  {...slotProps?.root}
                  {...other}
                  className={clsx(classes.control, slotProps?.root?.className)}
                />
              )}
            />
          </GridQuickFilterRoot>
        );
      }}
    />
  );
}

GridToolbarQuickFilter.propTypes /* remove-proptypes */ = {
  // ----------------------------- Warning --------------------------------
  // | These PropTypes are generated from the TypeScript type definitions |
  // | To update them edit the TypeScript types and run "pnpm proptypes"  |
  // ----------------------------------------------------------------------
  className: PropTypes.string,
  /**
   * The debounce time in milliseconds.
   * @default 150
   */
  debounceMs: PropTypes.number,
  /**
   * Function responsible for formatting values of quick filter in a string when the model is modified
   * @param {any[]} values The new values passed to the quick filter model
   * @returns {string} The string to display in the text field
   * @default (values: string[]) => values.join(' ')
   */
  quickFilterFormatter: PropTypes.func,
  /**
   * Function responsible for parsing text input in an array of independent values for quick filtering.
   * @param {string} input The value entered by the user
   * @returns {any[]} The array of value on which quick filter is applied
   * @default (searchText: string) => searchText
   *   .split(' ')
   *   .filter((word) => word !== '')
   */
  quickFilterParser: PropTypes.func,
  /**
   * The props used for each slot inside.
   */
  slotProps: PropTypes.object,
} as any;

/**
 * Demos:
 * - [Filtering - overview](https://mui.com/x/react-data-grid/filtering/)
 * - [Filtering - quick filter](https://mui.com/x/react-data-grid/filtering/quick-filter/)
 *
 * API:
 * - [GridToolbarQuickFilter API](https://mui.com/x/api/data-grid/grid-toolbar-quick-filter/)
 */
export { GridToolbarQuickFilter };
