import { createTheme } from '@mui/material/styles';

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
