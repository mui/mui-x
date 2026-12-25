import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import SearchIcon from '@mui/icons-material/Search';
import {
  DataGridPremium,
  useGridApiRef,
  useKeepGroupedColumnsHidden,
} from '@mui/x-data-grid-premium';
import { useDemoData } from '@mui/x-data-grid-generator';
import { useGridFind } from './useGridFind';
import { GridFindContainer } from './GridFindBar';

const VISIBLE_FIELDS = [
  'commodity',
  'traderName',
  'traderEmail',
  'quantity',
  'status',
  'unitPrice',
  'counterPartyCountry',
  'tradeDate',
];

export default function FindAndReplace() {
  // @focus-start @padding 1
  const apiRef = useGridApiRef();
  const { data, loading } = useDemoData({
    dataSet: 'Commodity',
    rowLength: 10000,
    editable: true,
    visibleFields: VISIBLE_FIELDS,
  });
  const find = useGridFind(apiRef);

  const initialState = useKeepGroupedColumnsHidden({
    apiRef,
    initialState: {
      ...data.initialState,
      rowGrouping: { model: ['commodity'] },
    },
  });

  return (
    <div style={{ width: '100%' }}>
      <Stack direction="row" spacing={1} sx={{ mb: 1, alignItems: 'center' }}>
        <Button
          size="small"
          variant="outlined"
          startIcon={<SearchIcon />}
          onClick={find.open}
        >
          Find
        </Button>
        <Typography variant="body2" color="text.secondary">
          or click a cell and press Ctrl+F (⌘F on macOS)
        </Typography>
      </Stack>
      <GridFindContainer find={find} style={{ height: 500 }}>
        <DataGridPremium
          {...data}
          loading={loading}
          apiRef={apiRef}
          disableRowSelectionOnClick
          initialState={initialState}
          getCellClassName={find.getCellClassName}
          historyEventHandlers={find.historyEventHandlers}
        />
      </GridFindContainer>
    </div>
  );
  // @focus-end
}
