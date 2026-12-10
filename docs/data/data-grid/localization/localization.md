# Data Grid - Localization

<p class="description">The Data Grid's localization features provide the appropriate translations and formatting for users around the world.</p>

The default locale of MUI X is English (United States).
To use other locales, follow the instructions below.

## Translation keys

You can use the `localeText` prop to pass in your own text and translations.
You can find all the translation keys supported in [the source](https://github.com/mui/mui-x/blob/-/packages/x-data-grid/src/constants/localeTextConstants.ts)
in the GitHub repository.
In the following example, the label of the quick filter placeholder is customized.

{{"component": "file://./demos/custom-locale-text-grid/index.ts", "bg": "inline"}}

## Locale text

The default locale of MUI X is English (United States).

You can use the theme to configure the locale text:

```jsx
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { DataGrid } from '@mui/x-data-grid';
import { bgBG } from '@mui/x-data-grid/locales';
// Or import { bgBG } from '@mui/x-data-grid-pro/locales';
// Or import { bgBG } from '@mui/x-data-grid-premium/locales';

const theme = createTheme(
  {
    palette: {
      primary: { main: '#1976d2' },
    },
  },
  bgBG,
);

<ThemeProvider theme={theme}>
  <DataGrid />
</ThemeProvider>;
```

Note that `createTheme()` accepts any number of arguments.
If you are already using the [translations of the core components](/material-ui/guides/localization/#locale-text), you can add `bgBG` as a new argument.
The same import works for Data Grid Pro as it's an extension of Data Grid.

```jsx
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { DataGrid } from '@mui/x-data-grid';
import { bgBG } from '@mui/x-data-grid/locales';
import { bgBG as pickersBgBG } from '@mui/x-date-pickers/locales';
import { bgBG as coreBgBG } from '@mui/material/locale';

const theme = createTheme(
  {
    palette: {
      primary: { main: '#1976d2' },
    },
  },
  bgBG, // x-data-grid translations
  pickersBgBG, // x-date-pickers translations
  coreBgBG, // core translations
);

<ThemeProvider theme={theme}>
  <DataGrid />
</ThemeProvider>;
```

If you want to pass language translations directly to the Data Grid without using `createTheme()` and `ThemeProvider`, you can directly load the language translations from `@mui/x-data-grid/locales`.

```jsx
import { DataGrid } from '@mui/x-data-grid';
import { nlNL } from '@mui/x-data-grid/locales';

<DataGrid localeText={nlNL.components.MuiDataGrid.defaultProps.localeText} />;
```

### Supported locales

{{"component": "file://./demos/data-grid-localisation-table-no-snap/index.ts", "hideToolbar": true, "bg": "inline"}}

You can [find the source](https://github.com/mui/mui-x/tree/HEAD/packages/x-data-grid/src/locales) in the GitHub repository.

To create your own translation or to customize the English text, copy this file to your project, make any changes needed and import the locale from there.
Note that these translations of the Data Grid component depend on the [Localization strategy](/material-ui/guides/localization/) of the whole library.

You can also run the `pnpm l10n:llm` CLI script to translate missing locales for specific packages and locales using an LLM.
The interactive CLI will guide you through the process of selecting the packages and locales to translate, and then it will generate a prompt for the LLM to translate the missing locales.

## RTL Support

Right-to-left languages such as Arabic, Persian, or Hebrew are supported.
Follow [this guide](/material-ui/customization/right-to-left/) to use them.

The example below demonstrates how to use an RTL language (Arabic) with the Data Grid.

{{"component": "file://./demos/data-grid-rtl/index.ts", "bg": "inline"}}

## Number formatting

The footer and the pagination format their numbers with the `formatNumber` locale text: the selected row count, the total row count, the displayed rows, and the numeric page size options.
Each locale uses its own separators and Latin digits. The `arSD` locale uses Arabic-Indic digits.

To change the format, pass your own `formatNumber` function.
The example below uses Swiss separators with the German translations:

{{"component": "file://./demos/number-formatting/index.ts", "bg": "inline"}}

To use the digits of a different numbering system, pass a formatter for a locale that uses them, for example Persian digits:

```jsx
import { faIR } from '@mui/x-data-grid/locales';

const localeText = {
  ...faIR.components.MuiDataGrid.defaultProps.localeText,
  formatNumber: new Intl.NumberFormat('fa-IR').format,
};
```

:::warning
Arabic-Indic digits, for example from `ar-EG`, change the visual order of a number range in a left-to-right grid: the first page shows as `٢٥–١`.
Use these digits with a [right-to-left](#rtl-support) grid, or isolate each number:

```jsx
const format = new Intl.NumberFormat('ar-EG').format;
const formatNumber = (value) => `\u2068${format(value)}\u2069`;
```

:::

The numeric cells use the locale of the browser.
To format the footer numbers in the same way, use `formatNumber: (value) => value.toLocaleString()`.

The `footerRowSelected`, `footerTotalVisibleRows`, and `paginationDisplayedRows` locale texts receive the `formatNumber` function as an argument.
Use it when you write your own version of these texts.
When you take one of these texts from a different locale, also take the `formatNumber` of that locale.

## API

- [DataGrid](/x/api/data-grid/data-grid/)
- [DataGridPro](/x/api/data-grid/data-grid-pro/)
- [DataGridPremium](/x/api/data-grid/data-grid-premium/)
