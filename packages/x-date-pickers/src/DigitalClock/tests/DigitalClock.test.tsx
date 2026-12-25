import { createTheme, ThemeProvider } from '@mui/material/styles';
import { DigitalClock } from '@mui/x-date-pickers/DigitalClock';
import {
  adapterToUse,
  createPickerRenderer,
  digitalClockHandler,
  formatFullTimeValue,
} from 'test/utils/pickers';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, describe, it, expect } from 'vitest';

describe('<DigitalClock />', () => {
  const { render } = createPickerRenderer();

  describe('Reference date', () => {
    it('should use `referenceDate` when no value defined', async () => {
      const onChange = vi.fn();
      const referenceDate = '2018-01-01T12:30:00';

      const { user } = render(
        <DigitalClock onChange={onChange} referenceDate={adapterToUse.date(referenceDate)} />,
      );

      // the first item should not be initially focusable when `referenceDate` is defined
      expect(
        screen.getByRole('option', {
          name: formatFullTimeValue(adapterToUse, adapterToUse.date('2018-01-01T00:00:00')),
        }),
      ).to.have.attribute('tabindex', '-1');
      // check that the relevant time based on the `referenceDate` is focusable
      expect(
        screen.getByRole('option', {
          name: formatFullTimeValue(adapterToUse, adapterToUse.date(referenceDate)),
        }),
      ).to.have.attribute('tabindex', '0');

      await digitalClockHandler.setViewValue(
        user,
        adapterToUse,
        adapterToUse.setMinutes(adapterToUse.setHours(adapterToUse.date(), 15), 30),
      );
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 0, 1, 15, 30));
    });

    it('should fallback to making the first entry focusable when `referenceDate` does not map to any option', () => {
      const referenceDate = '2018-01-01T12:33:00';

      render(<DigitalClock referenceDate={adapterToUse.date(referenceDate)} />);

      expect(
        screen.getByRole('option', {
          name: formatFullTimeValue(adapterToUse, new Date(2018, 0, 1, 0, 0, 0)),
        }),
      ).to.have.attribute('tabindex', '0');
    });

    it('should not use `referenceDate` when a value is defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DigitalClock
          onChange={onChange}
          value={adapterToUse.date('2019-01-01T12:30:00')}
          referenceDate={adapterToUse.date('2018-01-01T15:30:00')}
        />,
      );

      await digitalClockHandler.setViewValue(
        user,
        adapterToUse,
        adapterToUse.setMinutes(adapterToUse.setHours(adapterToUse.date(), 15), 30),
      );
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2019, 0, 1, 15, 30));
    });

    it('should not use `referenceDate` when a defaultValue is defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DigitalClock
          onChange={onChange}
          defaultValue={adapterToUse.date('2019-01-01T12:30:00')}
          referenceDate={adapterToUse.date('2018-01-01T15:30:00')}
        />,
      );

      await digitalClockHandler.setViewValue(
        user,
        adapterToUse,
        adapterToUse.setMinutes(adapterToUse.setHours(adapterToUse.date(), 15), 30),
      );
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2019, 0, 1, 15, 30));
    });
  });

  describe('Keyboard support', () => {
    it('should move focus up by 5 on PageUp press', async () => {
      const handleChange = vi.fn();
      const { user } = render(<DigitalClock autoFocus onChange={handleChange} />);
      const options = screen.getAllByRole('option');
      const lastOptionIndex = options.length - 1;

      await user.keyboard('{End}'); // moves focus to last element
      await user.keyboard('{PageUp}');

      expect(handleChange.mock.calls.length).to.equal(0);
      expect(document.activeElement).to.equal(options[lastOptionIndex - 5]);

      await user.keyboard('{PageUp}');
      expect(handleChange.mock.calls.length).to.equal(0);
      expect(document.activeElement).to.equal(options[lastOptionIndex - 10]);
    });

    it('should move focus to first item on PageUp press when current focused item index is among the first 5 items', async () => {
      const handleChange = vi.fn();
      const { user } = render(<DigitalClock autoFocus onChange={handleChange} />);
      const options = screen.getAllByRole('option');

      // moves focus to 4th element using arrow down
      await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}');

      await user.keyboard('{PageUp}');
      expect(handleChange.mock.calls.length).to.equal(0);
      expect(document.activeElement).to.equal(options[0]);
    });

    it('should move focus down by 5 on PageDown press', async () => {
      const handleChange = vi.fn();
      const { user } = render(<DigitalClock autoFocus onChange={handleChange} />);
      const options = screen.getAllByRole('option');

      await user.keyboard('{PageDown}');

      expect(handleChange.mock.calls.length).to.equal(0);
      expect(document.activeElement).to.equal(options[5]);

      await user.keyboard('{PageDown}');

      expect(handleChange.mock.calls.length).to.equal(0);
      expect(document.activeElement).to.equal(options[10]);
    });

    it('should move focus to last item on PageDown press when current focused item index is among the last 5 items', async () => {
      const handleChange = vi.fn();
      const { user } = render(<DigitalClock autoFocus onChange={handleChange} />);
      const options = screen.getAllByRole('option');
      const lastOptionIndex = options.length - 1;

      const lastElement = options[lastOptionIndex];

      await user.keyboard('{End}'); // moves focus to last element
      // moves focus 4 steps above last item using arrow up
      await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}');
      await user.keyboard('{PageDown}');

      expect(handleChange.mock.calls.length).to.equal(0);
      expect(document.activeElement).to.equal(lastElement);
    });
  });

  it('forwards list class to MenuList', () => {
    render(<DigitalClock classes={{ list: 'foo' }} />);

    expect(screen.getByRole('listbox')).to.have.class('foo');
  });

  it('forwards item class to clock item', () => {
    render(<DigitalClock classes={{ item: 'bar' }} />);

    const options = screen.getAllByRole('option');
    expect(options[0]).to.have.class('bar');
  });
  // https://github.com/mui/mui-x/issues/15758
  it('should not scroll back to the selected item when it re-renders', () => {
    const view = render(
      <DigitalClock
        value={adapterToUse.date('2018-01-01T12:30:00')}
        focusedView="hours"
        onFocusedViewChange={() => {}}
      />,
    );

    const setScrollTop = vi.fn();
    Object.defineProperty(screen.getByRole('listbox').parentElement!, 'scrollTop', {
      configurable: true,
      get: () => 0,
      set: setScrollTop,
    });

    view.setProps({ focusedView: null });

    expect(setScrollTop).not.toHaveBeenCalled();
  });

  it('should scroll to the new active item when the value changes', () => {
    const view = render(<DigitalClock value={adapterToUse.date('2018-01-01T12:30:00')} />);

    const setScrollTop = vi.fn();
    Object.defineProperty(screen.getByRole('listbox').parentElement!, 'scrollTop', {
      configurable: true,
      get: () => 0,
      set: setScrollTop,
    });

    view.setProps({ value: adapterToUse.date('2018-01-01T15:00:00') });

    expect(setScrollTop).toHaveBeenCalledTimes(1);
  });

  // Needs layout: the position of the selected item is only known once the clock is visible
  it.skipIf(isJSDOM)('should scroll to the selected item when it was mounted hidden', async () => {
    function HiddenClock({ hidden }: { hidden: boolean }) {
      return (
        <div style={{ display: hidden ? 'none' : 'block' }}>
          <DigitalClock value={adapterToUse.date('2018-01-01T12:30:00')} />
        </div>
      );
    }

    const view = render(<HiddenClock hidden />);
    view.setProps({ hidden: false });

    // The clock scrolls smoothly once it has been rendered
    await waitFor(() => {
      expect(screen.getByRole('listbox').parentElement!.scrollTop).to.be.greaterThan(0);
    });
  });

  it.skipIf(isJSDOM)(
    'keeps the selected color under the focus ring with theme.focusVisible',
    async () => {
      const { user } = render(
        <ThemeProvider
          theme={createTheme({
            focusVisible: true,
            palette: { primary: { main: '#1976d2', contrastText: 'rgb(1, 2, 3)' } },
          })}
        >
          <DigitalClock defaultValue={adapterToUse.date('2019-02-02T08:30:00')} />
        </ThemeProvider>,
      );

      await user.keyboard('{Tab}');

      const selectedOption = screen.getByRole('option', { selected: true });
      expect(document.activeElement).to.equal(selectedOption);
      expect(selectedOption).to.have.style('background-color', 'rgb(25, 118, 210)');
      expect(selectedOption).to.have.style('box-shadow', 'rgb(1, 2, 3) 0px 0px 0px 4px inset');
    },
  );

  it.skipIf(isJSDOM)(
    'draws the focus ring on the selected option when a key keeps the focus after a click with theme.focusVisible',
    async () => {
      render(
        <ThemeProvider theme={createTheme({ focusVisible: true })}>
          <DigitalClock defaultValue={adapterToUse.date('2019-02-02T08:30:00')} />
        </ThemeProvider>,
      );
      const option = screen.getAllByRole('option')[0];
      const { userEvent: input } = await import('vitest/browser');

      await act(async () => {
        await input.click(option);
        await input.hover(document.documentElement, {
          position: { x: window.innerWidth - 1, y: window.innerHeight - 1 },
        });
      });
      expect(option).to.have.attribute('aria-selected', 'true');
      expect(option).to.have.style('outline-style', 'none');

      await act(() => input.keyboard('{Home}'));

      expect(document.activeElement).to.equal(option);
      expect(option).to.have.style('outline-style', 'solid');
    },
  );
});
