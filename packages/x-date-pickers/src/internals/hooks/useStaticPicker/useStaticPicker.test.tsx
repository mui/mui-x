import { screen } from '@mui/internal-test-utils';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { StaticDatePicker } from '@mui/x-date-pickers/StaticDatePicker';
import { StaticTimePicker } from '@mui/x-date-pickers/StaticTimePicker';
import { pickersLayoutClasses } from '@mui/x-date-pickers/PickersLayout';
import { adapterToUse, createPickerRenderer } from 'test/utils/pickers';
import { isJSDOM } from 'test/utils/skipIf';
import { describe, it, expect } from 'vitest';

describe.skipIf(isJSDOM)('static picker landscape overflow', () => {
  const { render } = createPickerRenderer();

  describe.each([
    { name: 'StaticDatePicker', Picker: StaticDatePicker },
    { name: 'StaticTimePicker', Picker: StaticTimePicker },
  ])('$name', ({ Picker }) => {
    it.each(['ltr', 'rtl'] as const)(
      'allows scrolling to the action bar when the landscape picker is constrained (%s)',
      (direction) => {
        render(
          <ThemeProvider theme={createTheme({ direction })}>
            <div style={{ width: 390 }} dir={direction}>
              <Picker
                orientation="landscape"
                data-testid="picker-layout"
                defaultValue={adapterToUse.date('2026-12-15T10:30:00')}
                slotProps={{ toolbar: { hidden: false }, actionBar: { actions: ['accept'] } }}
              />
            </div>
          </ThemeProvider>,
        );

        const layout = screen.getByTestId('picker-layout');
        const accept = screen.getByRole('button', { name: 'OK' });
        expect(layout).to.have.class(pickersLayoutClasses.landscape);
        expect(layout.clientWidth).to.equal(390);
        expect(layout.scrollWidth).to.be.greaterThan(layout.clientWidth);
        expect(getComputedStyle(layout).overflowX).to.equal('auto');

        const maxScroll = layout.scrollWidth - layout.clientWidth;
        layout.scrollLeft = direction === 'rtl' ? -maxScroll : maxScroll;

        const layoutRect = layout.getBoundingClientRect();
        const buttonRect = accept.getBoundingClientRect();
        expect(buttonRect.left).to.be.at.least(layoutRect.left);
        expect(buttonRect.right).to.be.at.most(layoutRect.right);
      },
    );

    it.each([
      { width: 390, orientation: 'portrait' as const },
      { width: 800, orientation: 'landscape' as const },
    ])(
      'fits without horizontal overflow at $width px in $orientation',
      ({ width, orientation }) => {
        render(
          <div style={{ width }}>
            <Picker
              orientation={orientation}
              data-testid="picker-layout"
              defaultValue={adapterToUse.date('2026-12-15T10:30:00')}
              slotProps={{ toolbar: { hidden: false }, actionBar: { actions: ['accept'] } }}
            />
          </div>,
        );

        const layout = screen.getByTestId('picker-layout');
        expect(layout.clientWidth).to.equal(width);
        expect(layout.scrollWidth).to.equal(width);
        expect(layout.classList.contains(pickersLayoutClasses.landscape)).to.equal(
          orientation === 'landscape',
        );
      },
    );
  });
});
