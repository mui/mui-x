import type { GridLocaleText } from '../models/api/gridLocaleTextApi';

export interface Localization {
  components: {
    MuiDataGrid: {
      defaultProps: {
        localeText: Partial<GridLocaleText>;
      };
    };
  };
}

export const getGridLocalization = (gridTranslations: Partial<GridLocaleText>): Localization => ({
  components: {
    MuiDataGrid: {
      defaultProps: {
        localeText: gridTranslations,
      },
    },
  },
});

const formatNumberWith = (value: number | string, getFormatter: () => Intl.NumberFormat) => {
  const numValue = typeof value === 'string' ? Number(value) : value;

  if (!Number.isFinite(numValue)) {
    return String(value);
  }

  if (typeof Intl !== 'undefined' && typeof Intl.NumberFormat === 'function') {
    try {
      return getFormatter().format(numValue);
    } catch {
      return String(numValue);
    }
  }

  return String(numValue);
};

export const formatNumber = (value: number | string, locale?: string): string =>
  formatNumberWith(value, () => new Intl.NumberFormat(locale));

export const buildLocaleFormat = (locale: string) => {
  let formatter: Intl.NumberFormat | undefined;
  let numberFormatConstructor: typeof Intl.NumberFormat;

  const getFormatter = () => {
    if (!formatter || numberFormatConstructor !== Intl.NumberFormat) {
      formatter = new Intl.NumberFormat(locale);
      numberFormatConstructor = Intl.NumberFormat;
    }
    return formatter;
  };

  return (value: number | string) => formatNumberWith(value, getFormatter);
};
