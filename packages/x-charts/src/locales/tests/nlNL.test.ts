import { describe, it, expect } from 'vitest';
import { nlNL, nlNLLocaleText } from '@mui/x-charts/locales';
import type { ChartsLocaleText } from '@mui/x-charts/locales';

const localeText = nlNL.components.MuiChartsLocalizationProvider.defaultProps
  .localeText as ChartsLocaleText;

describe('nlNL', () => {
  it('should export nlNLLocaleText and nlNL localization', () => {
    expect(localeText.loading).to.equal(nlNLLocaleText.loading);
    expect(localeText.toolbarExportImage('image/png')).to.equal('Exporteren als PNG');
    expect(localeText.toolbarExportImage('image/svg+xml')).to.equal('Exporteren als image/svg+xml');
    expect(localeText.open).to.equal('Open');
    expect(localeText.high).to.equal('Hoog');
    expect(localeText.low).to.equal('Laag');
    expect(localeText.close).to.equal('Slot');
  });

  it('should format zoom accessibility descriptions and slider labels', () => {
    expect(
      localeText.zoomRangeDescription({ axisDirection: 'x', start: 10.4, end: 79.6 }),
    ).to.equal('Toont 10% tot 80% van de horizontale as');
    expect(localeText.zoomRangeDescription({ axisDirection: 'y', start: 0, end: 50 })).to.equal(
      'Toont 0% tot 50% van de verticale as',
    );
    expect(localeText.zoomSliderStartLabel({ axisDirection: 'x' })).to.equal(
      'Horizontale as: begin van zoom',
    );
    expect(localeText.zoomSliderEndLabel({ axisDirection: 'y', axisLabel: 'Omzet' })).to.equal(
      'Omzet: einde van zoom',
    );
  });

  it('should respect overridden a11yNoValue and a11yConnector via `this` binding', () => {
    const customLocaleText: ChartsLocaleText = {
      ...localeText,
      a11yNoValue: 'leeg',
      a11yConnector: ' | ',
    };

    expect(
      customLocaleText.barDescription({
        value: null,
        formattedValue: '',
        categoryValue: 'Q1',
        formattedCategoryValue: 'Q1',
        seriesLabel: 'Omzet',
      }),
    ).to.equal('Q1 | Omzet | leeg');

    expect(
      customLocaleText.sankeyLinkDescription({
        value: 42,
        formattedValue: '42',
        sourceLabel: 'Bron',
        targetLabel: 'Doel',
      }),
    ).to.equal('Bron naar Doel | 42');

    expect(
      customLocaleText.ohlcDescription({
        open: 10,
        high: 15,
        low: 8,
        close: 12,
        formattedOpen: '10',
        formattedHigh: '15',
        formattedLow: '8',
        formattedClose: '12',
        date: null,
        formattedDate: '1 jan',
        seriesLabel: 'Koers',
      }),
    ).to.equal('1 jan | Koers | Open: 10, Hoog: 15, Laag: 8, Slot: 12');

    expect(
      customLocaleText.ohlcDescription({
        open: null,
        high: null,
        low: null,
        close: null,
        formattedOpen: null,
        formattedHigh: null,
        formattedLow: null,
        formattedClose: null,
        date: null,
        formattedDate: '1 jan',
      }),
    ).to.equal('1 jan | leeg');
  });
});
