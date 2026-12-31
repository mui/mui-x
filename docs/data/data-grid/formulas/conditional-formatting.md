---
title: Data Grid - Conditional formatting
---

# Data Grid - Conditional formatting [<span class="plan-premium"></span>](/x/introduction/licensing/#premium-plan 'Premium plan')

<p class="description">Style the cells that match a condition, and export the rules to Excel as conditional formats.</p>

Pass a list of rules to the `conditionalFormatting` prop.
Each `highlight` rule names the columns it applies to, a condition, and the style of the cells that match it.

```ts
{
  type: 'highlight',
  fields: ['stock'],
  condition: { type: 'cell', operator: 'lessThan', value: 10 },
  style: { color: '#e53935', fontWeight: 'bold' },
}
```

The demo below has three rules:

- **Stock** below 10 is red and bold.
- **Product** and **Status** of discontinued products are struck through: a formula condition reads the **Status** of the row.
- **Product** and **Price** get a green background when the price is more than twice the cost.

Edit the values to see the styles update, or export to Excel from the toolbar.

{{"demo": "ConditionalFormattingBasic.js", "bg": "inline"}}

## Conditions

### Cell value

A `cell` condition compares the value of the cell with `value`.
The operators are `equal`, `notEqual`, `greaterThan`, `greaterThanOrEqual`, `lessThan`, `lessThanOrEqual`, `between` and `notBetween`.
`between` and `notBetween` also read the upper bound from `valueTo`. Both bounds are inclusive.

A number is compared with number cells, a date with date cells, and a string with text cells.
Other cells, including boolean cells, never match, except with `notEqual` and `notBetween`, which match every cell the positive operator does not.
On a date column, a date can also be an ISO string: a full timestamp, as dates are once a saved state is parsed from JSON, or a local day like `'2024-01-01'`.
Strings are compared case-insensitively.

```ts
{ type: 'cell', operator: 'between', value: 10, valueTo: 20 }
```

### Text

A `text` condition matches the text of the cell, case-insensitively.
For columns that are not number, boolean or date columns, it reads the formatted value, like the label of a single select option.
On date cells, only `isEmpty` and `isNotEmpty` match.
The operators are `contains`, `notContains`, `startsWith`, `endsWith`, `isEmpty` and `isNotEmpty`.

```ts
{ type: 'text', operator: 'startsWith', value: 'USB' }
```

### Formula

A `formula` condition matches the rows where the formula evaluates to `TRUE`.
It uses the [formula syntax](/x/react-data-grid/formula-syntax/) and can only reference columns of the same row, including [computed columns](/x/react-data-grid/computed-columns/).

```ts
{ type: 'formula', formula: '=AND(stock < 10, status = "Active")' }
```

A formula reads the values of the cells, not their formatted text.
To compare the formatted text, like the label of a single select option, use [`FORMATTED()`](/x/react-data-grid/formula-syntax/#formatted-values):

```ts
{ type: 'formula', formula: '=FORMATTED(status) = "Discontinued"' }
```

Formula conditions need the formula feature, injected through the `featureDependencies` prop as described in [Enabling formulas](/x/react-data-grid/formulas/#enabling-formulas).
Like formulas, they have no effect with `disableFormulas` or a `dataSource`.

### Date period

A `datePeriod` condition matches the date cells in a period relative to today, in local time.
The periods are `today`, `yesterday`, `tomorrow`, `last7Days` (including today), `thisWeek`, `lastWeek`, `nextWeek`, `thisMonth`, `lastMonth` and `nextMonth`.
Weeks start on Sunday, as in Excel.

```ts
{ type: 'datePeriod', period: 'last7Days' }
```

The cells are checked again when the grid re-renders them, not when the day changes.

### Column statistics

The conditions below compare each cell with all the cells of the rule: the cells of all its `fields`, in the rows that pass the filter and the pinned rows.
Like Excel, they look at the whole range, so a rule with two fields ranks the values of both columns together.
Editing, filtering, or adding rows updates the cells of the rule.

A `rank` condition matches the `value` highest (`top`) or lowest (`bottom`) numbers, or with `percent: true`, the `value` percent of them.
`value` is a whole number, up to 1000, or 100 with `percent`.
Values equal to the last matching number also match.

```ts
{ type: 'rank', operator: 'top', value: 10, percent: true }
```

An `average` condition compares the numbers with their average.
The operators are `above`, `below`, `aboveOrEqual` and `belowOrEqual`.

```ts
{ type: 'average', operator: 'above' }
```

Ranks and averages only read number cells. Text, empty and date cells are ignored.

A `duplicate` condition matches the values found more than once (`duplicate`) or exactly once (`unique`) among the cells of the rule.
Like a `text` condition, it reads the formatted value of the columns that are not number, boolean or date columns, and compares text case-insensitively.
Empty cells never match.

```ts
{ type: 'duplicate', operator: 'duplicate' }
```

## Styles

A rule sets any of `color`, `backgroundColor`, `fontWeight: 'bold'`, `fontStyle: 'italic'` and `textDecoration` (`'underline'` or `'line-through'`).
Colors are hex strings, such as `#e53935`. Other values are ignored.
A rule that sets a background and no text color also gets black or white text, whichever reads better on that background, so it stays readable in light and dark mode.

When several rules match a cell and set the same property, the first rule wins.
Selected cells and rows keep the selection background.

The rules apply to data rows, including pinned rows and the parent rows of tree data. Row grouping rows and aggregation rows are not formatted.

### Class names

To style the matching cells with your own CSS, like theme colors, borders or icons, give the rule a `className` instead of, or next to, a `style`:

```tsx
<DataGridPremium
  conditionalFormatting={[
    {
      type: 'highlight',
      fields: ['stock'],
      condition: { type: 'cell', operator: 'lessThan', value: 10 },
      className: 'low-stock',
    },
  ]}
  sx={{ '& .low-stock': { color: 'error.main', fontWeight: 'bold' } }}
/>
```

:::warning
Class names are not exported to Excel: only `style` is. Set a `style` as well when the format must appear in the exported file.
:::

Your CSS decides how the classes of several matching rules combine: the "first rule wins" order only applies to `style`.

## Color scales, data bars and icon sets

Besides `highlight`, three rule types style the number cells of `fields` by their place among all the numbers of the rule, like the [column statistics](#column-statistics) conditions:

- `colorScale` colors the background along 2 or 3 `colors`, from the lowest number to the highest.
- `dataBar` draws a bar of `color`, empty for the lowest number and full for the highest. The bar starts at the left of the cell, or at the right under an ancestor with `dir="rtl"`.
- `iconSet` shows an icon by third of the range from the lowest to the highest number: `3Arrows`, `3TrafficLights1` or `3Symbols`. `reverse: true` swaps the icons of the highest and lowest numbers, and `showValue: false` hides the value.

```ts
[
  {
    type: 'colorScale',
    fields: ['q1', 'q2'],
    colors: ['#f8696b', '#ffeb84', '#63be7b'],
  },
  { type: 'dataBar', fields: ['total'], color: '#90caf9' },
  { type: 'iconSet', fields: ['growth'], iconSet: '3Arrows' },
];
```

By default, the colors of a scale go to the lowest number, the median for the middle color, and the highest number.
Set `thresholds`, one per color, to move them: `min`, `max`, a `number`, a `percent` of the range from the lowest to the highest number, or a `percentile`.

```ts
{
  type: 'colorScale',
  fields: ['score'],
  colors: ['#ffffff', '#63be7b'],
  thresholds: [{ type: 'number', value: 50 }, { type: 'max' }],
}
```

Text, empty and date cells are not styled.
The cells show the scale in steps: 41 colors for a color scale, and 1% steps for a data bar.
Selected cells and rows keep the selection background, without the color scale or the bar.

:::info
Google Sheets has no data bars or icon sets, so it drops these rules when it opens an exported file: the cells show their plain values. Color scales are kept.
:::

Edit the quarters or the growth in the demo below to see the styles update.

{{"demo": "ConditionalFormattingScales.js", "bg": "inline"}}

## Controlled rules

Use `conditionalFormatting` and `onConditionalFormattingChange` to control the rules, or `initialState.conditionalFormatting.model` to set them once.
`apiRef.current.setConditionalFormatting()` replaces them.
The rules are part of the [exported state](/x/react-data-grid/state/#save-and-restore-the-state).

## Excel export

The [Excel export](/x/react-data-grid/export/#excel-export) writes each rule as a conditional format on the exported columns, so the styles follow the data when it changes in Excel.
Only the `style` of a rule is exported: a rule with a `className` and no `style` formats the grid but not the exported file.

Formula conditions are exported when the formula feature is injected and the formula only calls registered functions.
A rule whose formula references a column that is not exported is skipped.
Excel reads the exported cells, which hold the label of a single select option and the formatted text of other text columns. Reference these columns with `FORMATTED()` so the rule matches the same cells in Excel.
A `FORMATTED()` reference to a number, date or boolean column, or to a formatted column that holds formulas, is not exported: Excel reads the raw value there.

`rank`, `average` and `duplicate` conditions are exported as formulas that read all the exported cells of the rule, so Excel computes the same statistics.
They are formulas and not native Excel "Top 10" or "Above average" rules, which Google Sheets drops when it opens the file.
Date columns are left out of the exported `rank` and `average` rules, since Excel stores dates as numbers.
Excel computes these statistics over the exported rows and columns only, so exporting selected rows, or with columns of the rule left out of the export, can give different results than the grid.
`datePeriod` conditions are exported as native Excel rules on date columns.
Color scales, data bars and icon sets are exported as native Excel rules over all the exported number cells of the rule.
Google Sheets keeps the color scales but drops the data bars and icon sets, which it does not support.

With `escapeFormulas` on (the default), the export prefixes text that starts with `=`, `+`, `-`, `@`, a tab or a carriage return with an apostrophe, so `text` and string `cell` rules that look at the start of these cells do not match them in Excel.

With a [web worker](/x/react-data-grid/export/#using-a-web-worker), an `exceljsPreProcess` that adds rows before the headers shifts the conditional formats.

## API

- [`DataGridPremium`](/x/api/data-grid/data-grid-premium/)
- [`GridApi`](/x/api/data-grid/grid-api/)
