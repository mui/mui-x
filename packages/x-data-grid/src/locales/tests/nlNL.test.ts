import { nlNL } from '@mui/x-data-grid/locales';
import { describe, it, expect } from 'vitest';

const nlNLText = nlNL.components.MuiDataGrid.defaultProps.localeText;

describe('nlNL', () => {
  it('should use the singular for count 1 and the plural for 0 and other counts', () => {
    expect(nlNLText.toolbarFiltersTooltipActive!(0)).to.equal('0 actieve filters');
    expect(nlNLText.toolbarFiltersTooltipActive!(1)).to.equal('1 actief filter');
    expect(nlNLText.toolbarFiltersTooltipActive!(2)).to.equal('2 actieve filters');

    expect(nlNLText.columnHeaderFiltersTooltipActive!(0)).to.equal('0 actieve filters');
    expect(nlNLText.columnHeaderFiltersTooltipActive!(1)).to.equal('1 actief filter');
    expect(nlNLText.columnHeaderFiltersTooltipActive!(2)).to.equal('2 actieve filters');

    expect(nlNLText.footerRowSelected!(0, String)).to.equal('0 rijen geselecteerd');
    expect(nlNLText.footerRowSelected!(1, String)).to.equal('1 rij geselecteerd');
    expect(nlNLText.footerRowSelected!(2, String)).to.equal('2 rijen geselecteerd');
  });

  it('should format paginationDisplayedRows for known, unknown, estimated, and custom formatted counts', () => {
    expect(
      nlNLText.paginationDisplayedRows!({
        from: 1,
        to: 25,
        count: 1000,
        estimated: undefined,
      }),
    ).to.equal('1–25 van 1.000');

    expect(
      nlNLText.paginationDisplayedRows!({
        from: 1,
        to: 25,
        count: -1,
        estimated: undefined,
      }),
    ).to.equal('1–25 van meer dan 25');

    expect(
      nlNLText.paginationDisplayedRows!({
        from: 1,
        to: 25,
        count: -1,
        estimated: 1200,
      }),
    ).to.equal('1–25 van ongeveer 1.200');

    expect(
      nlNLText.paginationDisplayedRows!({
        from: 1,
        to: 25,
        count: 30,
        estimated: undefined,
        formatNumber: (value) => `<${value}>`,
      }),
    ).to.equal('<1>–<25> van <30>');
  });

  it('should format prompt filter labels and descriptions for isAnyOf and standard operators', () => {
    expect(
      nlNLText.promptChangeFilterLabel!('Land', 'is een van', 'Nederland, België', 'isAnyOf'),
    ).to.equal('Land is een van: Nederland, België');
    expect(nlNLText.promptChangeFilterLabel!('Naam', 'bevat', 'Jan', 'contains')).to.equal(
      'Naam bevat Jan',
    );

    expect(
      nlNLText.promptChangeFilterDescription!('Land', 'is een van', 'Nederland, België', 'isAnyOf'),
    ).to.equal('Filteren op Land is een van: Nederland, België');
    expect(nlNLText.promptChangeFilterDescription!('Naam', 'bevat', 'Jan', 'contains')).to.equal(
      'Filteren op Naam bevat Jan',
    );
  });

  it('should localize sort directions in prompt sort and pivot column descriptions', () => {
    expect(nlNLText.promptChangeSortDescription!('Naam', 'asc')).to.equal(
      'Sorteren op Naam (oplopend)',
    );
    expect(nlNLText.promptChangeSortDescription!('Naam', 'desc')).to.equal(
      'Sorteren op Naam (aflopend)',
    );
    expect(nlNLText.promptChangeSortDescription!('Naam', 'custom')).to.equal(
      'Sorteren op Naam (custom)',
    );

    expect(nlNLText.promptChangePivotColumnsDescription!('Jaar', 'asc')).to.equal(
      'Jaar (oplopend)',
    );
    expect(nlNLText.promptChangePivotColumnsDescription!('Jaar', 'desc')).to.equal(
      'Jaar (aflopend)',
    );
    expect(nlNLText.promptChangePivotColumnsDescription!('Jaar', '')).to.equal('Jaar');
  });

  it('should format row and column reordering announcements and keyboard descriptions', () => {
    expect(
      nlNLText.rowReorderingAnnouncementMoved!({ position: 2, total: 1000, rowId: 1 }),
    ).to.equal('Rij verplaatst naar positie 2 van 1.000.');
    expect(nlNLText.rowReorderingKeyboardDescription!({ modifierKey: 'Alt' })).to.equal(
      'Druk op Alt+Pijl-omhoog of Alt+Pijl-omlaag om de rij te verplaatsen.',
    );

    expect(
      nlNLText.columnReorderingAnnouncementMoved!({
        columnName: 'Naam',
        position: 3,
        total: 10,
      }),
    ).to.equal('Kolom Naam verplaatst naar positie 3 van 10.');
    expect(nlNLText.columnReorderingKeyboardDescription!({ modifierKey: 'Option' })).to.equal(
      'Druk op Option+Pijl-links of Option+Pijl-rechts om de kolom te verplaatsen.',
    );
  });
});
