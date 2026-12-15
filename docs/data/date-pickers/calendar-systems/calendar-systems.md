---
productId: x-date-pickers
title: Date and Time Pickers - Calendar systems
components: LocalizationProvider
githubLabel: 'scope: pickers'
packageName: '@mui/x-date-pickers'
---

# Calendar systems

<p class="description">Use the Date and Time Pickers with non-Gregorian calendars.</p>

## Jalali

You can use either the `AdapterDateFnsJalali` adapter, which is based on [date-fns-jalali](https://www.npmjs.com/package/date-fns-jalali),
or the `AdapterMomentJalaali` adapter, which is based on [moment-jalaali](https://www.npmjs.com/package/moment-jalaali).

The following demo shows how to use the `date-fns-jalali` adapter:

{{"demo": "AdapterJalali.js"}}

:::info
We support `date-fns-jalali` package v2.x, v3.x, and v4.x major versions.

A single adapter cannot work for all `date-fns-jalali` versions, because the way functions are exported has been changed in v3.x.

To use `date-fns-jalali` v2.x, you need to import the adapter from `@mui/x-date-pickers/AdapterDateFnsJalaliV2` instead of `@mui/x-date-pickers/AdapterDateFnsJalali`.

```tsx
// with date-fns-jalali v3.x or v4.x
import { AdapterDateFnsJalali } from '@mui/x-date-pickers/AdapterDateFnsJalali';
// with date-fns-jalali v2.x
import { AdapterDateFnsJalali } from '@mui/x-date-pickers/AdapterDateFnsJalaliV2';
```

:::

The following demo shows how to use the `moment-jalaali` adapter:

{{"demo": "AdapterMomentJalali.js"}}

## Hijri

You can use the `AdapterMomentHijri` adapter, which is based on [moment-hijri](https://www.npmjs.com/package/moment-hijri):

{{"demo": "AdapterHijri.js"}}

:::warning
The fields do not support month names (`iMMM` and `iMMMM`) or date formats without a year (for example `iMM/iDD`), because `moment-hijri` does not parse them correctly.
See the `moment-hijri` issues [#60](https://github.com/xsoh/moment-hijri/issues/60) and [#83](https://github.com/xsoh/moment-hijri/issues/83).

If you need these formats, use a custom field.
See the [Custom Field—With a custom editing experience](/x/react-date-pickers/custom-field/#with-a-custom-editing-experience) section.
:::

## Buddhist

You can use the `AdapterDayjsBuddhist` adapter, which is based on [dayjs](https://www.npmjs.com/package/dayjs). The adapter extends the [buddhistEra](https://day.js.org/docs/en/plugin/buddhist-era) plugin under the hood.

{{"demo": "AdapterBuddhist.js"}}

The Buddhist Era calendar is used in Thailand and other Southeast Asian countries. It uses the same months and days as the Gregorian calendar but with a year offset of 543, for example, 2024 CE = 2567 BE.

## Unsupported libraries

If you need to use a date library that is not supported yet, please [open an issue](https://github.com/mui/mui-x/issues/new/choose) in the MUI X repository.
