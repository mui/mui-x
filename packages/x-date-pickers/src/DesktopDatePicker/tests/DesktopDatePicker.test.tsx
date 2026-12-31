import * as React from 'react';
import type { TransitionProps } from '@mui/material/transitions';
import { inputBaseClasses } from '@mui/material/InputBase';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import type { DesktopDatePickerProps } from '@mui/x-date-pickers/DesktopDatePicker';
import { DesktopDatePicker } from '@mui/x-date-pickers/DesktopDatePicker';
import { createPickerRenderer, adapterToUse, openPicker } from 'test/utils/pickers';
import { isJSDOM } from 'test/utils/skipIf';
import type {
  PickersActionBarAction,
  PickersActionBarProps,
} from '@mui/x-date-pickers/PickersActionBar';
import { PickersActionBar } from '@mui/x-date-pickers/PickersActionBar';
import type { PickerValidDate } from '@mui/x-date-pickers/models';
import type { InputAdornmentProps } from '@mui/material/InputAdornment';
import InputAdornment from '@mui/material/InputAdornment';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

describe('<DesktopDatePicker />', () => {
  const { render } = createPickerRenderer();

  describe('Views', () => {
    it('should switch between views uncontrolled', async () => {
      const handleViewChange = vi.fn();
      const { user } = render(
        <DesktopDatePicker
          open
          slotProps={{ toolbar: { hidden: false } }}
          defaultValue={adapterToUse.date('2018-01-01')}
          onViewChange={handleViewChange}
        />,
      );

      // Parent element is used to avoid the ripple effect triggering act warnings.
      await user.click(screen.getByLabelText(/switch to year view/i).parentElement!);
      expect(handleViewChange.mock.calls.length).to.equal(1);
      expect(screen.queryByLabelText(/switch to year view/i)).to.equal(null);
      expect(screen.getByLabelText('year view is open, switch to calendar view')).toBeVisible();
    });

    it('should go to the first view when re-opening the picker', async () => {
      const handleViewChange = vi.fn();
      const { user } = render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-01-01')}
          onViewChange={handleViewChange}
          slotProps={{ toolbar: { hidden: false } }}
        />,
      );

      await openPicker(user, { type: 'date' });

      await user.click(screen.getByLabelText(/switch to year view/i));
      expect(handleViewChange.mock.calls.length).to.equal(1);

      // Dismiss the picker
      await user.keyboard('[Escape]');

      await openPicker(user, { type: 'date' });
      expect(handleViewChange.mock.calls.length).to.equal(2);
      expect(handleViewChange.mock.lastCall?.[0]).to.equal('day');
    });

    it('should go to the `openTo` view when re-opening the picker', async () => {
      const handleViewChange = vi.fn();
      const { user } = render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-01-01')}
          onViewChange={handleViewChange}
          openTo="month"
          views={['year', 'month', 'day']}
          slotProps={{ toolbar: { hidden: false } }}
        />,
      );

      await openPicker(user, { type: 'date' });

      await user.click(screen.getByLabelText(/switch to year view/i));
      expect(handleViewChange.mock.calls.length).to.equal(1);

      // Dismiss the picker
      await user.keyboard('[Escape]');

      await openPicker(user, { type: 'date' });
      expect(handleViewChange.mock.calls.length).to.equal(2);
      expect(handleViewChange.mock.lastCall?.[0]).to.equal('month');
    });

    it('should go to the relevant `view` when `views` prop changes', async () => {
      const { setProps, user } = render(
        <DesktopDatePicker defaultValue={adapterToUse.date('2018-01-01')} views={['year']} />,
      );

      await openPicker(user, { type: 'date' });

      expect(screen.getByRole('radio', { checked: true, name: '2018' })).not.to.equal(null);

      // Dismiss the picker
      await user.keyboard('[Escape]');
      setProps({ views: ['month', 'year'] });
      await openPicker(user, { type: 'date' });
      // should have changed the open view
      expect(screen.getByRole('radio', { checked: true, name: 'January' })).not.to.equal(null);
    });

    it('should move the focus to the newly opened views', async () => {
      const { user } = render(
        <DesktopDatePicker defaultValue={new Date(2019, 5, 5)} openTo="year" />,
      );

      await openPicker(user, { type: 'date' });
      expect(document.activeElement).to.have.text('2019');

      await user.click(screen.getByText('2020'));
      expect(document.activeElement).to.have.text('5');
    });

    it('should close the Picker and move focus to the text field when clicking it', async () => {
      const { user } = render(
        <React.Fragment>
          <input aria-label="decoy" />
          <DesktopDatePicker />
        </React.Fragment>,
      );

      await user.click(screen.getByRole('button', { name: 'Choose date' }));

      const decoyInput = screen.getByRole('textbox', { name: 'decoy' });
      await user.click(decoyInput);

      await waitFor(() => expect(screen.queryByRole('dialog')).to.equal(null));
      // the input should be focused—the new active element
      expect(document.activeElement!).to.equal(decoyInput);
    });

    it('should go to the relevant `view` when `view` prop changes', async () => {
      const { setProps, user } = render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-01-01')}
          views={['year', 'month', 'day']}
          view="month"
        />,
      );

      await openPicker(user, { type: 'date' });

      expect(screen.getByRole('radio', { checked: true, name: 'January' })).not.to.equal(null);

      // Dismiss the picker
      await user.keyboard('[Escape]');
      setProps({ view: 'year' });
      await openPicker(user, { type: 'date' });
      // should have changed the open view
      expect(screen.getByRole('radio', { checked: true, name: '2018' })).not.to.equal(null);
    });
  });

  describe('scroll', () => {
    const NoTransition = React.forwardRef(function NoTransition(
      props: TransitionProps & { children?: React.ReactNode },
      ref: React.Ref<HTMLDivElement>,
    ) {
      const { children, in: inProp } = props;

      if (!inProp) {
        return null;
      }
      return (
        <div ref={ref} tabIndex={-1}>
          {children}
        </div>
      );
    });

    let originalScrollX: number;
    let originalScrollY: number;

    beforeEach(() => {
      originalScrollX = window.screenX;
      originalScrollY = window.scrollY;
    });

    afterEach(() => {
      if (!isJSDOM) {
        window.scrollTo?.(originalScrollX, originalScrollY);
      }
    });

    it('does not scroll when opened', () => {
      const handleClose = vi.fn();
      const handleOpen = vi.fn();
      function BottomAnchoredDesktopTimePicker() {
        const [anchorEl, anchorElRef] = React.useState<HTMLElement | null>(null);

        React.useEffect(() => {
          if (anchorEl !== null) {
            window.scrollTo(0, anchorEl.getBoundingClientRect().top);
          }
        }, [anchorEl]);

        return (
          <React.Fragment>
            <div style={{ height: '200vh' }}>Spacer</div>
            <DesktopDatePicker
              defaultValue={adapterToUse.date('2018-01-01')}
              onClose={handleClose}
              onOpen={handleOpen}
              slots={{
                desktopTransition: NoTransition,
              }}
              slotProps={{
                openPickerButton: {
                  ref: anchorElRef,
                },
              }}
            />
          </React.Fragment>
        );
      }
      render(<BottomAnchoredDesktopTimePicker />);
      const scrollYBeforeOpen = window.scrollY;

      // Can't use `userEvent.click` as it scrolls the window before it clicks on browsers.
      act(() => {
        screen.getByLabelText(/choose date/i).click();
      });

      expect(handleClose.mock.calls.length).to.equal(0);
      expect(handleOpen.mock.calls.length).to.equal(1);
      expect(window.scrollY, 'focus caused scroll').to.equal(scrollYBeforeOpen);
    });
  });

  describe('picker state', () => {
    it('should open when clicking "Choose date"', async () => {
      const onOpen = vi.fn();

      const { user } = render(<DesktopDatePicker onOpen={onOpen} />);

      await user.click(screen.getByLabelText(/Choose date/));

      expect(onOpen.mock.calls.length).to.equal(1);
      expect(screen.queryByRole('dialog')).toBeVisible();
    });

    it('should call onAccept when selecting the same date after changing the year', async () => {
      const onChange = vi.fn();
      const onAccept = vi.fn();
      const onClose = vi.fn();

      const { user } = render(
        <DesktopDatePicker
          onChange={onChange}
          onAccept={onAccept}
          onClose={onClose}
          defaultValue={adapterToUse.date('2018-01-01')}
          openTo="year"
        />,
      );

      await openPicker(user, { type: 'date' });

      // Select year
      await user.click(screen.getByRole('radio', { name: '2025' }));
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2025, 0, 1));
      expect(onAccept.mock.calls.length).to.equal(0);
      expect(onClose.mock.calls.length).to.equal(0);

      // Change the date (same value)
      await user.click(screen.getByRole('gridcell', { name: '1' }));
      expect(onChange.mock.calls.length).to.equal(1); // Don't call onChange again since the value did not change
      expect(onAccept.mock.calls.length).to.equal(1);
      expect(onAccept.mock.lastCall?.[0]).toEqualDateTime(new Date(2025, 0, 1));
      expect(onClose.mock.calls.length).to.equal(1);
    });

    it('should accept clearing a date set by the parent', async () => {
      const onAccept = vi.fn();
      const { user, setProps } = render(
        <DesktopDatePicker
          value={null}
          onAccept={onAccept}
          slotProps={{ actionBar: { actions: ['clear'] } }}
        />,
      );

      setProps({ value: adapterToUse.date('2018-01-02') });
      await openPicker(user, { type: 'date' });
      await user.click(screen.getByRole('button', { name: 'Clear' }));
      expect(onAccept.mock.calls.length).to.equal(1);
      expect(onAccept.mock.lastCall?.[0]).to.equal(null);
    });

    it('should restore the external date on Cancel even when the parent echoes a draft', async () => {
      const onChange = vi.fn();
      const onAccept = vi.fn();
      const { user, setProps } = render(
        <DesktopDatePicker
          value={null}
          onChange={onChange}
          onAccept={onAccept}
          closeOnSelect={false}
          slotProps={{ actionBar: { actions: ['cancel'] } }}
        />,
      );

      setProps({ value: adapterToUse.date('2018-01-02') });
      await openPicker(user, { type: 'date' });
      await user.click(screen.getByRole('gridcell', { name: '3' }));
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 0, 3));
      // The parent re-renders with an equivalent date before applying the draft.
      setProps({ value: adapterToUse.date('2018-01-02') });
      setProps({ value: adapterToUse.date('2018-01-03') });

      await user.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(onChange.mock.calls.length).to.equal(2);
      expect(onChange.mock.lastCall?.[0]).not.to.equal(null);
      expect(onChange.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 0, 2));
      expect(onAccept.mock.calls.length).to.equal(0);
    });

    it('should not treat a later external value as a cancelled draft', async () => {
      const onAccept = vi.fn();
      const { user, setProps } = render(
        <DesktopDatePicker
          value={adapterToUse.date('2018-01-01')}
          closeOnSelect={false}
          onAccept={onAccept}
        />,
      );

      await openPicker(user, { type: 'date' });
      await user.click(screen.getByRole('gridcell', { name: '2' }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      setProps({ value: adapterToUse.date('2018-01-02'), closeOnSelect: true });
      await openPicker(user, { type: 'date' });
      await user.click(screen.getByRole('gridcell', { name: '1' }));
      expect(onAccept.mock.calls.length).to.equal(1);
      expect(onAccept.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 0, 1));
    });

    // Ensures the case in https://github.com/mui/mui-x/issues/18491 works correctly
    it('should call allow re-selecting the previous date when value binding is done in "onAccept"', async () => {
      function TestCase(props: DesktopDatePickerProps) {
        const [value, setValue] = React.useState<PickerValidDate | null>(
          adapterToUse.date('2018-01-01'),
        );

        return (
          <DesktopDatePicker
            {...props}
            value={value}
            onAccept={(newValue, context) => {
              setValue(newValue);
              props.onAccept?.(newValue, context);
            }}
          />
        );
      }

      const onChange = vi.fn();
      const onAccept = vi.fn();
      const onClose = vi.fn();

      const { user } = render(
        <TestCase onChange={onChange} onAccept={onAccept} onClose={onClose} />,
      );

      await openPicker(user, { type: 'date' });

      // Change the day
      await user.click(screen.getByRole('gridcell', { name: '2' }));
      expect(onChange.mock.calls.length).to.equal(1);
      expect(onAccept.mock.calls.length).to.equal(1);
      expect(onAccept.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 0, 2));
      expect(onClose.mock.calls.length).to.equal(1);
      await openPicker(user, { type: 'date' });

      // Change to the initial day
      await user.click(screen.getByRole('gridcell', { name: '1' }));
      expect(onChange.mock.calls.length).to.equal(2);
      expect(onAccept.mock.calls.length).to.equal(2);
      expect(onAccept.mock.lastCall?.[0]).toEqualDateTime(new Date(2018, 0, 1));
      expect(onClose.mock.calls.length).to.equal(2);
    });

    it('should warn when the defaultValue of an uncontrolled picker changes', () => {
      const { setProps } = render(
        <DesktopDatePicker defaultValue={adapterToUse.date('2018-01-01')} />,
      );

      // A new object with the same value is not a change.
      expect(() => {
        setProps({ defaultValue: adapterToUse.date('2018-01-01') });
      }).not.toErrorDev();

      expect(() => {
        setProps({ defaultValue: adapterToUse.date('2018-01-04') });
      }).toErrorDev(
        'MUI X: A component is changing the defaultValue of an uncontrolled Picker after being initialized.',
      );
    });
  });

  describe('Month navigation', () => {
    it('should not allow to navigate to previous month if props.minDate is after the last day of the previous month', async () => {
      const { user } = render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-02-10')}
          minDate={adapterToUse.date('2018-02-05')}
        />,
      );

      await openPicker(user, { type: 'date' });

      expect(screen.getByLabelText('Previous month')).to.have.attribute('disabled');
    });

    it('should not allow to navigate to previous month on first open if props.minDate is in the current month and the value has time', async () => {
      const { user } = render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-02-10T15:35:00')}
          minDate={adapterToUse.date('2018-02-05T15:35:00')}
        />,
      );

      await openPicker(user, { type: 'date' });

      expect(screen.getByLabelText('Previous month')).to.have.attribute('disabled');
    });

    describe('with Luxon adapter', () => {
      const { render: renderWithLuxon, adapter } = createPickerRenderer({ adapterName: 'luxon' });

      it('should not allow to navigate to previous month on first open if props.minDate is in the current month and the value has time', async () => {
        const { user } = renderWithLuxon(
          <DesktopDatePicker
            defaultValue={adapter.date('2018-02-10T15:35:00+01:00')}
            minDate={adapter.date('2018-02-05T15:35:00+01:00')}
          />,
        );

        await openPicker(user, { type: 'date' });

        expect(screen.getByLabelText('Previous month')).to.have.attribute('disabled');
      });
    });

    it('should allow to navigate to previous month if props.minDate is the last day of the previous month', async () => {
      const { user } = render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-02-10')}
          minDate={adapterToUse.date('2018-01-31')}
        />,
      );

      await openPicker(user, { type: 'date' });

      expect(screen.getByLabelText('Previous month')).not.to.have.attribute('disabled');
    });

    it('should allow to navigate to previous month if props.minDate is in the previous month and the value has time', async () => {
      const { user } = render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-02-10T15:35:00')}
          minDate={adapterToUse.date('2018-01-31T15:35:00')}
        />,
      );

      await openPicker(user, { type: 'date' });

      expect(screen.getByLabelText('Previous month')).not.to.have.attribute('disabled');
    });

    describe('with fake timers', () => {
      beforeEach(() => {
        vi.setSystemTime(new Date(2018, 1, 10));
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('should not allow to navigate to previous month on first open if disablePast is true and the value has time', async () => {
        const { user } = render(
          <DesktopDatePicker defaultValue={adapterToUse.date('2018-02-10T15:35:00')} disablePast />,
        );

        await openPicker(user, { type: 'date' });

        expect(screen.getByLabelText('Previous month')).to.have.attribute('disabled');
      });
    });

    it('should not allow to navigate to next month if props.maxDate is before the first day of the next month', async () => {
      const { user } = render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-02-10')}
          maxDate={adapterToUse.date('2018-02-20')}
        />,
      );

      await openPicker(user, { type: 'date' });

      expect(screen.getByLabelText('Next month')).to.have.attribute('disabled');
    });

    it('should allow to navigate to next month if props.maxDate is the first day of the next month', async () => {
      const { user } = render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-02-10')}
          maxDate={adapterToUse.date('2018-03-01')}
        />,
      );

      await openPicker(user, { type: 'date' });

      expect(screen.getByLabelText('Next month')).not.to.have.attribute('disabled');
    });
  });

  describe('Validation', () => {
    it('should enable the input error state when the current date has an invalid day', () => {
      render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-06-01')}
          shouldDisableDate={() => true}
        />,
      );

      expect(document.querySelector(`.${inputBaseClasses.error}`)).not.to.equal(null);
    });

    it('should enable the input error state when the current date has an invalid month', () => {
      render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-06-01')}
          shouldDisableMonth={() => true}
        />,
      );

      expect(document.querySelector(`.${inputBaseClasses.error}`)).not.to.equal(null);
    });

    it('should enable the input error state when the current date has an invalid year', () => {
      render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-02-01')}
          shouldDisableYear={() => true}
        />,
      );

      expect(document.querySelector(`.${inputBaseClasses.error}`)).not.to.equal(null);
    });
  });

  it('should throw console warning when invalid `openTo` prop is provided', async () => {
    await expect(async () => {
      const { user } = render(<DesktopDatePicker defaultValue={null} openTo="month" />);

      await openPicker(user, { type: 'date' });
    }).toWarnDev('MUI X: `openTo="month"` is not a valid prop.');
  });

  describe('performance', () => {
    it('should not re-render the `PickersActionBar` on date change', async () => {
      const renderCount = vi.fn();
      const RenderCount = React.memo((props: PickersActionBarProps) => {
        renderCount();
        return <PickersActionBar {...props} />;
      });

      const { user } = render(
        <DesktopDatePicker slots={{ actionBar: RenderCount }} closeOnSelect={false} open />,
      );

      const renderCountBeforeChange = renderCount.mock.calls.length;
      await user.click(screen.getByRole('gridcell', { name: '2' }));
      await user.click(screen.getByRole('gridcell', { name: '3' }));
      expect(renderCount.mock.calls.length - renderCountBeforeChange).to.equal(0); // no re-renders after selecting new values
    });

    it('should not re-render the `PickersActionBar` on date change with custom callback actions with root component updates', async () => {
      const renderCount = vi.fn();
      const RenderCount = React.memo((props: PickersActionBarProps) => {
        renderCount();
        return <PickersActionBar {...props} />;
      });
      const actions: PickersActionBarAction[] = ['clear', 'today'];

      const { setProps, user } = render(
        <DesktopDatePicker
          defaultValue={adapterToUse.date('2018-01-01')}
          slots={{ actionBar: RenderCount }}
          slotProps={{ actionBar: () => ({ actions }) }}
          closeOnSelect={false}
          open
        />,
      );

      const renderCountBeforeChange = renderCount.mock.calls.length;

      await act(async () => {
        setProps({ defaultValue: adapterToUse.date('2018-01-01') });
      });

      await user.click(screen.getByRole('gridcell', { name: '2' }));
      await user.click(screen.getByRole('gridcell', { name: '3' }));
      expect(renderCount.mock.calls.length - renderCountBeforeChange).to.equal(0); // no re-renders after selecting new values and causing a root component re-render
    });
  });

  describe('slotProps behavior', () => {
    it('should respect the `slotProps.textField.slotProps.input`', () => {
      render(
        <DesktopDatePicker
          slotProps={{ textField: { slotProps: { input: { name: 'test-field' } } } }}
        />,
      );

      expect(screen.getByRole('textbox', { hidden: true }))
        .attribute('name')
        .to.equal('test-field');
    });

    it('should respect the `slotProps.textField.slotProps.htmlInput`', () => {
      render(
        <DesktopDatePicker
          slotProps={{
            textField: {
              slotProps: {
                htmlInput: { 'data-testid': 'test-html-input' } as any,
              },
            },
          }}
        />,
      );

      expect(screen.getByTestId('test-html-input')).not.to.equal(null);
    });
  });

  describe('slotProps.inputAdornment behavior', () => {
    function CustomInputAdornment(props: InputAdornmentProps) {
      const { children, ...other } = props;
      return (
        <InputAdornment {...other}>
          <span>x</span>
          {children}
        </InputAdornment>
      );
    }

    it('should respect the `slots.inputAdornment`', () => {
      render(
        <DesktopDatePicker
          slots={{ inputAdornment: CustomInputAdornment }}
          slotProps={{ inputAdornment: { 'aria-label': 'test-adornment-icon', role: 'figure' } }}
        />,
      );

      expect(screen.getByRole('figure', { name: 'test-adornment-icon' })).to.have.text('x');
    });
  });
});
