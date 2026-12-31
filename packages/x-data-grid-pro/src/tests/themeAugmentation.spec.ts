import { createTheme } from '@mui/material/styles';

createTheme({
  components: {
    MuiDataGrid: {
      defaultProps: {
        disableMultipleColumnsFiltering: true,
      },
    },
  },
});

createTheme({
  palette: {
    DataGrid: {
      bg: '#f8fafc',
      pinnedBg: '#f1f5f9',
      headerBg: '#eaeff5',
      // @ts-expect-error invalid DataGrid palette key
      wrong: '#000',
    },
  },
});
