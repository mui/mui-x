import { act, screen, waitFor } from '@mui/internal-test-utils';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { MonthCalendar } from '@mui/x-date-pickers/MonthCalendar';
import type { PickerValidDate } from '@mui/x-date-pickers/models';
import { createPickerRenderer, adapterToUse } from 'test/utils/pickers';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { userEvent as BrowserUserEvent } from 'vitest/browser';

describe('<MonthCalendar />', () => {
  const { render } = createPickerRenderer();

  it('should allow to pick month standalone by click, `Enter` and `Space`', async () => {
    const onChange = vi.fn();
    const { user } = render(
      <MonthCalendar value={adapterToUse.date('2019-02-02')} onChange={onChange} />,
    );
    const targetMonth = screen.getByRole('radio', { name: 'February' });

    // A native button implies Enter and Space keydown behavior
    // These keydown events only trigger click behavior if they're trusted (programmatically dispatched events aren't trusted).
    // If this breaks, make sure to add tests for
    // - fireEvent.keyDown(targetDay, { key: 'Enter' })
    // - fireEvent.keyUp(targetDay, { key: 'Space' })
    expect(targetMonth.tagName).to.equal('BUTTON');

    await user.click(targetMonth);

    expect(onChange.mock.calls.length).to.equal(1);
    expect(onChange.mock.calls[0][0]).toEqualDateTime(new Date(2019, 1, 2));
  });

  describe('with fake timers', () => {
    beforeEach(() => {
      vi.setSystemTime(new Date(2019, 0, 1));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should select start of month without time when no initial value is present', async () => {
      const onChange = vi.fn();
      const { user } = render(<MonthCalendar onChange={onChange} />);

      await user.click(screen.getByRole('radio', { name: 'February' }));

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.calls[0][0]).toEqualDateTime(new Date(2019, 1, 1, 0, 0, 0));
    });

    it('should mark only the month in the current year as `aria-current="date"`', () => {
      const { setProps } = render(<MonthCalendar />);

      expect(screen.getByRole('radio', { name: 'January' })).to.have.attribute(
        'aria-current',
        'date',
      );

      setProps({ currentMonth: adapterToUse.date('2018-01-01') });

      expect(screen.getByRole('radio', { name: 'January' })).not.to.have.attribute('aria-current');
    });

    it('should mark the month as selected only if the year matches', async () => {
      const { setProps, user } = render(<MonthCalendar />);

      expect(screen.getByRole('radio', { name: 'February', checked: false })).not.to.equal(null);

      await user.click(screen.getByRole('radio', { name: 'February' }));

      expect(screen.getByRole('radio', { name: 'February', checked: true })).not.to.equal(null);

      setProps({ currentMonth: adapterToUse.date('2018-02-01') });

      expect(screen.getByRole('radio', { name: 'January', checked: false })).not.to.equal(null);
      expect(screen.getByRole('radio', { name: 'February', checked: false })).not.to.equal(null);
    });
  });

  it('should wrap keyboard focus within the year using the configured row size', async () => {
    const { user } = render(
      <MonthCalendar value={adapterToUse.date('2019-01-15')} monthsPerRow={4} />,
    );

    await user.tab();
    expect(screen.getByRole('radio', { name: 'January' })).toHaveFocus();

    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'December' })).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'April' })).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('radio', { name: 'December' })).toHaveFocus();
  });

  describe('tab stop', () => {
    const getTabStops = () =>
      screen
        .getAllByRole('radio')
        .filter((month) => month.getAttribute('tabindex') === '0')
        .map((month) => month.getAttribute('aria-label'));

    const isMonth = (date: PickerValidDate, month: number) => adapterToUse.getMonth(date) === month;

    it('should fall back to the closest enabled month when the reference month is disabled', () => {
      render(
        <MonthCalendar
          referenceDate={adapterToUse.date('2019-06-15')}
          shouldDisableMonth={(month) => isMonth(month, 5)}
        />,
      );

      expect(getTabStops()).to.deep.equal(['July']);
    });

    it('should skip the disabled months when looking for the closest enabled month', () => {
      render(
        <MonthCalendar
          referenceDate={adapterToUse.date('2019-06-15')}
          shouldDisableMonth={(month) => [5, 6, 7, 4].includes(adapterToUse.getMonth(month))}
        />,
      );

      expect(getTabStops()).to.deep.equal(['April']);
    });

    it('should fall back to the closest enabled month when the selected month is disabled', () => {
      render(
        <MonthCalendar
          value={adapterToUse.date('2019-12-15')}
          shouldDisableMonth={(month) => isMonth(month, 11)}
        />,
      );

      expect(getTabStops()).to.deep.equal(['November']);
    });

    it('should move the tab stop when the focusable month gets disabled and restore it when it gets enabled', () => {
      const { setProps } = render(
        <MonthCalendar referenceDate={adapterToUse.date('2019-02-15')} />,
      );

      expect(getTabStops()).to.deep.equal(['February']);

      setProps({ shouldDisableMonth: (month: PickerValidDate) => isMonth(month, 1) });
      expect(getTabStops()).to.deep.equal(['March']);

      setProps({ shouldDisableMonth: undefined });
      expect(getTabStops()).to.deep.equal(['February']);
    });

    it('should let the keyboard reach the months when the focusable month is disabled', async () => {
      const { user } = render(
        <MonthCalendar
          referenceDate={adapterToUse.date('2019-06-15')}
          shouldDisableMonth={(month) => isMonth(month, 5)}
        />,
      );

      await user.tab();

      expect(screen.getByRole('radio', { name: 'July' })).toHaveFocus();
    });

    it('should auto focus the closest enabled month when the focusable month is disabled', () => {
      render(
        <MonthCalendar
          autoFocus
          referenceDate={adapterToUse.date('2019-06-15')}
          shouldDisableMonth={(month) => isMonth(month, 5)}
        />,
      );

      expect(screen.getByRole('radio', { name: 'July' })).toHaveFocus();
    });

    it('should not have a tab stop when all the months are disabled', () => {
      render(<MonthCalendar shouldDisableMonth={() => true} />);

      expect(getTabStops()).to.deep.equal([]);
    });

    it('should not have a tab stop when the calendar is disabled', () => {
      render(<MonthCalendar disabled />);

      expect(getTabStops()).to.deep.equal([]);
    });

    it('should not take the focus back after leaving the calendar when the auto focused month gets disabled', () => {
      const { setProps } = render(
        <MonthCalendar
          autoFocus
          value={adapterToUse.date('2019-06-15')}
          shouldDisableMonth={(month) => isMonth(month, 5)}
        />,
      );

      const july = screen.getByRole('radio', { name: 'July' });
      expect(july).toHaveFocus();

      act(() => july.blur());

      setProps({
        shouldDisableMonth: (month: PickerValidDate) =>
          [5, 6].includes(adapterToUse.getMonth(month)),
      });

      expect(getTabStops()).to.deep.equal(['May']);
      expect(document.body).toHaveFocus();
    });

    it('should validate the focused month against the displayed year', async () => {
      const onMonthFocus = vi.fn();
      const { user } = render(
        <MonthCalendar
          value={adapterToUse.date('2020-07-15')}
          currentMonth={adapterToUse.date('2021-01-01')}
          minDate={adapterToUse.date('2020-06-01')}
          maxDate={adapterToUse.date('2021-05-31')}
          onMonthFocus={onMonthFocus}
        />,
      );

      await user.tab();

      expect(screen.getByRole('radio', { name: 'May' })).toHaveFocus();
      expect(onMonthFocus.mock.lastCall).to.deep.equal([4]);

      await user.keyboard('{ArrowLeft}');

      expect(screen.getByRole('radio', { name: 'April' })).toHaveFocus();
      expect(onMonthFocus.mock.lastCall).to.deep.equal([3]);
    });
  });

  it('should not mark the `referenceDate` month as selected', () => {
    render(<MonthCalendar referenceDate={adapterToUse.date('2018-02-02')} />);

    expect(screen.getByRole('radio', { name: 'February', checked: false })).not.to.equal(null);
  });

  it('does not allow to pick months if readOnly prop is passed', async () => {
    const onChangeMock = vi.fn();
    const { user } = render(
      <MonthCalendar value={adapterToUse.date('2019-02-02')} onChange={onChangeMock} readOnly />,
    );

    await user.click(screen.getByText('Mar', { selector: 'button' }));
    expect(onChangeMock.mock.calls.length).to.equal(0);

    await user.click(screen.getByText('Apr', { selector: 'button' }));
    expect(onChangeMock.mock.calls.length).to.equal(0);

    await user.click(screen.getByText('Jul', { selector: 'button' }));
    expect(onChangeMock.mock.calls.length).to.equal(0);
  });

  it('clicking on a month button should not trigger the form submit', async () => {
    const onSubmitMock = vi.fn();
    const { user } = render(
      <form onSubmit={onSubmitMock}>
        <MonthCalendar defaultValue={adapterToUse.date('2018-02-02')} />
      </form>,
    );

    await user.click(screen.getByText('Mar', { selector: 'button' }));
    expect(onSubmitMock.mock.calls.length).to.equal(0);
  });

  describe('Disabled', () => {
    it('should disable all months if props.disabled = true', async () => {
      const onChange = vi.fn();
      const { user } = render(
        <MonthCalendar value={adapterToUse.date('2019-02-15')} onChange={onChange} disabled />,
      );

      // Hoist the user-event instance so we don't recreate it on every
      // iteration; all we need is to bypass the pointer-events check on
      // disabled buttons.
      const userWithoutPointerEventsCheck = user.setup({ pointerEventsCheck: 0 });
      const monthButtons = screen.getAllByRole('radio');
      for (const monthButton of monthButtons) {
        expect(monthButton).to.have.attribute('disabled');
        // eslint-disable-next-line no-await-in-loop
        await userWithoutPointerEventsCheck.click(monthButton);
        expect(onChange.mock.calls.length).to.equal(0);
      }
    });

    it('should disable months before props.minDate but not the month in which props.minDate is', async () => {
      const onChange = vi.fn();
      const { user } = render(
        <MonthCalendar
          value={adapterToUse.date('2019-02-15')}
          onChange={onChange}
          minDate={adapterToUse.date('2019-02-12')}
        />,
      );

      const january = screen.getByText('Jan', { selector: 'button' });
      const february = screen.getByText('Feb', { selector: 'button' });

      expect(january).to.have.attribute('disabled');
      expect(february).not.to.have.attribute('disabled');

      await user.setup({ pointerEventsCheck: 0 }).click(january);
      expect(onChange.mock.calls.length).to.equal(0);

      await user.click(february);
      expect(onChange.mock.calls.length).to.equal(1);
    });

    it('should disable months after props.maxDate but not the month in which props.maxDate is', async () => {
      const onChange = vi.fn();
      const { user } = render(
        <MonthCalendar
          value={adapterToUse.date('2019-02-15')}
          onChange={onChange}
          maxDate={adapterToUse.date('2019-04-12')}
        />,
      );

      const may = screen.getByText('May', { selector: 'button' });
      const april = screen.getByText('Apr', { selector: 'button' });

      expect(may).to.have.attribute('disabled');
      expect(april).not.to.have.attribute('disabled');

      await user.setup({ pointerEventsCheck: 0 }).click(may);
      expect(onChange.mock.calls.length).to.equal(0);

      await user.click(april);
      expect(onChange.mock.calls.length).to.equal(1);
    });

    it('should disable months if props.shouldDisableMonth returns true', async () => {
      const onChange = vi.fn();
      const { user } = render(
        <MonthCalendar
          value={adapterToUse.date('2019-02-02')}
          onChange={onChange}
          shouldDisableMonth={(month) => adapterToUse.getMonth(month) === 3}
        />,
      );

      const april = screen.getByText('Apr', { selector: 'button' });
      const jun = screen.getByText('Jun', { selector: 'button' });

      expect(april).to.have.attribute('disabled');
      expect(jun).not.to.have.attribute('disabled');

      await user.setup({ pointerEventsCheck: 0 }).click(april);
      expect(onChange.mock.calls.length).to.equal(0);

      await user.click(jun);
      expect(onChange.mock.calls.length).to.equal(1);
    });

    describe('with fake timers', () => {
      beforeEach(() => {
        vi.setSystemTime(new Date(2019, 0, 1));
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('should disable months after initial render when "disableFuture" prop changes', async () => {
        const { setProps } = render(<MonthCalendar />);

        const january = screen.getByText('Jan', { selector: 'button' });
        const february = screen.getByText('Feb', { selector: 'button' });

        expect(january).not.to.have.attribute('disabled');
        expect(february).not.to.have.attribute('disabled');

        setProps({ disableFuture: true });

        expect(january).not.to.have.attribute('disabled');
        expect(february).to.have.attribute('disabled');
      });
    });
  });

  it.skipIf(isJSDOM)(
    'draws an inset ring with a contrast band on the selected month with theme.focusVisible',
    async () => {
      const { user } = render(
        <ThemeProvider
          theme={createTheme({
            focusVisible: true,
            palette: { primary: { main: '#1976d2', contrastText: 'rgb(1, 2, 3)' } },
          })}
        >
          <MonthCalendar defaultValue={adapterToUse.date('2019-02-02')} />
        </ThemeProvider>,
      );

      await user.keyboard('{Tab}');

      const selectedMonth = screen.getByRole('radio', { name: 'February' });
      expect(document.activeElement).to.equal(selectedMonth);
      expect(selectedMonth).to.have.style('outline-offset', '-2px');
      expect(selectedMonth).to.have.style('box-shadow', 'rgb(1, 2, 3) 0px 0px 0px 4px inset');
      expect(selectedMonth).to.have.style('background-color', 'rgb(25, 118, 210)');
    },
  );

  describe.skipIf(isJSDOM)('after a real mouse click with theme.focusVisible', () => {
    const sendRealInput = async (send: (input: typeof BrowserUserEvent) => Promise<void>) => {
      const { userEvent } = await import('vitest/browser');
      await act(() => send(userEvent));
    };

    afterEach(() => sendRealInput((input) => input.keyboard('{Tab}')));

    it('marks the focused selected month with the dark fill when the ring does not show', async () => {
      render(
        <ThemeProvider
          theme={createTheme({
            focusVisible: true,
            palette: { primary: { main: '#1976d2', dark: 'rgb(4, 5, 6)' } },
          })}
        >
          <MonthCalendar defaultValue={adapterToUse.date('2019-02-02')} />
        </ThemeProvider>,
      );
      const selected = screen.getByRole('radio', { name: 'February' });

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
