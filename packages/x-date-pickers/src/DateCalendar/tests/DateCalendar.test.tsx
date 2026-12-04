import * as React from 'react';
import { fireEvent, screen, waitFor, within } from '@mui/internal-test-utils';
import { DateCalendar, dateCalendarClasses } from '@mui/x-date-pickers/DateCalendar';
import { PickerDay } from '@mui/x-date-pickers/PickerDay';
import type { PickerDayProps } from '@mui/x-date-pickers/PickerDay';
import type { PickerValidDate } from '@mui/x-date-pickers/models';
import {
  DIALOG_WIDTH,
  DIALOG_WIDTH_COMPACT,
  DAY_SIZE,
  DAY_SIZE_COMPACT,
} from '@mui/x-date-pickers/internals';
import { createPickerRenderer, adapterToUse } from 'test/utils/pickers';
import { isJSDOM } from 'test/utils/skipIf';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

describe('<DateCalendar />', () => {
  const { render } = createPickerRenderer();

  it('switches between views uncontrolled', async () => {
    const handleViewChange = vi.fn();
    const { user } = render(
      <DateCalendar
        defaultValue={adapterToUse.date('2019-01-01')}
        onViewChange={handleViewChange}
      />,
    );

    await user.click(screen.getByLabelText(/switch to year view/i));

    expect(handleViewChange.mock.calls.length).to.equal(1);
    expect(screen.queryByLabelText(/switch to year view/i)).to.equal(null);
    expect(screen.getByLabelText('year view is open, switch to calendar view')).toBeVisible();
  });

  it('should allow month and view changing, but not selection when readOnly prop is passed', async () => {
    const onChangeMock = vi.fn();
    const onMonthChangeMock = vi.fn();
    const { user } = render(
      <DateCalendar
        value={adapterToUse.date('2019-01-01')}
        onChange={onChangeMock}
        onMonthChange={onMonthChangeMock}
        readOnly
      />,
    );

    await user.click(screen.getByTitle('Previous month'));
    expect(onMonthChangeMock.mock.calls.length).to.equal(1);

    await user.click(screen.getByTitle('Next month'));
    expect(onMonthChangeMock.mock.calls.length).to.equal(2);

    await waitFor(() => expect(screen.getAllByRole('rowgroup').length).to.equal(1));

    await user.click(screen.getByRole('gridcell', { name: '5' }));
    expect(onChangeMock.mock.calls.length).to.equal(0);

    await user.click(screen.getByText('January 2019'));
    expect(screen.queryByLabelText('year view is open, switch to calendar view')).toBeVisible();
  });

  it('should not allow interaction when disabled prop is passed', async () => {
    const onChangeMock = vi.fn();
    const onMonthChangeMock = vi.fn();
    const { user } = render(
      <DateCalendar
        value={adapterToUse.date('2019-01-01')}
        onChange={onChangeMock}
        onMonthChange={onMonthChangeMock}
        disabled
      />,
    );

    await user.click(screen.getByText('January 2019'));
    expect(screen.queryByText('January 2019')).toBeVisible();
    expect(screen.queryByLabelText('year view is open, switch to calendar view')).to.equal(null);

    await user.setup({ pointerEventsCheck: 0 }).click(screen.getByTitle('Previous month'));
    expect(onMonthChangeMock.mock.calls.length).to.equal(0);

    await user.setup({ pointerEventsCheck: 0 }).click(screen.getByTitle('Next month'));
    expect(onMonthChangeMock.mock.calls.length).to.equal(0);

    await user.setup({ pointerEventsCheck: 0 }).click(screen.getByRole('gridcell', { name: '5' }));
    expect(onChangeMock.mock.calls.length).to.equal(0);
  });

  it('should display disabled days when disabled prop is passed', () => {
    const onChangeMock = vi.fn();
    const onMonthChangeMock = vi.fn();
    render(
      <DateCalendar
        value={adapterToUse.date('2019-01-01')}
        onChange={onChangeMock}
        onMonthChange={onMonthChangeMock}
        disabled
      />,
    );

    // days are disabled
    const cells = screen.getAllByRole('gridcell');
    const disabledDays = cells.filter(
      (cell) =>
        cell.getAttribute('disabled') !== null && cell.getAttribute('data-testid') === 'day',
    );

    expect(cells.length).to.equal(35);
    expect(disabledDays.length).to.equal(31);
  });

  describe('prop: onYearChange', () => {
    it('should be called with the start of the new year when navigating from December to January', async () => {
      const onYearChange = vi.fn();
      const { user } = render(
        <DateCalendar defaultValue={adapterToUse.date('2019-12-15')} onYearChange={onYearChange} />,
      );

      await user.click(screen.getByTitle('Next month'));

      expect(onYearChange.mock.calls.length).to.equal(1);
      expect(onYearChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2020, 0, 1));
    });

    it('should be called when selecting a year in the year view', async () => {
      const onYearChange = vi.fn();
      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2019-04-29')}
          onYearChange={onYearChange}
          views={['year', 'day']}
          openTo="year"
        />,
      );

      await user.click(screen.getByText('2022', { selector: 'button' }));

      expect(onYearChange.mock.calls.length).to.equal(1);
      expect(onYearChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 0, 1));
    });

    it('should not be called again when the controlled value moves to the selected year', async () => {
      const onYearChange = vi.fn();

      function ControlledDateCalendar() {
        const [value, setValue] = React.useState<PickerValidDate | null>(
          adapterToUse.date('2019-04-29'),
        );

        return (
          <DateCalendar
            value={value}
            onChange={(newValue) => setValue(newValue)}
            onYearChange={onYearChange}
            views={['year', 'day']}
            openTo="year"
          />
        );
      }

      const { user } = render(<ControlledDateCalendar />);

      await user.click(screen.getByText('2022', { selector: 'button' }));

      expect(onYearChange.mock.calls.length).to.equal(1);
    });
  });

  describe('grid semantics', () => {
    const referenceDate = adapterToUse.date('2018-01-01');

    const getColumnIndexes = (container: HTMLElement, role: 'columnheader' | 'gridcell') =>
      within(container)
        .getAllByRole(role)
        .map((cell) => cell.getAttribute('aria-colindex'));

    it('should give the day cells the column index of their week day header', () => {
      render(<DateCalendar referenceDate={referenceDate} />);

      const grid = screen.getByRole('grid', { name: 'January 2018' });
      const headers = within(grid).getAllByRole('columnheader');
      const headerIndexes = getColumnIndexes(grid, 'columnheader');

      expect(grid).to.have.attribute('aria-colcount', '7');
      expect(headerIndexes).to.deep.equal(['1', '2', '3', '4', '5', '6', '7']);
      // The header carries the week day a screen reader announces on a column change.
      expect(headers[0]).toHaveAccessibleName('Sunday');
      expect(headers[6]).toHaveAccessibleName('Saturday');

      const weeks = within(within(grid).getByRole('rowgroup')).getAllByRole('row');
      expect(weeks).to.have.length(5);
      weeks.forEach((week) => {
        expect(getColumnIndexes(week, 'gridcell')).to.deep.equal(headerIndexes);
      });
    });

    // The week number is a `rowheader` taking the first column, so the days start on the second one.
    it('should offset the column indexes when the week number is displayed', () => {
      render(<DateCalendar displayWeekNumber referenceDate={referenceDate} />);

      const grid = screen.getByRole('grid', { name: 'January 2018' });

      expect(grid).to.have.attribute('aria-colcount', '8');
      expect(getColumnIndexes(grid, 'columnheader')).to.deep.equal([
        '1',
        '2',
        '3',
        '4',
        '5',
        '6',
        '7',
        '8',
      ]);

      const weeks = within(within(grid).getByRole('rowgroup')).getAllByRole('row');
      expect(weeks).to.have.length(5);
      weeks.forEach((week) => {
        expect(within(week).getByRole('rowheader')).to.have.attribute('aria-colindex', '1');
        // The filler cells keep the column index of the day they replace.
        expect(getColumnIndexes(week, 'gridcell')).to.deep.equal([
          '2',
          '3',
          '4',
          '5',
          '6',
          '7',
          '8',
        ]);
      });
    });

    it('should number the week rows after the week day header row', () => {
      render(<DateCalendar referenceDate={referenceDate} />);

      const grid = screen.getByRole('grid', { name: 'January 2018' });
      const rowIndexes = within(grid)
        .getAllByRole('row')
        .map((row) => row.getAttribute('aria-rowindex'));

      expect(grid).to.have.attribute('aria-rowcount', '6');
      expect(rowIndexes).to.deep.equal(['1', '2', '3', '4', '5', '6']);
    });

    // `aria-rowcount` describes the whole grid, including the rows absent from the DOM.
    it('should keep the row count while loading', () => {
      render(<DateCalendar loading referenceDate={referenceDate} />);

      const grid = screen.getByRole('grid', { name: 'January 2018' });

      expect(grid).to.have.attribute('aria-rowcount', '6');
      expect(within(grid).queryByRole('rowgroup')).to.equal(null);
    });
  });

  it('should render column header according to dayOfWeekFormatter', () => {
    render(
      <DateCalendar
        defaultValue={adapterToUse.date('2019-01-01')}
        dayOfWeekFormatter={(day) => `${adapterToUse.format(day, 'weekdayShort')}.`}
      />,
    );

    ['Su.', 'Mo.', 'Tu.', 'We.', 'Th.', 'Fr.', 'Sa.'].forEach((formattedDay) => {
      expect(screen.getByText(formattedDay)).toBeVisible();
    });
  });

  it('should render week number when `displayWeekNumber=true`', () => {
    render(
      <DateCalendar
        value={adapterToUse.date('2019-01-01')}
        onChange={() => {}}
        displayWeekNumber
      />,
    );

    expect(screen.getAllByRole('rowheader').length).to.equal(5);
  });

  describe('with fake timers', () => {
    beforeEach(() => {
      vi.setSystemTime(new Date(2019, 0, 2));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    // test: https://github.com/mui/mui-x/issues/12373
    it('should not reset day to `startOfDay` if value already exists when finding the closest enabled date', async () => {
      const onChange = vi.fn();
      const defaultDate = adapterToUse.date('2019-01-02T11:12:13.550Z');
      const { user } = render(
        <DateCalendar onChange={onChange} disablePast defaultValue={defaultDate} />,
      );

      await user.click(
        screen.getByRole('button', { name: 'calendar view is open, switch to year view' }),
      );
      await user.click(screen.getByRole('radio', { name: '2020' }));

      await screen.findByRole('gridcell', { name: '1' });

      await user.click(screen.getByRole('gridcell', { name: '1' }));
      await user.click(
        screen.getByRole('button', { name: 'calendar view is open, switch to year view' }),
      );
      // select the current year with a date in the past to trigger "findClosestEnabledDate"
      await user.click(screen.getByRole('radio', { name: '2019' }));

      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(defaultDate);
    });
  });

  describe('Slot: calendarHeader', () => {
    it('should allow to override the format', () => {
      render(
        <DateCalendar
          defaultValue={adapterToUse.date('2019-01-01')}
          slotProps={{ calendarHeader: { format: 'yyyy/MM' } }}
        />,
      );

      expect(screen.getByText('2019/01')).toBeVisible();
    });

    // test: https://github.com/mui/mui-x/issues/9736
    it('should remove the exiting month label from the layout during the fade transition', () => {
      render(<DateCalendar defaultValue={adapterToUse.date('2019-01-01')} />);

      // Use `fireEvent` to assert the transition state before the entering label finishes fading in.
      fireEvent.click(screen.getByTitle('Next month'));

      const labels = screen.getAllByTestId('calendar-month-and-year-text');
      expect(labels).to.have.length(1);
      expect(labels[0]).to.have.text('February 2019');

      // The exiting label unmounts synchronously, so it cannot push the entering label down.
      expect(getComputedStyle(labels[0]).position).to.equal('static');
    });

    // test: https://github.com/mui/mui-x/issues/9736
    it('should keep the month label in the layout when navigating back to it during the fade transition', () => {
      render(<DateCalendar defaultValue={adapterToUse.date('2019-01-01')} />);

      const initialRect = screen
        .getByTestId('calendar-month-and-year-text')
        .getBoundingClientRect();

      // Navigate away and back before the exit timer unmounts the first label.
      fireEvent.click(screen.getByTitle('Next month'));
      fireEvent.click(screen.getByTitle('Previous month'));

      const labels = screen.getAllByTestId('calendar-month-and-year-text');
      expect(labels).to.have.length(1);
      expect(labels[0]).to.have.text('January 2019');

      // The re-entering label participates in the layout like any other single label.
      expect(getComputedStyle(labels[0]).position).to.equal('static');

      // The re-entering label must keep its original size.
      const activeRect = labels[0].getBoundingClientRect();
      expect(activeRect.width).to.equal(initialRect.width);
      expect(activeRect.height).to.equal(initialRect.height);
    });
  });

  describe('view: day', () => {
    it('renders day calendar standalone', () => {
      render(<DateCalendar defaultValue={adapterToUse.date('2019-01-01')} />);

      expect(screen.getByText('January 2019')).toBeVisible();
      expect(screen.getAllByTestId('day')).to.have.length(31);
      // It should follow https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/
      expect(
        document.querySelector(
          '[role="grid"] [role="rowgroup"] > [role="row"] [role="gridcell"][data-testid="day"]',
        ),
      ).to.have.text('1');
    });

    it('should use `referenceDate` when no value defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          onChange={onChange}
          referenceDate={adapterToUse.date('2022-04-17T12:30:00')}
          view="day"
        />,
      );

      // should make the reference day firstly focusable
      expect(screen.getByRole('gridcell', { name: '17' })).to.have.attribute('tabindex', '0');

      await user.click(screen.getByRole('gridcell', { name: '2' }));
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 3, 2, 12, 30));
    });

    it('should not use `referenceDate` when a value is defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          onChange={onChange}
          value={adapterToUse.date('2019-01-01T12:20:00')}
          referenceDate={adapterToUse.date('2018-01-01T15:30:00')}
          view="day"
        />,
      );

      await user.click(screen.getByRole('gridcell', { name: '2' }));
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2019, 0, 2, 12, 20));
    });

    it('should not use `referenceDate` when a defaultValue is defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          onChange={onChange}
          defaultValue={adapterToUse.date('2019-01-01T12:20:00')}
          referenceDate={adapterToUse.date('2018-01-01T15:30:00')}
          view="day"
        />,
      );

      await user.click(screen.getByRole('gridcell', { name: '2' }));
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2019, 0, 2, 12, 20));
    });

    it('should keep the time of the currently provided date', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2018-01-03T11:11:11.111')}
          onChange={onChange}
          view="day"
        />,
      );

      await user.click(screen.getByRole('gridcell', { name: '2' }));
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(
        adapterToUse.date('2018-01-02T11:11:11.111'),
      );
    });

    it('should complete weeks when showDaysOutsideCurrentMonth=true', () => {
      render(
        <DateCalendar
          defaultValue={adapterToUse.date('2018-01-03T11:11:11.111')}
          view="day"
          showDaysOutsideCurrentMonth
        />,
      );
      expect(screen.getAllByRole('gridcell', { name: '31' }).length).to.equal(2);
    });

    it('should flag the first visible cell when it falls in the previous year', () => {
      // January grid whose first visible cell overflows into the previous December (previous year).
      const referenceDate = adapterToUse.date('2025-01-15');
      const expectedFirstCell = adapterToUse.startOfWeek(adapterToUse.startOfMonth(referenceDate));
      // the scenario must genuinely cross a year boundary, otherwise it does not exercise the bug
      expect(adapterToUse.getYear(expectedFirstCell)).not.to.equal(
        adapterToUse.getYear(referenceDate),
      );
      const firstVisibleDays: PickerDayProps['day'][] = [];

      function CustomDay(props: PickerDayProps) {
        if (props.isFirstVisibleCell) {
          firstVisibleDays.push(props.day);
        }
        return <PickerDay {...props} />;
      }

      render(
        <DateCalendar
          referenceDate={referenceDate}
          view="day"
          showDaysOutsideCurrentMonth
          slots={{ day: CustomDay }}
        />,
      );

      expect(firstVisibleDays.length).not.to.equal(0);
      expect(
        firstVisibleDays.every((day) => adapterToUse.isSameDay(day, expectedFirstCell)),
      ).to.equal(true);
    });

    it('should flag the last visible cell when it falls in the next year', () => {
      // December grid whose last visible cell overflows into the next January (next year).
      const referenceDate = adapterToUse.date('2024-12-15');
      const expectedLastCell = adapterToUse.endOfWeek(adapterToUse.endOfMonth(referenceDate));
      // the scenario must genuinely cross a year boundary, otherwise it does not exercise the bug
      expect(adapterToUse.getYear(expectedLastCell)).not.to.equal(
        adapterToUse.getYear(referenceDate),
      );
      const lastVisibleDays: PickerDayProps['day'][] = [];

      function CustomDay(props: PickerDayProps) {
        if (props.isLastVisibleCell) {
          lastVisibleDays.push(props.day);
        }
        return <PickerDay {...props} />;
      }

      render(
        <DateCalendar
          referenceDate={referenceDate}
          view="day"
          showDaysOutsideCurrentMonth
          slots={{ day: CustomDay }}
        />,
      );

      expect(lastVisibleDays.length).not.to.equal(0);
      expect(
        lastVisibleDays.every((day) => adapterToUse.isSameDay(day, expectedLastCell)),
      ).to.equal(true);
    });

    it('should complete weeks up to match `fixedWeekNumber`', () => {
      render(
        <DateCalendar
          defaultValue={adapterToUse.date('2018-01-03T11:11:11.111')}
          view="day"
          showDaysOutsideCurrentMonth
          fixedWeekNumber={6}
        />,
      );
      expect(screen.getAllByRole('row').length).to.equal(7); // 6 weeks + header
    });

    it('should open after `minDate` if now is outside', () => {
      render(<DateCalendar view="day" minDate={adapterToUse.date('2031-03-03')} />);

      expect(screen.getByText('March 2031')).not.to.equal(null);
    });

    it('should open before `maxDate` if now is outside', () => {
      render(<DateCalendar view="day" maxDate={adapterToUse.date('1534-03-03')} />);

      expect(screen.getByText('March 1534')).not.to.equal(null);
    });
  });

  describe('view: month', () => {
    it('should call onMonthChange once when selecting a month', async () => {
      const onMonthChange = vi.fn();

      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2019-01-01')}
          onMonthChange={onMonthChange}
          views={['month', 'day']}
          openTo="month"
        />,
      );

      const april = screen.getByText('Apr', { selector: 'button' });
      await user.click(april);

      expect(onMonthChange.mock.calls.length).to.equal(1);
      expect(onMonthChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2019, 3, 1));
    });

    it('should select the closest enabled date in the month if the current date is disabled', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2019-01-01')}
          onChange={onChange}
          shouldDisableDate={(date) =>
            adapterToUse.getMonth(date) === 3 && adapterToUse.getDate(date) < 6
          }
          views={['month', 'day']}
          openTo="month"
        />,
      );

      const april = screen.getByText('Apr', { selector: 'button' });
      await user.click(april);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2019, 3, 6));
    });

    it('should respect minDate when selecting closest enabled date', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2019-06-01')}
          minDate={adapterToUse.date('2019-04-07')}
          onChange={onChange}
          views={['month', 'day']}
          openTo="month"
        />,
      );

      const april = screen.getByText('Apr', { selector: 'button' });
      await user.click(april);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2019, 3, 7));
    });

    it('should respect maxDate when selecting closest enabled date', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2019-01-29')}
          maxDate={adapterToUse.date('2019-04-22')}
          onChange={onChange}
          views={['month', 'day']}
          openTo="month"
        />,
      );

      const april = screen.getByText('Apr', { selector: 'button' });
      await user.click(april);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2019, 3, 22));
    });

    it('should go to next view without changing the date when no date of the new month is enabled', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2019-01-29')}
          onChange={onChange}
          shouldDisableDate={(date) => adapterToUse.getMonth(date) === 3}
          views={['month', 'day']}
          openTo="month"
        />,
      );

      const april = screen.getByText('Apr', { selector: 'button' });
      await user.click(april);

      expect(onChange.mock.calls.length).to.equal(0);
      expect(screen.getByTestId('calendar-month-and-year-text')).to.have.text('April 2019');
    });

    it('should use `referenceDate` when no value defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          onChange={onChange}
          referenceDate={adapterToUse.date('2018-01-01T12:30:00')}
          views={['month', 'day']}
          openTo="month"
        />,
      );

      const april = screen.getByText('Apr', { selector: 'button' });
      await user.click(april);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 3, 1, 12, 30));
    });

    it('should not use `referenceDate` when a value is defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          onChange={onChange}
          value={adapterToUse.date('2019-01-01T12:20:00')}
          referenceDate={adapterToUse.date('2018-01-01T15:30:00')}
          views={['month', 'day']}
          openTo="month"
        />,
      );

      const april = screen.getByText('Apr', { selector: 'button' });
      await user.click(april);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2019, 3, 1, 12, 20));
    });

    it('should not use `referenceDate` when a defaultValue is defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          onChange={onChange}
          defaultValue={adapterToUse.date('2019-01-01T12:20:00')}
          referenceDate={adapterToUse.date('2018-01-01T15:30:00')}
          views={['month', 'day']}
          openTo="month"
        />,
      );

      const april = screen.getByText('Apr', { selector: 'button' });
      await user.click(april);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2019, 3, 1, 12, 20));
    });

    it('should let the keyboard reach the months when the current month is disabled', async () => {
      const { user } = render(
        <DateCalendar
          referenceDate={adapterToUse.date('2019-06-15')}
          shouldDisableMonth={(month) => adapterToUse.getMonth(month) === 5}
          views={['month', 'day']}
          openTo="month"
        />,
      );

      const july = screen.getByRole('radio', { name: 'July' });
      expect(july).to.have.attribute('tabindex', '0');

      // The view switch button of the header comes first.
      await user.tab();
      await user.tab();

      expect(july).toHaveFocus();
    });

    it('should auto focus the closest enabled month when the current month is disabled', () => {
      render(
        <DateCalendar
          autoFocus
          referenceDate={adapterToUse.date('2019-06-15')}
          shouldDisableMonth={(month) => adapterToUse.getMonth(month) === 5}
          views={['month', 'day']}
          openTo="month"
        />,
      );

      expect(screen.getByRole('radio', { name: 'July' })).toHaveFocus();
    });
  });

  describe('view: year', () => {
    it('renders year selection standalone', () => {
      render(<DateCalendar defaultValue={adapterToUse.date('2019-01-01')} openTo="year" />);

      expect(screen.getAllByRole('radio')).to.have.length(200);
    });

    it('should select the closest enabled date in the month if the current date is disabled', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2019-04-29')}
          onChange={onChange}
          shouldDisableDate={(date) =>
            adapterToUse.getYear(date) === 2022 && adapterToUse.getMonth(date) === 3
          }
          views={['year', 'day']}
          openTo="year"
        />,
      );

      const year2022 = screen.getByText('2022', { selector: 'button' });
      await user.click(year2022);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 4, 1));
    });

    it('should respect minDate when selecting closest enabled date', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2019-04-29')}
          minDate={adapterToUse.date('2017-05-12')}
          onChange={onChange}
          views={['year', 'day']}
          openTo="year"
        />,
      );

      const year2017 = screen.getByText('2017', { selector: 'button' });
      await user.click(year2017);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2017, 4, 12));
    });

    it('should respect maxDate when selecting closest enabled date', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2019-04-29')}
          maxDate={adapterToUse.date('2022-03-31')}
          onChange={onChange}
          views={['year', 'day']}
          openTo="year"
        />,
      );

      const year2022 = screen.getByText('2022', { selector: 'button' });
      await user.click(year2022);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 2, 31));
    });

    it('should go to next view without changing the date when no date of the new year is enabled', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          value={adapterToUse.date('2019-04-29')}
          onChange={onChange}
          shouldDisableDate={(date) => adapterToUse.getYear(date) === 2022}
          views={['year', 'day']}
          openTo="year"
        />,
      );

      const year2022 = screen.getByText('2022', { selector: 'button' });
      await user.click(year2022);

      expect(onChange.mock.calls.length).to.equal(0);
      expect(screen.getByTestId('calendar-month-and-year-text')).to.have.text('January 2022');
    });

    // Needs layout
    it.skipIf(isJSDOM)('should scroll to show the selected year', () => {
      render(
        <DateCalendar
          defaultValue={adapterToUse.date('2019-04-29')}
          views={['year']}
          openTo="year"
        />,
      );

      const rootElement = document.querySelector('.MuiDateCalendar-root')!;
      const selectedButton = document.querySelector('.Mui-selected')!;

      expect(rootElement).not.to.equal(null);
      expect(selectedButton).not.to.equal(null);

      const parentBoundingBox = rootElement.getBoundingClientRect();
      const buttonBoundingBox = selectedButton.getBoundingClientRect();

      expect(parentBoundingBox.top).not.to.greaterThan(buttonBoundingBox.top);
      expect(parentBoundingBox.bottom).not.to.lessThan(buttonBoundingBox.bottom);
    });

    it('should use `referenceDate` when no value defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          onChange={onChange}
          referenceDate={adapterToUse.date('2018-01-01T12:30:00')}
          views={['year']}
          openTo="year"
        />,
      );

      const year2022 = screen.getByText('2022', { selector: 'button' });
      await user.click(year2022);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 0, 1, 12, 30));
    });

    it('should not use `referenceDate` when a value is defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          onChange={onChange}
          value={adapterToUse.date('2019-01-01T12:20:00')}
          referenceDate={adapterToUse.date('2018-01-01T15:30:00')}
          views={['year']}
          openTo="year"
        />,
      );

      const year2022 = screen.getByText('2022', { selector: 'button' });
      await user.click(year2022);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 0, 1, 12, 20));
    });

    it('should not use `referenceDate` when a defaultValue is defined', async () => {
      const onChange = vi.fn();

      const { user } = render(
        <DateCalendar
          onChange={onChange}
          defaultValue={adapterToUse.date('2019-01-01T12:20:00')}
          referenceDate={adapterToUse.date('2018-01-01T15:30:00')}
          views={['year']}
          openTo="year"
        />,
      );

      const year2022 = screen.getByText('2022', { selector: 'button' });
      await user.click(year2022);

      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2022, 0, 1, 12, 20));
    });
  });

  describe('Performance', () => {
    it('should only render newly selected day when selecting a day without a previously selected day', async () => {
      const renderCount = vi.fn();
      const RenderCount = React.memo((props: PickerDayProps) => {
        renderCount();
        return <PickerDay {...props} />;
      });

      const { user } = render(
        <DateCalendar
          referenceDate={adapterToUse.date('2019-01-02')}
          slots={{
            day: RenderCount,
          }}
        />,
      );

      const renderCountBeforeChange = renderCount.mock.calls.length;
      await user.click(screen.getByRole('gridcell', { name: '2' }));
      // 2 render (one to update tabIndex + autoFocus, one to update selection) * 2 (because dev mode)
      expect(renderCount.mock.calls.length - renderCountBeforeChange).to.equal(4);
    });

    it('should only re-render previously selected day and newly selected day when selecting a day', async () => {
      const renderCount = vi.fn();
      const RenderCount = React.memo((props: PickerDayProps) => {
        renderCount();
        return <PickerDay {...props} />;
      });

      const { user } = render(
        <DateCalendar
          defaultValue={adapterToUse.date('2019-04-29')}
          slots={{
            day: RenderCount,
          }}
        />,
      );

      const renderCountBeforeChange = renderCount.mock.calls.length;
      await user.click(screen.getByRole('gridcell', { name: '2' }));
      // 2 render (one to update tabIndex + autoFocus, one to update selection) * 2 days * 2 (because dev mode)
      expect(renderCount.mock.calls.length - renderCountBeforeChange).to.equal(8);
    });
  });

  describe('Compact', () => {
    it('should use the default dimensions when `compact` is not set', () => {
      render(<DateCalendar defaultValue={adapterToUse.date('2019-01-01')} />);

      const root = screen.getByRole('grid').closest(`.${dateCalendarClasses.root}`);
      expect(root).to.have.style('width', `${DIALOG_WIDTH}px`);

      const day = screen.getAllByRole('gridcell')[0];
      expect(getComputedStyle(day).getPropertyValue('--PickerDay-size')).to.equal(`${DAY_SIZE}px`);
    });

    it('should use the compact dimensions when `compact` is `true`', () => {
      render(<DateCalendar compact defaultValue={adapterToUse.date('2019-01-01')} />);

      const root = screen.getByRole('grid').closest(`.${dateCalendarClasses.root}`);
      expect(root).to.have.style('width', `${DIALOG_WIDTH_COMPACT}px`);

      const day = screen.getAllByRole('gridcell')[0];
      expect(getComputedStyle(day).getPropertyValue('--PickerDay-size')).to.equal(
        `${DAY_SIZE_COMPACT}px`,
      );
    });

    it.skipIf(isJSDOM)('should fit the day view in the compact height', () => {
      render(<DateCalendar compact defaultValue={adapterToUse.date('2019-01-01')} />);

      const root = screen.getByRole('grid').closest<HTMLElement>(`.${dateCalendarClasses.root}`)!;
      expect(root.scrollHeight).to.equal(root.clientHeight);
    });

    it('should use the compact dimensions on the year view', async () => {
      render(
        <DateCalendar
          compact
          defaultValue={adapterToUse.date('2019-01-01')}
          views={['year', 'month', 'day']}
          openTo="year"
        />,
      );

      const yearButton = await screen.findByRole('radio', { name: '2019', checked: true });
      expect(yearButton).to.have.style('width', '60px');
    });

    it('should use the compact dimensions on the month view', async () => {
      render(
        <DateCalendar
          compact
          defaultValue={adapterToUse.date('2019-01-01')}
          views={['year', 'month', 'day']}
          openTo="month"
        />,
      );

      const monthButton = await screen.findByRole('radio', { name: 'January', checked: true });
      expect(monthButton).to.have.style('width', '60px');
    });
  });
});
