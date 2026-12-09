---
productId: x-scheduler
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: EventTimelinePremium
---

# Event Timeline - Localization

<p class="description">Translate UI labels and date formats to support a global audience.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

The default locale of MUI X is English (United States).

## Translation keys

Use the `localeText` prop to pass in your own text and translations.
You can find all supported translation keys in [the source](https://github.com/mui/mui-x/blob/HEAD/packages/x-scheduler/src/models/translations.ts) on GitHub.
The demo below customizes the header of the resource column.

{{"demo": "CustomLocaleTextTimeline.js", "bg": "inline", "defaultCodeOpen": false}}

The [`resourceColumnLabel`](/x/react-scheduler/event-timeline/resources/#resource-column-label) prop also sets the header of the resource column, and takes priority over `localeText.timelineResourceTitleHeader`.

## Locale text

Use the theme to configure the locale text:

```jsx
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { frFR } from '@mui/x-scheduler-premium/locales';

const theme = createTheme(
  {
    palette: {
      primary: { main: '#1976d2' },
    },
  },
  frFR,
);

<ThemeProvider theme={theme}>
  <EventTimelinePremium />
</ThemeProvider>;
```

{{"demo": "LocaleTextTimeline.js", "bg": "inline", "defaultCodeOpen": false}}

The `createTheme()` function accepts any number of arguments.
If you're already using the [translations of the core components](/material-ui/guides/localization/#locale-text), you can add `frFR` as a new argument.

```jsx
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { frFR } from '@mui/x-scheduler-premium/locales';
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
  <EventTimelinePremium />
</ThemeProvider>;
```

To pass language translations directly to the Event Timeline without using `createTheme()` and `ThemeProvider`, load them from `@mui/x-scheduler-premium/locales`.

```jsx
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';
import { frFR } from '@mui/x-scheduler-premium/locales';

<EventTimelinePremium
  localeText={frFR.components.MuiEventTimeline.defaultProps.localeText}
/>;
```

The `localeText` prop replaces the locale text set in the theme.
To customize a few keys of a locale, spread the locale into the prop:

```jsx
<EventTimelinePremium
  localeText={{
    ...frFR.components.MuiEventTimeline.defaultProps.localeText,
    timelineResourceTitleHeader: 'Équipe',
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

The locale also sets the days of the weekend, the first day of the week unless the [`weekStartsOn` preference](/x/react-scheduler/event-timeline/preferences/) is set, and the 12-hour or 24-hour clock unless the [`ampm` preference](/x/react-scheduler/event-timeline/preferences/) is set.
Add [Unicode extensions](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/Locale#description) to the locale to change these settings: `"en-US-u-fw-mon"` starts the weeks on Monday, `"en-US-u-rg-sazzzz"` uses the weekend of Saudi Arabia, and `"fr-FR-u-hc-h12"` shows the times on a 12-hour clock.

Use the `createDateLocaleTheme()` helper to set the date locale in the theme, next to the translations:

```jsx
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { frFR, createDateLocaleTheme } from '@mui/x-scheduler-premium/locales';
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';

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
  <EventTimelinePremium />
</ThemeProvider>;
```

{{"demo": "DateLocaleTimeline.js", "bg": "inline", "defaultCodeOpen": false}}

Pass the `dateLocale` prop to override the date locale of the theme, or to set it without a theme:

```jsx
import { EventTimelinePremium } from '@mui/x-scheduler-premium/event-timeline-premium';

<EventTimelinePremium dateLocale="fr-FR" />;
```

## RTL support

Right-to-left languages such as Arabic, Persian, or Hebrew are supported.
Follow the [right-to-left guide](/material-ui/customization/right-to-left/) to set them up.

Set `dir="rtl"` on the `<html>` or `<body>` element, not on a wrapper around the Event Timeline: its dialogs and popovers render at the end of `<body>`, outside of the wrapper.

The demo below uses the Hebrew translations (`heIL`) and the `he-IL` date locale.
The documentation page is left-to-right, so this demo sets `dir="rtl"` on its container instead, and its dialogs and popovers stay left-to-right.

{{"demo": "RTLTimeline.js", "bg": "inline"}}
