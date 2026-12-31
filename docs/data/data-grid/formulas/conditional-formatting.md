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
- Discontinued products are struck through: a formula condition reads the **Status** of the row, and the rule has no `fields`, so it applies to the whole row.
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

## Whole rows

Omit `fields` to apply a rule to every column, including the columns added later.
With a formula condition, the rule styles whole rows:

```ts
{
  type: 'highlight',
  condition: { type: 'formula', formula: '=status = "Discontinued"' },
  style: { textDecoration: 'line-through' },
}
```

A `cell` or `text` condition without `fields` compares the value of each cell.

## Styles

A rule sets any of `color`, `backgroundColor`, `fontWeight: 'bold'`, `fontStyle: 'italic'` and `textDecoration` (`'underline'` or `'line-through'`).
Colors are hex strings, such as `#e53935`. Other values are ignored.
A rule that sets a background and no text color also gets black or white text, whichever reads better on that background, so it stays readable in light and dark mode.

When several rules match a cell and set the same property, the first rule wins.
Selected cells and rows keep the selection background.

### Stop if true

Set `stopIfTrue: true` on a rule to skip the next rules on the cells it matches, as in Excel.
The rule below keeps the low stock style off out-of-stock cells, which only get the first rule:

```ts
[
  {
    type: 'highlight',
    fields: ['stock'],
    condition: { type: 'cell', operator: 'equal', value: 0 },
    style: { backgroundColor: '#e0e0e0' },
    stopIfTrue: true,
  },
  {
    type: 'highlight',
    fields: ['stock'],
    condition: { type: 'cell', operator: 'lessThan', value: 10 },
    style: { color: '#e53935', fontWeight: 'bold' },
  },
];
```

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

## Controlled rules

Use `conditionalFormatting` and `onConditionalFormattingChange` to control the rules, or `initialState.conditionalFormatting.model` to set them once.
`apiRef.current.setConditionalFormatting()` replaces them.
The rules are part of the [exported state](/x/react-data-grid/state/#save-and-restore-the-state).

## Excel export

The [Excel export](/x/react-data-grid/export/#excel-export) writes each rule as a conditional format on the exported columns, so the styles follow the data when it changes in Excel.
Only the `style` of a rule is exported: a rule with a `className` and no `style` formats the grid but not the exported file.

Formula conditions are exported when the formula feature is injected and the formula only calls registered functions.
A rule whose formula references a column that is not exported is skipped.
A formula rule without `fields` is one conditional format across the exported columns.
A `stopIfTrue` rule is written into the conditions of the next rules, so it stops them in Excel too, even without a `style`.
When the formula of a `stopIfTrue` rule cannot be exported, the next rules are not exported on the cells of that rule.
Excel reads the exported cells, which hold the label of a single select option and the formatted text of other text columns. Reference these columns with `FORMATTED()` so the rule matches the same cells in Excel.
A `FORMATTED()` reference to a number, date or boolean column, or to a formatted column that holds formulas, is not exported: Excel reads the raw value there.

With `escapeFormulas` on (the default), the export prefixes text that starts with `=`, `+`, `-`, `@`, a tab or a carriage return with an apostrophe, so `text` and string `cell` rules that look at the start of these cells do not match them in Excel.

With a [web worker](/x/react-data-grid/export/#using-a-web-worker), an `exceljsPreProcess` that adds rows before the headers shifts the conditional formats.

## API

- [`DataGridPremium`](/x/api/data-grid/data-grid-premium/)
- [`GridApi`](/x/api/data-grid/grid-api/)
