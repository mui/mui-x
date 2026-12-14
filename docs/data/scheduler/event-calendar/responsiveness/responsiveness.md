---
productId: x-scheduler
title: Event Calendar - Responsiveness
packageName: '@mui/x-scheduler'
githubLabel: 'scope: scheduler'
components: StandaloneWeekView
---

# Event Calendar - Responsiveness 🧪

<p class="description">How the Event Calendar adapts its typography to narrow widths.</p>

{{"component": "@mui/internal-core-docs/ComponentLinkHeader", "design": false}}

## Responsive typography

The views reduce their font sizes and the width of the time axis when the view area gets narrow.
They follow the width of the view area, not the viewport, so opening the side panel can also reduce them.

Select a width in the demo to see the views adapt:

{{"demo": "ResponsiveTypographyDemo.js", "bg": "inline", "defaultCodeOpen": false}}

### Tokens

The views read their sizes from these CSS variables:

| Token                                      | Used by                                                 |
| :----------------------------------------- | :------------------------------------------------------ |
| `--EventCalendar-fontSize-eventTitle`      | Event title on every event card                         |
| `--EventCalendar-fontSize-dayNumber`       | Day-number circle in the week/day views                 |
| `--EventCalendar-fontSize-agendaDayNumber` | Day-number cell in the agenda view                      |
| `--EventCalendar-fontSize-timeText`        | Time axis, time on event cards                          |
| `--EventCalendar-fontSize-recurringIcon`   | Recurring event icon in the week/day views              |
| `--EventCalendar-size-fixedCellWidth`      | Width of the fixed left column hosting time-axis labels |

Each `fontSize` token has one variable per width tier, suffixed `-sm`, `-md`, and `-lg`.
The tiers apply at these widths of the view area:

- `width < 550px` → `sm`
- `550px <= width < 800px` → `md`
- `width >= 800px` → `lg` (default)

### Customize the typography

Override the tier variables through the theme:

```tsx
const theme = createTheme({
  components: {
    MuiEventCalendar: {
      styleOverrides: {
        responsiveTypographyContainer: {
          '--EventCalendar-fontSize-eventTitle-sm': '0.7rem',
          '--EventCalendar-fontSize-dayNumber-sm': '1.1rem',
        },
      },
    },
  },
});
```

To use the same value at every width, set all three tier variables of the token.
Overriding the variable without a suffix on `responsiveTypographyContainer` changes the `lg` tier only.
