---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventCalendar, EventCalendarPremium
---

# Event Calendar - Localization

<p class="description">Translate UI labels and date formats to support a global audience.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

The default locale of MUI X is English (United States).

## Translation keys

Use the `localeText` prop to pass in your own text and translations.
You can find all supported translation keys in [the source](https://github.com/mui/mui-x/blob/HEAD/packages/x-scheduler/src/models/translations.ts) on GitHub.
The demo below customizes the labels of the **Today** button and of the view switcher.

{{"demo": "CustomLocaleTextCalendar.js", "bg": "inline", "defaultCodeOpen": false}}

## Locale text

Use the theme to configure the locale text:

```jsx
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import { frFR } from '@mui/x-scheduler/locales';
// Or import { frFR } from '@mui/x-scheduler-premium/locales';

const theme = createTheme(
  {
    palette: {
      primary: { main: '#1976d2' },
    },
  },
  frFR,
);

<ThemeProvider theme={theme}>
  <EventCalendar />
</ThemeProvider>;
```

{{"demo": "LocaleTextCalendar.js", "bg": "inline", "defaultCodeOpen": false}}

The `createTheme()` function accepts any number of arguments.
If you're already using the [translations of the core components](/material-ui/guides/localization/#locale-text), you can add `frFR` as a new argument.
The same import works for `EventCalendarPremium`.

```jsx
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import { frFR } from '@mui/x-scheduler/locales';
import { frFR as pickersFrFR } from '@mui/x-date-pickers/locales';
import { frFR as coreFrFR } from '@mui/material/locale';

const theme = createTheme(
  {
    palette: {
      primary: { main: '#1976d2' },
    },
  },
  frFR, // x-scheduler translations
  pickersFrFR, // x-date-pickers translations
  coreFrFR, // core translations
);

<ThemeProvider theme={theme}>
  <EventCalendar />
</ThemeProvider>;
```

To pass language translations directly to the Event Calendar without using `createTheme()` and `ThemeProvider`, load them from `@mui/x-scheduler/locales`.

```jsx
import { EventCalendar } from '@mui/x-scheduler/event-calendar';
import { frFR } from '@mui/x-scheduler/locales';

<EventCalendar
  localeText={frFR.components.MuiEventCalendar.defaultProps.localeText}
/>;
```

The `localeText` prop replaces the locale text set in the theme.
To customize a few keys of a locale, spread the locale into the prop:

```jsx
<EventCalendar
  localeText={{
    ...frFR.components.MuiEventCalendar.defaultProps.localeText,
    today: 'Maintenant',
  }}
/>
```

### Supported locales

{{"demo": "SchedulerLocalisationTableNoSnap.js", "hideToolbar": true, "bg": "inline"}}

To create your own translation or customize the English text, copy a [locale file](https://github.com/mui/mui-x/tree/HEAD/packages/x-scheduler/src/locales) from GitHub to your project, make any needed changes, and import the locale from there.
These translations follow [Material UI's localization strategy](/material-ui/guides/localization/).

## Date locale

Use the `dateLocale` prop to format the dates, like the names of the days and months, in a locale such as `"fr-FR"`.
Set it with the translations: `localeText` translates the labels, and `dateLocale` formats the dates.
The `dateLocale` prop accepts the locales of [`Intl.DateTimeFormat`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat), with no import.
The dates always use the Gregorian calendar, even when the default calendar of the locale is another one.

The locale also sets the numbering of the weeks, the days of the weekend, the first day of the week unless the [`weekStartsOn` preference](/x/react-scheduler/event-calendar/preferences/) is set, and the 12-hour or 24-hour clock unless the [`ampm` preference](/x/react-scheduler/event-calendar/preferences/) is set.
Add [Unicode extensions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Locale#description) to the locale to change these settings: `"en-US-u-ca-iso8601"` numbers the weeks like ISO 8601, `"en-US-u-fw-mon"` starts them on Monday, `"en-US-u-rg-sazzzz"` uses the weekend of Saudi Arabia, and `"fr-FR-u-hc-h12"` shows the times on a 12-hour clock.

Use the `createDateLocaleTheme()` helper to set the date locale in the theme, next to the translations:

```jsx
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { frFR, createDateLocaleTheme } from '@mui/x-scheduler/locales';
import { EventCalendar } from '@mui/x-scheduler/event-calendar';

const theme = createTheme(
  {
    palette: {
      primary: { main: '#1976d2' },
    },
  },
  frFR,
  createDateLocaleTheme('fr-FR'),
);

<ThemeProvider theme={theme}>
  <EventCalendar />
</ThemeProvider>;
```

{{"demo": "DateLocaleCalendar.js", "bg": "inline", "defaultCodeOpen": false}}

Pass the `dateLocale` prop to override the date locale of the theme, or to set it without a theme:

```jsx
import { EventCalendar } from '@mui/x-scheduler/event-calendar';

<EventCalendar dateLocale="fr-FR" />;
```

## RTL support

Right-to-left languages such as Arabic, Persian, or Hebrew are supported.
Follow the [right-to-left guide](/material-ui/customization/right-to-left/) to set them up.

Set `dir="rtl"` on the `<html>` or `<body>` element, not on a wrapper around the Event Calendar: its dialogs and popovers render at the end of `<body>`, outside of the wrapper.

The demo below uses the Hebrew translations (`heIL`) and the `he-IL` date locale.
The documentation page is left-to-right, so this demo sets `dir="rtl"` on its container instead, and its dialogs and popovers stay left-to-right.

{{"demo": "RTLCalendar.js", "bg": "inline"}}
