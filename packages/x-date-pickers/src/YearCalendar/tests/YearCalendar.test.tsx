import { act, screen, waitFor } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { YearCalendar } from '@mui/x-date-pickers/YearCalendar';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import type { PickerValidDate } from '@mui/x-date-pickers/models';
import { createPickerRenderer, adapterToUse, AdapterClassToUse } from 'test/utils/pickers';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { userEvent as BrowserUserEvent } from 'vitest/browser';

describe('<YearCalendar />', () => {
  const { render } = createPickerRenderer();

  it('allows to pick year standalone by click, `Enter` and `Space`', async () => {
    const onChange = vi.fn();
    const { user } = render(
      <YearCalendar value={adapterToUse.date('2019-02-02')} onChange={onChange} />,
    );
    const targetYear = screen.getByRole('radio', { name: '2025' });

    // A native button implies Enter and Space keydown behavior
    // These keydown events only trigger click behavior if they're trusted (programmatically dispatched events aren't trusted).
    // If this breaks, make sure to add tests for
    // - fireEvent.keyDown(targetDay, { key: 'Enter' })
    // - fireEvent.keyUp(targetDay, { key: 'Space' })
    expect(targetYear.tagName).to.equal('BUTTON');

    await user.click(targetYear);

    expect(onChange.mock.calls.length).to.equal(1);
    expect(onChange.mock.calls[0][0]).toEqualDateTime(new Date(2025, 1, 2));
  });

  it('should select start of year without time when no initial value is present', async () => {
    const onChange = vi.fn();
    const { user } = render(<YearCalendar onChange={onChange} />);

    await user.click(screen.getByRole('radio', { name: '2025' }));

    expect(onChange.mock.calls.length).to.equal(1);
    expect(onChange.mock.calls[0][0]).toEqualDateTime(new Date(2025, 0, 1, 0, 0, 0, 0));
  });

  it('does not allow to pick year if readOnly prop is passed', async () => {
    const onChangeMock = vi.fn();
    const { user } = render(
      <YearCalendar value={adapterToUse.date('2019-02-02')} onChange={onChangeMock} readOnly />,
    );
    const targetYear = screen.getByRole('radio', { name: '2025' });
    expect(targetYear.tagName).to.equal('BUTTON');

    await user.click(targetYear);

    expect(onChangeMock.mock.calls.length).to.equal(0);
  });

  it('should display years in ascending (chronological order) by default', () => {
    render(
      <YearCalendar
        minDate={adapterToUse.date('2020-01-01')}
        maxDate={adapterToUse.date('2024-12-31')}
      />,
    );

    const yearButtons = screen.queryAllByRole('radio');
    expect(yearButtons[0]?.textContent).to.equal('2020');
  });

  it('should display years in descending (reverse chronological) order when props.yearsOrder = "desc"', () => {
    render(
      <YearCalendar
        minDate={adapterToUse.date('2020-01-01')}
        maxDate={adapterToUse.date('2024-12-31')}
        yearsOrder="desc"
      />,
    );

    const yearButtons = screen.queryAllByRole('radio');
    expect(yearButtons[0]?.textContent).to.equal('2024');
  });

  describe('Disabled', () => {
    it('should disable all years if props.disabled = true', async () => {
      const onChange = vi.fn();
      const { user } = render(
        <YearCalendar value={adapterToUse.date('2017-02-15')} onChange={onChange} disabled />,
      );

      // Hoist the user-event instance so we don't recreate it on every
      // iteration; all we need is to bypass the pointer-events check on
      // disabled buttons.
      const userWithoutPointerEventsCheck = user.setup({ pointerEventsCheck: 0 });
      const yearButtons = screen.getAllByRole('radio');
      for (const yearButton of yearButtons) {
        expect(yearButton).to.have.attribute('disabled');
        // eslint-disable-next-line no-await-in-loop
        await userWithoutPointerEventsCheck.click(yearButton);
        expect(onChange.mock.calls.length).to.equal(0);
      }
    });

    it('should not render years before props.minDate but should render and not disable the year in which props.minDate is', async () => {
      const onChange = vi.fn();
      const { user } = render(
        <YearCalendar
          value={adapterToUse.date('2017-02-15')}
          onChange={onChange}
          minDate={adapterToUse.date('2018-02-12')}
        />,
      );

      const year2017 = screen.queryByText('2017', { selector: 'button' });
      const year2018 = screen.getByText('2018', { selector: 'button' });

      expect(year2017).to.equal(null);
      expect(year2018).not.to.have.attribute('disabled');

      await user.click(year2018);
      expect(onChange.mock.calls.length).to.equal(1);
    });

    it('should not render years after props.maxDate but should render and not disable the year in which props.maxDate is', async () => {
      const onChange = vi.fn();
      const { user } = render(
        <YearCalendar
          value={adapterToUse.date('2019-02-15')}
          onChange={onChange}
          maxDate={adapterToUse.date('2025-04-12')}
        />,
      );

      const year2026 = screen.queryByText('2026', { selector: 'button' });
      const year2025 = screen.getByText('2025', { selector: 'button' });

      expect(year2026).to.equal(null);
      expect(year2025).not.to.have.attribute('disabled');

      await user.click(year2025);
      expect(onChange.mock.calls.length).to.equal(1);
    });

    it('should disable years if props.shouldDisableYear returns true', async () => {
      const onChange = vi.fn();
      const { user } = render(
        <YearCalendar
          value={adapterToUse.date('2019-01-02')}
          onChange={onChange}
          shouldDisableYear={(month) => adapterToUse.getYear(month) === 2024}
        />,
      );

      const year2024 = screen.getByText('2024', { selector: 'button' });
      const year2025 = screen.getByText('2025', { selector: 'button' });

      expect(year2024).to.have.attribute('disabled');
      expect(year2025).not.to.have.attribute('disabled');

      await user.setup({ pointerEventsCheck: 0 }).click(year2024);
      expect(onChange.mock.calls.length).to.equal(0);

      await user.click(year2025);
      expect(onChange.mock.calls.length).to.equal(1);
    });
  });

  it('should allow to focus years when it contains valid date', async () => {
    const { user } = render(
      <YearCalendar
        // date is chose such as replacing year by 2018 or 2020 makes it out of valid range
        defaultValue={adapterToUse.date('2019-08-01')}
        autoFocus // needed to allow keyboard navigation
      />,
    );

    const button2019 = screen.getByRole('radio', { name: '2019' });

    act(() => button2019.focus());
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).to.have.text('2018');

    act(() => button2019.focus());
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).to.have.text('2020');
  });

  describe('with fake timers', () => {
    beforeEach(() => {
      vi.setSystemTime(new Date(2019, 0, 1));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should disable years after initial render when "disableFuture" prop changes', () => {
      const { setProps } = render(<YearCalendar />);

      const year2019 = screen.getByText('2019', { selector: 'button' });
      const year2020 = screen.getByText('2020', { selector: 'button' });

      expect(year2019).not.to.have.attribute('disabled');
      expect(year2020).not.to.have.attribute('disabled');

      setProps({ disableFuture: true });

      expect(year2019).not.to.have.attribute('disabled');
      expect(year2020).to.have.attribute('disabled');
    });
  });

  describe('tab stop', () => {
    const getTabStops = () =>
      screen
        .getAllByRole('radio')
        .filter((year) => year.getAttribute('tabindex') === '0')
        .map((year) => year.textContent);

    const defaultProps = {
      referenceDate: adapterToUse.date('2019-06-15'),
      minDate: adapterToUse.date('2017-01-01'),
      maxDate: adapterToUse.date('2021-12-31'),
    };

    it('should fall back to the closest enabled year when the reference year is disabled', async () => {
      const { user } = render(
        <YearCalendar
          {...defaultProps}
          shouldDisableYear={(year) => adapterToUse.getYear(year) === 2019}
        />,
      );

      expect(getTabStops()).to.deep.equal(['2020']);

      await user.tab();

      expect(screen.getByRole('radio', { name: '2020' })).toHaveFocus();
    });

    it('should move the tab stop when the focusable year gets disabled and restore it when it gets enabled', () => {
      const { setProps } = render(<YearCalendar {...defaultProps} />);

      expect(getTabStops()).to.deep.equal(['2019']);

      setProps({
        shouldDisableYear: (year: PickerValidDate) => adapterToUse.getYear(year) >= 2019,
      });
      expect(getTabStops()).to.deep.equal(['2018']);

      setProps({ shouldDisableYear: undefined });
      expect(getTabStops()).to.deep.equal(['2019']);
    });

    it('should auto focus the closest enabled year when the focusable year is disabled', () => {
      render(
        <YearCalendar
          {...defaultProps}
          autoFocus
          shouldDisableYear={(year) => adapterToUse.getYear(year) === 2019}
        />,
      );

      expect(screen.getByRole('radio', { name: '2020' })).toHaveFocus();
    });

    it('should use the same tab stop regardless of the order of the years', () => {
      render(
        <YearCalendar
          {...defaultProps}
          yearsOrder="desc"
          shouldDisableYear={(year) => adapterToUse.getYear(year) === 2019}
        />,
      );

      expect(getTabStops()).to.deep.equal(['2020']);
    });

    it('should not have a tab stop when all the years are disabled', () => {
      render(<YearCalendar {...defaultProps} shouldDisableYear={() => true} />);

      expect(getTabStops()).to.deep.equal([]);
    });

    it('should not take the focus back after leaving the calendar when the auto focused year gets disabled', () => {
      const { setProps } = render(
        <YearCalendar
          {...defaultProps}
          autoFocus
          value={adapterToUse.date('2019-06-15')}
          shouldDisableYear={(year) => adapterToUse.getYear(year) === 2019}
        />,
      );

      const year2020 = screen.getByRole('radio', { name: '2020' });
      expect(year2020).toHaveFocus();

      act(() => year2020.blur());

      setProps({
        shouldDisableYear: (year: PickerValidDate) =>
          [2019, 2020].includes(adapterToUse.getYear(year)),
      });

      expect(getTabStops()).to.deep.equal(['2018']);
      expect(document.body).toHaveFocus();
    });
  });

  it('should not mark the `referenceDate` year as selected', () => {
    render(<YearCalendar referenceDate={adapterToUse.date('2018-02-02')} />);

    expect(screen.getByRole('radio', { name: '2018', checked: false })).not.to.equal(null);
  });

  it.skipIf(isJSDOM)(
    'draws a contrast band inside the ring of the selected year with theme.focusVisible',
    async () => {
      const { user } = render(
        <ThemeProvider
          theme={createTheme({
            focusVisible: true,
            palette: { primary: { main: '#1976d2', contrastText: 'rgb(1, 2, 3)' } },
          })}
        >
          <YearCalendar defaultValue={adapterToUse.date('2019-02-02')} />
        </ThemeProvider>,
      );

      await user.keyboard('{Tab}');

      const selectedYear = screen.getByRole('radio', { name: '2019' });
      expect(document.activeElement).to.equal(selectedYear);
      expect(selectedYear).to.have.style('outline-style', 'solid');
      expect(selectedYear).to.have.style('outline-offset', '-2px');
      expect(selectedYear).to.have.style('box-shadow', 'rgb(1, 2, 3) 0px 0px 0px 4px inset');
      expect(selectedYear).to.have.style('background-color', 'rgb(25, 118, 210)');
    },
  );

  it.skipIf(isJSDOM)(
    'draws an inset ring on the scroll area when it takes focus with theme.focusVisible',
    async () => {
      const { user } = render(
        <ThemeProvider theme={createTheme({ focusVisible: true })}>
          <YearCalendar disabled />
        </ThemeProvider>,
      );
      const root = document.querySelector<HTMLElement>('.MuiYearCalendar-root')!;
      root.tabIndex = 0;

      await user.keyboard('{Tab}');

      expect(document.activeElement).to.equal(root);
      expect(root).to.have.style('outline-style', 'solid');
      expect(root).to.have.style('outline-offset', '-2px');
    },
  );

  it('should not format the years again when the value changes', () => {
    const formatCalls: string[] = [];
    class CountingAdapter extends AdapterClassToUse {
      constructor(...args: ConstructorParameters<typeof AdapterClassToUse>) {
        super(...args);
        const format = this.format;
        this.format = (value, formatKey) => {
          formatCalls.push(formatKey);
          return format(value, formatKey);
        };
      }
    }

    const { setProps } = render(
      <LocalizationProvider dateAdapter={CountingAdapter}>
        <YearCalendar value={adapterToUse.date('2018-02-02')} />
      </LocalizationProvider>,
    );
    formatCalls.length = 0;

    setProps({ children: <YearCalendar value={adapterToUse.date('2019-02-02')} /> });

    expect(screen.getByRole('radio', { name: '2019', checked: true })).not.to.equal(null);
    expect(formatCalls.filter((formatKey) => formatKey === 'year')).to.have.length(0);
  });

  describe.skipIf(isJSDOM)('after a real mouse click with theme.focusVisible', () => {
    const sendRealInput = async (send: (input: typeof BrowserUserEvent) => Promise<void>) => {
      const { userEvent } = await import('vitest/browser');
      await act(() => send(userEvent));
    };

    afterEach(() => sendRealInput((input) => input.keyboard('{Tab}')));

    it('marks the focused selected year with the dark fill when the ring does not show', async () => {
      render(
        <ThemeProvider
          theme={createTheme({
            focusVisible: true,
            palette: { primary: { main: '#1976d2', dark: 'rgb(4, 5, 6)' } },
          })}
        >
          <YearCalendar defaultValue={adapterToUse.date('2019-02-02')} />
        </ThemeProvider>,
      );
      const selected = screen.getByRole('radio', { name: '2019' });

      await sendRealInput((input) => input.click(selected));
      await sendRealInput((input) => input.unhover(selected));

      expect(document.activeElement).to.equal(selected);
      expect(selected).to.have.style('outline-style', 'none');
      await waitFor(() => {
        expect(selected).to.have.style('background-color', 'rgb(4, 5, 6)');
      });
    });
  });
});
