import { describe, it, expect } from 'vitest';
import { deDE } from '../deDE';

const localeText = deDE.components.MuiEventCalendar.defaultProps.localeText;

describe('deDE', () => {
  it('should announce the event count in each calendar cell', () => {
    expect(localeText.gridCellAriaLabel!('Montag', 0)).to.equal('Montag, keine Ereignisse');
    expect(localeText.gridCellAriaLabel!('Montag', 1)).to.equal('Montag, 1 Ereignis');
    expect(localeText.gridCellAriaLabel!('Montag', 2)).to.equal('Montag, 2 Ereignisse');
  });
});
