import { describe, it, expect } from 'vitest';
import { enUS } from '../enUS';
import { trTR } from '../trTR';

const localeText = {
  ...enUS.components.MuiEventCalendar.defaultProps.localeText,
  ...trTR.components.MuiEventCalendar.defaultProps.localeText,
};

const timelineLocaleText = {
  ...enUS.components.MuiEventTimeline.defaultProps.localeText,
  ...trTR.components.MuiEventTimeline.defaultProps.localeText,
};

describe('trTR', () => {
  it('should announce the event count in Turkish', () => {
    expect(localeText.gridCellAriaLabel!('Pazartesi', 0)).to.equal('Pazartesi, etkinlik yok');
    expect(localeText.gridCellAriaLabel!('Pazartesi', 1)).to.equal('Pazartesi, 1 etkinlik');
    expect(localeText.gridCellAriaLabel!('Pazartesi', 2)).to.equal('Pazartesi, 2 etkinlik');
  });

  it('should announce the selected calendar view and date range in Turkish', () => {
    expect(localeText.viewSwitcherAriaLabel).to.equal('Görünümler');
    expect(localeText.visibleRangeAnnouncement!('Hafta', '7–13 Aralık')).to.equal(
      'Hafta görünümü, 7–13 Aralık',
    );
  });

  it('should format the dependency lag in Turkish', () => {
    expect(timelineLocaleText.dependencyLag!(1, 'day')).to.equal('1 gün');
    expect(timelineLocaleText.dependencyLag!(30, 'minute')).to.equal('30 dakika');
  });

  it('should describe the dependencies of an event in Turkish', () => {
    expect(
      timelineLocaleText.dependencyFinishToStartDescription!({ title: 'Tasarım', lag: null }),
    ).to.equal('Tasarım bitmeden başlayamaz.');
    expect(
      timelineLocaleText.dependencyFinishToStartDescription!({ title: 'Tasarım', lag: '2 gün' }),
    ).to.equal('Tasarım bittikten en az 2 gün sonra başlayabilir.');
    expect(
      timelineLocaleText.dependencyStartToFinishDescription!({ title: 'Tasarım', lag: '2 gün' }),
    ).to.equal('Tasarım başladıktan en az 2 gün sonra bitebilir.');
  });
});
