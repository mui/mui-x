import { createTheme } from '@mui/material/styles';

createTheme({
  components: {
    MuiDataGrid: {
      defaultProps: {
        checkboxSelection: true,
        // @ts-expect-error invalid DataGrid prop
        disableMultipleColumnsFiltering: true,
        slotProps: {
          baseIcon: {
            fontSize: 'medium',
            className: 'icon',
          },
        },
      },
      styleOverrides: {
        root: {
          backgroundColor: 'red',
        },
        // @ts-expect-error invalid class key
        wrong: {
          display: 'flex',
        },
      },
    },
  },
});

createTheme({
  components: {
    MuiDataGrid: {
      defaultProps: {
        slotProps: {
          baseIcon: {
            // @ts-expect-error invalid baseIcon fontSize
            fontSize: 'huge',
          },
        },
      },
    },
  },
});
